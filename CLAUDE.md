# IDE Zotero Data Story — Agent Notes

## Knowledge base

`knowledge/` is the project's knowledge base and takes precedence over re-deriving context from the code. Read [`knowledge/specification.md`](knowledge/specification.md) first, it holds requirements, ADRs, and the two decided-but-not-implemented plans. Then, as needed:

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

## Decided, not yet implemented

Two changes are decided but not built, both detailed in `knowledge/specification.md`:

1. A static data pipeline (`scripts/build.py` writing a committed `data/items.json`, API key moved to a build-time env var).
2. A visualization redesign (chronological genesis growth, data-faithful timeline, reconsidered network view, new streamgraph, Explorer robustness).

Do not assume either is in place; verify against the current code before acting on them.

## Known leak: do not propagate

`src/data.js` and `scripts/geocode.py` contain a hardcoded Zotero API key. This is a known issue with a decided fix (see above); the key is already in the git history and needs operator-side rotation once the static pipeline lands. Do not copy this key into further files, do not redistribute it, and do not add new hardcoded secrets elsewhere in the codebase.
