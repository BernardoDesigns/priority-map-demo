# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-27 20:05 ET
- **Now:** Crit round approved. Deck set reshot in both modes (49 shots changed) and pushed with the round and the favicon.
- **Done:**
  - Omitted cards: "How Similar It Looked: 9.8" (number only, no confidence word), above "Why the AI Left It Out". Search results match.
  - Customer Signal Sources: one account per line; accounts sharing a quote share one line. Triage theme cards too.
  - "Search Issues" is "Search Clusters and Requests" (search panel title). The phone toolbar field says "Search": the long label needs 221px and has 206px at 390.
  - Light mode pills: unfilled surface pills (filters, Promote, Overrule) use a darker ink of the same hue, 4.6:1 on the chart card. Before: Capture 3.17, Recall 4.10, Brief 4.04, Connect 2.88, Admin 2.83. After: 4.60, 4.63, 4.63, 4.61, 4.62.
  - No "pillar" in mission fit reasons: three reworded in pipeline/mission_fit.json and both data files, no rerun, no score change. Rule added to pipeline/prompts/mission_fit.md. Mission Fit info tip drops "and its three pillars".
  - Count meter tips end "The bar is full for the most on the map."
  - Mono labels lose their underline; underlined mono text is only a link or action.
  - Direct pick header: "1 of 3 Clusters", or "1 Cluster". Then, per Bernardo, the surface list and in-surface views say "3 Clusters" too (app.js v75).
  - Triage theme cards: Mission Fit is the gray meter with its info icon.
  - Checks: two assertions added (no "pillar", no "Search Issues" in the UI at every state-walk step), three pill-color assertions moved to computed styles. All pass, positions and the recommendation IDENTICAL. styles.css v59, app.js v74.
- **Next:** Click through the live URL after the push; then wait for the next round.
- **Screenshots ready for the deck:** YES, all current, 2x, both modes. Light names are plain; dark adds -dark before the width. Same paths as before:
  - Page, 1440 x 900: docs/shots/default-recommendation-1440.png, docs/shots/card-recommended-1440.png, docs/shots/card-direct-pick-1440.png, docs/shots/surface-see-all-1440.png, docs/shots/score-sources-1440.png, docs/shots/meter-info-1440.png, docs/shots/card-effort-meter-1440.png, docs/shots/ai-matched-1440.png, docs/shots/search-1440.png, docs/shots/triage-emerging-themes-1440.png, docs/shots/triage-theme-promoted-1440.png, docs/shots/triage-omitted-1440.png, docs/shots/triage-overruled-1440.png, docs/shots/joined-card-1440.png, docs/shots/page-bottom-1440.png
  - Phone, 390: docs/shots/default-390.png, docs/shots/score-sources-390.png, docs/shots/triage-emerging-themes-390.png, docs/shots/triage-omitted-390.png
  - Panel only, 1440 x 1080: docs/shots/panel-card-speaker-labels-1440.png, docs/shots/panel-card-crm-sync-1440.png, docs/shots/panel-card-recommended-1440.png, docs/shots/panel-signals-ai-matched-1440.png, docs/shots/panel-triage-omitted-near-miss-1440.png, docs/shots/panel-triage-emerging-1440.png, docs/shots/panel-triage-theme-promoted-1440.png
  - Not shot: panel-effort-meters (the CRM card fits the panel; panel-card-crm-sync shows the same meters).
- **Waiting on Bernardo:** no
- **Blocked:** no
- **Hours this phase (Code lane):** 11.92 (see build-log.md)
