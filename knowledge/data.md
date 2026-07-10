---
title: Data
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
topics: ["[[Data Modelling]]", "[[Controlled Vocabularies]]"]
related: [INDEX, specification, architecture]
---

## Subject

The material is the IDE's own publication and activity record from 2008 to 2024: books, articles, conference papers, presentations, blog posts, and web pages produced or hosted by the Institute for Digital Scholarly Editing, catalogued in a Zotero group library.

## Source

Zotero Group Library `4712864` (private, IDE-internal). The client no longer talks to the Zotero API. `scripts/build.py` pulls items and collections from the Zotero API (`https://api.zotero.org/groups/4712864`) using an API key read from the `ZOTERO_API_KEY` environment variable, filters out notes and attachments, enriches each item, and writes the result to the committed `data/items.json`. The client (`src/data.js`) fetches this static file at load time. Rebuilding requires a working Zotero API key; see [architecture](architecture.md) for the build invocation and [specification](specification.md) for the decision record.

## Model

### Collections to pillars

Each Zotero item belongs to one or more collections. `COLLECTION_MAP` in `scripts/build.py` maps top-level collection keys to five pillars (Schools, RIDE, SIDE, Events, Varia); a sixth collection, Dhd25, is mapped as an alias into Varia. Subcollections inherit the pillar of their parent collection. An item without a matching collection falls back to Varia. The resulting `pillar` and `color` fields are written into `data/items.json` per item.

Each pillar carries a colour (`PILLAR_COLORS`) and a bilingual semantic label (`PILLAR_LABELS`, German/English/short form), for example `RIDE` displays as "Rezensionen" / "Reviews". `src/data.js` is the source of truth for the exact keys, colours, and labels; see [design](design.md) for how the colours are used visually.

### Item types to shape and radius

Zotero's eight relevant item types (book, journalArticle, conferencePaper, bookSection, presentation, document, blogPost, webpage) are mapped to four particle shapes (`TYPE_SHAPE`: square for books, circle for articles, triangle for presentations/documents, diamond for short/web forms) and to a particle radius (`TYPE_RADIUS`, books largest, blog/web posts smallest). Both constants live in `src/data.js`; visual rationale is in [design](design.md).

### Core researchers

`CORE_RESEARCHERS` in `src/data.js` names a fixed set of people highlighted in the network layout. The list is a curated editorial choice; it is not derived from the data.

### Co-authorship

`buildCoAuthorshipLinks(items)` builds an edge between two items whenever they share a creator, excluding "IDE" as an institutional author. Used by the network layout.

## Geography

Place resolution runs entirely inside `scripts/build.py`, in stages, each a fallback for the previous:

1. `item.data.place` used directly if present.
2. A heuristic parse of `shortTitle` against the pattern `School\d+-\d+-?(\w+)$`, for items that encode a location in their short title, followed by weaker heuristics against `conferenceName`, `publisher`, and the `extra` field.
3. Lookup against `GEO_COORDS`, a hardcoded table of city names to `[lon, lat]` coordinates in `scripts/build.py`, covering the cities that recur in the IDE's activity record (including German/English aliases such as Wien/Vienna, Köln/Cologne, München/Munich). Matching is exact, then by splitting on `,;/&`, then by substring.
4. Fallback to a Wikidata SPARQL lookup for the remaining place names, German label first, then English. Results are cached in `scripts/.geo-cache.json` (gitignored) so repeat builds do not re-query Wikidata for a place already resolved.

The resulting `place` and `coords` fields are written into `data/items.json` per item; an item without a resolvable place carries `coords: null` and is shown as a distinct row rather than omitted.

## Limits

Tags are not assigned systematically across items; the primary organizing structure is collections. Only part of the item set carries a resolvable place. Abstracts are present for some item types only. Wikidata place lookups take the first SPARQL match for a bare city label, which can misresolve an ambiguous city name to the wrong place of the same name. The build script does not attempt to disambiguate; this is a known accuracy ceiling of the lookup. The dataset itself is frozen; the Zotero group has seen no new entries since 2024-05, a fact relevant to the static-pipeline decision in [specification](specification.md).

## Related

- [INDEX](INDEX.md)
- [specification](specification.md)
- [architecture](architecture.md)
- [design](design.md)
