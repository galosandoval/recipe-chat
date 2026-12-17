import type { AwaitedTranslations } from '~/hooks/use-translations'

export function dailySuggestions({
  copy,
  period,
  rotation,
  ingredients,
  filters,
  profile
}: {
  copy: AwaitedTranslations['chat']['dailyPick']
  period: 'morning' | 'afternoon' | 'evening'
  rotation: number
  ingredients: (string | null | undefined)[]
  filters: string[]
  profile?: {
    dietaryRestrictions: string[]
    cuisinePreferences: string[]
    householdSize: number
  } | null
}) {
  const meal = copy[period]
  const restricted = profile?.dietaryRestrictions.some(
    (value) => value !== 'none'
  )
  const constrained = restricted || filters.length > 0
  const sets = [
    {
      pick: constrained ? meal.flexible : meal.prompt,
      practical: meal.quick,
      discover: meal.discover
    },
    { pick: meal.comfort, practical: meal.ahead, discover: meal.texture },
    { pick: meal.seasonal, practical: meal.simple, discover: meal.spices }
  ]
  const { pick, practical, discover } = sets[rotation % sets.length]
  const available = [
    ...new Set(ingredients.map((name) => name?.trim()).filter(Boolean))
  ]
  const ingredient = available[rotation % (available.length || 1)]
  const cuisines =
    profile?.cuisinePreferences.filter((name) => name.trim()) ?? []
  const cuisine = cuisines[rotation % (cuisines.length || 1)]
  const servings = profile
    ? copy.servings.replace('{count}', String(profile.householdSize))
    : ''
  const constraints = [
    restricted && copy.dietary,
    ...(filters.length > 1 || (restricted && filters.length)
      ? [copy.filters]
      : filters)
  ]
  function customize(
    title: string,
    ...details: (string | false | undefined)[]
  ) {
    return [title + servings, ...details, ...constraints]
      .filter(Boolean)
      .join(' · ')
  }
  let personal = pick
  let pantry
  if (ingredient && constrained) pantry = copy.usePantry
  else if (ingredient) {
    const template =
      rotation % sets.length === 0 ? meal.pantry : pick + copy.withIngredient
    personal = template.replace('{ingredient}', () => ingredient)
  }
  return {
    pick: customize(personal, cuisine, pantry),
    practical: customize(practical),
    discover: customize(discover)
  }
}
