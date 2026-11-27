# Checks

Headless checks that load the site straight from disk (Playwright route
interception), so no dev server is ever started.

## Every round: one command

```
tools/run_checks.sh --before   # before a change: save dot positions and the recommendation
tools/run_checks.sh            # after: all three checks plus the position comparison
```

It prints one summary (pass / FAIL per check, positions IDENTICAL or the
differences, the state walk count) and exits non-zero on any failure. Full
logs and shots go to `.checks/` (ignored by git). It uses `.venv/bin/python`
when it exists, else `python3`.

One-time setup:

```
python3 -m venv .venv
.venv/bin/pip install playwright
.venv/bin/python -m playwright install chromium
```

## Deck screenshots

```
.venv/bin/python -I tools/deck_shots.py . docs/shots   # the full deck set in both themes, 2x (dark names add -dark before the width; a third arg light or dark shoots one), then the panel-only exhibits: a fresh 1440 x 1080 page per shot, the #side-panel element alone, named panel-<what>-1440.png; a shot that can't be framed as described prints FRAMING
```

Reshoot only once Bernardo approves the UI. Not a check: it isn't in the runner.

## The checks it runs

```
python3 -I tools/snapshot_positions.py . out.json   # dot positions, sizes and the recommendation at 1440 and 390
python3 -I tools/check_layout.py . /tmp/shots   # dot gaps, first load (nothing open, whole map lit, halo on the recommendation only), opening from the banner and matrix, closing, at 1440/1280/1024/390
python3 -I tools/check_states.py . /tmp/shots   # selects every dot: edge clearance, banner stays on the recommendation at full strength, rings its dot only when it's selected; a direct pick lights only its dot, a pick inside the active surface keeps the surface lit, another surface's dot drops the filter; the halo is the recommendation's alone; every dimmed dot lights on hover and can be clicked; triage sections, the pill and section counts after every promote, overrule and undo, Customers Asking plus Prospects Asking adding up to the accounts asking at load, after every overrule and after its Undo, every panel and banner dot the same diameter as its matrix dot at rest (and again after an overrule and Undo), theme dots from dotSize(), one dot column width and titles lined up on every card, every cluster card's AI-matched list in descending confidence (ties: more accounts, then title), every score out of 10 with one decimal and filled to its number, no score or confidence printing as 0.xx or "/10" on any card, triage card or search result, Customer Signal Sources (the summary line only when AI matched someone in, original signals first with no label, no account twice, "Added by You" the only label, no "Starting Cluster", "Matched In", "Second Read" or "First-Pass" on any card, triage theme cards on the same body), every cluster card's six meters in one rhythm with an info button named for each, its text from METER_INFO, its tip inside the panel, one open at a time and Escape closing only the tip, promoted theme and single request looks, the active section pill's fill; a state walk at 1440 and 390 (7 starting states x 5 decisions from search and triage, then Undo and close, real clicks and typing) plus three themes from three surfaces then every pill and one selected cluster per surface, that checks selection, rings, the exact set of lit dots for the view, pills, search groups, the banner and the counts after every step
python3 -I tools/check_width.py .               # sideways overflow on a 390px phone
```

Pass bar: minGap >= 8, min clearance >= 5.9, banner fixed, full strength and
ring True, dimmed hovers and clicks True, triage True, state walk True (190 steps, 36 walks), every first load, open and back to first load True,
scrollWidth == viewport width, no page errors.
