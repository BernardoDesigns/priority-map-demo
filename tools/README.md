# Checks

Headless checks that load the site straight from disk (Playwright route
interception), so no dev server is ever started. Run from the repo root:

```
pip install playwright && python3 -m playwright install chromium
python3 -I tools/check_layout.py . /tmp/shots   # dot gaps, default state, layout at 1440/1280/1024/390
python3 -I tools/check_states.py . /tmp/shots   # selects every dot: edge clearance, banner stays on the recommendation and dims
python3 -I tools/check_width.py .               # sideways overflow on a 390px phone
```

Pass bar: minGap >= 8, min clearance >= 5.9, banner fixed and dims True,
scrollWidth == viewport width, no page errors.
