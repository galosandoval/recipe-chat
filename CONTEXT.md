# Recipe Chat

An AI recipe assistant: users chat to get recipe ideas, keep the ones they like, turn them into a grocery list, track what's in their pantry, and pay for higher tiers. This glossary is the project's ubiquitous language — the canonical word for each concept, with discouraged synonyms under _Avoid_.

## Recipes

**Recipe**:
A complete dish with servings, quantified Ingredients and ordered Instructions. Chat returns one by default and up to three per request. A collapsed Recipe already contains the full data. Saving adds it to the personal cookbook.

**Generation**:
One complete, validated Recipe delivered for a new request, including a variation or cache hit. Partial results and retries of already counted work do not consume another unit.

**Recipe Option** (historical only):
A lightweight proposal formerly expanded through Generate. V2 migrates incomplete proposals to readable Message text and removes this interaction.

**Facets**:
The structured classification of a recipe used to power filtering, dedupe, and semantic search — cuisine, course, diet tags, flavor tags, main ingredients, and techniques.
_Avoid_: tags, categories, metadata, labels

**Ingredient**:
A single component of a recipe, grocery list, or pantry — a parsed quantity, unit, and item name derived from a raw string.
_Avoid_: item, food

**Instruction**:
One ordered step in preparing a recipe.
_Avoid_: step, direction

## Chat

**Chat**:
One ongoing conversation between a user and the recipe assistant. Holds the messages and any active filters. Scoped to a Chat Context — a user can have many chats, but only one is resumable per context at a time.
_Avoid_: conversation, thread, session

**Message**:
A single turn in a chat, authored by the user, the assistant, the system, or carrying data.
_Avoid_: turn, reply

**Chat Context**:
The page-specific scope a Chat belongs to and the payload sent with every assistant request to shape its prompt — one of `recipes`, `recipe-detail` (+ full recipe snapshot: name, description, ingredients, cuisine, course), `list`, `pantry`. Both what a chat is persisted/resumed under and what the assistant is told.
_Avoid_: scope, page

## Collections

**Collections**:
What users see for the section holding the Grocery List and the Pantry — where each is a tab.
_Avoid_: lists, sections

**Grocery List**:
A user's single list of ingredients they intend to buy. One per user. Rendered in Spanish as "Lista de Compras".
_Avoid_: shopping list, list, cart, basket

The code has not caught up yet: the route is `/lists`, and the translation keys, routers, and `ChatContext` page still say `list`/`lists`. Renaming those is follow-up work — until then, treat the identifiers as legacy spellings of these two terms, and write new code with the canonical names.

**Pantry**:
A user's single collection of ingredients they have on hand, used to bias recipe suggestions toward what they already own. One per user.
_Avoid_: inventory, stock, fridge

## Preferences

**Filter**:
An ephemeral, per-chat preference toggle (e.g. "vegan") the user flips to steer suggestions in one conversation. Does not persist as the user's identity.
_Avoid_: preference, tag, facet

**Taste Profile**:
A user's durable preferences — dietary restrictions, cuisine preferences, cooking skill, household size, and health goals — typically captured via the onboarding quiz and applied across all chats.
_Avoid_: preferences, profile, settings

## Recipe Cache & Search

**Recipe Vector**:
The stored semantic representation of a recipe (one per recipe) that enables semantic search and the recipe cache, to support reuse and adaptation of compatible Recipes.
_Avoid_: embedding (the raw value), signature

## Monetization

**Subscription**:
A user's paid relationship, managed through Stripe, carrying a tier and a status.
_Avoid_: membership, plan

**Tier**:
The level of access a subscription grants: Free, Starter, or Premium. Gates which features a user can reach.
_Avoid_: plan, level

## Onboarding

**Onboarding Step**:
A discrete milestone in the new-user onboarding tour that has been completed (e.g. first generated chat, first saved recipe). Distinct from tier-gated features.
_Avoid_: feature, tour step, flag
