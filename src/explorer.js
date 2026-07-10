/**
 * IDE Data Story - Interactive Explorer
 * Post-scrollytelling exploration mode with search, facet filters, a detail
 * panel, and URL-addressable state (M7).
 *
 * URL state. The Explorer serializes its state into location.hash as
 * `#explorer?layout=&pillar=&type=&q=&person=&ymin=&ymax=&item=`. Only
 * non-default parameters are written. Filter, layout, search, and person
 * changes use history.replaceState (no history spam); opening an item detail
 * uses pushState so the browser Back button closes the panel. A `popstate`
 * listener re-applies the hash, and a hash present on load activates the
 * Explorer and restores the state, so a filtered, selected view survives reload
 * via its URL.
 *
 * Filter model. The year, pillar, type, person, and search filters all reduce
 * the particle set (they rebuild it from getFilteredItems), consistent with the
 * pre-M7 Explorer behaviour where year and pillar already removed non-matching
 * items rather than dimming them. Search matches item titles and creator names
 * diacritic-insensitively (NFD normalization), so typing a person's name is the
 * search-integrated route to a person filter; clicking a person node in the
 * network layout is the explicit route and shows a removable filter chip.
 */

(function () {
  'use strict';

  let explorerCanvas = null;
  let explorerCtx = null;
  let explorerParticles = [];
  let allItems = [];
  let currentLayout = 'cloud';
  let isActive = false;
  let width = 0, height = 0, dpr = 1;
  let hoveredParticle = null;
  let tooltipEl = null;
  // Person-graph (network layout) state, shared semantics via window.IDEGraph.
  let personMarks = [];
  let personMarkMap = {};
  let personEdges = [];
  let personAdjacency = {};
  let personLabels = [];
  let hoveredPerson = null;
  const activeFilters = {
    yearMin: 2008, yearMax: 2024, pillar: 'all',
    types: [], q: '', person: null
  };
  let selectedItemId = null;   // reflected as `item` in the hash
  let itemPushed = false;      // true when the open item added a history entry
  let pendingItemId = null;    // item to open once the canvas is built (deep link)
  let restoring = false;       // guards writeHash against re-entrant restores
  let searchDebounce = null;
  let resizeDebounce = null;
  // Render-loop handle. null means the loop is paused (converged or tab hidden);
  // a state change wakes it through scheduleExplorerRender (render discipline).
  let explorerRafId = null;
  // Detail dialog: element that had focus before the dialog opened (focus is
  // returned to it on close) and the active focus-trap keydown handler.
  let dialogTrigger = null;
  let dialogKeyHandler = null;

  // ─── Constants ──────────────────────────────────────
  const EXPLORER_STAGGER = 8;
  const EXPLORER_LAYOUT_STAGGER = 5;
  const EXPLORER_INITIAL_JITTER = 100;
  const HOVER_RADIUS_BOOST = 3;
  const TOOLTIP_MAX_WIDTH = 300;
  const YEAR_MIN = 2008, YEAR_MAX = 2024;
  const SEARCH_DEBOUNCE_MS = 180;
  const VALID_LAYOUTS = ['cloud', 'timeline', 'clusters', 'network', 'map'];
  const VALID_TYPES = ['square', 'circle', 'diamond', 'triangle'];
  const VALID_PILLARS = ['all', 'Schools', 'RIDE', 'SIDE', 'Events'];

  // ─── Initialization ──────────────────────────────

  function init(items) {
    allItems = items;

    document.addEventListener('explorer-activate', activate);
    document.addEventListener('explorer-deactivate', deactivate);

    setupSearch();
    setupTypeFilter();
    setupFilters();
    setupLayoutButtons();
    setupDetailPanel();

    window.addEventListener('popstate', function () {
      if (!isActive) return;
      restoreFromHash();
    });

    // Pause the loop when the tab is hidden, resume it when it returns.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (explorerRafId !== null) { cancelAnimationFrame(explorerRafId); explorerRafId = null; }
      } else {
        scheduleExplorerRender();
      }
    });

    // Re-read devicePixelRatio and re-fit the canvas on resize (DPR can change
    // on a move between displays); recompute the person layout, which is
    // size-dependent, when the network layout is active.
    window.addEventListener('resize', function () {
      if (!isActive) return;
      clearTimeout(resizeDebounce);
      resizeDebounce = setTimeout(function () {
        resizeExplorer();
        createExplorerParticles();
        applyExplorerLayout(currentLayout);
      }, 200);
    });

    // The data table and canvas label are language-dependent; refresh on toggle.
    var langToggle = document.getElementById('lang-toggle');
    if (langToggle) {
      langToggle.addEventListener('click', function () {
        setTimeout(function () { if (isActive) { updateItemCount(); updateDataTable(); } }, 0);
      });
    }

    // Deep link: a `#explorer` hash on load activates the Explorer and restores
    // the serialized state, scrolling the section into view.
    const parsed = readHash();
    if (parsed) {
      applyParsedState(parsed);
      // The hash already holds the intended state, so suppress writeHash during
      // this initial build to avoid pushing a duplicate history entry.
      restoring = true;
      activate();
      restoring = false;
      const section = document.getElementById('explorer-section');
      if (section) section.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }

  function activate() {
    if (isActive) return; // idempotent: scroll re-entry must not stack loops
    isActive = true;
    const section = document.getElementById('explorer-section');
    if (section) section.classList.remove('hidden');

    explorerCanvas = document.getElementById('explorer-canvas');
    if (!explorerCanvas) return;

    explorerCtx = explorerCanvas.getContext('2d');
    dpr = window.devicePixelRatio || 1;
    tooltipEl = document.getElementById('explorer-tooltip');

    resizeExplorer();
    syncControlsFromState();
    createExplorerParticles();
    applyExplorerLayout(currentLayout);
    scheduleExplorerRender();

    explorerCanvas.addEventListener('mousemove', onMouseMove);
    explorerCanvas.addEventListener('mouseleave', onMouseLeave);
    explorerCanvas.addEventListener('click', onClick);

    if (pendingItemId) {
      const it = allItems.find(function (i) { return i.id === pendingItemId; });
      pendingItemId = null;
      if (it) showDetail(it);
    }
  }

  function deactivate() {
    isActive = false;
    if (explorerRafId !== null) { cancelAnimationFrame(explorerRafId); explorerRafId = null; }
    if (explorerCanvas) {
      explorerCanvas.removeEventListener('mousemove', onMouseMove);
      explorerCanvas.removeEventListener('mouseleave', onMouseLeave);
      explorerCanvas.removeEventListener('click', onClick);
    }
  }

  function resizeExplorer() {
    if (!explorerCanvas) return;
    dpr = window.devicePixelRatio || 1;
    const rect = explorerCanvas.parentElement.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    explorerCanvas.width = width * dpr;
    explorerCanvas.height = height * dpr;
    explorerCanvas.style.width = `${width}px`;
    explorerCanvas.style.height = `${height}px`;
    explorerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createExplorerParticles() {
    const filtered = getFilteredItems();
    explorerParticles = filtered.map((item, i) => ({
      id: item.id,
      x: width / 2 + (Math.random() - 0.5) * EXPLORER_INITIAL_JITTER,
      y: height / 2 + (Math.random() - 0.5) * EXPLORER_INITIAL_JITTER,
      targetX: width / 2,
      targetY: height / 2,
      radius: item.radius,
      baseRadius: item.radius,
      color: item.color,
      shape: item.shape || 'circle',
      opacity: 0,
      targetOpacity: 1,
      data: item,
      delay: i * EXPLORER_STAGGER,
      startTime: 0
    }));
  }

  // ─── Render ───────────────────────────────────────

  // The loop is self-suspending: it reschedules only while particles or person
  // marks still animate, and never while the tab is hidden.
  // scheduleExplorerRender wakes it on any layout, filter, or hover change.
  function scheduleExplorerRender() {
    if (isActive && explorerRafId === null && !document.hidden) {
      explorerRafId = requestAnimationFrame(renderExplorer);
    }
  }

  function renderExplorer() {
    explorerRafId = null;
    if (!isActive || !explorerCtx) return;

    explorerCtx.clearRect(0, 0, width, height);
    const now = performance.now();

    let active = window.IDECanvasUtils.lerpParticles(explorerParticles, now, { threshold: 0 });
    window.IDECanvasUtils.drawParticles(explorerCtx, explorerParticles);

    // Person graph overlay (network layout): item particles are hidden and the
    // shared person-graph marks are drawn instead.
    if (currentLayout === 'network' && personMarks.length > 0) {
      const personActive = window.IDECanvasUtils.lerpParticles(personMarks, now, { threshold: 0.5 });
      active = active || personActive;
      const hoverId = hoveredPerson ? hoveredPerson.id : null;
      window.IDEGraph.drawEdges(explorerCtx, personEdges, personMarkMap, hoverId);
      window.IDEGraph.drawNodes(explorerCtx, personMarks, hoverId, personAdjacency);
      window.IDEGraph.drawLabels(explorerCtx, personLabels, personMarkMap, hoverId);
      if (hoveredPerson && !hoveredPerson._labelPlaced) {
        window.IDEGraph.drawHoverLabel(explorerCtx, hoveredPerson);
      }
    }

    // Idle once nothing animates: keep the last frame and stop scheduling.
    if (document.hidden) return;
    if (active) explorerRafId = requestAnimationFrame(renderExplorer);
  }

  // ─── Layouts ──────────────────────────────────────

  function applyExplorerLayout(name) {
    currentLayout = name;

    document.querySelectorAll('.layout-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.layout === name);
    });

    explorerParticles.forEach((p, i) => {
      p.delay = i * EXPLORER_LAYOUT_STAGGER;
      p.startTime = 0;
    });

    if (name === 'network') {
      computeExplorerPersonGraph();
      // Hide item particles; the person marks carry the network layout.
      explorerParticles.forEach(p => { p.targetOpacity = 0; });
    } else {
      personMarks = [];
      hoveredPerson = null;
      const fn = window.IDELayouts[name];
      if (fn) fn(explorerParticles, width, height);
    }

    updateItemCount();
    updateDataTable();
    scheduleExplorerRender();
    writeHash(false);
  }

  // Shared person-graph semantics (ADR-007). The Explorer's filters act on
  // persons through their items: the graph is computed over the filtered item
  // set, so a person appears only when it has enough items in the filter window,
  // and edges follow.
  function computeExplorerPersonGraph() {
    const items = getFilteredItems();
    const graph = window.IDEGraph.computePersonGraph(items);
    const built = window.IDEGraph.buildMarks(graph, width, height, {});
    personMarks = built.marks;
    personMarkMap = built.markMap;
    personEdges = built.edges;
    personAdjacency = built.adjacency;
    personLabels = window.IDEGraph.layoutLabels(explorerCtx, personMarks);
    hoveredPerson = null;
  }

  // ─── Item Count ─────────────────────────────────────

  function updateItemCount() {
    var el = document.getElementById('explorer-item-count');
    if (!el) return;
    var lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
    var shown = getFilteredItems().length;
    var total = allItems.length;
    el.textContent = lang === 'de'
      ? shown + ' von ' + total + ' Items'
      : shown + ' of ' + total + ' items';
  }

  // ─── Accessible data table ────────────────────────
  // A non-canvas alternative rendered from the same items (M8). It reflects the
  // active Explorer filters (getFilteredItems), so a screen-reader user reads
  // the same subset the canvas draws; unfiltered it lists the full set. The
  // canvas keeps its aria-label and points to this table as the accessible view.
  function cell(tag, text, scope) {
    const el = document.createElement(tag);
    if (scope) el.setAttribute('scope', scope);
    el.textContent = text;
    return el;
  }

  function updateDataTable() {
    const body = document.getElementById('explorer-table-body');
    if (!body) return;
    const lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
    const typeLabels = (window.IDELayouts && window.IDELayouts.TYPE_LABELS) || {};
    const pillarLabels = (window.IDEData && window.IDEData.PILLAR_LABELS) || {};
    const items = getFilteredItems();

    const frag = document.createDocumentFragment();
    items.forEach(function (it) {
      const tr = document.createElement('tr');
      tr.appendChild(cell('th', it.title, 'row'));
      tr.appendChild(cell('td', it.year ? String(it.year) : '—'));
      const t = typeLabels[it.type];
      tr.appendChild(cell('td', t ? (t[lang] || t.de) : it.type));
      const p = pillarLabels[it.pillar];
      tr.appendChild(cell('td', p ? (p[lang] || it.pillar) : (it.pillar || '—')));
      tr.appendChild(cell('td', it.creators && it.creators.length ? it.creators.join(', ') : '—'));
      frag.appendChild(tr);
    });
    body.replaceChildren(frag);

    const caption = document.getElementById('explorer-table-caption');
    if (caption) {
      const total = allItems.length;
      caption.textContent = lang === 'de'
        ? 'Zugängliche Ansicht der Visualisierung. ' + items.length + ' von ' + total
          + ' Publikationen, gefiltert nach den aktiven Explorer-Einstellungen.'
        : 'Accessible view of the visualization. ' + items.length + ' of ' + total
          + ' publications, filtered by the active Explorer settings.';
    }

    if (explorerCanvas) {
      explorerCanvas.setAttribute('aria-label', lang === 'de'
        ? 'Interaktiver Explorer der IDE-Publikationen. Die Datentabelle unter der Visualisierung ist die zugängliche Ansicht.'
        : 'Interactive explorer of the IDE publications. The data table below the visualization is the accessible view.');
    }
  }

  // ─── Filters ──────────────────────────────────────

  // Diacritic-insensitive fold: NFD decomposition then strip combining marks.
  function fold(s) {
    return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function matchesSearch(item, needle) {
    if (!needle) return true;
    if (fold(item.title).indexOf(needle) !== -1) return true;
    return item.creators.some(function (c) { return fold(c).indexOf(needle) !== -1; });
  }

  function getFilteredItems() {
    const needle = fold(activeFilters.q);
    return allItems.filter(item => {
      if (item.year && (item.year < activeFilters.yearMin || item.year > activeFilters.yearMax)) return false;
      if (activeFilters.pillar !== 'all' && item.pillar !== activeFilters.pillar) return false;
      if (activeFilters.types.length && activeFilters.types.indexOf(item.shape) === -1) return false;
      if (activeFilters.person && item.creators.indexOf(activeFilters.person) === -1) return false;
      if (!matchesSearch(item, needle)) return false;
      return true;
    });
  }

  function applyFilters() {
    createExplorerParticles();
    applyExplorerLayout(currentLayout);
    updateChips();
  }

  function setupSearch() {
    const input = document.getElementById('explorer-search');
    if (!input) return;
    updateSearchPlaceholder();
    input.addEventListener('input', () => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        activeFilters.q = input.value.trim();
        if (isActive) applyFilters();
      }, SEARCH_DEBOUNCE_MS);
    });
    // The placeholder is language-dependent; refresh it on the language toggle.
    const toggle = document.getElementById('lang-toggle');
    if (toggle) toggle.addEventListener('click', () => setTimeout(updateSearchPlaceholder, 0));
  }

  function updateSearchPlaceholder() {
    const input = document.getElementById('explorer-search');
    if (!input) return;
    const lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
    input.placeholder = lang === 'de' ? 'Titel oder Person suchen…' : 'Search title or person…';
  }

  function setupTypeFilter() {
    document.querySelectorAll('.type-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.type;
        const idx = activeFilters.types.indexOf(t);
        if (idx === -1) activeFilters.types.push(t);
        else activeFilters.types.splice(idx, 1);
        btn.classList.toggle('active', activeFilters.types.indexOf(t) !== -1);
        if (isActive) applyFilters();
      });
    });
  }

  function setupFilters() {
    const minSlider = document.getElementById('year-min');
    const maxSlider = document.getElementById('year-max');
    const yearLabel = document.getElementById('year-label');

    if (minSlider && maxSlider) {
      const updateYears = () => {
        activeFilters.yearMin = parseInt(minSlider.value);
        activeFilters.yearMax = parseInt(maxSlider.value);
        if (activeFilters.yearMin > activeFilters.yearMax) {
          activeFilters.yearMax = activeFilters.yearMin;
          maxSlider.value = minSlider.value;
        }
        if (yearLabel) yearLabel.textContent = `${activeFilters.yearMin} – ${activeFilters.yearMax}`;
        syncYearAria(minSlider, maxSlider);
        if (isActive) applyFilters();
      };
      minSlider.addEventListener('input', updateYears);
      maxSlider.addEventListener('input', updateYears);
      syncYearAria(minSlider, maxSlider);
    }

    document.querySelectorAll('.pillar-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.pillar-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeFilters.pillar = btn.dataset.pillar;
        if (isActive) applyFilters();
      });
    });
  }

  // The two native range inputs stay the year control (they are keyboard-
  // operable and expose valuemin/max/now from their min/max/value); a bespoke
  // two-thumb slider is not built. syncYearAria adds a readable aria-valuetext
  // so a screen reader announces the bound, not just the raw number.
  function syncYearAria(minSlider, maxSlider) {
    const lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
    if (minSlider) {
      minSlider.setAttribute('aria-valuetext',
        (lang === 'de' ? 'Von ' : 'From ') + minSlider.value);
    }
    if (maxSlider) {
      maxSlider.setAttribute('aria-valuetext',
        (lang === 'de' ? 'Bis ' : 'To ') + maxSlider.value);
    }
  }

  function setupLayoutButtons() {
    document.querySelectorAll('.layout-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (isActive) applyExplorerLayout(btn.dataset.layout);
      });
    });
  }

  // ─── Active-filter chips ──────────────────────────
  // Only the person filter carries a visible chip; it has no dedicated toolbar
  // control, so the chip is the only place to see and clear it.
  function updateChips() {
    const box = document.getElementById('explorer-chips');
    if (!box) return;
    box.innerHTML = '';
    if (activeFilters.person) {
      const lang = (window.IDENarrative && window.IDENarrative.getLanguage()) || 'de';
      const chip = document.createElement('span');
      chip.className = 'filter-chip';
      const label = document.createElement('span');
      label.className = 'filter-chip-label';
      label.textContent = (lang === 'de' ? 'Person: ' : 'Person: ') + activeFilters.person;
      const close = document.createElement('button');
      close.className = 'filter-chip-close';
      close.type = 'button';
      close.setAttribute('aria-label', lang === 'de' ? 'Personen-Filter entfernen' : 'Remove person filter');
      close.innerHTML = '&times;';
      close.addEventListener('click', () => {
        activeFilters.person = null;
        if (isActive) applyFilters();
      });
      chip.appendChild(label);
      chip.appendChild(close);
      box.appendChild(chip);
    }
  }

  // ─── URL state ────────────────────────────────────

  function writeHash(push) {
    if (restoring) return;
    const params = new URLSearchParams();
    if (currentLayout !== 'cloud') params.set('layout', currentLayout);
    if (activeFilters.pillar !== 'all') params.set('pillar', activeFilters.pillar);
    if (activeFilters.types.length) params.set('type', activeFilters.types.join(','));
    if (activeFilters.q) params.set('q', activeFilters.q);
    if (activeFilters.person) params.set('person', activeFilters.person);
    if (activeFilters.yearMin !== YEAR_MIN) params.set('ymin', String(activeFilters.yearMin));
    if (activeFilters.yearMax !== YEAR_MAX) params.set('ymax', String(activeFilters.yearMax));
    if (selectedItemId) params.set('item', selectedItemId);
    const qs = params.toString();
    const url = '#explorer' + (qs ? '?' + qs : '');
    if (push) history.pushState(null, '', url);
    else history.replaceState(null, '', url);
  }

  function readHash() {
    const hash = location.hash || '';
    if (hash.indexOf('#explorer') !== 0) return null;
    const qi = hash.indexOf('?');
    const params = new URLSearchParams(qi === -1 ? '' : hash.slice(qi + 1));
    return params;
  }

  // Apply a parsed URLSearchParams into the filter/layout/selection state,
  // clamping to the known-valid vocabularies so a hand-edited hash cannot break
  // the view.
  function applyParsedState(params) {
    const layout = params.get('layout');
    currentLayout = VALID_LAYOUTS.indexOf(layout) !== -1 ? layout : 'cloud';

    const pillar = params.get('pillar');
    activeFilters.pillar = VALID_PILLARS.indexOf(pillar) !== -1 ? pillar : 'all';

    const type = params.get('type');
    activeFilters.types = type
      ? type.split(',').filter(function (t) { return VALID_TYPES.indexOf(t) !== -1; })
      : [];

    activeFilters.q = params.get('q') || '';
    activeFilters.person = params.get('person') || null;

    const ymin = parseInt(params.get('ymin'), 10);
    const ymax = parseInt(params.get('ymax'), 10);
    activeFilters.yearMin = isNaN(ymin) ? YEAR_MIN : Math.max(YEAR_MIN, Math.min(YEAR_MAX, ymin));
    activeFilters.yearMax = isNaN(ymax) ? YEAR_MAX : Math.max(YEAR_MIN, Math.min(YEAR_MAX, ymax));
    if (activeFilters.yearMin > activeFilters.yearMax) activeFilters.yearMax = activeFilters.yearMin;

    const item = params.get('item');
    pendingItemId = item || null;
  }

  // popstate / Back-button path: re-read the hash and re-apply, including
  // opening or closing the detail panel to match the `item` parameter.
  function restoreFromHash() {
    const params = readHash();
    restoring = true;
    if (!params) {
      restoring = false;
      hideDetail();
      return;
    }
    applyParsedState(params);
    syncControlsFromState();
    createExplorerParticles();
    applyExplorerLayout(currentLayout);
    updateChips();
    restoring = false;

    const wantItem = pendingItemId;
    pendingItemId = null;
    if (wantItem) {
      const it = allItems.find(function (i) { return i.id === wantItem; });
      if (it && it.id !== selectedItemId) { restoring = true; showDetail(it); restoring = false; }
      else if (it) { selectedItemId = it.id; }
    } else if (selectedItemId) {
      selectedItemId = null;
      hideDetailUi();
    }
  }

  // Reflect the current state into the toolbar controls (used on activate and on
  // restore), without firing their change handlers.
  function syncControlsFromState() {
    const search = document.getElementById('explorer-search');
    if (search) search.value = activeFilters.q;

    document.querySelectorAll('.type-btn').forEach(function (btn) {
      btn.classList.toggle('active', activeFilters.types.indexOf(btn.dataset.type) !== -1);
    });

    document.querySelectorAll('.pillar-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.pillar === activeFilters.pillar);
    });

    document.querySelectorAll('.layout-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.layout === currentLayout);
    });

    const minSlider = document.getElementById('year-min');
    const maxSlider = document.getElementById('year-max');
    const yearLabel = document.getElementById('year-label');
    if (minSlider) minSlider.value = String(activeFilters.yearMin);
    if (maxSlider) maxSlider.value = String(activeFilters.yearMax);
    if (yearLabel) yearLabel.textContent = activeFilters.yearMin + ' – ' + activeFilters.yearMax;
    syncYearAria(minSlider, maxSlider);

    updateChips();
  }

  // ─── Detail Panel ─────────────────────────────────

  function setupDetailPanel() {
    const closeBtn = document.getElementById('detail-close');
    if (closeBtn) closeBtn.addEventListener('click', hideDetail);

    const copyBtn = document.getElementById('detail-copy');
    if (copyBtn) copyBtn.addEventListener('click', copyDeepLink);

    document.addEventListener('particle-click', e => {
      showDetail(e.detail);
    });
  }

  function copyDeepLink() {
    const btn = document.getElementById('detail-copy');
    const link = location.href;
    const done = () => {
      if (!btn) return;
      btn.classList.add('copied');
      setTimeout(() => btn.classList.remove('copied'), 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(done).catch(done);
    } else {
      // Fallback for non-secure contexts without the async clipboard API.
      const ta = document.createElement('textarea');
      ta.value = link;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) { /* no-op */ }
      document.body.removeChild(ta);
      done();
    }
  }

  function showDetail(item) {
    const panel = document.getElementById('detail-panel');
    if (!panel) return;

    const lang = window.IDENarrative ? window.IDENarrative.getLanguage() : 'de';
    const color = window.IDEData.PILLAR_COLORS[item.pillar] || '#595959';

    document.getElementById('detail-title').textContent = item.title;

    const badge = `<span class="meta-pillar-badge" style="--badge-color:${color}">${item.pillar}</span>`;

    document.getElementById('detail-meta').innerHTML =
      `<span class="meta-label">${lang === 'de' ? 'Typ' : 'Type'}</span>` +
      `<span class="meta-value">${item.type}</span>` +
      `<span class="meta-label">${lang === 'de' ? 'Sammlung' : 'Collection'}</span>` +
      `<span class="meta-value">${badge}</span>` +
      (item.dateStr ? `<span class="meta-label">${lang === 'de' ? 'Datum' : 'Date'}</span><span class="meta-value">${item.dateStr}</span>` : '') +
      (item.place ? `<span class="meta-label">${lang === 'de' ? 'Ort' : 'Place'}</span><span class="meta-value">${item.place}</span>` : '');

    const abstractEl = document.getElementById('detail-abstract');
    abstractEl.textContent = item.abstract || '';
    abstractEl.style.display = item.abstract ? 'block' : 'none';

    const creatorsEl = document.getElementById('detail-creators');
    if (item.creators.length > 0) {
      creatorsEl.innerHTML =
        `<span class="meta-label">${lang === 'de' ? 'Beteiligte' : 'Contributors'}</span>` +
        item.creators.map(c => `<span class="creator-name">${c}</span>`).join(' ');
      creatorsEl.style.display = 'block';
    } else {
      creatorsEl.style.display = 'none';
    }

    const linkEl = document.getElementById('detail-link');
    if (item.url) {
      linkEl.innerHTML = `<a href="${item.url}" target="_blank" rel="noopener">${lang === 'de' ? 'Zur Ressource' : 'View Resource'} &rarr;</a>`;
      linkEl.style.display = 'block';
    } else {
      linkEl.style.display = 'none';
    }

    openDialog(panel);

    selectedItemId = item.id;
    // writeHash pushes a history entry only outside a restore; track it so
    // Escape/close only steps history back when there is an entry to pop.
    itemPushed = !restoring;
    writeHash(true);
  }

  // Person detail: a person node opens the panel with the person's item list.
  function showPersonDetail(mark) {
    const panel = document.getElementById('detail-panel');
    if (!panel) return;
    const lang = window.IDENarrative ? window.IDENarrative.getLanguage() : 'de';

    document.getElementById('detail-title').textContent = mark.id;

    const count = mark.itemCount;
    const span = mark.yearMin == null ? '' :
      (mark.yearMin === mark.yearMax ? String(mark.yearMin) : mark.yearMin + '–' + mark.yearMax);
    document.getElementById('detail-meta').innerHTML =
      `<span class="meta-label">${lang === 'de' ? 'Publikationen' : 'Publications'}</span>` +
      `<span class="meta-value">${count}</span>` +
      (span ? `<span class="meta-label">${lang === 'de' ? 'Aktiv' : 'Active'}</span><span class="meta-value">${span}</span>` : '');

    const abstractEl = document.getElementById('detail-abstract');
    abstractEl.textContent = '';
    abstractEl.style.display = 'none';

    // List the person's items as clickable links to each item's detail.
    const byId = {};
    allItems.forEach(it => { byId[it.id] = it; });
    const items = mark.items.map(id => byId[id]).filter(Boolean)
      .sort((a, b) => (a.year || 0) - (b.year || 0));
    const creatorsEl = document.getElementById('detail-creators');
    creatorsEl.innerHTML =
      `<span class="meta-label">${lang === 'de' ? 'Beiträge' : 'Items'}</span>` +
      '<ul class="person-item-list">' +
      items.map(it =>
        `<li><button class="person-item-link" data-item-id="${it.id}">` +
        `${it.year ? '<span class="person-item-year">' + it.year + '</span> ' : ''}${it.title}` +
        '</button></li>'
      ).join('') +
      '</ul>';
    creatorsEl.style.display = 'block';
    creatorsEl.querySelectorAll('.person-item-link').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = byId[btn.dataset.itemId];
        if (it) showDetail(it);
      });
    });

    document.getElementById('detail-link').style.display = 'none';

    openDialog(panel);
  }

  function hideDetail() {
    hideDetailUi();
    itemPushed = false;
    if (selectedItemId) {
      selectedItemId = null;
      writeHash(false);
    }
  }

  function hideDetailUi() {
    itemPushed = false;
    const panel = document.getElementById('detail-panel');
    if (panel) {
      panel.classList.remove('visible');
      panel.classList.add('hidden');
      if (dialogKeyHandler) {
        panel.removeEventListener('keydown', dialogKeyHandler);
        dialogKeyHandler = null;
      }
    }
    returnFocus();
  }

  // ─── Dialog behaviour (role="dialog", focus trap, focus return) ───
  // The detail panel is a modal dialog. Opening moves focus into it and traps
  // Tab; closing returns focus to the element that opened it (or the canvas).
  // Escape mirrors the Back button: with an item selected it steps history back
  // (ADR-008 pushState), so a popstate closes and restores; a person detail has
  // no history entry, so Escape closes it directly.
  function openDialog(panel) {
    const alreadyOpen = panel.classList.contains('visible');
    if (!alreadyOpen) dialogTrigger = document.activeElement;
    panel.classList.remove('hidden');
    panel.classList.add('visible');
    const title = document.getElementById('detail-title');
    if (title) { title.setAttribute('tabindex', '-1'); title.focus(); }
    else panel.focus();
    if (!alreadyOpen) {
      dialogKeyHandler = function (e) {
        if (e.key === 'Escape') { e.preventDefault(); closeDialogRequested(); return; }
        if (e.key !== 'Tab') return;
        const f = dialogFocusables(panel);
        if (f.length === 0) { e.preventDefault(); return; }
        const first = f[0], last = f[f.length - 1];
        const el = document.activeElement;
        if (e.shiftKey) {
          if (el === first || !panel.contains(el)) { e.preventDefault(); last.focus(); }
        } else {
          if (el === last || !panel.contains(el)) { e.preventDefault(); first.focus(); }
        }
      };
      panel.addEventListener('keydown', dialogKeyHandler);
    }
  }

  function closeDialogRequested() {
    // Escape mirrors Back only when the open item actually pushed a history
    // entry; on a fresh deep link no entry was pushed, so close in place instead
    // of stepping history back out of the page.
    if (selectedItemId && itemPushed) history.back();
    else hideDetail();
  }

  function dialogFocusables(panel) {
    const sel = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.prototype.slice.call(panel.querySelectorAll(sel))
      .filter(function (el) { return el.offsetParent !== null; });
  }

  function returnFocus() {
    const el = dialogTrigger;
    dialogTrigger = null;
    if (el && typeof el.focus === 'function' && document.contains(el)) el.focus();
    else if (explorerCanvas) explorerCanvas.focus();
  }

  // ─── Mouse Events ─────────────────────────────────

  function onMouseMove(e) {
    if (!explorerCanvas) return;
    const rect = explorerCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Network layout: hover person nodes (ego-network highlight).
    if (currentLayout === 'network' && personMarks.length > 0) {
      const m = window.IDEGraph.markAt(personMarks, mx, my);
      if (m !== hoveredPerson) {
        hoveredPerson = m;
        if (m) {
          showPersonTooltip(e, m);
          explorerCanvas.style.cursor = 'pointer';
        } else {
          hideTooltip();
          explorerCanvas.style.cursor = 'default';
        }
        scheduleExplorerRender(); // ego-network highlight needs a redraw
      } else if (m) {
        updateTooltipPosition(e);
      }
      return;
    }

    const found = window.IDECanvasUtils.findHoveredParticle(explorerParticles, mx, my);

    if (found !== hoveredParticle) {
      if (hoveredParticle) hoveredParticle.baseRadius = hoveredParticle.data.radius;
      hoveredParticle = found;
      if (found) {
        found.baseRadius = found.data.radius + HOVER_RADIUS_BOOST;
        showTooltip(e, found);
        explorerCanvas.style.cursor = 'pointer';
      } else {
        hideTooltip();
        explorerCanvas.style.cursor = 'default';
      }
      scheduleExplorerRender(); // hover radius boost animates in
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
    if (explorerCanvas) explorerCanvas.style.cursor = 'default';
    scheduleExplorerRender();
  }

  function onClick() {
    if (currentLayout === 'network') {
      // A person node both opens its detail (M5) and sets the person filter
      // (M7), so the network is the explicit entry point to the person facet.
      if (hoveredPerson) {
        showPersonDetail(hoveredPerson);
        activeFilters.person = hoveredPerson.id;
        applyFilters();
      }
      return;
    }
    if (hoveredParticle) showDetail(hoveredParticle.data);
  }

  function showPersonTooltip(e, mark) {
    if (!tooltipEl) return;
    tooltipEl.innerHTML = window.IDEGraph.tooltipContent(mark);
    tooltipEl.style.display = 'block';
    updateTooltipPosition(e);
  }

  function showTooltip(e, p) {
    if (!tooltipEl) return;
    tooltipEl.innerHTML = window.IDECanvasUtils.createTooltipContent(p.data);
    tooltipEl.style.display = 'block';
    updateTooltipPosition(e);
  }

  function updateTooltipPosition(e) {
    if (!tooltipEl || !explorerCanvas) return;
    const rect = explorerCanvas.parentElement.getBoundingClientRect();
    let x = e.clientX - rect.left + 15;
    let y = e.clientY - rect.top - 15;
    if (x + TOOLTIP_MAX_WIDTH > rect.width) x = e.clientX - rect.left - TOOLTIP_MAX_WIDTH;
    if (y < 0) y = e.clientY - rect.top + 15;
    tooltipEl.style.left = `${x}px`;
    tooltipEl.style.top = `${y}px`;
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.style.display = 'none';
  }

  // ─── Public API ───────────────────────────────────
  window.IDEExplorer = { init, showDetail, hideDetail };

})();
