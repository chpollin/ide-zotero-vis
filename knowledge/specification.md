---
title: Specification
project:
  name: IDE Zotero Data Story
  repository: https://github.com/chpollin/ide-zotero-vis
method:
  name: Promptotyping
  url: https://lisa.gerda-henkel-stiftung.de/digitale_geschichte_pollin
status: complete
created: 2026-07-10
updated: 2026-07-10
language: en
topics: ["[[Requirements Engineering]]", "[[Decision Records]]"]
related: [INDEX, data, architecture, design, narrative, journal]
---

This document consolidates what the Data Story is meant to do, why it is built the way it is, and which changes have already been decided but not yet implemented. Requirements are static; decisions grow monotonically and are never rewritten in place.

## Requirements

- FR-01: The story presents the IDE's publication history (2008 to 2024) as a scrollytelling sequence of seven narrative steps, each triggering a distinct canvas layout. Acceptance: each step in `index.html` maps to a layout via `LAYOUT_MAP` in `src/scroll.js`.
- FR-02: Every scrollytelling view supports filtering by pillar. Acceptance: pillar buttons dim non-matching particles without removing them from the layout.
- FR-03: After the scroll sequence, the story hands off to an interactive Explorer with free layout switching, free-text search over titles and creators, year, pillar, type, and person filters, a detail panel per item, and URL-addressable state (`location.hash`) that restores layout, filters, search, and selection on load.
- FR-04: The interface is bilingual (German default, English toggle), driven by CSS-based language visibility.
- NFR-01: No build step. The site deploys by pushing static files to GitHub Pages. Acceptance: no `package.json`, no bundler, no transpilation step in the repository.
- NFR-02: Accessibility baseline: focus-visible outlines on interactive elements, `role="img"` and `aria-label` on canvas elements, the detail panel as a modal dialog (`role="dialog"`, `aria-modal`, focus trap, focus return, Escape to close), a non-canvas data-table alternative rendered from the same items, and `prefers-reduced-motion` respected. Acceptance: the dialog traps Tab and returns focus on close; the table exposes caption, column, and row headers and mirrors the active Explorer filters (ADR-009).

## Functional scope

### Scrollytelling sequence

Purpose. Narrates the IDE's history through seven scroll-triggered steps (intro, timeline, pillars, aggregate, network, geography, explorer handoff).

Data basis. The full filtered and enriched item set from [data](data.md).

Interaction. Scroll position drives layout transitions (Scrollama); pillar filter buttons available per view.

Limits. Genesis (the intro step) reuses the timeline layout rather than a dedicated growth animation; see the redesign decision below. Full step-by-step detail is in [narrative](narrative.md).

### Explorer

Purpose. Free exploration of the dataset after the guided narrative.

Data basis. Same item set, independently filtered by year range, pillar, type, person, and search term.

Interaction. Layout buttons (cloud, timeline, clusters, network, map), a debounced diacritic-insensitive search field over titles and creator names, a type facet over the four shape categories, year sliders, pillar buttons, a person filter set by clicking a person node in the network layout (shown as a removable chip), and click-to-detail. The full state serializes into `location.hash` (ADR-008), so a filtered, selected view survives reload via its URL; the detail panel offers a copy-link button for that deep link.

Robustness. The detail panel is a modal dialog with a focus trap and focus return, Escape closes it in step with the Back button, a collapsible non-canvas data table mirrors the active filters as the accessible view, and both render loops pause once particle motion converges and while the tab is hidden (M8, ADR-009). Further build-out of the geography view stays out of scope.

## Decisions

### ADR-001 No React

Context. Choosing an application framework for a scrollytelling data visualization.

Decision. Vanilla JavaScript (ES6+) with IIFE modules, no framework.

Rationale. Scrollytelling needs direct DOM manipulation for scroll triggers; the particle engine renders to canvas rather than the DOM, so a virtual DOM buys nothing; the project stays deployable with no build or transpilation step; comparable editorial data stories (The Pudding) are built the same way.

Effect. The codebase stayed small and dependency-free; onboarding a new contributor requires no toolchain setup.

### ADR-002 Canvas instead of SVG for particles

Context. Rendering several hundred animated particles per view.

Decision. Canvas 2D for particles, with an SVG overlay layer reserved for axes, gridlines, and labels.

Rationale. SVG degrades under animation at this particle count; canvas gives direct access to shadow rendering (`ctx.shadowBlur`) and smooth `requestAnimationFrame`-driven interpolation; hover detection is distance-based rather than per-DOM-node.

Effect. Rendering stays smooth; hit-testing and tooltips are implemented once in `canvas-utils.js` and shared between the scrollytelling and Explorer engines.

### ADR-003 GSAP removed

Context. The side-by-side layout (25% text panel, 75% sticky canvas) originally used GSAP ScrollTrigger for pinning.

Decision. Replace GSAP ScrollTrigger with native CSS `position: sticky`.

Rationale. Native sticky positioning is sufficient for a fixed side-by-side layout and removes an external dependency (~80KB).

Effect. GSAP and its CDN tag were removed entirely (2026-03-06); Scrollama remains for step-triggered layout changes.

### ADR-004 Side-by-side layout with a persistent text panel

Context. Choosing between an overlay-on-visualization pattern (common in scrollytelling) and a permanently visible text column.

Decision. 25% left text panel, always visible, next to a 75% sticky canvas on the right.

Rationale. Keeps the narrative text readable at all times instead of overlaying and potentially obscuring the visualization; degrades to a stacked overlay layout with backdrop blur on narrow viewports.

Effect. Narrative and visualization coexist without occlusion on desktop; mobile keeps the overlay pattern for space reasons.

### ADR-005 One dataset, many perspectives through particle transitions

Context. Choosing the story's core visual metaphor.

Decision. The same set of particles rearranges across layouts (timeline, clusters, network, map, cloud); shape encodes publication type throughout.

Rationale. Coherence ("these are the same data points") paired with a narrative shift ("now I see them differently") is the intended reading experience, inspired by The Pudding's bubble-rearrangement pattern.

Effect. Particle identity (id, shape, colour) persists across every layout transition; only target position, radius, and opacity change.

### ADR-006 Editopia design language

Context. The story carried a "light editorial" design (Merriweather serif plus Inter, warm muted accents). The operator decided the project should adopt the design of the Editopia 2026 conference site (https://editopia2026.i-d-e.de/, repo `i-d-e/editopia2026`), the IDE's current public visual identity.

Decision. Adopt the Editopia design language for all UI chrome: strictly monochrome surfaces (ink black, paper white, off-white `#F4F4F4`, greys), Inter for text and headings (weight 500 headings, negative letter-spacing), JetBrains Mono uppercase for labels, metadata, navigation, and numbers, hairline black borders and 8/12px radii instead of shadows, hover as inversion. Merriweather is removed entirely.

Rationale. Visual consistency with the IDE's public presence; the archival, data-centred character of the mono-label language suits a bibliography story better than the literary serif tone.

Effect. Four deliberate deviations keep the visualization readable and are binding for the implementation: data marks keep their categorical pillar colours (colour is an encoding channel, only the chrome goes monochrome); the canvas stage stays light (off-white), with black inversion reserved for small UI; axes and gridlines keep fine grey hairlines instead of solid black frames; radii apply to panels, buttons, and tooltips while data marks and dense toolbars stay crisp. Token values, the pillar palette, and contrast figures are specified in [design](design.md); implementation is milestone M1 in [plan](plan.md).

### ADR-007 Person graph for the network view

Context. The redesign (§1 Narrative core) proposed rebuilding the network view as a person graph with authors as visible nodes and co-authorship as edges, contingent on first checking the real data for legibility. The story currently draws a bipartite item-and-creator graph, the Explorer an item-item graph, both drawing lines between points that carry no visible node. Milestone M4 ran that check with `scripts/analyze_network.py` against the frozen `data/items.json` (441 items, 321 distinct persons once the institutional author "IDE" is excluded as `buildCoAuthorshipLinks` already does). The unfiltered person-person graph has 321 nodes and 1658 co-authorship edges (weight is the count of shared items), density 0.032, one dominant component of 279 nodes (86.9%) beside 29 isolated persons and a scatter of small components. Degree runs from 0 through a median of 4 to 143 for the most connected researcher. Only 18.8% of edges reach weight 2 or higher. Thirteen items list more than ten person-creators, up to 29 on a single volume, and these multi-editor volumes generate 44.3% of all edges because every co-editor pair becomes an edge. Applying a ten-creator cap on edge formation together with a two-item threshold on persons yields 65 nodes in a single connected component, density 0.128, degree median 6, with 36.7% of edges at weight 2 or higher. A weight-2 filter alone gives 54 nodes, a three-item person threshold 40 nodes; every threshold lands inside a legible 30 to 120 node range and keeps one dominant connected structure.

Decision. Rebuild the network view for both story and Explorer (M5) as a weighted person graph. Nodes are persons with the institutional author excluded, node size encodes publication count, edges encode co-authorship weighted by shared items. Items with more than ten person-creators are excluded from edge formation so that multi-editor volumes do not manufacture cliques. The visible node set is the persons with at least two items, roughly 65 nodes forming one connected component. The bipartite item-and-creator graph and the item-item graph are retired.

Rationale. The person graph becomes legible after a plain threshold and carries a readable core-periphery structure, the `CORE_RESEARCHERS` at the centre of the connected component with occasional contributors on the periphery. The item-item graph offers no comparable reading, it produces a hairball in which the multi-editor volumes dominate and no single node is nameable. The mega-clique cap is required because close to half of the unfiltered edges are an artefact of joint volumes rather than a signal of collaboration.

Effect. M5 implements one person-graph semantics shared by story and Explorer, and every drawn edge connects two visible person nodes. Items stay reachable on demand through the person node, where the detail panel lists a person's items and hover highlights the ego-network. The excluded multi-editor volumes stay present in every other view (timeline, clusters, map, Explorer item lists); only their spurious co-authorship edges are dropped. The supporting figures are reproducible via `scripts/analyze_network.py`.

### ADR-008 URL-addressable Explorer state

Context. The Explorer had no shareable state; a filtered, selected view was lost on reload (specification §3, milestone M7). Options were the hash fragment against query-string routing, and replaceState against pushState for updates.

Decision. Serialize the Explorer state into `location.hash` in the form `#explorer?layout=&pillar=&type=&q=&person=&ymin=&ymax=&item=`, writing only non-default parameters. Filter, layout, search, and person changes update the hash via `history.replaceState`, so slider drags and keystrokes do not flood the history; opening an item detail uses `history.pushState`, so the browser Back button closes the panel, and a `popstate` listener re-applies the hash. A hash present on page load activates the Explorer directly, scrolls the section into view, and restores the serialized state. Parameters are validated against the known layout, pillar, and type vocabularies and the year range is clamped, so a hand-edited hash cannot break the view. The search and the person, type, pillar, and year filters all reduce the particle set, consistent with the Explorer's pre-M7 behaviour where year and pillar already removed non-matching items; the story's dim-in-place pattern stays specific to the scrollytelling pillar filter (FR-02). The language stays in `localStorage` and out of the URL.

Rationale. The hash needs no server cooperation on GitHub Pages and keeps deep links copy-pasteable. One history entry per opened item matches the user expectation that Back undoes the last navigation-sized action, while filter tuning is one continuous gesture. Reducing the set keeps the Explorer layouts honest; a beeswarm or person graph over dimmed-but-present items would still shape itself around invisible data.

Effect. A filtered, selected Explorer state survives reload via its URL (M7 exit condition). Item detail links render only when `item.url` exists, since the private Zotero group has no public item page; a copy-link button in the detail panel copies the hash deep link instead. Clicking a person node in the Explorer network sets the person filter and shows a removable chip; typing a name into the search reaches the same items through creator matching.

### ADR-009 Scripted modal dialog and render-loop discipline

Context. M8 required the Explorer detail panel to become a real dialog (Escape, focus trap, focus return) that stays consistent with the M7 URL state, where opening an item pushes a history entry so Back closes the panel (ADR-008). The web guideline prefers the native `<dialog>` with `showModal()` for its built-in focus trap and backdrop. M8 also required both `requestAnimationFrame` loops to stop while nothing animates and while the tab is hidden, but the Explorer loop lerps with a zero snap threshold and so approaches its target asymptotically and never reports itself settled.

Decision. Keep the panel as a scripted `role="dialog"` element with `aria-modal="true"`, `aria-labelledby` on its title, a keydown focus trap, and focus return to the opening element or the canvas. Escape steps history back only when the open item pushed an entry and closes in place otherwise, so a fresh deep link stays on the page. Give the shared lerp pass a convergence epsilon that snaps a particle within a small distance of its target and returns whether any particle still moved, so each loop reschedules only while something animates and halts on `visibilitychange` to hidden. Re-read `devicePixelRatio` on every resize in both engines. Keep the two native range inputs as the year control rather than building a two-thumb slider, since the native inputs are already keyboard-operable and expose their value range.

Rationale. The native `<dialog>` renders as a centred modal with its own backdrop and its own Escape handling, which would fight both the right-edge side-panel design and the ADR-008 pushState/popstate integration. A scripted dialog keeps the existing visual design and a single close path through the hash. The convergence epsilon is the smallest change that lets a threshold-zero loop reach a settled state, so idle and hidden pauses become detectable without reworking the interpolation. A bespoke two-thumb slider would add markup and pointer maths for an accessibility gain the native inputs already deliver.

Effect. The panel exposes dialog semantics to assistive technology, traps Tab, returns focus on close, and closes on Escape as the Back button does. Both loops idle on convergence and while hidden, and wake on a new layout, filter, hover, scroll-progress update, resize, or return to visibility. A display change that alters `devicePixelRatio` re-scales the canvas. The deviation from the native-dialog default is recorded here per the web guideline's justification requirement.

## Static data pipeline (implemented 2026-07-10)

Context. Until this change, `src/data.js` fetched the Zotero group library live on every visit, with a hardcoded API key (`API_KEY` constant) as the only means of reading the private group; `scripts/geocode.py` held the same key for its offline geocoding run. The group is private and returns HTTP 403 without a key (verified). The underlying dataset is frozen (last change 2024-05), so a live fetch bought no freshness. The live fetch also cost load time on every visit and made the project unforkable without first obtaining a working key.

Decision. Introduce a build script, `scripts/build.py`, that pulls items from the Zotero API once, enriches them (pillar assignment, geo resolution via a gazetteer then Wikidata, co-author links), and writes a committed `data/items.json`. The client (`src/data.js`) reads this static file instead of calling the Zotero API at runtime. The API key moves out of the client entirely and is read by the build script from the environment variable `ZOTERO_API_KEY`. `scripts/geocode.py` is removed, its geocoding logic folded into `scripts/build.py`.

Consequence. The key formerly hardcoded in `src/data.js` and `scripts/geocode.py` is present in the git history regardless of its removal from the working tree; it still requires rotation by the operator (regenerating the Zotero API key), since removing it from the client alone does not invalidate it.

Status. Implemented 2026-07-10. `src/data.js` fetches `data/items.json`; `scripts/build.py` is the only component that talks to the Zotero API and requires `ZOTERO_API_KEY`. See [data](data.md) and [architecture](architecture.md) for the current pipeline, and [journal](journal.md) for the migration.

## Visualization redesign (implemented 2026-07-10)

### 1. Narrative core

The genesis intro becomes a true temporal growth: items appear chronologically as the user scrolls, co-authorship lines grow in step with the items they connect, and scroll progress drives simulated time. Today genesis only calls the `timeline` layout with a slower particle stagger and draws no lines.

The timeline view becomes strictly data-faithful, with x-position encoding the item's actual date. The current year-binning, in which items drift rightward within a bin, is dropped. Where item density requires it, a beeswarm arrangement replaces binning so items keep their true date while avoiding overlap.

The network view is rebuilt, preferably as a person graph with authors as visible nodes and co-authorship as edges, rather than the current bipartite item-and-creator graph. This is contingent on checking the redesign against the real co-authorship data first, to confirm the resulting graph is legible and not a dense, uninformative mass.

Status. Implemented across M2 (genesis growth), M3 (data-faithful timeline beeswarm), M4 (legibility check, ADR-007), and M5 (person graph shared by story and Explorer). See [narrative](narrative.md) and [architecture](architecture.md).

### 2. New aggregate view (implemented 2026-07-10)

A streamgraph of item types or pillars over time, as its own scroll step, complementing the per-item views with an aggregate reading.

Status. Implemented as the `aggregate` step (M6). It draws a zero-baseline stacked area of the five pillar counts per year (2008 to 2024) on the canvas, with the dated particles flying into grain slots inside their `(year, pillar)` band so the aggregate stays visibly composed from the same items (ADR-005). Scroll progress sweeps the build left to right, mirroring the genesis step; `prefers-reduced-motion` renders the full stack at once. The pillar filter keeps the selected band opaque and dims the others to a context layer (FR-02). The zero baseline was chosen over a wiggle silhouette because only three pillars carry temporal weight, so a readable per-year total serves the "shifting output" reading better than a symmetric shape. See [narrative](narrative.md) for the step and [architecture](architecture.md) for the render path.

### 3. Explorer and robustness

Free-text search, type and person filters, URL-addressable filter state, a detail panel implemented as a proper dialog (Escape to close, focus trap), a screen-reader-accessible data alternative to the canvas views, and pausing the `requestAnimationFrame` loop once particle motion has converged or the tab is hidden (`visibilitychange`).

Status. Implemented. Search, the type and person facets, and the URL state landed with M7 (ADR-008); detail links render only when the item carries a resolving URL, with a copy-link button for the hash deep link. M8 (ADR-009) made the detail panel a modal dialog with a focus trap, focus return, and Escape-as-Back, added a collapsible non-canvas data table that mirrors the active filters, and paused both render loops on convergence and on a hidden tab, with a `devicePixelRatio` re-read on resize. The year control stays the two native range inputs with ARIA value text.

### 4. Explicitly excluded

Further build-out of the map/geography view is out of scope for this redesign.

### 5. Ambition

The redesign targets a distinctive UI and visual design. A like-for-like port of the current views would fall short of that goal.

Status. Implemented across M0 to M8. The narrative core (§1), the aggregate view (§2), and the Explorer robustness work (§3) are all in the running site; the current scrollytelling and Explorer behaviour is described in [narrative](narrative.md) and [architecture](architecture.md).

## Related

- [INDEX](INDEX.md)
- [data](data.md)
- [architecture](architecture.md)
- [design](design.md)
- [narrative](narrative.md)
- [journal](journal.md)
