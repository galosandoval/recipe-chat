import '@testing-library/jest-dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { TooltipProvider } from '~/components/ui/tooltip'
import {
  TranslationsContext,
  type Translations
} from '~/hooks/use-translations'
import translations from '../../../public/translations/en.json'
import { buildGenerateRecipeContent } from '~/lib/build-generate-recipe-content'
import { userMessageDTO } from '~/lib/user-message-dto'
import { ChatSurface } from './chat-surface'
import { Chat } from '~/app/chat'
import { RECIPES_CONTEXT } from '~/schemas/chats-schema'
import { useChatStore } from './chat-store'
import { reconcileAssistantMessage } from './chat-turn'

jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated' })
}))
jest.mock('~/trpc/react', () => ({
  api: {
    useUtils: () => ({}),
    chats: {
      getResumableChat: {
        useQuery: () => ({ isSuccess: true, data: null })
      }
    }
  }
}))

jest.mock('./use-chat-session', () => ({
  ChatSessionProvider: ({ children }: { children: React.ReactNode }) =>
    children,
  useChatSessionContext: () => ({ isStreaming: false })
}))
jest.mock('./chat-welcome', () => ({ ChatWelcome: () => null }))
jest.mock('./bottom-active-filters', () => ({
  BottomActiveFilters: () => null
}))
jest.mock('./generate-message-form', () => ({
  GenerateMessageForm: () => null
}))
jest.mock('~/components/ui/message-scroller', () => {
  const passthrough = ({ children }: { children: React.ReactNode }) => children
  return {
    MessageScroller: passthrough,
    MessageScrollerButton: passthrough,
    MessageScrollerContent: passthrough,
    MessageScrollerItem: passthrough,
    MessageScrollerProvider: passthrough,
    MessageScrollerViewport: passthrough
  }
})
jest.mock('./collapsable-recipe', () => ({
  CollapsableRecipe: ({ recipe }: { recipe: { name: string } }) => (
    <h3>{recipe.name}</h3>
  )
}))
jest.mock('~/components/loaders/assistant-message', () => ({
  AssistantMessageLoader: () => <p>Generic assistant loader</p>
}))

afterEach(() => {
  useChatStore.getState().reset()
  useChatStore.getState().setPendingChat(null)
})

function renderChat(surface = <ChatSurface />) {
  return render(
    <TranslationsContext.Provider
      value={{ translations: translations as Translations, locale: 'en' }}
    >
      {surface}
    </TranslationsContext.Provider>,
    { wrapper: TooltipProvider }
  )
}

it('shows the edit label when hovering a typed message’s pencil', async () => {
  useChatStore.setState({ messages: [userMessageDTO('Dinner ideas')] })
  renderChat()

  const label = translations.chat.editMessage
  fireEvent.pointerMove(screen.getByRole('button', { name: label }), {
    pointerType: 'mouse'
  })
  expect(await screen.findByRole('tooltip')).toHaveTextContent(label)
})

it('uses only the app status while expanding a recipe and after it completes', () => {
  const chatId = 'chat-1'
  const recipe = { name: 'Quesadillas', description: 'Spinach and cheese' }
  const options = reconcileAssistantMessage(
    [userMessageDTO('Ideas?', chatId)],
    {
      content: 'Here are some options.',
      chatId,
      recipes: [recipe, { name: 'Tacos' }]
    }
  )
  const request = userMessageDTO(
    buildGenerateRecipeContent(
      translations.chat.generateRecipe,
      recipe.name,
      recipe.description
    ),
    chatId
  )
  const turn = [...options, request]
  useChatStore.setState({ chatId, messages: turn, isStreaming: true })
  renderChat()

  expect(
    screen.getByText('Generating full recipe for Quesadillas...')
  ).toBeVisible()
  expect(screen.queryByText('Generic assistant loader')).not.toBeInTheDocument()
  expect(screen.getAllByRole('heading', { name: 'Tacos' })).toHaveLength(1)

  const confirmation = 'Here is the full recipe for Quesadillas.'
  act(() => {
    useChatStore.setState({
      messages: reconcileAssistantMessage(turn, {
        chatId,
        content: confirmation,
        recipes: []
      })
    })
  })
  expect(screen.queryByText(confirmation)).not.toBeInTheDocument()

  act(() => {
    useChatStore.setState({
      isStreaming: false,
      messages: reconcileAssistantMessage(turn, {
        chatId,
        content: confirmation,
        recipes: [
          { ...recipe, ingredients: ['Spinach'], instructions: ['Cook'] }
        ]
      })
    })
  })

  const status = screen.getByText('Generated Quesadillas!')
  const expandedRecipe = screen
    .getAllByRole('heading', { name: 'Quesadillas' })
    .at(-1)!
  expect(status.compareDocumentPosition(expandedRecipe)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  )
  expect(screen.queryByText(confirmation)).not.toBeInTheDocument()
})

it('keeps the assistant loader and reply for ordinary chat messages', () => {
  const chatId = 'chat-1'
  const messages = [userMessageDTO('What is a tomatillo?', chatId)]
  useChatStore.setState({ chatId, messages, isStreaming: true })
  renderChat()

  expect(screen.getByText('Generic assistant loader')).toBeVisible()

  act(() => {
    useChatStore.setState({
      isStreaming: false,
      messages: reconcileAssistantMessage(messages, {
        chatId,
        content: 'A tomatillo is a fruit.',
        recipes: []
      })
    })
  })

  expect(screen.getByText('A tomatillo is a fruit.')).toBeVisible()
})

it('opens the selected history chat when there is no resumable chat', () => {
  useChatStore.getState().setInput('draft from the previous chat')
  useChatStore.getState().setPendingChat({
    chatId: 'selected-chat',
    scope: { ...RECIPES_CONTEXT, recipeId: null }
  })

  renderChat(<Chat />)

  expect(useChatStore.getState().chatId).toBe('selected-chat')
  expect(useChatStore.getState().pendingChat).toBeNull()
  expect(useChatStore.getState().input).toBe('')
})
