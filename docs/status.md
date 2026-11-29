# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-29 11:33 ET
- **Now:** "Matrix" is "Map" everywhere a person reads it: the title (h1 and browser tab, "Priority Map" in the title green) and the footer note ("The analysis behind the map was done with Claude Opus 5.5.").
- **Done:**
  - index.html: title and footer note. app.js and styles.css: comments only (styles.css v65, app.js v78). CLAUDE.md: title, footer and every prose mention.
  - Left as is on purpose: the `.matrix-wrap` / `.matrix-toolbar` / `.matrix-inner` class names (a code rename, not copy), the check scripts in tools/, and past rows in build-log.md (history).
  - Checks skipped this round (Bernardo's call): copy and comments only, no positions or ranking touched.
  - Reshot the full deck set with tools/deck_shots.py, both modes, no page errors.
- **Next:** Wait for the next round. Pushed (0633e6d, 6219923) and live: https://priority-map-demo.vercel.app/ serves the new title, footer, styles.css v65 and app.js v78.
- **Screenshots ready for the deck:** YES, all current, 2x, both modes (dark adds -dark before the width). Replaced this round: docs/shots/default-recommendation-1440.png, card-recommended-1440.png, card-direct-pick-1440.png, surface-see-all-1440.png, score-sources-1440.png, meter-info-1440.png, card-effort-meter-1440.png, ai-matched-1440.png, search-1440.png, triage-emerging-themes-1440.png, triage-theme-promoted-1440.png, triage-omitted-1440.png, triage-overruled-1440.png, joined-card-1440.png, page-bottom-1440.png, default-390.png. Unchanged and current (no title or footer in frame): score-sources-390, triage-emerging-themes-390, triage-omitted-390, and every panel-* shot. panel-effort-meters isn't produced (the CRM card fits the panel, so the section can't scroll to the top), same as before.
- **Waiting on Bernardo:** no
- **Blocked:** no
- **Hours this phase (Code lane):** 12.48 (see build-log.md; this round and the last not logged, no start time taken)
