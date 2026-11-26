# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-26 07:53 ET
- **Now:** Idle, waiting for the next round
- **Done:** AI-matched records in Customer Signal Sources are sorted by the model's confidence, highest first; ties go to more accounts, then the title, never data order or IDs. Sorted once at render in buildAIMatchesHTML(), display only, no data or pipeline change. New check: every cluster card's AI-matched list is in that order (the old order failed it, e.g. Action Items ran 0.56, 0.67, 0.84). Note: an overrule adds records to the cluster's signals, not to the AI-matched list, so nothing from an overrule appears there. Before that: meter info icons, even spacing, Prospects Asking (74eb4b0). Dot positions and the recommendation identical. app.js v43
- **Next:** Next round from Bernardo; full screenshot reshoot once the UI is approved
- **Screenshots ready for the deck:** NONE to place. Every shot in docs/shots/ is OUT OF DATE (triage, first load, recommendation, banner and card dots, recommended card, PM Priority removed, bars, prospects bar, meter info icons, effort meter, ring, halo, cards, labels, hover label, title, footer have changed; the mission panel shots are deleted). The full set gets reshot once, when Bernardo approves the UI. Reshoot list: add card-effort-meter-1440.png (CRM sync's card, showing "7/10 · Medium Confidence") in place of effort-confidence-hover-1440.png, which is no longer a state. effort-confidence-hover-1440.png isn't listed anywhere in this repo, so if it's on the deck lane's list, swap it there
- **Waiting on Bernardo:** no
- **Blocked:** no
- **Hours this phase (Code lane):** 4.23 (see build-log.md)
