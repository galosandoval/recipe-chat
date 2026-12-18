SELECT count(*) AS recipes, count(*) FILTER (WHERE saved) AS saved,
       md5(string_agg(r::text, ',' ORDER BY id)) AS recipe_rows
FROM "Recipe" r;

SELECT count(*) AS messages,
       md5(string_agg(row(id, "chatId", role, "createdAt")::text, ',' ORDER BY id)) AS positions,
       md5(string_agg(m::text, ',' ORDER BY id)) AS message_rows
FROM "Message" m;

WITH links AS (
  SELECT l.*, r.saved,
         EXISTS (SELECT FROM "Ingredient" WHERE "recipeId" = r.id)
           AND EXISTS (SELECT FROM "Instruction" WHERE "recipeId" = r.id) AS complete,
         m.role = 'assistant' AND r."userId" = c."userId" AND NOT r.saved AS eligible
  FROM "RecipesOnMessages" l
  JOIN "Recipe" r ON r.id = l."recipeId"
  JOIN "Message" m ON m.id = l."messageId"
  JOIN "Chat" c ON c.id = m."chatId"
)
SELECT complete, saved, eligible, count(*) AS links,
       count(DISTINCT "messageId") AS messages,
       md5(string_agg(links::text, ',' ORDER BY "messageId", "recipeId")) AS link_rows
FROM links GROUP BY complete, saved, eligible ORDER BY 1, 2, 3;
