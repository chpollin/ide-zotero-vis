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

The story runs in the Editopia 2026 design language, a post-digital minimalism. The chrome is strictly monochrome, ink black on paper white and off-white, ordered by hairline black borders and rounded container boxes, with contrast carried by inversion instead of colour. The data marks keep their categorical pillar colours, so colour stays an encoding channel while the interface stays unbunt. The source of truth for the language is `editopia2026/styles.css`; the adoption is fixed as ADR-006 in [specification](specification.md) and was implemented as milestone M1 in [plan](plan.md).

## Design stance

Colour is an encoding channel rather than decoration. Pillar colour and item-type shape are the two encodings that persist across every layout transition, so the visual language stays legible independent of arrangement. The chrome itself carries no colour accent. Geometry is restrained, a left border on step cards, a top border as a stats separator, 8px and 12px radii on panels, buttons, and tooltips, no gradients or drop shadows beyond the particle fill pass. Typography splits by family, Inter for headings and body, JetBrains Mono for every label and number.

Four deliberate deviations from the pure Editopia monochrome keep the visualization readable and bind the implementation (ADR-006 in [specification](specification.md)). Data marks stay coloured. The canvas stage stays off-white, with black inversion reserved for small UI. Axes and gridlines keep fine grey hairlines rather than solid black frames. Dense toolbars stay crisp while panels, buttons, and tooltips round.

## Design system

### Colour tokens

Defined in `style.css` `:root`. Surfaces are paper white `--bg` `#FFFFFF` and off-white `--bg-warm` and `--bg-canvas` `#F4F4F4`. Text runs ink black `--text-primary` `#000000`, `--text-secondary` `#4A4A4A`, decorative grey `--text-dim` `#999999`, and information-bearing grey `--text-info` `#595959`. Borders are the black hairline `--border-strong` `#000000` and the subtle `--border` `rgba(0,0,0,.08)`. The accent is black; there is no colour accent token. Radii are `--radius` `8px` and `--radius-lg` `12px`, transitions `--transition-fast` `150ms`.

Pillar colours are the CSS mirror of `PILLAR_COLORS` in `src/data.js` and must stay identical in both. Contrast is measured against the off-white canvas `#F4F4F4`, threshold 3:1 for graphical objects.

| Pillar | Value | Contrast |
|---|---|---|
| Schools | `#9A7209` | 3.6:1 |
| RIDE | `#2a7a6f` | 4.7:1 |
| SIDE | `#a0522d` | 5.3:1 |
| Events | `#4F6F80` | 4.6:1 |
| Varia | `#595959` | 7.0:1 |

Colour-vision safety rests on the redundant shape encoding; the warm pair (Schools, SIDE) and the cool pair (RIDE, Events) keep distinct shapes. Varia at `#595959` ties the residual category to Editopia's content grey and marks it as unbunt. See [data](data.md) for the canonical mapping and the semantic labels (Schools→Lehre/Teaching, RIDE→Rezensionen/Reviews, SIDE→Forschung/Research).

### Typography

Two families from Google Fonts, both SIL OFL, requested as `Inter:wght@400;500;600;700` and `JetBrains+Mono:wght@400;500;600`. Inter carries body text and headings; headings use weight 500 with `letter-spacing: -0.02em`. JetBrains Mono uppercase with wide letter-spacing carries kickers, labels, filter and layout buttons, legend text, stat numbers, cluster counts, and the SVG annotation labels. No serif loads. Exact sizes are in `style.css`.

### Shape encoding

Publication type maps to one of four particle shapes (square, circle, triangle, diamond) and to a radius; both mappings are canonical in `src/data.js` (`TYPE_SHAPE`, `TYPE_RADIUS`) and described in [data](data.md); this document does not duplicate them.

### Component language

Buttons, the language toggle, the tooltip, badges, and the explorer frame carry black hairline borders and 8px or 12px radii instead of shadows. Neutral buttons invert on hover, black ground with white text, and the active state uses the same inversion. Pillar filter buttons preview their pillar colour on hover and fill with it when active. Segmented toolbars stay crisp with square corners, the scrollytelling pillar filter and the explorer layout and pillar rows among them.

## Particle rendering

Particles render in two passes, a fill pass with a soft drop shadow (`shadowBlur: 3`, low-opacity black, slight y-offset) and a stroke pass without shadow for a crisp outline. Hover boosts radius by a fixed amount and shows a tooltip with semantic type, pillar, and year labels. Transitions animate via lerp interpolation with a stagger delay per particle, snapping below a small threshold to avoid perpetual micro-motion. Network edges render as a single batched path per frame rather than one stroke call per edge.

## Annotation layer

The SVG overlay (`#annotation-layer`) carries axes, gridlines, and labels. Axes and gridlines keep fine grey hairlines. Label text is JetBrains Mono, styled via a small set of CSS classes, `.axis .tick text`, `.axis-y-label`, `.annotation-label`, `.annotation-label-lg` (large cluster counts), and `.annotation-label-pillar` (coloured, uppercase pillar names). `annotations.js` sets the mono family inline on the axis tick text and the y-axis labels, since it styles those selections directly.

## Responsive behaviour

Above 768px, the side-by-side layout holds (25% text panel, 75% sticky visualization). At and below 1199px, the detail panel narrows. At and below 768px, the layout stacks, and the steps become a scrolling overlay with backdrop blur over a full-bleed canvas.

## Accessibility

`:focus-visible` outlines on all interactive elements; `role="img"` and `aria-label` on canvas elements; `aria-label` and `aria-valuetext` on the year range inputs, `aria-label` on pillar buttons; bilingual `<html lang="de|en">` with CSS-driven language visibility; animations disabled under `prefers-reduced-motion: reduce`.

The Explorer detail panel is a modal dialog with a focus trap, focus return, and Escape-as-Back (M8, ADR-009 in [specification](specification.md)). A collapsible data table under the Explorer canvas gives a non-canvas alternative to the visualization, rendered from the same items and mirroring the active filters, styled in the mono-uppercase label language with a sticky off-white header row and hairline row borders. It carries a caption naming it the accessible view, `scope="col"` column headers, and a `scope="row"` title per row.

## Related

- [INDEX](INDEX.md)
- [specification](specification.md)
- [narrative](narrative.md)
- [architecture](architecture.md)
- [plan](plan.md)
