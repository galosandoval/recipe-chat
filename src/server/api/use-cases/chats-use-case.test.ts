/**
 * @jest-environment node
 */
import {
  editChatMessage,
  generated,
  getChats,
  getMessagesById,
  getResumableChat,
  getResumableChatWithMessages,
  upsertChat
} from '~/server/api/use-cases/chats-use-case'
import type {
  ChatContext,
  Generated,
  MessagesWithRecipes
} from '~/schemas/chats-schema'
import { embedSignature } from '~/lib/embeddings'
import {
  testPrisma,
  truncateAll,
  createTestUser,
  createTestRecipe
} from '~/server/api/test-db'

// Only the OpenAI embedding call is mocked; the rest runs against the test DB.
jest.mock('~/lib/embeddings', () => ({
  ...jest.requireActual('~/lib/embeddings'),
  embedSignature: jest.fn()
}))

const mockedEmbed = embedSignature as jest.MockedFunction<typeof embedSignature>

beforeEach(async () => {
  mockedEmbed.mockReset()
  mockedEmbed.mockResolvedValue(new Array(1536).fill(0))
  await truncateAll()
})

afterAll(async () => {
  await testPrisma.$disconnect()
})

let msgCounter = 0
/** A minimal user+assistant exchange (no recipes) for persistence assertions. */
function makeMessages(): MessagesWithRecipes {
  const now = new Date()
  const n = msgCounter++
  return [
    {
      id: `user-${n}`,
      content: `question ${n}`,
      role: 'user',
      createdAt: now,
      updatedAt: now,
      recipes: []
    },
    {
      id: `assistant-${n}`,
      content: `answer ${n}`,
      role: 'assistant',
      createdAt: now,
      updatedAt: now,
      recipes: []
    }
  ]
}

/** Backdate a chat's `updatedAt` past the 2-hour freshness window. */
async function ageChat(chatId: string) {
  await testPrisma.$executeRawUnsafe(
    `UPDATE "Chat" SET "updatedAt" = NOW() - INTERVAL '3 hours' WHERE id = $1`,
    chatId
  )
}

const listContext: ChatContext = { page: 'list' }
const pantryContext: ChatContext = { page: 'pantry' }

function recipeDetailContext(recipe: {
  id: string
  name: string
  slug: string
}): ChatContext {
  return {
    page: 'recipe-detail',
    recipe: {
      id: recipe.id,
      name: recipe.name,
      slug: recipe.slug,
      description: null,
      ingredients: [],
      cuisine: null,
      course: null
    }
  }
}

describe('upsertChat() context scoping', () => {
  it('persists the given context (page + recipeId) on chat creation', async () => {
    const user = await createTestUser()
    const recipe = await createTestRecipe(user.id)

    const res = await upsertChat(
      { messages: makeMessages(), context: recipeDetailContext(recipe) },
      user.id
    )

    expect(res.chatId).toBeDefined()
    const row = await testPrisma.chat.findUnique({
      where: { id: res.chatId }
    })
    expect(row).toMatchObject({ page: 'recipe-detail', recipeId: recipe.id })
  })

  it('appends in place when the target chat is fresh (returns no new chatId)', async () => {
    const user = await createTestUser()
    const created = await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )

    const res = await upsertChat(
      {
        messages: makeMessages(),
        context: listContext,
        chatId: created.chatId,
        expectedUpdatedAt: (await getMessagesById(
          created.chatId!
        ))!.updatedAt.getTime()
      },
      user.id
    )

    expect('chatId' in res).toBe(false)
    const messages = await testPrisma.message.count({
      where: { chatId: created.chatId }
    })
    expect(messages).toBe(4)
  })

  it('starts a new chat scoped to the same context when the target is stale', async () => {
    const user = await createTestUser()
    const created = await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )
    await ageChat(created.chatId!)

    const res = await upsertChat(
      {
        messages: makeMessages(),
        context: listContext,
        chatId: created.chatId,
        expectedUpdatedAt: (await getMessagesById(
          created.chatId!
        ))!.updatedAt.getTime()
      },
      user.id
    )

    expect(res.chatId).toBeDefined()
    expect(res.chatId).not.toBe(created.chatId)
    const newChat = await testPrisma.chat.findUnique({
      where: { id: res.chatId }
    })
    expect(newChat).toMatchObject({ page: 'list', recipeId: null })
    // Original chat untouched — its messages weren't appended to.
    const oldCount = await testPrisma.message.count({
      where: { chatId: created.chatId }
    })
    expect(oldCount).toBe(2)
  })
})

describe('getResumableChat()', () => {
  it('returns the most recent chat for a context within the freshness window', async () => {
    const user = await createTestUser()
    const created = await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )

    const resumable = await getResumableChat(user.id, listContext)
    expect(resumable?.id).toBe(created.chatId)
  })

  it('returns null when the most recent chat is stale', async () => {
    const user = await createTestUser()
    const created = await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )
    await ageChat(created.chatId!)

    const resumable = await getResumableChat(user.id, listContext)
    expect(resumable).toBeNull()
  })

  it('returns null when no chat exists for the context', async () => {
    const user = await createTestUser()
    await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )

    const resumable = await getResumableChat(user.id, pantryContext)
    expect(resumable).toBeNull()
  })
})

describe('getResumableChatWithMessages()', () => {
  it('returns the resumable chat and its messages together', async () => {
    const user = await createTestUser()
    const created = await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )

    const { resumable, messages } = await getResumableChatWithMessages(
      user.id,
      listContext
    )
    expect(resumable?.id).toBe(created.chatId)
    expect(messages?.id).toBe(created.chatId)
    expect(messages?.messages).toHaveLength(2)
  })

  it('matches getResumableChat + getMessagesById field-for-field', async () => {
    const user = await createTestUser()
    await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )

    const combined = await getResumableChatWithMessages(user.id, listContext)
    const resumable = await getResumableChat(user.id, listContext)
    const messages = await getMessagesById(resumable!.id)

    expect(combined.resumable).toStrictEqual(resumable)
    expect(combined.messages).toStrictEqual(messages)
  })

  it('returns nulls when the most recent chat is stale', async () => {
    const user = await createTestUser()
    const created = await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )
    await ageChat(created.chatId!)

    const seed = await getResumableChatWithMessages(user.id, listContext)
    expect(seed).toStrictEqual({ resumable: null, messages: null })
  })
})

describe('getChats() context filtering', () => {
  it('returns only the requested context and is unaffected by staleness', async () => {
    const user = await createTestUser()
    const listChat = await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )
    await upsertChat(
      { messages: makeMessages(), context: pantryContext },
      user.id
    )
    // Age the list chat — browse-history still shows it.
    await ageChat(listChat.chatId!)

    const listChats = await getChats(user.id, listContext)
    expect(listChats).toHaveLength(1)
    expect(listChats[0].id).toBe(listChat.chatId)

    const pantryChats = await getChats(user.id, pantryContext)
    expect(pantryChats).toHaveLength(1)
    expect(pantryChats[0].page).toBe('pantry')
  })
})

let genCounter = 0
function makeGenerated(chatId: string, context?: ChatContext): Generated {
  const n = genCounter++
  return {
    prompt: {
      content: `make me dish ${n}`,
      role: 'user',
      id: `gen-prompt-${n}`,
      createdAt: new Date(),
      updatedAt: new Date()
    },
    generated: {
      content: 'here you go',
      id: `gen-recipe-${n}`,
      name: `Dish ${n}`,
      ingredients: ['1 lb chicken'],
      instructions: ['Cook it'],
      prepMinutes: 10,
      cookMinutes: 20,
      servings: 4,
      cuisine: 'thai',
      course: 'dinner',
      dietTags: [],
      flavorTags: [],
      mainIngredients: ['chicken'],
      techniques: ['stir-fry'],
      messageId: `gen-msg-${n}`,
      chatId
    },
    ...(context ? { context } : {})
  }
}

describe('generated() context scoping', () => {
  it('persists the context on chat creation and returns the effective chatId', async () => {
    const user = await createTestUser()
    const recipe = await createTestRecipe(user.id)
    const chatId = 'gen-chat-new'

    const res = await generated(
      makeGenerated(chatId, recipeDetailContext(recipe)),
      user.id
    )

    expect(res.chatId).toBe(chatId)
    const row = await testPrisma.chat.findUnique({ where: { id: chatId } })
    expect(row).toMatchObject({ page: 'recipe-detail', recipeId: recipe.id })
  })

  it('swaps to a new chat (new effective chatId) when the target is stale', async () => {
    const user = await createTestUser()
    // Seed a fresh chat, then age it.
    const seeded = await upsertChat(
      { messages: makeMessages(), context: listContext },
      user.id
    )
    await ageChat(seeded.chatId!)

    const res = await generated(
      {
        ...makeGenerated(seeded.chatId!, listContext),
        expectedUpdatedAt: (await getMessagesById(
          seeded.chatId!
        ))!.updatedAt.getTime()
      },
      user.id
    )

    expect(res.chatId).toBeDefined()
    expect(res.chatId).not.toBe(seeded.chatId)
    const newChat = await testPrisma.chat.findUnique({
      where: { id: res.chatId }
    })
    expect(newChat).toMatchObject({ page: 'list', recipeId: null })
  })
})

describe('recipe deletion cascade', () => {
  it('deletes a recipe-detail chat when its recipe is deleted', async () => {
    const user = await createTestUser()
    const recipe = await createTestRecipe(user.id)
    const created = await upsertChat(
      { messages: makeMessages(), context: recipeDetailContext(recipe) },
      user.id
    )

    await testPrisma.recipe.delete({ where: { id: recipe.id } })

    const chat = await testPrisma.chat.findUnique({
      where: { id: created.chatId }
    })
    expect(chat).toBeNull()
    const messages = await testPrisma.message.count({
      where: { chatId: created.chatId }
    })
    expect(messages).toBe(0)
  })
})

describe('generated()', () => {
  it('persists facets + servings threaded through the Generate payload', async () => {
    const user = await createTestUser()

    const data: Generated = {
      prompt: {
        content: 'make me thai basil chicken',
        role: 'user',
        id: 'prompt-1',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      generated: {
        content: 'here you go',
        id: 'gen-recipe-1',
        name: 'Thai Basil Chicken',
        ingredients: ['1 lb chicken'],
        instructions: ['Stir-fry the chicken'],
        prepMinutes: 10,
        cookMinutes: 20,
        servings: 4,
        cuisine: 'thai',
        course: 'dinner',
        dietTags: ['gluten-free'],
        flavorTags: ['spicy'],
        mainIngredients: ['chicken'],
        techniques: ['stir-fry'],
        messageId: 'msg-1',
        chatId: 'chat-1'
      }
    }

    await generated(data, user.id)

    const row = await testPrisma.recipe.findUnique({
      where: { id: 'gen-recipe-1' }
    })

    expect(row).toMatchObject({
      servings: 4,
      cuisine: 'thai',
      course: 'dinner',
      dietTags: ['gluten-free'],
      flavorTags: ['spicy'],
      mainIngredients: ['chicken'],
      techniques: ['stir-fry']
    })
  })
})

describe('editChatMessage()', () => {
  it('rejects an edit when another tab appended an unseen reply', async () => {
    const user = await createTestUser()
    const [typed] = makeMessages()
    const chat = await upsertChat({ messages: [typed] }, user.id)
    const chatId = chat.chatId!
    const before = await getMessagesById(chatId)
    await upsertChat(
      {
        messages: makeMessages(),
        chatId,
        expectedUpdatedAt: chat.updatedAt.getTime()
      },
      user.id
    )
    const latest = await getMessagesById(chatId)
    await expect(
      editChatMessage(
        {
          chatId,
          messageId: typed.id,
          content: 'replacement',
          expectedUpdatedAt: before!.updatedAt.getTime()
        },
        user.id
      )
    ).rejects.toMatchObject({ code: 'CONFLICT' })
    expect(await getMessagesById(chatId)).toEqual(latest)
  })

  it('replaces a typed Message and removes its suffix, preserving a saved Recipe', async () => {
    const user = await createTestUser()
    const recipe = await createTestRecipe(user.id)
    const earlier = makeMessages()
    const later = makeMessages()
    const chat = await upsertChat({ messages: [...earlier, ...later] }, user.id)
    if (!('chatId' in chat) || !chat.chatId) throw new Error('Chat not created')
    const chatId = chat.chatId
    await testPrisma.recipesOnMessages.create({
      data: { recipeId: recipe.id, messageId: later[1].id }
    })

    await editChatMessage(
      {
        chatId,
        messageId: later[0].id,
        content: '  corrected question  ',
        expectedUpdatedAt: chat.updatedAt.getTime()
      },
      user.id
    )

    const updated = await getMessagesById(chatId)
    expect(
      updated?.messages.map(({ id, content }) => ({ id, content }))
    ).toEqual([
      ...earlier.map(({ id, content }) => ({ id, content })),
      { id: later[0].id, content: 'corrected question' }
    ])
    expect(
      await testPrisma.recipe.findUnique({ where: { id: recipe.id } })
    ).toMatchObject({ saved: true })
  })
  it('allows a typed legacy prompt with no corresponding Recipe', async () => {
    const user = await createTestUser()
    const chat = await testPrisma.chat.create({ data: { userId: user.id } })
    const typed = await testPrisma.message.create({
      data: {
        chatId: chat.id,
        role: 'user',
        content: 'Generate a recipe for Tacos: vegetarian'
      }
    })
    const saved = await editChatMessage(
      {
        chatId: chat.id,
        messageId: typed.id,
        expectedUpdatedAt: chat.updatedAt.getTime(),
        content: 'Vegetarian tacos'
      },
      user.id
    )
    expect(saved.messages[0].content).toBe('Vegetarian tacos')
  })

  it('rejects another owner, generated prompts, blank edits, and stale writes', async () => {
    const user = await createTestUser()
    const other = await createTestUser()
    const [typed, reply] = makeMessages()
    const chat = await upsertChat({ messages: [typed, reply] }, user.id)
    if (!('chatId' in chat) || !chat.chatId) throw new Error('Chat not created')
    const chatId = chat.chatId
    const legacyPrompt = await testPrisma.message.create({
      data: {
        chatId,
        role: 'user',
        content: 'Generar una receta para  Tacos: Frijoles'
      }
    })
    const recipe = await createTestRecipe(user.id, { name: 'Tacos' })
    await testPrisma.message.create({
      data: {
        chatId,
        role: 'assistant',
        content: 'Tacos',
        createdAt: new Date(legacyPrompt.createdAt.getTime() + 1),
        recipes: { create: { recipeId: recipe.id } }
      }
    })
    const request = {
      chatId,
      messageId: typed.id,
      expectedUpdatedAt: chat.updatedAt.getTime(),
      content: 'Changed'
    }
    const original = await getMessagesById(chatId)

    await expect(editChatMessage(request, other.id)).rejects.toMatchObject({
      code: 'CONFLICT'
    })
    await expect(
      editChatMessage({ ...request, messageId: legacyPrompt.id }, user.id)
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    await expect(
      editChatMessage({ ...request, content: '   ' }, user.id)
    ).rejects.toThrow()
    await expect(getMessagesById(chatId)).resolves.toEqual(original)

    await editChatMessage(request, user.id)
    await expect(
      upsertChat(
        {
          messages: makeMessages(),
          chatId,
          expectedUpdatedAt: chat.updatedAt.getTime()
        },
        user.id
      )
    ).rejects.toMatchObject({ code: 'CONFLICT' })
    await expect(getMessagesById(chatId)).resolves.toMatchObject({
      messages: [{ id: typed.id, content: 'Changed' }]
    })
  })

  it('keeps an earlier stopped reply when editing a later persisted Message', async () => {
    const user = await createTestUser()
    const earlier = makeMessages()
    const latest = makeMessages()
    const chat = await upsertChat({ messages: latest }, user.id)
    if (!('chatId' in chat) || !chat.chatId) throw new Error('Chat not created')
    const chatId = chat.chatId

    await editChatMessage(
      {
        chatId,
        messageId: latest[0].id,
        content: 'replacement',
        expectedUpdatedAt: chat.updatedAt.getTime(),
        transcript: [...earlier, latest[0]]
      },
      user.id
    )

    const reopened = await getMessagesById(chatId)
    expect(reopened?.messages.map(({ id }) => id)).toEqual([
      earlier[0].id,
      earlier[1].id,
      latest[0].id
    ])
  })

  it('rolls back the timestamp and pending messages when a transcript write fails', async () => {
    const user = await createTestUser()
    const typed = makeMessages()[0]
    const chat = await upsertChat({ messages: [typed] }, user.id)
    if (!('chatId' in chat) || !chat.chatId) throw new Error('Chat not created')
    const chatId = chat.chatId
    const pending = makeMessages()[0]
    const original = await getMessagesById(chatId)
    await expect(
      editChatMessage(
        {
          chatId,
          messageId: pending.id,
          content: 'replacement',
          expectedUpdatedAt: chat.updatedAt.getTime(),
          transcript: [typed, pending, pending]
        },
        user.id
      )
    ).rejects.toThrow()
    await expect(getMessagesById(chatId)).resolves.toEqual(original)
  })
})
