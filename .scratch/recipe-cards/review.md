# Recipe card review · #681

Which layout makes it easiest to start cooking from Chat?

**B · Lista explicitly approved by Galo on 2026-12-18.** Use a neutral user message bubble in both themes and icons on buttons. Scope follows [#678](https://github.com/galosandoval/recipe-chat/issues/678).

Open [the standalone prototype](prototype.html) in a browser from this checkout. The bottom arrows or keyboard ← → cycle through `?variant=A`, B and C. Use the scenario menu to compare one dish, three dishes, streaming, interrupted work and customization. The header toggles the theme. Tab to controls, activate with Enter or Space and dismiss sheets with Escape.

The fixtures use Spanish copy, local fonts and the floating controls from [Daily pick](../chat-daily-pick/spec.md). The composer previews messages. Cooking, saving and shopping are in-memory demonstrations. Copy writes recipe text to the clipboard. No account or generation calls.

## Phone first · 320 × 740

| Variant   | Single · light   | Three · dark          | Tradeoff                                                                                                                      |
| --------- | ---------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A · Ficha | [View](A320.png) | [View](A320multi.png) | The olive panel ties the response to Daily pick. Cook and Save are visible immediately. A long title pushes ingredients down. |
| B · Lista | [View](B320.png) | [View](B320multi.png) | The flat list gives long titles more width. Actions follow the instructions in an open recipe.                                |
| C · Pasos | [View](C320.png) | [View](C320multi.png) | Time and difficulty come first. Step numbers guide cooking, but checking quantities requires scrolling past the steps.        |

[Streaming](stream.png) · [Stopped](stop.png) · [Customization](custom.png)

## Desktop · 1280 × 900

| Variant | Single · light    | Three · dark           |
| ------- | ----------------- | ---------------------- |
| A       | [View](A1280.png) | [View](A1280multi.png) |
| B       | [View](B1280.png) | [View](B1280multi.png) |
| C       | [View](C1280.png) | [View](C1280multi.png) |

B uses the extra width for side-by-side ingredients and instructions. A and C keep a single reading column. All stack multiple recipes vertically.

The prototype opens on B. A and C remain available for comparison.
