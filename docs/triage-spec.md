# Triage queue spec

> Superseded Nov 25, 2026. The panel is now Emerging Themes, Needs a Human, Decided by AI, grouped by request. The current rules are in `CLAUDE.md`.

Phase 6, existing patterns only. No Figma brand pass. Feeling: **a short stack of real questions, each with the evidence beside it, that you can put down at any point.** Calm, never alarmed.

## The panel

The Unprioritized pill becomes **Triage (31)**, same slot and style. n = needs-a-human records still open. It opens the existing side panel. All dots dim (v1 behavior), and any cluster you change this session lights back up so you can see it move.

Three section pills sit at the top of the panel (the `.fbtn` pill), one section visible at a time, first one by default: **Needs a human (31) / Emerging themes (17) / Other (51)**. Stacked sections would put the best theme 31 cards down. The panel's own search covers all three.

## Cards (one builder, `buildUnprioritizedCardHTML()`)

| | Needs a human | Emerging theme | Other |
|---|---|---|---|
| Title | subject | theme title | subject |
| Tags | account, priority, surface | surface, accounts asking, impact, mission fit | account, priority, surface |
| Body | reason, request | pillar + fit reason, who's asking | request |
| Actions | two suggestions, Keep separate | Promote | Make this a priority (v1 select) |

- **The reason label follows `why`.** "model and reviewer disagree" = **Why the reviewer disagreed**. "reviewer unsure" = **Why it's unsure**. In the first case the reason argues *against* the confident top suggestion, so an unlabeled reason under "0.98 · model is confident" would read as support. The disagreement is the point of the card.
- **Suggestion row:** surface dot, cluster title, "0.98 · model is confident", Accept. Both rows are equal weight. Nothing is preselected and confidence never colors the button: the model's certainty isn't the recommendation.

## Actions

| Action | Result |
|---|---|
| **Accept** | Record joins the cluster for the session. Account count, dot size, hover label, card and signal update; dots re-space. Position holds: impact is rescored by the pipeline, and the card says so |
| **Keep separate** | Leaves the queue, shows up in Other, still promotable |
| **Promote theme** | New dashed dot, tagged "estimated, needs review". Uses the theme's own impact; effort is the surface average |
| **Undo** | On every one of these (C35) |

After any action the card becomes one quiet line in place: what happened, and Undo. No timer closes it (T6). Focus moves to Undo. If the account was already asking, the line says the count didn't change instead of implying it grew.

## Counts (C1)

| | Many | One | Zero |
|---|---|---|---|
| Pill | Triage (31) | Triage (1) | Triage: clear |
| Needs a human | 31 requests need a person's call | One request left that needs a person's call | Nothing is waiting on a person |
| Emerging | 17 themes no cluster covers yet | One theme no cluster covers yet | Every theme is on the map |
| Other | 51 requests with no theme yet | One request with no theme yet | Every request has a home |

## States

- **Loading:** pill hidden until data is in. **No `triage.json`:** every unclustered record falls into Other, so v1 still works.
- **Empty section:** the zero line above, nothing else. **No search match:** existing "No results found".
- **Buttons:** default, hover, focus-visible ring, done (replaced by the line). No disabled state; nothing is ever half-available.
- **Keyboard:** pills are real buttons with `aria-pressed`; dots and cards keep v1 behavior.
- **390:** panel covers the map, so the done line carries the whole result (new count included). Suggestion rows stack; targets are 44px.

## Assumptions

**Confirmed by Bernardo (2026-11-25)**
1. A promoted theme keeps its pipeline impact instead of the surface average. Its card already shows 6.0; landing anywhere else would contradict it. Effort is still the average, and it's still flagged. **Confirmed.**
2. Section pills, not three stacked sections. **Confirmed.**

**For the record**
3. Dot-size scale freezes at load, so accepting into the biggest cluster grows that dot and doesn't shrink the rest.
4. Session only. Each decision keeps the model's top suggestion next to the person's final one (C37).
5. The 31 records are 13 distinct questions, each asked by several accounts. Grouping them is a next step, not this build.
