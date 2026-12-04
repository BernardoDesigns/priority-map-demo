# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-12-04 12:05 ET
- **Now:** Fix for the Correlated pill's info icon on phones. On branch `fix-correlated-info-mobile`, PR open, not on main.
- **Done:**
  - On phones a two-line Correlated title squashed the "i" to about 8px wide (an oval) and floated it below the pill's middle. It now never shrinks (`flex-shrink: 0`, a true 12 by 12 circle) and sits level with the pill's middle however the title wraps. styles.css v69. Measured at 375, 390, 402 and 1440, light and dark: 12 by 12, centered on the pill within half a pixel; desktop unchanged.
  - Mission fit counts once (PR 1) is merged.
- **Next:** Bernardo merges the fix (a push to main deploys). Then: update the states check's summary-line assertions to the Dec 1 wording, and reshoot deck shots showing an open Customer Signal Sources once approved.
- **Screenshots ready for the deck:** PARTLY. Shots with Customer Signal Sources open show the old summary line and no Correlated info icon, and docs/shots/page-bottom-1440.png (light and dark) is missing the copyright line. Reshoot when Bernardo approves.
- **Waiting on Bernardo:** yes, review and merge the fix-correlated-info-mobile PR.
- **Blocked:** no
- **Hours this phase (Code lane):** 13.10
