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

Zotero Group Library `4712864` (private, IDE-internal), fetched live at runtime via the Zotero API (`https://api.zotero.org/groups/4712864`). Access requires an API key; the library returns HTTP 403 without one (verified). Items and collections are fetched, filtered to exclude notes and attachments, sorted by date, and cached in `localStorage` (`ide-story-cache`, 24h TTL). The full runtime pipeline, including where the key currently lives, is described in [architecture](architecture.md); the decision to remove the key from the client is recorded in [specification](specification.md).

## Model

### Collections to pillars

Each Zotero item belongs to one or more collections. `COLLECTION_MAP` in `src/data.js` maps top-level collection keys to five pillars (Schools, RIDE, SIDE, Events, Varia); a sixth collection, Dhd25, is mapped as an alias into Varia. Subcollections inherit the pillar of their parent collection. An item without a matching collection falls back to Varia.

Each pillar carries a colour (`PILLAR_COLORS`) and a bilingual semantic label (`PILLAR_LABELS`, German/English/short form), for example `RIDE` displays as "Rezensionen" / "Reviews". `src/data.js` is the source of truth for the exact keys, colours, and labels; see [design](design.md) for how the colours are used visually.

### Item types to shape and radius

Zotero's eight relevant item types (book, journalArticle, conferencePaper, bookSection, presentation, document, blogPost, webpage) are mapped to four particle shapes (`TYPE_SHAPE`: square for books, circle for articles, triangle for presentations/documents, diamond for short/web forms) and to a particle radius (`TYPE_RADIUS`, books largest, blog/web posts smallest). Both constants live in `src/data.js`; visual rationale is in [design](design.md).

### Core researchers

`CORE_RESEARCHERS` in `src/data.js` names a fixed set of people highlighted in the network layout. The list is a curated editorial choice, not derived from the data.

### Co-authorship

`buildCoAuthorshipLinks(items)` builds an edge between two items whenever they share a creator, excluding "IDE" as an institutional author. Used by the network layout.

## Geography

Place resolution runs in stages, each a fallback for the previous:

1. `item.data.place` used directly if present.
2. A heuristic parse of `shortTitle` against the pattern `School\d+-\d+-?(\w+)$`, for items that encode a location in their short title.
3. Lookup against `GEO_COORDS`, a hardcoded table of city names to `[lon, lat]` coordinates in `src/data.js`, covering the cities that recur in the IDE's activity record (including German/English aliases such as Wien/Vienna, Köln/Cologne, München/Munich). Matching is exact, then by splitting on `,;/&`, then by substring.
4. Fallback to `data/geo-enriched.json`, produced by `scripts/geocode.py`, which resolves remaining place names via Wikidata SPARQL. The file is optional and not committed to the repository; `loadGeoEnriched()` degrades gracefully when it is absent.

## Limits

Tags are not assigned systematically across items; collections are the primary organizing structure, not tags. Only part of the item set carries a resolvable place, items without one are shown as a distinct row rather than omitted. Abstracts are present for some item types only. The dataset itself is frozen; the Zotero group has seen no new entries since 2024-05, a fact relevant to the static-pipeline decision in [specification](specification.md).

## Related

- [INDEX](INDEX.md)
- [specification](specification.md)
- [architecture](architecture.md)
- [design](design.md)
