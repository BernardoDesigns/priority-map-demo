# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-25 12:03 ET
- **Now:** idle. Effort model and the Effort Confidence hover line are in, waiting for the next round
- **Done:** effort model: estimates, effort.py, effort_model on all 11 clusters (scores, positions and recommendation unchanged), hover line, docs; checks pass
- **Next:** next round of UI feedback; the full screenshot reshoot once Bernardo approves the UI. Approved reshoot list: the existing docs/shots/ set, plus effort-confidence-hover-1440.png (CRM sync hovered, showing "Effort Confidence: 0.65 · Medium"), for slide 12
- **Screenshots ready for the deck:** NONE to place. Every shot in docs/shots/ is OUT OF DATE (recommendation, banner, PM Priority removed, bars, ring, cards, labels, hover label, title and footer have changed). The full set gets reshot once, when Bernardo approves the UI
- **Waiting on Bernardo:** yes, not blocking: some shipped epics in docs/effort-model.md are also open requests in the feedback. All three SSO ones collide (SCIM user provisioning vs Bulk user provisioning, Admin activity log vs Audit log of admin actions, Data residency controls vs Data residency options), plus Task export to Asana and Jira vs Sync action items to our task tracker, and Noise suppression for room mics vs Reduce background noise from open offices. Rename them in the spec before the deck and words lanes use them, or keep? The app uses the spec as written
- **Blocked:** no
- **Hours this phase (Code lane):** 1.16 total, 0.89 in Claude Code today (see build-log.md)
