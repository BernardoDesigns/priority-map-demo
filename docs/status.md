# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-27 21:20 ET
- **Now:** Bernardo approved. Round pushed to main with every shot current: the six out-of-date triage shots are reshot.
- **Done:**
  - Customer Signal Sources relabel: summary "12 accounts total. 7 added on a second pass." (same counts and rule). A solid "Direct Matches" pill above the original signals on cards with second-pass requests; the dashed "AI-Matched" pill is now "Correlated". One pill component (signalPill(), .tag-signal), one inline sparkle SVG in the text color, aria-hidden. "AI-Matched" and "matched in" showed nowhere else on screen (session notes, search and done lines don't use them), so nothing else changed.
  - Triage dot column: the triage list sizes its own column (--dot-col-triage, setTriageDotColumn()) to the largest dot in the list plus GLOW each side, recounted on every render. Emerging Themes 30px, Omitted by AI 36px, against 52px map-wide. Cluster cards, search and the banner keep the wide column.
  - Dimmed dots: one token, --dot-dim, 0.20 in dark and 0.28 in light (both were 0.09). Hover, focus and click unchanged. Checked in both modes with a surface selected, one cluster selected, and triage after a promote: the lit dots lead in every state, nothing muddy. Closest call: triage in light, where the lit dot is the smallest on the map.
  - Checks: summary string, Correlated pill and the triage column check (now scoped to the triage list) fixed; no new assertions. All pass, positions and the recommendation IDENTICAL. styles.css v63, app.js v77.
- **Next:** Click through the live URL after the push; then wait for the next round.
- **Screenshots ready for the deck:** YES, all current, 2x, both modes. Replaced this round (light and dark, dark adds -dark before the width):
  - Signals open: docs/shots/ai-matched-1440.png, docs/shots/joined-card-1440.png, docs/shots/panel-signals-ai-matched-1440.png
  - Triage column: docs/shots/panel-triage-emerging-1440.png, docs/shots/panel-triage-theme-promoted-1440.png
  - Dimmed dots (these also pick up the triage column and signals where shown): docs/shots/card-recommended-1440.png, docs/shots/card-direct-pick-1440.png, docs/shots/surface-see-all-1440.png, docs/shots/score-sources-1440.png, docs/shots/meter-info-1440.png, docs/shots/card-effort-meter-1440.png, docs/shots/triage-emerging-themes-1440.png, docs/shots/triage-theme-promoted-1440.png, docs/shots/triage-omitted-1440.png, docs/shots/triage-overruled-1440.png
  - Unchanged and current: default-recommendation-1440, search-1440, page-bottom-1440, default-390, score-sources-390, panel-card-speaker-labels, panel-card-crm-sync, panel-card-recommended.
  - Triage column, reshot after approval: docs/shots/triage-emerging-themes-390.png, docs/shots/triage-omitted-390.png, docs/shots/panel-triage-omitted-near-miss-1440.png, each in both modes.
- **Waiting on Bernardo:** no
- **Blocked:** no
- **Hours this phase (Code lane):** 12.48 (see build-log.md)
