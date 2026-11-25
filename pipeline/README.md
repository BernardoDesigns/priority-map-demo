# Pipeline

How the map's data is made. Run from the repo root:

```
pip install fastembed scikit-learn numpy
python3 pipeline/recluster.py
```

| File | Role |
|---|---|
| `seed_clusters.json` | The 11 hand-grouped clusters (47 records): titles, surface, effort, urgent flag |
| `recluster.py` | Embed, score confidence, apply review, triage, impact formula, write `data/` |
| `prompts/review.md` | The "is this the same request?" prompt for the review step |
| `review_decisions.json` | Review output: same / different / unsure, with a reason, per feedback subject |
| `prompts/summarize.md` | The "why this matters" prompt |
| `summaries.json` | Summary output. Counts are checked against the data on every run |
| `prompts/mission_fit.md` | The "how well does this fit Atrium's mission?" prompt, scored against `data/company.json` |
| `mission_fit.json` | Mission fit output: 0 to 10, the pillar it serves, a one-line reason, for every cluster and emerging theme. The run stops if anything is missing |
| `out/report.md` | What changed on the last run |

Confidence is relative: 1.0 means a request fits a cluster as well as a typical
item already in it. Lines: 0.75 (model is confident), 0.45 (model has no real
opinion below this). A confident score never joins a cluster on its own. Only a
"same" review does.

Impact (0 to 10) = 55% mission fit + 45% demand. Demand is accounts x prospect
weight x severity x recency, as a share of the most-asked-for item. The weights
live in `data/company.json`, owned by leadership.
