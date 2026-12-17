'use client'

import { DesktopNavigationContext } from '../app-header/navigation-frame'
import { useContext, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { motion } from 'motion/react'
import { AnimatePresence } from '~/components/motion/animate-presence'
import { durations, ease } from '~/components/motion/transitions'
import { FloatingActionButton } from '~/components/floating-action-button'
import { useFabStackStore } from './fab-stack-store'
import { useChatStore } from '../chat/chat-store'
import { cn } from '~/lib/utils'

/**
 * The route-entrance delay, mirroring the value {@link FloatingActionButton}
 * used to bake in: on a fresh navigation the stack waits for the route
 * transition to settle, then pops in, so a `fixed` FAB never reads as dragging.
 */
const ROUTE_ENTRANCE_DELAY = 0.45
/** How long a navigation keeps applying that delay before add/remove goes fast. */
const ROUTE_ENTRANCE_WINDOW_MS = (ROUTE_ENTRANCE_DELAY + durations.base) * 1000

/**
 * The single, shared FAB renderer. Mounted once in the root layout (a sibling of
 * `BottomNav`/`AppFooter`, deliberately outside `RouteTransition` so the column
 * is never dragged by the route transform). Reads {@link useFabStackStore} and
 * lays every registered FAB out in one bottom-anchored `flex-col-reverse`
 * column, ordered by priority. Each item is a `motion.div` with `layout` inside
 * `AnimatePresence`, so adding, removing, or re-prioritizing a FAB reflows the
 * survivors into their new slot with no manual offset math.
 *
 * Owns all positioning (fixed placement, z-index, column layout); the button
 * itself keeps only its visual styling.
 */
export function FabStack() {
  const fabs = useFabStackStore((s) => s.fabs)
  const messages = useChatStore((s) => s.messages)
  // `usePathname` answers null wherever there is no App Router context around
  // the tree — which is every jsdom render, so an unguarded read here throws on
  // any suite that happens to mount a FAB. `app-footer.tsx` coalesces for the
  // same reason; the empty string is in no branch below, so it lands on the
  // resting offset.
  const pathname = usePathname() ?? ''

  // A fresh navigation makes the newly-registered FABs wait for the route
  // transition; anything toggled later in the same page session animates
  // immediately (no artificial delay).
  const [enterDelay, setEnterDelay] = useState(ROUTE_ENTRANCE_DELAY)
  useEffect(() => {
    setEnterDelay(ROUTE_ENTRANCE_DELAY)
    const timer = setTimeout(() => setEnterDelay(0), ROUTE_ENTRANCE_WINDOW_MS)
    return () => clearTimeout(timer)
  }, [pathname])

  // Lift the column when a sticky bottom input footer would otherwise sit under
  // the FAB on mobile: the chat composer (once a chat has messages) and the
  // `/lists` add-item footer (always present on both the list and pantry tabs).
  const shouldMoveForInput =
    pathname === '/lists' || (messages.length > 0 && pathname === '/chat')

  const hasNoBottomElement = pathname.includes('/recipes/')

  const desktop = useContext(DesktopNavigationContext)
  let bottom = desktop ? 'bottom-6' : 'bottom-16 sm:bottom-20'
  if (hasNoBottomElement) {
    bottom = 'bottom-3'
  } else if (!hasNoBottomElement && shouldMoveForInput) {
    bottom = 'bottom-28'
  }

  return (
    <div
      className={cn(
        'fixed right-4 z-40 flex w-fit flex-col-reverse items-end gap-3 sm:right-6',
        // The lifted offset has no `sm:` override: on desktop the composer is
        // still there, so an unconditional `sm:bottom-6` would drop the FAB
        // back onto the input bar.
        bottom
      )}
    >
      <AnimatePresence>
        {fabs.map((fab) => (
          <motion.div
            key={fab.id}
            layout
            className='w-fit'
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: { duration: durations.base, ease, delay: enterDelay }
            }}
            exit={{
              opacity: 0,
              scale: 0.6,
              transition: { duration: durations.fast, ease }
            }}
            transition={{ layout: { duration: durations.base, ease } }}
          >
            {fab.render ? (
              fab.render()
            ) : (
              <FloatingActionButton
                aria-label={fab.ariaLabel}
                onClick={fab.onClick}
              >
                {fab.icon}
              </FloatingActionButton>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
