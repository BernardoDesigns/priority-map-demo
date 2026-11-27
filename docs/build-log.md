# Build log

Feeds the "X hours of work across three parallel sessions, done in Y hours" slide, so keep it accurate.
Tracking starts the moment Claude Code receives the starter prompt. Earlier work is not counted here.
One row per session. Times in ET. Log Eames (Atelier) time separately from build time.

| Date | Lane | Start | End | Hours | Tool | What got done |
|---|---|---|---|---|---|---|
| 2026-11-24 | Code (prep) | 20:37 | 20:40 | 0.05 | Claude (chat session) | Data prep for triage queue and score sources: enriched triage.json (record details, cluster titles, confidence words, counts) and clusters (impact_bars, sources, enriched ai_matches); code map and reuse table in CLAUDE.md |
| 2026-11-25 | Code (prep) | 05:44 | 05:53 | 0.15 | Claude (chat session) | Mission fit: Atrium company profile (data/company.json), mission fit prompt and scores for 11 clusters and 17 emerging themes, impact = 55% fit + 45% demand, fifth bar in impact_bars; checks pass |
| 2026-11-25 | Code | 06:37 | 06:52 | 0.25 | Claude Code | Triage queue (accept, keep separate, promote themes, undo), score sources (bars, chips, AI-matched, mission panel), 15 deck screenshots; includes the two Eames rows below |
| 2026-11-25 | Code (Eames) | 06:37 | 06:39 | 0.03 | Claude Code, Eames | Triage spec (docs/triage-spec.md), counted inside the code session |
| 2026-11-25 | Code (Eames) | 06:47 | 06:52 | 0.08 | Claude Code, Eames | Final check against conventions.md, viewer-visible fixes, docs/next.md; counted inside the code session |
| 2026-11-25 | Code | 07:05 | 07:08 | 0.05 | Claude Code | Removed the divider above the footer; checks pass; page-bottom screenshot added, joined-card replaced |
| 2026-11-25 | Code | 07:45 | 07:51 | 0.1 | Claude Code | Bernardo's UI feedback: fixed banner that dims, PM Priority name and color, gradient score bars, selected ring, empty-click close, mission link in footer, pill shadow, duplicate tags; CLAUDE.md updated; checks pass |
| 2026-11-25 | Code | 08:56 | 09:02 | 0.1 | Claude Code | UI feedback round 2: footer line with mission link, no eyebrow, slimmer cluster card, Potential impact heading, Customer Signals accordion, sources and effort off the card; checks pass |
| 2026-11-25 | Code | 09:05 | 09:07 | 0.03 | Claude Code | Round 2 follow-up: 55 / 45 line off the card, mission fit reason closes the summary on cluster and theme cards; checks pass |
| 2026-11-25 | Code | 09:22 | 09:25 | 0.05 | Claude Code | Title case on every header and label, all caps removed; descriptions stay sentence case; checks pass |
| 2026-11-25 | Code | 09:27 | 09:29 | 0.03 | Claude Code | UI feedback round 3: PM Priority removed, recommendation is the best impact for the effort, theme paragraph is the fit reason only, Customer Signal Sources; checks pass |
| 2026-11-25 | Code | 09:40 | 09:42 | 0.03 | Claude Code | Round 3 follow-up: effort wording out of 10 summaries and into the prompt rules, recommendation in title green, README override lines rewritten; checks pass |
| 2026-11-25 | Code | 09:58 | 09:58 | 0.02 | Claude Code | README: intro and banner lines match the app (no override, fixed banner) |
| 2026-11-25 | Code (prep) | 11:35 | 11:39 | 0.07 | Claude (chat session) | Effort model spec (docs/effort-model.md): similar shipped work, risk multipliers, engineer sign-off, 0 to 10 scale, confidence, team pace; worked numbers for all 11 clusters that reproduce the current effort scores. Docs only, no app change |
| 2026-11-25 | Code | 11:49 | 12:03 | 0.23 | Claude Code | Effort model: engineering's estimates, effort.py (stops if a score differs), effort_model on all 11 clusters, carried through recluster.py; Effort Confidence line in the hover label, placement measured from the label; CLAUDE.md and READMEs; checks pass |
| 2026-11-25 | Code | 12:12 | 12:15 | 0.05 | Claude Code | Effort follow-up: 19 analogue names changed so none matches an open request (weeks, scores, confidence and pace unchanged), confidence floor in the spec, three checks rerun on the pushed state and pass |
| 2026-11-25 | Code | 12:30 | 12:37 | 0.12 | Claude Code | UI feedback round 4: one-line title, one ringed dot for matrix, card and banner, panel search scrolls with the cards, footer note at chart width and closer; CLAUDE.md updated; checks pass |
| 2026-11-25 | Code | 12:41 | 12:41 | 0.02 | Claude Code | README checks line matches the fixed banner; triage tabs stay pinned |
| 2026-11-25 | Code | 12:50 | 12:53 | 0.05 | Claude Code | UI feedback round 5: first load opens nothing, recommended card with green border and the banner's eyebrow, banner and matrix dots ring together on selection, closing returns to first load; checks updated and pass; README and CLAUDE.md |
| 2026-11-25 | Code | 12:58 | 13:00 | 0.03 | Claude Code | Halo is the recommendation's alone and always on (banner, matrix, card), ring means selected; checks updated and pass |
| 2026-11-25 | Code | 13:01 | 13:06 | 0.08 | Claude Code | Dimmed dots: hover state, and clickable in every state (surface pill and triage bug fixed); check added |
| 2026-11-25 | Code | 13:06 | 13:12 | 0.1 | Claude Code | Round 5 follow-up: whole map lit on first load and after any close, nothing filtered; checks updated and pass; README and CLAUDE.md |
| 2026-11-25 | Code | 13:16 | 13:27 | 0.18 | Claude Code | Triage rework: Emerging Themes, Needs a Human, Decided by AI; grouped by request; single requests held in search |
| 2026-11-25 | Code | 13:47 | 13:59 | 0.2 | Claude Code | Triage round: Omitted by AI replaces Needs a Human, pill counts open themes, promoted themes are normal clusters, section pills always filled when active |
| 2026-11-25 | Code | 17:29 | 17:37 | 0.13 | Claude Code | Mission panel: search bar removed in that state only |
| 2026-11-25 | Code | 17:56 | 18:17 | 0.35 | Claude Code | Search bug round: search clears the map state, results cover every surface, state walk check; Sweet Spot gradient removed |
| 2026-11-25 | Code | 18:21 | 18:35 | 0.23 | Claude Code | Dimming follows the view: touched clusters lit only in triage; exact lit-set check |
| 2026-11-26 | Code | 05:50 | 06:10 | 0.33 | Claude Code | Mission panel and footer link removed (ranking unchanged, positions verified identical); footer note plain text; footer spacing 24/16/16 |
| 2026-11-26 | Code | 06:18 | 06:31 | 0.22 | Claude Code | Engineering Effort meter on every cluster card (replaces the hover effort line; positions verified identical); footer note credits Claude Opus 5.5 |
| 2026-11-26 | Code | 06:43 | 07:03 | 0.33 | Claude Code | Deals bar reads prospects of accounts ("2 of 5 Accounts"), changed at the source (recluster.py) and in the data, live on overrule; positions verified identical |
| 2026-11-26 | Code | 07:09 | 07:29 | 0.33 | Claude Code | Meter info icons and even meter spacing built; held for two info texts that didn't match the code |
| 2026-11-26 | Code | 07:34 | 07:43 | 0.15 | Claude Code | Info icons finished: the two rewritten texts, Deals Waiting on It renamed Prospects Asking (pipeline label and 28 data labels); positions verified identical |
| 2026-11-26 | Code | 07:43 | 07:53 | 0.17 | Claude Code | AI-matched records sorted by the model's confidence (ties: accounts, then title), at render in buildAIMatchesHTML(); new order check |
| 2026-11-26 | Code | 07:55 | 08:05 | 0.17 | Claude Code | One score format: scores out of 10 with one decimal, bars fill to the number (no 0.4 / 0.6 floors), at the source, in the data and live; positions verified identical |
| 2026-11-26 | Code | 08:10 | 08:40 | 0.50 | Claude Code | One number format: every confidence on screen out of 10 through formatScore(); effort meter shows just the score (confidence dropped per Bernardo); positions and AI-matched order verified identical |
| 2026-11-26 | Code | 08:53 | 09:06 | 0.22 | Claude Code | Panel and banner dots sized by dotSize() like the matrix, in a fixed-width dot column; resize live on overrule; positions verified identical |
| 2026-11-26 | Code | ~09:10 | 09:22 | 0.20 | Claude Code | tools/run_checks.sh (all checks plus the position baseline in one call), repo .venv for Playwright, shell hygiene rule; start time approximate (not recorded) |
| 2026-11-26 | Code | 09:30 | 09:30 | 0.01 | Claude Code | .claude/settings.json allow list (as approved), CLAUDE.md: runner-only checks, plain git, real log times, Vercel reminder |
| 2026-11-26 | Code | 09:32 | 09:44 | 0.20 | Claude Code | Chart opens and closes with the panel: page margins eased on the panel's curve (auto margins snapped), dots re-space every frame of the slide; positions identical |
| 2026-11-26 | Code | 09:51 | 11:06 | 1.25 | Claude Code | Overrule is the Promote pill, selection lights what you chose, banner never dims, meter tips span the track, panel and banner dots pinned top left; five commits, positions identical, checks added |
| 2026-11-26 | Code | 11:11 | 11:57 | 0.77 | Claude Code | Direct click shows one card with See All; quadrant labels as collision obstacles (three dots moved at 390, recommendation identical); footer note shortened and 30% lighter; copyright in caps |
| 2026-11-26 | Code | 12:12 | 12:24 | 0.20 | Claude Code | UI approved: meter info copy without weights, pushes-deploy rule and allow list, full deck reshoot (19 shots, tools/deck_shots.py) |
| 2026-11-26 | Code | 12:57 | 13:11 | 0.23 | Claude Code | Light / dark switch: outline pill with a sliding moon, data-theme set before first paint, saved choice, system default; both themes reviewed; check added |
| 2026-11-26 | Code | 13:17 | 13:42 | 0.42 | Claude Code | Switch is Bernardo's Figma SVG verbatim (34 x 19, #959595, 44px hit area), track filled like the close button, moon slides on the panel's timing; recommendation border is the title green in light mode; checks added; deck reshot in light and dark (38 shots) |
| 2026-11-27 | Code | 09:47 | 10:18 | 0.52 | Claude Code | Hero impact card: Potential Impact large on the card's only gradient bar, session note under it; "How This Was Scored" always open (Bernardo's call mid-round), six gray meters with Engineering Effort under Mission Fit, no divider; Mission Fit shows just the score; checks updated and pass, positions IDENTICAL; held for review on localhost, not pushed |
| 2026-11-27 | Code | 10:18 | 10:45 | 0.45 | Claude Code | Borders: banner in the recommendation's surface color, green the title's alone (--recommended removed), recommendation card unbordered (eyebrow only), selected card bordered in its surface color through paintSelection(); checks added (one fix: 1.5px snaps to 1px at 1x, compared to the banner instead); pass, positions IDENTICAL; held, not pushed |
| 2026-11-27 | Code | 11:00 | 11:13 | 0.22 | Claude Code | AI-matched relabel: summary line (Grouped by Hand, Added by AI, Added by You; each account once, first way in), "N Requests Added by AI" with the second-read sentence, Match Score per row; checks: parts add up to Accounts Asking on every card and through overrule and Undo; pass, positions IDENTICAL; held, not pushed |
| 2026-11-27 | Code | ~11:18 | 11:51 | 0.55 | Claude Code | Correction: no person grouped the starting clusters (Claude's first grouping). Fixes forward the 11:00 row's "Grouped by Hand" labels: summary "in the Starting Cluster, Matched In, Added by You"; sources split into Starting Cluster / Matched In / Added by You, no account twice; rows lead with "Second Read: Same Request", First-Pass Match Score last; "hand-grouped" fixed in recluster.py (comment, report text), out/report.md, pipeline/README, README, CLAUDE.md; checks added; pass, positions IDENTICAL; held, not pushed. Start time approximate (not recorded; Bernardo's screenshot is 11:18) |

Lanes: Code (Claude Code, Eames logged separately), Deck (Claude Design), Words (Claude chat). Deck and Words times come from the status board.

**Hours of work (all lanes):** 10.14 (Eames rows are inside the code session, not added twice). **Hours on the clock (first start to last finish):** 63.2
