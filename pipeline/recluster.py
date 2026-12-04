"""
Re-cluster Atrium's synthetic feedback against the 11 priority clusters.

Run from the repo root:   python3 pipeline/recluster.py
Needs:                    pip install fastembed scikit-learn numpy

Stages (each one maps to a row of the "engine" diagram):
  1. Embed       every request (subject + description + benefit) with MiniLM, locally.
  2. Confidence  how well each unclustered request fits each cluster in its surface,
                 relative to how well the cluster's own items fit it (1.0 = as well as
                 a typical member). Raw cosine scores from MiniLM run low, so the
                 relative score is what the 0.75 / 0.45 lines are drawn on.
  3. Review      the Clerk's first question, on every proposed match (prompts/review.md):
                 same / different / unsure, judged on the ask alone, never on mission
                 fit. The decisions live in review_decisions.json.
  4. Triage      joined (reviewed "same"), needs a human (reviewer unsure, or model
                 and reviewer disagree at >= 0.75), emerging themes (3+ accounts
                 asking for the same unmatched thing), everything else.
  5. Impact      55% mission fit + 45% demand, on a 0-10 scale.
                 Demand = accounts x prospect weight x severity x recency, as a share
                 of the most-asked-for item. Mission fit (0-10), the Clerk's second
                 question and the only place mission counts, is scored against
                 Atrium's profile in data/company.json (prompts/mission_fit.md);
                 the calls live in mission_fit.json. Leadership owns the mission
                 and the weights, the AI applies them.
  6. Summaries   "why this matters" text from summaries.json, checked so every
                 count it states matches the records behind the card.
  7. Effort      effort.py puts effort_model on every cluster from engineering's
                 input (effort_estimates.json), and stops the run before anything is
                 written if a computed score differs from effort_score.

Outputs: data/priority_clusters.json, data/triage.json, pipeline/out/report.md
"""
import collections
import datetime as dt
import json
import pathlib
import re
import sys

import numpy as np

import effort

ROOT = pathlib.Path(__file__).resolve().parent.parent
PIPE = ROOT / "pipeline"
DATA = ROOT / "data"
OUT = PIPE / "out"

SUGGEST_LINE = 0.75     # model is confident
REVIEW_LINE = 0.45      # below this the model has no real opinion
EMERGING_MIN_ACCOUNTS = 3
DATA_AS_OF = dt.datetime(2026, 6, 17, tzinfo=dt.timezone.utc)
RECENT_DAYS = 90
SEVERITY = {"High": 1.0, "Medium": 0.7, "Low": 0.4}
IMPACT_CEILING = 9.5   # demand share is scaled so the most-asked-for item is 1.0


def load():
    feedback = json.loads((DATA / "feedback_records.json").read_text())
    seeds = json.loads((PIPE / "seed_clusters.json").read_text())
    review = json.loads((PIPE / "review_decisions.json").read_text())["decisions"]
    summaries_path = PIPE / "summaries.json"
    summaries = json.loads(summaries_path.read_text())["summaries"] if summaries_path.exists() else {}
    return feedback, seeds, review, summaries


def request_text(r):
    return " ".join(filter(None, [r["subject"], r.get("request_description"), r.get("request_benefit")]))


def embed(feedback):
    from fastembed import TextEmbedding
    model = TextEmbedding("sentence-transformers/all-MiniLM-L6-v2")
    E = np.array(list(model.embed([request_text(r) for r in feedback])))
    return E / np.linalg.norm(E, axis=1, keepdims=True)


def unit(v):
    return v / np.linalg.norm(v)


def account(r):
    return r.get("customer_name") or r.get("prospect_name")


def impact_parts(records):
    accounts = {account(r) for r in records if account(r)}
    prospects = {r["prospect_name"] for r in records if r.get("prospect_name")}
    customers = {r["customer_name"] for r in records if r.get("customer_name")}
    sev = float(np.mean([SEVERITY.get(r.get("priority"), 0.7) for r in records]))
    def recent(r):
        d = dt.datetime.fromisoformat(r["request_date"])
        return 1.0 if (DATA_AS_OF - d).days <= RECENT_DAYS else 0.6
    rec = float(np.mean([recent(r) for r in records]))
    pw = 1 + 0.5 * (len(prospects) / max(1, len(accounts)))
    raw = len(accounts) * pw * sev * rec
    return {
        "accounts": len(accounts), "customers": len(customers), "prospects": len(prospects),
        "prospect_weight": round(pw, 2), "severity": round(sev, 2), "recency": round(rec, 2),
        "raw": round(raw, 3),
    }


def confidence_word(c):
    """Plain-language label shown next to every confidence number in the UI."""
    if c >= SUGGEST_LINE:
        return "model is confident"
    if c >= REVIEW_LINE:
        return "model is unsure"
    return "model has no real opinion"


def record_view(r):
    """What the triage UI shows for one feedback record."""
    return {
        "subject": r["subject"],
        "account": account(r),
        "account_type": "prospect" if r.get("prospect_name") else "customer",
        "surfaces": list(dict.fromkeys(r["products"])),
        "priority": r.get("priority"),
        "request_date": r["request_date"][:10],
    }


PILLAR_NAMES = {}


def deals_value(prospects, accounts):
    """'2 of 5 accounts', 'none of 3 accounts': prospects out of the accounts asking."""
    return f"{prospects or 'none'} of {accounts} account{'' if accounts == 1 else 's'}"


def impact_bars(parts, max_accounts, fit):
    """Mission fit plus the four demand inputs. Scores read out of 10 with one decimal
    and fill to that number; the two counts keep their own fills."""
    clip = lambda v: round(max(0.0, min(1.0, v)), 3)
    pillar = PILLAR_NAMES.get(fit["pillar"])
    return [
        {"key": "mission_fit", "label": "Mission fit",
         "value": f"{fit['fit']:.1f}" + (f" · {pillar}" if pillar else ""),
         "fraction": clip(fit["fit"] / 10), "reason": fit["reason"]},
        {"key": "accounts", "label": "Accounts asking",
         "value": f"{parts['accounts']} ({parts['customers']} customers, {parts['prospects']} prospects)",
         "fraction": clip(parts["accounts"] / max(1, max_accounts))},
        {"key": "prospect_weight", "label": "Prospects asking",
         "value": deals_value(parts["prospects"], parts["accounts"]), "fraction": clip((parts["prospect_weight"] - 1) / 0.5)},
        {"key": "severity", "label": "Severity",
         "value": f"{parts['severity'] * 10:.1f}", "fraction": clip(parts["severity"])},
        {"key": "recency", "label": "Recency",
         "value": f"{parts['recency'] * 10:.1f}", "fraction": clip(parts["recency"])},
    ]


WORDS = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve".split())}


def check_counts(text, parts):
    """Every 'N customers' / 'N prospects' / 'N accounts' in the text must match the data."""
    problems = []
    for m in re.finditer(r"\b(\w+)\s+(customers?|prospects?|accounts?)\b", text, re.I):
        word, noun = m.group(1).lower(), m.group(2).lower()
        n = WORDS.get(word, int(word) if word.isdigit() else None)
        if n is None:
            continue
        key = "customers" if noun.startswith("customer") else "prospects" if noun.startswith("prospect") else "accounts"
        if n != parts[key]:
            problems.append(f"says '{m.group(0)}' but data has {parts[key]} {key}")
    return problems


def main():
    feedback, seeds, review, summaries = load()
    company = json.loads((DATA / "company.json").read_text())
    fits = json.loads((PIPE / "mission_fit.json").read_text())
    PILLAR_NAMES.update({p["key"]: p["name"] for p in company["pillars"]})
    W_FIT, W_DEMAND = company["weighting"]["mission_fit"], company["weighting"]["demand"]
    by_id = {r["notion_id"]: r for r in feedback}
    idx = {r["notion_id"]: i for i, r in enumerate(feedback)}

    # 1. Embed
    E = embed(feedback)

    # 2. Confidence, anchored on the members of each starting cluster (Claude's first grouping)
    members = {s["display_order"]: [idx[n] for n in s["notion_ids"]] for s in seeds}
    centroid = {k: unit(E[v].mean(0)) for k, v in members.items()}
    loo = []
    for ids in members.values():
        for i in ids:
            others = [j for j in ids if j != i]
            loo.append(float(E[i] @ unit(E[others].mean(0))))
    baseline = float(np.median(loo))
    conf = lambda i, k: round(min(1.0, float(E[i] @ centroid[k]) / baseline), 3)
    seed_by_id = {s["display_order"]: s for s in seeds}
    clustered = {i for v in members.values() for i in v}

    proposals = {}
    for i, r in enumerate(feedback):
        if i in clustered:
            continue
        cands = sorted(((conf(i, k), k) for k, s in seed_by_id.items() if s["surface"] in r["products"]), reverse=True)
        proposals[r["notion_id"]] = cands[:2]

    def suggest(cands):
        return [{"cluster": k, "title": seed_by_id[k]["display_title"], "surface": seed_by_id[k]["surface"],
                 "confidence": c, "confidence_word": confidence_word(c)} for c, k in cands]

    # 3 + 4. Review and triage
    joined = collections.defaultdict(list)       # cluster -> [match]
    needs_human, leftover = [], []
    for nid, cands in proposals.items():
        r = by_id[nid]
        top = cands[0] if cands else (0.0, None)
        d = review.get(r["subject"])
        if d and d["decision"] == "same":
            k = d["cluster"]
            c = conf(idx[nid], k)
            joined[k].append({"notion_id": nid, "confidence": c, "confidence_word": confidence_word(c),
                              "model_proposed": top[1], "reason": d["reason"], **record_view(r)})
        elif d and d["decision"] == "unsure":
            needs_human.append({"notion_id": nid, "why": "reviewer unsure", "reason": d["reason"],
                                **record_view(r), "suggestions": suggest(cands)})
        elif top[0] >= SUGGEST_LINE:
            needs_human.append({"notion_id": nid, "why": "model and reviewer disagree",
                                "reason": (d or {}).get("reason", "Reviewer judged this a different request."),
                                **record_view(r), "suggestions": suggest(cands)})
        else:
            leftover.append(nid)

    # Emerging themes: group the leftovers by meaning, keep groups with 3+ accounts
    from sklearn.cluster import AgglomerativeClustering
    L = [idx[n] for n in leftover]
    labels = AgglomerativeClustering(n_clusters=None, metric="cosine", linkage="average",
                                     distance_threshold=0.35).fit_predict(E[L]) if len(L) > 1 else [0] * len(L)
    groups = collections.defaultdict(list)
    for nid, lab in zip(leftover, labels):
        groups[lab].append(nid)
    emerging, other = [], []
    for ids in groups.values():
        recs = [by_id[n] for n in ids]
        parts = impact_parts(recs)
        if parts["accounts"] >= EMERGING_MIN_ACCOUNTS:
            name = collections.Counter(r["subject"] for r in recs).most_common(1)[0][0]
            surfaces = collections.Counter(p for r in recs for p in r["products"]).most_common(1)[0][0]
            emerging.append({"title": name, "surface": surfaces, "notion_ids": ids, "impact_parts": parts,
                             "accounts": sorted({account(r) for r in recs if account(r)})})
        else:
            other.extend(ids)

    # 5. Impact, on one scale for clusters and emerging themes
    clusters_out = []
    for s in seeds:
        k = s["display_order"]
        ids = list(s["notion_ids"]) + [m["notion_id"] for m in joined[k]]
        parts = impact_parts([by_id[n] for n in ids])
        clusters_out.append((s, ids, parts))
    max_accounts = max(p["accounts"] for _, _, p in clusters_out)
    top_raw = max([p["raw"] for _, _, p in clusters_out] + [e["impact_parts"]["raw"] for e in emerging])
    demand_share = lambda raw: raw / top_raw
    # Impact: 55% mission fit + 45% demand, 0-10. The ceiling keeps one dot off the top edge.
    impact = lambda raw, fit: round(max(0.5, min(IMPACT_CEILING, 10 * (W_FIT * fit / 10 + W_DEMAND * demand_share(raw)))), 1)
    missing = [str(s["display_order"]) for s in seeds if str(s["display_order"]) not in fits["clusters"]]
    missing += [e["title"] for e in emerging if e["title"] not in fits["emerging"]]
    if missing:
        sys.exit("No mission fit scored yet for: " + "; ".join(missing))

    # 6. Summaries (checked) and output
    problems = []
    rows = []
    for s, ids, parts in clusters_out:
        k = s["display_order"]
        row = dict(s)
        row["notion_ids"] = ids
        fit = fits["clusters"][str(k)]
        parts["demand_share"] = round(demand_share(parts["raw"]), 3)
        row["mission_fit"] = fit
        row["impact_score"] = impact(parts["raw"], fit["fit"])
        row["impact_score_v1"] = s["impact_score"]
        row["impact_parts"] = parts
        row["ai_matches"] = joined[k]
        row["impact_bars"] = impact_bars(parts, max_accounts, fit)
        row["sources"] = {
            "feedback": "customer team",
            "cluster": "AI, reviewed",
            "summary": "AI",
            "mission": "leadership (company profile)",
            "mission_fit": "AI, applied to the mission",
            "impact": "formula: 55% mission fit + 45% demand",
            "effort": "eng estimate",
            "override": s.get("urgent_set_by") if s.get("is_urgent") else None,
        }
        text = summaries.get(str(k))
        if text:
            bad = check_counts(text, parts)
            problems += [f"cluster {k}: {b}" for b in bad]
            row["rationale"] = text
        else:
            problems.append(f"cluster {k}: no summary written yet, kept the original text")
        rows.append(row)
    for e in emerging:
        fit = fits["emerging"][e["title"]]
        e["impact_parts"]["demand_share"] = round(demand_share(e["impact_parts"]["raw"]), 3)
        e["mission_fit"] = fit
        e["impact_score"] = impact(e["impact_parts"]["raw"], fit["fit"])
        e["impact_bars"] = impact_bars(e["impact_parts"], max_accounts, fit)
    emerging.sort(key=lambda e: -e["impact_score"])

    # 7. Effort model, before anything is written
    effort.attach(rows)

    (DATA / "priority_clusters.json").write_text(json.dumps(rows, indent=2) + "\n")
    (DATA / "triage.json").write_text(json.dumps({
        "about": "Feedback not in a cluster, sorted by what it needs. Generated by pipeline/recluster.py.",
        "weighting": company["weighting"],
        "lines": {"suggest": SUGGEST_LINE, "review": REVIEW_LINE, "emerging_min_accounts": EMERGING_MIN_ACCOUNTS},
        "baseline_similarity": round(baseline, 3),
        "counts": {"needs_human": len(needs_human), "emerging": len(emerging), "other": len(other)},
        "needs_human": needs_human,
        "emerging": emerging,
        "other": [{"notion_id": n, **record_view(by_id[n])} for n in other],
    }, indent=2) + "\n")

    # Report
    OUT.mkdir(exist_ok=True)
    hi = sum(1 for c in proposals.values() if c and c[0][0] >= SUGGEST_LINE)
    mid = sum(1 for c in proposals.values() if c and REVIEW_LINE <= c[0][0] < SUGGEST_LINE)
    lines = [
        "# Re-clustering report", "",
        f"- Records: {len(feedback)} total, {len(clustered)} in starting clusters (Claude's first grouping), {len(proposals)} unclustered",
        f"- Baseline similarity (a typical member to its own cluster): {baseline:.3f}",
        f"- Model proposals: {hi} at >= {SUGGEST_LINE}, {mid} between {REVIEW_LINE} and {SUGGEST_LINE}",
        f"- Joined after review: {sum(len(v) for v in joined.values())} records",
        f"- Needs a human: {len(needs_human)} records",
        f"- Emerging themes: {len(emerging)} ({sum(len(e['notion_ids']) for e in emerging)} records)",
        f"- Other: {len(other)} records", "",
        "## Clusters", "",
        "| # | Title | Accounts (cust/prosp) | Fit | Impact v1 -> v2 | Effort | Joined |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        p = r["impact_parts"]
        lines.append(f"| {r['display_order']} | {r['display_title']} | {p['accounts']} ({p['customers']}/{p['prospects']}) "
                     f"| {r['mission_fit']['fit']} | {r['impact_score_v1']} -> {r['impact_score']} | {r['effort_score']} | {len(r['ai_matches'])} |")
    lines += ["", "## Emerging themes", "", "| Theme | Surface | Accounts | Fit | Impact |", "|---|---|---|---|---|"]
    for e in emerging:
        lines.append(f"| {e['title']} | {e['surface']} | {e['impact_parts']['accounts']} | {e['mission_fit']['fit']} | {e['impact_score']} |")
    lines += ["", "## Checks", ""] + ([f"- {p}" for p in problems] or ["- All summary counts match the data."])
    (OUT / "report.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))
    return 1 if any("says" in p for p in problems) else 0


if __name__ == "__main__":
    sys.exit(main())
