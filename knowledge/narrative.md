---
title: Narrative Structure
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
topics: ["[[Scrollytelling]]", "[[Information Visualisation]]"]
related: [INDEX, specification, architecture, design]
---

The story unfolds in six scroll-triggered steps (`data-step` attributes in `index.html`), each activating one canvas layout from [architecture](architecture.md). This document is the per-step reference; scroll mechanics (Scrollama config, sticky layout, progress bar) live in [architecture](architecture.md).

## LAYOUT_MAP (src/scroll.js)

```js
const LAYOUT_MAP = {
  intro: 'genesis',
  timeline: 'timeline',
  pillars: 'clusters',
  network: 'network',
  geography: 'map',
  explorer: 'cloud'
};
```

There is no dedicated `genesis` layout function in `layouts.js`. The `intro` step calls `IDELayouts.timeline()` with a slower particle stagger (`GENESIS_PARTICLE_STAGGER = 25ms` vs. the normal `PARTICLE_STAGGER = 12ms`) rather than growing the network over time. Turning genesis into a true chronological growth animation with co-authorship lines is decided but not implemented, see [specification](specification.md).

## Steps

| # | data-step | Layout | Description |
|---|---|---|---|
| 1 | `intro` | genesis (= timeline) | Slow progressive reveal of pillar swim-lanes plus a year axis. No network lines drawn. |
| 2 | `timeline` | timeline | Pillar swim-lanes (Schools, RIDE, SIDE) via `d3.scaleBand`; items binned per year within a lane in a 4-row grid. Secondary items (Events, Varia) shown dimmed at the bottom. Undated items form a small spiral, bottom right. |
| 3 | `pillars` | clusters | Five compact spiral clusters at fixed positions, one per pillar, each annotated with an item count and pillar label. No time axis. |
| 4 | `network` | network | Bipartite force-directed graph (items and creators). The eight core researchers (`CORE_RESEARCHERS` in [data](data.md)) are shown at full opacity, the rest dimmed. Creator centroid labels via the SVG annotation layer. |
| 5 | `geography` | map | `d3.geoMercator`, centred on `[10.5, 50.5]`. TopoJSON base map of Europe. City labels for places with two or more items; items without coordinates form a horizontal row at the bottom. |
| 6 | `explorer` | cloud | Activates `#explorer-section`: own canvas, layout buttons, year/pillar filters, detail panel. |

## Layout algorithms

| Layout | Algorithm |
|---|---|
| `cloud` | Phyllotaxis spiral (golden angle) |
| `timeline` | x = date (`d3.scaleTime`), y = pillar band (`d3.scaleBand`) |
| `clusters` | Spiral around fixed pillar centres |
| `network` | Precomputed force-simulation positions, rescaled to canvas |
| `map` | `d3.geoMercator` projection |

Timeline x-position is year-binned today rather than strictly date-true; items within a bin drift rightward to avoid overlap. Replacing the binning with a beeswarm arrangement that keeps true dates is part of the planned redesign in [specification](specification.md).

## Pillar filter

Filter buttons (`.sf-btn` in `#scrolly-filter`, positioned top-right of the sticky canvas): All, Lehre (Schools), Rezensionen (RIDE), Forschung (SIDE), Events. Non-matching particles dim to `targetOpacity: 0.08` at half radius; matching particles are unaffected. `resetPillarFilter()` runs on every layout change (`applyLayout()`), so a filter does not persist across steps. In the network layout, core-researcher highlighting takes precedence over the pillar filter and is not overridden by it. The Explorer carries an independent set of pillar filter buttons and its own year-range sliders.

## Annotation dispatch

| Layout | Annotations |
|---|---|
| timeline / genesis | X-axis (biennial ticks), coloured pillar labels, vertical gridlines, "no date" label |
| clusters | Large item count plus pillar name per cluster |
| network | Surname labels at the centroid of each core researcher's items |
| map | City labels for places with two or more items, "no place" label |

All labels render bilingually (DE/EN) via `IDENarrative.getLanguage()`.

## Explorer activation

The `explorer` step fires a `explorer-activate` custom event on step enter, revealing `#explorer-section`. Scrolling back up past the step fires `explorer-deactivate`. The Explorer then runs independently of the scroll sequence until deactivated.

## Related

- [INDEX](INDEX.md)
- [specification](specification.md)
- [architecture](architecture.md)
- [design](design.md)
