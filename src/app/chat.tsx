'use client'

import { useLayoutEffect, useRef } from 'react'
import { ChatSurface } from '~/components/chat/chat-surface'
import { useResumeChat, type ResumeChatSeed } from '~/hooks/use-resume-chat'
import { RECIPES_CONTEXT } from '~/schemas/chats-schema'

export function Chat({
  seed,
  header,
  aboveComposer
}: {
  header?: React.ReactNode
  seed?: ResumeChatSeed
  aboveComposer?: React.ReactNode
}) {
  // Resolve the general `/chat` context's resumable chat from the server and
  // keep the chats-drawer filter synced to it.
  const resolved = useResumeChat(RECIPES_CONTEXT, seed)

  const surface = (
    <ChatSurface
      dailyPick={!!header}
      aboveComposer={aboveComposer}
      allowNewChat
    />
  )
  if (!header) return surface

  if (!resolved) return null
  return <FloatingChat header={header}>{surface}</FloatingChat>
}

function FloatingChat({
  header,
  children
}: {
  header: React.ReactNode
  children: React.ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = frame.current
    const top = root?.querySelector('header')
    const bottom = root?.querySelector<HTMLElement>('[data-chat-composer]')
    if (!root || !top || !bottom) return

    const measure = () => {
      root.style.setProperty('--header-height', `${top.offsetHeight}px`)
      root.style.setProperty('--composer-height', `${bottom.offsetHeight}px`)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(top)
    observer.observe(bottom)
    measure()

    const viewport = window.visualViewport
    const fitKeyboard = () => {
      if (!viewport || viewport.scale !== 1) return
      root.style.setProperty('--visible-height', `${viewport.height}px`)
      root.style.top = `${viewport.offsetTop}px`
    }
    fitKeyboard()
    viewport?.addEventListener('resize', fitKeyboard)
    viewport?.addEventListener('scroll', fitKeyboard)
    return () => {
      observer.disconnect()
      viewport?.removeEventListener('resize', fitKeyboard)
      viewport?.removeEventListener('scroll', fitKeyboard)
    }
  }, [])

  return (
    <div
      ref={frame}
      className='floating-chat @container relative flex max-h-[var(--visible-height,100dvh)] min-h-0 flex-1 flex-col'
    >
      <div className='from-background pointer-events-none absolute inset-x-0 top-0 z-15 h-(--start) bg-linear-to-b from-20% to-transparent' />
      {header}
      <div className='from-background pointer-events-none absolute inset-x-0 bottom-0 z-15 h-(--end) bg-linear-to-t from-20% to-transparent' />
      <main className='flex min-h-0 flex-1 flex-col'>{children}</main>
    </div>
  )
}
