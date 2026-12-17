import { z } from 'zod'
import type { Message, Recipe } from '~/generated/prisma/client'
import type { RouterOutputs } from '~/trpc/react'
import {
  messageSchema,
  generatedRecipeSchema,
  messagesSchema,
  type GeneratedRecipe,
  generatedRecipeWithIdSchema,
  roleSchema
} from '~/schemas/messages-schema'
import { idSchema, userIdSchema } from '~/schemas/ids-schema'
import { recipeFacetsSchema } from '~/schemas/recipes-schema'

export const createChatAndRecipeSchema = z.object({
  recipe: z.object({
    description: z.string().optional(),
    name: z.string(),
    imgUrl: z.string().optional(),
    author: z.string().optional(),
    ingredients: z.array(z.string()),
    instructions: z.array(z.string()),
    prepMinutes: z.number().optional(),
    cookMinutes: z.number().optional()
  }),
  messages: z
    .object({
      content: z.string().min(1),
      role: roleSchema
    })
    .array()
})
export type CreateChatAndRecipe = z.infer<typeof createChatAndRecipeSchema>

export const chatContextSchema = z.discriminatedUnion('page', [
  z.object({ page: z.literal('recipes') }),
  z.object({
    page: z.literal('recipe-detail'),
    recipe: z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      description: z.string().nullable(),
      ingredients: z.array(z.string()),
      cuisine: z.string().nullable(),
      course: z.string().nullable()
    })
  }),
  z.object({ page: z.literal('list') }),
  z.object({ page: z.literal('pantry') })
])
export type ChatContext = z.infer<typeof chatContextSchema>

/**
 * The Chat Context for the general `/chat` page and the `/recipes` list's
 * "add with chat" entry point. Shared between server (RSC resume resolution)
 * and client code so both build the byte-identical context object that
 * `getResumableChat`/`getMessagesById`'s query keys depend on.
 */
export const RECIPES_CONTEXT: ChatContext = { page: 'recipes' }

/**
 * The persistence/scoping projection of a {@link ChatContext} at the DB boundary:
 * just the `page` discriminant plus the `recipeId` for recipe-detail chats. The
 * full recipe snapshot a `recipe-detail` context carries is only used for
 * prompt-shaping, never persisted.
 */
export type ChatScope = { page: ChatContext['page']; recipeId: string | null }

/**
 * The wire form of a {@link ChatScope}. Chat History addresses a scope directly
 * (via the `/chat/history` search params) rather than a full {@link ChatContext}
 * — it only ever filters chats, and never needs the recipe snapshot a
 * `recipe-detail` context carries for prompt-shaping.
 */
export const chatScopeSchema = z.object({
  page: z.enum(['recipes', 'recipe-detail', 'list', 'pantry']),
  recipeId: z.string().nullable()
})

/**
 * Reads a {@link ChatScope} off a URL's search params. Returns `null` when no
 * `page` param is present, which Chat History reads as "every context" — the
 * unscoped list `/chat` links to.
 */
export function chatScopeFromParams(params: {
  page?: string | null
  recipeId?: string | null
}): ChatScope | null {
  const parsed = chatScopeSchema.safeParse({
    page: params.page,
    recipeId: params.recipeId ?? null
  })
  return parsed.success ? parsed.data : null
}

/** The `/chat/history` search-param string for a scope (empty for every context). */
export function chatScopeToSearchParams(scope: ChatScope | null) {
  if (!scope) return ''
  const params = new URLSearchParams({ page: scope.page })
  if (scope.recipeId) params.set('recipeId', scope.recipeId)
  return params.toString()
}

export function chatContextToScope(context?: ChatContext): ChatScope {
  if (!context) return { page: 'recipes', recipeId: null }
  if (context.page === 'recipe-detail') {
    return { page: 'recipe-detail', recipeId: context.recipe.id }
  }
  return { page: context.page, recipeId: null }
}

const chatMessageSchema = z.object({
  content: z.string().min(1),
  role: roleSchema,
  id: z.string().optional()
})

export const chatParams = z.object({
  messages: z.array(chatMessageSchema),
  filters: z.array(z.string()),
  userId: userIdSchema.shape.userId.optional(),
  context: chatContextSchema.optional(),
  generalChat: z.boolean().optional(),
  usePantry: z.boolean().optional(),
  /** When true, force the `expandRecipe` tool — the user clicked Generate on a prior suggestion. */
  expand: z.boolean().optional()
})

export const createOrAddMessages = z.object({
  chatId: z.string().optional(),
  messages: messagesSchema
})

export type CreateOrAddMessages = z.infer<typeof createOrAddMessages>

export const generatedMessageSchema = z.object({
  content: z.string().describe('Helpful message.'),
  recipes: z.array(generatedRecipeSchema).describe('Array of recipes.')
})
export type GeneratedMessage = z.infer<typeof generatedMessageSchema>

export type MessageWithGenRecipes = Message & { recipes?: GeneratedRecipe[] }

export type RecipeDTO = Pick<
  Recipe,
  | 'id'
  | 'name'
  | 'description'
  | 'cuisine'
  | 'course'
  | 'dietTags'
  | 'flavorTags'
  | 'mainIngredients'
  | 'techniques'
  | 'prepMinutes'
  | 'cookMinutes'
  | 'servings'
  | 'saved'
  | 'slug'
> & {
  ingredients: string[]
  instructions: string[]
}

export type ToolInvocation = {
  toolName: string
  args?: Record<string, unknown>
  result?: unknown
  state?: string
  toolCallId?: string
}

export type MessageWithRecipes = Omit<Message, 'generatedPrompt'> & {
  generatedPrompt?: boolean | null
  recipes: RecipeDTO[]
  toolInvocations?: ToolInvocation[]
}

export type MessageWithRecipesDTO = NonNullable<
  RouterOutputs['chats']['getMessagesById']
>['messages'][number]

export const messagesWithRecipesSchema = z.array(
  messageSchema.merge(
    z.object({
      recipes: generatedRecipeWithIdSchema.array()
    })
  )
)
export type MessagesWithRecipes = z.infer<typeof messagesWithRecipesSchema>

const expectedUpdatedAtSchema = z.number().int().nonnegative()

export const editChatMessageSchema = z.object({
  chatId: z.string().min(1).optional(),
  messageId: z.string().min(1),
  content: z.string().trim().min(1),
  expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  context: chatContextSchema.optional(),
  filterIds: z.string().array().optional(),
  transcript: z
    .array(
      z.object({
        id: z.string().min(1),
        content: z.string(),
        role: roleSchema,
        generatedPrompt: z.boolean().nullish()
      })
    )
    .optional()
})
export type EditChatMessage = z.input<typeof editChatMessageSchema>

export const upsertChatSchema = z.object({
  expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  replyToMessageId: z.string().min(1).optional(),
  chatId: z.string().optional(),
  messages: messagesWithRecipesSchema,
  filterIds: z.array(idSchema.shape.id).optional(),
  context: chatContextSchema.optional()
})
export type UpsertChatSchema = z.infer<typeof upsertChatSchema>

// Api to use when user clicks on a recipe to generate
export const generatedSchema = z.object({
  expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  prompt: messageSchema,
  generated: z
    .object({
      content: z.string(),
      id: z.string(),
      name: z.string(),
      ingredients: z.array(z.string()),
      instructions: z.array(z.string()),
      prepMinutes: z.number().optional().nullable(),
      cookMinutes: z.number().optional().nullable(),
      servings: z.number().optional().nullable(),
      messageId: z.string(),
      chatId: z.string()
    })
    .merge(recipeFacetsSchema),
  context: chatContextSchema.optional()
})
export type Generated = z.infer<typeof generatedSchema>

export const createChatWithMessagesSchema = z
  .object({
    messages: messagesWithRecipesSchema,
    filterIds: z.array(z.string()).optional(),
    page: z.string().optional(),
    recipeId: z.string().nullable().optional()
  })
  .merge(userIdSchema)
export type CreateChatWithMessages = z.infer<
  typeof createChatWithMessagesSchema
>
