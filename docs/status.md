# Code lane status

Overwritten by the code lane after every commit. Read by the hourly foreman (runs at :23).

- **Updated:** 2026-11-26 08:40 ET
- **Now:** Idle, waiting for the next round
- **Done:** One number format. Every score and confidence on screen reads out of 10 with one decimal: model confidence "8.4 · Model Is Confident" on AI-matched records, omitted cards and search; scores as before. One formatter, formatScore(value, scale), prints every number; no other toFixed in app.js. Confidences stay 0 to 1 in data, pipeline and thresholds; AI-matched sort uses the raw value. Per Bernardo, the Engineering Effort meter now shows only the score ("3.0"); the effort confidence is for the deck Q&A, so the effort info text lost its sentence about confidence. Dot positions, the recommendation and the AI-matched order verified identical. New check: nothing on any card, triage card or search result prints 0.xx or "/10" (fails on the previous code). app.js v46
- **Next:** Next round from Bernardo; full screenshot reshoot once the UI is approved
- **Screenshots ready for the deck:** NONE to place. Every shot in docs/shots/ is OUT OF DATE (triage, first load, recommendation, banner and card dots, recommended card, PM Priority removed, bars, prospects bar, meter info icons, effort meter, ring, halo, cards, labels, hover label, title, footer have changed; the mission panel shots are deleted). The full set gets reshot once, when Bernardo approves the UI. Reshoot list: add card-effort-meter-1440.png (CRM sync's card, its Engineering Effort meter reading "7.0") in place of effort-confidence-hover-1440.png, which is no longer a state. effort-confidence-hover-1440.png isn't listed anywhere in this repo, so if it's on the deck lane's list, swap it there
- **Waiting on Bernardo:** no
- **Blocked:** no
- **Hours this phase (Code lane):** 4.90 (see build-log.md)
