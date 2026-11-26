# Effort model

How the map grades engineering effort. Written Nov 25, 2026. This is the shared source for all three lanes (code, deck, words). The same text lives in the project doc `plans/effort-model.md`; if they ever differ, this file wins.

## Honesty first

- **This is a design, shown with synthetic data.** Atrium is fictional, so its teams, its shipped work, its tracker stats and its engineering sign-offs are all made up.
- **No tracker integration is built.** The data is shaped like what a Jira or Linear export would return. Say "would come from Jira or Linear," never "comes from."
- **The effort model is new in the rebuild.** Don't present it as part of the original tool, and don't say a real team sized anything.
- **The 11 effort scores on the map don't change.** The model explains where each one comes from. Positions, the recommendation and every number in the scenario stay as they are.

## The model in one line

> Size it from what the team has already shipped, adjust for known risks, and have the engineer who owns the surface confirm it. The AI gathers the evidence. Engineering owns the number.

## Who owns what

| Part | Owner |
|---|---|
| Finding similar shipped work, and the math | AI, with its sources shown |
| Risk flags | Engineering (the AI can suggest, the engineer ticks) |
| The final effort score | Engineering lead for the surface |
| Team pace (calendar time) | The tracker, read automatically |

The AI never mentions effort in a summary and never sets the score. It proposes a baseline and shows its work. This matches mission fit: leadership owns the profile, the AI applies it with a reason.

## The four steps

### 1. Baseline: similar shipped work

Find the closest shipped epics for the same surface (three to five when they exist) and take their **actual** engineer-weeks from the tracker, not their original estimates. The baseline is the **median**.

Actuals sidestep optimism: "this looks like X, and X took 12 weeks" is harder to argue with than a guess.

### 2. Adjust: risk multipliers

Each flag that applies multiplies the baseline.

| Risk | Multiplier |
|---|---|
| New infrastructure | × 1.3 |
| Cross-team work | × 1.25 |
| Third-party dependency | × 1.2 |
| Security or compliance review | × 1.2 |

The values are starting points. Calibration (below) tunes them.

### 3. Confirm: engineering owns it

The engineering lead for the surface confirms the adjusted number or changes it, with a one-line reason when they change it. Until that happens the score is a proposal.

### 4. Grade: the 0 to 10 scale

Adjusted engineer-weeks map to the score that positions the dot. Each step up is roughly one and a half times the work.

| Score | Engineer-weeks | Roughly |
|---|---|---|
| 1 | up to 1 | Days |
| 2 | up to 2 | A sprint |
| 3 | up to 4 | A month |
| 4 | up to 6 | |
| 5 | up to 9 | Two months |
| 6 | up to 13 | A quarter |
| 7 | up to 18 | |
| 8 | up to 26 | Half a year |
| 9 | up to 39 | |
| 10 | more than 39 | Most of a year |

## Confidence

Every effort score carries a confidence from 0 to 1. It uses the same lines as the model's match confidence: **0.75 and up is High, 0.45 to 0.75 is Medium, below 0.45 is Low.** Those lines live in the data and the code as 0 to 1. Anywhere a confidence is shown on screen, it reads out of 10 with one decimal (0.75 shows as 7.5), like every number in the UI.

| Evidence | Points |
|---|---|
| Similar shipped work found | 3 or more: 0.4 · 2: 0.3 · 1: 0.15 · none: 0 |
| How closely those actuals agree (largest ÷ smallest) | up to 1.5×: 0.3 · up to 2×: 0.2 · wider, or only one: 0.05 |
| An engineer confirmed it | 0.2 |
| Confirmed this quarter | 0.1 |

**In the UI:** the Engineering Effort meter on every cluster card, last, under the five impact bars, in the same rhythm: `3.0`, the score out of 10 with one decimal, with a bar filled to score / 10 (3.0 fills 30%). The confidence isn't on screen: it's for the conversation in the room. If it's ever shown, it reads out of 10 like every number in the UI (0.9 shows as 9.0), while the data and the 0.75 / 0.45 lines stay 0 to 1. Nothing about effort is in the hover label or the banner.

**A promoted request or theme** has no similar work on file and no sign-off. Its effort is still the surface average, so its confidence is 0.1 · Low. A promoted theme is a normal cluster on the map; its meter shows the surface average. A promoted request also wears the dashed "Estimated, Needs Review" state.

Promoted requests and themes get a floor of 0.1 · Low. The points table alone would give 0, but a floor keeps "unknown until a spike" visible instead of looking like no score.

## Team pace: from effort to calendar time

Effort is how much work it is. Pace is how long that takes this team right now. Pace comes from last quarter's tracker data: how many engineers the surface team has, and what share of their closed tickets was roadmap work (the rest went to bugs, support and upkeep).

**Calendar weeks = adjusted engineer-weeks ÷ engineers free for roadmap work**, if the team took on nothing else.

| Surface team | Engineers | Roadmap share last quarter | Free for roadmap work | Median days to close a ticket | Open tickets |
|---|---|---|---|---|---|
| Capture | 5 | 60% | 3.0 | 4 | 38 |
| Recall | 4 | 55% | 2.2 | 5 | 31 |
| Brief | 4 | 60% | 2.4 | 3 | 22 |
| Connect | 3 | 50% | 1.5 | 6 | 41 |
| Admin | 4 | 50% | 2.0 | 6 | 35 |

Pace doesn't move the dot. It answers the trade question: "what does this cost us in calendar time, and what waits behind it?" Median days to close and open tickets are context for the room (a team with a long queue and slow closes is already stretched); they aren't in the formula.

## All 11 clusters

Scores match `effort_score` in `data/priority_clusters.json`. Every row is confirmed by the surface's engineering lead this quarter.

| Cluster | Surface | Similar work (actual engineer-weeks) | Median | Risks | Adjusted | Score | Confidence | Calendar weeks |
|---|---|---|---|---|---|---|---|---|
| Speaker labels that survive crosstalk | Capture | 2, 3, 3.5 | 3 | none | 3 | 3 | 0.9 · High | about 1 |
| Offline capture for spotty conference-room wifi | Capture | 3.5, 9.5 | 6.5 | New infrastructure | 8.45 | 5 | 0.65 · Medium | about 3 |
| Search that understands "that thing Dana said about pricing" | Recall | 8 | 8 | New infrastructure | 10.4 | 6 | 0.5 · Medium | about 5 |
| Retention controls per workspace | Recall | 3, 4, 5 | 4 | Security or compliance review | 4.8 | 4 | 0.9 · High | about 2 |
| Action items that actually assign owners | Brief | 2, 2.5, 3, 4 | 2.75 | none | 2.75 | 3 | 0.9 · High | about 1 |
| Summary tone presets (exec vs engineering) | Brief | 1, 1.5, 2 | 1.5 | none | 1.5 | 2 | 0.9 · High | under 1 |
| Follow-up email drafts from the meeting | Brief | 3, 5 | 4 | Third-party dependency | 4.8 | 4 | 0.8 · High | about 2 |
| Two-way CRM sync for sales calls | Connect | 8, 18 | 13 | Third-party dependency | 15.6 | 7 | 0.65 · Medium | about 10 |
| Calendar-aware auto-join | Connect | 1, 2, 2 | 2 | none | 2 | 2 | 0.9 · High | about 1 |
| SSO and exportable audit trail for regulated buyers | Admin | 10, 14, 18 | 14 | Security or compliance review, Cross-team work | 21 | 8 | 0.9 · High | about 10 |
| Granular sharing, who sees which meetings | Admin | 5, 6, 8 | 6 | Security or compliance review | 7.2 | 5 | 0.9 · High | about 4 |

## Four worked examples (use these in the deck and the words)

The shipped epics are fictional Atrium work.

**Action items that actually assign owners** (the recommendation). Brief team.
- Similar work: Brief read status (2), Talk-time breakdown (2.5), Comment threads on a brief (3), Mobile view of the brief (4). Median 2.75.
- No risk flags. Adjusted 2.75 engineer-weeks. **Score 3.**
- Confidence **0.9 · High**: four similar pieces of work, actuals within 2× of each other, confirmed this quarter.
- Pace: about 1 week of the Brief team's roadmap time.

**Two-way CRM sync for sales calls.** Connect team.
- Similar work: One-way learning system export (8), Two-way applicant tracking sync (18). Median 13.
- Third-party dependency × 1.2. Adjusted 15.6 engineer-weeks. **Score 7.**
- Confidence **0.65 · Medium**: only two similar pieces of work, and one took more than twice as long as the other.
- Pace: about 10 weeks. The Connect team's roadmap time for most of a quarter.

**Speaker labels that survive crosstalk.** Capture team.
- Similar work: Speaker enrollment with voice profiles (2), Live captions during a call (3), Punctuation and paragraph breaks (3.5). Median 3.
- No risk flags. Adjusted 3 engineer-weeks. **Score 3.**
- Confidence **0.9 · High.**
- Pace: about 1 week.

**SSO and exportable audit trail for regulated buyers.** Admin team.
- Similar work: IP allowlisting (10), Managed device policies (14), Customer-managed encryption keys (18). Median 14.
- Security or compliance review × 1.2, Cross-team work × 1.25. Adjusted 21 engineer-weeks. **Score 8.**
- Confidence **0.9 · High**: big, but well understood. High effort and high confidence aren't opposites.
- Pace: about 10 weeks.

The line this buys in the room: CRM sync isn't only a 3 out of 10 on mission fit. It's also the Connect team's roadmap time for most of a quarter, on the least certain estimate of the three asks.

## What the model does when it can't know

- **No similar work on file:** the honest answer is "unknown until a spike." Confidence is 0.1 · Low, and a request promoted by hand also wears the dashed "Estimated, Needs Review" state. A spike (a few days of investigation) is the cost of finding out.
- **Calibration:** each quarter, compare every shipped item's confirmed score with what it really took. A team that runs over gets its multipliers raised. This is what turns the starting values above into numbers a team trusts. Not built: it needs history.

## Known weak spots (say these before someone asks)

- It depends on a tidy tracker: epics linked to features, time logged or inferable. Most teams' history is messier than that.
- "Similar" is a judgment. Text that reads alike can differ a lot in scope, which is why an engineer confirms.
- Engineer-weeks from a tracker are inferred from ticket states, so they're approximate.
- Calibration can feel like grading teams. It has to be owned by engineering, not used on them.

## Data shape (for the code lane)

Engineering's input lives in `pipeline/effort_estimates.json` (teams, similar work, risk flags, who confirmed and when). A small step writes an `effort_model` object onto each cluster in `data/priority_clusters.json`:

```json
"effort_model": {
  "analogues": [{ "title": "One-way learning system export", "engineer_weeks": 8 }],
  "baseline_weeks": 13,
  "risks": [{ "label": "Third-party dependency", "multiplier": 1.2 }],
  "adjusted_weeks": 15.6,
  "score": 7,
  "confirmed_by": "Engineering lead, Connect",
  "confirmed_quarter": "2026-Q4",
  "confidence": 0.65,
  "confidence_word": "Medium",
  "calendar_weeks": 10.4,
  "synthetic": true
}
```

`score` must equal the cluster's existing `effort_score` for all 11 clusters. The step fails loudly if one doesn't.
