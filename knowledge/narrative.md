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

The story unfolds in seven scroll-triggered steps (`data-step` attributes in `index.html`), each activating one canvas layout from [architecture](architecture.md). This document is the per-step reference; scroll mechanics (Scrollama config, sticky layout, progress bar) live in [architecture](architecture.md).

## LAYOUT_MAP (src/scroll.js)

```js
const LAYOUT_MAP = {
  intro: 'genesis',
  timeline: 'timeline',
  pillars: 'clusters',
  aggregate: 'streamgraph',
  network: 'network',
  geography: 'map',
  explorer: 'cloud'
};
```

There is no dedicated `genesis` layout function in `layouts.js`. The `intro` step reuses `IDELayouts.timeline()` for its positions, then reveals items chronologically as scroll progress on the intro step drives simulated time across the data's date extent (M2 in [plan](plan.md)). `src/scroll.js` derives the intro step's own scroll geometry into a 0 to 1 progress value and hands it to `IDEParticles.setGenesisProgress`; each item becomes visible once simulated time reaches its date, its opacity and radius growing in through the shared lerp pass. Co-authorship hairlines connect items that share creators and are drawn by `IDECanvasUtils.drawNetworkLines`, which skips any edge with an invisible endpoint so a line never reaches into empty space. Under `prefers-reduced-motion: reduce` the reveal is skipped and the full end state renders at once.

## Steps

| # | data-step | Layout | Description |
|---|---|---|---|
| 1 | `intro` | genesis (= timeline positions) | Chronological growth. Items appear as scroll progress advances simulated time from 2008, co-authorship hairlines grow with them, a ghost year label tracks simulated time. |
| 2 | `timeline` | timeline | Pillar swim-lanes (Schools, SIDE, RIDE) via `d3.scaleBand`, SIDE in the middle lane. x encodes the true item date (`d3.scaleTime`); a deterministic beeswarm dodges items vertically inside the lane so same-date columns stay overlap-free. Secondary items (Events, Varia) sit in a dimmed strip above the axis. Undated items form a compact grid tray, bottom right. |
| 3 | `pillars` | clusters | Five compact spiral clusters at fixed positions, one per pillar, each annotated with an item count and pillar label. No time axis. |
| 4 | `aggregate` | streamgraph | Zero-baseline stacked area of the pillar counts per year (2008 to 2024). Each dated item flies to a grain slot inside its `(year, pillar)` band, one grain per stacked unit, and dims; the translucent area is drawn over the grains so the aggregate reads as composed from the same particles (ADR-005). Bands carry inline pillar labels at their thickest point; a y-axis reads items per year, an x-axis the biennial years. Events and the undated items sit in a dim tray, since neither lands on the year axis. Scroll progress sweeps the build left to right. |
| 5 | `network` | network | Weighted person graph (ADR-007). Each node is a researcher, node size encodes publication count, each edge is co-authorship weighted by shared items. The core researchers (`CORE_RESEARCHERS` in [data](data.md)) render as filled ink marks, the periphery as lighter hollow marks. Item particles dim to faint author satellites under the graph. Hover highlights a node's ego network and shows a tooltip (name, publication count, active span). Labels are placed greedily on canvas, avoiding overlap. |
| 6 | `geography` | map | `d3.geoMercator`, centred on `[10.5, 50.5]`. TopoJSON base map of Europe. City labels for places with two or more items; items without coordinates form a horizontal row at the bottom. |
| 7 | `explorer` | cloud | Activates `#explorer-section`: own canvas, layout buttons, year/pillar filters, detail panel. |

## Layout algorithms

| Layout | Algorithm |
|---|---|
| `cloud` | Phyllotaxis spiral (golden angle) |
| `timeline` | x = date (`d3.scaleTime`), y = pillar band (`d3.scaleBand`) with a deterministic beeswarm dodge inside the lane |
| `clusters` | Spiral around fixed pillar centres |
| `streamgraph` | `d3.stack` of pillar counts per year on a zero baseline; grains packed one per stacked unit inside each `(year, pillar)` band; area filled on canvas over the grains |
| `network` | Shared person graph (`window.IDEGraph`), deterministic force layout seeded by degree, computed lazily on step entry |
| `map` | `d3.geoMercator` projection |

The streamgraph uses a zero baseline over a wiggle offset. Only three pillars carry weight in the temporal view (Schools 178, SIDE 137, RIDE 108 dated items), while Varia leaves a thin trace and Events are entirely undated, so honest per-year totals matter more than a symmetric silhouette, and the total envelope carries the intensification the timeline step sets up. The stacking order is Schools, SIDE, RIDE, Varia, Events from the bottom, which puts the early Schools base at the baseline and stacks the later RIDE growth above it. Bands below a minimum thickness carry no inline label, so the near-empty Varia and Events traces do not print an overlapping tag.

Timeline x-position is strictly date-true. Every dated item sits at `x(date)` on the `d3.scaleTime`; there is no year binning and no rightward drift. A deterministic symmetric beeswarm (`beeswarmOffsets` in `src/layouts.js`) dodges items vertically inside their pillar lane, placing each at the y offset nearest the lane centre that clears all already-placed neighbours, so a lane never overlaps and the result depends only on the input order (items are sorted by date, then id). Dates in the source are often year-only, which produces tall same-date columns (about 36 SIDE items share 2011). SIDE therefore takes the middle lane so its columns extend into the adjacent lanes, which are empty on those dates, and the mark radius scales down per view so the tallest column fits the canvas height. Undated items move to a compact grid tray in the bottom-right, a quieter form than the earlier spiral.

## Pillar filter

Filter buttons (`.sf-btn` in `#scrolly-filter`, positioned top-right of the sticky canvas): All, Lehre (Schools), Rezensionen (RIDE), Forschung (SIDE), Events. Non-matching particles dim to `targetOpacity: 0.08` at half radius; matching particles are unaffected. `resetPillarFilter()` runs on every layout change (`applyLayout()`), so a filter does not persist across steps.

On the streamgraph step the filter keeps the matching pillar band and its grains at full opacity and dims every other band to a faint context layer (area alpha 0.1, grains 0.04), so the surrounding bands stay readable for comparison while the selected pillar stands out (FR-02).

The person graph carries no pillar dimension, so the story hides the pillar filter on the network step (`toggleScrollyFilter(false)`, an `.is-hidden` class on `#scrolly-filter`) and shows it again on every other step. The Explorer resolves the same tension differently. It carries an independent set of pillar filter buttons and its own year-range sliders, and in its network layout the pillar and year filters act on persons through their items. The person graph is recomputed over the filtered item set, so a person appears only when it has enough items in the filter window and edges follow. This keeps one shared graph function while letting the exploratory view reshape the graph by pillar.

## Annotation dispatch

| Layout | Annotations |
|---|---|
| timeline | X-axis (biennial ticks), coloured pillar labels, vertical gridlines, "no date" label |
| genesis | Same as timeline, plus a large faint mono year label tracking simulated time and co-authorship hairlines between visible items |
| clusters | Large item count plus pillar name per cluster |
| streamgraph | X-axis (biennial year ticks), horizontal gridlines with numeric y ticks, a "items per year" y-axis title, inline coloured pillar labels at each band's thickest point, "undated" tray label |
| network | Person surname labels drawn on canvas by `window.IDEGraph`, greedily placed to avoid overlap; unplaced labels appear on hover |
| map | City labels for places with two or more items, "no place" label |

All labels render bilingually (DE/EN) via `IDENarrative.getLanguage()`.

## Explorer activation

The `explorer` step fires a `explorer-activate` custom event on step enter, revealing `#explorer-section`. Scrolling back up past the step fires `explorer-deactivate`. The Explorer then runs independently of the scroll sequence until deactivated. A `#explorer` hash on page load is the second entry route (M7, ADR-008 in [specification](specification.md)); it activates the Explorer directly, scrolls the section into view, and restores the serialized layout, filters, search term, and item selection, so a shared deep link lands on the exact view instead of the story's start.

Inside the Explorer, a debounced search field matches titles and creator names diacritic-insensitively, a type facet filters on the four shape categories with the legend glyphs, and clicking a person node in the network layout both opens the person's detail panel and sets a person filter, shown as a chip with a remove control. Search and every filter reduce the shown item set; the dim-in-place behaviour stays specific to the story's pillar filter.

## Related

- [INDEX](INDEX.md)
- [specification](specification.md)
- [architecture](architecture.md)
- [design](design.md)
