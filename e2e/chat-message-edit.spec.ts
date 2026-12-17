import { expect, test as base, type Page, type Locator } from '@playwright/test'
import { once } from 'node:events'
import { json } from 'node:stream/consumers'
import { createServer, type ServerResponse } from 'node:http'
import { chatParams } from '../src/schemas/chats-schema'
import { createPrismaClient } from '../src/server/prisma-client'

type ControlledReply = {
  request: ReturnType<typeof chatParams.parse>
  response: ServerResponse
}

const test = base.extend<{ replies: ControlledReply[] }>({
  async replies({ page }, use) {
    const replies: ControlledReply[] = []
    const server = createServer((request, response) => {
      void json(request)
        .then((body) => {
          const parsed = chatParams.safeParse(body)
          if (!parsed.success) {
            response.writeHead(400).end()
            return
          }
          response.writeHead(200, {
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Vercel-AI-Data-Stream': 'v1'
          })
          response.flushHeaders()
          replies.push({ request: parsed.data, response })
        })
        .catch(() => response.writeHead(400).end())
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string')
      throw new Error('Reply server failed to bind')

    try {
      await page.route('**/api/chat', (route) =>
        route.continue({ url: `http://127.0.0.1:${address.port}/api/chat` })
      )
      await use(replies)
    } finally {
      server.closeAllConnections()
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
  }
})

function sendText({ response }: ControlledReply, text: string, finish = false) {
  const chunk = '0:' + JSON.stringify(text) + '\n'
  if (finish) response.end(chunk)
  else response.write(chunk)
}

/** The client refetches after commit. Streamed upsert headers arrive earlier. */
function waitForSavedReply(page: Page) {
  return page.waitForResponse(
    (response) =>
      response.url().includes('chats.getMessagesById') && response.ok()
  )
}

async function seedChat() {
  const db = createPrismaClient()
  try {
    const user = await db.user.findUniqueOrThrow({
      where: { username: 'alice@prisma.io' }
    })
    const recipe = await db.recipe.upsert({
      where: { slug: 'saved-skillet-beans' },
      update: {},
      create: {
        name: 'Saved skillet beans',
        slug: 'saved-skillet-beans',
        description: 'Finish with lime and cilantro.',
        saved: true,
        userId: user.id
      }
    })
    const chat = await db.chat.create({ data: { userId: user.id } })
    const transcript = [
      {
        role: 'user',
        content: 'Earlier dinner request',
        generatedPrompt: false
      },
      { role: 'assistant', content: 'Earlier dinner reply' },
      { role: 'user', content: 'Make it for four', generatedPrompt: false },
      { role: 'assistant', content: 'Obsolete reply' },
      {
        role: 'user',
        content: 'Generate a recipe for  Saved skillet beans: Quick dinner'
      },
      { role: 'assistant', content: 'Saved skillet bean instructions' },
      {
        role: 'user',
        content: 'Another obsolete request',
        generatedPrompt: false
      }
    ] as const
    const start = Date.now()
    for (const [index, message] of transcript.entries()) {
      await db.message.create({
        data: {
          ...message,
          chatId: chat.id,
          createdAt: new Date(start + index),
          recipes: index === 5 ? { create: { recipeId: recipe.id } } : undefined
        }
      })
    }
    return { recipeSlug: recipe.slug, chatId: chat.id }
  } finally {
    await db.$disconnect()
  }
}

test.describe('mobile', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  })

  test('edits an earlier typed message and reopens the shortened chat', async ({
    page,
    replies
  }) => {
    const { recipeSlug } = await seedChat()
    await page.goto('/chat')

    const conversation = page.getByLabel('Conversation')
    const editButtons = conversation.getByRole('button', {
      name: 'Edit',
      exact: true
    })
    await expect(editButtons).toHaveCount(3)
    const edit = editButtons.nth(1)
    await expect(edit).toHaveCSS('opacity', '1')
    await edit.tap()

    const editor = page.getByRole('textbox', { name: 'Edit message' })
    await expect(editor).toHaveValue('Make it for four')
    await expect(
      page.getByText('Sending this edit will remove all later messages.')
    ).toBeVisible()
    await editor.fill('Make it for two')
    await page.getByRole('button', { name: 'Send edit' }).tap()

    await expect.poll(() => replies.length).toBe(1)
    const { request } = replies[0]
    expect(request.messages.map(({ content }) => content)).toEqual([
      'Earlier dinner request',
      'Earlier dinner reply',
      'Make it for two'
    ])
    expect(request.context?.page).toBe('recipes')
    expect(request.expand).toBe(false)

    const saved = waitForSavedReply(page)
    sendText(replies[0], 'Fresh reply for two', true)
    await saved
    await expect(page.getByText('Fresh reply for two')).toBeVisible()
    await page.reload()
    for (const text of [
      'Earlier dinner request',
      'Earlier dinner reply',
      'Make it for two',
      'Fresh reply for two'
    ]) {
      await expect(page.getByText(text, { exact: true })).toBeVisible()
    }
    for (const text of [
      'Make it for four',
      'Obsolete reply',
      'Another obsolete request',
      'Saved skillet bean instructions'
    ]) {
      await expect(page.getByText(text, { exact: true })).toHaveCount(0)
    }

    await page.goto('/recipes')
    await page.getByText('Saved skillet beans', { exact: true }).first().click()
    await expect(page).toHaveURL(new RegExp('/recipes/' + recipeSlug))
    await expect(page.getByText('Finish with lime and cilantro.')).toBeVisible()
  })
})

test('stops streaming on Edit, keeps partial output on Cancel, and preserves the composer draft', async ({
  page,
  replies
}) => {
  await page.goto('/chat')
  const newChat = page.getByRole('button', { name: 'New chat' })
  if (await newChat.isVisible()) await newChat.click()
  const composer = page.locator('#chat-composer-input')
  await composer.fill('Original streaming question')
  await composer.press('Enter')
  await expect.poll(() => replies.length).toBe(1)
  sendText(replies[0], 'Partial obsolete output')
  await expect(page.getByText('Partial obsolete output')).toBeVisible()
  await composer.fill('Unsent composer draft')

  const edit = page
    .locator('[data-slot=bubble]')
    .filter({
      has: page.getByText('Original streaming question', { exact: true })
    })
    .getByRole('button', { name: 'Edit', exact: true })
  await page.mouse.move(0, 0)
  await expect(edit).toHaveCSS('opacity', '0')
  await page.getByText('Original streaming question').hover()
  await expect(edit).toHaveCSS('opacity', '1')
  await page.mouse.move(0, 0)
  await edit.focus()
  await expect(edit).toHaveCSS('opacity', '1')
  await edit.press('Enter')
  await expect.poll(() => replies[0].response.destroyed).toBe(true)

  const editor = page.getByRole('textbox', { name: 'Edit message' })
  await expect(editor).toBeFocused()
  await editor.fill('Canceled draft')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByText('Original streaming question')).toBeVisible()
  await expect(page.getByText('Partial obsolete output')).toBeVisible()
  await expect(composer).toHaveValue('Unsent composer draft')

  await composer.press('Enter')
  await expect.poll(() => replies.length).toBe(2)
  await composer.fill('Unsent composer draft')
  await edit.press('Enter')
  await editor.fill('Revised streaming question')
  await page.getByRole('button', { name: 'Send edit' }).click()
  await expect(page.getByText('Revised streaming question')).toBeVisible()
  await expect.poll(() => replies[1].response.destroyed).toBe(true)
  sendText(replies[1], 'Late obsolete output', true)
  await expect.poll(() => replies.length).toBe(3)
  sendText(replies[2], 'Replacement response', true)
  await expect(page.getByText('Replacement response')).toBeVisible()
  await expect(page.getByText(/obsolete output/i)).toHaveCount(0)
  await expect(composer).toHaveValue('Unsent composer draft')
})

test('keeps an earlier stopped reply after editing a persisted follow-up', async ({
  page,
  replies
}) => {
  await seedChat()
  await page.goto('/chat')
  await expect(page.getByText('Earlier dinner request')).toBeVisible()
  const composer = page.locator('#chat-composer-input')
  await composer.fill('A question with a stopped reply')
  await composer.press('Enter')
  await expect.poll(() => replies.length).toBe(1)
  sendText(replies[0], 'Earlier partial reply')
  await expect(page.getByText('Earlier partial reply')).toBeVisible()

  await page
    .locator('[data-slot=bubble]')
    .filter({
      has: page.getByText('A question with a stopped reply', { exact: true })
    })
    .getByRole('button', { name: 'Edit', exact: true })
    .press('Enter')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()

  await composer.fill('A follow-up to edit')
  await composer.press('Enter')
  await expect.poll(() => replies.length).toBe(2)
  const refetched = waitForSavedReply(page)
  sendText(replies[1], 'Reply to the unedited follow-up', true)
  await refetched

  await page
    .locator('[data-slot=bubble]')
    .filter({ has: page.getByText('A follow-up to edit', { exact: true }) })
    .getByRole('button', { name: 'Edit', exact: true })
    .press('Enter')
  await page
    .getByRole('textbox', { name: 'Edit message' })
    .fill('Edited follow-up')
  await page.getByRole('button', { name: 'Send edit' }).click()
  await expect.poll(() => replies.length).toBe(3)
  expect(replies[2].request.messages.map(({ content }) => content)).toContain(
    'Earlier partial reply'
  )
  const saved = waitForSavedReply(page)
  sendText(replies[2], 'Reply to the edited follow-up', true)
  await saved
  await expect(page.getByText('Reply to the edited follow-up')).toBeVisible()

  await page.reload()
  await expect(page.getByText('Earlier partial reply')).toBeVisible()
  await expect(
    page.getByText('Edited follow-up', { exact: true })
  ).toBeVisible()
  await expect(page.getByText('Reply to the unedited follow-up')).toHaveCount(0)
})

test('refreshes an unseen reply and keeps the edit draft for retry', async ({
  page,
  replies
}) => {
  const { chatId } = await seedChat()
  await page.goto('/chat')
  const bubble = page.locator('[data-slot=bubble]').filter({
    has: page.getByText('Another obsolete request', { exact: true })
  })
  await bubble.hover()
  await bubble.getByRole('button', { name: 'Edit', exact: true }).click()
  const editor = page.getByRole('textbox', { name: 'Edit message' })
  const send = page.getByRole('button', { name: 'Send edit' })
  const warning = page.getByText(
    'Sending this edit will remove all later messages.'
  )
  await editor.fill('Keep this correction')
  await expect(warning).toHaveCount(0)

  const db = createPrismaClient()
  try {
    await db.chat.update({
      where: { id: chatId },
      data: {
        updatedAt: new Date(),
        messages: {
          create: { role: 'assistant', content: 'Reply from another tab' }
        }
      }
    })
  } finally {
    await db.$disconnect()
  }

  await send.click()
  await expect(page.getByText('Reply from another tab')).toBeVisible()
  await expect(editor).toHaveValue('Keep this correction')
  await expect(warning).toBeVisible()
  expect(replies).toHaveLength(0)
  await send.click()
  await expect.poll(() => replies.length).toBe(1)
  expect(replies[0].request.messages.at(-1)?.content).toBe(
    'Keep this correction'
  )
  sendText(replies[0], 'Retry succeeded', true)
  await expect(page.getByText('Retry succeeded')).toBeVisible()
  await expect(page.getByText('Reply from another tab')).toHaveCount(0)
})

test('floating chat keeps the first and last content clear across a send', async ({
  page,
  replies
}) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await page.goto('/chat')
  const input = page.getByPlaceholder(/Ask about a recipe|Follow up/i)
  await expect(input).toBeVisible()
  const fresh = page.getByRole('button', { name: /new chat/i })
  if (await fresh.isVisible()) await fresh.click()
  await checkPickContrast(page.getByRole('button', { name: /Today’s pick/ }))
  const viewport = page.getByLabel('Conversation', { exact: true })
  const header = page.getByRole('banner')
  const first = viewport.getByRole('heading').first()
  await expect(first).toBeVisible()

  const composer = page.locator('[data-chat-composer]')
  async function checkLayout(start: Locator, end: Locator) {
    await expect(header).toBeVisible()
    const bounds = await viewport.boundingBox()
    expect(bounds?.y).toBe(0)
    expect(
      await viewport.evaluate((el) => el.scrollWidth - el.clientWidth)
    ).toBe(0)
    expect(bounds!.x + bounds!.width).toBe(page.viewportSize()!.width)
    await viewport.evaluate((el) => el.scrollTo(0, 0))
    await expect
      .poll(async () => {
        const top = await header.boundingBox()
        return (await start.boundingBox())!.y - top!.y - top!.height
      })
      .toBeGreaterThanOrEqual(0)
    await viewport.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await expect
      .poll(async () => {
        const last = await end.boundingBox()
        return (await composer.boundingBox())!.y - last!.y - last!.height
      })
      .toBeGreaterThanOrEqual(0)
  }

  const last = viewport.getByRole('button').last()
  await input.fill('Pasta with vegetables '.repeat(10))
  await checkLayout(first, last)
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(header).toHaveCSS('width', '1100px')
  await checkLayout(first, last)
  await expect(composer).toHaveCSS('width', '640px')
  expect((await composer.boundingBox())!.x).toBe(320)
  const pick = page.getByRole('button', { name: /Today’s pick/ })
  const more = page.getByRole('button', { name: 'More ideas' })
  await checkPickContrast(more)
  await expect(more).toHaveCSS('transition-duration', '0s')
  await expect(pick).toHaveCSS('padding', '22px')
  await expect(pick).toHaveCSS('border-radius', '18px')
  await expect(pick).toHaveCSS('transition-duration', '0s')
  const surface = await pick.evaluate(
    (el) => getComputedStyle(el).backgroundColor
  )
  await pick.hover({ position: { x: 11, y: 20 } })
  await expect(pick).not.toHaveCSS('background-color', surface)
  await expect(pick.locator('strong')).toHaveCSS(
    'text-decoration-line',
    'underline'
  )
  await page.setViewportSize({ width: 320, height: 540 })
  await input.press('Enter')
  await expect.poll(() => replies.length).toBe(1)
  sendText(replies[0], 'Dinner ideas '.repeat(200) + 'Enjoy dinner.', true)
  const request = viewport.getByText(/^Pasta with vegetables/)
  const reply = viewport.getByText(/Enjoy dinner\.$/)
  await expect(reply).toBeVisible()
  await expect(fresh).toBeVisible()
  await checkLayout(request, reply)
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(header).toHaveCSS('width', '1100px')
  await checkLayout(request, reply)
})

test('floating chat supports Spanish, enlarged text and keyboard focus', async ({
  page,
  baseURL
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page
    .context()
    .addCookies([{ name: 'NEXT_LOCALE', value: 'es', url: baseURL! }])
  await page.goto('/chat')
  const header = page.getByRole('banner')
  const settings = header.getByRole('button', { name: 'Ajustes' })
  const history = page.getByRole('button', { name: 'Historial de chats' })
  for (const action of [settings, history]) {
    await expect(action).toHaveCSS('width', '36px')
    await expect(action).toHaveCSS('height', '36px')
  }
  const pick = page.getByRole('button', { name: /La elección de hoy/ })
  const fresh = page.getByRole('button', { name: 'Nuevo chat' })
  await showWelcome(pick, fresh)
  await checkPickContrast(pick)
  const more = page.getByRole('button', { name: 'Más ideas' })
  await checkPickContrast(more)
  await expect(page.getByText(/Alice/)).toBeVisible()
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  await settings.focus()
  await page.keyboard.press('Tab')
  await expect(history).toBeFocused()
  await expect(history).toHaveCSS('outline-style', 'solid')
  for (const target of [
    settings,
    history,
    page.getByRole('button', { name: 'Enviar mensaje' })
  ]) {
    const rect = await target.boundingBox()
    expect(rect!.width).toBeGreaterThanOrEqual(24)
    expect(rect!.height).toBeGreaterThanOrEqual(24)
    await expect(target).toBeInViewport({ ratio: 1 })
  }
  const tabs = page.locator('[data-chat-nav]:visible nav button')
  await expect(tabs).toHaveCount(3)
  for (const tab of await tabs.all()) {
    await expect(tab).toBeInViewport({ ratio: 1 })
    expect(await tab.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true
    )
  }
  const conversation = page.getByLabel('Conversación', { exact: true })
  await expect(conversation).toBeVisible()
  expect(
    await conversation.evaluate((el) => el.scrollWidth - el.clientWidth)
  ).toBe(0)
})

async function showWelcome(pick: Locator, fresh: Locator) {
  await pick.or(fresh).first().waitFor()
  if (await fresh.isVisible()) await fresh.click()
  await expect(pick).toBeVisible()
}

async function checkPickContrast(pick: Locator) {
  const ratio = await pick.evaluate((button) => {
    const context = document.createElement('canvas').getContext('2d')!
    function luminance(color: string) {
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      const [r, g, b] = Array.from(
        context.getImageData(0, 0, 1, 1).data,
        (value) => {
          const channel = value / 255
          return channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4
        }
      )
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const style = getComputedStyle(button)
    const background = luminance(style.backgroundColor)
    const text = luminance(style.color)
    return (
      (Math.max(background, text) + 0.05) / (Math.min(background, text) + 0.05)
    )
  })
  expect(ratio).toBeGreaterThanOrEqual(4.5)
}

test.describe('Daily pick', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 } })

  test('explains a dietary conflict and offers compliant alternatives', async ({
    page
  }) => {
    await page.goto('/chat')
    await showWelcome(
      page.getByRole('button', { name: /Today’s pick/ }),
      page.getByRole('button', { name: 'New chat' })
    )
    const input = page.locator('#chat-composer-input')
    await input.fill('I cannot eat walnuts. Suggest a walnut pesto dinner.')
    await input.press('Enter')
    const conversation = page.getByLabel('Conversation', { exact: true })
    const explanation = conversation.locator(
      '[data-slot="bubble"][data-align="start"]'
    )
    await expect(explanation).toContainText(/walnut/i, { timeout: 45000 })
    await expect(explanation).toContainText(
      /avoid|cannot|can't|instead|without|alternative|restrict|conflict|free|skip|substitut/i
    )
    await expect(explanation).not.toContainText(/allerg/i)
    const alternatives = conversation.getByText(/^Main ingredients:/)
    await expect(alternatives.first()).toBeVisible({ timeout: 45000 })
    for (const ingredients of await alternatives.allTextContents())
      expect(ingredients).not.toMatch(/\bwalnuts?\b/i)
  })

  test('rotates all three ideas without sending or moving focus', async ({
    page,
    replies
  }) => {
    await page.goto('/chat')
    const pick = page.getByRole('button', { name: /Today’s pick/ })
    await showWelcome(pick, page.getByRole('button', { name: 'New chat' }))
    const ideas = page.locator('[aria-live="polite"] button strong')
    await expect(ideas).toHaveCount(3)
    const filters = page
      .locator('section')
      .filter({ has: page.getByText('Filters', { exact: true }) })
      .last()
    const initialFilters = await filters.innerHTML()
    const initial = await ideas.allTextContents()
    const input = page.locator('#chat-composer-input')
    await input.fill('Save for later')
    await expect(ideas).toHaveText(initial)
    const more = page.getByRole('button', { name: 'More ideas' })
    expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(24)
    await more.click()
    await expect(input).toBeFocused()
    for (const title of initial)
      await expect(ideas.filter({ hasText: title })).toHaveCount(0)
    await more.focus()
    await more.press('Enter')
    await expect(more).toBeFocused()
    expect(await filters.innerHTML()).toBe(initialFilters)
    await expect(more).toHaveCSS('outline-style', 'solid')
    await expect(input).toHaveValue('Save for later')
    expect(replies).toHaveLength(0)
  })

  test('updates the meal on an open phone without sending', async ({
    page,
    replies
  }) => {
    await page.clock.install({ time: new Date(2026, 0, 1, 10, 55) })
    await page.goto('/chat')
    const pick = page.getByRole('button', { name: /Today’s pick/ })
    await showWelcome(pick, page.getByRole('button', { name: 'New chat' }))
    await expect(page.getByText(/Good morning/)).toBeVisible()
    const breakfast = await pick.innerText()
    await page.clock.fastForward('06:10:00')
    await expect(page.getByText(/Good evening/)).toBeVisible()
    await expect(pick).not.toHaveText(breakfast)
    expect(replies).toHaveLength(0)
  })

  for (const action of ['padding', 'title', 'tap', 'Enter', 'Space']) {
    test(`${action} sends just the prompt once and keeps the draft`, async ({
      page,
      replies
    }) => {
      await page.goto('/chat')
      const pick = page.getByRole('button', { name: /Today’s pick/ })
      const fresh = page.getByRole('button', { name: 'New chat' })
      await showWelcome(pick, fresh)
      const input = page.locator('#chat-composer-input')
      await input.fill('Save this for later')
      const prompt = await pick.locator('strong').innerText()
      if (action === 'padding') await pick.click({ position: { x: 11, y: 20 } })
      else if (action === 'title') await pick.getByText(prompt).click()
      else if (action === 'tap') await pick.tap()
      else {
        await page.keyboard.press('Tab')
        await pick.focus()
        await expect(pick).toHaveCSS('outline-style', 'solid')
        await expect(pick.locator('strong')).toHaveCSS(
          'text-decoration-line',
          'underline'
        )
        await page.keyboard.press(action)
      }
      await expect.poll(() => replies.length).toBe(1)
      expect(replies[0].request.generalChat).toBe(true)
      expect(replies[0].request.messages.map((m) => m.content)).toEqual([
        prompt
      ])
      await expect(input).toHaveValue('Save this for later')
    })
  }
  test('resumes messages without showing the welcome', async ({ page }) => {
    await seedChat()
    await page.addInitScript(() => {
      new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes) {
            if (
              node instanceof HTMLElement &&
              [node, ...node.querySelectorAll('button')].some(
                (el) =>
                  el.matches('button') &&
                  el.textContent?.includes('Today’s pick')
              )
            )
              document.documentElement.dataset.sawWelcome = 'yes'
          }
      }).observe(document, { childList: true, subtree: true })
    })
    await page.goto('/chat')
    await expect(page.getByText('Earlier dinner request')).toBeAttached()
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-saw-welcome',
      'yes'
    )
  })
})
