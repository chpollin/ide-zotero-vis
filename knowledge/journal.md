---
title: Journal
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
related: [INDEX, specification, plan]
---

This journal records the project's iterations in compact Goal/Course/Outcome entries. Detail lives in the git history and the sibling documents; entries before 2026-07-10 are reconstructed retrospectively.

## Entries

### 2025-05-21 Explorer-first origin

Goal. Stand up an interactive Zotero explorer for the IDE library.

Course. Early commits build an Explorer with filters and marker clustering against the live Zotero API, add root-level docs, and set up GitHub Pages.

Outcome. A working Explorer prototype, predating the scrollytelling narrative and the `knowledge/` folder.

### 2026-03-06 Scrollytelling redesign and dead code removal

Goal. Turn the Explorer prototype into a guided scrollytelling data story and clean up dead code.

Course. Three commits (`f758039`, `eecc30d`, `bcafdec`) remove GSAP and dead era logic, introduce the side-by-side layout with a genesis intro concept, extract shared canvas utilities, fix a cache mutation bug, and consolidate the root docs into a new `knowledge/` folder.

Outcome. Side-by-side scrollytelling layout and the first eight-file knowledge base in place.

### 2026-03-19 Shape encoding, semantic labels, annotations

Goal. Move from size-only encoding to a richer visual language with annotations in every view.

Course. `5d56eab` adds shape encoding, the SVG annotation layer, pillar filter buttons, bilingual semantic labels, the TopoJSON base map, and core-researcher highlighting; `scripts/geocode.py` is added for Wikidata geo enrichment.

Outcome. The visual and narrative baseline the redesign now builds on.

### 2026-07-10 Documentation restructuring and redesign decisions

Goal. Bring `knowledge/` in line with the Promptotyping Documents convention and record informally accumulated decisions.

Course. The eight numbered knowledge files are consolidated into function-named documents with convention frontmatter, redundancies are deduplicated to one location each, and volatile counts become qualitative statements. The static-pipeline and visualization-redesign decisions are recorded in [specification](specification.md).

Outcome. Convention-compliant knowledge base; both decisions documented, neither yet implemented.

### 2026-07-10 Static data pipeline (M0)

Goal. Stop fetching the Zotero API at runtime and remove the hardcoded API key from the working tree.

Course. `scripts/build.py` replaces `scripts/geocode.py` and writes the committed `data/items.json` with all enrichment (pillar, geo, co-authorship links) done at build time; `src/data.js` becomes a static loader; the key is read only from `ZOTERO_API_KEY` at build time.

Outcome. 441 items (65.5% geocoded, 1671 co-authorship links); the site runs offline from the committed file. Key rotation remains an operator task since the old key stays in git history.

Dead End. Two pre-existing source-data defects surfaced and are documented in [data](data.md): a corrupted place string in Zotero and an ambiguous Wikidata "Halle" resolution.

### 2026-07-10 Editopia design transfer (M1)

Goal. Move the UI chrome to the Editopia 2026 design language, milestone M1 in [plan](plan.md).

Course. `style.css`, the font loading, and the pillar palette move to the Editopia language as fixed in ADR-006 and specified in [design](design.md); annotations and Explorer follow; the four recorded deviations hold.

Outcome. No serif loads, CSS tokens and `PILLAR_COLORS` are identical, all pillar colours clear the documented contrast threshold (`f027138`).

### 2026-07-10 Genesis growth (M2)

Goal. Make the intro step deliver its promise of a network growing over time with co-authorship lines.

Course. Scroll geometry on the intro step drives simulated time across the date extent, revealing items chronologically and drawing co-authorship hairlines between visible endpoints; the step text was corrected to match.

Outcome. The intro grows from 2008 to 2024 with a ghost year label; reduced motion renders the end state; verified against the running site with Playwright at several scroll positions, console clean.

### 2026-07-10 Data-faithful timeline (M3)

Goal. Make the timeline encode the true item date and drop the year binning, milestone M3 in [plan](plan.md).

Course. A deterministic beeswarm dodges items vertically inside each pillar lane while x stays on the date scale; SIDE moved to the middle lane to absorb its dense year-only columns, undated items became a grid tray, and the intro stats now derive from the data.

Outcome. Verified with `test/timeline.test.js` (date-fidelity, no lane overlap) and Playwright across story, explorer, and genesis; console clean.

### 2026-07-10 Network data legibility check (M4)

Goal. Decide whether a person graph carries the network view before rebuilding it, milestone M4 in [plan](plan.md).

Course. `scripts/analyze_network.py` measured the co-authorship structure of the frozen dataset (321 persons, 1658 edges, one 279-node component, 44.3% of edges from multi-editor volumes); the outcome is fixed as ADR-007 in [specification](specification.md).

Outcome. Person graph chosen over the item-item graph, with a ten-creator mega-clique cap plus a two-item person threshold yielding 65 nodes in one connected component; M5 implements this shared semantics.

### 2026-07-10 Network rebuild (M5)

Goal. Implement one person-graph semantics for the story network step and the Explorer, so every drawn line connects two visible marks, milestone M5 in [plan](plan.md).

Course. A new shared module `src/graph.js` (`window.IDEGraph`) owns the ADR-007 co-authorship computation, a deterministic force layout seeded by a degree-ordered phyllotaxis, and the canvas rendering of nodes, edges, and labels with greedy collision avoidance and ego-network hover. `particles.js` and `explorer.js` both consume it; the retired bipartite item-creator graph, the item-item Explorer graph, and the `network` layout function in `layouts.js` were removed. The story hides the pillar filter on the network step (persons carry no pillar); the Explorer instead recomputes the graph over its filtered items, so pillar and year filters reshape the person graph through item membership. The Explorer person node opens a detail panel listing the researcher's items.

Outcome. 65 person nodes in one component at the ADR-007 defaults, verified by `test/network.test.js` (node count, single component, no edge to an invisible node, filtered subset stays coherent). Playwright against the running site confirmed the person hover tooltip and ego-network highlight, the hidden filter on the network step, the Explorer network under a pillar filter, and a clean console; genesis and timeline regressed cleanly.

### 2026-07-10 Streamgraph step (M6)

Goal. Add the aggregate payoff the per-item views lack, a streamgraph of pillars over time as its own scroll step (specification §2, milestone M6 in [plan](plan.md)).

Course. A new `streamgraph` layout in `layouts.js` aggregates dated items into pillar counts per year and builds a `d3.stack` on a zero baseline; the dated particles fly into grain slots inside their `(year, pillar)` band so the area stays composed from the same items (ADR-005). `particles.js` draws the translucent area on canvas over the grains, `scroll.js` reuses the intro step's rect-based progress to sweep the build left to right, and the aggregate step gets explicit height in `style.css` for the runway. The step slots between pillars and network, moving the story from category through time dynamics to collaboration. FR-01 moved from six steps to seven. A zero baseline was chosen over a wiggle silhouette because only three pillars (Schools, SIDE, RIDE) carry temporal weight, Events are entirely undated, and the per-year total reads the intensification honestly.

Outcome. Verified with `test/streamgraph.test.js` (yearly pillar sums, stack sum equals dated items) and Playwright against the running site on 8090 with system Chrome, covering the progressive build at several progress values, the pillar filter dimming non-matching bands, and clean regressions of genesis, timeline, pillars, network, and geography; console clean apart from the pre-existing favicon 404.

### 2026-07-10 Explorer search, filters, URL state (M7)

Goal. Turn the Explorer into an addressable research view with free-text search, type and person facets, and state that survives reload via its URL (specification §3, milestone M7 in [plan](plan.md)).

Course. `explorer.js` gained a debounced, diacritic-insensitive search over titles and creator names (NFD fold), a type facet over the four shape categories reusing the legend glyphs, and a person filter set by clicking a person node in the network layout, shown as a chip with a remove control. All filters reduce the particle set, consistent with the pre-M7 year and pillar behaviour. The full state serializes into `location.hash` (`#explorer?layout=&pillar=&type=&q=&person=&ymin=&ymax=&item=`), updated via `replaceState` for filters and `pushState` for item selection so Back closes the detail panel; a hash on load activates the Explorer and restores the state (ADR-008 in [specification](specification.md)). Item detail links render only when the item carries a URL, and a copy-link button copies the hash deep link instead of pointing at the private Zotero group. The year sliders got larger hairline-bordered thumbs for touch; a rebuild stays open for M8.

Outcome. Verified with Playwright against the running site on 8090 with system Chrome: search narrows the set and writes `q=` to the hash, the type facet filters and serializes, a network person click sets chip, hash, and detail panel, and a deep link with layout, pillar, search, person, and item restores all five on a fresh load (the M7 exit condition). The three node tests (network, timeline, streamgraph) pass unchanged; genesis and streamgraph story steps spot-checked clean; console clean apart from the pre-existing favicon 404.

### 2026-07-10 Accessibility and render discipline (M8)

Goal. Close the last redesign milestone: the Explorer detail panel as a real dialog, a non-canvas data alternative, render loops that pause when idle, and a DPR re-read on resize (specification §3, milestone M8 in [plan](plan.md)).

Course. The detail panel gained `role="dialog"`, `aria-modal`, a keydown focus trap, focus return to the opening element or the canvas, and Escape wired to the ADR-008 history logic, closing a deep link in place when no history entry was pushed (ADR-009 in [specification](specification.md)). A collapsible `<details>` table renders the same items with caption and column and row headers and rebuilds on every filter change, so it mirrors the canvas; the Explorer canvas `aria-label` names it as the accessible view. The shared `lerpParticles` gained a convergence epsilon and now returns whether anything still moved, so both `requestAnimationFrame` loops reschedule only while animating and halt on `visibilitychange` to hidden, woken by a `scheduleRender` helper on layout, filter, hover, and scroll-progress changes; both engines re-read `devicePixelRatio` on resize. The year control stayed the two native range inputs with `aria-valuetext` rather than a bespoke two-thumb slider. An inline SVG favicon removed the last console 404.

Outcome. Verified with Playwright against the running site on 8090 with system Chrome: the loops idle at zero scheduled frames once converged, stay at zero while the tab is hidden, and resume on scroll; the dialog exposes its role and modal state, focuses its title, traps Tab, and returns focus on close; Escape acts as Back both for a pushed item and for a fresh deep link without leaving the page; the data table exposes 441 rows with column and row headers and mirrors a pillar filter; the console is free of errors and the favicon 404 is gone. The three node tests pass unchanged. This closes the redesign; all four Zielbild conditions hold.

## Design inspiration (archived)

Reference material behind the original visual concept, preserved because it no longer changes. The central principle is one dataset, many perspectives through particle transitions, with shape encoding the publication type throughout. The Pudding informed the particle-rearrangement pattern and the no-build stack (ADR-001), NYT Graphics the geographic particle flight and scroll-synchronous reveal, Reuters Graphics an illustration hybrid that was not adopted, VOSviewer the co-authorship network idea, and Paper Machines a topic-clustering angle dropped for lack of systematic tagging.

## Related

- [INDEX](INDEX.md)
- [specification](specification.md)
- [plan](plan.md)
