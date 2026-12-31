#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node cli.mjs --example >dist/example.json
node cli.mjs dist/example.json >dist/report.json
node cli.mjs --csv dist/report.json >dist/cells.csv
node cli.mjs --svg dist/report.json >dist/cut.svg
node cli.mjs --verify dist/report.json
python3 -B tests/outline.py
node cli.mjs |cmp - evidence/demo.json
node -e "const r=require('./dist/report.json');r.cells[0].uses='999999';console.log(JSON.stringify(r))" >dist/broken.json
if node cli.mjs --verify dist/broken.json >dist/failure.log 2>&1;then exit 1;fi
grep -Fx 'Report differs from replay' dist/failure.log
node tests/core.mjs >dist/core.json
python3 -B tests/oracle.py >dist/oracle.json
cat dist/core.json dist/oracle.json
if [ "${BENCH:-0}" = 1 ];then
  node tests/bench.mjs >dist/bench.json
  cat dist/baseline.json dist/bench.json
fi
if [ "${BROWSER:-0}" = 1 ];then
  node tests/browser.mjs >dist/browser.txt
  cat dist/browser.txt
fi
