/**
 * IDE Data Story - Person Graph
 * One shared co-authorship semantics for the story network step and the
 * Explorer network layout (ADR-007). Nodes are persons (the institutional
 * "IDE" author excluded); node size encodes publication count; edges encode
 * co-authorship weighted by shared items. Items with more than the creator
 * cap are excluded from edge formation so multi-editor volumes do not
 * manufacture cliques. Visible nodes are persons at or above the item
 * threshold that keep at least one edge to another visible person; on the full
 * data this yields one connected component (65 nodes at the ADR-007 defaults).
 *
 * The module owns the graph computation, a deterministic force layout, and the
 * canvas rendering of nodes, edges, and labels, so both engines draw the same
 * marks. It depends on d3 (force) and window.IDEData (CORE_RESEARCHERS).
 */

(function () {
  'use strict';

  const INSTITUTIONAL_AUTHOR = 'IDE';
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

  // ADR-007 defaults. Items with strictly more person-creators than the cap
  // contribute no edges; persons need at least MIN_ITEMS items to be candidate
  // nodes.
  const DEFAULT_CAP = 10;
  const DEFAULT_MIN_ITEMS = 2;

  // Node appearance. Core researchers read as solid ink marks, the periphery as
  // lighter hollow marks, so the core-periphery structure is visible at rest.
  const NODE_MIN_R = 5;
  const NODE_MAX_R = 24;
  const CORE_FILL = '#111111';
  const NODE_FILL = '#F4F4F4';
  const NODE_STROKE = 'rgba(0,0,0,0.75)';
  const LABEL_FONT = "600 11px 'JetBrains Mono', 'Roboto Mono', monospace";
  const LABEL_COLOR = 'rgba(0,0,0,0.72)';

  function coreList() {
    return (window.IDEData && window.IDEData.CORE_RESEARCHERS) || [];
  }

  function personCreators(item) {
    return item.creators.filter(function (c) { return c !== INSTITUTIONAL_AUTHOR; });
  }

  function radiusForCount(count) {
    var r = NODE_MIN_R + Math.sqrt(count) * 2.4;
    return Math.max(NODE_MIN_R, Math.min(NODE_MAX_R, r));
  }

  // ─── Graph computation ───────────────────────────────
  // Pure over the given item set; passing a filtered subset (Explorer) yields
  // the person graph induced by those items, so year and pillar filters act on
  // persons through their items.
  function computePersonGraph(items, opts) {
    opts = opts || {};
    var cap = opts.megaCliqueCap == null ? DEFAULT_CAP : opts.megaCliqueCap;
    var minItems = opts.minItems == null ? DEFAULT_MIN_ITEMS : opts.minItems;
    var core = coreList();

    var itemCount = {};
    var personItems = {};
    var spanMin = {};
    var spanMax = {};

    items.forEach(function (it) {
      var uniq = Array.from(new Set(personCreators(it)));
      uniq.forEach(function (name) {
        itemCount[name] = (itemCount[name] || 0) + 1;
        (personItems[name] = personItems[name] || []).push(it.id);
        if (typeof it.year === 'number') {
          spanMin[name] = spanMin[name] == null ? it.year : Math.min(spanMin[name], it.year);
          spanMax[name] = spanMax[name] == null ? it.year : Math.max(spanMax[name], it.year);
        }
      });
    });

    // Weighted person-person edges, capped against clique inflation.
    var weights = {};
    items.forEach(function (it) {
      var people = Array.from(new Set(personCreators(it))).sort();
      if (cap != null && people.length > cap) return;
      for (var i = 0; i < people.length; i++) {
        for (var j = i + 1; j < people.length; j++) {
          var key = people[i] + '' + people[j];
          weights[key] = (weights[key] || 0) + 1;
        }
      }
    });

    function active(name) { return itemCount[name] >= minItems; }

    var edges = [];
    var nodeSet = {};
    Object.keys(weights).forEach(function (key) {
      var parts = key.split('');
      var a = parts[0], b = parts[1];
      if (!active(a) || !active(b)) return;
      edges.push({ source: a, target: b, weight: weights[key] });
      nodeSet[a] = true;
      nodeSet[b] = true;
    });

    var nodes = Object.keys(nodeSet).map(function (name) {
      return {
        id: name,
        itemCount: itemCount[name],
        items: personItems[name],
        yearMin: spanMin[name] == null ? null : spanMin[name],
        yearMax: spanMax[name] == null ? null : spanMax[name],
        isCore: core.indexOf(name) !== -1
      };
    });

    var adjacency = {};
    nodes.forEach(function (n) { adjacency[n.id] = new Set(); });
    edges.forEach(function (e) {
      adjacency[e.source].add(e.target);
      adjacency[e.target].add(e.source);
    });

    return { nodes: nodes, edges: edges, adjacency: adjacency };
  }

  // ─── Deterministic force layout ──────────────────────
  // Seeded from a phyllotaxis spiral ordered by degree so no two nodes start
  // coincident (which would otherwise trigger d3-force's random jiggle). Same
  // input, same layout.
  function seedPositions(graph, width, height) {
    var sorted = graph.nodes.slice().sort(function (a, b) {
      var da = graph.adjacency[a.id].size;
      var db = graph.adjacency[b.id].size;
      return (db - da) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    var cx = width / 2, cy = height / 2;
    var maxR = Math.min(width, height) * 0.4;
    var n = sorted.length;
    sorted.forEach(function (node, i) {
      var r = Math.sqrt((i + 0.5) / n) * maxR;
      var theta = i * GOLDEN_ANGLE;
      node.x = cx + r * Math.cos(theta);
      node.y = cy + r * Math.sin(theta);
      node.vx = 0;
      node.vy = 0;
    });
  }

  function runForceLayout(graph, width, height, opts) {
    opts = opts || {};
    seedPositions(graph, width, height);
    var ticks = opts.ticks || 320;
    var sim = d3.forceSimulation(graph.nodes)
      .force('link', d3.forceLink(graph.edges)
        .id(function (d) { return d.id; })
        .distance(opts.linkDistance || 46)
        .strength(function (e) {
          var deg = Math.min(graph.adjacency[e.source.id || e.source].size,
                             graph.adjacency[e.target.id || e.target].size);
          return 1 / Math.max(1, deg);
        }))
      .force('charge', d3.forceManyBody().strength(opts.charge || -170))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(function (n) {
        return radiusForCount(n.itemCount) + 3;
      }))
      .stop();
    for (var i = 0; i < ticks; i++) sim.tick();
    return graph;
  }

  // Uniform fit of the settled layout into the canvas, preserving aspect so the
  // graph is not stretched.
  function fitToCanvas(graph, width, height, pad) {
    pad = pad == null ? 70 : pad;
    var nodes = graph.nodes;
    if (nodes.length === 0) return;
    var xs = nodes.map(function (n) { return n.x; });
    var ys = nodes.map(function (n) { return n.y; });
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var spanX = Math.max(1e-6, maxX - minX);
    var spanY = Math.max(1e-6, maxY - minY);
    var scale = Math.min((width - 2 * pad) / spanX, (height - 2 * pad) / spanY);
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    nodes.forEach(function (n) {
      n.x = width / 2 + (n.x - cx) * scale;
      n.y = height / 2 + (n.y - cy) * scale;
    });
  }

  // ─── Marks ───────────────────────────────────────────
  // Build render marks (animatable via IDECanvasUtils.lerpParticles) at the
  // laid-out target positions. Marks start near canvas centre so a lazy compute
  // on step entry grows the graph in.
  function buildMarks(graph, width, height, opts) {
    opts = opts || {};
    runForceLayout(graph, width, height, opts);
    fitToCanvas(graph, width, height, opts.pad);

    var cx = width / 2, cy = height / 2;
    var marks = graph.nodes.map(function (n) {
      var r = radiusForCount(n.itemCount);
      return {
        id: n.id,
        node: n,
        x: opts.instant ? n.x : cx + (n.x - cx) * 0.25,
        y: opts.instant ? n.y : cy + (n.y - cy) * 0.25,
        targetX: n.x,
        targetY: n.y,
        radius: opts.instant ? r : r * 0.5,
        baseRadius: r,
        opacity: opts.instant ? 1 : 0,
        targetOpacity: 1,
        isCore: n.isCore,
        itemCount: n.itemCount,
        yearMin: n.yearMin,
        yearMax: n.yearMax,
        items: n.items,
        delay: 0,
        startTime: 0
      };
    });
    var markMap = {};
    marks.forEach(function (m) { markMap[m.id] = m; });
    return { marks: marks, markMap: markMap, edges: graph.edges, adjacency: graph.adjacency };
  }

  // ─── Rendering ───────────────────────────────────────
  function egoSet(adjacency, highlightId) {
    if (!highlightId) return null;
    var set = new Set([highlightId]);
    (adjacency[highlightId] || new Set()).forEach(function (n) { set.add(n); });
    return set;
  }

  function drawEdges(ctx, edges, markMap, highlightId) {
    if (!edges || edges.length === 0) return;
    ctx.save();
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i];
      var s = markMap[e.source.id || e.source];
      var t = markMap[e.target.id || e.target];
      if (!s || !t) continue;
      var incident = highlightId && (s.id === highlightId || t.id === highlightId);
      var base = Math.min(0.28, 0.08 + e.weight * 0.05);
      var alpha = highlightId ? (incident ? Math.max(0.35, base) : 0.04) : base;
      ctx.strokeStyle = 'rgba(0,0,0,' + alpha + ')';
      ctx.lineWidth = incident ? 1.1 : 0.6;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawNodes(ctx, marks, highlightId, adjacency) {
    var ego = egoSet(adjacency, highlightId);
    ctx.save();
    for (var i = 0; i < marks.length; i++) {
      var m = marks[i];
      if (m.opacity <= 0) continue;
      var dim = ego && !ego.has(m.id);
      ctx.globalAlpha = (dim ? 0.15 : 1) * m.opacity;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      if (m.isCore) {
        ctx.fillStyle = CORE_FILL;
        ctx.fill();
      } else {
        ctx.fillStyle = NODE_FILL;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = NODE_STROKE;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function surname(name) {
    var parts = name.split(' ');
    return parts[parts.length - 1];
  }

  // Greedy label placement over bounding boxes. Core labels are always placed
  // (the narrative names them); others only if they clear every placed box.
  // Unplaced marks get _labelPlaced = false so callers can reveal them on hover.
  function layoutLabels(ctx, marks) {
    ctx.save();
    ctx.font = LABEL_FONT;
    var ordered = marks.slice().sort(function (a, b) {
      return (b.isCore - a.isCore) || (b.itemCount - a.itemCount) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    var placed = [];
    var out = [];
    ordered.forEach(function (m) {
      var text = surname(m.id);
      var w = ctx.measureText(text).width;
      var h = 11;
      var box = {
        x: m.targetX - w / 2,
        y: m.targetY - m.baseRadius - 4 - h,
        w: w,
        h: h
      };
      var overlaps = placed.some(function (q) {
        return !(box.x + box.w < q.x || q.x + q.w < box.x ||
                 box.y + box.h < q.y || q.y + q.h < box.y);
      });
      if (m.isCore || !overlaps) {
        placed.push(box);
        out.push({ id: m.id, text: text, x: m.targetX, y: box.y + h, core: m.isCore });
        m._labelPlaced = true;
      } else {
        m._labelPlaced = false;
      }
    });
    ctx.restore();
    return out;
  }

  function drawLabels(ctx, labels, markMap, highlightId) {
    ctx.save();
    ctx.font = LABEL_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    labels.forEach(function (l) {
      var m = markMap[l.id];
      if (!m) return;
      var dim = highlightId && l.id !== highlightId && !(m.node && false);
      ctx.globalAlpha = highlightId ? (l.id === highlightId ? 1 : 0.25) : (l.core ? 1 : 0.85);
      ctx.fillStyle = l.core ? '#000000' : LABEL_COLOR;
      // Follow the animated mark position so labels track the grow-in.
      ctx.fillText(l.text, m.x, m.y + (m.y - m.targetY));
    });
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // Draw a single label for a hovered mark whose static label was dropped.
  function drawHoverLabel(ctx, mark) {
    if (!mark) return;
    ctx.save();
    ctx.font = LABEL_FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000000';
    ctx.fillText(surname(mark.id), mark.x, mark.y - mark.baseRadius - 6);
    ctx.restore();
  }

  function markAt(marks, mx, my, pad) {
    pad = pad || 4;
    for (var i = marks.length - 1; i >= 0; i--) {
      var m = marks[i];
      if (m.opacity < 0.1) continue;
      var dx = mx - m.x, dy = my - m.y;
      var hit = m.radius + pad;
      if (dx * dx + dy * dy < hit * hit) return m;
    }
    return null;
  }

  function tooltipContent(mark) {
    var lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
    var count = mark.itemCount;
    var pubLabel = lang === 'de'
      ? (count === 1 ? 'Publikation' : 'Publikationen')
      : (count === 1 ? 'publication' : 'publications');
    var span = '';
    if (mark.yearMin != null) {
      span = mark.yearMin === mark.yearMax
        ? String(mark.yearMin)
        : mark.yearMin + '–' + mark.yearMax;
    }
    var meta = count + ' ' + pubLabel;
    if (span) meta += ' · ' + span;
    return '<div>' + mark.id + '</div>' +
      '<div class="tooltip-type">' + meta + '</div>';
  }

  window.IDEGraph = {
    computePersonGraph: computePersonGraph,
    buildMarks: buildMarks,
    runForceLayout: runForceLayout,
    radiusForCount: radiusForCount,
    drawEdges: drawEdges,
    drawNodes: drawNodes,
    layoutLabels: layoutLabels,
    drawLabels: drawLabels,
    drawHoverLabel: drawHoverLabel,
    markAt: markAt,
    tooltipContent: tooltipContent,
    DEFAULT_CAP: DEFAULT_CAP,
    DEFAULT_MIN_ITEMS: DEFAULT_MIN_ITEMS
  };

})();
