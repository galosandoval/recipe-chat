import '@testing-library/jest-dom'
import { screen } from '@testing-library/react'
import { DesktopNavigationContext } from './navigation-frame'
import { AppHeader, BottomNav } from './app-header'
import { RouteProvider } from '~/lib/test-route-provider'
import { renderWithTranslations, en } from '~/lib/test-translations'

/**
 * The settings menu pulls in tRPC-backed dialogs; these tests are about which
 * chrome renders at which width, not what the menu holds.
 */
jest.mock('./settings-dropdown-menu', () => ({
  NavDropdownMenu: () => <button aria-label='settings-menu' />
}))

function renderNav(url: string) {
  return renderWithTranslations(
    <RouteProvider url={url}>
      <BottomNav />
    </RouteProvider>
  )
}

const currentTab = () => document.querySelector('[aria-current="page"]')

const tabFor = (label: string) => screen.getByText(label).closest('button')!

it('marks the tab matching the current route as the current page', () => {
  renderNav('/recipes')

  expect(currentTab()?.textContent).toBe(en.nav.recipes)
})

it('marks a tab current on nested routes under it', () => {
  renderNav('/chat/history?scope=recipes')

  expect(currentTab()?.textContent).toBe(en.nav.chat)
})

/**
 * The bug was never the `aria-current` logic — it was that the active plate
 * (`bg-card`) sat 0.005 lightness off `--background` and so read as unstyled.
 * Pin the plate itself, or the same invisible highlight can come back green.
 */
it('gives only the current tab a filled plate', () => {
  renderNav('/lists')

  expect(tabFor(en.nav.lists).className).toContain('bg-primary')
  expect(tabFor(en.nav.chat).className).not.toContain('bg-primary')
  expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
})

/**
 * The tab height is a density decision, not a styling accident: the bar was a
 * step taller than it needed to be and cost content height on short phones.
 * Pin it, the same way the active plate is pinned above. 40px is a deliberate
 * call to go under the 44px tap-target minimum for the density.
 */
it('keeps the tabs at the shortened height', () => {
  renderNav('/recipes')

  expect(tabFor(en.nav.recipes).className).toContain('min-h-10')
})

it('keeps the header at md for a signed-out visitor', () => {
  const { container } = renderWithTranslations(
    <RouteProvider url='/' session={null}>
      <AppHeader />
    </RouteProvider>
  )

  expect(container.querySelector('header')?.className).not.toContain(
    'md:hidden'
  )
  expect(screen.queryByRole('button', { name: 'settings-menu' })).toBeTruthy()
})

it('puts navigation in a single desktop banner on Chat', () => {
  renderWithTranslations(
    <DesktopNavigationContext.Provider value={true}>
      <RouteProvider url='/chat'>
        <AppHeader />
        <BottomNav />
      </RouteProvider>
    </DesktopNavigationContext.Provider>
  )

  expect(screen.getByRole('banner')).toContainElement(
    screen.getByRole('navigation')
  )
  expect(screen.getByText(en.nav.appName)).toBeVisible()
  expect(
    screen.getByRole('link', { name: en.nav.chat, current: 'page' })
  ).toHaveAttribute('href', '/chat')
  expect(screen.getByRole('button', { name: 'settings-menu' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: en.chat.history.title })
  ).toBeVisible()
})

it('keeps only recipe actions on detail screens', () => {
  renderWithTranslations(
    <RouteProvider url='/recipes/pesto' params={{ slug: 'pesto' }}>
      <AppHeader />
      <BottomNav />
    </RouteProvider>
  )

  expect(screen.queryByRole('navigation')).toBeNull()
  expect(screen.getByRole('button', { name: en.common.back })).toBeVisible()
  expect(
    screen.getByRole('button', { name: en.recipes.byId.edit })
  ).toBeVisible()
})
