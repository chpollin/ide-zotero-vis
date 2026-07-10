---
title: Plan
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
related: [INDEX, specification, journal, design, architecture]
---

This plan sequences the decided redesign of the Data Story into phases and milestones with entry and exit conditions. It is the forward-looking counterpart to [journal](journal.md) and is rewritten as milestones close; what the redesign contains and why is fixed in [specification](specification.md), which this plan references as the measure and does not restate. Decisions made along the way go into the specification as ADRs.

## Zielbild

The redesign is done when all of the following hold:

1. The site runs entirely from committed static data; no API key or Zotero API call exists in the client (specification, "Static data pipeline").
2. Every scroll step delivers what its narrative text promises: the genesis intro visibly grows over time with co-authorship lines, the timeline encodes true dates, the network view is legible (specification, "Planned visualization redesign" §1).
3. The UI speaks the Editopia design language (monochrome chrome, Inter plus JetBrains Mono, hairline borders) while the data marks keep their categorical pillar colours (design adoption decision in [specification](specification.md); token values in [design](design.md)).
4. The Explorer supports search, type and person filters, and URL-addressable state; the detail panel is a real dialog; a non-canvas data alternative exists; render loops pause when idle (specification §3).

All four conditions now hold. The redesign is complete through M8; this plan stays as the record of the closed etappe.

## Phasen und Milestones

| Phase | Milestones | Quality Gate |
|---|---|---|
| Phase 0 — Foundations | M0 static data pipeline | site loads offline from `data/items.json` |
| Phase 1 — Design transfer | M1 Editopia tokens and typography | all views legible on the new surface |
| Phase 2 — Narrative core | M2 genesis growth, M3 data-faithful timeline | step text and visualization match |
| Phase 3 — Network | M4 data legibility check, M5 network rebuild | one network semantics, visible nodes |
| Phase 4 — Aggregate view | M6 streamgraph step | new step reads as an aggregate payoff |
| Phase 5 — Explorer and robustness | M7 search/filter/URL state, M8 a11y and render discipline | Explorer deep-linkable, dialog accessible |

Verification for every milestone happens against the running site (local server, visual check of the affected views, browser console free of errors), followed by a milestone commit and push.

### Phase 0 — Foundations

**Ziel:** Replace the runtime Zotero fetch with build-time preprocessing.

#### Milestone 0 — Static data pipeline

**Entry-Bedingung:** none (first milestone).

Build `scripts/build.py` (fetch, filter, enrich with pillar, geo, co-authorship links; key from `ZOTERO_API_KEY`), commit `data/items.json`, slim `src/data.js` to a static loader, remove the hardcoded key from the working tree, update the affected knowledge documents.

**Exit-Bedingung (M0):** Done when the "Static data pipeline" section in [specification](specification.md) is marked implemented, the site loads without network access to the Zotero API, and no key string remains in the working tree.

### Phase 1 — Design transfer

**Ziel:** Move the UI chrome to the Editopia design language.

#### Milestone 1 — Editopia tokens and typography

**Entry-Bedingung:** M0 closed (later phases build on both the new data and the new tokens; doing design first on the old data path would double the verification work).

Apply the token mapping recorded in [design](design.md) to `style.css` (surfaces, text, borders, radii, transitions), swap fonts to Inter plus JetBrains Mono in `index.html`, drop Merriweather, restyle labels/kickers/buttons/numbers to the mono-uppercase language, update the pillar palette in both `style.css` and `PILLAR_COLORS` in `src/data.js`, and record the deliberate deviations (data marks stay coloured, canvas stays light, hairlines for axes).

**Exit-Bedingung (M1):** Done when the rendered site matches the design adoption decision in [specification](specification.md), every pillar colour reaches the contrast threshold documented in [design](design.md) against the canvas background, and no serif font loads.

### Phase 2 — Narrative core

**Ziel:** Make the intro and timeline deliver their own narrative promise.

#### Milestone 2 — Genesis growth

**Entry-Bedingung:** M1 closed (the new visual language defines how lines and particles look).

Drive the intro step by scroll progress mapped to time: items appear chronologically, co-authorship lines grow with them; respect `prefers-reduced-motion`.

**Exit-Bedingung (M2):** Done when the intro shows a growing network with connection lines as described in specification §1, and the step text no longer promises anything the canvas does not show.

#### Milestone 3 — Data-faithful timeline

**Entry-Bedingung:** M2 closed (both milestones touch the same layout and engine code; sequential to avoid conflicts).

Replace year-binning with a beeswarm arrangement inside pillar lanes; x-position strictly encodes the item date; fix the static intro stats ("Beiträge", "Sammlungen") to derive from the loaded data.

**Exit-Bedingung (M3):** Done when x-position equals the date scale for every dated item (specification §1) and no hardcoded item or collection count remains in `index.html`.

### Phase 3 — Network

**Ziel:** One legible network semantics across story and Explorer.

#### Milestone 4 — Data legibility check

**Entry-Bedingung:** M0 closed (needs `data/items.json`).

Analyse the real co-authorship structure (degree distribution, component sizes, density) and decide whether a person graph carries; record the outcome as an ADR in [specification](specification.md).

**Exit-Bedingung (M4):** Done when the ADR is recorded with the supporting figures and names the chosen semantics.

#### Milestone 5 — Network rebuild

**Entry-Bedingung:** M4 decided, M3 closed.

Implement the chosen semantics with visible nodes, no lines between invisible points, hover ego-network highlighting, lazy simulation on step entry, and label collision avoidance; align the Explorer network to the same semantics.

**Exit-Bedingung (M5):** Done when story and Explorer share one network semantics (specification §1) and every drawn line connects two visible marks.

### Phase 4 — Aggregate view

**Ziel:** Add the aggregate payoff the per-item views lack.

#### Milestone 6 — Streamgraph step

**Entry-Bedingung:** M3 closed (shares the time scale and axis language).

New scroll step with a streamgraph or stacked area of pillars/types over time, bilingual step text, annotation and legend in the established design language.

**Exit-Bedingung (M6):** Done when the new step exists in the scroll sequence as specified in specification §2 and works with the pillar filter.

### Phase 5 — Explorer and robustness

**Ziel:** Turn the Explorer into a robust, addressable research view.

#### Milestone 7 — Search, filters, URL state

**Entry-Bedingung:** M0 closed; independent of phases 2 to 4 except for merge order.

Free-text search over titles and creators, type and person facets, filter and selection state serialized to the URL hash, detail links pointing to something that resolves.

**Exit-Bedingung (M7):** Done when a filtered, selected Explorer state survives reload via its URL (specification §3).

#### Milestone 8 — Accessibility and render discipline

**Entry-Bedingung:** M7 closed (touches the same module).

Detail panel as a real dialog (Escape, focus trap, focus return), a non-canvas data alternative rendered from the same items, rAF loops pausing on convergence and `visibilitychange`, DPR re-read on resize.

**Exit-Bedingung (M8):** Done when the dialog and data alternative requirements of specification §3 hold and no render loop runs while the page is idle and hidden.

## Status-Tracker

| Milestone | Status | Notizen |
|---|---|---|
| M0 — Static data pipeline | completed | commit `19ab89b`; 441 items, 65.5% with coordinates, 1671 co-authorship links |
| M1 — Editopia tokens and typography | completed | commit `f027138`; Inter plus JetBrains Mono, monochrome chrome, contrast-tuned pillar palette synced across style.css and PILLAR_COLORS |
| M2 — Genesis growth | completed | commit `28d9231`; scroll-driven chronological reveal with co-authorship hairlines and year label |
| M3 — Data-faithful timeline | completed | commit `52bddc2`; x encodes the true date via deterministic beeswarm, intro stats data-derived, covered by `test/timeline.test.js` |
| M4 — Network data check | completed | commit `1660166`; ADR-007 chooses the person graph (creator cap 10, persons with >= 2 items, 65 nodes, one component); figures via `scripts/analyze_network.py` |
| M5 — Network rebuild | completed | commit `6705326`; shared `window.IDEGraph` person graph for story and Explorer; deterministic lazy force layout, hover ego-network, greedy label placement; pillar filter hidden on the story network step, active in the Explorer; covered by `test/network.test.js` |
| M6 — Streamgraph step | completed | commit `75a5e03`; `aggregate` step with a zero-baseline stacked area of pillar counts per year, particles morph into per-year grain slots (ADR-005), scroll-driven left-to-right build, pillar filter dims non-matching bands; covered by `test/streamgraph.test.js` |
| M7 — Explorer search/filter/URL | completed | commit `1ea22ab`; diacritic-insensitive search over titles and creators, type facet with legend glyphs, person filter via network click with removable chip, full state in `location.hash` with restore on load (ADR-008), copy-link button in the detail panel |
| M8 — A11y and render discipline | completed | commit `6344e0e`; detail panel as a modal dialog with focus trap, focus return, and Escape-as-Back (ADR-009); collapsible non-canvas data table mirroring the active filters; both rAF loops pause on convergence and on a hidden tab via a shared convergence epsilon; `devicePixelRatio` re-read on resize; year control kept as native range inputs with ARIA value text; inline SVG favicon removes the last console 404 |

Legende: completed, in progress, pending.

## Offene Entscheidungen und Abhängigkeiten

- Person graph versus item graph: decided at M4 (ADR-007) in favour of the person graph; the co-authorship data is legible as a person network after a mega-clique cap and a two-item threshold.
- Zotero API key rotation: operator action outside the repo, required after M0 because the old key stays readable in the git history.
- LICENSE choice: operator decision, independent of the sequence.
- Hard ordering: M0 precedes everything; M1 precedes phases 2 to 4; M2 and M3 are sequential; M4 precedes M5; M7 precedes M8. Phase 5 can run parallel to phases 3 and 4 if merge order is coordinated, since it lives almost entirely in `src/explorer.js`.

## Abweichungen

The phase order within phases 3 to 5 is a recommendation and may be re-prioritized; a deviation is recorded in [journal](journal.md) with its reason. The quality gates (verification against the running site, documentation sync, the writing rules for knowledge documents) hold regardless of order.
