# Product Development Priority Map

A roadmap tool that turns raw customer feedback into one map a whole team can argue from. It groups related requests into clusters, scores each one on impact and effort, and plots them so the best trades are obvious at a glance. Impact weighs two things: how well a cluster fits the company's mission, and how many customers are asking. Every score shows its work, and there's no override: disagreement belongs in the room, not in a button. The goal is simple. The best-evidenced argument should win, not the loudest voice.

**Live demo:** https://prioritymap.bellwetherdesigns.io/

The sample dataset is synthetic, built for Atrium, a fictional company: the meeting notes platform for regulated enterprises. The original tool was built for a real company's roadmap process and is under NDA, so Atrium stands in. Its profile was written first (mission, customers, surfaces), then one Claude prompt rewrote the original feedback as Atrium's: same fields and themes, new names, nothing proprietary. No hand edits and no planted test cases. The full profile is in `data/company.json`.

Atrium has five product surfaces, one color each: Capture, Recall, Brief, Connect and Admin.

---

## How it's composed

Three inputs feed the map. Each one is owned by a person, and the AI does a specific job with each.

| Input | What it is | Source | What the AI does | Who owns it |
|---|---|---|---|---|
| **Customer Feedback** | Every request, tagged by surface and kept in the customer's words. 197 records | Notion, through MCP, in the original | Groups and matches them | The product team |
| **Company Profile and Mission** | What the company is trying to be, and what isn't its focus. Three pillars | One written profile (`data/company.json`) | Scores mission fit, with a reason | Leadership |
| **Engineering Effort** | How much work each cluster is, graded from similar shipped work. 0 to 10 | Linear, through MCP, in the original | Proposes a baseline | Engineering |

MCP is a standard way for Claude to read a tool directly. No export step, so the data stays as current as the tracker. This rebuild uses synthetic Atrium data in the same shape, and no tracker is connected.

### Three AI steps build the map

1. **Claude's first grouping.** Claude grouped 47 of the 197 records into 11 starting clusters and plotted them (`pipeline/seed_clusters.json`). No person grouped them.
2. **The Sorter.** A small similarity model (MiniLM, run locally) scores how alike the wording of the other 150 records is to each cluster in its surface. It's fast, and it only compares wording. Confidence is relative to each cluster's own members.
3. **The Clerk.** Claude, with two saved prompts, asking two questions it never mixes:
   - **Does it belong?** (`pipeline/prompts/review.md`) It reads every proposed match and answers: same request, different request, or unsure. Only a "same" joins the map. This call is about the ask alone: a request that's off the mission but asks for the same thing is still "same," so every account asking gets counted.
   - **How much does it matter to us?** (`pipeline/prompts/mission_fit.md`) It scores each finished cluster against the company's mission, 0 to 10 with a reason. That score is the biggest input to impact, so it sets how high the dot sits.

   Mission fit counts in one place only, the score. It never decides membership, so an off-mission request isn't punished twice (kept out of the cluster and then scored low). It's still counted, and its cluster sits lower on the map.

The score gets a match considered. The second read decides. In the sample data the Sorter was confident about 28 records, and the Clerk agreed on 6 and called the other 22 a different request. It cuts the other way too: 11 more records joined because the Clerk said "same" where the Sorter wasn't sure. 17 records joined in all (7 distinct requests), and 64 of the 197 records are on the map.

After that, each cluster gets a short "why this matters" written from its own records (`pipeline/prompts/summarize.md`). Every count it states is checked against the data, and summaries never mention effort.

### Who decides what

- **Claude built the starting map.**
- **After that, the AI adds evidence or keeps things off.** When the second read says "same," a request joins a cluster that's already on the map: the dot gets more accounts behind it. That's how Action items went from 5 accounts to 12. When it says "different" or "unsure," the request stays off, with a reason and one click to overrule.
- **Only a person adds a new priority.** The AI found 17 themes nobody had named. None is on the map until someone clicks Promote to the Map.

Adding a request changes how strong a priority looks. Adding a dot changes what the room is choosing between. Nobody works a queue: a person promotes a theme or overrules a call when they choose to.

---

## Reading the map

| Signal | Meaning |
|---|---|
| **Position** | The ranking. Up = more impact, right = more effort. Sweet Spot (top left) is where the best trades live |
| **Color** | The product surface the cluster belongs to |
| **Size** | How many unique accounts are asking for it |
| **Halo** | The recommended priority. The banner above the map names it, and its dot wears the same halo |
| **Ring** | The selected cluster |

Dots carry no numbers, because position already does the ranking. Names show on hover and in the card. Every score on screen reads out of 10 with one decimal.

**On first load** nothing is open, selected or filtered: the whole map is lit. Clicking the banner, or the recommendation's dot, opens its card. Closing the panel comes back to this state. **The banner stays on the recommendation:** it never dims, never follows selection and always brings the recommendation back.

### What's on a cluster card

Every score shows its work. Read the card top to bottom:

1. **The paragraph.** The cluster's summary, with customer names kept and the mission fit reason as its last sentence.
2. **Potential Impact.** One hot bar, colored cool to hot, with the score out of 10. It's the answer.
3. **How This Was Scored.** Six gray meters, one number each. They're the working, so they stay quiet: one gradient per card.

| Meter | Where it comes from |
|---|---|
| **Mission Fit** | The AI calculates it against the company profile |
| **Engineering Effort** | Engineering. Linear in the original |
| **Customers Asking** | Customer feedback fields. Notion in the original |
| **Prospects Asking** | Customer feedback fields |
| **Severity** | Customer feedback fields |
| **Recency** | Customer feedback fields |

The meters aren't the AI's opinion. Four of them come straight from fields the customer team already fills in: customer name, prospect name, priority and request date. Each meter has an info icon, the one place the UI explains itself, and only on demand.

4. **Customer Signal Sources.** Closed by default. Open, it shows who is asking, in their own words, one account per line. A summary line says how many accounts came in on a second pass ("7 accounts total. 3 added on a second pass."). The original signals are marked **Direct Matches** and the second read's additions are marked **Correlated**, each with its reason. No account appears twice.

---

## How it's scored

The formulas live here and in the deck. The UI uses plain words.

### Potential Impact

```
Impact (0 to 10) = 55% mission fit + 45% demand

Demand = unique accounts × prospect weight × severity × recency,
         as a share of the most-asked-for cluster

Prospect weight = 1 + 0.5 × prospects ÷ accounts
Severity        = the average High / Medium / Low priority of the records
Recency         = how much was asked for in the last 90 days (older requests count less)
```

Prospects count a little extra, because a request can decide a deal. Claude suggested the 55 / 45 split, and leadership owns it.

### Mission fit

Mission fit is the Clerk's second question, and it only ever moves the score, never who's in a cluster. Leadership writes the company profile (`data/company.json`): mission, primary customer, three pillars and what isn't the company's focus. The AI applies it to every cluster and emerging theme, giving a fit score from 0 to 10 and a one-line reason (`pipeline/prompts/mission_fit.md`). Fit is the biggest single input to impact, so a request many customers want that pulls the product off course drops down the map, and a smaller ask that sits squarely on the mission rises.

Atrium's mission is to make every important conversation a record your company can trust, govern and act on. Its pillars:

1. **A record you can defend:** accurate, attributed and complete.
2. **Governed by default:** identity, access, retention and audit a regulated buyer can approve.
3. **Decisions that turn into owned work:** clear decisions and named owners.

What the mission changes, on a selection of clusters:

| Cluster | Fit | Demand only | With mission | Change |
|---|---|---|---|---|
| Action items that assign owners | 9 | 9.5 | 9.5 | same |
| SSO and audit trail | 10 | 8.3 | 9.4 | ▲ 1.1 |
| Speaker labels | 9 | 5.6 | 7.6 | ▲ 2.0 |
| Retention controls | 9 | 3.8 | 6.8 | ▲ 3.0 |
| Granular sharing | 9 | 3.5 | 6.6 | ▲ 3.1 |
| Follow-up email drafts | 5 | 7.7 | 6.4 | ▼ 1.3 |
| Two-way CRM sync | 3 | 6.3 | 4.6 | ▼ 1.7 |
| Calendar auto-join | 2 | 2.8 | 2.4 | ▼ 0.4 |

Mission fit didn't change which cluster leads the map. The middle moved: governance rose, sales and convenience fell. CRM sync had real demand and dropped, because the profile says Atrium isn't trying to become a sales tool.

### Engineering Effort

How effort is graded is in `docs/effort-model.md`. Four steps:

1. **Similar shipped work.** Actual engineer-weeks from the issue tracker, not original estimates. Take the median.
2. **Risk multipliers.** The AI suggests them, the engineer ticks the ones that apply.
3. **The engineer confirms.** Or changes it, with a reason.
4. **A 0 to 10 score, plus a confidence.** Confidence uses the same 7.5 and 4.5 lines as matching.

The AI gathers the evidence and does the math. Engineering owns the number. The card shows the score only; the confidence is for the conversation. `pipeline/effort.py` writes an `effort_model` onto each cluster from `pipeline/effort_estimates.json` and stops if a computed score doesn't match `effort_score`. It's a design shown with synthetic data: in this rebuild no real team sized anything.

### Confidence lines

On screen, confidence reads out of 10. Underneath it's 0 to 1.

- **7.5 and up (0.75):** the model is confident. Still not enough on its own.
- **4.5 to 7.5:** the model is guessing.
- **Below 4.5 (0.45):** no real opinion. These are checked for emerging themes instead.

### The recommendation

1. The best impact for the effort wins: the highest impact-to-effort ratio on the map.
2. An exact tie goes to the higher impact, then to more accounts asking. IDs never break ties.

There's no override in the tool. Disagreement between functions belongs in the horse-trading room. The tool doesn't replace judgment. It gives the room one map to argue from.

---

## Triage: feedback that isn't on the map yet

Lives in `data/triage.json`, in two sections:

| Section | What's in it |
|---|---|
| **Emerging Themes** | Three or more accounts asking for the same thing that no cluster covers yet. First, because it's the discovery: 17 themes nobody had named. Each one has a Promote to the Map button |
| **Omitted by AI** | The AI matched it to a cluster, and the second read called it a different request (10) or wasn't sure (3). Either way it stays off the map, with "Why the AI Left It Out." 13 requests, 31 records. One click to overrule, one to undo |

The near-miss: "Capture In-Room and Remote Attendees Evenly" looked 9.9 similar to Offline Capture, and it's still a different request. It's about audio balance, not connectivity. If confidence had decided, the map would have been confidently wrong and nobody would have known.

Records asking the same thing are one card, so a decision covers every account behind it. The Triage button counts the themes still open. The 51 single requests wait in search until more accounts ask.

A promoted theme lands on the map as a normal cluster: it keeps the impact the pipeline gave it, and its effort is the average for its surface until engineering estimates it. A single request can be promoted by hand from search. It lands dashed and tagged "Estimated, Needs Review," with placeholder scores, until someone confirms real numbers.

---

## Glossary of terms

| Term | Meaning |
|---|---|
| **Cluster** | Feedback records that ask for the same thing, grouped into one request. Each cluster is one dot on the map |
| **Potential Impact** | A cluster's score out of 10: mission fit and customer demand combined. It sets how high the dot sits |
| **Mission Fit** | How well a request fits the company's mission. The AI scores it against the company profile and gives a reason |
| **Engineering Effort** | How much work engineering estimates, graded from similar shipped work. It sets how far right the dot sits |
| **Customers** | Unique customers asking for this. With prospects, they set the size of the dot |
| **Prospects** | Unique accounts, not yet customers, asking for this. They count a little extra, because a request can decide a deal |
| **Severity** | How much it hurts, from each request's High, Medium or Low priority tag, averaged |
| **Recency** | How much of it was asked for in the last 90 days. Older requests count less |
| **Company Profile** | Atrium's mission, primary customer, three pillars and what isn't its focus. Leadership writes it. Mission fit is scored against it |
| **Synthetic Data** | Stand-in records for a fictional company, Atrium. Same fields and themes as the original, which is under NDA |
| **Direct Matches** | A cluster's original signals: the records it started from |
| **Correlated** | Requests the second read added to a cluster, each with its reason |
| **The Sorter** | The similarity model. It scores how alike the wording is, and that's all it does |
| **The Clerk** | Claude, asking two separate questions. Does it belong: is a proposed match the same request, a different one, or unsure. How much does it matter: each finished cluster's mission fit score. Mission fit only moves the score, never membership |
| **Emerging Theme** | Three or more accounts asking for something no cluster covers yet. It goes on the map only when a person promotes it |
| **Omitted by AI** | A request the AI matched and then kept off the map, with its reason. A person can overrule it |

---

## Project structure

```
index.html, styles.css, app.js   The app. Plain HTML, CSS and JS, no build step
data/
  feedback_records.json          Raw feedback (sample data)
  company.json                   Company profile: mission, customer, pillars, weighting (owned by leadership)
  priority_clusters.json         Clusters with scores, inputs, matches and effort model (generated)
  triage.json                    Feedback not yet on the map, grouped (generated)
pipeline/
  recluster.py                   Embed, match, review, score, summarize
  seed_clusters.json             The 11 starting clusters (Claude's first grouping)
  review_decisions.json          Output of the second read
  summaries.json                 Output of the summary step
  mission_fit.json               Mission fit per cluster and theme: score, pillar, reason
  effort.py                      Writes the effort model onto each cluster
  effort_estimates.json          Engineering's input to the effort model
  prompts/                       The review, summary and mission fit prompts
  out/report.md                  What changed on the last run
tools/                           Headless layout checks (no dev server needed)
docs/                            Specs, the effort model, deck screenshots and the build log
```

## Regenerating the data

```
pip install fastembed scikit-learn numpy
python3 pipeline/recluster.py
```

Don't hand-edit `data/priority_clusters.json` or `data/triage.json`. Change the inputs in `pipeline/` and rerun. The run fails if a summary states a count the data doesn't support, or if an effort score doesn't match its model.

## Checks

```
pip install playwright && python3 -m playwright install chromium
tools/run_checks.sh --before    # save the dot-position and recommendation baseline
tools/run_checks.sh             # run every check and compare to the baseline
```

They load the site straight from disk and verify that dots never overlap, that no dot state (hovered, selected, its ring or its label) crosses the chart border or covers a quadrant label at any width, that the banner stays on the recommendation at full strength, and that phones don't scroll sideways. Full logs land in `.checks/`. See `tools/README.md` for the pass bar.

## Deploying

Connected to Vercel through Git: pushing to `main` deploys. `tools/`, `pipeline/`, `docs/` and `CLAUDE.md` are excluded from the deployed site (`.vercelignore`).
