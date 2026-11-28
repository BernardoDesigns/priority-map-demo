# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-27 20:02 ET
- **Now:** Crit round done, nine fixes, one commit each, all local, not pushed. Waiting on Bernardo's review on localhost. The favicon (22eef9d) is also still unpushed.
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
- **Next:** On Bernardo's OK, reshoot the affected deck shots and push once.
- **Screenshots ready for the deck:** NO, out of date. Every panel shot (panel-*, card-*, score-sources, ai-matched, search, triage-*, joined-card, meter-info) and the light mode page shots (pill colors) are out of date. Paths unchanged in docs/shots/; reshoot after approval.
- **Waiting on Bernardo:** yes, review the crit round on localhost
- **Blocked:** no
- **Hours this phase (Code lane):** 11.88 (see build-log.md)
