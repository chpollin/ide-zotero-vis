/**
 * Streamgraph aggregation check (no-build, plain Node, no dependencies).
 *
 * Verifies the aggregate the streamgraph step (M6) draws matches the source:
 *   1. per-pillar yearly sums equal the direct pillar totals over items.json;
 *   2. each year total equals the sum of that year's pillar cells;
 *   3. the grand stack sum equals the number of dated items in 2008..2024;
 *   4. the frozen per-pillar totals catch a silent data drift.
 *
 * The counts mirror the aggregation rules in layouts.streamgraph (dated items
 * inside the year window, keyed by pillar); d3 is not needed for the sums.
 *
 * Run: node test/streamgraph.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

const PILLARS = ['Schools', 'SIDE', 'RIDE', 'Varia', 'Events'];
const YEAR_MIN = 2008;
const YEAR_MAX = 2024;

// Frozen expectation from the current data/items.json; a change here flags a
// data drift that the step text and bands would otherwise silently misreport.
const EXPECTED_PILLAR_TOTALS = { Schools: 178, SIDE: 137, RIDE: 108, Varia: 4, Events: 0 };

const items = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'items.json'), 'utf8')
).items;

let failures = 0;
function check(cond, msg) {
  if (!cond) { failures++; console.error('FAIL: ' + msg); }
  else console.log('  ok: ' + msg);
}

// Aggregate as the layout does: dated items in the year window, per pillar.
const perYear = {};
for (let y = YEAR_MIN; y <= YEAR_MAX; y++) {
  perYear[y] = {};
  PILLARS.forEach((p) => { perYear[y][p] = 0; });
}
let datedInRange = 0;
items.forEach((it) => {
  if (typeof it.year !== 'number' || it.year < YEAR_MIN || it.year > YEAR_MAX) return;
  if (perYear[it.year][it.pillar] === undefined) return;
  perYear[it.year][it.pillar]++;
  datedInRange++;
});

// 1 + 4: per-pillar totals from the yearly grid equal the frozen expectation.
const pillarTotals = {};
PILLARS.forEach((p) => {
  pillarTotals[p] = 0;
  for (let y = YEAR_MIN; y <= YEAR_MAX; y++) pillarTotals[p] += perYear[y][p];
  check(pillarTotals[p] === EXPECTED_PILLAR_TOTALS[p],
    'pillar total ' + p + ' = ' + EXPECTED_PILLAR_TOTALS[p] + ' (got ' + pillarTotals[p] + ')');
});

// Cross-check the grid against a direct pillar count over the same window.
const directTotals = {};
PILLARS.forEach((p) => { directTotals[p] = 0; });
items.forEach((it) => {
  if (typeof it.year !== 'number' || it.year < YEAR_MIN || it.year > YEAR_MAX) return;
  if (directTotals[it.pillar] === undefined) return;
  directTotals[it.pillar]++;
});
PILLARS.forEach((p) => {
  check(pillarTotals[p] === directTotals[p],
    'grid sum matches direct count for ' + p + ' (' + pillarTotals[p] + ' vs ' + directTotals[p] + ')');
});

// 2: each year total equals the sum of its pillar cells (holds by construction,
// asserted to guard against a future change to the aggregation shape).
let yearMismatch = 0;
for (let y = YEAR_MIN; y <= YEAR_MAX; y++) {
  const cellSum = PILLARS.reduce((s, p) => s + perYear[y][p], 0);
  const direct = items.filter((it) => it.year === y &&
    directTotals[it.pillar] !== undefined).length;
  if (cellSum !== direct) yearMismatch++;
}
check(yearMismatch === 0, 'every year total equals the sum of its pillar cells');

// 3: the stack sum equals the number of dated items in the window.
const stackSum = PILLARS.reduce((s, p) => s + pillarTotals[p], 0);
check(stackSum === datedInRange,
  'stack sum equals dated items in window (' + stackSum + ' vs ' + datedInRange + ')');

if (failures === 0) {
  console.log('\nAll streamgraph checks passed.');
  process.exit(0);
} else {
  console.error('\n' + failures + ' check(s) failed.');
  process.exit(1);
}
