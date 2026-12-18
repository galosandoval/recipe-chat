# V2 — Recipe Generation & Cooking Experience

Approved product decisions · 18 December 2026 · [Release roadmap](V2_ROADMAP.md)

## The promise

A cook who taps “Smoky vegetable tacos” gets a cookable Recipe for their household in one turn. Today that tap can produce four more choices and a second Generate button. Success means the cook can start cooking immediately, even without saving. Measure time to first useful content, validated completion, Cook and Save rates, interruptions, failures and requests for another idea.

Start with signed-in general Chat. Use the same Recipe contract in Recipe detail, Pantry, Grocery List and eligible guest surfaces in that order. Preserve context-specific actions, access rules and the existing guest redirect. Follow [ADR 0001](adr/0001-rsc-fetch-and-seed-instead-of-prefetch-hydrate.md) for authenticated initial data.

## Decide what to return

| Intent                                                                     | Result                                                                                                                                                        |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Today's pick, practical or discovery button                                | One complete Recipe. Send the visible title once, with generation intent separate from display text. Preserve unrelated drafts.                               |
| “Pasta” or “What can I cook with eggs?”                                    | One Recipe using reasonable defaults. Clarify only essential ambiguity or conflicts.                                                                          |
| “Dinner ideas” or “two soups”                                              | Three distinct Recipes for unspecified plural requests, two for an explicit pair. Vary techniques, preparations and flavors unless variations were requested. |
| “Ten breakfasts”                                                           | Up to three complete Recipes now. Show 3 more continues without repeats under the same constraints and allowance.                                             |
| “Just ten names”, “ingredients only”, substitutions or technique questions | Answer in prose or a list. No incomplete cards or generation debit.                                                                                           |
| “Make the second one spicier”                                              | One new Recipe linked to the specified version. Clarify ambiguous references.                                                                                 |
| Structured meal plans                                                      | Separate planning flow (#416, #423). Plans may reference many Recipes without generating them all.                                                            |

Keep Send and Stop. Remove Generate, the option-selection round trip and legacy expansion. No Regenerate action. More ideas rotates local welcome suggestions for free. Another idea below a response requests one new Recipe. Retain explicit constraints (“chicken tacos” stays chicken tacos), but vary a system-selected dish.

## Personalization

- Keep the [Daily pick layout](../.scratch/chat-daily-pick/spec.md). Derive three choices locally. Show one concrete dish, a practical intent and a discovery intent. Separate serving and cuisine hints from the title. Avoid incompatible combinations, repeats and unverified claims.
- Apply mandatory dietary restrictions first, then the explicit request, active Filters and Pantry, household size and skill, cuisine and taste, then defaults. Explain conflicts before changing constraints. Offer a compliant alternative or an explicit adjustment. Never infer allergies or relax restrictions silently.
- Pantry off imposes no stock requirement. Pantry on prioritizes stock and identifies at most two missing extras. Pantry only allows no extras except tap water. Check actual Ingredients before accepting results, including reused or modified Recipes. Offer alternatives if impossible.
- Show at most two verified indicators and at most one useful sentence explaining the choice. Keep temporary preferences in this Chat. Never silently edit the Taste Profile.
- Later personalization can use recent dishes, saves, completed cooking and private thumbs up/down with optional reasons such as cost, complexity, repetition or disliked ingredients. Keep community ratings separate.

## Recipe and presentation

Require title, short description, servings, prep/cook/total time, difficulty, quantified Ingredients with units, ordered actionable Instructions, relevant temperatures and timings, and missing extras when applicable. Honor explicit measurement requests, then user preference, then locale. Add tips, storage or substitutions only when useful. Reuse available images without waiting for new imagery.

Stack cards vertically on phone and desktop. Open a single Recipe immediately. For multiple Recipes, start collapsed with title, description, servings, time, difficulty and key Ingredients. Expand each independently from existing data without a request. Avoid carousels and nested scroll areas.

| Action           | Outcome                                                                                                                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save             | Explicit, one tap, deduplicated. Saved opens detail. Chat history alone never adds to the cookbook.                                                                                                                                                                     |
| Cook             | Open existing Cook Mode without saving. Keep timers and Ingredients available. Return to the same reading position and offer Resume cooking until completed or dismissed.                                                                                               |
| Customize        | Contextual shortcuts for speed, health, substitutions or technique plus free text. Use a mobile sheet and a removable Recipe reference above the composer for questions and changes. Preserve drafts.                                                                   |
| Save a variation | Keep unchanged requirements and original version. Offer Save as new or explicit Update existing for a saved original. Never overwrite automatically.                                                                                                                    |
| Change servings  | Local quantity scaling with reset. No AI call.                                                                                                                                                                                                                          |
| Overflow         | Review and edit Grocery List selections before confirmation, preselect known missing items, share via native share or formatted text, copy, open saved detail when applicable. No prerequisite save for shopping or sharing. Exclude personal context and Chat history. |

Keep current Message editing. Submitting an edit replaces the selected prompt and subsequent conversation. Independently saved Recipes survive. Branch history is future work.

## Generation, recovery and performance

1. Acknowledge immediately. Show truthful progress, compact placeholders and position in the batch. Stream title/description, timing/servings/difficulty, Ingredients and Instructions. Announce meaningful transitions only.
2. Validate each result server-side. Attempt one automatic repair for malformed content. Reveal actions for each validated Recipe immediately. Never mark a partial as complete.
3. Allow typing during generation. Stop retains completed items and visibly incomplete work. Offer Finish recipe for partials. Retry only missing work, without duplicate Messages or charges. Edit restores failed text without losing drafts.
4. Follow output only near the bottom. Otherwise preserve position and offer jump to latest. Keep offline drafts and available cached history. Background continuation across navigation is a V2.x goal.
5. Measure first useful content under 3s, one Recipe under 15s and three under 35s as initial targets. Test the current 30s endpoint budget against actual batch duration before launch.

## Usage and billing

Record one unit per successfully validated Recipe delivered for a new request, including cache hits, Another idea and AI variations. Opening history, local changes, questions, failed work and already-counted retries cost zero. A stopped batch with two completed Recipes costs two. Prevent duplicate accounting across retries and concurrent requests.

Show usage in Settings and warn near exhaustion. If only one unit remains for a three-Recipe request, offer Generate 1 recipe or Upgrade before spending. Enforce quotas server-side at billing activation. Preserve access to saved data on downgrade, blocking additional saves over the limit. See the [release gates](V2_ROADMAP.md) for commercial decisions.

Track source, model, tokens, latency, completion, interruption, errors, cost per completed Recipe, cache hits, Save, Cook, Customize, Another idea and feedback when available. Exclude raw conversations by default. Revalidate cached results and isolate private data. Evaluate routing and cache improvements against quality and cost in V2.x.

## Migration and verification

- Generate schema changes with `bunx prisma migrate dev --name <name> --create-only`, review SQL, then apply through Prisma migration history. Follow [project overrides](standards/project-overrides.md) and [migration standards](standards/prisma-migrations.md).
- Use a colocated idempotent `data-migration.ts` with the existing ledger. Preserve Message order, ownership, saved Recipes and complete links. Convert historical incomplete options to readable text once. Handle shared rows already expanded in later Messages without duplicating or deleting complete Recipes. No AI backfill.
- The main workflow applies all pending SQL before data migrations. Ship the additive schema and backfill first. Verify counts and reruns before shipping a separate cleanup migration removing obsolete fields and readers. Exercise fresh install, partially migrated data, interrupted restart and two consecutive executions on fixtures.
- Review three phone-first prototypes with realistic single, multiple, loading, interrupted and customization states, then desktop. Require explicit design approval before generation implementation.
- Test authenticated Playwright flows in English and Spanish, light and dark, narrow phones first, keyboard, screen reader announcements, zoom, reduced motion and WCAG 2.2 AA. Cover send-once, no extra expansion request, constraints, recovery, history, cross-user isolation, actions and billing limits. Use deterministic failure tests and a live generation smoke test with real ingredient checks.
