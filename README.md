# IDE · Eine Datengeschichte

A scrollytelling data story that narrates the history of the **Institute for Digital Scholarly Editing (IDE)** through its Zotero bibliographic data (2008–2024).

## Experience

The story unfolds in a **side-by-side layout** — a 25% text panel on the left with a 75% sticky canvas visualization on the right:

1. **Intro** – A progressive timeline reveals the IDE's output since 2008, grouped by pillar
2. **Chronologie** – Items arrange on a timeline with pillar swim-lanes (Lehre, Rezensionen, Forschung)
3. **Drei Säulen** – Items cluster into Schools, RIDE, SIDE, Events, and Varia with count labels
4. **Netzwerk** – A bipartite force-directed graph highlights the 8 core researchers
5. **Geografie** – Items fly to their geographic origins on a TopoJSON base map of Europe
6. **Explorer** – Interactive mode with layout switching, year/pillar filters, and detail views

Each pillar can be filtered in every view via buttons in the top-right corner.

## Getting Started

The site runs entirely from the committed `data/items.json`, no API access or build step required to view it.

```
python3 -m http.server 8080
# → http://localhost:8080
```

To rebuild `data/items.json` from the Zotero group library (needed only after the library itself changes), set a Zotero API key with read access to the group and run the build script:

```
ZOTERO_API_KEY=xxx python scripts/build.py
```

## Tech Stack

- **D3.js v7** – Scales, force simulation, geo projection, axes
- **topojson-client v3** – Base map rendering (country borders)
- **Scrollama.js 3.2** – Scroll-triggered narrative steps (IntersectionObserver)
- **Canvas 2D** – Particle rendering with shape support (circles, squares, diamonds, triangles)
- **SVG Annotation Layer** – Axes, labels, gridlines via D3
- **CSS `position: sticky`** – Side-by-side layout pinning
- **Vanilla JS (ES6+)** – IIFE modules, no framework, no build step

## Project Structure

```
├── index.html              # Main entry point (6 scroll steps + explorer)
├── style.css               # Light editorial design system
├── src/
│   ├── data.js             # Fetches data/items.json + shared frontend constants
│   ├── canvas-utils.js     # Shared canvas: lerp, shapes, hit-detect, tooltip, base map
│   ├── annotations.js      # SVG annotation layer (axes, labels, gridlines)
│   ├── layouts.js          # 5 layout functions (cloud, timeline, clusters, network, map)
│   ├── particles.js        # Canvas particle engine + network precomputation
│   ├── scroll.js           # Scrollama integration, step handling
│   ├── narrative.js        # Language switching (DE/EN)
│   └── explorer.js         # Interactive post-story explorer
├── scripts/
│   └── build.py            # Data pipeline: Zotero fetch, enrichment, geo resolution
├── data/
│   └── items.json          # Committed, pre-built dataset (output of scripts/build.py)
└── knowledge/              # Development knowledge base
    ├── INDEX.md            # Navigation + glossary
    ├── data.md             # Zotero data model, pillar mapping, geo resolution
    ├── specification.md    # Requirements, decisions, planned changes
    ├── architecture.md     # Modules, load order, rendering, scroll mechanics
    ├── narrative.md        # 6-step scroll narrative, layout mapping
    ├── design.md            # Colour tokens, typography, shape encoding
    └── journal.md           # Development history
```

## Data Source

Zotero Group Library **4712864** (IDE-intern). The site loads the pre-built `data/items.json`; the Zotero API is only contacted by `scripts/build.py` when rebuilding that file.

## Visual Encoding

| Dimension | Encoding |
|-----------|----------|
| Pillar (Collection) | Colour: Gold (Lehre), Teal (Rezensionen), Sienna (Forschung), Steel (Events), Gray (Sonstiges) |
| Publication Type | Shape: ■ Book, ● Article, ◆ Short form, ▲ Presentation |
| Date | X-position (timeline views) |
| Connections | Lines between items sharing ≥2 creators (network view) |

## Features

- **Progressive intro**: Timeline with slow particle reveal (25ms stagger)
- **Pillar filter**: Available in every scrollytelling view
- **Semantic labels**: Schools→Lehre, RIDE→Rezensionen, SIDE→Forschung
- **Shape encoding**: 4 geometric shapes for publication types
- **Base map**: TopoJSON country borders for geography view
- **Core researcher highlighting**: 8 core members emphasized in network view
- **Side-by-side layout**: Text always visible alongside visualization
- **Bilingual**: German (default) with English toggle
- **Responsive**: Desktop side-by-side + Mobile overlay
- **No build step**: Deploys directly to GitHub Pages

## Licence

The code in this repository is released under the MIT Licence (see `LICENSE`).
Documentation, knowledge documents, and other textual content are licensed under
CC BY 4.0. Third-party research data is excluded from these terms; the bibliographic
data derives from the Zotero library of the Institute for Digital Scholarly Editing
(IDE) and remains with it. Vendored third-party libraries (D3.js, topojson-client,
Scrollama.js) retain their own licences.
