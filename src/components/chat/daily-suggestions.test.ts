import en from '../../../public/translations/en.json'
import { dailySuggestions } from './daily-suggestions'

const input = {
  copy: en.chat.dailyPick,
  period: 'morning' as const,
  rotation: 0,
  filters: [],
  ingredients: []
}

it('rotates three distinct breakfast prompts even without a profile or Pantry', () => {
  const first = dailySuggestions(input)
  expect(dailySuggestions(input)).toEqual(first)
  const next = dailySuggestions({ ...input, rotation: 1 })
  expect(new Set([...Object.values(first), ...Object.values(next)]).size).toBe(
    6
  )
  expect(next.practical).toMatch(/breakfast/i)
})

it('uses only named ingredients and rotates through available choices', () => {
  const pantry = { ...input, ingredients: [' ', '  oats ', 'berries'] }
  expect(dailySuggestions(pantry).pick).toBe('Breakfast with oats')
  expect(dailySuggestions({ ...pantry, rotation: 1 }).pick).toContain('berries')
})

it('keeps conflicting filters and ingredients out of restricted prompts', () => {
  const prompts = dailySuggestions({
    ...input,
    filters: ['bacon'],
    ingredients: ['pork'],
    profile: {
      dietaryRestrictions: ['vegan'],
      cuisinePreferences: ['Thai'],
      householdSize: 4
    }
  })
  expect(prompts.pick).toContain('Thai')
  expect(prompts.pick).toContain('pantry')
  for (const prompt of Object.values(prompts)) {
    expect(prompt).toContain('for 4')
    expect(prompt).toContain('dietary restrictions')
    expect(prompt).toContain('filters')
    expect(prompt).not.toMatch(/pork|bacon/i)
  }
})

it('avoids repeating potentially conflicting Filters without a profile', () => {
  const prompts = dailySuggestions({ ...input, filters: ['vegan', 'bacon'] })
  for (const prompt of Object.values(prompts)) {
    expect(prompt).toContain('Follow my filters')
    expect(prompt).not.toContain('bacon')
  }
})
