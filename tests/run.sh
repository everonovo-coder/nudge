#!/usr/bin/env bash
# Runs every test suite against this folder, served the way GitHub Pages serves it.
# Needs Node with Playwright and Chromium (`npm i -g playwright && npx playwright install chromium` if missing).
# Usage: bash tests/run.sh            Screenshots go to $OUT (default: the system temp folder).
set -u
cd "$(dirname "$0")/.."
PORT=8123
python3 tests/server.py . "$PORT" >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
for i in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 0.2; done

pass=0; fail=0; bad=0
for t in app home addlink xp notes must-meds claude health move balance card tags refresh fuel fixes edit motion auto tidy; do
  out=$(node "tests/$t.js" 2>&1); code=$?
  p=$(grep -c '^PASS' <<<"$out"); f=$(grep -c '^FAIL' <<<"$out")
  errs=$(grep -E '^errors: ' <<<"$out" | grep -v 'errors: none')
  pass=$((pass + p)); fail=$((fail + f))
  if [ "$code" -ne 0 ] || [ "$f" -gt 0 ] || [ "$p" -eq 0 ] || [ -n "$errs" ]; then
    bad=1; echo "✗ $t: $p passed, $f failed"
    grep -E '^FAIL|CRASH|Error|^errors: ' <<<"$out" | grep -v 'errors: none' | head -20
  else
    echo "✓ $t: $p passed"
  fi
done
echo "Total: $pass passed, $fail failed"
exit $bad
