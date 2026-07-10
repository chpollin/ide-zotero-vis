/**
 * IDE Data Story - Shared Layout Functions
 * Used by both the scrollytelling particle engine and the interactive explorer.
 *
 * Each function sets targetX, targetY, targetOpacity, baseRadius on particle objects.
 */

(function () {
  'use strict';

  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

  // ─── Layout Configuration ───────────────────────────
  const CLOUD_RADIUS_RATIO = 0.35;

  const TIMELINE_MARGINS = { left: 0.08, right: 0.08, top: 0.10, bottom: 0.12 };
  const TIMELINE_TYPE_ORDER = [
    'book', 'journalArticle', 'conferencePaper', 'bookSection',
    'presentation', 'document', 'blogPost', 'webpage'
  ];
  const TYPE_LABELS = {
    book:            { de: 'Buch',                  en: 'Book' },
    journalArticle:  { de: 'Zeitschriftenartikel',  en: 'Journal Article' },
    conferencePaper: { de: 'Konferenzbeitrag',      en: 'Conference Paper' },
    bookSection:     { de: 'Buchkapitel',            en: 'Book Section' },
    presentation:    { de: 'Vortrag',               en: 'Presentation' },
    document:        { de: 'Dokument',               en: 'Document' },
    blogPost:        { de: 'Blogbeitrag',            en: 'Blog Post' },
    webpage:         { de: 'Webseite',               en: 'Webpage' }
  };

  const NETWORK_MARGIN = 80;

  const MAP_CENTER = [10.5, 50.5];
  const MAP_SCALE_RATIO = 2.5;
  const MAP_PLACE_SPREAD = 10;
  const MAP_NO_COORDS_SPREAD = 6;

  // ─── Cloud (Phyllotaxis Spiral) ────────────────────

  function cloud(ps, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) * CLOUD_RADIUS_RATIO;
    const len = ps.length;

    for (let i = 0; i < len; i++) {
      const p = ps[i];
      const r = Math.sqrt(i / len) * maxR;
      const theta = i * GOLDEN_ANGLE;
      p.targetX = cx + r * Math.cos(theta);
      p.targetY = cy + r * Math.sin(theta);
      p.targetOpacity = 1;
      p.baseRadius = p.data.radius;
    }
    return null;
  }

  // ─── Timeline (x = date, y = pillar band) ─────────
  //
  // X strictly encodes the item date via d3.scaleTime; no year binning and no
  // rightward drift. Where items share a date region a deterministic beeswarm
  // spreads them vertically inside the pillar lane so none overlap while every
  // x stays on the date scale. Y groups by pillar (Schools, RIDE, SIDE); dot
  // size encodes publication type; colour matches pillar.

  // Main pillars as swim-lanes. SIDE sits in the middle lane because it holds
  // the densest same-date columns (year-only dates pile up, e.g. 36 SIDE items
  // dated 2011). A central lane lets those columns extend into the adjacent
  // lanes, which are empty on exactly those dates, instead of running off the
  // canvas edge.
  const MAIN_PILLARS = ['Schools', 'SIDE', 'RIDE'];

  // Marks shrink in the timeline so dense same-date columns stay compact while
  // remaining legible. Radius still encodes type; only the view scale changes
  // (permitted by ADR-005).
  const TIMELINE_RADIUS_SCALE = 0.7;

  // Extra spacing added to each item radius when packing a lane, so marks keep
  // a small gap rather than touching.
  const BEESWARM_GAP = 1.2;
  // Vertical band reserved above the axis for the subordinate secondary
  // pillars (Events, Varia).
  const SECONDARY_LANE_H = 42;
  const UNDATED_TRAY_COLS = 5;
  const UNDATED_TRAY_SPACING = 13;

  // Deterministic symmetric beeswarm. Items must be pre-sorted by x ascending.
  // For each item it picks the y offset closest to the lane centre (0) that
  // clears every already-placed neighbour, so the result packs tightly around
  // the centre line, never overlaps, and depends only on the input order.
  // Writes `_beeOffset` on each item and returns the largest absolute offset.
  function beeswarmOffsets(items, xOf, rOf) {
    const eps = 1e-4;
    const placed = [];
    let maxR = 0;
    for (const it of items) { const r = rOf(it); if (r > maxR) maxR = r; }

    let maxAbs = 0;
    for (const it of items) {
      const cx = xOf(it);
      const cr = rOf(it);

      const neighbors = [];
      for (let k = placed.length - 1; k >= 0; k--) {
        const a = placed[k];
        const dx = cx - a.x;
        if (dx > cr + maxR) break; // placed sorted by x; earlier ones are farther left
        if (dx < cr + a.r) neighbors.push(a);
      }

      let chosen = 0;
      if (neighbors.length) {
        const cands = [0];
        for (const a of neighbors) {
          const dx = cx - a.x;
          const dr = cr + a.r;
          const seg = dr * dr - dx * dx;
          if (seg > 0) {
            const dy = Math.sqrt(seg);
            cands.push(a.y + dy, a.y - dy);
          }
        }
        // Nearest to centre first; deterministic tie-break by signed value.
        cands.sort((p, q) => (Math.abs(p) - Math.abs(q)) || (p - q));
        chosen = null;
        for (const y of cands) {
          let free = true;
          for (const a of neighbors) {
            const dx = cx - a.x;
            const dy = y - a.y;
            const dr = cr + a.r;
            if (dr * dr - eps > dx * dx + dy * dy) { free = false; break; }
          }
          if (free) { chosen = y; break; }
        }
        if (chosen === null) chosen = 0;
      }

      it._beeOffset = chosen;
      placed.push({ x: cx, y: chosen, r: cr });
      const abs = Math.abs(chosen) + cr;
      if (abs > maxAbs) maxAbs = abs;
    }
    return maxAbs;
  }

  function byDateThenId(a, b) {
    const d = a.data.date - b.data.date;
    if (d !== 0) return d;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  function timeline(ps, w, h) {
    const dated = [];
    const undated = [];
    for (const p of ps) {
      if (p.data.date) dated.push(p);
      else undated.push(p);
    }

    if (dated.length === 0) {
      cloud(ps, w, h);
      return null;
    }

    const margin = {
      left: w * TIMELINE_MARGINS.left,
      right: w * TIMELINE_MARGINS.right,
      top: h * TIMELINE_MARGINS.top,
      bottom: h * TIMELINE_MARGINS.bottom
    };

    const extent = d3.extent(dated, p => p.data.date);
    const x = d3.scaleTime()
      .domain(extent)
      .range([margin.left, w - margin.right]);

    // Three main swim-lanes by pillar, leaving a strip above the axis for the
    // subordinate secondary pillars.
    const yBand = d3.scaleBand()
      .domain(MAIN_PILLARS)
      .range([margin.top, h - margin.bottom - SECONDARY_LANE_H])
      .padding(0.18);

    // Group by pillar
    const byPillar = {};
    MAIN_PILLARS.forEach(function (name) { byPillar[name] = []; });
    const secondary = []; // Events + Varia

    for (const p of dated) {
      if (byPillar[p.data.pillar]) {
        byPillar[p.data.pillar].push(p);
      } else {
        secondary.push(p);
      }
    }

    // Position items within each pillar band via the beeswarm. The packing
    // radius is (drawn radius + gap) * scale, so the drawn radius stays below
    // it and marks never overlap at their rendered size.
    //
    // Year-only dates make dense same-date columns (e.g. 36 SIDE items in 2011).
    // A first pass at the base scale measures the tallest column; if it would
    // exceed the usable height the scale shrinks so the tallest column fits on
    // the canvas. On a normal-height canvas the scale stays at the base value.
    const usableHalf = (h - margin.bottom - SECONDARY_LANE_H - margin.top) / 2;
    const mainLanes = [];
    let maxAbs = 1;
    for (const pillar of MAIN_PILLARS) {
      const items = byPillar[pillar];
      if (items.length === 0) continue;
      items.sort(byDateThenId);
      const m = beeswarmOffsets(
        items,
        p => x(p.data.date),
        p => (p.data.radius + BEESWARM_GAP) * TIMELINE_RADIUS_SCALE
      );
      if (m > maxAbs) maxAbs = m;
      mainLanes.push({ pillar, items });
    }

    const fit = Math.min(1, (usableHalf * 0.98) / maxAbs);
    const scale = TIMELINE_RADIUS_SCALE * fit;

    for (const lane of mainLanes) {
      const center = yBand(lane.pillar) + yBand.bandwidth() / 2;
      if (fit < 1) {
        beeswarmOffsets(
          lane.items,
          p => x(p.data.date),
          p => (p.data.radius + BEESWARM_GAP) * scale
        );
      }
      for (const p of lane.items) {
        p.targetX = x(p.data.date);
        p.targetY = center + p._beeOffset;
        p.targetOpacity = 1;
        p.baseRadius = p.data.radius * scale;
      }
    }

    // Secondary items (Events, Varia): subordinate beeswarm strip above the
    // axis, smaller and dimmed, still on the true date scale.
    const secCenter = h - margin.bottom - SECONDARY_LANE_H / 2;
    if (secondary.length) {
      const secScale = TIMELINE_RADIUS_SCALE * 0.85;
      secondary.sort(byDateThenId);
      beeswarmOffsets(secondary, p => x(p.data.date), p => p.data.radius * secScale + 0.8);
      for (const p of secondary) {
        p.targetX = x(p.data.date);
        p.targetY = secCenter + p._beeOffset;
        p.targetOpacity = 0.4;
        p.baseRadius = p.data.radius * secScale;
      }
    }

    // Undated items — compact grid tray, bottom-right, dimmed. A quiet row
    // grid replaces the earlier spiral so the special case reads as a set-aside
    // tray rather than a decorative swirl.
    const undatedCount = undated.length;
    const trayX = w - margin.right - (UNDATED_TRAY_COLS - 1) * UNDATED_TRAY_SPACING;
    const trayY = h - margin.bottom * 0.55;
    undated.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    undated.forEach((p, i) => {
      const col = i % UNDATED_TRAY_COLS;
      const row = Math.floor(i / UNDATED_TRAY_COLS);
      p.targetX = trayX + col * UNDATED_TRAY_SPACING;
      p.targetY = trayY + row * UNDATED_TRAY_SPACING;
      p.targetOpacity = 0.3;
      p.baseRadius = p.data.radius * 0.7;
    });

    const trayCenterX = trayX + (UNDATED_TRAY_COLS - 1) * UNDATED_TRAY_SPACING / 2;
    return {
      scales: { x: x, y: yBand },
      margin: margin,
      undated: { count: undatedCount, x: trayCenterX, y: trayY }
    };
  }

  // ─── Clusters (grouped by pillar, compact spirals) ──
  //
  // Shows proportional distribution: three large clusters for main pillars,
  // two smaller ones for Events + Varia. No time axis — purely categorical.

  const CLUSTER_POSITIONS = {
    Schools: { x: 0.22, y: 0.42 },
    RIDE:    { x: 0.50, y: 0.42 },
    SIDE:    { x: 0.78, y: 0.42 },
    Events:  { x: 0.35, y: 0.82 },
    Varia:   { x: 0.65, y: 0.82 }
  };

  function clusters(ps, w, h) {
    const groups = { Schools: [], RIDE: [], SIDE: [], Events: [], Varia: [] };

    for (const p of ps) {
      const g = groups[p.data.pillar];
      if (g) g.push(p);
      else groups.Varia.push(p);
    }

    const allPillars = Object.keys(CLUSTER_POSITIONS);

    for (const name of allPillars) {
      const items = groups[name];
      if (!items || items.length === 0) continue;

      const pos = CLUSTER_POSITIONS[name];
      const cx = w * pos.x;
      const cy = h * pos.y;
      const isSecondary = (name === 'Events' || name === 'Varia');
      const spacing = isSecondary ? 2.5 : 3;

      items.forEach((p, i) => {
        const r = Math.sqrt(i) * (p.data.radius * 0.6 + spacing);
        const theta = i * GOLDEN_ANGLE;
        p.targetX = cx + r * Math.cos(theta);
        p.targetY = cy + r * Math.sin(theta);
        p.targetOpacity = isSecondary ? 0.5 : 1;
        p.baseRadius = p.data.radius;
      });
    }

    return {
      clusterPositions: CLUSTER_POSITIONS,
      groups: {
        Schools: groups.Schools.length,
        RIDE: groups.RIDE.length,
        SIDE: groups.SIDE.length,
        Events: groups.Events.length,
        Varia: groups.Varia.length
      }
    };
  }

  // ─── Network (uses precomputed positions) ──────────

  function network(ps, w, h, opts) {
    const positions = opts && opts.networkPositions;
    if (!positions) return;

    const allPos = Object.values(positions);
    const xExtent = d3.extent(allPos, d => d.rawX);
    const yExtent = d3.extent(allPos, d => d.rawY);

    const scaleX = d3.scaleLinear().domain(xExtent).range([NETWORK_MARGIN, w - NETWORK_MARGIN]);
    const scaleY = d3.scaleLinear().domain(yExtent).range([NETWORK_MARGIN, h - NETWORK_MARGIN]);

    for (const id of Object.keys(positions)) {
      const pos = positions[id];
      pos.x = scaleX(pos.rawX);
      pos.y = scaleY(pos.rawY);
    }

    for (const p of ps) {
      const pos = positions[p.id];
      if (pos) {
        p.targetX = pos.x;
        p.targetY = pos.y;
        p.targetOpacity = 1;
        p.baseRadius = p.data.radius;
      } else {
        p.targetX = w / 2 + (Math.random() - 0.5) * 100;
        p.targetY = h * 0.9;
        p.targetOpacity = 0.2;
      }
    }
  }

  // ─── Map (d3.geoMercator projection) ──────────────

  function map(ps, w, h) {
    // Fit projection to the visible canvas area with padding
    const mapPadding = 80;
    const projection = d3.geoMercator()
      .center(MAP_CENTER)
      .scale(Math.min(w, h) * MAP_SCALE_RATIO)
      .translate([w * 0.5, h * 0.45]); // slightly above center to leave room below

    const byPlace = {};
    const withoutCoords = [];

    for (const p of ps) {
      if (p.data.coords) {
        const key = p.data.place || 'unknown';
        if (!byPlace[key]) byPlace[key] = [];
        byPlace[key].push(p);
      } else {
        withoutCoords.push(p);
      }
    }

    for (const placeKey of Object.keys(byPlace)) {
      const group = byPlace[placeKey];
      const base = projection(group[0].data.coords);
      if (!base) continue;

      group.forEach((p, i) => {
        if (group.length === 1) {
          p.targetX = base[0];
          p.targetY = base[1];
        } else {
          const r = Math.sqrt(i) * MAP_PLACE_SPREAD;
          const theta = i * GOLDEN_ANGLE;
          p.targetX = base[0] + r * Math.cos(theta);
          p.targetY = base[1] + r * Math.sin(theta);
        }
        p.targetOpacity = 1;
        p.baseRadius = p.data.radius;
      });
    }

    // Items without coordinates: arrange as a neat horizontal row
    // at the bottom of the map, sorted by pillar, with reduced opacity
    withoutCoords.sort(function (a, b) {
      if (a.data.pillar < b.data.pillar) return -1;
      if (a.data.pillar > b.data.pillar) return 1;
      return 0;
    });
    const rowY = h - 40;
    const totalWidth = w * 0.7;
    const startX = w * 0.15;
    const spacing = withoutCoords.length > 1
      ? Math.min(12, totalWidth / withoutCoords.length)
      : 0;
    withoutCoords.forEach((p, i) => {
      p.targetX = startX + i * spacing;
      p.targetY = rowY + ((i % 2) * 6); // slight stagger for legibility
      p.targetOpacity = 0.15;
      p.baseRadius = p.data.radius * 0.5;
    });

    // Collect place counts for annotations
    const placeCounts = {};
    for (const placeKey of Object.keys(byPlace)) {
      placeCounts[placeKey] = {
        count: byPlace[placeKey].length,
        coords: byPlace[placeKey][0].data.coords
      };
    }

    return {
      projection: projection,
      placeCounts: placeCounts,
      withoutCoordsCount: withoutCoords.length
    };
  }

  // ─── Export ────────────────────────────────────────

  window.IDELayouts = { cloud, timeline, clusters, network, map, TYPE_LABELS };

})();
