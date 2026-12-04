'use client'

import { useLayoutEffect } from 'react'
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
import { ChatSessionProvider, useChatSessionContext } from './use-chat-session'
import { Button } from '~/components/ui/button'
import { BottomActiveFilters } from './bottom-active-filters'
import { GenerateMessageForm } from './generate-message-form'
import { AnimatePresence } from '~/components/motion/animate-presence'

export function ChatSurface({
  aboveComposer,
  allowNewChat
}: {
  aboveComposer?: React.ReactNode
  allowNewChat?: boolean
}) {
  return (
    <ChatSessionProvider>
      <div className='flex min-h-0 flex-1 flex-col'>
        <div className='min-h-0 flex-1'>
          <ChatTranscript />
        </div>
        {aboveComposer}
        <div className='bg-background z-20 mx-auto w-full max-w-2xl shrink-0 md:max-w-3xl'>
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
  const { stop } = useChatSessionContext()

  if (!chatId && messages.length === 0) return null

  return (
    <Button
      type='button'
      variant='ghost'
      className='ms-auto me-3 h-11 shrink-0 px-2'
      onClick={() => {
        stop()
        reset()
      }}
    >
      <PlusIcon aria-hidden='true' />
      {t.chat.newChat}
    </Button>
  )
}

function ChatTranscript() {
  const t = useTranslations()
  const { messages, reset, chatId } = useChatStore()
  const isNewChat = !chatId && messages.length === 0

  useLayoutEffect(() => {
    if (!chatId) {
      reset()
    }
  }, [chatId, reset])

  return (
    <MessageScrollerProvider
      key={chatId && !messages.length ? 'loading' : 'conversation'}
      autoScroll={!isNewChat}
      defaultScrollPosition={isNewChat ? 'start' : 'end'}
      scrollPreviousItemPeek={16}
    >
      <MessageScroller>
        <MessageScrollerViewport
          aria-label={t.chat.conversation}
          className='touch-pan-y'
        >
          <MessageScrollerContent className='mx-auto w-full max-w-2xl gap-4 px-3 py-4 md:max-w-3xl'>
            <div className='empty:hidden'>
              {isNewChat && <ChatWelcome />}
              {chatId && messages.length === 0 && <ScreenLoader />}
            </div>
            <Messages data={messages} />
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton
          aria-label={t.chat.scrollToLatest}
          className='z-10 size-11 rounded-full motion-reduce:transition-none'
          behavior='instant'
        >
          <ArrowDownIcon />
        </MessageScrollerButton>
      </MessageScroller>
    </MessageScrollerProvider>
  )
}

function Messages({ data }: { data: MessageWithRecipes[] }) {
  const isStreaming = useChatStore((s) => s.isStreaming)
  const lastUserMessageIndex = data.reduceRight(
    (found, msg, j) => (found !== -1 ? found : msg.role === 'user' ? j : -1),
    -1
  )
  const last = data.at(-1)
  const isLoading =
    isStreaming &&
    !!last &&
    (last.role === 'user' ||
      (last.role === 'assistant' && !last.content && !last.recipes?.length))

  return (
    <>
      <AnimatePresence initial={false}>
        {data.map((message, index) => {
          const id = message.id || String(index)
          const isLastUserMessage = lastUserMessageIndex === index

          return (
            <MessageScrollerItem
              key={id}
              messageId={id}
              scrollAnchor={isLastUserMessage}
            >
              <Message message={message} isLastMessage={isLastUserMessage} />
            </MessageScrollerItem>
          )
        })}
      </AnimatePresence>

      {isLoading && <AssistantMessageLoader />}
    </>
  )
}
