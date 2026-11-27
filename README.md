# Product Development Priority Map

A roadmap tool that turns raw customer feedback into one map a whole team can argue from. It groups related requests into opportunities, scores each one on impact and effort, and plots them so the best trades are obvious at a glance. Impact weighs two things: how many customers are asking, and how well the opportunity fits the company's mission. Every score shows what it's made of, and there's no override: disagreement belongs in the room, not in a button.

The sample dataset is synthetic, built for Atrium, a fictional company: the meeting record for regulated enterprises. Its mission is to make every important conversation a record your company can trust, govern and act on. Five product surfaces: Capture, Recall, Brief, Connect and Admin. The full profile (customer, pillars, what's not its focus) is in `data/company.json`.

---

## Reading the map

| Signal | Meaning |
|---|---|
| **Position** | The ranking. Up = more impact, right = more effort. The top-left "sweet spot" (lightly tinted) is where the best trades live |
| **Color** | The product surface the opportunity belongs to |
| **Size** | How many unique accounts are asking for it |
| **Green banner** | The recommended priority: the best impact for the effort. There's no override in the tool |

Dots carry no numbers, because position already does the ranking. Names show on hover and in the card. Each card ends with an Engineering Effort meter: engineering's score out of 10. Every score and confidence on screen reads out of 10 with one decimal.

**On first load** nothing is open, selected or filtered: the whole map is lit. The banner names the recommended priority and why, and its dot wears the same halo as its dot on the matrix. Clicking the banner, or its dot on the matrix, opens its card. Closing the panel comes back to this state.

**The banner stays on the recommendation.** It stays at full strength whatever is selected, and clicking it brings the recommendation back.

---

## How it works

Feedback flows through six steps. Each one drives a specific part of the interface.

| Step | What happens | What it drives on screen |
|---|---|---|
| **1. Ingest** | Feedback records arrive tagged by surface, with account, priority, date, description and benefit | Surface filter pills |
| **2. Embed** | Each request (subject, description, benefit) is turned into a vector with a small local model (MiniLM), so requests that mean the same thing sit close together even when worded differently | (behind the scenes) |
| **3. Match + confidence** | Each unclustered request is scored against every cluster in its surface. Confidence is relative: 1.0 means it fits as well as a typical item already in that cluster | The triage queue |
| **4. Review** | Every match the model proposes gets a second read: same request, different request, or unsure. A confident score alone never puts anything on the map | Which records join a cluster, and the "AI-matched" marker |
| **5. Score** | Impact (0 to 10) = **55% mission fit + 45% demand**. Mission fit is scored against the company profile, with a one-line reason. Demand = unique accounts × prospect weight × severity × recency. Effort is sized from similar shipped work, adjusted for known risks and confirmed by the engineer who owns the surface (`docs/effort-model.md`). It's a design shown with synthetic data: no tracker integration is built | Dot position and size, and the Effort Confidence line on hover |
| **6. Summarize** | Each cluster gets a short "why this matters" written from its own records. Every count it states is checked against the data | Cluster cards and the banner |

### Mission fit

Leadership writes the company profile (`data/company.json`): mission, primary customer, three pillars and what's not the company's focus. It also owns the weighting. The AI applies the profile to every cluster and emerging theme, giving a fit score from 0 to 10, the pillar it serves and a one-line reason (`pipeline/prompts/mission_fit.md`). Fit is the biggest single input to impact, so a request many customers want but that pulls the product off course drops down the map, and a smaller ask that sits squarely on the mission rises.

For Atrium, the pillars are:

1. **A record you can defend:** accurate, attributed and complete.
2. **Governed by default:** identity, access, retention and audit a regulated buyer can approve.
3. **Decisions that turn into owned work:** clear decisions and named owners.

### Confidence lines

- **0.75 and up:** the model is confident. Still not enough on its own. In the sample data the model proposed 28 confident matches, and review judged 6 of them to be the same request. The rest shared vocabulary, not intent.
- **0.45 to 0.75:** the model is guessing.
- **Below 0.45:** no real opinion. These are checked for emerging themes instead.

### The recommendation

1. The best impact for the effort wins: the highest impact-to-effort ratio on the map.
2. An exact tie goes to the higher impact, then to more accounts asking.

There's no override in the tool. Disagreement between functions belongs in the horse-trading room. The tool doesn't replace judgment. It gives the room one map to argue from.

### Feedback that isn't on the map yet

Lives in `data/triage.json`, sorted by what it needs:

| Group | What's in it |
|---|---|
| **Emerging themes** | Three or more accounts asking for the same thing that no cluster covers yet. First, because it's the discovery: 17 themes nobody had named |
| **Omitted by AI** | The AI matched it to a cluster, and its reviewer either called it a different request or wasn't sure. Either way it stays off the map, with the reason. 13 requests (31 records). A person can overrule any of them |

Records asking the same thing are one card, so overruling covers every account behind it. The toolbar counts the themes still open. The 51 single requests are held until more accounts ask, and stay searchable.

A promoted theme lands on the map as a normal cluster: it keeps the impact the pipeline gave it, and its effort is the average for its surface until engineering estimates it. A single request can be promoted by hand from search. It lands dashed and tagged "estimated, needs review", with placeholder scores, until someone confirms real numbers.

---

## Project structure

```
index.html, styles.css, app.js   The app. Plain HTML, CSS and JS, no build step
data/
  feedback_records.json          Raw feedback (sample data)
  company.json                   Company profile: mission, customer, pillars, weighting (owned by leadership)
  priority_clusters.json         Clusters with scores, inputs, matches, overrides (generated)
  triage.json                    Feedback not yet on the map, grouped (generated)
pipeline/
  recluster.py                   Steps 2 to 6
  seed_clusters.json             Starting clusters (Claude's first grouping): titles, surface, effort, overrides
  review_decisions.json          Output of the review step
  summaries.json                 Output of the summary step
  mission_fit.json               Mission fit per cluster and theme: score, pillar, reason
  prompts/                       The review, summary and mission fit prompts
  out/report.md                  What changed on the last run
tools/                           Headless layout checks (no dev server needed)
docs/                            Specs and the build log
```

## Regenerating the data

```
pip install fastembed scikit-learn numpy
python3 pipeline/recluster.py
```

Don't hand-edit `data/priority_clusters.json` or `data/triage.json`. Change the inputs in `pipeline/` and rerun. The run fails if a summary states a count the data doesn't support.

## Checks

```
pip install playwright && python3 -m playwright install chromium
python3 -I tools/check_layout.py . /tmp/shots
python3 -I tools/check_states.py . /tmp/shots
python3 -I tools/check_width.py .
```

They load the site straight from disk and verify that dots never overlap, that no dot state (hovered, selected, its ring or its label) crosses the chart border at any width, that the banner stays on the recommendation at full strength, and that phones don't scroll sideways. See `tools/README.md` for the pass bar.

## Deploying

Connected to Vercel through Git: pushing to `main` deploys. `tools/`, `pipeline/`, `docs/` and `CLAUDE.md` are excluded from the deployed site (`.vercelignore`).
