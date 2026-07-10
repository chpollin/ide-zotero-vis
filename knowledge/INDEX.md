---
title: Index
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
related: [data, specification, architecture, design, narrative, journal, plan]
---

This knowledge base documents the development of the IDE Zotero Data Story, a scrollytelling visualization of the Institute for Digital Scholarly Editing's (IDE) publication history. It addresses a human reviewer and a coding agent picking up the project. Read [specification](specification.md) first for the project's requirements and open decisions.

## Documents

| Document | Function | Update rhythm |
|---|---|---|
| [data](data.md) | Material: Zotero data model, collection-to-pillar mapping, geo resolution | on data model change |
| [specification](specification.md) | Substance: requirements, decisions, decided-not-implemented plans | incremental |
| [architecture](architecture.md) | Construction: modules, load order, rendering, scroll mechanics | on stack change |
| [narrative](narrative.md) | Substance detail: the 6-step scroll narrative and its layout mapping | on narrative redesign |
| [design](design.md) | Form: colour tokens, typography, shape encoding | on design system refactor |
| [journal](journal.md) | Genesis: how the project got here | per session |
| [plan](plan.md) | Steering: phases, milestones, status tracker for the redesign | per milestone |

## Reading paths

- Onboarding: [specification](specification.md) → [data](data.md) → [architecture](architecture.md) → [narrative](narrative.md).
- Picking up the redesign work: [plan](plan.md) (status tracker) → [specification](specification.md) (Decisions) → [journal](journal.md).
- Working on the visual layer: [design](design.md) → [narrative](narrative.md) → [architecture](architecture.md).

## Convention

This knowledge base follows the Promptotyping Documents convention (frontmatter core `title, project, method, status, created, updated`; function over filename; no self-description of what a document deliberately omits).

## Glossary

### Pillar

The visualization's grouping of Zotero collections into five thematic buckets (Schools, RIDE, SIDE, Events, Varia), each with a colour and a bilingual semantic label. Defined in `src/data.js` (`COLLECTION_MAP`, `PILLAR_COLORS`, `PILLAR_LABELS`). See [data](data.md).

### Genesis

The intro scroll step. Today it calls the `timeline` layout with a slower particle stagger; no dedicated genesis layout or growth-over-time animation exists yet. A redesign into a true temporal growth is decided but not implemented, see [specification](specification.md).

### Explorer

The interactive post-story mode reached after the sixth scroll step, with its own canvas, layout switcher, filters, and detail panel.

### Scrollytelling

The narrative technique combining a sticky visualization with scroll-triggered narrative text steps (via Scrollama), as opposed to the Explorer's free interaction.
