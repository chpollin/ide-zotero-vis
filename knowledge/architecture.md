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
- Google Fonts: Merriweather (serif) and Inter (sans-serif).
- Canvas 2D for particle rendering, SVG for the annotation overlay (axes, gridlines, labels).

No `package.json`, no `node_modules`, no build step. Everything loads via CDN; the site deploys to GitHub Pages by pushing static files.

## Components

| Module | Responsibility | Export |
|---|---|---|
| `src/data.js` | Zotero API fetch, caching, data enrichment, shared constants (pillar/type/geo maps) | `window.IDEData` |
| `src/canvas-utils.js` | Shared canvas primitives: shape tracing, lerp interpolation, draw, hit-detection, tooltip content, base map rendering | `window.IDECanvasUtils` |
| `src/annotations.js` | SVG annotation layer: axes, gridlines, labels | `window.IDEAnnotations` |
| `src/layouts.js` | Five layout functions (cloud, timeline, clusters, network, map) | `window.IDELayouts` |
| `src/particles.js` | Scrollytelling canvas engine, network layout precomputation, pillar filter | `window.IDEParticles` |
| `src/scroll.js` | Scrollama step handling, layout dispatch, progress bar, scroll indicator | `window.IDEScroll` |
| `src/narrative.js` | Bilingual (DE/EN) language switching | `window.IDENarrative` |
| `src/explorer.js` | Interactive post-story mode: own canvas, filters, detail panel | `window.IDEExplorer` |

Each module is an IIFE (`(function () { 'use strict'; ... })()`) attaching its public surface to a `window.IDE*` namespace. There is no module bundler and no `import`/`export`; load order in `index.html` is a hard dependency, not a convention.

### Load order (index.html)

1. `d3.js` (CDN)
2. `topojson-client.js` (CDN)
3. `scrollama.js` (CDN)
4. `data.js` (defines the API layer plus `PILLAR_COLORS`, `COLLECTION_MAP`, `TYPE_SHAPE`, and related constants that later modules read)
5. `layouts.js` (layout functions, consumed by `particles.js` and `explorer.js`)
6. `canvas-utils.js` (shared canvas utilities, including map rendering)
7. `annotations.js` (SVG annotation layer)
8. `particles.js` (requires `IDEData`, `IDELayouts`, `IDECanvasUtils`)
9. `scroll.js` (requires `IDEParticles`)
10. `narrative.js` (independent)
11. `explorer.js` (requires `IDEData`, `IDELayouts`, `IDECanvasUtils`)
12. Bootstrap `<script>` orchestrating initialization

A module that reads a `window.IDE*` global before that global's script has run will fail silently or throw; this ordering is the module system in the absence of a real one.

## Data flow

Zotero API (groups/4712864) → `fetchAllItems()` paginated fetch → filter out notes/attachments → per-item enrichment (pillar via collection map, shape/radius via type map, coordinates via the staged place resolution in [data](data.md)) → sort by date → `localStorage` cache (24h TTL) → consumed by `particles.js` (scrollytelling) and `explorer.js` (Explorer), each running its own particle set and render loop against the shared enriched item array. The static-pipeline redesign that replaces this runtime fetch with a committed `data/items.json` is recorded in [specification](specification.md) as decided, not yet implemented; until then this is the live data path.

## Rendering

Canvas 2D renders particles in two passes per frame: a fill pass with a drop shadow, then a stroke pass without one, avoiding repeated shadow-state changes. Particle shape is dispatched by `tracePath(ctx, x, y, r, shape)` in `canvas-utils.js` (circle, square, diamond, triangle). Particle position, radius, and opacity animate via lerp interpolation with a per-particle stagger delay, computed in `lerpParticles()`.

The SVG annotation layer (`#annotation-layer`) sits above the canvas with `pointer-events: none` and renders axes, gridlines, and labels via D3, kept separate from particle rendering so text stays crisp regardless of canvas scaling.

The base map (TopoJSON country borders, `world-atlas@2` from jsDelivr) renders once to an offscreen canvas, cached by a `width x height` key, and is redrawn only on resize (`invalidateMapCache()`).

Canvas elements are scaled for `devicePixelRatio`; the offscreen base-map canvas renders at 1x. Transform is applied via `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`.

## Scroll mechanics

The side-by-side layout (25% text panel, 75% sticky canvas; ADR-004 in [specification](specification.md)) uses native CSS `position: sticky`, not a scroll-pinning library. Scrollama drives step transitions: `step: '#steps .step'`, `offset: 0.5` (trigger at 50% viewport height), `progress: true`; resize handling is debounced at 250ms and calls `scroller.resize()`.

`onStepEnter` applies the layout mapped to the entered step (`LAYOUT_MAP` in `src/scroll.js`, full mapping documented in [narrative](narrative.md)) and toggles the `.is-active` / `.is-exited` CSS classes that drive step opacity. `onStepExit` deactivates the Explorer when scrolling back up past its step. A fixed progress bar (`#progress-bar`) tracks scroll position relative to the `#scrolly` container via a `scroll` event listener; a bouncing scroll indicator is shown on the intro step and hidden elsewhere via a CSS `.visible` class toggle (not inline styles, to avoid a known flicker).

## Network precomputation

The scrollytelling network layout precomputes a bipartite force simulation (item nodes and creator nodes, excluding the institutional "IDE" author) once via `precomputeNetworkLayout()`, running a fixed number of simulation ticks ahead of time rather than ticking live during scroll. Positions are cached and rescaled to canvas size per render. The Explorer runs an independent, item-to-item network (linked by shared creators, not bipartite) with its own simulation parameters.

## Security

No backend, no server-side attack surface; the application is a static site. The one real exposure is the hardcoded Zotero API key in `src/data.js` and `scripts/geocode.py`, committed to the repository. This is a known leak with a decided fix (moving the key to a build-time environment variable, see [specification](specification.md)); until the static pipeline lands, the key must not be copied into further files or redistributed, since doing so widens the surface that needs rotation later.

## Accessibility

`:focus-visible` outlines on interactive elements; `role="img"` and `aria-label` on canvas elements; `aria-label` on range inputs and pillar filter buttons; `tabindex="-1"` with `focus()` management on the detail panel; `<html lang="de|en">` with CSS-based language visibility; `@media (prefers-reduced-motion: reduce)` disables animation. Known gaps (URL-addressable filter state, a real dialog with focus trap for the detail panel, a screen-reader data alternative to the canvas views) are tracked as part of the planned redesign in [specification](specification.md).

## Repository structure

| Path | Function |
|---|---|
| `index.html` | Entry point: six scroll steps plus Explorer markup |
| `style.css` | Design system and layout |
| `src/` | Application modules, see Components above |
| `scripts/geocode.py` | Offline Wikidata geocoding, optional |
| `data/` | Local, optional geocoding output; not committed |
| `knowledge/` | This knowledge base |

## Build and deployment

No build step. Local development serves the static files directly, for example `python3 -m http.server 8080`. Deployment is a `git push` to the branch GitHub Pages serves from.

## Related

- [INDEX](INDEX.md)
- [data](data.md)
- [specification](specification.md)
- [design](design.md)
- [narrative](narrative.md)
