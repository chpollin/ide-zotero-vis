/**
 * IDE Data Story - Particle Engine
 * Canvas-based visualization with smooth layout transitions.
 */

(function () {
  'use strict';

  // ─── State ────────────────────────────────────────────
  let canvas, ctx;
  let particles = [];
  let storyItems = [];
  let width = 0, height = 0;
  let dpr = 1;
  let currentLayout = 'cloud';
  let hoveredParticle = null;
  let particleMap = {};
  let overlayElements = [];
  let tooltipEl = null;
  let mapProjection = null;
  let genesisEdges = null;
  let genesisProgress = 0;
  let dateExtent = null;
  let reducedMotion = false;

  // Streamgraph (aggregate) step state.
  let streamResult = null;
  let streamProgress = 0;

  // Person-graph (network step) state. Computed lazily on first network entry.
  let personMarks = [];
  let personMarkMap = {};
  let personEdges = [];
  let personAdjacency = {};
  let personLabels = [];
  let personLayoutReady = false;
  let hoveredPerson = null;

  // Render-loop handle. null means the loop is paused (converged or tab hidden);
  // any state change wakes it through scheduleRender (render discipline, M8).
  let rafId = null;

  // ─── Constants ────────────────────────────────────────
  const PARTICLE_STAGGER = 12;
  const HOVER_RADIUS_BOOST = 3;
  const NETWORK_GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  // Genesis growth: item-item co-authorship edges kept only where two items
  // share at least this many creators. Weight 1 alone yields ~15k edges (a
  // hairball dominated by single common authors); weight >= 2 keeps ~4.3k
  // genuine collaborative pairs. Lines stay very faint so the fabric reads as
  // texture under the growing points.
  const GENESIS_EDGE_MIN_WEIGHT = 2;
  const GENESIS_LINE_OPACITY = 0.07;

  // ─── Initialization ──────────────────────────────────
  function init(canvasEl, items) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    storyItems = items;
    dpr = window.devicePixelRatio || 1;
    tooltipEl = document.getElementById('tooltip');
    reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    resize();

    particles = items.map((item, i) => ({
      id: item.id,
      x: width / 2 + (Math.random() - 0.5) * 50,
      y: height / 2 + (Math.random() - 0.5) * 50,
      targetX: width / 2,
      targetY: height / 2,
      radius: item.radius,
      baseRadius: item.radius,
      color: item.color,
      shape: item.shape || 'circle',
      opacity: 0,
      targetOpacity: 1,
      data: item,
      delay: i * 15,
      startTime: 0
    }));

    // Build fast ID → particle lookup
    particleMap = {};
    particles.forEach(p => { particleMap[p.id] = p; });

    precomputeGenesis();

    // Preload map topology in background
    window.IDECanvasUtils.loadMapTopology();

    scheduleRender();

    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('click', onClick);

    // Pillar filter buttons in scrollytelling
    setupScrollyFilter();

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(onResize, 200);
    });

    // Pause the loop when the tab is hidden, resume it when it returns.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      } else {
        scheduleRender();
      }
    });
  }

  function resize() {
    // Re-read devicePixelRatio on every sizing pass so a move to a display with
    // a different DPR re-scales the canvas instead of keeping the init value.
    dpr = window.devicePixelRatio || 1;
    const rect = canvas.parentElement.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function onResize() {
    resize();
    window.IDECanvasUtils.invalidateMapCache();
    // Person positions depend on canvas size; recompute on next network entry.
    personLayoutReady = false;
    applyLayout(currentLayout, true);
  }

  // ─── Render Loop ──────────────────────────────────────
  // The loop is self-suspending: after a frame it reschedules only while
  // particles or person marks are still animating, and never while the tab is
  // hidden. scheduleRender wakes it on any layout, filter, hover, or progress
  // change.
  function scheduleRender() {
    if (rafId === null && !document.hidden) rafId = requestAnimationFrame(render);
  }

  function render() {
    rafId = null;
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const now = performance.now();

    if (currentLayout === 'map' && mapProjection) {
      window.IDECanvasUtils.drawBaseMap(ctx, mapProjection, width, height);
    }

    // Genesis item-item co-authorship fabric (unchanged M2 codepath).
    if (currentLayout === 'genesis' && genesisEdges) {
      window.IDECanvasUtils.drawNetworkLines(ctx, genesisEdges, particleMap, {
        opacity: GENESIS_LINE_OPACITY,
        lineWidth: 0.5
      });
    }

    // Item particles: in the network step these lerp into faint satellites
    // around their authors and read as a background layer under the person graph;
    // in the streamgraph step they settle into their (year, band) grain slots
    // under the translucent area.
    let active = window.IDECanvasUtils.lerpParticles(particles, now, { threshold: 0.5 });
    window.IDECanvasUtils.drawParticles(ctx, particles);

    // Streamgraph: translucent stacked area over the grains, so the aggregate
    // reads as composed from the same particles (ADR-005).
    if (currentLayout === 'streamgraph' && streamResult) {
      drawStreamAreas();
    }

    // Person graph overlay (network step): edges then nodes then labels, each
    // line connecting two visible person marks.
    if (currentLayout === 'network' && personLayoutReady) {
      const personActive = window.IDECanvasUtils.lerpParticles(personMarks, now, { threshold: 0.5 });
      active = active || personActive;
      const hoverId = hoveredPerson ? hoveredPerson.id : null;
      window.IDEGraph.drawEdges(ctx, personEdges, personMarkMap, hoverId);
      window.IDEGraph.drawNodes(ctx, personMarks, hoverId, personAdjacency);
      window.IDEGraph.drawLabels(ctx, personLabels, personMarkMap, hoverId);
      if (hoveredPerson && !hoveredPerson._labelPlaced) {
        window.IDEGraph.drawHoverLabel(ctx, hoveredPerson);
      }
    }

    // Idle once nothing animates: leave the last frame on the canvas and stop
    // scheduling. Hidden tabs stop too; the visibilitychange handler resumes.
    if (document.hidden) return;
    if (active) rafId = requestAnimationFrame(render);
  }


  // ─── Person Graph (network step) ───────────────────
  // Shared person-graph semantics (ADR-007) via window.IDEGraph. The layout is
  // computed once, lazily, on first entry into the network step and reused; a
  // resize invalidates it so the next entry recomputes at the new size.

  function ensurePersonLayout() {
    if (personLayoutReady) return;
    const graph = window.IDEGraph.computePersonGraph(storyItems);
    const built = window.IDEGraph.buildMarks(graph, width, height, { instant: reducedMotion });
    personMarks = built.marks;
    personMarkMap = built.markMap;
    personEdges = built.edges;
    personAdjacency = built.adjacency;
    personLabels = window.IDEGraph.layoutLabels(ctx, personMarks);
    personLayoutReady = true;
  }

  // Item particles become faint satellites of their visible authors, keeping the
  // ADR-005 "same data points" continuity without drawing lines to them. Items
  // whose authors are all below the visibility threshold settle into a dim band.
  function positionNetworkSatellites() {
    particles.forEach(function (p, idx) {
      const authors = [];
      p.data.creators.forEach(function (name) {
        if (name === 'IDE') return;
        const m = personMarkMap[name];
        if (m) authors.push(m);
      });
      if (authors.length) {
        const ax = d3.mean(authors, function (a) { return a.targetX; });
        const ay = d3.mean(authors, function (a) { return a.targetY; });
        const theta = idx * NETWORK_GOLDEN_ANGLE;
        const rr = 5 + (idx % 6);
        p.targetX = ax + Math.cos(theta) * rr;
        p.targetY = ay + Math.sin(theta) * rr;
        p.targetOpacity = 0.12;
        p.baseRadius = Math.max(1.5, p.data.radius * 0.32);
      } else {
        const span = Math.max(1, width - 80);
        p.targetX = 40 + ((idx * 53) % span);
        p.targetY = height - 26 + (idx % 3) * 5;
        p.targetOpacity = 0.05;
        p.baseRadius = 1.5;
      }
    });
  }


  // ─── Layout Application ───────────────────────────
  function applyLayout(layoutName, instant) {
    currentLayout = layoutName;
    resetPillarFilter();

    // Genesis reveals by simulated time (scroll progress), not by a fixed
    // per-particle stagger, so it clears the stagger delays entirely.
    const stagger = layoutName === 'genesis' ? 0 : PARTICLE_STAGGER;
    particles.forEach((p, i) => {
      p.delay = instant ? 0 : i * stagger;
      p.startTime = 0;
    });

    let layoutResult = null;

    // The pillar filter has no meaning in the person graph (persons carry no
    // pillar), so it is hidden on the network step and shown elsewhere.
    toggleScrollyFilter(layoutName !== 'network');

    if (layoutName === 'network') {
      ensurePersonLayout();
      positionNetworkSatellites();
      hoveredPerson = null;
    } else if (layoutName === 'genesis') {
      // Genesis keeps the timeline positions; growth is expressed by revealing
      // items chronologically as scroll progress drives simulated time, with
      // co-authorship lines appearing once both endpoints are visible.
      layoutResult = window.IDELayouts.timeline(particles, width, height);
      particles.forEach(function (p) {
        p.genesisTargetOpacity = p.targetOpacity;
        p.genesisBaseRadius = p.baseRadius;
      });
      applyGenesisReveal();
    } else if (layoutName === 'streamgraph') {
      layoutResult = window.IDELayouts.streamgraph(particles, width, height);
      streamResult = layoutResult;
      particles.forEach(function (p) {
        p.streamTargetOpacity = p.targetOpacity;
        p.streamBaseRadius = p.baseRadius;
      });
      if (reducedMotion) streamProgress = 1;
      applyStreamReveal();
    } else {
      const fn = window.IDELayouts[layoutName];
      if (fn) layoutResult = fn(particles, width, height);
    }

    // Store map projection for base map rendering
    if (layoutName === 'map' && layoutResult && layoutResult.projection) {
      mapProjection = layoutResult.projection;
      window.IDECanvasUtils.invalidateMapCache();
    } else if (layoutName !== 'map') {
      mapProjection = null;
    }

    clearOverlays();
    drawAnnotations(layoutName, layoutResult);

    if (layoutName === 'genesis') updateGenesisYearLabel();
    scheduleRender();
  }

  // ─── Genesis Growth ───────────────────────────────
  // Scroll progress on the intro step drives simulated time across the data's
  // date extent. A particle is visible once simulated time reaches its date;
  // opacity and radius grow in through the shared lerp pass. Co-authorship
  // lines are drawn by the shared helper, which skips any edge with an
  // invisible endpoint, so a line never reaches into empty space.

  function precomputeGenesis() {
    const dated = particles.filter(function (p) { return p.data.date; });
    if (dated.length > 0) {
      dateExtent = d3.extent(dated, function (p) { return p.data.date.getTime(); });
    }
    const span = dateExtent ? (dateExtent[1] - dateExtent[0]) : 0;
    particles.forEach(function (p) {
      if (p.data.date && span > 0) {
        p.appearAt = (p.data.date.getTime() - dateExtent[0]) / span;
      } else {
        p.appearAt = 1;
      }
    });
    genesisEdges = buildGenesisEdges();
  }

  function buildGenesisEdges() {
    const byCreator = {};
    particles.forEach(function (p) {
      p.data.creators.forEach(function (name) {
        if (name === 'IDE') return;
        (byCreator[name] = byCreator[name] || []).push(p.id);
      });
    });

    const weights = {};
    Object.keys(byCreator).forEach(function (name) {
      const ids = byCreator[name];
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const key = ids[i] < ids[j] ? ids[i] + '|' + ids[j] : ids[j] + '|' + ids[i];
          weights[key] = (weights[key] || 0) + 1;
        }
      }
    });

    const edges = [];
    Object.keys(weights).forEach(function (key) {
      if (weights[key] < GENESIS_EDGE_MIN_WEIGHT) return;
      const parts = key.split('|');
      edges.push({ source: parts[0], target: parts[1] });
    });
    return edges;
  }

  function applyGenesisReveal() {
    particles.forEach(function (p) {
      const visible = reducedMotion || genesisProgress >= p.appearAt;
      if (visible) {
        p.targetOpacity = p.genesisTargetOpacity;
        p.baseRadius = p.genesisBaseRadius;
      } else {
        p.targetOpacity = 0;
        p.baseRadius = 0;
      }
    });
  }

  function setGenesisProgress(progress) {
    if (currentLayout !== 'genesis') return;
    genesisProgress = Math.max(0, Math.min(1, progress));
    if (!reducedMotion) applyGenesisReveal();
    updateGenesisYearLabel();
    scheduleRender();
  }

  function updateGenesisYearLabel() {
    if (!dateExtent) return;
    const svg = d3.select('#annotation-layer');
    let el = svg.select('.genesis-year');
    if (el.empty()) {
      el = svg.append('text')
        .attr('class', 'genesis-year')
        .attr('text-anchor', 'start');
    }
    el.attr('x', width * 0.08).attr('y', height * 0.13);
    const pr = reducedMotion ? 1 : genesisProgress;
    const ms = dateExtent[0] + pr * (dateExtent[1] - dateExtent[0]);
    el.text(new Date(ms).getFullYear());
  }

  // ─── Streamgraph Growth ───────────────────────────
  // Scroll progress on the aggregate step reveals the stack left to right: the
  // area is clipped to the progress x and grains appear once progress reaches
  // their year. Reduced motion renders the full stack at once.

  function applyStreamReveal() {
    particles.forEach(function (p) {
      const appear = p.streamAppear == null ? 1 : p.streamAppear;
      const visible = reducedMotion || streamProgress >= appear;
      if (visible) {
        p.targetOpacity = p.streamTargetOpacity;
        p.baseRadius = p.streamBaseRadius;
      } else {
        p.targetOpacity = 0;
        p.baseRadius = 0;
      }
    });
  }

  function setStreamProgress(progress) {
    if (currentLayout !== 'streamgraph') return;
    streamProgress = Math.max(0, Math.min(1, progress));
    if (!reducedMotion) applyStreamReveal();
    scheduleRender();
  }

  function drawStreamAreas() {
    const series = streamResult.series;
    const margin = streamResult.margin;
    const x = streamResult.scales.x;

    const pr = reducedMotion ? 1 : streamProgress;
    const clipRight = margin.left + pr * ((width - margin.right) - margin.left);

    ctx.save();
    if (pr < 1) {
      ctx.beginPath();
      ctx.rect(0, 0, clipRight, height);
      ctx.clip();
    }

    series.forEach(function (layer) {
      if (!layer.hasData) return;
      const dimmed = !(activePillarFilter === 'all' || activePillarFilter === layer.pillar);
      const pts = layer.points;

      ctx.globalAlpha = dimmed ? 0.1 : 0.72;
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].yTop);
        else ctx.lineTo(pts[i].x, pts[i].yTop);
      }
      for (let i = pts.length - 1; i >= 0; i--) {
        ctx.lineTo(pts[i].x, pts[i].yBottom);
      }
      ctx.closePath();
      ctx.fill();

      // Crisp top edge, following the design's hairline data outlines.
      ctx.globalAlpha = dimmed ? 0.12 : 0.9;
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].yTop);
        else ctx.lineTo(pts[i].x, pts[i].yTop);
      }
      ctx.stroke();
    });

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ─── Annotation Rendering ─────────────────────────
  function drawAnnotations(layoutName, layoutResult) {
    if (!window.IDEAnnotations) return;
    window.IDEAnnotations.clear();

    if ((layoutName === 'timeline' || layoutName === 'genesis') && layoutResult && layoutResult.scales) {
      drawTimelineAnnotations(layoutResult);
    } else if (layoutName === 'clusters' && layoutResult && layoutResult.clusterPositions) {
      drawClusterAnnotations(layoutResult);
    } else if (layoutName === 'streamgraph' && layoutResult && layoutResult.streamMode) {
      drawStreamAnnotations(layoutResult);
    } else if (layoutName === 'map' && layoutResult) {
      drawMapAnnotations(layoutResult);
    }
  }

  function drawStreamAnnotations(result) {
    const scales = result.scales;
    const margin = result.margin;
    var lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
    var pillarLabels = window.IDEData.PILLAR_LABELS || {};

    // X axis: biennial year ticks (mono), matching the timeline language.
    var tickYears = [];
    for (var yr = 2008; yr <= 2024; yr += 2) tickYears.push(yr);
    window.IDEAnnotations.drawXAxis(scales.x, width, height, {
      tickValues: tickYears,
      tickFormat: d3.format('d'),
      margin: { bottom: margin.bottom }
    });

    // Horizontal gridlines and numeric y ticks (items per year).
    window.IDEAnnotations.drawGridlines(scales.y, width, height, 'horizontal', {
      ticks: 4,
      margin: { left: margin.left, right: margin.right }
    });
    var yLabels = [];
    scales.y.ticks(4).forEach(function (v) {
      yLabels.push({
        text: String(v),
        x: margin.left - 8,
        y: scales.y(v),
        anchor: 'end',
        fontSize: '0.58rem',
        color: 'rgba(0,0,0,0.35)'
      });
    });
    // Y-axis title, top-left of the plot.
    yLabels.push({
      text: lang === 'de' ? 'Beiträge / Jahr' : 'Items / year',
      x: margin.left - 8,
      y: margin.top - 14,
      anchor: 'start',
      className: 'annotation-label'
    });
    window.IDEAnnotations.drawLabels(yLabels);

    // Inline pillar band labels, placed at each band's thickest point.
    var pillarColors = window.IDEData.PILLAR_COLORS;
    var bandLabels = [];
    result.series.forEach(function (layer) {
      if (!layer.hasData || !layer.labelable) return;
      var labelObj = pillarLabels[layer.pillar];
      var text = labelObj ? (labelObj[lang] || labelObj.short || layer.pillar) : layer.pillar;
      bandLabels.push({
        text: text,
        x: layer.labelX,
        y: layer.labelY,
        anchor: 'middle',
        className: 'annotation-label-pillar',
        color: pillarColors[layer.pillar] || 'rgba(0,0,0,0.6)'
      });
    });
    window.IDEAnnotations.drawLabels(bandLabels);

    // Undated tray label.
    if (result.undated && result.undated.count > 0) {
      var text = lang === 'de'
        ? 'Ohne Datum (' + result.undated.count + ')'
        : 'Undated (' + result.undated.count + ')';
      window.IDEAnnotations.drawLabels([{
        text: text,
        x: result.undated.x,
        y: result.undated.y - 22,
        anchor: 'middle',
        fontSize: '0.6rem',
        color: 'rgba(0,0,0,0.35)'
      }]);
    }
  }

  function drawTimelineAnnotations(result) {
    const { scales, margin, undated } = result;
    var pillarColors = window.IDEData.PILLAR_COLORS;
    var pillarLabels = window.IDEData.PILLAR_LABELS || {};
    var lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';

    // X axis (years)
    window.IDEAnnotations.drawXAxis(scales.x, width, height, {
      ticks: d3.timeYear.every(2),
      tickFormat: d3.timeFormat('%Y'),
      margin: { bottom: margin.bottom }
    });

    // Y axis (semantic pillar labels with colours)
    var domain = scales.y.domain();
    var labels = [];
    domain.forEach(function (pillar) {
      var bandY = scales.y(pillar);
      var bandH = scales.y.bandwidth();
      var labelObj = pillarLabels[pillar];
      var text = labelObj ? (labelObj[lang] || labelObj.short || pillar) : pillar;
      labels.push({
        text: text,
        x: margin.left - 8,
        y: bandY + bandH / 2,
        anchor: 'end',
        className: 'annotation-label-pillar',
        color: pillarColors[pillar] || 'rgba(0,0,0,0.4)'
      });
    });
    window.IDEAnnotations.drawLabels(labels);

    // Gridlines
    window.IDEAnnotations.drawGridlines(scales.x, width, height, 'vertical', {
      ticks: d3.timeYear.every(2),
      margin: { top: margin.top, bottom: margin.bottom }
    });

    // Undated cluster label
    if (undated && undated.count > 0) {
      var lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
      var text = lang === 'de'
        ? 'Ohne Datum (' + undated.count + ')'
        : 'Undated (' + undated.count + ')';
      window.IDEAnnotations.drawLabels([{
        text: text,
        x: undated.x,
        y: undated.y - 40,
        anchor: 'middle',
        fontSize: '0.6rem'
      }]);
    }
  }

  function drawClusterAnnotations(result) {
    var lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
    var pillarColors = window.IDEData.PILLAR_COLORS;
    var pillarLabels = window.IDEData.PILLAR_LABELS || {};
    var positions = result.clusterPositions;
    var groups = result.groups;

    var labels = [];
    Object.keys(positions).forEach(function (pillar) {
      var pos = positions[pillar];
      var count = groups[pillar] || 0;
      if (count === 0) return;

      var labelObj = pillarLabels[pillar];
      var text = labelObj ? (labelObj[lang] || pillar) : pillar;

      // Large count number above cluster
      labels.push({
        text: String(count),
        x: width * pos.x,
        y: height * pos.y - 55,
        anchor: 'middle',
        className: 'annotation-label-lg',
        color: pillarColors[pillar] || 'rgba(0,0,0,0.2)'
      });

      // Pillar name below count
      labels.push({
        text: text,
        x: width * pos.x,
        y: height * pos.y - 35,
        anchor: 'middle',
        className: 'annotation-label-pillar',
        color: pillarColors[pillar] || 'rgba(0,0,0,0.4)'
      });
    });
    window.IDEAnnotations.drawLabels(labels);
  }


  function drawMapAnnotations(result) {
    if (!result || !result.projection) return;

    var projection = result.projection;
    var placeCounts = result.placeCounts || {};

    // City labels for places with ≥2 items
    var labels = [];
    Object.keys(placeCounts).forEach(function (place) {
      var info = placeCounts[place];
      if (info.count < 2 || !info.coords) return;
      var projected = projection(info.coords);
      if (!projected) return;
      labels.push({
        text: place + ' (' + info.count + ')',
        x: projected[0] + 12,
        y: projected[1] - 8,
        anchor: 'start',
        fontSize: '0.6rem',
        color: 'rgba(0,0,0,0.4)'
      });
    });
    window.IDEAnnotations.drawLabels(labels);

    // Without coords label
    if (result.withoutCoordsCount > 0) {
      var lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
      var text = lang === 'de'
        ? 'Ohne Ortsangabe (' + result.withoutCoordsCount + ')'
        : 'No location (' + result.withoutCoordsCount + ')';
      window.IDEAnnotations.drawLabels([{
        text: text,
        x: width * 0.85,
        y: height * 0.85 - 35,
        anchor: 'middle',
        fontSize: '0.6rem',
        color: 'rgba(0,0,0,0.25)'
      }]);
    }
  }

  // ─── Overlay Management ───────────────────────────
  function clearOverlays() {
    overlayElements.forEach(el => el.remove());
    overlayElements = [];
  }

  // ─── Mouse Interaction ────────────────────────────
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Network step: hover person nodes (ego-network highlight), not the faint
    // item satellites.
    if (currentLayout === 'network' && personLayoutReady) {
      const m = window.IDEGraph.markAt(personMarks, mx, my);
      if (m !== hoveredPerson) {
        hoveredPerson = m;
        if (m) {
          showPersonTooltip(e, m);
          canvas.style.cursor = 'pointer';
        } else {
          hideTooltip();
          canvas.style.cursor = 'default';
        }
        scheduleRender(); // ego-network highlight needs a redraw
      } else if (m) {
        updateTooltipPosition(e);
      }
      return;
    }

    const found = window.IDECanvasUtils.findHoveredParticle(particles, mx, my);

    if (found !== hoveredParticle) {
      if (hoveredParticle) {
        hoveredParticle.baseRadius = hoveredParticle.data.radius;
      }
      hoveredParticle = found;
      if (found) {
        found.baseRadius = found.data.radius + HOVER_RADIUS_BOOST;
        showTooltip(e, found);
        canvas.style.cursor = 'pointer';
      } else {
        hideTooltip();
        canvas.style.cursor = 'default';
      }
      scheduleRender(); // hover radius boost animates in
    } else if (found) {
      updateTooltipPosition(e);
    }
  }

  function onMouseLeave() {
    if (hoveredParticle) {
      hoveredParticle.baseRadius = hoveredParticle.data.radius;
      hoveredParticle = null;
    }
    hoveredPerson = null;
    hideTooltip();
    canvas.style.cursor = 'default';
    scheduleRender();
  }

  function onClick() {
    // Network step is hover-only in the story; item click still opens a detail.
    if (currentLayout === 'network') return;
    if (hoveredParticle) {
      document.dispatchEvent(new CustomEvent('particle-click', { detail: hoveredParticle.data }));
    }
  }

  // ─── Tooltip ──────────────────────────────────────
  function showTooltip(e, p) {
    if (!tooltipEl) return;
    tooltipEl.innerHTML = window.IDECanvasUtils.createTooltipContent(p.data);
    tooltipEl.style.display = 'block';
    updateTooltipPosition(e);
  }

  function showPersonTooltip(e, mark) {
    if (!tooltipEl) return;
    tooltipEl.innerHTML = window.IDEGraph.tooltipContent(mark);
    tooltipEl.style.display = 'block';
    updateTooltipPosition(e);
  }

  function updateTooltipPosition(e) {
    if (!tooltipEl) return;
    const pad = 15;
    let x = e.clientX + pad;
    let y = e.clientY - pad;
    const rect = tooltipEl.getBoundingClientRect();
    if (x + rect.width > window.innerWidth) x = e.clientX - rect.width - pad;
    if (y < 0) y = e.clientY + pad;
    tooltipEl.style.left = `${x}px`;
    tooltipEl.style.top = `${y}px`;
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.style.display = 'none';
  }

  // ─── Scrollytelling Pillar Filter ─────────────────
  let activePillarFilter = 'all';

  function toggleScrollyFilter(show) {
    const el = document.getElementById('scrolly-filter');
    if (el) el.classList.toggle('is-hidden', !show);
  }

  function setupScrollyFilter() {
    document.querySelectorAll('.sf-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.sf-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        activePillarFilter = btn.dataset.pillar;
        applyPillarFilter();
      });
    });
  }

  function applyPillarFilter() {
    // Streamgraph: filtered pillar stays at grain opacity, others dim; the area
    // dimming is handled in drawStreamAreas via activePillarFilter, so the
    // bands stay visible for context (FR-02).
    if (currentLayout === 'streamgraph') {
      particles.forEach(function (p) {
        const appear = p.streamAppear == null ? 1 : p.streamAppear;
        if (!reducedMotion && streamProgress < appear) {
          p.targetOpacity = 0;
          p.baseRadius = 0;
          return;
        }
        if (activePillarFilter === 'all' || p.data.pillar === activePillarFilter) {
          p.targetOpacity = p.streamTargetOpacity;
          p.baseRadius = p.streamBaseRadius;
        } else {
          p.targetOpacity = 0.04;
          p.baseRadius = p.data.radius * 0.4;
        }
      });
      scheduleRender();
      return;
    }
    particles.forEach(function (p) {
      // In genesis, items not yet reached by simulated time stay hidden
      // regardless of the pillar filter.
      if (currentLayout === 'genesis' && !reducedMotion && genesisProgress < p.appearAt) {
        p.targetOpacity = 0;
        p.baseRadius = 0;
        return;
      }
      if (activePillarFilter === 'all' || p.data.pillar === activePillarFilter) {
        // Don't override network highlighting
        if (currentLayout === 'genesis') {
          p.targetOpacity = p.genesisTargetOpacity;
          p.baseRadius = p.genesisBaseRadius;
        } else if (currentLayout !== 'network') {
          p.targetOpacity = 1;
          p.baseRadius = p.data.radius;
        }
      } else {
        p.targetOpacity = 0.08;
        p.baseRadius = p.data.radius * 0.5;
      }
    });
    scheduleRender();
  }

  function resetPillarFilter() {
    activePillarFilter = 'all';
    document.querySelectorAll('.sf-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.pillar === 'all');
    });
  }

  // ─── Public API ───────────────────────────────────
  window.IDEParticles = { init, applyLayout, setGenesisProgress, setStreamProgress };

})();
