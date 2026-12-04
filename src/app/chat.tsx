'use client'

import { ChatSurface } from '~/components/chat/chat-surface'
import { useResumeChat, type ResumeChatSeed } from '~/hooks/use-resume-chat'
import { RECIPES_CONTEXT } from '~/schemas/chats-schema'

export function Chat({
  seed,
  aboveComposer
}: {
  seed?: ResumeChatSeed
  aboveComposer?: React.ReactNode
}) {
  // Resolve the general `/chat` context's resumable chat from the server and
  // keep the chats-drawer filter synced to it.
  useResumeChat(RECIPES_CONTEXT, seed)

  return <ChatSurface aboveComposer={aboveComposer} allowNewChat />
}
