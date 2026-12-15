import { generatedRecipeName } from '~/lib/build-generate-recipe-content'
import type { Prisma } from '~/generated/prisma/client'
import type { MessagesWithRecipes } from '~/schemas/chats-schema'
import { DataAccess } from './data-access'
import type { ChatScope, CreateChatWithMessages } from '~/schemas/chats-schema'
import { slugify } from '~/lib/utils'
import { toRecipeWriteData } from '~/schemas/recipes-schema'
import { ingredientStringToCreatePayload } from '~/lib/parse-ingredient'

const messageOrder = [
  { createdAt: 'asc' },
  { role: 'asc' },
  { id: 'asc' }
] satisfies Prisma.MessageOrderByWithRelationInput[]

/**
 * The message tree a chat surface needs to render a conversation: messages in
 * send order, each with its fully-hydrated recipes.
 */
const messagesInclude = {
  messages: {
    orderBy: messageOrder,
    include: {
      recipes: {
        include: {
          recipe: {
            include: {
              ingredients: true,
              instructions: true
            }
          }
        }
      }
    }
  }
} as const

type StoredMessage = {
  role: string
  content: string
  generatedPrompt: boolean | null
  recipes: { recipe: { name: string } }[]
}

/** Infer legacy Generate actions only when the next reply links the named Recipe. */
function identifyGeneratedPrompts<T extends StoredMessage>(messages: T[]) {
  for (const [index, message] of messages.entries()) {
    if (message.role !== 'user' || message.generatedPrompt !== null) continue
    const reply = messages[index + 1]
    const name =
      reply?.role === 'assistant' && reply.recipes.length === 1
        ? reply.recipes[0].recipe.name
        : undefined
    message.generatedPrompt =
      !!name && generatedRecipeName(message, [name]) === name
  }
  return messages
}

export class ChatsAccess extends DataAccess {
  /**
   * Browse-history view for the chats-drawer: every chat for a user within a
   * single Chat Context, most-recent-first. No freshness filtering — stale chats
   * are still legitimate to open manually.
   */
  async getChatsByUserId(userId: string, scope: ChatScope) {
    return this.prisma.chat.findMany({
      where: {
        userId,
        page: scope.page,
        recipeId: scope.recipeId
      },
      orderBy: {
        updatedAt: 'desc'
      },
      include: {
        messages: {
          orderBy: {
            id: 'desc'
          },
          take: 1
        }
      }
    })
  }

  /**
   * The Chat History list: a user's chats, most-recent-first, each carrying just
   * what a history card renders — its opening user message and, for
   * recipe-detail chats, the recipe it belongs to.
   *
   * @param scope - Restrict to one Chat Context, or `null` for every context
   * (the unscoped `/chat` history).
   */
  async getChatHistoryByUserId(userId: string, scope: ChatScope | null) {
    return this.prisma.chat.findMany({
      where: {
        userId,
        ...(scope ? { page: scope.page, recipeId: scope.recipeId } : {})
      },
      orderBy: {
        updatedAt: 'desc'
      },
      select: {
        id: true,
        page: true,
        recipeId: true,
        updatedAt: true,
        recipe: {
          select: { name: true, slug: true }
        },
        messages: {
          where: { role: 'user' },
          orderBy: messageOrder,
          take: 1,
          select: { content: true }
        }
      }
    })
  }

  /**
   * The most recent chat for a Chat Context, used to decide auto-resume. Returns
   * the chat regardless of freshness — the 2-hour rule is applied by the caller.
   */
  async getMostRecentChat(userId: string, scope: ChatScope) {
    return this.prisma.chat.findFirst({
      where: {
        userId,
        page: scope.page,
        recipeId: scope.recipeId
      },
      orderBy: {
        updatedAt: 'desc'
      }
    })
  }

  async getChatById(chatId: string, userId?: string) {
    return this.prisma.chat.findUnique({
      where: { id: chatId, userId },
      select: { id: true, updatedAt: true }
    })
  }

  async getMessagesByChatId(chatId: string, userId?: string) {
    const chat = await this.prisma.chat.findFirst({
      where: {
        id: chatId,
        userId
      },
      include: messagesInclude
    })
    if (chat) identifyGeneratedPrompts(chat.messages)
    return chat
  }

  /**
   * {@link getMostRecentChat} with the chat's messages already included, so a
   * caller that needs both (see `getResumableChatWithMessages`) pays one query
   * instead of a find-then-find waterfall. The return shape matches
   * {@link getMessagesByChatId} so the two are interchangeable downstream.
   */
  async getMostRecentChatWithMessages(userId: string, scope: ChatScope) {
    const chat = await this.prisma.chat.findFirst({
      where: {
        userId,
        page: scope.page,
        recipeId: scope.recipeId
      },
      orderBy: {
        updatedAt: 'desc'
      },
      include: messagesInclude
    })
    if (chat) identifyGeneratedPrompts(chat.messages)
    return chat
  }

  /**
   * Creates a new chat with messages and their associated recipes
   */
  async createChatWithMessages({
    userId,
    messages,
    filterIds,
    page,
    recipeId
  }: CreateChatWithMessages) {
    return this.transaction(async (tx) => {
      // Create the chat
      const newChat = await tx.chat.create({
        data: {
          userId,
          filterIds: filterIds ?? [],
          page: page ?? 'recipes',
          recipeId: recipeId ?? null
        }
      })

      await new ChatsAccess(tx).insertMessages(
        newChat.id,
        userId,
        messages,
        newChat.createdAt.getTime()
      )
      return newChat
    })
  }

  async addMessages({
    chatId,
    messages,
    userId,
    expectedUpdatedAt,
    replyToMessageId
  }: {
    chatId: string
    messages: MessagesWithRecipes
    userId: string
    expectedUpdatedAt: number
    replyToMessageId?: string
  }) {
    return this.transaction(async (tx) => {
      const chats = new ChatsAccess(tx)
      if (
        replyToMessageId &&
        !(await chats.isLastMessage(chatId, replyToMessageId))
      )
        return null
      const updatedAt = await chats.lockForWrite(
        chatId,
        userId,
        expectedUpdatedAt
      )
      if (!updatedAt) return null
      await chats.insertMessages(
        chatId,
        userId,
        messages,
        await chats.nextMessageTime(chatId)
      )
      return updatedAt
    })
  }

  private async insertMessages(
    chatId: string,
    userId: string,
    messages: MessagesWithRecipes,
    start: number
  ) {
    for (const [index, message] of messages.entries()) {
      const created = await this.prisma.message.create({
        data: {
          content: message.content,
          role: message.role,
          generatedPrompt: false,
          createdAt: new Date(start + index),
          chatId,
          id: message.id
        }
      })
      if (message.recipes?.length) {
        await this.createRecipesForMessage(created.id, userId, message.recipes)
      }
    }
  }

  /**
   * Creates the chat row for a client-minted id, persisting the Chat Context.
   * Callers writing to an existing Chat use {@link lockForWrite}.
   */
  async createChatShell(
    chatId: string,
    userId: string,
    scope: ChatScope,
    filterIds?: string[]
  ) {
    return this.prisma.chat.create({
      data: {
        id: chatId,
        userId,
        page: scope.page,
        recipeId: scope.recipeId,
        filterIds
      }
    })
  }

  /** Serialize writes against edits and reject writes based on discarded history. */
  async lockForWrite(
    chatId: string,
    userId: string,
    expectedUpdatedAt: number
  ) {
    const updatedAt = new Date(Math.max(Date.now(), expectedUpdatedAt + 1))
    const { count } = await this.prisma.chat.updateMany({
      where: { id: chatId, userId, updatedAt: new Date(expectedUpdatedAt) },
      data: { updatedAt }
    })
    return count === 1 ? updatedAt : null
  }

  private async isLastMessage(chatId: string, messageId: string) {
    const last = await this.prisma.message.findFirst({
      where: { chatId },
      orderBy: [{ createdAt: 'desc' }, { role: 'desc' }, { id: 'desc' }],
      select: { id: true }
    })
    return last?.id === messageId
  }

  async nextMessageTime(chatId: string) {
    const { _max } = await this.prisma.message.aggregate({
      where: { chatId },
      _max: { createdAt: true }
    })
    return Math.max(Date.now(), (_max.createdAt?.getTime() ?? 0) + 1)
  }

  async getMessageSequence(chatId: string) {
    const messages = await this.prisma.message.findMany({
      where: { chatId },
      orderBy: messageOrder,
      include: { recipes: { select: { recipe: { select: { name: true } } } } }
    })
    return identifyGeneratedPrompts(messages)
  }

  /**
   * Creates recipes for a specific message
   */
  private async createRecipesForMessage(
    messageId: string,
    userId: string,
    recipes: MessagesWithRecipes[number]['recipes']
  ) {
    for (const recipe of recipes) {
      const existingRecipe = await this.prisma.recipe.findUnique({
        where: {
          id: recipe.id
        }
      })
      if (existingRecipe) {
        const { id, ingredients, instructions, ...recipeData } = recipe
        await this.prisma.recipe.update({
          where: {
            id
          },
          data: {
            ...toRecipeWriteData(recipeData),
            ingredients: {
              deleteMany: {},
              create: ingredients?.map((i: string) =>
                ingredientStringToCreatePayload(i)
              )
            },
            instructions: {
              deleteMany: {},
              create: instructions?.map((i: string) => ({
                description: i
              }))
            }
          }
        })
        await this.prisma.recipesOnMessages.create({
          data: {
            recipeId: recipe.id,
            messageId
          }
        })
      } else {
        const createdRecipe = await this.prisma.recipe.create({
          data: {
            id: recipe.id,
            name: recipe.name,
            slug: slugify(recipe.name),
            ...toRecipeWriteData(recipe),
            user: {
              connect: {
                id: userId
              }
            },
            ingredients: {
              create: recipe.ingredients?.map((i: string) =>
                ingredientStringToCreatePayload(i)
              )
            },
            instructions: {
              create: recipe.instructions?.map((i: string) => ({
                description: i
              }))
            }
          }
        })
        // Create the many-to-many relationship between recipe and message
        await this.prisma.recipesOnMessages.create({
          data: {
            recipeId: createdRecipe.id,
            messageId
          }
        })
      }
    }
  }
}

export const chatsAccess = new ChatsAccess()
