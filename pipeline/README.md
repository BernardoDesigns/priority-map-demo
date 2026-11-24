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
| `out/report.md` | What changed on the last run |

Confidence is relative: 1.0 means a request fits a cluster as well as a typical
item already in it. Lines: 0.75 (model is confident), 0.45 (model has no real
opinion below this). A confident score never joins a cluster on its own. Only a
"same" review does.
