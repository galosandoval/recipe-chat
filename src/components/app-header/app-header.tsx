'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { NavDropdownMenu } from './settings-dropdown-menu'
import { ArrowBigLeft, PencilIcon } from 'lucide-react'
import { useTranslations } from '~/hooks/use-translations'
import {
  floatingColumn,
  floatingPanel
} from '~/components/chat/floating-layout'
import { cn } from '~/lib/utils'
import { Button } from '~/components/button'
import { NavigationButton } from '~/components/navigation-button'
import { useRecipeEditStore } from '~/app/recipes/[slug]/recipe-edit-store'
import { useAppRouter } from '~/hooks/use-app-router'
import { ChatHistoryButton } from './chat-history-button'
import {
  ACTIVE_NAV_ITEM_CLASSES,
  CHAT_HISTORY_PATH,
  isNavItemCurrent,
  NAV_ITEMS,
  useNavigationLayout
} from './nav-shell'
import { buttonVariants } from '~/components/ui/button'

export const AppHeader = () => {
  const pathname = usePathname()
  const layout = useNavigationLayout()

  if (layout === 'recipe-detail') {
    return <RecipeByIdNavbar />
  }

  const chat = pathname === '/chat'
  const history = pathname === CHAT_HISTORY_PATH
  const desktop = layout === 'desktop'
  if (desktop || chat) {
    return (
      <header
        className={cn(
          desktop
            ? 'bg-card border-foreground/12 mx-auto grid w-[calc(100%-4rem)] max-w-[1100px] grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-[18px] border px-4 py-2 shadow-sm'
            : floatingColumn,
          chat ? [floatingPanel, 'top-(--top-gap)'] : 'my-3'
        )}
      >
        {desktop ? (
          <DesktopNavigation history={history} />
        ) : (
          <div className='grid grid-cols-[auto_1fr_auto] items-center gap-2 px-2 py-1 text-center'>
            <ChatHeader />
          </div>
        )}
      </header>
    )
  }

  return (
    <header className='mx-auto w-full max-w-2xl sm:pt-3'>
      <div
        className={cn(
          'glass-element from-background to-background/30 text-foreground sm:border-muted-foreground/20 grid w-full grid-cols-[auto_1fr_auto] items-center gap-2 border-b bg-gradient-to-b px-4 py-1 text-center [overflow-wrap:anywhere] sm:rounded-md sm:border',
          layout === 'guest' && 'md:hidden'
        )}
      >
        {history ? <ChatHistoryHeader /> : <ChatHeader />}
      </div>
    </header>
  )
}

function DesktopNavigation({ history }: { history: boolean }) {
  const pathname = usePathname()
  const t = useTranslations()

  return (
    <>
      <div className='flex items-center gap-2'>
        {history && <HistoryBackButton />}
        <h1 className='font-[ChatSerif,serif] text-xl font-semibold [overflow-wrap:anywhere]'>
          {t.nav.appName}
        </h1>
      </div>
      <nav className='flex gap-1'>
        {NAV_ITEMS.map(({ value, Icon, label }) => {
          const current = isNavItemCurrent(pathname, value)
          return (
            <Link
              key={value}
              href={value}
              aria-current={current ? 'page' : undefined}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'lg' }),
                'h-auto min-h-10 px-4 [overflow-wrap:anywhere] whitespace-normal focus-visible:ring-2 focus-visible:ring-offset-2',
                current && ACTIVE_NAV_ITEM_CLASSES
              )}
            >
              <Icon />
              {t.nav[label]}
            </Link>
          )
        })}
      </nav>
      <div className='flex justify-end gap-2'>
        <ChatHistoryButton />
        <NavDropdownMenu />
      </div>
    </>
  )
}

export const BottomNav = () => {
  const pathname = usePathname()
  const layout = useNavigationLayout()

  if (layout !== 'compact') {
    return null
  }

  return (
    <div
      data-chat-nav={pathname === '/chat' || undefined}
      className='w-full shrink-0'
    >
      <div className='mx-auto flex w-full max-w-2xl justify-center sm:pb-3'>
        <div className='glass-element from-background/30 to-background text-foreground border-muted-foreground/20 w-full border-t bg-gradient-to-t sm:rounded-md sm:border'>
          <BottomNavTabs />
        </div>
      </div>
    </div>
  )
}

function ChatHeader() {
  const t = useTranslations()

  return (
    <>
      <div className='justify-self-start'>
        <NavDropdownMenu />
      </div>
      <h1 className='floating:font-[ChatSerif,serif] floating:text-xl floating:leading-normal floating:font-semibold text-base'>
        {t.nav.appName}
      </h1>
      <div className='justify-self-end'>
        <ChatHistoryButton />
      </div>
    </>
  )
}

/**
 * Chat History's own header: a back arrow in the app header's left slot, the
 * same affordance the Recipe detail page uses to leave a drilled-into screen.
 */
function ChatHistoryHeader() {
  const t = useTranslations()

  return (
    <>
      <div className='justify-self-start'>
        <HistoryBackButton />
      </div>
      <h1 className='text-base'>{t.chat.history.title}</h1>
      <div />
    </>
  )
}

function HistoryBackButton() {
  const t = useTranslations()
  const router = useRouter()
  return (
    <Button
      variant='ghost'
      size='icon'
      aria-label={t.common.back}
      onClick={() => router.back()}
    >
      <ArrowBigLeft />
    </Button>
  )
}

/**
 * The Recipe detail's own header. Stays a `<header>` like the app header so it
 * exposes the same `banner` landmark — a `<nav>` here would hide the back and
 * edit controls from anything scoping to the banner.
 */
function RecipeByIdNavbar() {
  const t = useTranslations()
  const router = useAppRouter()
  return (
    <header>
      <div className='absolute inset-x-0 top-0 z-30 mx-auto flex w-full max-w-2xl flex-1 justify-between bg-transparent p-3'>
        <Button
          variant='outline'
          className='glass-background'
          aria-label={t.common.back}
          onClick={() => router.push('/recipes')}
          size='icon'
        >
          <ArrowBigLeft />
        </Button>

        <RecipeByIdEditButton />
      </div>
    </header>
  )
}

/**
 * The Recipe detail's edit affordance (issue #563): the former options-menu
 * ellipsis is now a plain Edit icon that flips the shared edit-mode flag. While
 * editing it hides — the edit form's Cancel/Save FABs and Delete button take
 * over, so the navbar doesn't duplicate those actions.
 */
function RecipeByIdEditButton() {
  const t = useTranslations()
  const isEditing = useRecipeEditStore((s) => s.isEditing)
  const setIsEditing = useRecipeEditStore((s) => s.setIsEditing)

  if (isEditing) return null

  return (
    <Button
      variant='outline'
      className='glass-background'
      size='icon'
      aria-label={t.recipes.byId.edit}
      onClick={() => setIsEditing(true)}
    >
      <PencilIcon />
    </Button>
  )
}

function BottomNavTabs() {
  const pathname = usePathname()
  const t = useTranslations()
  return (
    <nav className='mx-auto flex w-full justify-between gap-2 overflow-hidden px-3 py-1'>
      {NAV_ITEMS.map(({ value, Icon, label }) => {
        const isCurrent = isNavItemCurrent(pathname, value)

        return (
          <NavigationButton
            href={value}
            aria-current={isCurrent ? 'page' : undefined}
            className={cn(
              'text-card-foreground/75 active:bg-muted hover:bg-muted hover:text-foreground/75 flex flex-1 items-center justify-center rounded-md px-1 py-1 transition-colors duration-75 active:scale-[99%] [&_svg]:size-5',
              'h-auto min-h-10 min-w-0 [overflow-wrap:anywhere] whitespace-normal [&>span]:min-w-0 [&>span]:flex-wrap [&>span]:justify-center [&>span]:gap-1',
              isCurrent && ACTIVE_NAV_ITEM_CLASSES
            )}
            as={Button}
            variant='ghost'
            key={value}
          >
            <Icon />
            <span className='text-xs'>{t.nav[label]}</span>
          </NavigationButton>
        )
      })}
    </nav>
  )
}
