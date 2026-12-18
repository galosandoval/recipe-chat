/** @jest-environment node */
import { createTestUser, testPrisma as db, truncateAll } from '../test-db'
import { migrateRecipeOptions } from './historical-recipe-options'

beforeEach(truncateAll)
afterAll(() => db.$disconnect())

async function createSharedRecipeHistory(saved: boolean) {
  const { id: userId } = await createTestUser()
  const { id: chatId } = await db.chat.create({ data: { userId } })
  const complete = await db.recipe.create({
    data: {
      userId,
      name: 'Soup',
      saved,
      ingredients: { create: { rawString: '1 potato' } },
      instructions: { create: { description: 'Boil until tender.' } }
    }
  })
  const option = await db.recipe.create({
    data: { userId, name: 'Tacos', description: 'With beans' }
  })
  await db.message.create({
    data: {
      chatId,
      role: 'assistant',
      content: 'Ideas',
      createdAt: new Date(1),
      recipes: { create: [{ recipeId: complete.id }, { recipeId: option.id }] }
    }
  })
  await db.message.create({
    data: {
      chatId,
      role: 'assistant',
      content: 'Here you go',
      createdAt: new Date(2),
      recipes: { create: { recipeId: complete.id } }
    }
  })
  return { complete, option }
}

function messages() {
  return db.message.findMany({
    orderBy: { createdAt: 'asc' },
    include: { recipes: true }
  })
}

it.each([true, false])(
  'converts a proposal once and preserves both links to the expanded Recipe (saved=%s)',
  async (saved) => {
    const { complete, option } = await createSharedRecipeHistory(saved)
    const before = await messages()
    await migrateRecipeOptions(db)
    const after = await messages()
    expect(after).toEqual([
      {
        ...before[0],
        content: 'Ideas\n\n- Tacos — With beans',
        recipes: before[0]?.recipes.filter(
          (link) => link.recipeId === complete.id
        )
      },
      before[1]
    ])
    expect(await db.recipe.findUnique({ where: { id: complete.id } })).toEqual(
      complete
    )
    expect(await db.recipe.findUnique({ where: { id: option.id } })).toEqual(
      option
    )
    await migrateRecipeOptions(db)
    expect(await messages()).toEqual(after)
  }
)

it('can restart after interruption before commit', async () => {
  await createSharedRecipeHistory(false)
  const original = await messages()
  await expect(
    db.$transaction(async (tx) => {
      await migrateRecipeOptions(tx)
      throw new Error('interrupted')
    })
  ).rejects.toThrow('interrupted')
  expect(await messages()).toEqual(original)
  expect(await migrateRecipeOptions(db)).toBe(1)
  expect((await messages())[0]?.content).toBe('Ideas\n\n- Tacos — With beans')
})

it('keeps saved and foreign links while transcribing partial options in link order', async () => {
  const owner = await createTestUser()
  const other = await createTestUser()
  const chat = await db.chat.create({ data: { userId: owner.id } })
  const message = await db.message.create({
    data: { chatId: chat.id, role: 'assistant', content: '' }
  })
  const recipes = [
    { name: 'Later', ingredients: { create: { rawString: '1 egg' } } },
    { name: 'Earlier', instructions: { create: { description: 'Mix' } } },
    { name: 'Saved', saved: true },
    { name: 'Foreign', userId: other.id }
  ]
  for (const [i, recipe] of recipes.entries()) {
    await db.recipe.create({
      data: {
        userId: owner.id,
        ...recipe,
        messages: {
          create: { messageId: message.id, createdAt: new Date(10 - i) }
        }
      }
    })
  }
  await migrateRecipeOptions(db)
  const result = await db.message.findUniqueOrThrow({
    where: { id: message.id },
    include: { recipes: { include: { recipe: true } } }
  })
  expect(result.content).toBe('- Earlier\n- Later')
  expect(result.recipes.map((link) => link.recipe.name).sort()).toEqual([
    'Foreign',
    'Saved'
  ])
})
