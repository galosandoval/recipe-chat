'use client'

import { useContext } from 'react'
import { DesktopNavigationContext } from './navigation-frame'
import { useSession } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import { useRecipeSlug } from '~/hooks/use-recipe-slug'
import {
  CookingPotIcon,
  LibraryBigIcon,
  MessageSquareIcon,
  type LucideIcon
} from 'lucide-react'

/** The Chat History route, which swaps the app header for a back header. */
export const CHAT_HISTORY_PATH = '/chat/history'

export const NAV_ITEMS = [
  { value: '/chat', Icon: MessageSquareIcon, label: 'chat' },
  { value: '/recipes', Icon: CookingPotIcon, label: 'recipes' },
  { value: '/lists', Icon: LibraryBigIcon, label: 'lists' }
] as const satisfies ReadonlyArray<{
  value: string
  Icon: LucideIcon
  label: 'chat' | 'recipes' | 'lists'
}>

/**
 * Keep the current section primary so it stays distinct from muted hover states.
 */
export const ACTIVE_NAV_ITEM_CLASSES =
  'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground font-semibold'

/** Whether `pathname` is inside the section a nav item points at. */
export function isNavItemCurrent(pathname: string, value: string) {
  return pathname === value || pathname.startsWith(`${value}/`)
}

export function useNavigationLayout() {
  const { data: session } = useSession()
  const pathname = usePathname()
  const slug = useRecipeSlug()

  const desktop = useContext(DesktopNavigationContext)
  if (pathname === `/recipes/${slug}`) return 'recipe-detail'
  if (!session) return 'guest'
  return desktop ? 'desktop' : 'compact'
}
