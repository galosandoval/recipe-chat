# Daily pick for the general Chat — /chat

## Problem Statement

When I open Recipe Chat, I want help deciding what to cook. The welcome screen makes me read a description, compare generic questions and review settings before I can see a useful idea. On a small screen I can lose controls behind the composer. On desktop the scrollbar sits beside the reading column. A suggestion that looks like one large button should respond everywhere I tap. If sending fails, I need a clear way to recover my words.

## Solution

Start with the signed-in general Chat. Lead with a time-aware question and one personalized suggestion, “Today’s pick”. Show two alternatives, then More ideas, a compact Taste Profile summary and Quick filters. Keep the header and composer floating over one scrollable view from welcome through the entire Chat. Preserve the user’s place, draft and current choices as they read, send and recover.

## Selected design — B, Daily pick

These captures show the reviewed dark theme. Ignore the prototype switcher at the bottom. Follow the sizing guidance below for production controls, which changed after these captures.

### Phone welcome

![Daily pick with floating header and composer at 375px](references/b-phone.png)

### Desktop after scrolling

![Padded preferences row on hover and Quick filters between floating controls](references/b-desktop.png)

### Failed Message

![Separate Retry and Edit actions on a phone](references/b-retry.png)

The original interactive comparison lives on the local `codex/chat-prototype` branch at commit `91e375ae`, route `/chat/prototype?variant=B`. These captures include later layout revisions.

## User Stories

1. As a returning cook, I want my current general Chat to resume so that I can continue planning.
2. As a cook starting fresh, I want to land at the greeting so that I see the featured idea first.
3. As a cook, I want a meal-time question in my language so that the screen feels relevant now.
4. As an undecided cook, I want one concrete pick so that I can get started in one tap.
5. As a cook with ingredients on hand, I want a truthful explanation of a Pantry match so that I know why it was suggested.
6. As a cook without a Taste Profile, I want useful suggestions immediately so that setup can wait.
7. As a busy cook, I want a practical alternative so that I can choose a quicker meal.
8. As a curious cook, I want a discovery option so that I can try something unfamiliar.
9. As a cook, I want More ideas to rotate the choices without sending a Message so that I can browse freely.
10. As a touch user, I want the entire featured card to activate once so that I can tap its edges confidently.
11. As a keyboard user, I want visible focus and standard button activation so that I can choose without a mouse.
12. As a cook, I want to inspect and edit my Taste Profile so that future Chats reflect my household.
13. As a cook with dietary restrictions, I want them respected in every suggestion so that temporary Filters cannot silently override them.
14. As a returning cook, I want familiar Filters offered without being applied automatically so that I can change plans.
15. As a cook, I want to see, remove or clear active Filters so that I understand what will shape the next answer.
16. As a cook, I want incompatible selections explained before applying so that I can resolve them myself.
17. As a cook, I want Filters restored when I reopen a Chat so that my intent survives navigation.
18. As a cook, I want a new Chat to start clean so that yesterday’s constraints do not follow me.
19. As a cook, I want to prioritize my Pantry or require only stocked ingredients so that I control whether shopping is needed.
20. As a cook with an empty Pantry, I want a setup action so that I understand how to use it.
21. As a phone user, I want the keyboard and growing composer to leave my latest Message reachable so that I can keep typing.
22. As a desktop user, I want the scrollbar at the far right so that the reading column stays clear.
23. As a reader, I want streaming to respect my scroll position so that I can read earlier Messages uninterrupted.
24. As a reader, I want to jump back to the latest Message so that I can catch up.
25. As a cook, I want to stop a response so that I can redirect the conversation.
26. As a cook, I want one tap to deliver a complete Recipe so I can cook immediately.
27. As a cook, I want to edit a prior Message without losing my draft so that I can correct a request.
28. As a cook on an unreliable connection, I want Retry and Edit so that a failed Message costs me no retyping.
29. As a cook going offline, I want to read available Messages and keep my draft so that I can continue later.
30. As a low-vision user, I want readable contrast, scalable text and unobscured focus so that every control remains usable.
31. As a user sensitive to motion, I want reduced motion respected so that transitions stay comfortable.
32. As a cook switching devices or lighting conditions, I want system, light and dark themes so that the screen stays legible.

## Implementation Decisions

### Route and data

- First delivery covers authenticated /chat with the recipes Chat Context. Preserve the existing guest redirect, history selection, freshness rules, New chat, onboarding, usage limits and navigation. Show welcome only after resolving the resumable Chat and finding no Messages. Avoid a welcome flash on resume.
- Follow ADR 0001. Fetch Taste Profile, Filters, Pantry and resumable Chat with Messages in the authenticated server component. Seed the client query cache during render through the existing initial-data provider. Keep the resume hook, ChatSurface, ChatSessionProvider and existing send, stream, edit and persistence flow. Use real data and localized copy.
- Scope the presentation to this route. Shared surfaces retain their existing defaults. Preserve access to the app shell, history and navigation without duplicate header actions. Do not copy the prototype portal, hidden app shell, switcher, sample replies or scenario controls.

### Welcome and personalization

- Use the reviewed B layout in this order. Local greeting with first name when available, Fraunces meal question, full-width olive Today’s pick, two equal secondary buttons, More ideas, padded preferences row, then Quick filters. Allow long translations to wrap and stack secondary choices if needed.
- Derive three distinct prompts locally from meal period, available ingredients, Taste Profile and active Filters. Feature the personal choice and offer practical and discovery alternatives. Keep choices stable until the meal period or meaningful inputs change, or More ideas is pressed. Rotate without sending, changing Filters or stealing focus. Use generic compatible ideas when inputs are missing. Avoid claims about ingredients or counts without supporting data.
- Use the existing shared UI Button and Tailwind utilities for the entire featured card. Include the label, title, optional hint, decorative arrow and 22px padding in one native button with an 18px radius. No nested actions or button-specific stylesheet rules. Hover anywhere changes the olive surface and underlines the title. Keyboard focus shows the underline and visible focus ring. Click, tap, Enter or Space sends the visible prompt once, excluding decorative copy. Preserve an unrelated typed draft.
- Show dietary restrictions first, then household size and cooking skill as space permits. Give the entire rounded row interior padding in every state. Open the existing Taste Profile drawer or its setup quiz from this row.

### Filter and Pantry behavior

- Offer two relevant inactive Filters plus More. Rank by context, then available usage history, with sensible fallbacks. Keep existing account defaults available as suggestions. Never erase them or write temporary toggles back as account defaults. Restore saved Filter IDs for an existing Chat only.
- Quick choices apply directly. More and the composer’s Filters button open the same grouped selector, a bottom sheet on phones and a popover on desktop. Stage changes until Apply, discard on dismissal, show counts and explain conflicts before accepting. Keep conflicting selections visible for correction. Mark selection with text or checks as well as color.
- Show removable active chips above the input and Clear all from two selections. Collapse to an accessible count in tight keyboard space. Clearing leaves Taste Profile unchanged. Keep dietary restrictions mandatory. For conflicting requests explain the conflict and offer a compliant alternative. Do not infer which restrictions are allergies.
- Default Pantry off in a fresh general Chat. Keep its state for that Chat and restore it on resume. When enabled prioritize stocked ingredients and identify up to two missing extras. Pantry only permits no extras and implies Pantry on. Turning Pantry off removes Pantry only. Empty Pantry opens setup.
- Carry effective Filters and Pantry intent through the existing Chat request and resume contracts. Verify that strict mode and Chat-scoped Pantry state survive a round trip. Extend the contract where needed. A visual toggle alone cannot guarantee ingredient compliance.

### Layout and conversation

- Prefer existing shared Button sizes with comfortable spacing. Use `icon` for header actions and `sm` for Quick filters, More ideas, Pantry, Filters, Retry and Edit. Size Today’s pick and the preferences row to their content. Consider larger touch targets for prominent mobile actions.
- One full-width MessageScroller for welcome and transcript. Keep the desktop scrollbar at the viewport’s far-right edge and center a reading column up to 640px. Use mobile-first container sizing, approximately 20px phone gutters, 12px on narrow screens and 32px where space allows.
- Float the rounded header and composer above content with subtle elevation and a soft fade behind them. Account for actual control heights, active chips, safe areas, keyboard and wrapping. Reserve matching scroll clearance for the first and last items and focused controls. Keep the welcome at the top. Follow new output only near the bottom, otherwise expose a latest-message button.
- Use a two-row composer with a recipe-specific placeholder, Pantry, Filters and a circular 40px Send button. Grow from one to five lines before internal scrolling. Desktop Enter sends and Shift+Enter inserts a newline. Respect text composition. Mobile Return inserts a newline. Avoid mobile autofocus. Disable empty sends. Replace Send with Stop at the same size during streaming.
- Transition into right-aligned tinted user bubbles and full-width assistant responses. Follow the [V2 generation PRD](../../docs/v2-recipe-generation.md). Each welcome choice requests one complete Recipe. Expand multiple complete Recipes locally. Preserve editing, partial responses and history. Show truthful progress and announce meaningful updates without reading each token.
- Keep failed text visible. Put Retry and Edit in separate, aligned small Buttons beneath the error. Retry resends once without duplicating the failed turn. Edit restores the text and focuses the composer. Retain unsent drafts per Chat across navigation and refresh, isolated by user. Clear on success or explicit deletion. Disable sending offline and keep available cached content readable.
- Use route-scoped semantic OKLCH tokens for ivory and charcoal themes, terracotta actions and olive personalization. Default to system with a remembered manual override. Fraunces headings at 32px on phones and 40px on desktop, DM Sans body and input at 16px, supporting text at 14px. Use sentence case and outlined icons. Respect reduced motion, visible keyboard focus and WCAG 2.2 AA contrast and target sizing. Keep transitions brief, about 150ms for the first Message.

## Testing Decisions

- Proposed primary boundary is authenticated Playwright against the built general Chat. Follow existing Chat generation, context isolation and Message editing scenarios. Assert what users can see, activate and recover. Avoid exact assistant prose, component internals, CSS class names and arbitrary sleeps. Replace the option expansion smoke flow with one-tap generation and local expansion of complete Recipes.
- Start with a narrow phone, then desktop with a visible scrollbar. Check both themes, long translated labels, text zoom, reduced motion and keyboard navigation. Verify unobscured first and last controls, expanding input, active chips, far-right scrolling and stable floating surfaces before and after the first Message.
- Check the card’s padding, title and keyboard activation separately. Verify one outgoing Message per action, title underline and focus indicator. Verify More ideas sends nothing. Check empty and stocked Pantry, incomplete and populated Taste Profile, staged Filter cancellation, conflicts, clearing, resume and fresh Chat isolation.
- Exercise streaming, manual scroll-away, return to latest, stop, offline drafts, retry and edit. Use existing ChatSurface and session tests for deterministic failure or interrupted-stream cases where browser timing is unreliable. Follow initial-data and history tests for regressions. Introduce no new harness.
- Verify the guest redirect and unchanged behavior in other Chat Contexts. Validate real ingredient constraints independently of the visual state. Fixture replies do not prove dietary safety.

## Out of Scope

- Redesigning the landing page, guest entry, Recipe detail, Grocery List, Pantry, history screen or embedded Chat panels. No app-wide theme migration in this slice.
- AI-generated welcome suggestions, food photography, a new authentication flow, allergy classification, one-time dietary exceptions or a guarantee of medical safety.
- Shipping prototype controls, alternate layouts, fixture data or a separate conversation engine.

## Further Notes

- B, Daily pick, is the selected direction. The floating header, composer, edge scrollbar, padded preferences row, separate recovery buttons and whole-card underline reflect review after the first prototype.
- Roll out route by route. Review this general Chat before adapting the layout to another Chat Context. Existing Chat scroller and Message editing behavior remain regression baselines.
- The prototype is visual evidence only. Production draft durability, Pantry restoration, Filter persistence and strict ingredient handling require verification beyond it.
