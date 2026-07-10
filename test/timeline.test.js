/**
 * Timeline layout check (no-build, plain Node, no dependencies).
 *
 * Loads src/layouts.js in a VM with minimal d3 stubs and asserts the two
 * properties the data-faithful timeline (M3) must hold:
 *   1. every dated item's targetX equals the date scale applied to its date
 *      (x grows monotonically with the date);
 *   2. no two items in the same pillar lane overlap (centre distance is at
 *      least the sum of their radii, minus a small tolerance).
 *
 * Run: node test/timeline.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ─── Minimal d3 stubs (only what layouts.timeline touches) ───

function extent(arr, acc) {
  let min = Infinity, max = -Infinity;
  for (const d of arr) {
    const v = +acc(d);
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [new Date(min), new Date(max)];
}

function scaleTime() {
  let dom = [0, 1], rng = [0, 1];
  const s = (v) => rng[0] + ((+v) - (+dom[0])) / ((+dom[1]) - (+dom[0])) * (rng[1] - rng[0]);
  s.domain = (d) => { if (d === undefined) return dom; dom = d; return s; };
  s.range = (r) => { if (r === undefined) return rng; rng = r; return s; };
  return s;
}

function scaleBand() {
  let dom = [], rng = [0, 1], pad = 0;
  const align = 0.5;
  let step = 0, bandwidth = 0, start = 0;
  function recompute() {
    const n = dom.length;
    const r0 = rng[0], r1 = rng[1];
    step = (r1 - r0) / Math.max(1, n - pad + pad * 2);
    start = r0 + (r1 - r0 - step * (n - pad)) * align;
    bandwidth = step * (1 - pad);
  }
  const s = (key) => {
    const i = dom.indexOf(key);
    if (i < 0) return undefined;
    return start + step * i;
  };
  s.domain = (d) => { if (d === undefined) return dom; dom = d; recompute(); return s; };
  s.range = (r) => { if (r === undefined) return rng; rng = r; recompute(); return s; };
  s.padding = (p) => { if (p === undefined) return pad; pad = p; recompute(); return s; };
  s.bandwidth = () => bandwidth;
  return s;
}

const d3 = { extent, scaleTime, scaleBand };

// ─── Load layouts.js into a sandbox ───

const sandbox = { window: {}, d3, Math, console };
sandbox.global = sandbox;
const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'layouts.js'), 'utf8');
vm.runInNewContext(code, sandbox);
const IDELayouts = sandbox.window.IDELayouts;

// ─── Build particles from the committed data ───

const payload = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'items.json'), 'utf8')
);

function makeParticles(items) {
  return items.map((item) => {
    const data = Object.assign({}, item);
    data.date = data.date ? new Date(data.date) : null;
    return { id: item.id, data, targetX: 0, targetY: 0, targetOpacity: 1, baseRadius: 0 };
  });
}

const MAIN_PILLARS = ['Schools', 'RIDE', 'SIDE'];
const OVERLAP_TOL = 0.5;

let failures = 0;
function check(cond, msg) {
  if (!cond) { failures++; console.error('FAIL: ' + msg); }
}

function runCase(label, items, w, h) {
  const ps = makeParticles(items);
  const result = IDELayouts.timeline(ps, w, h);
  if (!result) { check(false, label + ': timeline returned no result'); return; }

  const xScale = result.scales.x;
  const dated = ps.filter((p) => p.data.date);

  // 1. x equals the date scale for every dated item.
  let xMismatch = 0;
  for (const p of dated) {
    if (Math.abs(p.targetX - xScale(p.data.date)) > 1e-6) xMismatch++;
  }
  check(xMismatch === 0, label + ': ' + xMismatch + ' dated items whose x is off the date scale');

  // x grows monotonically with the date.
  const sorted = dated.slice().sort((a, b) => a.data.date - b.data.date);
  let monoViol = 0;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].targetX + 1e-6 < sorted[i - 1].targetX) monoViol++;
  }
  check(monoViol === 0, label + ': ' + monoViol + ' monotonicity violations (x vs date)');

  // 2. no overlap within a pillar lane, measured against the drawn radius.
  for (const pillar of MAIN_PILLARS) {
    const lane = dated.filter((p) => p.data.pillar === pillar);
    let overlaps = 0, worst = 0;
    for (let i = 0; i < lane.length; i++) {
      for (let j = i + 1; j < lane.length; j++) {
        const a = lane[i], b = lane[j];
        const dx = a.targetX - b.targetX;
        const dy = a.targetY - b.targetY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const need = a.baseRadius + b.baseRadius - OVERLAP_TOL;
        if (dist < need) { overlaps++; worst = Math.max(worst, need - dist); }
      }
    }
    check(overlaps === 0, label + '/' + pillar + ': ' + overlaps + ' overlapping pairs (worst ' + worst.toFixed(2) + 'px)');
  }

  // Report vertical spread against the lane height for context.
  const bandH = result.scales.y.bandwidth();
  for (const pillar of MAIN_PILLARS) {
    const lane = dated.filter((p) => p.data.pillar === pillar);
    if (!lane.length) continue;
    const center = result.scales.y(pillar) + bandH / 2;
    let maxOff = 0;
    for (const p of lane) maxOff = Math.max(maxOff, Math.abs(p.targetY - center) + p.baseRadius);
    console.log('  ' + label + '/' + pillar + ': n=' + lane.length +
      ', maxHalfSpread=' + maxOff.toFixed(1) + 'px, laneHalf=' + (bandH / 2).toFixed(1) + 'px');
  }
}

// Story timeline (sticky canvas is ~75% of a wide viewport).
runCase('story', payload.items, 1200, 720);

// Explorer timeline: different aspect ratio.
runCase('explorer', payload.items, 1000, 520);

// Explorer with a pillar filter applied (subset).
runCase('explorer-Schools', payload.items.filter((i) => i.pillar === 'Schools'), 1000, 520);

if (failures === 0) {
  console.log('\nAll timeline checks passed.');
  process.exit(0);
} else {
  console.error('\n' + failures + ' check(s) failed.');
  process.exit(1);
}
