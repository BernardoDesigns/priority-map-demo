# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-26 13:11 ET
- **Now:** Light / dark switch built, waiting on Bernardo's look before the deck reshoot
- **Done:** Light / dark switch in the title row, flush with the banner's right edge: a 56 by 31 outline pill with a crescent moon in the text color, moon left in light mode and right in dark, sliding .25s on the panel's curve. role="switch", aria-checked, Space and Enter. First visit follows the system; a click saves the choice (blocked storage still switches for the session); the mode is set before first paint, so no flash. Light tokens moved from the media query to [data-theme="light"]. Checked at 1440 (panel open and closed), 1280 and 1024 with the panel, 768 and 390; both themes reviewed. New check: switch size, place, moon side, aria, saved choice. All checks pass, positions and the recommendation IDENTICAL. app.js v57, styles.css v46. Before that: meter info copy no longer names the weights (Mission Fit "the biggest input to impact", Accounts "the other input to impact", prospects "raise demand a little"; check added). CLAUDE.md: "Push freely" replaced by "Pushes deploy" (batch a round, push once after checks, click through the live URL, never vercel deploy); git push origin main removed from .claude/settings.json, so every deploy asks first. Full deck set reshot into docs/shots/ with tools/deck_shots.py (19 shots, no page errors); four shots of states that no longer exist removed. All checks pass, positions and the recommendation IDENTICAL. app.js v56, styles.css v45
- **Next:** Reshoot the deck set (tools/deck_shots.py) once Bernardo OKs the switch; click through the live URL once the Vercel project is found
- **Screenshots ready for the deck:** NO, OUT OF DATE: every shot predates the light / dark switch in the title row. Reshoot is one command once Bernardo OKs the switch. The set, in docs/shots/:
  - `default-recommendation-1440.png`: first load, banner and the recommendation's halo
  - `default-390.png`: first load on a phone, full page
  - `card-recommended-1440.png`: the recommendation selected, its card with the green border and eyebrow
  - `card-direct-pick-1440.png`: a dot clicked directly, one card, one lit dot, See All Capture (2)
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
  - Removed (no longer a state): triage-needs-human-1440.png, triage-needs-human-390.png, triage-other-1440.png, triage-accepted-1440.png. effort-confidence-hover-1440.png is replaced by card-effort-meter-1440.png. If the deck lane lists any of these, swap them
- **Waiting on Bernardo:** yes: a look at the switch (then the deck reshoot), whether 360px phones matter (the switch overlaps the title by 10px there; 390 and up are clear), and the live URL (no Vercel project for this repo in bernardo-designs-projects)
- **Blocked:** no
- **Hours this phase (Code lane):** 7.98 (see build-log.md)
