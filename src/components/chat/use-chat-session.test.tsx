import { act, renderHook } from '@testing-library/react'
import * as aiReact from '@ai-sdk/react'
import { api } from '~/trpc/react'
import { toast } from '~/components/toast'
import { useChatStore } from './chat-store'
import { useChatSession } from './use-chat-session'
import { STREAM_TIMEOUT } from '~/constants/chat'
import type { MessageWithRecipes, RecipeDTO } from '~/schemas/chats-schema'

jest.mock('next-auth/react', () => ({
  useSession: () => ({
    status: 'authenticated',
    data: { user: { id: 'user-1' } }
  })
}))

jest.mock('~/hooks/use-translations', () => ({
  useTranslations: () => ({
    chat: {
      generateRecipe: 'Generate a recipe for',
      generationIncomplete: 'Recipe generation incomplete'
    }
  })
}))

jest.mock('~/components/toast', () => ({
  toast: { error: jest.fn(), success: jest.fn() }
}))

// Fake transport: the ai-sdk useChat is substituted so a whole turn can be
// driven without the network. The test reads `lastOptions` to fire onFinish.
jest.mock('@ai-sdk/react', () => {
  const state: { messages: unknown[]; status: string; lastOptions: unknown } = {
    messages: [],
    status: 'ready',
    lastOptions: null
  }
  const append = jest.fn(async () => null)
  const stop = jest.fn()
  const setMessages = jest.fn()
  return {
    useChat: (options: unknown) => {
      state.lastOptions = options
      return {
        messages: state.messages,
        append,
        stop,
        status: state.status,
        setMessages
      }
    },
    __transport: { state, append, stop, setMessages }
  }
})

/**
 * The mutable stand-in for the `getMessagesById` query result. `status` stays a
 * `string` rather than React Query's union so tests can park it on `'idle'`.
 */
type MockMessagesQuery = { status: string; data: unknown; error: unknown }

/** The `__`-prefixed handles the `~/trpc/react` mock exposes to assertions. */
type MockApiHandles = {
  __upsertMutate: jest.Mock
  __generatedMutate: jest.Mock
  __messagesQuery: MockMessagesQuery
}

jest.mock('~/trpc/react', () => {
  const upsertMutate = jest.fn(async () => ({ updatedAt: new Date() }))
  const generatedMutate = jest.fn(async () => ({ updatedAt: new Date() }))
  const invalidate = jest.fn()
  const getData = jest.fn(() => [])
  // Stands in for the getMessagesById cache entry: tests set it to a resolved
  // chat, and its identity stays stable across renders exactly as a cached
  // React Query result does.
  const messagesQuery: MockMessagesQuery = {
    status: 'idle',
    data: undefined,
    error: null
  }
  const utils = {
    chats: { getMessagesById: { invalidate } },
    recipes: { invalidate },
    filters: { getByUserId: { getData } }
  }
  return {
    api: {
      useUtils: () => utils,
      chats: {
        editMessage: { useMutation: () => ({ mutateAsync: jest.fn() }) },
        upsert: { useMutation: () => ({ mutateAsync: upsertMutate }) },
        generated: { useMutation: () => ({ mutateAsync: generatedMutate }) },
        getMessagesById: {
          useQuery: () => messagesQuery
        }
      },
      filters: {
        getByUserId: {
          useQuery: () => ({ data: [], status: 'success' }),
          getData
        }
      },
      __upsertMutate: upsertMutate,
      __generatedMutate: generatedMutate,
      __messagesQuery: messagesQuery
    }
  }
})

const transport = (
  aiReact as unknown as { __transport: ReturnType<() => unknown> }
).__transport as {
  state: { messages: unknown[]; status: string; lastOptions: unknown }
  append: jest.Mock
  stop: jest.Mock
  setMessages: jest.Mock
}
const {
  __upsertMutate: upsertMutate,
  __generatedMutate: generatedMutate,
  __messagesQuery: messagesQuery
} = api as unknown as MockApiHandles

function fireOnFinish(message: {
  content?: string
  toolInvocations?: unknown[]
}) {
  const options = transport.state.lastOptions as {
    onFinish: (m: unknown) => void
  }
  act(() => {
    options.onFinish({ content: message.content ?? '', ...message })
  })
}

function card(name: string, id: string): RecipeDTO {
  return {
    id,
    name,
    slug: name.toLowerCase(),
    description: 'A tasty ' + name,
    ingredients: [],
    instructions: [],
    prepMinutes: null,
    cookMinutes: null,
    servings: null,
    cuisine: 'thai',
    course: 'main',
    dietTags: [],
    flavorTags: [],
    mainIngredients: [],
    techniques: [],
    saved: false
  }
}

function userMessage(id: string): MessageWithRecipes {
  return {
    id,
    content: 'stored message',
    role: 'user',
    chatId: 'chat-1',
    createdAt: new Date(),
    updatedAt: new Date(),
    recipes: []
  }
}

function assistantWithCard(name: string, id: string): MessageWithRecipes {
  return {
    id: 'assistant-options',
    content: 'here are options',
    role: 'assistant',
    chatId: '',
    createdAt: new Date(),
    updatedAt: new Date(),
    recipes: [card(name, id)]
  }
}

beforeEach(() => {
  useChatStore.getState().reset()
  messagesQuery.status = 'idle'
  messagesQuery.data = undefined
  messagesQuery.error = null
  transport.state.messages = []
  transport.state.status = 'ready'
  transport.append.mockClear()
  transport.stop.mockClear()
  transport.setMessages.mockClear()
  upsertMutate.mockClear()
  generatedMutate.mockClear()
  ;(toast.error as jest.Mock).mockClear()
})

describe('useChatSession', () => {
  it('sends the general Chat conflict and retains both explanation and alternatives', () => {
    const { result } = renderHook(() => useChatSession({ generalChat: true }))
    const content = 'I cannot eat walnuts. Suggest a walnut pesto dinner.'
    act(() => result.current.sendMessage(content))
    const options = transport.state.lastOptions as {
      experimental_prepareRequestBody: (input: {
        messages: MessageWithRecipes[]
      }) => unknown
    }
    expect(
      options.experimental_prepareRequestBody({
        messages: useChatStore.getState().messages
      })
    ).toMatchObject({
      generalChat: true,
      context: { page: 'recipes' },
      messages: [{ role: 'user', content }]
    })

    const explanation =
      'Walnuts conflict with your restriction. Try seeds instead.'
    const recipes = [
      { name: 'Pumpkin seed pesto' },
      { name: 'Sunflower seed pesto' }
    ]
    fireOnFinish({
      content: explanation,
      toolInvocations: [
        {
          toolName: 'generateRecipeOptions',
          result: { message: 'Pesto options', recipes }
        }
      ]
    })
    expect(useChatStore.getState().messages.at(-1)).toMatchObject({
      role: 'assistant',
      content: explanation,
      recipes
    })
  })

  it('sends a Message and streams a happy turn, persisting via upsert', () => {
    const { result } = renderHook(() => useChatSession())

    act(() => result.current.sendMessage('give me taco ideas'))

    // The user Message is added and the transport is invoked.
    const afterSend = useChatStore.getState().messages
    expect(afterSend).toHaveLength(1)
    expect(afterSend[0].role).toBe('user')
    expect(transport.append).toHaveBeenCalledTimes(1)

    fireOnFinish({
      toolInvocations: [
        {
          toolName: 'generateRecipeOptions',
          args: { message: 'here you go' },
          result: {
            message: 'here you go',
            recipes: [{ name: 'Tacos', description: 'quick tacos' }]
          }
        }
      ]
    })

    const messages = useChatStore.getState().messages
    expect(messages).toHaveLength(2)
    expect(messages[1].role).toBe('assistant')
    expect(messages[1].recipes.map((r) => r.name)).toEqual(['Tacos'])
    expect(useChatStore.getState().isStreaming).toBe(false)

    expect(upsertMutate).toHaveBeenCalledTimes(1)
    const payload = upsertMutate.mock.calls[0][0]
    expect(payload.messages).toHaveLength(2)
    expect(generatedMutate).not.toHaveBeenCalled()
  })

  it('expands a Recipe Option keeping the tapped card id and records it', () => {
    useChatStore.setState({ messages: [assistantWithCard('Curry', 'card-id')] })
    const { result } = renderHook(() => useChatSession())

    act(() =>
      result.current.generateRecipe('card-id', 'Curry', 'A tasty Curry')
    )

    expect(useChatStore.getState().pendingExpandRecipeId).toBe('card-id')
    expect(useChatStore.getState().isStreaming).toBe(true)

    fireOnFinish({
      toolInvocations: [
        {
          toolName: 'expandRecipe',
          args: {
            recipeName: 'Curry',
            details: {
              ingredients: ['coconut milk'],
              instructions: ['simmer'],
              servings: 4
            },
            message: ''
          }
        }
      ]
    })

    const messages = useChatStore.getState().messages
    const expanded = messages.at(-1)
    expect(expanded?.recipes[0].id).toBe('card-id')
    expect(expanded?.recipes[0].ingredients).toEqual(['coconut milk'])
    expect(useChatStore.getState().pendingExpandRecipeId).toBeNull()

    expect(generatedMutate).toHaveBeenCalledTimes(1)
    expect(generatedMutate.mock.calls[0][0].generated.id).toBe('card-id')
    expect(upsertMutate).not.toHaveBeenCalled()
  })

  it('rolls back the trailing Messages when an expansion fails', () => {
    useChatStore.setState({ messages: [assistantWithCard('Curry', 'card-id')] })
    const { result } = renderHook(() => useChatSession())
    act(() => {
      result.current.generateRecipe('card-id', 'Curry', 'A tasty Curry')
      useChatStore.getState().addMessage({
        ...assistantWithCard('Curry', 'card-id'),
        id: 'assistant-placeholder',
        content: '',
        recipes: []
      })
    })

    fireOnFinish({
      toolInvocations: [
        {
          toolName: 'expandRecipe',
          args: {
            recipeName: 'Curry',
            details: { ingredients: [], instructions: [], servings: 4 }
          }
        }
      ]
    })

    const messages = useChatStore.getState().messages
    expect(messages.map((m) => m.id)).toEqual(['assistant-options'])
    expect(useChatStore.getState().pendingExpandRecipeId).toBeNull()
    expect(toast.error).toHaveBeenCalledWith('Recipe generation incomplete')
    expect(upsertMutate).not.toHaveBeenCalled()
    expect(generatedMutate).not.toHaveBeenCalled()
  })

  it('refills an emptied store from the already-cached Messages', () => {
    // Re-entering /chat clears the store (useResumeChat) and re-adopts the same
    // chat in the same commit, so the query result never changes identity. A
    // sync keyed only on that result would leave the screen on its loader.
    messagesQuery.status = 'success'
    messagesQuery.data = {
      updatedAt: new Date(),
      messages: [userMessage('stored-1')],
      filterIds: []
    }
    useChatStore.setState({ chatId: 'chat-1' })

    renderHook(() => useChatSession())
    expect(useChatStore.getState().messages).toHaveLength(1)

    act(() => useChatStore.getState().clearMessages())

    expect(useChatStore.getState().messages.map((m) => m.id)).toEqual([
      'stored-1'
    ])
  })

  it('keeps the first Message sent into a Chat whose cached Messages are empty', () => {
    // The store stays empty after the refill, so sending is itself what flips it
    // to non-empty. Re-syncing on that flip would write the cached empty list
    // back over the Message the user just sent.
    messagesQuery.status = 'success'
    messagesQuery.data = { updatedAt: new Date(), messages: [], filterIds: [] }
    useChatStore.setState({ chatId: 'chat-1' })

    renderHook(() => useChatSession())
    expect(useChatStore.getState().messages).toHaveLength(0)

    act(() => useChatStore.getState().addMessage(userMessage('sent-1')))

    expect(useChatStore.getState().messages.map((m) => m.id)).toEqual([
      'sent-1'
    ])
  })

  it('runs one stream-timeout watchdog that cleans up a stuck stream', () => {
    jest.useFakeTimers()
    try {
      useChatStore.setState({
        messages: [assistantWithCard('Curry', 'card-id')]
      })
      const { result } = renderHook(() => useChatSession())

      act(() =>
        result.current.generateRecipe('card-id', 'Curry', 'A tasty Curry')
      )
      expect(useChatStore.getState().isStreaming).toBe(true)

      act(() => {
        jest.advanceTimersByTime(STREAM_TIMEOUT)
      })

      expect(transport.stop).toHaveBeenCalledTimes(1)
      expect(useChatStore.getState().isStreaming).toBe(false)
      expect(useChatStore.getState().pendingExpandRecipeId).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })
})
