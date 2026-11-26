# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-26 13:42 ET
- **Now:** UI reapproved by Bernardo. Round committed locally, not pushed: Bernardo said to push only when he says so
- **Done:** Light / dark switch replaced with Bernardo's Figma (frames Light 1:100 and Dark 1:102): the SVG verbatim at 34 by 19, 1px #959595 pill (--switch, both modes), filled moon in light, outlined moon in dark, 44 by 44 hit area, flush and level, the same box in both modes. On top of the Figma, per Bernardo: the track fills with --raised like the side panel's close button, and the moon slides to the other end on the panel's pace and curve (--panel-ease, .35s), crossfading filled to outlined; reduced motion swaps in place. The recommendation's green border is the title green rgb(29, 158, 117) in light mode too (the darker light override is gone). The switch now clears the title at 360. Checks: the switch is the Figma SVG (viewBox, rect, both paths exact), one moon per mode, same box, hit area, panel timing, track = close button fill, banner border = title green in both modes. All checks pass, positions and the recommendation IDENTICAL. Deck set reshot in both themes (38 shots, no page errors); tools/deck_shots.py now shoots light and dark. styles.css v51, app.js v57
- **Next:** Push when Bernardo says so, then click through the live URL (once the Vercel project is found)
- **Screenshots ready for the deck:** YES, all current as of this commit, in docs/shots/. Every shot exists in light (plain name) and dark (-dark before the width, e.g. `default-recommendation-dark-1440.png`):
  - `default-recommendation-1440.png`: first load, banner and the recommendation's halo
  - `default-390.png`: first load on a phone, full page
  - `card-recommended-1440.png`: the recommendation selected, its card with the green border and eyebrow
  - `card-direct-pick-1440.png`: a dot clicked directly, one card, one lit dot, See All
  - `surface-see-all-1440.png`: after See All, the surface lit, its pill filled, the rest of the surface below
  - `score-sources-1440.png`, `score-sources-390.png`: Potential Impact, summary and the six meters
  - `meter-info-1440.png`: the Mission Fit info tip open, spanning the meter
  - `card-effort-meter-1440.png`: Two-Way CRM Sync's card, Engineering Effort reading 7.0
  - `ai-matched-1440.png`: Customer Signal Sources open with the AI-matched records, highest confidence first
  - `search-1440.png`: search for "export" across every surface
  - `triage-emerging-themes-1440.png`, `triage-emerging-themes-390.png`: Triage on Emerging Themes
  - `triage-theme-promoted-1440.png`: a theme promoted to the map, its done line
  - `triage-omitted-1440.png`, `triage-omitted-390.png`: Omitted by AI, Overrule: Add to Cluster in the target's surface
  - `triage-overruled-1440.png`: an omitted request overruled into its cluster, done line and Undo
  - `joined-card-1440.png`: the cluster after the overrule, with the joined signal
  - `page-bottom-1440.png`: footer note and copyright
- **Waiting on Bernardo:** yes: the go-ahead to push this round (it deploys), and the live URL (no Vercel project for this repo in bernardo-designs-projects)
- **Blocked:** no
- **Hours this phase (Code lane):** 8.40 (see build-log.md)
