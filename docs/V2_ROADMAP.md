# V2 release roadmap

Approved 18 December 2026 · [Launch milestone](https://github.com/galosandoval/recipe-chat/milestone/1) · [Follow-ups](https://github.com/galosandoval/recipe-chat/milestone/2)

V2.0 ships when a cook can choose one dish, cook it from Chat and manage a working paid Subscription. All three initiatives below must pass. GitHub tracks current status. The [February proposal](archive/v2-roadmap-2026-02.md) preserves earlier research only. Its prices, priorities, model assumptions and gating proposals are superseded.

| Initiative                                                                                    | Launch evidence                                                                                                        |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [#678 Chat and cooking](https://github.com/galosandoval/recipe-chat/issues/678)               | One tap yields a complete Recipe. Explicit batches deliver at most three. Each can be cooked without saving.           |
| [#623 Subscriptions and monetization](https://github.com/galosandoval/recipe-chat/issues/623) | Production Stripe works end to end with verified paid benefits, correct entitlements and explicit activation approval. |
| [#679 Release engineering](https://github.com/galosandoval/recipe-chat/issues/679)            | Verified migration, green CI and a reviewed stable release PR.                                                         |

## Delivery order

1. Start [release automation](https://github.com/galosandoval/recipe-chat/issues/680) early. Verify the production revision before tagging v1.0.10. Validate Conventional Commit PR titles and squash merges. Release Please maintains the version and changelog PR. Merge to tag and publish a stable GitHub Release. Keep deployments independent, unfinished features flagged and prereleases out of scope.
2. Review [three interactive prototypes](https://github.com/galosandoval/recipe-chat/issues/681) on phones first, then desktop. Require explicit approval before generation implementation. Use the [PRD](v2-recipe-generation.md) and [Daily pick spec](../.scratch/chat-daily-pick/spec.md). Finalize acceptance criteria against the approved design before assigning implementation.
3. Deliver the shared generation contract #683 and historical migration #682. Coordinate #659–670 for welcome, Filters, Pantry, composer, cards and recovery. Keep navigation, typography and layout #673–676 independent of generation changes. #684 covers actions and #685 covers customization. Roll out and remove obsolete readers through #686 after a verified backfill in a prior deployment.
4. Collect usage and costs via #687. Verify billing reliability in parallel. Approve prices and allowances in #688 before configuring live products or enforcing quotas. Complete #689 before the controlled live check in #636.
5. Record sign-off in [#690](https://github.com/galosandoval/recipe-chat/issues/690). Verify migration retries and clean installs, English and Spanish, both themes, mobile and desktop accessibility, Pantry compliance, complete generation, recovery, usage accounting, production Stripe and release automation. Publish v2.0.0 only after all gates pass.

## Production Stripe checklist

| Work                   | Evidence                                                                                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #624–626               | Existing flag documentation, portal return and environment validation. Recheck at launch.                                                                                                                           |
| #627–629 and #633      | Duplicate and reordered events are harmless. Checkout grants the correct Tier without sign-out. Lapse and cancellation preserve saved data.                                                                         |
| #429, #419, #631       | Server-side Tier checks, cookbook storage and measured generation allowances. Basic Cook Mode and personal Customize remain available to everyone.                                                                  |
| #688, #632, #634, #635 | Approved prices, benefits, live products, portal, webhook and validated production configuration. Both locales match actual enforcement. Public checkout stays off.                                                 |
| #689                   | Verify upgrades, renewals, failed payments, recovery, refunds, cancellation and reconciliation. Document rollback and a restricted live test path because the disabled flag also disables webhooks.                 |
| #636                   | Obtain explicit approval before real charges. Verify live checkout, webhook, Tier, upgrade, portal, cancellation and refund. Obtain explicit approval before public activation. Verify production access afterward. |

### Pricing hypotheses

These figures are inputs to #688. Measure cost per completed Recipe and Stripe fees, then approve sustainable distinctions between all three Tiers before publication. Never advertise future features as current benefits.

| Tier    | Monthly USD | Daily Generations | Saved Recipes |
| ------- | ----------: | ----------------: | ------------: |
| Free    |           0 |                 5 |            10 |
| Starter |           1 |                30 |     Unlimited |
| Premium |           3 |               100 |     Unlimited |

All Tiers receive complete Recipes, up to three per request, cooking questions under fair use and local serving adjustments. Meter while billing is disabled. Enforce approved allowances at activation. Reading saved Recipes remains free even when over the cap.

## V2.x

| Area                         | Follow-up issues                                                                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reliability and intelligence | Background continuation #691, private feedback and learning #692, model routing #693, sourced references #451, advanced cooking #694                                 |
| Reuse and cost               | Saved matches #399, semantic routing #432, adaptation #433, deduplication #434, seed data #435, dashboard #436. Launch telemetry #687 stands alone.                  |
| Planning and shopping        | Onboarding #430, meal plans #416 and #423, aisle sorting #420, staples #421, proactive Pantry #424, cart #425, nutrition #426                                        |
| Community                    | Identity #443, moderation #444, access #418, discovery #447, public feedback #445, community remix #446, reputation #448, video #441, households #427 and clubs #449 |

Branching history remains future work. Existing edits replace later Messages. The V2 design supersedes #461, #413, #630 and #616. Use #668 for tool-only progress and #464 for any unresolved research. Keep [domain vocabulary](../CONTEXT.md) aligned with the PRD.
