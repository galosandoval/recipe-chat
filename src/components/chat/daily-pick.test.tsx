import { fireEvent, render, screen } from '@testing-library/react'
import { DailyPick } from './daily-pick'
import { useChatStore } from './chat-store'

const vegan = {
  dietaryRestrictions: ['vegan'],
  cuisinePreferences: ['Texas beef BBQ', 'Thai'],
  householdSize: 4,
  cookingSkill: 'beginner',
  healthGoals: []
}
let mockProfile: typeof vegan | null | undefined
let mockFilters: { name: string; checked: boolean }[] | undefined
let mockIngredients: string[]

jest.mock('~/hooks/use-translations', () => ({
  useTranslations: () => require('../../../public/translations/en.json')
}))
jest.mock('~/trpc/react', () => ({
  api: {
    tasteProfile: { get: { useQuery: () => ({ data: mockProfile }) } },
    pantry: {
      byUserId: {
        useQuery: () => ({
          data: {
            ingredients: mockIngredients.map((itemName) => ({ itemName }))
          }
        })
      }
    }
  }
}))
jest.mock('~/hooks/use-filters-by-user-id', () => ({
  ...jest.requireActual('~/hooks/use-filters-by-user-id'),
  useFiltersByUserId: () => ({ data: mockFilters })
}))
jest.mock('./use-chat-session', () => ({ useChatSessionContext: () => ({}) }))
beforeEach(() => {
  mockProfile = null
  mockFilters = []
  mockIngredients = []
  useChatStore.setState({ usePantry: true })
})

function titles() {
  return screen
    .getAllByRole('button')
    .flatMap((button) => button.querySelector('strong')?.textContent ?? [])
}

it('rotates three distinct ideas with sparse inputs and keeps them stable on rerender', () => {
  const view = render(<DailyPick userId='cook' />)
  const first = titles()
  expect(first).toHaveLength(3)
  view.rerender(<DailyPick userId='cook' />)
  expect(titles()).toEqual(first)
  fireEvent.click(screen.getByRole('button', { name: 'More ideas' }))
  expect(new Set([...first, ...titles()]).size).toBe(6)
})

it('rotates through verified Pantry names and skips blanks', () => {
  mockIngredients = [' ', ' oats ', 'berries']
  render(<DailyPick userId='cook' />)
  expect(titles()[0]).toContain('with oats')
  fireEvent.click(screen.getByRole('button', { name: 'More ideas' }))
  expect(titles()[0]).toContain('with berries')
})

it('withholds conflicting ingredients, filters and custom cuisines across rotations', () => {
  mockProfile = vegan
  mockFilters = [{ name: 'bacon', checked: true }]
  mockIngredients = ['pork']
  render(<DailyPick userId='cook' />)
  for (let rotation = 0; rotation < 3; rotation++) {
    expect(titles()[0]).toContain('Thai')
    expect(titles()[0]).toContain('pantry')
    for (const title of titles()) {
      expect(title).toContain('for 4')
      expect(title).toContain('dietary restrictions')
      expect(title).toContain('filters')
      expect(title).not.toMatch(/bacon|pork|beef/i)
    }
    fireEvent.click(screen.getByRole('button', { name: 'More ideas' }))
  }
})

it('keeps suggestions generic until both queries resolve', () => {
  mockIngredients = ['bacon']
  mockProfile = undefined
  const view = render(<DailyPick userId='cook' />)
  expect(titles()[0]).toMatch(/in one pan/)
  mockProfile = null
  mockFilters = undefined
  view.rerender(<DailyPick userId='cook' />)
  expect(titles()[0]).toMatch(/in one pan/)
  mockFilters = ['vegan', 'bacon'].map((name) => ({ name, checked: true }))
  view.rerender(<DailyPick userId='cook' />)
  for (const title of titles()) {
    expect(title).toContain('Follow my filters')
    expect(title).not.toMatch(/bacon/i)
  }
})
