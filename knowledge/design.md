---
title: Design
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
topics: ["[[Information Visualisation]]", "[[Scholar-Centered Design]]"]
related: [INDEX, specification, narrative, architecture]
---

The story reads as light editorial design: a bright, reduced surface with editorial geometry, clear typography, and minimal shadow, closer to a data journalism piece (The Pudding, NYT Graphics) than a dashboard.

## Design stance

Colour is an encoding channel rather than decoration. Pillar colour and item-type shape are the two encodings that persist across every layout transition, so the visual language stays legible independent of arrangement. Geometry stays restrained, a left border on step cards, a top border as a stats separator, no gradients or drop shadows beyond the particle fill pass. Typography splits function cleanly, serif for editorial voice (titles, stat numbers), sans for interface and data labels.

## Design system

### Colour tokens

Background and surface tokens (`--bg`, `--bg-warm`, `--bg-canvas`, `--bg-glass*`), pillar colours (`--color-schools`, `--color-ride`, `--color-side`, `--color-events`, Varia grey), and text tokens (`--text-primary`, `--text-secondary`, `--text-dim`, `--text-accent`) are defined in `style.css`. The pillar colour values are the CSS mirror of `PILLAR_COLORS` in `src/data.js`; see [data](data.md) for the canonical mapping and semantic labels (Schools→Lehre/Teaching, RIDE→Rezensionen/Reviews, SIDE→Forschung/Research).

### Typography

Merriweather (serif, weight 700) carries titles and stat numbers; Inter (sans, weights 300/400/600) carries body text, UI labels, and kickers (uppercase, wide letter-spacing). Exact sizes are in `style.css`.

### Shape encoding

Publication type maps to one of four particle shapes (square, circle, triangle, diamond) and to a radius; both mappings are canonical in `src/data.js` (`TYPE_SHAPE`, `TYPE_RADIUS`) and described in [data](data.md); this document does not duplicate them.

## Particle rendering

Particles render in two passes, a fill pass with a soft drop shadow (`shadowBlur: 3`, low-opacity black, slight y-offset) and a stroke pass without shadow for a crisp outline. Hover boosts radius by a fixed amount and shows a tooltip with semantic type, pillar, and year labels. Transitions animate via lerp interpolation with a stagger delay per particle, snapping below a small threshold to avoid perpetual micro-motion. Network edges render as a single batched path per frame rather than one stroke call per edge.

## Annotation layer

The SVG overlay (`#annotation-layer`) carries axes, gridlines, and labels, styled via a small set of CSS classes: `.axis`, `.gridline` (dashed), `.annotation-label`, `.annotation-label-lg` (large cluster counts), `.annotation-label-pillar` (coloured, uppercase pillar names).

## Responsive behaviour

Above 768px, the side-by-side layout holds (25% text panel, 75% sticky visualization). At and below 1199px, the detail panel narrows. At and below 768px, the layout stacks: steps become a scrolling overlay with backdrop blur over a full-bleed canvas.

## Accessibility

`:focus-visible` outlines on all interactive elements; `role="img"` and `aria-label` on canvas elements; `aria-label` on range inputs and pillar buttons; focus management on the detail panel; bilingual `<html lang="de|en">` with CSS-driven language visibility; animations disabled under `prefers-reduced-motion: reduce`. Further accessibility work (a real dialog for the detail panel, a non-canvas data alternative) is tracked in [specification](specification.md).

## Related

- [INDEX](INDEX.md)
- [data](data.md)
- [narrative](narrative.md)
- [architecture](architecture.md)
