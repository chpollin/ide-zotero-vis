/**
 * Person-graph check (no-build, plain Node, no dependencies).
 *
 * Loads src/graph.js in a VM with a CORE_RESEARCHERS stub and asserts the
 * properties ADR-007 fixes for the shared network semantics (M5):
 *   1. the frozen data yields 65 visible person nodes at the ADR-007 defaults
 *      (creator cap 10, persons with >= 2 items);
 *   2. those nodes form a single connected component;
 *   3. no edge reaches a node outside the visible set;
 *   4. every CORE_RESEARCHERS person is present in the graph.
 *
 * computePersonGraph does not touch d3, so no d3 stub is needed here.
 *
 * Run: node test/network.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CORE = [
  'Franz Fischer', 'Frederike Neuber', 'Patrick Sahle', 'Daniela Schulz',
  'Tessa Gengnagel', 'Anna-Maria Sichani', 'Elena Spadini', 'Christiane Fritze'
];

const sandbox = {
  window: { IDEData: { CORE_RESEARCHERS: CORE } },
  Math, console, Set, Array, Object, String
};
sandbox.global = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'graph.js'), 'utf8'), sandbox);
const IDEGraph = sandbox.window.IDEGraph;

const items = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'items.json'), 'utf8')
).items;

let failures = 0;
function check(cond, msg) {
  if (!cond) { failures++; console.error('FAIL: ' + msg); }
  else console.log('  ok: ' + msg);
}

function componentCount(graph) {
  const seen = new Set();
  let comps = 0;
  graph.nodes.forEach((n) => {
    if (seen.has(n.id)) return;
    comps++;
    const stack = [n.id];
    while (stack.length) {
      const x = stack.pop();
      if (seen.has(x)) continue;
      seen.add(x);
      (graph.adjacency[x] || new Set()).forEach((y) => { if (!seen.has(y)) stack.push(y); });
    }
  });
  return comps;
}

const g = IDEGraph.computePersonGraph(items);
const nodeSet = new Set(g.nodes.map((n) => n.id));

check(g.nodes.length === 65, 'visible person nodes = 65 (got ' + g.nodes.length + ')');
check(componentCount(g) === 1, 'single connected component (got ' + componentCount(g) + ')');

let danglers = 0;
g.edges.forEach((e) => { if (!nodeSet.has(e.source) || !nodeSet.has(e.target)) danglers++; });
check(danglers === 0, 'no edge to an invisible node (got ' + danglers + ')');

const missingCore = CORE.filter((n) => !nodeSet.has(n));
check(missingCore.length === 0, 'all core researchers present (missing: ' + (missingCore.join(', ') || 'none') + ')');

// A filtered subset (Explorer semantics) must stay coherent: still one shared
// function, still no edge to an invisible node.
const side = items.filter((i) => i.pillar === 'SIDE');
const gs = IDEGraph.computePersonGraph(side);
const sset = new Set(gs.nodes.map((n) => n.id));
let subDanglers = 0;
gs.edges.forEach((e) => { if (!sset.has(e.source) || !sset.has(e.target)) subDanglers++; });
check(subDanglers === 0, 'filtered subset (SIDE) has no edge to an invisible node');

if (failures === 0) {
  console.log('\nAll network checks passed.');
  process.exit(0);
} else {
  console.error('\n' + failures + ' check(s) failed.');
  process.exit(1);
}
