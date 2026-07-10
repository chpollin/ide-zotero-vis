# IDE Zotero Data Story — Agent Notes

## Knowledge base

`knowledge/` is the project's knowledge base and takes precedence over re-deriving context from the code. Read [`knowledge/specification.md`](knowledge/specification.md) first, it holds requirements, ADRs, the implemented static data pipeline, and the still-not-implemented visualization redesign. Then, as needed:

- [`knowledge/INDEX.md`](knowledge/INDEX.md) — navigation and glossary.
- [`knowledge/data.md`](knowledge/data.md) — Zotero data model, pillar mapping, geo resolution.
- [`knowledge/architecture.md`](knowledge/architecture.md) — modules, load order, rendering, scroll mechanics.
- [`knowledge/narrative.md`](knowledge/narrative.md) — the six-step scroll narrative, layout mapping.
- [`knowledge/design.md`](knowledge/design.md) — colour tokens, typography, shape encoding.
- [`knowledge/journal.md`](knowledge/journal.md) — development history.

## No-build regime

This is a static site with no build step. Vanilla JavaScript (ES6+), one IIFE module per file attaching to a `window.IDE*` namespace, dependencies loaded from a CDN. There is no `package.json`, no bundler, no transpilation, and no frontend framework. Do not introduce one without an explicit decision recorded in `knowledge/specification.md`.

## Module load order is a hard rule

`index.html` loads scripts in a fixed sequence because later modules read `window.IDE*` globals set by earlier ones; there is no `import`/`export` to enforce this automatically. The order is documented in `knowledge/architecture.md` (`## Load order`). Adding a module or reordering `<script>` tags requires checking that document first.

## Static data pipeline (implemented)

The site no longer talks to the Zotero API at runtime. `scripts/build.py` fetches, enriches, and writes the committed `data/items.json`; `src/data.js#loadData()` fetches that static file. Rebuilding after a change in the Zotero library requires a working key: `ZOTERO_API_KEY=xxx python scripts/build.py`. Details in `knowledge/specification.md` and `knowledge/architecture.md`.

## Decided, not yet implemented

A visualization redesign remains decided but not built. It covers chronological genesis growth, a data-faithful timeline, a reconsidered network view, a new streamgraph, and Explorer robustness work, detailed in `knowledge/specification.md`. Do not assume it is in place; verify against the current code before acting on it.

## Known leak: rotation still outstanding

A Zotero API key was previously hardcoded in `src/data.js` and `scripts/geocode.py`; both files have been fixed (the key removed, `geocode.py` deleted). The key itself is still present in the git history and still needs operator-side rotation, since removing it from the working tree does not invalidate it. Do not add a new hardcoded secret anywhere in the codebase; `scripts/build.py` reads its key only from the `ZOTERO_API_KEY` environment variable.
