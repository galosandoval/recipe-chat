import { chatsAccess, ChatsAccess } from '~/server/api/data-access/chats-access'
import { type z } from 'zod'
import { TRPCError } from '@trpc/server'
import { isEditableMessage } from '~/lib/build-generate-recipe-content'
import {
  chatContextToScope,
  editChatMessageSchema,
  type EditChatMessage,
  type ChatContext,
  type ChatScope,
  type Generated,
  type MessagesWithRecipes,
  type messagesWithRecipesSchema
} from '~/schemas/chats-schema'
import { RecipesAccess } from '../data-access/recipes-access'
import { RecipesOnMessagesAccess } from '../data-access/recipes-on-messages-access'
import { embedRecipeById } from './embed-recipe-use-case'
import { MessagesAccess } from '../data-access/messages-access'
import { transaction } from '../data-access/data-access'
import { CHAT_FRESHNESS_MS } from '~/constants/chat'
import { cuid } from '~/lib/createId'

/** True when a chat with this `updatedAt` is still within the freshness window. */
function isFresh(updatedAt: Date) {
  return Date.now() - updatedAt.getTime() <= CHAT_FRESHNESS_MS
}

async function embedMessageRecipes(
  messages: MessagesWithRecipes,
  userId: string
) {
  const recipes = messages.flatMap((m) => m.recipes ?? [])
  await Promise.all(recipes.map((recipe) => embedRecipeById(recipe.id, userId)))
}

/**
 * Retrieves a user's chats for a single Chat Context (browse-history view — no
 * freshness filtering).
 */
export async function getChats(userId: string, context?: ChatContext) {
  return await chatsAccess.getChatsByUserId(userId, chatContextToScope(context))
}

/**
 * The Chat History list for a user, most-recent-first.
 *
 * @param scope - Restrict to one Chat Context, or `null` for every context.
 * Note this differs from {@link getChats}, where an absent context falls back
 * to the `recipes` scope: history's unscoped list is a real, distinct view.
 */
export async function getChatHistory(userId: string, scope: ChatScope | null) {
  return await chatsAccess.getChatHistoryByUserId(userId, scope)
}

/**
 * The chat to auto-resume on entering a Chat Context: the most recent chat for
 * that context, but only if it's still within the freshness window. Returns
 * `null` when there's no chat for the context or the most recent one is stale.
 */
export async function getResumableChat(userId: string, context?: ChatContext) {
  const chat = await chatsAccess.getMostRecentChat(
    userId,
    chatContextToScope(context)
  )
  if (!chat || !isFresh(chat.updatedAt)) return null
  return chat
}

/**
 * Retrieves all messages for a specific chat
 */
export async function getMessagesById(chatId: string, userId?: string) {
  return await chatsAccess.getMessagesByChatId(chatId, userId)
}

/**
 * A Chat Context's resume state resolved in one call: the resumable chat plus
 * its messages. Callers always need both together (see {@link ResumeChatSeed}),
 * and resolving them here collapses what would otherwise be a two-round-trip
 * waterfall on the pages that seed the client cache.
 */
export async function getResumableChatWithMessages(
  userId: string,
  context?: ChatContext
) {
  const chat = await chatsAccess.getMostRecentChatWithMessages(
    userId,
    chatContextToScope(context)
  )
  if (!chat || !isFresh(chat.updatedAt)) {
    return { resumable: null, messages: null }
  }

  // Split the single row back into the two shapes the client seeds under
  // `chats.getResumableChat` and `chats.getMessagesById`, so a later client
  // refetch of either key returns the same shape it was seeded with.
  const { messages, ...resumable } = chat
  return { resumable, messages: { ...resumable, messages } }
}

/**
 * Upserts a chat by either adding messages to an existing chat or creating a new one
 */
export async function upsertChat(
  chatId: string | undefined,
  messages: z.infer<typeof messagesWithRecipesSchema>,
  userId: string,
  context?: ChatContext,
  filterIds?: string[],
  revision?: number,
  replyToMessageId?: string
) {
  if (chatId) {
    const existing = await chatsAccess.getChatById(chatId, userId)
    if (
      (!existing && revision !== undefined) ||
      (existing && existing.revision !== (revision ?? 0))
    )
      throw chatChanged()
    if (existing && (replyToMessageId || isFresh(existing.updatedAt))) {
      if (replyToMessageId) {
        await persistEditedReply(
          chatId,
          replyToMessageId,
          messages,
          userId,
          revision
        )
      } else if (
        !(await chatsAccess.addMessages(chatId, messages, userId, revision))
      ) {
        throw chatChanged()
      }

      await embedMessageRecipes(messages, userId)

      return {
        success: true,
        message: 'successfully added messages'
      } as const
    }
  }

  if (replyToMessageId) throw chatChanged()
  // Create new chat with all messages, scoped to the current context.
  const scope = chatContextToScope(context)
  const newChat = await chatsAccess.createChatWithMessages({
    userId,
    messages,
    filterIds,
    page: scope.page,
    recipeId: scope.recipeId
  })

  await embedMessageRecipes(messages, userId)

  return {
    success: true,
    message: 'successfully created a chat',
    chatId: newChat.id
  } as const
}

async function persistEditedReply(
  chatId: string,
  replyToMessageId: string,
  messages: MessagesWithRecipes,
  userId: string,
  revision?: number
) {
  if (messages.length !== 1 || messages[0].role !== 'assistant') {
    throw new TRPCError({ code: 'BAD_REQUEST' })
  }

  await transaction(async (tx) => {
    const chats = new ChatsAccess(tx)
    if (
      !(await chats.lockForWrite(chatId, userId, revision ?? 0)) ||
      !(await chats.isLastMessage(chatId, replyToMessageId))
    )
      throw chatChanged()

    await chats.insertMessages(
      chatId,
      userId,
      messages,
      await chats.nextMessageTime(chatId)
    )
  })
}

function chatChanged() {
  return new TRPCError({ code: 'CONFLICT', message: 'The chat has changed.' })
}

/**
 * Processes a generated recipe by updating the recipe with ingredients and instructions,
 * creating associated messages, and establishing the recipe-message relationship
 */
export async function generated(data: Generated, userId: string) {
  const { prompt, generated } = data
  const {
    id,
    name,
    ingredients,
    content,
    instructions,
    messageId,
    chatId: requestedChatId,
    ...rest
  } = generated

  // Re-check the requested chat's freshness. If it's gone stale, don't append —
  // start a new chat scoped to the same context. The effective id is returned so
  // the client adopts it instead of trusting its pre-minted cuid.
  const existing = await chatsAccess.getChatById(requestedChatId, userId)
  if (
    (!existing && data.revision !== undefined) ||
    (existing && existing.revision !== (data.revision ?? 0))
  )
    throw chatChanged()
  const isStale = !!existing && !isFresh(existing.updatedAt)
  const chatId = isStale ? cuid() : requestedChatId
  // No row yet for this id: either the client minted it, or we just minted a
  // replacement for a stale chat.
  const isNewChat = !existing || isStale
  const scope = chatContextToScope(data.context)

  await transaction(async (tx) => {
    const chats = new ChatsAccess(tx)
    if (isNewChat) {
      await chats.createChatShell(chatId, userId, scope)
    } else if (
      !(await chats.lockForWrite(chatId, userId, data.revision ?? 0))
    ) {
      throw chatChanged()
    }

    // Upsert recipe — create if it doesn't exist yet, update if it does
    await new RecipesAccess(tx).upsertRecipeWithIngredientsAndInstructions(id, {
      ...rest,
      name,
      userId,
      ingredients,
      instructions
    })

    // Create messages
    const start = await chats.nextMessageTime(chatId)
    await new MessagesAccess(tx).createMessages([
      {
        ...prompt,
        createdAt: new Date(start),
        role: 'user',
        chatId,
        generatedPrompt: true
      },
      {
        content,
        id: messageId,
        role: 'assistant',
        createdAt: new Date(start + 1),
        chatId
      }
    ])

    // Create recipe-message relationship
    await new RecipesOnMessagesAccess(tx).create(id, messageId)
  })

  await embedRecipeById(id, userId)

  return {
    success: true,
    message: 'successfully created a recipe',
    chatId
  } as const
}

export async function editChatMessage(input: EditChatMessage, userId: string) {
  const edit = editChatMessageSchema.parse(input)
  const chatId = edit.chatId ?? cuid()

  return transaction(async (tx) => {
    const chats = new ChatsAccess(tx)
    const messages = new MessagesAccess(tx)
    if (!edit.chatId) {
      await chats.createChatShell(
        chatId,
        userId,
        chatContextToScope(edit.context),
        edit.filterIds
      )
    }
    if (!(await chats.lockForWrite(chatId, userId, edit.revision, true)))
      throw chatChanged()
    const stored = await chats.getMessageSequence(chatId)
    const cutoff = stored.findIndex(({ id }) => id === edit.messageId)
    const retained = cutoff === -1 ? stored : stored.slice(0, cutoff + 1)
    const selected = stored[cutoff] ?? edit.transcript?.at(-1)
    if (selected?.id !== edit.messageId || !isEditableMessage(selected)) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'This message cannot be edited.'
      })
    }

    if (edit.transcript) {
      await persistMissingMessages(messages, chatId, edit, retained)
    }
    if (cutoff !== -1) {
      await messages.updateMessage(edit.messageId, {
        content: edit.content,
        generatedPrompt: false
      })
      await messages.deleteMessages(
        stored.slice(cutoff + 1).map(({ id }) => id)
      )
    }
    const chat = await chats.getMessagesByChatId(chatId, userId)
    if (!chat) throw new TRPCError({ code: 'NOT_FOUND' })
    return chat
  })
}

/** Keep visible stopped replies in their place when the surrounding chat is edited. */
async function persistMissingMessages(
  messages: MessagesAccess,
  chatId: string,
  edit: EditChatMessage,
  retained: Awaited<ReturnType<ChatsAccess['getMessageSequence']>>
) {
  const transcript = edit.transcript ?? []
  const storedById = new Map(retained.map((message) => [message.id, message]))
  const known = transcript.filter(({ id }) => storedById.has(id))
  if (
    transcript.at(-1)?.id !== edit.messageId ||
    known.length !== retained.length ||
    known.some(({ id }, index) => id !== retained[index].id)
  )
    throw chatChanged()

  if (known.length === transcript.length) return

  const pending = []
  let previousTime =
    (retained[0]?.createdAt.getTime() ?? Date.now()) - transcript.length
  for (const message of transcript) {
    const stored = storedById.get(message.id)
    const storedTime = stored?.createdAt.getTime() ?? 0
    const time = Math.max(storedTime, previousTime + 1)
    const createdAt = new Date(time)
    if (!stored) {
      const isEdited = message.id === edit.messageId
      pending.push({
        ...message,
        content: isEdited ? edit.content : message.content,
        generatedPrompt: isEdited ? false : message.generatedPrompt,
        createdAt,
        chatId
      })
    } else if (time !== storedTime) {
      await messages.updateMessage(stored.id, { createdAt })
    }
    previousTime = time
  }
  await messages.createMessages(pending)
}
