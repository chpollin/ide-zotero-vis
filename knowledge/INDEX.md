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

Navigation hub for the knowledge base of the IDE Zotero Data Story, a scrollytelling visualization of the IDE's publication history. Read [specification](specification.md) first; pick up ongoing work via [plan](plan.md). The base follows the Promptotyping Documents convention (frontmatter core, function over filename).

## Documents

| Document | Function | Update rhythm |
|---|---|---|
| [data](data.md) | Material: Zotero data model, pillar mapping, geo resolution | on data model change |
| [specification](specification.md) | Substance: requirements, decisions (ADRs), redesign scope | incremental |
| [architecture](architecture.md) | Construction: modules, load order, rendering, scroll mechanics | on stack change |
| [narrative](narrative.md) | Substance detail: the scroll narrative and its layout mapping | on narrative redesign |
| [design](design.md) | Form: design language, tokens, typography, shape encoding | on design change |
| [journal](journal.md) | Genesis: how the project got here | per session |
| [plan](plan.md) | Steering: milestones and status tracker for the redesign | per milestone |

## Reading paths

- Onboarding: [specification](specification.md) → [data](data.md) → [architecture](architecture.md) → [narrative](narrative.md).
- Picking up the redesign: [plan](plan.md) (status tracker) → [specification](specification.md) (Decisions).
- Visual layer: [design](design.md) → [narrative](narrative.md).

## Glossary

- **Pillar**: the grouping of Zotero collections into five buckets (Schools, RIDE, SIDE, Events, Varia), each with a colour and a bilingual label; see [data](data.md).
- **Genesis**: the intro scroll step; a chronological growth on the timeline positions where scroll progress drives simulated time, items appear by date, and co-authorship hairlines grow with them (M2 in [plan](plan.md)).
- **Person graph**: the shared network semantics (ADR-007, `window.IDEGraph`) for the story network step and the Explorer; nodes are researchers sized by publication count, edges are co-authorship weighted by shared items, with a creator cap and a two-item threshold yielding 65 nodes in one component on the full data.
- **Explorer**: the interactive post-story mode with its own canvas, layout switcher, filters, and detail panel.
- **Scrollytelling**: sticky visualization plus scroll-triggered narrative steps (Scrollama), distinct from the Explorer's free interaction.
