'use client'

import {
  createContext,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { useChat } from '@ai-sdk/react'
import { useSession } from 'next-auth/react'
import { api, type RouterOutputs } from '~/trpc/react'
import { useChatStore } from './chat-store'
import { useChatDrawerStore } from './chat-drawer-store'
import { useUserId } from '~/hooks/use-user-id'
import {
  useFiltersByUserId,
  selectActiveFilters,
  selectChatFilters
} from '~/hooks/use-filters-by-user-id'
import { useTranslations } from '~/hooks/use-translations'
import { toast } from '~/components/toast'
import { cuid } from '~/lib/createId'
import { userMessageDTO } from '~/lib/user-message-dto'
import {
  buildGenerateRecipeContent,
  isEditableMessage
} from '~/lib/build-generate-recipe-content'
import { STREAM_TIMEOUT } from '~/constants/chat'
import { transformStoredMessages } from './recipe-dto'
import { extractFromToolInvocations } from './extract-tool-invocations'
import {
  buildUpsertMessages,
  didMutateRecipe,
  findExpandedRecipeId,
  isFailedExpand,
  priorRecipes,
  reconcileAssistantMessage,
  rollbackExpand,
  turnHasContentToPersist
} from './chat-turn'
import type {
  MessageWithRecipes,
  UpsertChatSchema
} from '~/schemas/chats-schema'
import type { GeneratedRecipe, RecipeDetails } from '~/schemas/messages-schema'
import type { StreamRole } from '~/schemas/messages-schema'

/**
 * The one interface every chat-screen component talks to. Reading state and
 * driving a whole turn (send, expand, stop) goes through here; transport wiring,
 * stream reconciliation, rollback, the timeout watchdog, and persistence are
 * implementation owned by {@link useChatSession}.
 */
export type ChatSession = {
  messages: MessageWithRecipes[]
  isStreaming: boolean
  storedChatEmpty: boolean
  inputRef: RefObject<HTMLTextAreaElement | null>
  /** Send a user Message and stream the assistant's reply. */
  sendMessage: (content: string, options?: { preserveDraft: boolean }) => void
  /** Expand a Recipe Option card into a full Recipe, keeping the card's id. */
  generateRecipe: (recipeId: string, name: string, description: string) => void
  /** Stop the in-flight stream. */
  stop: () => void
  focusInput: () => void
  editingMessageId: string | null
  isSavingEdit: boolean
  beginEdit: (message: MessageWithRecipes) => void
  cancelEdit: () => void
  sendEdit: (content: string) => Promise<void>
}

type ChatSessionOptions = {
  fetch?: typeof globalThis.fetch
  generalChat?: boolean
}

/**
 * The deep Chat session: owns one Chat turn end to end — transport wiring,
 * streaming reconciliation, Recipe Option expansion and its failure rollback,
 * the single stream-timeout watchdog, and persistence — and exposes the small
 * {@link ChatSession} interface its callers share.
 *
 * @param options.fetch - Injectable transport. Production omits it (real ai-sdk
 * fetch); tests substitute a fake to drive a whole turn without the network.
 */
export function useChatSession(options?: ChatSessionOptions): ChatSession {
  const t = useTranslations()
  useFiltersByUserId()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const {
    messages,
    isStreaming,
    setInput,
    addMessage,
    setMessages,
    setPendingExpandRecipeId
  } = useChatStore()
  const storage = useChatPersistence()
  const { stop, requestReply, stoppedPromptId } = useChatTransport(
    storage,
    options
  )
  const edit = useMessageEdit({
    messages,
    stop,
    async commit(retained, original, edited) {
      if (!(await storage.commitEdit(retained, original, edited))) return false
      const turn = [...retained, edited]
      setMessages(turn)
      requestReply(turn, storage.isAuthenticated)
      return true
    }
  })
  const storedChatEmpty = useStoredChat(
    storage,
    stoppedPromptId,
    !!edit.editingMessageId || edit.isSavingEdit
  )

  function submit(
    content: string,
    generatedPrompt: boolean,
    preserveDraft = false
  ) {
    const state = useChatStore.getState()
    const prompt = { ...userMessageDTO(content, state.chatId), generatedPrompt }
    addMessage(prompt)
    if (!preserveDraft) setInput('')
    requestReply([...state.messages, prompt])
  }

  function canSubmit() {
    return (
      !edit.editingMessageId &&
      !edit.isSavingEdit &&
      !useChatStore.getState().isStreaming
    )
  }

  function sendMessage(content: string, options?: { preserveDraft: boolean }) {
    if (content.trim() && canSubmit())
      submit(content, false, options?.preserveDraft)
  }

  function generateRecipe(recipeId: string, name: string, description: string) {
    if (!canSubmit()) return
    setPendingExpandRecipeId(recipeId)
    submit(
      buildGenerateRecipeContent(t.chat.generateRecipe, name, description),
      true
    )
  }

  return {
    messages,
    isStreaming,
    storedChatEmpty,
    inputRef,
    focusInput: () => inputRef.current?.focus(),
    sendMessage,
    generateRecipe,
    stop,
    ...edit
  }
}

type StoredChat = RouterOutputs['chats']['getMessagesById'] | undefined
type ChatPersistence = ReturnType<typeof useChatPersistence>

function useChatPersistence() {
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const t = useTranslations()
  const { status } = useSession()
  const isAuthenticated = status === 'authenticated'
  const userId = useUserId()
  const utils = api.useUtils()
  const { setChatId, setChatFilterIds, setMessages } = useChatStore()
  const persistence = useRef<Promise<unknown> | null>(null)
  const snapshot = useRef<{ chatId: string; time: number } | null>(null)
  const syncedData = useRef<StoredChat>(undefined)

  const { mutateAsync: upsertChat } = api.chats.upsert.useMutation()
  const { mutateAsync: recordGenerated } = api.chats.generated.useMutation()

  function persist(
    result: Promise<{ chatId?: string; updatedAt: Date }>,
    requestedChatId: string,
    promptId: string
  ) {
    const saving = result
      .then((data) => {
        const savedChatId = data.chatId ?? requestedChatId
        void utils.chats.getMessagesById.invalidate({ chatId: savedChatId })
        const state = useChatStore.getState()
        if (
          mounted.current &&
          state.chatId === requestedChatId &&
          state.messages.some(({ id }) => id === promptId)
        ) {
          snapshot.current = {
            chatId: savedChatId,
            time: data.updatedAt.getTime()
          }
          if (savedChatId !== requestedChatId) setChatId(savedChatId)
        }
      })
      .catch((error: Error) => toast.error(error.message))
    persistence.current = saving
    void saving.finally(() => {
      if (persistence.current === saving) persistence.current = null
    })
  }

  const expectedUpdatedAt = useCallback((chatId: string) => {
    if (snapshot.current?.chatId === chatId) return snapshot.current.time
  }, [])

  const adopt = useCallback(
    (chat: NonNullable<StoredChat>) => {
      syncedData.current = chat
      snapshot.current = { chatId: chat.id, time: chat.updatedAt.getTime() }
      setChatFilterIds(chat.filterIds ?? [])
    },
    [setChatFilterIds]
  )

  /** Persist a turn that proposed new Recipe Options (Chat upsert). */
  const persistUpsert = (
    turn: MessageWithRecipes[],
    isEditedReply: boolean
  ) => {
    if (!isAuthenticated) return
    const prompt = turn.at(-2)
    if (!prompt) return
    const messagesToSave = turn.slice(isEditedReply ? -1 : -2)

    const upsertMessages: UpsertChatSchema['messages'] =
      buildUpsertMessages(messagesToSave)
    if (!turnHasContentToPersist(upsertMessages)) return

    const currentChatId = useChatStore.getState().chatId
    const filterIds = !currentChatId ? activeFilterIds() : undefined

    persist(
      upsertChat({
        chatId: currentChatId || undefined,
        expectedUpdatedAt: expectedUpdatedAt(currentChatId),
        replyToMessageId: isEditedReply ? prompt.id : undefined,
        messages: upsertMessages,
        filterIds,
        context: useChatDrawerStore.getState().context
      }),
      currentChatId,
      prompt.id
    )
  }

  /** Record a Recipe expanded from a Recipe Option onto its existing card. */
  const persistGenerated = (turn: MessageWithRecipes[], recipeId: string) => {
    if (!isAuthenticated) return

    const promptMessage = turn.at(-2)
    const generatedMessage = turn.at(-1)
    if (!generatedMessage || !promptMessage) return

    let currentChatId = useChatStore.getState().chatId
    if (!currentChatId) {
      currentChatId = cuid()
      setChatId(currentChatId)
    }

    const { name, ingredients, instructions, ...rest } =
      generatedMessage.recipes[0]

    // Don't persist a recipe the model failed to fully generate — an empty
    // ingredients/instructions list means expandRecipe didn't produce details.
    if (ingredients.length === 0 || instructions.length === 0) {
      toast.error(t.chat.generationIncomplete)
      return
    }

    persist(
      recordGenerated({
        expectedUpdatedAt: expectedUpdatedAt(currentChatId),
        generated: {
          id: recipeId,
          name,
          ingredients,
          instructions,
          prepMinutes: rest.prepMinutes || null,
          cookMinutes: rest.cookMinutes || null,
          servings: rest.servings ?? null,
          cuisine: rest.cuisine,
          course: rest.course,
          dietTags: rest.dietTags,
          flavorTags: rest.flavorTags,
          mainIngredients: rest.mainIngredients,
          techniques: rest.techniques,
          messageId: generatedMessage.id,
          content: generatedMessage.content,
          chatId: currentChatId
        },
        prompt: {
          content: promptMessage.content,
          id: promptMessage.id,
          createdAt: promptMessage.createdAt,
          updatedAt: promptMessage.updatedAt,
          role: promptMessage.role
        },
        context: useChatDrawerStore.getState().context
      }),
      currentChatId,
      promptMessage.id
    )
  }

  function activeFilterIds() {
    return selectActiveFilters(
      utils.filters.getByUserId.getData({ userId }) ?? []
    ).map((filter) => filter.id)
  }

  const { mutateAsync: editMessage } = api.chats.editMessage.useMutation({
    async onError(error, { chatId, messageId }) {
      if (error.data?.code !== 'CONFLICT' || !chatId) return
      const latest = await utils.chats.getMessagesById.fetch(
        { chatId },
        { staleTime: 0 }
      )
      if (
        !latest ||
        !mounted.current ||
        useChatStore.getState().chatId !== chatId
      )
        return

      // Keep the keyed editor mounted. Never reinsert a target removed in another tab.
      const target = latest.messages.find(({ id }) => id === messageId)
      if (!target || !isEditableMessage(target)) return
      adopt(latest)
      setMessages(transformStoredMessages(latest.messages))
    }
  })

  async function commitEdit(
    retained: MessageWithRecipes[],
    original: MessageWithRecipes,
    edited: MessageWithRecipes
  ) {
    if (isAuthenticated) {
      await persistence.current
      const state = useChatStore.getState()
      if (
        !mounted.current ||
        !state.messages.some(({ id }) => id === edited.id)
      )
        return false

      if (state.chatId)
        await utils.chats.getMessagesById.cancel({ chatId: state.chatId })
      const saved = await editMessage({
        chatId: state.chatId || undefined,
        messageId: edited.id,
        content: edited.content,
        expectedUpdatedAt: expectedUpdatedAt(state.chatId),
        context: useChatDrawerStore.getState().context,
        filterIds: state.chatFilterIds ?? activeFilterIds(),
        transcript: [...retained, original].map(
          ({ id, role, content, generatedPrompt }) => ({
            id,
            role,
            content,
            generatedPrompt
          })
        )
      })
      const savedKey = { chatId: saved.id }
      utils.chats.getMessagesById.setData(savedKey, saved)
      void utils.recipes.invalidate()
      void utils.chats.getChatHistory.invalidate()
      void utils.chats.getResumableChat.invalidate()
      void utils.chats.getResumableChatWithMessages.invalidate()

      const current = useChatStore.getState()
      if (
        !mounted.current ||
        current.chatId !== state.chatId ||
        !current.messages.some(({ id }) => id === edited.id)
      )
        return false

      adopt(utils.chats.getMessagesById.getData(savedKey) ?? saved)
      setChatId(saved.id)
    }

    return true
  }

  return {
    persistence,
    adopt,
    snapshot,
    syncedData,
    expectedUpdatedAt,
    isAuthenticated,
    persistUpsert,
    persistGenerated,
    commitEdit
  }
}

function useStoredChat(
  {
    snapshot,
    syncedData,
    expectedUpdatedAt,
    isAuthenticated,
    adopt
  }: ChatPersistence,
  stoppedPromptId: RefObject<string | null>,
  editing: boolean
) {
  const { chatId, messages, setMessages, setChatFilterIds } = useChatStore()
  // Load an existing Chat's Messages when resuming one.
  const enabled = isAuthenticated && !!chatId
  const {
    status: queryStatus,
    data,
    error
  } = api.chats.getMessagesById.useQuery(
    { chatId: chatId ?? '' },
    { enabled, staleTime: Infinity }
  )

  useEffect(() => {
    if (snapshot.current?.chatId !== chatId) setChatFilterIds(null)
  }, [chatId, setChatFilterIds, snapshot])

  /** Whether the store holds no Messages — an empty store is a refill trigger. */
  const isStoreEmpty = messages.length === 0

  // Mirror the loaded Chat's Messages into the store. An empty store triggers
  // this alongside `data`, because re-entering a Chat Context clears the store
  // and re-adopts the same chat in one commit (see `useResumeChat`): with the
  // Messages already cached the query result never changes identity, so a
  // data-keyed sync alone would leave the screen on its loader forever. Both
  // triggers are also guards — writing on every empty-store *change* would
  // clobber the first Message a user sends into a Chat whose cached Messages
  // are empty, since sending it is itself what flips the store to non-empty.
  useEffect(() => {
    if (queryStatus !== 'success' || !data) return
    if (!isStoreEmpty && data === syncedData.current) return
    if (useChatStore.getState().isStreaming || editing) return
    const currentTime = expectedUpdatedAt(chatId) ?? 0
    if (data.updatedAt.getTime() < currentTime) return

    adopt(data)
    const hasStoppedReply =
      data.updatedAt.getTime() === currentTime &&
      useChatStore
        .getState()
        .messages.some(({ id }) => id === stoppedPromptId.current)
    if (!hasStoppedReply) setMessages(transformStoredMessages(data.messages))
  }, [
    chatId,
    isStoreEmpty,
    queryStatus,
    data,
    editing,
    adopt,
    expectedUpdatedAt,
    syncedData,
    stoppedPromptId,
    setMessages,
    setChatFilterIds
  ])

  useEffect(() => {
    if (error && queryStatus === 'error') {
      toast.error(error.data?.stack ?? error.message)
    }
  }, [queryStatus, error])

  return queryStatus === 'success' && data?.messages.length === 0
}

function useFinishTurn({ persistGenerated, persistUpsert }: ChatPersistence) {
  const { setMessages, setPendingExpandRecipeId } = useChatStore()
  const utils = api.useUtils()
  const t = useTranslations()
  /**
   * Reconcile a finished turn into state and persist it: roll back a dead
   * expand, otherwise write the assistant reply and record it (expanded Recipe)
   * or upsert the Chat (new Recipe Options).
   */
  const finishTurn = (
    content: string,
    recipes: (GeneratedRecipe & Partial<RecipeDetails>)[],
    toolInvocations: MessageWithRecipes['toolInvocations'],
    clearPendingExpandId: boolean,
    isEditedReply: boolean
  ) => {
    const current = useChatStore.getState().messages

    const prompt =
      current.at(-1)?.role === 'assistant' ? current.at(-2) : current.at(-1)
    if (isFailedExpand(toolInvocations, recipes)) {
      if (prompt?.generatedPrompt) setMessages(rollbackExpand(current))
      setPendingExpandRecipeId(null)
      toast.error(t.chat.generationIncomplete)
      return
    }

    if (clearPendingExpandId) setPendingExpandRecipeId(null)

    // editRecipe/addNote write straight to Prisma from the server-side tool
    // execute, bypassing the api.recipes.edit mutation's onSuccess invalidate.
    // Invalidate here so the recipe-detail view picks up the change.
    if (didMutateRecipe(toolInvocations)) utils.recipes.invalidate()

    const expandedId = prompt?.generatedPrompt
      ? findExpandedRecipeId(current, recipes?.[0]?.name)
      : undefined
    const reconciled = reconcileAssistantMessage(current, {
      content,
      recipes,
      toolInvocations,
      chatId: useChatStore.getState().chatId,
      reuseRecipeIds: !isEditedReply
    })
    setMessages(reconciled)

    if (expandedId) {
      persistGenerated(reconciled, expandedId)
    } else {
      persistUpsert(reconciled, isEditedReply)
    }
  }

  return finishTurn
}

function useChatTransport(
  storage: ChatPersistence,
  options?: ChatSessionOptions
) {
  const mounted = useRef(true)
  const stoppedPromptId = useRef<string | null>(null)
  const { persistence } = storage
  const finishTurn = useFinishTurn(storage)
  const userId = useUserId()
  const utils = api.useUtils()
  const {
    chatId,
    messages,
    isStreaming,
    setIsStreaming,
    setPendingExpandRecipeId,
    setMessages
  } = useChatStore()
  const activeTurn = useRef<{
    promptId: string
    chatId: string
    isEditedReply: boolean
  } | null>(null)
  const stream = useRef<Promise<unknown> | null>(null)
  const requestSequence = useRef(0)
  const currentTurn = useCallback(() => {
    const turn = activeTurn.current
    if (!mounted.current || !turn) return null
    const state = useChatStore.getState()
    if (turn.chatId !== state.chatId) return null
    const last = state.messages.at(-1)
    const prompt = last?.role === 'assistant' ? state.messages.at(-2) : last
    return prompt?.id === turn.promptId ? turn : null
  }, [])

  const {
    messages: transportMessages,
    append,
    stop: transportStop,
    status,
    setMessages: setTransportMessages
  } = useChat({
    api: '/api/chat',
    id: 'recipe-chat',
    fetch: options?.fetch,
    // Single client step. The client never feeds a tool result back to the
    // model — it renders the result itself (generateRecipeOptions cards, the
    // expandRecipe merge). With a server-side execute on generateRecipeOptions
    // the response now carries a tool result + finishReason 'tool-calls'; any
    // maxSteps > 1 makes useChat auto-submit a continuation, looping /api/chat
    // and leaving isStreaming stuck true (disabled Generate buttons). The server
    // route does its own multi-step work (editRecipe confirmation) internally.
    maxSteps: 1,
    experimental_prepareRequestBody({ messages }) {
      const filters = utils.filters.getByUserId.getData({ userId })
      const chatFilterIds = useChatStore.getState().chatFilterIds
      const context = useChatDrawerStore.getState().context
      const usePantry = useChatStore.getState().usePantry
      const activeFilterNames = selectChatFilters(
        filters ?? [],
        chatFilterIds
      ).map((f) => f.name)
      return {
        messages: messages
          .filter((m) => m.content.length > 0)
          .map((m) => ({ content: m.content, role: m.role, id: m.id })),
        filters: activeFilterNames,
        generalChat: options?.generalChat,
        userId: userId || undefined,
        context,
        usePantry,
        expand: useChatStore.getState().pendingExpandRecipeId !== null
      }
    },
    onError(error) {
      if (!currentTurn()) return
      activeTurn.current = null
      setPendingExpandRecipeId(null)
      toast.error(error.message)
      setIsStreaming(false)
    },
    onFinish(message) {
      const turn = currentTurn()
      if (!turn) return
      activeTurn.current = null
      setIsStreaming(false)
      const current = useChatStore.getState().messages
      const { recipes, toolMessage, clearPendingExpandId } =
        extractFromToolInvocations(
          message.toolInvocations as
            | Array<{
                toolName: string
                args?: Record<string, unknown>
                result?: unknown
              }>
            | undefined,
          {
            priorRecipes: priorRecipes(current),
            pendingExpandRecipeId: useChatStore.getState().pendingExpandRecipeId
          }
        )
      finishTurn(
        message.content || toolMessage,
        recipes,
        message.toolInvocations as MessageWithRecipes['toolInvocations'],
        clearPendingExpandId,
        turn.isEditedReply
      )
    }
  })

  useEffect(() => {
    mounted.current = true
    return () => {
      if (currentTurn()) {
        setIsStreaming(false)
        setPendingExpandRecipeId(null)
      }
      mounted.current = false
      activeTurn.current = null
      transportStop()
    }
  }, [transportStop, setIsStreaming, setPendingExpandRecipeId, currentTurn])

  // Reconcile only output belonging to the current prompt.
  useEffect(() => {
    const turn = currentTurn()
    if (status !== 'streaming' || !turn) return
    const lastMsg = transportMessages.at(-1)
    if (
      lastMsg?.role !== 'assistant' ||
      transportMessages.at(-2)?.id !== turn.promptId
    )
      return

    const current = useChatStore.getState().messages
    const { recipes, toolMessage } = extractFromToolInvocations(
      lastMsg.toolInvocations as
        | Array<{
            toolName: string
            args?: Record<string, unknown>
            result?: unknown
          }>
        | undefined,
      {
        priorRecipes: priorRecipes(current),
        pendingExpandRecipeId: useChatStore.getState().pendingExpandRecipeId
      }
    )
    setMessages(
      reconcileAssistantMessage(current, {
        content: lastMsg.content || toolMessage,
        recipes,
        toolInvocations:
          lastMsg.toolInvocations as MessageWithRecipes['toolInvocations'],
        chatId: useChatStore.getState().chatId,
        reuseRecipeIds: !turn.isEditedReply
      })
    )
  }, [status, transportMessages, setMessages, currentTurn])

  const stop = useCallback(() => {
    stoppedPromptId.current =
      activeTurn.current?.promptId ?? stoppedPromptId.current
    requestSequence.current++
    activeTurn.current = null
    transportStop()
    setIsStreaming(false)
    setPendingExpandRecipeId(null)
  }, [transportStop, setIsStreaming, setPendingExpandRecipeId])

  useEffect(() => {
    if (activeTurn.current && !currentTurn()) stop()
  }, [chatId, messages, stop, currentTurn])

  useEffect(() => {
    if (!isStreaming) return
    const timeout = setTimeout(stop, STREAM_TIMEOUT)
    return () => clearTimeout(timeout)
  }, [isStreaming, stop])

  function requestReply(turn: MessageWithRecipes[], isEditedReply = false) {
    const prompt = turn[turn.length - 1]

    if (isEditedReply) stoppedPromptId.current = null
    const previousStream = stream.current
    const previousWrite = persistence.current
    const sequence = ++requestSequence.current
    setIsStreaming(true)

    function start() {
      if (
        sequence !== requestSequence.current ||
        !mounted.current ||
        useChatStore.getState().messages.at(-1)?.id !== prompt.id
      )
        return
      activeTurn.current = {
        promptId: prompt.id,
        chatId: useChatStore.getState().chatId,
        isEditedReply
      }
      setTransportMessages(
        turn.slice(0, -1).map((m) => ({
          id: m.id,
          content: m.content,
          role: m.role as StreamRole,
          createdAt: m.createdAt
        }))
      )
      const request = append({
        id: prompt.id,
        content: prompt.content,
        role: 'user',
        createdAt: prompt.createdAt
      })
      stream.current = request
      void request.finally(() => {
        if (stream.current === request) stream.current = null
      })
    }

    if (previousStream !== null || previousWrite !== null) {
      void Promise.allSettled([previousStream, previousWrite]).then(start)
    } else start()
  }

  return { stop, requestReply, stoppedPromptId }
}

function useMessageEdit({
  messages,
  stop,
  commit
}: {
  messages: MessageWithRecipes[]
  stop: () => void
  commit: (
    retained: MessageWithRecipes[],
    original: MessageWithRecipes,
    edited: MessageWithRecipes
  ) => Promise<boolean>
}) {
  const t = useTranslations()
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(
    null
  )
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const saving = useRef(false)
  const editingMessageId = messages.some(({ id }) => id === selectedMessageId)
    ? selectedMessageId
    : null

  function beginEdit(message: MessageWithRecipes) {
    if (saving.current || !isEditableMessage(message)) return
    stop()
    setSelectedMessageId(message.id)
  }

  async function sendEdit(content: string) {
    const replacement = content.trim()
    if (!editingMessageId || !replacement || saving.current) return
    const current = useChatStore.getState().messages
    const cutoff = current.findIndex(({ id }) => id === editingMessageId)
    const original = current[cutoff]
    if (!original || !isEditableMessage(original)) return

    saving.current = true
    setIsSavingEdit(true)
    try {
      const edited = {
        ...original,
        content: replacement,
        generatedPrompt: false
      }
      if (await commit(current.slice(0, cutoff), original, edited))
        setSelectedMessageId(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.chat.editError)
    } finally {
      saving.current = false
      setIsSavingEdit(false)
    }
  }

  return {
    editingMessageId,
    isSavingEdit,
    beginEdit,
    cancelEdit: () => setSelectedMessageId(null),
    sendEdit
  }
}

const ChatSessionContext = createContext<ChatSession | null>(null)

/**
 * Provides one {@link ChatSession} instance to the chat screen so the message
 * form and the Recipe Option Generate button share it — the button reaches the
 * assistant whether or not the form is mounted.
 */
export function ChatSessionProvider({
  children,
  ...options
}: ChatSessionOptions & { children: ReactNode }) {
  const session = useChatSession(options)
  return (
    <ChatSessionContext.Provider value={session}>
      {children}
    </ChatSessionContext.Provider>
  )
}

export function useChatSessionContext() {
  const session = useContext(ChatSessionContext)
  if (!session) {
    throw new Error(
      'useChatSessionContext must be used within a ChatSessionProvider'
    )
  }
  return session
}
