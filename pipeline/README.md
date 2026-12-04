# Pipeline

How the map's data is made. Run from the repo root:

```
pip install fastembed scikit-learn numpy
python3 pipeline/recluster.py
```

To redo only the effort model (plain Python, nothing to install):

```
python3 pipeline/effort.py
```

| File | Role |
|---|---|
| `seed_clusters.json` | The 11 starting clusters (Claude's first grouping, 47 records): titles, surface, effort, urgent flag |
| `recluster.py` | Embed, score confidence, apply review, triage, impact formula, write `data/` |
| `prompts/review.md` | The Clerk's first question, "is this the same request?" Judged on the ask alone, never on mission fit |
| `review_decisions.json` | Review output: same / different / unsure, with a reason, per feedback subject |
| `prompts/summarize.md` | The "why this matters" prompt |
| `summaries.json` | Summary output. Counts are checked against the data on every run |
| `prompts/mission_fit.md` | The Clerk's second question, "how well does this fit Atrium's mission?", scored against `data/company.json`. It only feeds impact |
| `mission_fit.json` | Mission fit output: 0 to 10, the pillar it serves, a one-line reason, for every cluster and emerging theme. The run stops if anything is missing |
| `effort_estimates.json` | Engineering's effort input: similar shipped work with actual weeks, risk flags, sign-offs, team pace. All fictional |
| `effort.py` | Writes `effort_model` onto each cluster. Stops, writing nothing, if a computed score differs from `effort_score` |
| `out/report.md` | What changed on the last run |

Confidence is relative: 1.0 means a request fits a cluster as well as a typical
item already in it. Lines: 0.75 (model is confident), 0.45 (model has no real
opinion below this). A confident score never joins a cluster on its own. Only a
"same" review does.

Mission fit counts once. It feeds impact and never decides whether a request
joins a cluster, so an off-mission request that asks for the same thing is still
counted, and its cluster just sits lower.

Impact (0 to 10) = 55% mission fit + 45% demand. Demand is accounts x prospect
weight x severity x recency, as a share of the most-asked-for item. The weights
live in `data/company.json`, owned by leadership.

Effort (0 to 10) is sized from what the team has shipped, adjusted for known
risks and confirmed by the engineer who owns the surface (`docs/effort-model.md`).
It's a design shown with synthetic data: the input is shaped like what a Jira or
Linear export would return, and no tracker integration is built. `effort.py` never
writes `effort_score`. `recluster.py` carries `effort_model` through by running the
same step before it writes anything, so a re-cluster can't silently drop it.
