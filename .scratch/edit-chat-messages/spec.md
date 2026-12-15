# Edit chat messages

## Problem Statement

When I send a Message with a mistake or change my mind about an earlier request, I need to correct it and get a fresh response based on the Chat up to that point. If the assistant is already responding, I need to be able to start editing immediately.

## Solution

Let users edit typed Messages in place, including earlier Messages they scroll back to. Starting an edit stops any active response. Sending the edit replaces the original text, permanently removes every subsequent Message in the Chat, and starts a new assistant response. Saved Recipes and completed Recipe changes are preserved.

## User Stories

1. As a user, I want to edit the Message I just sent, so that I can correct it immediately.
2. As a user, I want to edit a Message while the assistant is responding, so that I can stop an obsolete response.
3. As a user, I want to scroll back and edit an earlier Message, so that I can change the direction of the Chat.
4. As a desktop user, I want to see Edit when I hover over my Message, so that I can find the action at the bubble.
5. As a keyboard user, I want Edit to appear on focus, so that I can activate it without a mouse.
6. As a mobile user, I want Edit to be visible on each eligible Message, so that I can tap it without hovering.
7. As a user, I want the editor to open at the Message with its text prefilled, so that I can correct it where it appears.
8. As a user, I want my unsent composer draft preserved during editing, so that I can return to it later.
9. As a user, I want a cutoff note when later Messages will be removed, so that I know what sending the edit will do.
10. As a user, I want to send the edit directly, so that I can continue without a confirmation dialog.
11. As a user, I want to cancel an edit, so that my original Message and any partial response already shown stay visible.
12. As a user, I want earlier Messages preserved, so that the assistant still has the context before my edit.
13. As a user, I want subsequent Messages removed, so that obsolete requests and responses are excluded from the new response.
14. As a user, I want to see the edited Chat after reopening it, so that discarded Messages stay gone.
15. As a user, I want saved Recipes to remain in my collection, so that editing Chat history preserves my saved work.
16. As a user, I want completed Recipe changes to persist, so that editing Chat history preserves changes already applied.
17. As a user, I want Edit on the Messages I typed, so that the action applies to text I can revise.

## Implementation Decisions

- Expose Edit only for user-typed Messages. Exclude assistant Messages, tool output, and prompts created by Generate Recipe. Verify eligibility in the UI and on the server, including for older Chats. Check whether persisted data already identifies generated prompts before deciding whether a schema change is needed.
- Use the shared Chat UI across Chat Contexts. Show Edit on desktop hover and keyboard focus, and keep it visible on mobile. Omit the timestamp.
- Open a prefilled editor in the bubble with Cancel and Send edit. Preserve the composer draft. If later Messages would be removed, show an inline cutoff note. Send edit submits directly.
- Stop any active response when the editor opens. Cancel leaves the original Message, later Messages, and any partial response already displayed in place. Keep that response stopped.
- Validate Chat ownership, Message eligibility, and replacement text on the server. Atomically update the selected Message and remove all subsequent Messages and their Chat-specific associations. Use the same deterministic ordering for loading the Chat and determining the cutoff. Guard against stale requests or responses reintroducing discarded Messages.
- Start a new assistant response after the edit commits, using the retained Messages, replacement text, and existing Chat Context and Filters. Resume and history should read the updated Chat through their existing paths.
- A rejected edit leaves stored history intact and the draft available to retry. If the edit commits and the new response fails, keep the committed edit and use the existing response error handling.
- Preserve saved Recipes and completed Recipe changes independently of the removed Chat Messages. Store no discarded text, revision log, or alternate Chat branch.

## Testing Decisions

- Proposed primary seam is the existing browser Chat tests with a controlled assistant response. Assert what the user sees and what persists after reopening the Chat. Existing Chat generation, Chat Context, and Recipe editing browser tests provide prior art.
- Cover an older Message edit through reopening the Chat. Verify the earlier Messages, replacement text, fresh response, removed suffix, and preserved saved Recipes and Recipe changes.
- Cover opening Edit during streaming, canceling with partial text visible, and sending while an obsolete response still has work pending. Verify stale output does not reappear and the composer draft survives.
- Cover desktop hover and focus, mobile visibility, and Edit eligibility for typed and generated Messages. Verify cutoff copy appears when later Messages would be removed and that Send edit submits directly.
- Use the existing Chat use-case test seam for server rejection and atomicity cases that are hard to exercise reliably through the browser. Check ownership, generated prompt rejection, and unchanged persisted history on a failed edit.

## Out of Scope

- Revision history, undo, and Chat branching.
- Message timestamps and edited indicators.
- Editing generated prompts or assistant Messages.
- Reversing saved Recipes or completed Recipe changes.

## Further Notes

Storage needs no revision fields. Confirm how historical Generate Recipe prompts are identified before settling the eligibility strategy.
