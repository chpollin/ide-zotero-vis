---
title: Architecture
project:
  name: IDE Zotero Data Story
  repository: https://github.com/chpollin/ide-zotero-vis
method:
  name: Promptotyping
  url: https://lisa.gerda-henkel-stiftung.de/digitale_geschichte_pollin
status: complete
created: 2026-03-06
updated: 2026-07-10
language: en
topics: ["[[Web Architecture]]"]
related: [INDEX, data, specification, design, narrative]
---

The Data Story is a static, no-build web application: vanilla JavaScript modules loaded via `<script>` tags, D3 and Scrollama from a CDN, and a canvas-based particle engine shared between the guided scrollytelling sequence and the free-form Explorer. The deliberate simplicity (no framework, no bundler) is recorded as ADR-001 in [specification](specification.md).

## Stack

- D3.js v7 (`cdn.jsdelivr.net/npm/d3@7`): scales, force simulation, geo projection, axes.
- topojson-client v3 (`cdn.jsdelivr.net/npm/topojson-client@3`): renders the TopoJSON base map for the geography layout.
- Scrollama 3.2.0 (`unpkg.com/scrollama@3.2.0`): IntersectionObserver-based scroll-step triggering.
- Google Fonts: Inter (sans-serif, text and headings) and JetBrains Mono (labels, numbers, annotations).
- Canvas 2D for particle rendering, SVG for the annotation overlay (axes, gridlines, labels).

No `package.json`, no `node_modules`, no build step. Everything loads via CDN; the site deploys to GitHub Pages by pushing static files.

## Components

| Module | Responsibility | Export |
|---|---|---|
| `src/data.js` | Fetches the pre-built `data/items.json`, shared frontend constants (pillar colours/labels, type shapes, core researchers) | `window.IDEData` |
| `src/canvas-utils.js` | Shared canvas primitives: shape tracing, lerp interpolation, draw, hit-detection, tooltip content, base map rendering | `window.IDECanvasUtils` |
| `src/annotations.js` | SVG annotation layer: axes, gridlines, labels | `window.IDEAnnotations` |
| `src/layouts.js` | Five layout functions (cloud, timeline, clusters, streamgraph, map) | `window.IDELayouts` |
| `src/graph.js` | Shared person graph (ADR-007): co-authorship computation, deterministic force layout, canvas rendering of nodes, edges, labels, tooltip content | `window.IDEGraph` |
| `src/particles.js` | Scrollytelling canvas engine, person-graph network step, genesis growth, pillar filter | `window.IDEParticles` |
| `src/scroll.js` | Scrollama step handling, layout dispatch, progress bar, scroll indicator | `window.IDEScroll` |
| `src/narrative.js` | Bilingual (DE/EN) language switching | `window.IDENarrative` |
| `src/explorer.js` | Interactive post-story mode: own canvas, filters, detail panel | `window.IDEExplorer` |

Each module is an IIFE (`(function () { 'use strict'; ... })()`) attaching its public surface to a `window.IDE*` namespace. There is no module bundler and no `import`/`export`; load order in `index.html` is a hard dependency rather than a mere convention.

### Load order (index.html)

1. `d3.js` (CDN)
2. `topojson-client.js` (CDN)
3. `scrollama.js` (CDN)
4. `data.js` (defines `loadData()` plus `PILLAR_COLORS`, `PILLAR_LABELS`, `TYPE_SHAPE`, `CORE_RESEARCHERS`, and related constants that later modules read)
5. `layouts.js` (layout functions, consumed by `particles.js` and `explorer.js`)
6. `canvas-utils.js` (shared canvas utilities, including map rendering)
7. `annotations.js` (SVG annotation layer)
8. `graph.js` (person graph; requires `d3` and `IDEData.CORE_RESEARCHERS`, consumed by `particles.js` and `explorer.js`)
9. `particles.js` (requires `IDEData`, `IDELayouts`, `IDECanvasUtils`, `IDEGraph`)
10. `scroll.js` (requires `IDEParticles`)
11. `narrative.js` (independent)
12. `explorer.js` (requires `IDEData`, `IDELayouts`, `IDECanvasUtils`, `IDEGraph`)
13. Bootstrap `<script>` orchestrating initialization

A module that reads a `window.IDE*` global before that global's script has run will fail silently or throw; this ordering is the module system in the absence of a real one.

## Data flow

Enrichment happens once at build time. `scripts/build.py` pulls items and collections from the Zotero API (groups/4712864), filters out notes/attachments, enriches each item (pillar via collection map, shape/radius via type map, coordinates via the staged place resolution in [data](data.md), co-authorship links), sorts by date, and writes `data/items.json`. At runtime, `src/data.js#loadData()` fetches this static file and rehydrates date strings to `Date` objects; the result is consumed by `particles.js` (scrollytelling) and `explorer.js` (Explorer), each running its own particle set and render loop against the shared enriched item array.

Rebuilding the data file requires a Zotero API key with read access to the group:

```
ZOTERO_API_KEY=xxx python scripts/build.py
```

The key is never read by the client and is not stored in the repository. Geo lookups are cached across runs in `scripts/.geo-cache.json` (gitignored).

## Rendering

Canvas 2D renders particles in two passes per frame: a fill pass with a drop shadow, then a stroke pass without one, avoiding repeated shadow-state changes. Particle shape is dispatched by `tracePath(ctx, x, y, r, shape)` in `canvas-utils.js` (circle, square, diamond, triangle). Particle position, radius, and opacity animate via lerp interpolation with a per-particle stagger delay, computed in `lerpParticles()`.

The SVG annotation layer (`#annotation-layer`) sits above the canvas with `pointer-events: none` and renders axes, gridlines, and labels via D3, kept separate from particle rendering so text stays crisp regardless of canvas scaling.

The base map (TopoJSON country borders, `world-atlas@2` from jsDelivr) renders once to an offscreen canvas, cached by a `width x height` key, and is redrawn only on resize (`invalidateMapCache()`).

Canvas elements are scaled for `devicePixelRatio`; the offscreen base-map canvas renders at 1x. Transform is applied via `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`. Both engines re-read `devicePixelRatio` on every resize, so a move to a display with a different pixel ratio re-scales the canvas instead of keeping the value read at init.

### Render-loop discipline

Both `requestAnimationFrame` loops (`particles.js#render`, `explorer.js#renderExplorer`) are self-suspending (ADR-009 in [specification](specification.md)). The shared `IDECanvasUtils.lerpParticles` snaps a particle to its target within a small convergence epsilon and returns whether any particle still moved that frame; a loop reschedules only while that flag is true and never while `document.hidden`. The epsilon is what lets the Explorer loop, which lerps with a zero snap threshold and would otherwise approach its target asymptotically forever, reach a settled state. A paused loop leaves its last frame on the canvas. A `scheduleRender` helper wakes the loop on any state change that alters the picture (layout switch, filter, hover, genesis or streamgraph scroll-progress update, resize) and on `visibilitychange` back to visible; a `visibilitychange` to hidden cancels the pending frame.

## Scroll mechanics

The side-by-side layout (25% text panel, 75% sticky canvas; ADR-004 in [specification](specification.md)) uses native CSS `position: sticky` and no scroll-pinning library. Scrollama drives step transitions: `step: '#steps .step'`, `offset: 0.5` (trigger at 50% viewport height), `progress: true`; resize handling is debounced at 250ms and calls `scroller.resize()`.

`onStepEnter` applies the layout mapped to the entered step (`LAYOUT_MAP` in `src/scroll.js`, full mapping documented in [narrative](narrative.md)) and toggles the `.is-active` / `.is-exited` CSS classes that drive step opacity. `onStepExit` deactivates the Explorer when scrolling back up past its step. A fixed progress bar (`#progress-bar`) tracks scroll position relative to the `#scrolly` container via a `scroll` event listener; a bouncing scroll indicator is shown on the intro step and hidden elsewhere via a CSS `.visible` class toggle (not inline styles, to avoid a known flicker).

## Person graph (network step)

The story and the Explorer share one network semantics through `src/graph.js` (`window.IDEGraph`), fixed as ADR-007. `computePersonGraph(items)` builds a weighted person-person co-authorship graph over a given item set. The institutional "IDE" author is excluded, items with more than ten person-creators contribute no edges (so multi-editor volumes do not manufacture cliques), and the visible nodes are the persons with at least two items that keep an edge to another visible person. On the full data this yields 65 nodes in one connected component; passing a filtered subset (Explorer) induces the person graph of those items, so year and pillar filters act on persons through their items. The figures are reproducible via `scripts/analyze_network.py` and asserted by `test/network.test.js`.

`runForceLayout` seeds node positions from a degree-ordered phyllotaxis spiral before running a fixed number of d3-force ticks, so no two nodes start coincident and the layout is deterministic for a given input. The layout is computed lazily on first entry into the network step (a resize invalidates it) rather than eagerly at init. `buildMarks` returns animatable marks that lerp into place through the shared `IDECanvasUtils.lerpParticles` pass; `drawEdges`, `drawNodes`, and `drawLabels` render the graph on canvas, with greedy label collision avoidance and ego-network highlighting on hover. Item particles stay present under the graph as faint author satellites, keeping the ADR-005 continuity without drawing a line to any invisible mark. The genesis step keeps its own item-item co-authorship fabric (`IDECanvasUtils.drawNetworkLines`), a separate codepath from the person graph.

## Genesis growth

The intro step renders a scroll-driven chronological growth. `particles.js` precomputes, once at init, each particle's normalized appearance threshold from its date across the data's date extent, and an item-to-item co-authorship edge list reduced to pairs sharing at least two creators. `scroll.js` registers `onStepProgress` and, for the intro step, converts the step element's own scroll geometry into a 0 to 1 value passed to `IDEParticles.setGenesisProgress`; this gates each particle's target opacity and radius so items grow in as simulated time reaches their date. The render loop draws the co-authorship edges via the shared `drawNetworkLines` helper, which already skips edges with an invisible endpoint. A ghost year label is maintained directly on the SVG annotation layer. `prefers-reduced-motion` short-circuits the reveal to the full end state.

## Streamgraph growth (aggregate step)

The `aggregate` step renders a scroll-driven stacked-area build (M6). `layouts.streamgraph` aggregates the dated items into pillar counts per year, builds a `d3.stack` on a zero baseline, and places every dated particle in a grain slot inside its `(year, pillar)` band, one grain per stacked unit; Events and undated items move to a dim tray. `particles.js` captures each grain's intended opacity and a per-grain `streamAppear` threshold, then draws the translucent stacked area on canvas over the grains in the render loop, so the area reads as composed from the same particles (ADR-005). `scroll.js` reuses the intro step's rect-based progress geometry, passing a 0 to 1 value to `IDEParticles.setStreamProgress`, which gates each grain by `streamAppear` and clips the area horizontally so the stack sweeps in left to right. The aggregate step carries an explicit `min-height` beyond one viewport (`style.css`) so it has the scroll runway the sweep needs. `prefers-reduced-motion` short-circuits to the full stack. The pillar filter dims non-matching bands and grains to a context layer while keeping the selected pillar opaque. The aggregation is asserted by `test/streamgraph.test.js`.

## Explorer URL state

The Explorer serializes its state into `location.hash` as `#explorer?layout=&pillar=&type=&q=&person=&ymin=&ymax=&item=`, writing only non-default parameters (ADR-008 in [specification](specification.md)). `explorer.js` owns the mechanics: `writeHash` updates the hash via `history.replaceState` on filter, layout, search, and person changes and via `history.pushState` when an item detail opens; a `popstate` listener re-applies the hash so the Back button closes the panel; `readHash`/`applyParsedState` validate every parameter against the known vocabularies and clamp the year range. On page load with a matching hash, `IDEExplorer.init` restores the state, activates the Explorer, and scrolls the section into view, bypassing the scroll story. The language is not part of the URL; it stays in `localStorage` (`narrative.js`).

## Security

No backend, no server-side attack surface; the application is a static site. The client holds no API key. A Zotero API key was previously hardcoded in `src/data.js` and `scripts/geocode.py`; both have been removed from the working tree, but the key remains present in the git history and still requires rotation by the operator (see [specification](specification.md)). Do not add a new hardcoded key anywhere in the codebase; `scripts/build.py` reads its key from the `ZOTERO_API_KEY` environment variable only.

## Accessibility

`:focus-visible` outlines on interactive elements; `role="img"` and `aria-label` on canvas elements; `aria-label` on range inputs and pillar filter buttons; `<html lang="de|en">` with CSS-based language visibility; `@media (prefers-reduced-motion: reduce)` disables animation.

The Explorer detail panel is a modal dialog (M8, ADR-009 in [specification](specification.md)): `role="dialog"`, `aria-modal="true"`, `aria-labelledby` on its title, a keydown focus trap over the panel's focusable elements, focus moved to the title on open and returned to the opening element or the canvas on close, and Escape wired to the ADR-008 history logic so it steps Back when the open item pushed an entry and closes in place on a fresh deep link.

The non-canvas data alternative is a collapsible `<details>` table in the Explorer, rendered from the same items and rebuilt on every filter change so it mirrors what the canvas draws (the full set when unfiltered). It carries a caption stating it is the accessible view, `<th scope="col">` column headers, and a `<th scope="row">` title per row; the Explorer canvas `aria-label` names the table as the accessible view. The year range stays the two native range inputs, which are keyboard-operable and carry `aria-valuetext`; a two-thumb slider was judged not worth the extra markup (ADR-009).

## Repository structure

| Path | Function |
|---|---|
| `index.html` | Entry point: six scroll steps plus Explorer markup |
| `style.css` | Design system and layout |
| `src/` | Application modules, see Components above |
| `scripts/build.py` | Data pipeline: Zotero fetch, enrichment, geo resolution, writes `data/items.json` |
| `data/items.json` | Committed, pre-built dataset the client fetches at runtime |
| `knowledge/` | This knowledge base |

## Build and deployment

No build step for the application itself; the data file is pre-built and committed. Local development serves the static files directly, for example `python3 -m http.server 8080`. Deployment is a `git push` to the branch GitHub Pages serves from. Rebuilding `data/items.json` after a change in the Zotero library is a separate, manual step (`python scripts/build.py`), run before committing.

## Related

- [INDEX](INDEX.md)
- [data](data.md)
- [specification](specification.md)
- [design](design.md)
- [narrative](narrative.md)
