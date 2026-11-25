# priority-map-demo

Standalone interview build of the Product Development Priority Map. Started Nov 24, 2026 as a snapshot of `musical-octo-carnival/experiments/02-design-priority-map`.

**Never touch the monorepo version.** That one powers the portfolio (prioritymap.bellwetherdesigns.io) and stays as is until Bernardo chooses to update it. All new work happens here.

## What this is

A static frontend: `index.html`, `styles.css`, `app.js`, plain JS, no build step. Data ships as static JSON in `data/`. No database, no API functions, no password gate (Atrium is fictional and all data is synthetic, so the link is open).

## Rules

- **This repo is the code lane.** Work runs in three parallel lanes (code, deck, words). A foreman (a scheduled task, hourly at :23, 9 AM to 11 PM ET) reads each lane's status and only pings Bernardo when he's truly needed. Only the code lane edits `app.js`, `styles.css`, `data/` and `pipeline/`.
- **Status is automatic:** after every commit, overwrite `docs/status.md` (updated time ET, now, done, next, screenshots ready for the deck with paths, waiting on Bernardo yes/no and what, blocked yes/no and why, hours this phase) and push it with the commit. The foreman reads it from GitHub. Nobody pastes status by hand.
- **Screenshots for the deck** go in `docs/shots/` (committed), named for what they show, e.g. `triage-needs-human-1440.png`. List them in `docs/status.md`.
- **Screenshots while feedback is open:** take only the screenshots you need to check your own work, and don't commit a full set. Reshoot the full deck set in `docs/shots/` once, when Bernardo approves the UI. Until then `docs/status.md` marks the existing shots out of date.
- **The hero diagram is a placeholder** Bernardo is revising. Don't polish or rebuild it.
- **Do not start servers or tunnels yourself.** Bernardo watches the build on localhost with `cc`, run from this folder, and refreshes when he likes. If a public link is needed, say so and stop.
- **Keep it watchable:** commit at every visible step, never leave the app broken between steps, and post a one-line "worth a look" note when something visible lands.
- **Push freely.** Vercel isn't connected yet, so a push has no audience. Bernardo reviews screenshots whenever he gets to them; fixes go in the next commit. (Once Vercel is connected, pushes deploy: revisit this.)
- **Run `tools/` checks once per task**, not after every edit.
- **Cache busting:** JS and CSS bust on the `?v=` string in `index.html`, not on file contents. Bump the tag on the line for the file you edited.
- **Deploy:** connected to Vercel via Git. `git push origin main` deploys. Never use `vercel deploy` or `vercel --prod` from the CLI. (Vercel project and domain get set up last.)
- **Honesty:** keep the footer note that Atrium is fictional and the data is synthetic. Never add real client names from the original project.

## Design rules for the matrix

- Position is the ranking. Color is the surface. Dot size is the number of unique accounts asking.
- Impact = 55% mission fit + 45% demand. Mission fit is scored against Atrium's profile in `data/company.json` (mission, enterprise regulated customer, three pillars, not-our-focus). Leadership owns the profile and weights; the AI applies them, with a reason on every score.
- Dots carry no numbers or codes. Names show on hover and in the card. The hover label adds one quiet line under the name, `Effort Confidence: 0.9 · High`, value and word from `effort_model`. A promoted request or theme shows `Effort Confidence: 0.1 · Low`. Phones skip hover labels.
- The UI doesn't explain itself: no hero sub-line describing the encoding, no size or axis legend under the chart, no eyebrow above the title. There's no key. The mission isn't called out under the title: the footer note says "Clustered from Atrium customer feedback and scoped against the company's mission," and "the company's mission" is the link that opens the mission panel.
- Dots never overlap, and no state of a dot (resting, hovered, selected with its ring, or its hover label) ever crosses the chart border. The collision pass works in pixels: every pair has room for one dot at full selected size (1.3x plus the 6px ring and halo) next to the other at rest, and edges keep 6px clear of each dot's largest state. Hover labels flip below near the top and pin left or right near the sides, from each label's measured size (`labelSize()`), not fixed thresholds.
- **First load: nothing open, nothing selected, nothing filtered, at every width.** Every surface pill is unfilled and the whole map is lit. The halo on the banner's dot and the matrix dot marks the recommendation. Closing a panel (close button, Escape, or empty space on the chart) goes back to exactly this state (`closePanel()`). Selecting a cluster fills its surface pill and dims the others.
- **Dimmed dots are selectable in every state** (surface list, selected cluster, triage): `.dot-dim` (9%) lights to full with its hover label under the pointer or keyboard focus, and a click selects it.
- With the panel open on desktop, the page narrows to fit beside it rather than sliding under it.
- **One look for the cluster dot**, on the matrix, in the card header and in the banner: surface fill (`dotFill()`), then two marks that mean different things. The **halo** (`.dot-halo`, faint surface color, 6px) is the recommendation's alone and always on, so the banner and the chart read as the same thing. The **ring** (`.dot-ring`, solid 2px `--selected-ring`: 85% white in dark, 85% near-black in light) means selected. Only a selected recommendation has both. Every other unselected dot is plain. No near-copies. Ring and halo stay inside 6px (`GLOW`), so the collision math doesn't change.
- **Title:** "Product Development Priority Matrix" is one line at 768px and up, "Priority Matrix" in the title green; beside the open panel its size follows the column so it still fits. Below 768px it's 26px and wraps to two lines on phones, only between the two phrases. Don't shrink it further to force one line.
- **Panel search isn't sticky:** it scrolls away with the cards inside `#panel-scroll`. The panel header stays. The triage section tabs still pin under the header. Every new view starts at the top (`panelTop()`).
- **Footer note:** same width as the chart card, left aligned to its left edge, 40px below it, and the mission link wraps with the sentence. The copyright line stays centered where it was.
- The banner is fixed on the recommended priority: it never follows selection, and only its account count changes in a session. While another cluster is selected the whole banner dims (0.45, short fade) and stays clickable: clicking it selects the recommendation again. It's at full strength when the recommendation, or nothing, is selected. **Its dot is ringed only while the recommendation is selected**, whether from the banner or the matrix, at the same time as the matrix dot. The halo never leaves it. Every way of selecting a cluster goes through `selectCluster()`.
- Clicking empty space on the chart while a cluster is selected closes the panel, same as closing it by hand. Clicking a dot selects it, dimmed dots included.
- Filled surface pills keep white text with a subtle text shadow. Surface colors don't change.
- Score bars never take a surface color. Every fill shows one cool-to-hot gradient (`--score-cool`, `--score-warm`, `--score-hot`) mapped across the full track, so only a long bar reaches the hot end.
- Cluster card header is the title, plus the "Estimated, Needs Review" tag where it applies. The recommendation's card has no pill: it wears the banner's green border (`.card-recommended`) and the banner's own eyebrow (`.alert-eyebrow`), "Recommended Priority" with no account count, above the title. No accounts, tier, effort, impact or quadrant tags.
- Cluster card body leads with "Potential Impact: X out of 10" (one decimal), one paragraph, then the five score bars. The paragraph is the summary with the mission fit reason as its last sentence (`joinSentences()`); the Mission fit bar carries only its label and value. A theme's paragraph is just the mission fit reason, in triage and once promoted. The score appears once, and the 55 / 45 split isn't on the card (it lives in the mission panel). A single promoted request has no bars.
- Customer Signal Sources is an accordion, closed by default, with no count in its header (the Accounts Asking bar has it). AI-matched records live inside it with their marker, confidence and reason. Triage theme cards show the same signals open, since they're the evidence for promoting.
- No source chips on cards. Effort isn't shown on cards: it comes from the engineering estimate, positions the dots and feeds the recommendation.
- **How effort is graded lives in `docs/effort-model.md`** (similar shipped work, risk multipliers, an engineer's sign-off, a 0 to 10 scale, a confidence, team pace). It's a design shown with synthetic data: no tracker integration exists, and the 11 `effort_score` values don't change. The AI proposes the baseline with its sources; engineering owns the number. `pipeline/effort.py` writes an `effort_model` object onto each cluster from `pipeline/effort_estimates.json` (engineering's input) and stops, writing nothing, if a computed score differs from `effort_score`. `recluster.py` runs the same step, so it can't drop it. The only effort in the UI is the confidence line in the hover label: nothing on the card, the banner or the mission panel.
- **Title case every header and label** (titles, item counts, tags, buttons, pills, bar labels and values, placeholders, quadrants, tooltips), in real title case, never all caps. Only descriptions and paragraphs are sentence case: summaries, signals, reasons, panel subtitles, empty states, done lines, the footer and the mission statement. Text from the data goes through `toTitleCase()`; the data itself doesn't change.
- **Triage has three sections, in this order: Emerging Themes, Needs a Human, Decided by AI.** The panel always opens on Emerging Themes, the discovery. Records asking the same thing are one card (`buildTriage()` groups by subject), and every decision works on the whole group. Needs a Human is only what the reviewer couldn't call (`why` is "reviewer unsure"). Decided by AI is where the model and the reviewer disagreed: the reviewer's call stands, the card is calm (`.card-decided`) and its one quiet action is "Overrule: Add to Cluster".
- The toolbar counts open Needs a Human cards only: "Triage (3)", "Triage: clear" at zero. Overruling never changes it.
- Single requests aren't in the triage panel. One quiet line under the section pills gives the live count, and they live in search under "Single Requests", promotable by hand. There's no Other section. A request kept separate stays in Needs a Human as a done line with Undo.
- Triage cards show each tag once (`buildTags()`).
- **No override in the tool. The recommendation is the best impact for the effort. Disagreement between functions belongs in the horse-trading room.** IDs never break ties: equal ratios go to the higher impact, then to more accounts asking.
- The recommendation wears the title green (`--recommended`, darker in light mode): the border of the banner and of its card, one rule. Its dots stay in their surface color. Amber belongs to the Capture surface and nothing else.
- **Summaries never mention effort** (or cost, size, or how hard it is to build). Engineering owns effort. The text lives in `pipeline/summaries.json`, `pipeline/seed_clusters.json` and `data/priority_clusters.json`; the rule is in `pipeline/prompts/summarize.md`.
- The urgent fields (`is_urgent`, `urgent_set_by`, `urgent_reason`) stay in the data and are unused.
- Promoted feedback gets deterministic placeholder scores (surface average), shown dashed and tagged "Estimated, Needs Review." **Exception:** a promoted emerging theme keeps its pipeline impact; effort is still the surface average, and it's still dashed and tagged "Estimated, Needs Review."

## Code map

Find things here instead of reading the whole file. Function names, not line numbers (lines move).

| Area | `app.js` | `styles.css` section |
|---|---|---|
| Data load | `init()` loads clusters, feedback, cascades, triage (`loadTriage()`, `buildTriage()` → `TRIAGE`: `themes`, `needs`, `decided`, `singles`) and company (`loadCompany()` → `COMPANY`) | |
| Cluster model | `mapClusterToItem()` → items in `D` (fields: `id, s, x, y, title, accounts, manual, effortModel`) | |
| Matrix | `renderDots()`, `repositionDots()`, `resolveCollisions()`, `dotSize()` | Matrix, Dots, Tooltip placement |
| Hover label | `paintDot()`, `dotName()`, `effortLine()` (reads `effortModel`), `makeLabel()`, `labelSize()` | Dots (`.dot-label`), Tooltip placement |
| Filters + dimming | `mkFilters()`, `setSurface()`, `updateFilterButtonStyles()`, `sync()`, global `active` | Filters |
| Selection | `selectCluster()` (only entry point), `setSurface()` (pill and dimming), `paintSelection()` (rings, banner dim), `dotFill()`, `dotHalo()`, global `selected` | Dots (`.dot-ring`, `.dot-halo`) |
| Banner | `renderBanner()` | Alert banner, Banner: dimmed |
| Mission | `openMissionPanel()`, `renderMissionBody()`; footer link `#mission-link` | Mission |
| Card impact + signals | `buildImpactHTML()`, `buildScoreHTML()`, `buildSignalsHTML()`, `buildAIMatchesHTML()` | Impact and score bars, Customer Signal Sources |
| Panel shell | `openPanel()`, `closePanel()`, `panelTop()`, `respaceAfterSlide()`; DOM `#side-panel`, `#panel-title`, `#panel-count`, `#panel-scroll` (search, then `#panel-body`) | Side panel |
| Cluster cards | `openCategoryPanel()`, `renderCategoryBody()`, `buildItemCard()`, `buildSignal()` | Cards |
| Triage | `openUnprioritizedPanel()`, `renderUnprioritizedBody()`, `TRIAGE_SECTIONS`, `TRIAGE_GROUPS` (search adds Single Requests), `openIn()`, `buildTriageCard()`, `buildUnprioritizedCardHTML()`, `buildDecisionHTML()`, `wireUnprioritizedCard()`, `joinCluster()`, `keepSeparate()`, `undoDecision()`, `updateUnprioritizedCount()`; button `#unprioritized-btn` | Triage, Promote action |
| Promote / undo | `promoteToPriority()`, `inferScores()`, `removeFromPriority()` | Manual items |
| Search | `openSearchPanel()`, `renderSearchResults()`, `searchableTextForUnprioritized()` | Search panel |

## Reuse, don't rebuild

The triage queue and score bars extend v1 pieces. One card builder, one promote flow, each taught to do more. No near-copies.

| New | Extend this | New code |
|---|---|---|
| Triage panel, 3 sections | `renderUnprioritizedBody()` | Emerging Themes / Needs a Human / Decided by AI, grouped by subject in `buildTriage()` |
| Triage cards | `buildUnprioritizedCardHTML()` + `wireUnprioritizedCard()` | One builder for themes, groups and single requests: accounts list, the reason once, suggestions with `confidence` + `confidence_word` |
| "Triage (n)" | `updateUnprioritizedCount()` | n = open Needs a Human groups |
| Promote theme / record | `promoteToPriority()` + `inferScores()` + `removeFromPriority()` | Promote a whole emerging theme (its `notion_ids`) |
| Accept or overrule into cluster | `buildSignal()`, `countAccounts()`, `repositionDots()` | One join function (`joinCluster()`): add the group's records to the cluster, recount, re-space, re-render the card |
| Score bars + AI-matched | `buildItemCard()`, `.tag`, `.detail-label` | Five bars from `impact_bars` (label, value, fraction; Mission fit first; its `reason` closes the summary), "AI-Matched" from `ai_matches` inside Customer Signal Sources |
| Mission link | Footer note | "the company's mission" in the footer note opens the mission, customer and three pillars from `company.json` |

Data is already shaped for this (`pipeline/recluster.py`): every triage record carries `subject, account, account_type, surfaces, priority, request_date`; suggestions carry `title, surface, confidence, confidence_word`; clusters and emerging themes carry `mission_fit` (fit, pillar, reason) and `impact_bars` (Mission fit plus four demand bars); clusters carry `effort_model` (`pipeline/effort.py`) and enriched `ai_matches` (and `sources`, which the card no longer shows). Don't edit the pipeline during UI work.
