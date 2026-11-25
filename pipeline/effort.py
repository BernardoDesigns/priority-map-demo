"""
Effort model: where each cluster's effort score comes from. Spec: docs/effort-model.md.

Run from the repo root:   python3 pipeline/effort.py
Needs:                    plain Python, nothing to install

Input is engineering's, pipeline/effort_estimates.json: similar shipped work with
actual engineer-weeks, risk flags, the sign-off, and each surface team's pace. It's
synthetic, shaped like what a Jira or Linear export would return. No tracker is
connected.

Writes one effort_model object onto each cluster in data/priority_clusters.json and
changes nothing else. effort_score is never written: the model explains it. If a
computed score disagrees with it, nothing is written and the run stops.
"""
import json
import pathlib
import statistics
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CLUSTERS = ROOT / "data" / "priority_clusters.json"
ESTIMATES = ROOT / "pipeline" / "effort_estimates.json"

RISKS = {
    "New infrastructure": 1.3,
    "Cross-team work": 1.25,
    "Third-party dependency": 1.2,
    "Security or compliance review": 1.2,
}
# Most engineer-weeks each score from 1 to 9 can hold. Anything above is a 10.
SCORE_CEILINGS = [1, 2, 4, 6, 9, 13, 18, 26, 39]
HIGH_LINE, MEDIUM_LINE = 0.75, 0.45   # same lines as the model's match confidence


def num(v, places=2):
    """Round away float noise, and write whole numbers without a decimal."""
    v = round(v, places)
    return int(v) if v == int(v) else v


def score_for(weeks):
    return next((i for i, top in enumerate(SCORE_CEILINGS, 1) if weeks <= top), 10)


def confidence(weeks, confirmed, this_quarter):
    n = len(weeks)
    found = 0.4 if n >= 3 else 0.3 if n == 2 else 0.15 if n == 1 else 0
    if n == 0:
        agree = 0
    elif n == 1:
        agree = 0.05
    else:
        spread = max(weeks) / min(weeks)
        agree = 0.3 if spread <= 1.5 else 0.2 if spread <= 2 else 0.05
    return num(found + agree + (0.2 if confirmed else 0) + (0.1 if confirmed and this_quarter else 0))


def confidence_word(c):
    return "High" if c >= HIGH_LINE else "Medium" if c >= MEDIUM_LINE else "Low"


def build(est, team, quarter):
    weeks = [a["engineer_weeks"] for a in est["similar_work"]]
    if not weeks:
        raise ValueError("no similar work on file, so there's nothing to size it from (it needs a spike)")
    unknown = [r for r in est["risks"] if r not in RISKS]
    if unknown:
        raise ValueError(f"unknown risk flag {unknown}")
    baseline = statistics.median(weeks)
    adjusted = baseline
    for r in est["risks"]:
        adjusted *= RISKS[r]
    adjusted = num(adjusted)
    conf = confidence(weeks, bool(est["confirmed_by"]), est["confirmed_quarter"] == quarter)
    return {
        "analogues": [dict(a) for a in est["similar_work"]],
        "baseline_weeks": num(baseline),
        "risks": [{"label": r, "multiplier": RISKS[r]} for r in est["risks"]],
        "adjusted_weeks": adjusted,
        "score": score_for(adjusted),
        "confirmed_by": est["confirmed_by"],
        "confirmed_quarter": est["confirmed_quarter"],
        "confidence": conf,
        "confidence_word": confidence_word(conf),
        "calendar_weeks": num(adjusted / (team["engineers"] * team["roadmap_share"]), 1),
        "synthetic": True,
    }


def attach(clusters):
    """Put effort_model on every cluster, or stop without touching any of them."""
    data = json.loads(ESTIMATES.read_text())
    by_id = {e["cluster"]: e for e in data["estimates"]}
    models, problems = [], []
    for c in clusters:
        name = f"cluster {c['display_order']} ({c['display_title']})"
        est = by_id.pop(c["display_order"], None)
        if not est:
            problems.append(f"{name}: no estimate on file")
            continue
        if est["title"] != c["display_title"]:
            problems.append(f"{name}: the estimate is for '{est['title']}'")
            continue
        if c["surface"] not in data["teams"]:
            problems.append(f"{name}: no {c['surface']} team on file")
            continue
        try:
            model = build(est, data["teams"][c["surface"]], data["quarter"])
        except ValueError as e:
            problems.append(f"{name}: {e}")
            continue
        if model["score"] != c["effort_score"]:
            problems.append(f"{name}: the model says {model['score']} "
                            f"({model['adjusted_weeks']} engineer-weeks) but effort_score is {c['effort_score']}")
        models.append((c, model))
    problems += [f"estimate for cluster {k} matches no cluster" for k in by_id]
    if problems:
        sys.exit("Effort model stopped, nothing written:\n- " + "\n- ".join(problems))
    for c, model in models:
        c["effort_model"] = model
    return clusters


def main():
    clusters = attach(json.loads(CLUSTERS.read_text()))
    CLUSTERS.write_text(json.dumps(clusters, indent=2) + "\n")
    for c in clusters:
        m = c["effort_model"]
        print(f"{m['score']:>2}  {m['adjusted_weeks']:>5} wk  {m['confidence']:<4} {m['confidence_word']:<6} "
              f"{m['calendar_weeks']:>4} cal wk  {c['display_title']}")


if __name__ == "__main__":
    main()
