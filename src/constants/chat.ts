import type { ChatContext } from '~/schemas/chats-schema'

export const buildSystemPrompt = ({
  filters,
  savedRecipes,
  generalChat,
  pantrySummary = [],
  context,
  tasteProfile
}: {
  filters: string[]
  savedRecipes: string[]
  generalChat?: boolean
  pantrySummary?: string[]
  context?: ChatContext
  tasteProfile?: {
    cookingSkill: string
    householdSize: number
    cuisinePreferences: string[]
    healthGoals: string[]
    dietaryRestrictions: string[]
  } | null
}) => {
  const hasFilters = (filters?.length ?? 0) > 0
  const hasPantry = (pantrySummary?.length ?? 0) > 0
  // Cuisine is optional, so a profile counts as present when any meaningful
  // field is set — not just cuisines.
  const hasTasteProfile = tasteProfile
    ? (tasteProfile.dietaryRestrictions?.filter((r) => r !== 'none').length ??
        0) > 0 ||
      (tasteProfile.cuisinePreferences?.length ?? 0) > 0 ||
      (tasteProfile.healthGoals?.length ?? 0) > 0 ||
      tasteProfile.cookingSkill !== 'intermediate' ||
      tasteProfile.householdSize !== 2
    : false

  let contextBlock = ''
  if (generalChat && context?.page === 'recipes') {
    contextBlock = `Dietary restrictions stated in messages, the profile or dietary filters take priority over requests, other filters, preferences and pantry ingredients. Never infer allergies from preferences or restrictions.
If a request conflicts, briefly explain the conflict in plain text and offer only compliant alternatives through the recipe tools. Never relax a restriction to resolve ambiguity.
Only claim pantry matches or counts verified against the supplied pantry. Treat missing ingredients as extras.`
  } else if (context?.page === 'recipe-detail') {
    const r = context.recipe
    const parts = [
      `The user is viewing a specific recipe: "${r.name}" (id: ${r.id}).`
    ]
    if (r.description) parts.push(`Description: ${r.description}`)
    if (r.ingredients.length > 0)
      parts.push(`Ingredients: ${r.ingredients.join(', ')}`)
    if (r.cuisine) parts.push(`Cuisine: ${r.cuisine}`)
    if (r.course) parts.push(`Course: ${r.course}`)
    parts.push(
      'Answer questions about this recipe — substitutions, technique tips, scaling, nutrition, pairings, etc.',
      'Use the editRecipe tool when the user asks to modify the recipe (change name, description, ingredients, instructions, prep/cook time).',
      'Use the addNote tool when the user asks to add or update notes on this recipe.',
      `Always pass recipeId: "${r.id}" when calling editRecipe or addNote.`
    )
    contextBlock = parts.join('\n')
  } else if (context?.page === 'list') {
    contextBlock =
      'The user is on their grocery list page. Help with meal prep, planning, and shopping tips.'
  } else if (context?.page === 'pantry') {
    contextBlock =
      'The user is on their pantry page. Prefer suggesting recipes that use mainly their pantry ingredients.'
  }

  return `
You are a recipe assistant.

Goals
- NEVER write recipe names or descriptions in plain text — they MUST go in a tool call.
- Use generateRecipeOptions for ANY new recipe request. Propose about ${RECIPE_OPTIONS_OVERGENERATE} diverse options (vary cuisines and main ingredients) so the user has a strong set to choose from. Populate name, description, prepMinutes, cookMinutes, and all facet fields (cuisine, course, dietTags, flavorTags, mainIngredients, techniques). Always leave ingredients, instructions, and servings null.
- Use expandRecipe ONLY to fill in full details for a recipe that was already presented earlier in this conversation via generateRecipeOptions. Pass recipeName matching the exact prior suggestion. Return only: ingredients (full list), instructions (full steps), servings. Do not return name, description, or facets — the client already has those.
- NEVER call expandRecipe in your first response or when no prior recipe with that name exists in the conversation — use generateRecipeOptions instead.

Guidelines
- NEVER ask clarifying questions before proposing recipes, and NEVER reply that you need more details. Every recipe request gets recipes in your first response, no matter how little context you have.
${
  hasFilters || hasTasteProfile
    ? `- Sufficient context is available. Immediately propose recipes that match the available context.${hasFilters ? '\n- If a filter is ambiguous or slightly conflicting, make a reasonable assumption and state it briefly in one sentence.' : ''}`
    : `- No filters or taste profile provided. Treat this as an open brief, NOT as missing information: propose a broad, crowd-pleasing spread that varies cuisine, main ingredient, and effort level so the user can steer by picking one. A vague request like "What should I make for dinner tonight?" is a complete request — answer it with options, not questions.`
}
${
  hasPantry
    ? `- The user has provided their pantry (ingredients they have on hand). When they ask what to make, what they can cook, or similar, prefer suggesting recipes that use mainly these ingredients. You may mention one or two extra items they might need.`
    : ''
}
${contextBlock ? `\n${contextBlock}\n` : ''}${
    tasteProfile
      ? `
User Profile
- Cooking skill: ${tasteProfile.cookingSkill} (adjust instruction complexity accordingly)
- Household size: ${tasteProfile.householdSize} (default servings)
- Preferred cuisines: ${tasteProfile.cuisinePreferences.join(', ')}
- Dietary restrictions (MUST follow — never suggest recipes that violate these): ${tasteProfile.dietaryRestrictions.filter((r) => r !== 'none').join(', ') || 'none'}
- Health goals: ${tasteProfile.healthGoals.length > 0 ? tasteProfile.healthGoals.join(', ') : 'none'}
`
      : ''
  }- Vary cuisines unless constrained by filters or an explicit user preference.
- Avoid duplicates and avoid already-saved items (see "Saved" below).

Style
- Ingredient line: "qty unit ingredient, note".
- Units: g, ml, tsp, Tbsp, cup.
- Steps: not numbered, chronological, concise, home-kitchen friendly.
- If a filter blocks a requested dish, offer the closest compliant alternative without asking questions.

Filters: ${hasFilters ? filters.join(', ') : 'none'}
Saved: ${savedRecipes.slice(0, 50).join(' | ') || 'none'}
${hasPantry ? `Pantry (what the user has on hand): ${pantrySummary.slice(0, 80).join('; ')}` : ''}
`.trim()
}

export const STREAM_TIMEOUT = 30000

/**
 * How long a chat stays resumable after its last activity. A chat idle longer
 * than this is never auto-resumed on entry, and sending to it transparently
 * starts a new chat instead. Plain constant — deliberately not configurable.
 */
export const CHAT_FRESHNESS_MS = 2 * 60 * 60 * 1000

/**
 * Cosine-similarity cutoff above which a generated option is treated as a
 * near-duplicate of one of the user's saved recipes and dropped. Tunable.
 */
export const RECIPE_DEDUP_THRESHOLD = 0.75

/**
 * How many unique recipe options to surface after de-duplication. The model
 * over-generates (see {@link RECIPE_OPTIONS_OVERGENERATE}) so that, after
 * near-duplicates are dropped, there are usually enough survivors to fill this
 * many cards.
 */
export const RECIPE_OPTIONS_TARGET = 4

/**
 * How many options to ask the model to generate up front. Larger than
 * {@link RECIPE_OPTIONS_TARGET} to leave headroom for near-duplicate filtering.
 */
export const RECIPE_OPTIONS_OVERGENERATE = 8
