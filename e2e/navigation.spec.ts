import { expect, test } from '@playwright/test'

test('signed-in navigation switches from tabs to one floating banner', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/chat')
  const banner = page.getByRole('banner')
  const nav = page.getByRole('navigation')
  const settings = banner.getByRole('button', { name: 'Settings' })
  const history = banner.getByRole('button', { name: 'Chat history' })
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const width of [390, 768, 1023, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(nav).toHaveCount(1)
      await expect(
        nav.getByRole(width < 1024 ? 'button' : 'link', {
          name: 'Chat'
        })
      ).toHaveAttribute('aria-current', 'page')
      await expect(page.getByText('RecipeChat', { exact: true })).toHaveCount(1)
      await expect(settings).toBeVisible()
      await expect(history).toBeVisible()
      const box = (await banner.boundingBox())!
      expect(box.x + box.width / 2).toBeCloseTo(width / 2)
      expect(
        await banner.evaluate((el) => el.scrollWidth - el.clientWidth)
      ).toBe(0)
    }
  }

  for (const name of ['Recipes', 'Collections', 'Chat']) {
    const link = nav.getByRole('link', { name })
    await link.focus()
    await link.press('Enter')
    await expect(link).toHaveAttribute('aria-current', 'page')
    await expect(settings).toBeVisible()
    await expect(history).toBeVisible()
  }
  await settings.click()
  await expect(page.getByText('Logout', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await history.click()
  await expect(page).toHaveURL(/\/chat\/history/)
  await expect(nav.getByRole('link', { name: 'Chat' })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await banner.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/chat$/)
})

test('Spanish navigation fits enlarged text across sections', async ({
  page,
  baseURL
}) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await page
    .context()
    .addCookies([{ name: 'NEXT_LOCALE', value: 'es', url: baseURL! }])
  for (const path of ['/chat', '/recipes', '/lists']) {
    await page.goto(path)
    await page.addStyleTag({ content: 'html {font-size:200%}' })
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      for (const width of [390, 1023, 1024, 1440]) {
        await page.setViewportSize({ width, height: 850 })
        const nav = page.getByRole('navigation')
        await expect(nav).toHaveCount(1)
        await expect(nav.getByRole('button')).toHaveCount(3)
        await expect(nav.locator('[aria-current=page]')).toHaveAttribute(
          'aria-current',
          'page'
        )
        for (const area of [
          nav,
          page.getByRole('banner'),
          page.getByRole('main')
        ]) {
          await expect
            .poll(() => area.evaluate((el) => el.scrollWidth - el.clientWidth))
            .toBe(0)
        }
      }
    }
  }
})
