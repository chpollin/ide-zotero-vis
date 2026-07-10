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
related: [INDEX, specification]
---

This journal is a readable account of the project's iterations; a complete session chronicle is out of scope, and individual commits stay in the git history. It is reconstructed retrospectively as of 2026-07-10 for the entries before that date.

## Entries

### 2025-05-21 Explorer-first origin

Goal. Stand up an interactive Zotero explorer for the IDE library.

Course. The earliest commits build an Explorer with filtering and marker clustering against the live Zotero API, add a `DATA.md` and `DESIGN.md` at the repository root, move styles into an external stylesheet, and add GitHub Pages deployment instructions.

Outcome. A working Explorer-centric prototype with root-level documentation, predating the scrollytelling narrative and the `knowledge/` folder.

### 2026-03-06 Scrollytelling redesign and dead code removal

Goal. Turn the Explorer prototype into a guided scrollytelling data story and clean up accumulated dead code.

Course. Three commits land the same day. `f758039` removes the GSAP/ScrollTrigger CDN dependency, unused era logic (`era`/`resolveEra`/`ERA_BOUNDARIES`), unused enriched fields (`shortTitle`, `meetingName`, `tags`), and other dead exports. `eecc30d` replaces the earlier phyllotaxis-cloud intro with a genesis temporal network concept, introduces the side-by-side layout (25% text panel, 75% sticky canvas) using native CSS `position: sticky` instead of GSAP pinning, and rewrites the knowledge docs and README to match. `bcafdec` extracts shared canvas utilities into `canvas-utils.js` (deduplicating lerp/draw/hit-detect/tooltip logic), replaces magic numbers with named constants, fixes a cache mutation bug (missing shallow copy before `Date` conversion), adds accessibility attributes (`role="img"`, `aria-label`, focus management), and deletes the now-obsolete root-level `DATA.md`, `DESIGN.md`, `src/app.js`, and `src/logger.js` in favour of the `knowledge/` folder.

Outcome. The eight-file `knowledge/` structure (`01-data-analysis.md` through `07-implementation-notes.md` plus `README.md`) is established, root docs consolidated into README, and the side-by-side scrollytelling layout in place.

### 2026-03-19 Shape encoding, semantic labels, annotations

Goal. Move from size-only encoding to a richer visual language and add SVG annotations across all views.

Course. `5d56eab` adds shape-based rendering (square/circle/diamond/triangle) replacing size-only encoding, adds the SVG annotation layer (axes, labels, gridlines) to every view, replaces the earlier genesis force-simulation with a cleaner timeline-based progressive reveal, redesigns the clusters layout as compact spiral groups distinct from the timeline swim-lanes, adds pillar filter buttons to the scrollytelling views, adds bilingual semantic pillar labels (Schools→Lehre, RIDE→Rezensionen, SIDE→Forschung), adds the TopoJSON base map for the geography view, and adds core-researcher network highlighting. Network line drawing is extracted into `canvas-utils.js`; dead genesis force-simulation code is removed; `scripts/geocode.py` is added for Wikidata-based geo enrichment.

Outcome. The current visual and narrative baseline: shape-encoded particles, annotated views, semantic labels, pillar filtering, a working (if not yet chronologically animated) genesis intro.

### 2026-03-20 Gitignore maintenance

Goal. Keep local build artefacts out of version control.

Course. `.gitignore` updated (`8a1f514`).

Outcome. No functional change.

### 2026-07-10 Documentation restructuring and redesign decisions

Goal. Bring `knowledge/` in line with the Promptotyping Documents convention (frontmatter, function-based filenames, no redundancy) and record decisions that had accumulated informally.

Course. The eight thematically-numbered knowledge files (`01-data-analysis.md` through `07-implementation-notes.md`, `README.md`) are consolidated into function-named documents: [data](data.md), [specification](specification.md), [architecture](architecture.md), [design](design.md), [narrative](narrative.md), [journal](journal.md), and a navigation-only [INDEX](INDEX.md). Redundant content that had drifted across three or four files (the pillar filter description, the `LAYOUT_MAP` table, the Scrollama configuration, the `TYPE_SHAPE`/`TYPE_RADIUS` tables) is consolidated to one location each, with the others linking in. Volatile counts ("~441 particles", "34 geo entries") are replaced with qualitative statements, since they drift with every Zotero library change. Two decisions that had been made in conversation but not written down are recorded in [specification](specification.md): moving to a static, committed `data/items.json` built by a new `scripts/build.py`, with the Zotero API key moved out of the client into a build-time environment variable; and a visualization redesign covering a chronologically animated genesis, a data-faithful (beeswarm) timeline, a reconsidered person-graph network view pending validation against the real co-authorship data, a new streamgraph aggregate view, and Explorer robustness work (search, filters, URL state, a real dialog, screen-reader alternative, render-loop pausing). Neither decision is implemented; no application code changed in this session.

Dead End. None; the eight source files map cleanly onto the six-function target structure without leftover content.

### 2026-07-10 Static data pipeline implemented

Goal. Carry out the static-pipeline decision recorded earlier the same day: stop fetching the Zotero API at runtime, remove the hardcoded API key from the working tree.

Course. `scripts/build.py` replaces `scripts/geocode.py`: it reads `ZOTERO_API_KEY` from the environment, fetches items and collections from the Zotero group library, filters notes and attachments, resolves pillar/shape/radius/colour, resolves place and coordinates (gazetteer, then Wikidata SPARQL with a local `scripts/.geo-cache.json` cache), pre-computes co-authorship links, and writes `data/items.json`. `src/data.js` is cut down to `loadData()` (a `fetch('./data/items.json')`) plus the frontend-only constants other modules read (`PILLAR_COLORS`, `PILLAR_LABELS`, `TYPE_SHAPE`, `CORE_RESEARCHERS`) and `buildCoAuthorshipLinks`, which `particles.js` still calls as a precomputation gate; the runtime API fetch, pagination, collections fetch, `localStorage` cache, and live geo resolution are removed. `scripts/geocode.py` is deleted. The build script was run once against the still-live key to produce the committed `data/items.json`; the key was then removed from both files that held it.

Outcome. 441 items after the notes/attachment filter (478 raw), 65.5% with resolved coordinates, 1671 co-authorship links. The site now runs entirely offline from the committed data file; no API key is read at request time. The key that was hardcoded remains in git history and still needs operator-side rotation, unchanged from the original decision's consequence.

Dead End. None on the pipeline itself. One pre-existing data-quality issue surfaced during verification: a single item's `place` field, as stored in Zotero, already contains a corrupted character (`L�beck` instead of `Lübeck`), a defect in the source data that predates this migration.

### 2026-07-10 Editopia design transfer (M1)

Goal. Move the UI chrome to the Editopia 2026 design language while keeping the data marks legible, milestone M1 in [plan](plan.md).

Course. `style.css` takes the Editopia token mapping from [design](design.md): surfaces become paper white and off-white `#F4F4F4`, text becomes ink black with an information-bearing grey `--text-info` `#595959`, `--border-strong` becomes a solid black hairline, `--radius`/`--radius-lg` (8px/12px) are added, and `--transition-fast` drops to 150ms. Headings move from Merriweather to Inter 500 with negative letter-spacing; every kicker, label, filter and layout button, legend row, stat number, cluster count, and SVG annotation label moves to JetBrains Mono uppercase. Buttons, the language toggle, the tooltip, badges, and the explorer frame gain black hairline borders and radii instead of shadows, with hover as inversion; segmented toolbars stay square. `index.html` swaps the Google Fonts request to Inter plus JetBrains Mono and drops Merriweather. The pillar palette moves to the contrast-tuned values in both `style.css` `--color-*` and `PILLAR_COLORS` in `src/data.js` (Schools `#9A7209`, Events `#4F6F80`, Varia `#595959`, RIDE and SIDE unchanged); the Varia fallback in `src/explorer.js` and the inline annotation fonts in `src/annotations.js` follow. The four ADR-006 deviations hold, coloured data marks, off-white canvas, grey axis hairlines, and crisp dense toolbars.

Outcome. No serif font loads; the served stylesheet references only the `sans-serif` fallback. The CSS `--color-*` tokens and `PILLAR_COLORS` are identical, and every pillar colour clears the 3:1 threshold against `#F4F4F4` at the figures recorded in [design](design.md). Verified against a local server on port 8090 (all files HTTP 200, font link correct) and by a repository-wide grep for `Merriweather`, `serif`, and the retired hex values.

Dead End. None.

## Design inspiration (archived)

The following reference material informed the original visual design and is preserved here rather than carried as a live knowledge document, since it no longer changes.

The central design principle is one dataset, many perspectives through particle transitions. The same points rearrange, while shape encodes publication type throughout (square=book, circle=article, diamond=short form, triangle=presentation), producing coherence ("these are the same data") and a narrative shift ("now I see them differently").

The Pudding's "Billboard Top 10 Hits" (D3 force simulation plus Scrollama, bubbles rearranging semantically) and "United States of Abortion Mazes" (Canvas plus Scrollama, gamified navigation) informed the particle-rearrangement and interactive-after-passive patterns respectively. The Pudding's general stack, D3 plus Scrollama plus vanilla JS, single HTML file, no build tool, is the direct model for [ADR-001](specification.md#adr-001-no-react).

The New York Times' "How the Virus Got Out" (canvas-based particle streams along geographic paths) informed the geography view's item-flight concept; "342,000 Swings Later, Derek Jeter" (D3 plus scroll events) informed the timeline's scroll-synchronous reveal.

Reuters Graphics' "A Torrent of Trash" (SVG plus D3 plus Scrollama, illustration and data hybrid) suggested typographic and illustrative elements between data acts; this was not carried into the current design.

American Panorama (Leaflet plus D3, layered historical atlas) and VOSviewer (bibliometric co-citation networks) informed, respectively, the idea of temporal layers on the map and the co-authorship network concept. Paper Machines (a Zotero plugin doing LDA topic modelling over Zotero corpora) suggested a topic-clustering angle on collections and tags that was not pursued, given the sparse and unsystematic tagging noted in [data](data.md).

## Related

- [INDEX](INDEX.md)
- [specification](specification.md)
