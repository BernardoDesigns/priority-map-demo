#!/usr/bin/env bash
# Every check in one call. Run from anywhere:
#   tools/run_checks.sh --before   save the dot-position baseline (before a change)
#   tools/run_checks.sh            width, layout and state checks, then compare
#                                  dot positions and the recommendation to the baseline
# Prints one short summary; exits non-zero on any failure.
# Uses .venv/bin/python when it exists (Playwright lives there), else python3.

set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 2
OUT="$ROOT/.checks"
mkdir -p "$OUT/shots"
PY="python3"
[ -x "$ROOT/.venv/bin/python" ] && PY="$ROOT/.venv/bin/python"

if [ "${1:-}" = "--before" ]; then
  if "$PY" -I tools/snapshot_positions.py . "$OUT/positions-before.json"; then
    echo "Baseline saved: dot positions and the recommendation at 1440 and 390."
    exit 0
  fi
  echo "FAIL: could not save the baseline."
  exit 1
fi

fail=0
summary=()

# Run one check, keep its full output in .checks/, and flag any failure line.
run() {
  local name="$1"; shift
  local log="$OUT/$name.log"
  "$PY" -I "$@" > "$log" 2>&1
  local code=$?
  # A result reads "...: False" ('panelOpen': False is state, not a result),
  # and a non-empty "page errors: [...]" is a failure too.
  local bad="[^']: False|FAIL|Traceback|Error|page errors: \[[^]]"
  if [ $code -ne 0 ] || grep -qE "$bad" "$log"; then
    fail=1
    summary+=("FAIL  $name (see .checks/$name.log)")
    grep -E "$bad" "$log" | head -5 | cut -c1-200 | sed 's/^/        /'
  else
    summary+=("pass  $name")
  fi
}

run width tools/check_width.py .
# check_width prints the 390px page's scrollWidth first: anything wider scrolls sideways
if ! grep -q "^\. \[390," "$OUT/width.log"; then
  fail=1
  summary[${#summary[@]}-1]="FAIL  width: sideways overflow at 390 (see .checks/width.log)"
fi
run layout tools/check_layout.py . "$OUT/shots"
run states tools/check_states.py . "$OUT/shots"

walk=$(grep -o "state walk: [0-9]* steps, [0-9]* walks" "$OUT/states.log" | head -1)

if [ -f "$OUT/positions-before.json" ]; then
  if "$PY" -I tools/snapshot_positions.py . "$OUT/positions-after.json" > "$OUT/positions.log" 2>&1; then
    if cmp -s "$OUT/positions-before.json" "$OUT/positions-after.json"; then
      summary+=("pass  positions and recommendation: IDENTICAL to the baseline")
    else
      fail=1
      summary+=("FAIL  positions or recommendation differ from the baseline:")
      diff "$OUT/positions-before.json" "$OUT/positions-after.json" | head -10 | sed 's/^/        /'
    fi
  else
    fail=1
    summary+=("FAIL  position snapshot (see .checks/positions.log)")
  fi
else
  summary+=("skip  positions: no baseline (run tools/run_checks.sh --before first)")
fi

echo
printf '%s\n' "${summary[@]}"
[ -n "$walk" ] && echo "      $walk"
if [ $fail -eq 0 ]; then echo "ALL CHECKS PASS"; else echo "CHECKS FAILED"; fi
exit $fail
