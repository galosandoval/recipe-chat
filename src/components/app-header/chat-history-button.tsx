'use client'

import { useSession } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import { HistoryIcon } from 'lucide-react'
import { Button } from '~/components/button'
import { NavigationButton } from '~/components/navigation-button'
import { useChatDrawerStore } from '~/components/chat/chat-drawer-store'
import { useTranslations } from '~/hooks/use-translations'
import {
  chatContextToScope,
  chatScopeToSearchParams
} from '~/schemas/chats-schema'
import { CHAT_HISTORY_PATH } from './nav-shell'

/**
 * Opens Chat History for whatever the user is looking at: the current section's
 * chats everywhere, except on `/chat` — the one screen that isn't a section, so
 * it links to the unscoped list of every context's chats.
 */
export function ChatHistoryButton() {
  const t = useTranslations()
  const { data: session } = useSession()
  const pathname = usePathname()
  const context = useChatDrawerStore((s) => s.context)

  if (!session) return null

  const params =
    pathname === '/chat'
      ? ''
      : chatScopeToSearchParams(chatContextToScope(context))
  const href = params ? `${CHAT_HISTORY_PATH}?${params}` : CHAT_HISTORY_PATH

  return (
    <NavigationButton
      href={href}
      as={Button}
      variant='ghost'
      size='icon'
      aria-label={t.chat.history.title}
    >
      <HistoryIcon />
    </NavigationButton>
  )
}
