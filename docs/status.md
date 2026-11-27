# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-27 12:04 ET
- **Now:** Five rounds committed locally, not pushed, held for Bernardo's review on localhost: the hero impact card (edd6754), the borders (975e927), the AI-matched relabel (a11ff49), its correction (5ee53fd) and the Prospects Asking removal (this commit).
- **Done:**
  - Hero impact card: Potential Impact large on the card's only gradient bar; "How This Was Scored" always open, six gray meters; Mission Fit reads just the score.
  - Borders: banner in the recommendation's surface color, green the title's alone, recommendation card eyebrow only, selected card bordered in its surface color.
  - Customer Signal Sources, corrected: no person grouped the starting clusters; they're Claude's first grouping. Summary "12 Accounts: 5 in the Starting Cluster, 7 Matched In" (", 1 Added by You" after an overrule). Sections: Starting Cluster (its accounts' stories), Matched In (one sentence on the two passes; rows lead with "Second Read: Same Request." and its reason, then the new accounts' quotes, then "First-Pass Match Score 6.7" last), Added by You (only when there is one). Each account counts and shows once, under the first way it got there (Brightline stays in SSO's Starting Cluster). "hand-grouped" replaced with "starting clusters (Claude's first grouping)" in recluster.py (comment and report text, no rerun), pipeline/out/report.md, pipeline/README.md, README.md, CLAUDE.md. Checks: no chip twice, parts add up to Accounts Asking before and after three overrules and their Undo, second read before the score, no "hand" in the section's own words, no "Grouped by Hand" or "by a Person" anywhere in the UI at every state-walk step. All checks pass, positions and the recommendation IDENTICAL. styles.css v55, app.js v61.
  - Prospects Asking meter removed: Accounts Asking already shows the split, live through overrules and Undo. The prospects bar stays in the data as an impact input, skipped at render. Five meters: Mission Fit, Engineering Effort, Accounts Asking, Severity, Recency (effort kept under Mission Fit with no divider, Bernardo's earlier call; the prompt asked for the divider version, flagged for him). Accounts Asking info adds "Prospects count a little extra, because a request can decide a deal." Checks pass, positions IDENTICAL. app.js v62.
- **Next:** On Bernardo's OK, one push and the reshoot: the dark 1440 deck set plus the Speaker Labels and CRM sync cards.
- **Screenshots ready for the deck:** NO, out of date. Every shot with a cluster card, the banner or the open signals shows the old look. Reshoot after approval.
- **Waiting on Bernardo:** yes, review the card, borders and Customer Signal Sources on localhost before push
- **Blocked:** no
- **Hours this phase (Code lane):** 10.34 (see build-log.md)
