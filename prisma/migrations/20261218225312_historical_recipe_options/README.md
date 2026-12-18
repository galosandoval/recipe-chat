# Historical Recipe Options · #682

[Approved B](https://github.com/galosandoval/recipe-chat/issues/681#issuecomment-7855534385) consumes complete Recipes and ordinary Message text. This release keeps existing readers, Recipe rows and schema intact. The empty SQL marker follows the embedding backfill precedent. The runner deploys **all SQL first**, so destructive cleanup must ship in a later release.

## Rehearse and deploy

1. Pause Chat and Recipe writes. Take a consistent backup including both migration ledgers. Restore into an isolated database with pgvector. Point both DATABASE_URL_NON_POOLING and DATABASE_PRISMA_URL at that same target. Confirm the target with `SELECT current_database()` on each connection.
2. Run the adjacent `verify.sql` with psql before and after. Keep the output private. Compare under the same session settings. Only incomplete, eligible links should disappear. The expected affected Message count is that group's distinct Message count. Recipe rows, positions and all other link groups must match exactly. Inspect any remaining incomplete links before cleanup. Saved, ownerless, foreign and non-assistant links are intentionally protected.
3. Run `bunx prisma migrate deploy` then `bun run data-migration:run`. On the rehearsal copy, run `bun prisma/migrations/20261218225312_historical_recipe_options/data-migration.ts` again. Expect zero conversions and unchanged Message row digest. Repeat the ledger runner and confirm zero pending. Also rehearse both commands on an empty database.
4. Repeat the verified deployment on the intended target with a fresh backup. Sample mixed histories. Confirm the shared Recipe opens from both Messages, saved state survives and incomplete names and descriptions appear once. Resume writes after verification.
5. The old writer can still create proposals. After retiring it, pause writes and rerun verification. If eligible links remain, rerun the direct backfill with a fresh backup before cleanup. The ledger will skip a recorded migration. Resolve protected exceptions separately. Remove obsolete fields only in a subsequent deployment after legacy readers are retired and verification passes.

An existing Ingredient and Instruction identify a historically complete Recipe even if optional metadata is absent. A single PostgreSQL statement removes only eligible associations and appends bullets in link creation order, breaking ties by Recipe ID. It never removes a Recipe. No AI calls.

## Recovery

An interrupted statement rolls back. Restart the runner. If the statement committed before ledger recording, the deleted links cannot produce text twice. For incorrect results, keep writes paused, restore the pre-deploy backup to a separate database, verify baseline counts and digests, and switch both connections and the application back together to the prior release. If writes resumed, reconcile subsequent changes before cutover. Do not infer links from prose or clear the ledger to undo changes.

## Local rehearsal · 2026-12-18

Restored a local development dump into isolated PostgreSQL. The fresh install converted zero Messages. On restore, 109 incomplete links across 37 Messages became text. Links went from 202 to 93, including 16 saved links. All 158 Recipes (9 saved), complete links and 232 Message positions retained their digests. Direct rerun changed zero Messages and the ledger reported zero pending. No production database was accessed.
