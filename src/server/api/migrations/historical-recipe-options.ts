import type { Prisma } from '~/generated/prisma/client'

/** Detach and transcribe in one statement. Only removed links contribute text. */
export function migrateRecipeOptions(db: Prisma.TransactionClient) {
  return db.$executeRaw`
    WITH detached AS (
      DELETE FROM "RecipesOnMessages" link
      USING "Recipe" r, "Message" m, "Chat" c
      WHERE link."recipeId" = r.id AND link."messageId" = m.id
        AND m."chatId" = c.id AND r."userId" = c."userId"
        AND m.role = 'assistant' AND NOT r.saved
        AND (
          NOT EXISTS (SELECT FROM "Ingredient" WHERE "recipeId" = r.id)
          OR NOT EXISTS (SELECT FROM "Instruction" WHERE "recipeId" = r.id)
        )
      RETURNING link."messageId", link."createdAt", r.id, r.name, r.description
    ), proposals AS (
      SELECT "messageId", string_agg(
        '- ' || concat_ws(' — ', name, nullif(trim(description), '')),
        chr(10) ORDER BY "createdAt", id
      ) AS body
      FROM detached GROUP BY "messageId"
    )
    UPDATE "Message" m
    SET content = concat_ws(chr(10) || chr(10), nullif(m.content, ''), proposals.body)
    FROM proposals WHERE m.id = proposals."messageId"
  `
}
