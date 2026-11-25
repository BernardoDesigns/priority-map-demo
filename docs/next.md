# What I'd do next

From the final check against Atelier's conventions (Nov 25, 2026). Anything a viewer would see was fixed in the same pass. These are the rest, in the order I'd take them.

## Product

1. **Group the triage queue by question.** Done (Nov 25, 2026). The 31 records asked 13 distinct things. The 3 the reviewer couldn't call need a person, and the 10 it decided stand unless someone overrules them.
2. **Rescore when a decision lands.** Accepting a request updates counts and dot size, but impact and the AI summary wait for the next pipeline run (the card says so). Running the score step on each decision closes the loop.
3. **Persist decisions.** They're session only. Each one already holds the model's top suggestion next to the person's choice, which is the training data for better confidence lines.
4. **Effort for promoted themes.** It's a surface average, so themes from one surface stack in a column. An engineering estimate is the missing input. `docs/effort-model.md` says how one would be graded (similar shipped work, risk multipliers, an engineer's sign-off) and what a promoted theme shows until then: confidence 0.1 · Low.

## Design

5. **Surface colors and contrast (T22).** Surface colors stay as they are. A drop shadow was added under the white text on filled pills, so labels read better, but a measured contrast check still reports below 4.5:1 on Capture (3.7), Connect (3.4) and Admin (3.3). The passing fix is dark text on those three fills.
6. **Underlined labels.** `.detail-label` is underlined and not a link; "the company's mission" in the footer is underlined and is. One of them should give.
7. **Emphasis weight (C58).** The loaded DM Sans stops at 500. Emphasis should be 600.
8. **Tap targets on phones (C13).** New triage controls are 44px. Surface pills (about 33px) and the smallest dots (18px) are still v1.

## Code

9. **Closed side panel is still in the tab order.** It needs `inert` while closed.
10. **Reduced motion.** No `prefers-reduced-motion` handling for the panel slide, dot growth or done line.
11. **Motion timing (C44).** Hover transitions run 120 to 200ms against a 300 to 500ms rule. The panel and done line are in range.
12. **`svh` (C16).** The body uses `100vh`.
13. **`check_layout.py` reports every pill as active.** Current Chromium reads `transparent` back as `none`. The pills are right and the pass bar doesn't use it.
14. **Pluralization in the data.** `impact_bars` says "0 prospects" and "1 prospects". The app formats its own; the pipeline should too.
