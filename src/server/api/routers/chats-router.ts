import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc'
import { z } from 'zod'
import {
  editChatMessage,
  generated,
  getChatHistory,
  getChats,
  getMessagesById,
  getResumableChat,
  getResumableChatWithMessages,
  upsertChat
} from '~/server/api/use-cases/chats-use-case'
import {
  chatContextSchema,
  chatScopeSchema,
  editChatMessageSchema,
  generatedSchema,
  upsertChatSchema
} from '~/schemas/chats-schema'

export const chatsRouter = createTRPCRouter({
  getChats: protectedProcedure
    .input(
      z.object({ userId: z.string(), context: chatContextSchema.optional() })
    )
    .query(async ({ input }) => {
      return getChats(input.userId, input.context)
    }),

  /**
   * The Chat History list. A `null` scope means every Chat Context — the
   * unscoped view `/chat` links to; a scope restricts it to one section.
   */
  getChatHistory: protectedProcedure
    .input(z.object({ scope: chatScopeSchema.nullable() }))
    .query(async ({ ctx, input }) => {
      return getChatHistory(ctx.session.user.id, input.scope)
    }),

  getResumableChat: protectedProcedure
    .input(z.object({ context: chatContextSchema.optional() }))
    .query(async ({ ctx, input }) => {
      return getResumableChat(ctx.session.user.id, input.context)
    }),

  /**
   * Resume state for a Chat Context in one round-trip. Prefer this over
   * `getResumableChat` + `getMessagesById` when seeding a page's chat surface
   * server-side (see `app/chat/page.tsx`).
   */
  getResumableChatWithMessages: protectedProcedure
    .input(z.object({ context: chatContextSchema.optional() }))
    .query(async ({ ctx, input }) => {
      return getResumableChatWithMessages(ctx.session.user.id, input.context)
    }),

  getMessagesById: protectedProcedure
    .input(
      z.object({
        chatId: z.string()
      })
    )
    .query(async ({ ctx, input }) => {
      return getMessagesById(input.chatId, ctx.session.user.id)
    }),

  editMessage: protectedProcedure
    .input(editChatMessageSchema)
    .mutation(({ ctx, input }) => editChatMessage(input, ctx.session.user.id)),

  upsert: protectedProcedure
    .input(upsertChatSchema)
    .mutation(async ({ ctx, input }) => {
      const {
        chatId,
        messages,
        filterIds,
        context,
        revision,
        replyToMessageId
      } = input
      const userId = ctx.session.user.id
      return upsertChat(
        chatId,
        messages,
        userId,
        context,
        filterIds,
        revision,
        replyToMessageId
      )
    }),

  /**
   * Api to generate a recipe by clicking on a recipe to generate.
   * Adds ingredients and instructions to the recipe
   */
  generated: protectedProcedure
    .input(generatedSchema)
    .mutation(async ({ ctx, input }) => {
      return generated(input, ctx.session.user.id)
    })
})
