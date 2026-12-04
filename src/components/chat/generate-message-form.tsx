'use client'

import { useTranslations } from '~/hooks/use-translations'
import { useChatStore } from './chat-store'
import { useChatSessionContext } from './use-chat-session'
import { useChatDrawerStore } from './chat-drawer-store'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea
} from '~/components/ui/input-group'
import { PlusIcon, SendIcon, StopCircleIcon } from 'lucide-react'

/**
 * Stable id on the composer input so surfaces that don't own it — the signed-out
 * landing hero's call to action — can focus it after scrolling the chat into
 * view, without threading a ref through the chat tree.
 */
export const CHAT_COMPOSER_INPUT_ID = 'chat-composer-input'

export function GenerateMessageForm({
  allowNewChat
}: {
  allowNewChat?: boolean
}) {
  const t = useTranslations()
  const input = useChatStore((s) => s.input)
  const messages = useChatStore((s) => s.messages)
  const chatId = useChatStore((s) => s.chatId)
  const reset = useChatStore((s) => s.reset)
  const setInput = useChatStore((s) => s.setInput)
  const { isStreaming, sendMessage, stop } = useChatSessionContext()

  const context = useChatDrawerStore((s) => s.context)
  const showNewChat = allowNewChat && (Boolean(chatId) || messages.length > 0)
  const canSend = Boolean(input.trim()) && !isStreaming

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (canSend) sendMessage(input)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return

    event.preventDefault()
    if (!event.repeat && canSend) event.currentTarget.form?.requestSubmit()
  }

  let placeholder = t.chat.chatFormPlaceholder
  if (messages.length > 0) {
    placeholder = t.chat.chatFormContinue
  } else if (context.page === 'recipe-detail') {
    placeholder = t.chat.replace('chatFormRecipeDetail', context.recipe.name)
  } else if (context.page === 'list') {
    placeholder = t.chat.chatFormList
  } else if (context.page === 'pantry') {
    placeholder = t.chat.chatFormPantry
  }

  return (
    <form
      onSubmit={handleSubmit}
      className='px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]'
    >
      <InputGroup className='bg-background rounded-xl'>
        {showNewChat && (
          <InputGroupAddon
            align='inline-start'
            className='self-end p-1 has-[>button]:ml-0'
          >
            <InputGroupButton
              onClick={() => {
                stop()
                reset()
              }}
              aria-label={t.chat.newChat}
              title={t.chat.newChat}
              size='icon-sm'
              className='size-11 rounded-lg'
            >
              <PlusIcon />
            </InputGroupButton>
          </InputGroupAddon>
        )}
        <InputGroupTextarea
          id={CHAT_COMPOSER_INPUT_ID}
          aria-label={placeholder}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          className='[field-sizing:content] max-h-32 min-h-11'
        />
        <InputGroupAddon
          align='inline-end'
          className='self-end p-1 has-[>button]:mr-0'
        >
          <InputGroupButton
            type={isStreaming ? 'button' : 'submit'}
            onClick={isStreaming ? stop : undefined}
            aria-label={isStreaming ? t.chat.stopReply : t.chat.send}
            disabled={!isStreaming && !canSend}
            variant={isStreaming ? 'destructive' : 'default'}
            size='icon-sm'
            className='size-11 rounded-lg'
          >
            {isStreaming ? <StopCircleIcon /> : <SendIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}
