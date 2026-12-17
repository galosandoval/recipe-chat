'use client'

import { cn } from '~/lib/utils'
import { floatingColumn, floatingPanel } from './floating-layout'
import { ScreenLoader } from '~/components/loaders/screen'
import { ChatWelcome } from './chat-welcome'
import { AssistantMessageLoader } from '~/components/loaders/assistant-message'
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport
} from '~/components/ui/message-scroller'
import { useTranslations } from '~/hooks/use-translations'
import { ArrowDownIcon, PlusIcon } from 'lucide-react'
import { useChatStore } from './chat-store'
import type { MessageWithRecipes } from '~/schemas/chats-schema'
import { Message } from './message'
import {
  generatedRecipeName,
  isEditableMessage
} from '~/lib/build-generate-recipe-content'
import { ChatSessionProvider, useChatSessionContext } from './use-chat-session'
import { Button } from '~/components/ui/button'
import { BottomActiveFilters } from './bottom-active-filters'
import { GenerateMessageForm } from './generate-message-form'
import { AnimatePresence } from '~/components/motion/animate-presence'

export function ChatSurface({
  dailyPick,
  aboveComposer,
  allowNewChat
}: {
  dailyPick?: boolean
  aboveComposer?: React.ReactNode
  allowNewChat?: boolean
}) {
  return (
    <ChatSessionProvider generalChat={dailyPick}>
      <div className='flex min-h-0 flex-1 flex-col'>
        <div className='min-h-0 flex-1'>
          <ChatTranscript dailyPick={dailyPick} />
        </div>
        {aboveComposer}
        <div
          data-chat-composer
          className={cn(
            'bg-background floating:bottom-(--bottom-gap) floating:p-[4px] z-20 mx-auto w-full max-w-2xl shrink-0 md:max-w-3xl',
            floatingColumn,
            floatingPanel
          )}
        >
          <div className='flex items-center empty:hidden'>
            <div className='min-w-0 flex-1 empty:hidden'>
              <BottomActiveFilters />
            </div>
            {allowNewChat && <NewChatButton />}
          </div>
          <GenerateMessageForm />
        </div>
      </div>
    </ChatSessionProvider>
  )
}

function NewChatButton() {
  const t = useTranslations()
  const { chatId, messages, reset } = useChatStore()
  const { stop, focusInput, cancelEdit, isSavingEdit } = useChatSessionContext()

  if (!chatId && messages.length === 0) return null

  const handleNewChat = () => {
    stop()
    cancelEdit()
    reset()
    focusInput()
  }

  return (
    <div className='ms-auto me-3 shrink-0 px-2 py-1'>
      <Button
        type='button'
        variant='ghost'
        size='sm'
        onClick={handleNewChat}
        disabled={isSavingEdit}
      >
        <PlusIcon aria-hidden='true' />
        {t.chat.newChat}
      </Button>
    </div>
  )
}

function ChatTranscript({ dailyPick }: { dailyPick?: boolean }) {
  const t = useTranslations()
  const { messages, chatId } = useChatStore()
  const { storedChatEmpty } = useChatSessionContext()
  const isNewChat =
    messages.length === 0 && (!chatId || (dailyPick && storedChatEmpty))
  const loading = !isNewChat && messages.length === 0

  return (
    <MessageScrollerProvider
      key={loading ? 'loading' : 'conversation'}
      autoScroll={!isNewChat}
      defaultScrollPosition={isNewChat ? 'start' : 'end'}
      scrollPreviousItemPeek={16}
    >
      <MessageScroller>
        <MessageScrollerViewport
          aria-label={t.chat.conversation}
          className='floating:[scrollbar-gutter:stable_both-edges] floating:scroll-pt-(--start) floating:scroll-pb-(--end) touch-pan-y'
        >
          <MessageScrollerContent
            className={cn(
              'floating:px-0 floating:pt-(--start) floating:pb-(--end) mx-auto w-full max-w-2xl gap-4 px-3 py-4 md:max-w-3xl',
              floatingColumn
            )}
          >
            <div className='empty:hidden'>
              {isNewChat && <ChatWelcome dailyPick={dailyPick} />}
              {loading && <ScreenLoader />}
            </div>
            <Messages data={messages} />
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton
          aria-label={t.chat.scrollToLatest}
          className='floating:data-[direction=end]:bottom-(--end) z-10 size-11 rounded-full motion-reduce:transition-none'
          behavior='instant'
        >
          <ArrowDownIcon />
        </MessageScrollerButton>
      </MessageScroller>
    </MessageScrollerProvider>
  )
}

function Messages({ data }: { data: MessageWithRecipes[] }) {
  const { editingMessageId, isSavingEdit, beginEdit, cancelEdit, sendEdit } =
    useChatSessionContext()
  const isStreaming = useChatStore((s) => s.isStreaming)
  const recipeNames = data.flatMap((message) =>
    message.recipes.map(({ name }) => name)
  )
  const generationNames = data.map((message) =>
    generatedRecipeName(message, recipeNames)
  )
  const lastUserMessageIndex = data.reduceRight(
    (found, msg, j) => (found !== -1 ? found : msg.role === 'user' ? j : -1),
    -1
  )
  const last = data.at(-1)
  const isLoading =
    isStreaming &&
    !generationNames[lastUserMessageIndex] &&
    !!last &&
    (last.role === 'user' ||
      (last.role === 'assistant' && !last.content && !last.recipes?.length))

  return (
    <>
      <AnimatePresence initial={false}>
        {data.map((message, index) => {
          const id = message.id || String(index)
          const isLastUserMessage = lastUserMessageIndex === index
          const generationName = generationNames[index]
          const isGenerating = isStreaming && isLastUserMessage
          const reply = data[index + 1]
          const hasGeneratedRecipe =
            reply?.role === 'assistant' &&
            reply.recipes.length === 1 &&
            reply.recipes[0].name === generationName
          const showGenerationStatus =
            generationName && (isGenerating || hasGeneratedRecipe)
          const expandedRecipeName = generationNames[index - 1]
          const hideAssistantContent =
            !!expandedRecipeName &&
            ((isStreaming && lastUserMessageIndex === index - 1) ||
              (message.recipes.length === 1 &&
                message.recipes[0].name === expandedRecipeName))

          return (
            <MessageScrollerItem
              key={id}
              messageId={id}
              scrollAnchor={isLastUserMessage}
            >
              <Message
                message={message}
                edit={
                  isEditableMessage(message)
                    ? {
                        isOpen: editingMessageId === id,
                        isSaving: isSavingEdit,
                        hasLaterMessages: index < data.length - 1,
                        open: () => beginEdit(message),
                        cancel: cancelEdit,
                        send: sendEdit
                      }
                    : undefined
                }
                generationStatus={
                  showGenerationStatus
                    ? { name: generationName, isStreaming: isGenerating }
                    : undefined
                }
                hideAssistantContent={hideAssistantContent}
              />
            </MessageScrollerItem>
          )
        })}
      </AnimatePresence>

      {isLoading && <AssistantMessageLoader />}
    </>
  )
}
