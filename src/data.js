/**
 * IDE Data Story - Data Layer
 * Loads the pre-built static item set and exposes shared frontend constants.
 * Items are enriched at build time by scripts/build.py; see data/items.json.
 */

(function () {
  'use strict';

  const DATA_URL = './data/items.json';

  // Contrast-tuned against the off-white canvas #F4F4F4 (see knowledge/design.md);
  // must stay identical to the --color-* tokens in style.css.
  const PILLAR_COLORS = {
    'Schools': '#9A7209',
    'RIDE': '#2a7a6f',
    'SIDE': '#a0522d',
    'Events': '#4F6F80',
    'Varia': '#595959'
  };

  const TYPE_RADIUS = {
    'book': 10,
    'journalArticle': 8,
    'conferencePaper': 7,
    'bookSection': 7,
    'presentation': 6,
    'document': 6,
    'blogPost': 5,
    'webpage': 5
  };

  // Visual shape categories: 4 groups instead of 8 types
  // 'square' = Monographs (books), 'circle' = Articles, 'diamond' = Short/web, 'triangle' = Events/docs
  const TYPE_SHAPE = {
    'book':            'square',
    'journalArticle':  'circle',
    'conferencePaper': 'circle',
    'bookSection':     'circle',
    'presentation':    'triangle',
    'document':        'triangle',
    'blogPost':        'diamond',
    'webpage':         'diamond'
  };

  // Semantic pillar labels (bilingual)
  const PILLAR_LABELS = {
    'Schools': { de: 'Lehre',          en: 'Teaching',  short: 'Schools' },
    'RIDE':    { de: 'Rezensionen',    en: 'Reviews',   short: 'RIDE' },
    'SIDE':    { de: 'Forschung',      en: 'Research',  short: 'SIDE' },
    'Events':  { de: 'Veranstaltungen', en: 'Events',   short: 'Events' },
    'Varia':   { de: 'Sonstiges',      en: 'Other',     short: 'Varia' }
  };

  const CORE_RESEARCHERS = [
    'Franz Fischer', 'Frederike Neuber', 'Patrick Sahle', 'Daniela Schulz',
    'Tessa Gengnagel', 'Anna-Maria Sichani', 'Elena Spadini', 'Christiane Fritze'
  ];

  // ─── Main Data Loader ─────────────────────────────

  function loadData() {
    return fetch(DATA_URL)
      .then(res => {
        if (!res.ok) throw new Error(`Failed to load ${DATA_URL}: ${res.status}`);
        return res.json();
      })
      .then(payload => {
        const items = (payload.items || []).map(item => {
          const copy = { ...item };
          copy.date = copy.date ? new Date(copy.date) : null;
          return copy;
        });
        return items;
      });
  }

  // ─── Co-authorship Links ──────────────────────────
  // Used by particles.js to gate network-layout precomputation; the links
  // themselves are also precomputed at build time (data/items.json `links`),
  // but the scrollytelling network layout still derives its own edges live
  // from each particle's creators.

  function buildCoAuthorshipLinks(items) {
    const links = [];
    const creatorItems = {};

    items.forEach(item => {
      item.creators.forEach(name => {
        if (name === 'IDE') return;
        if (!creatorItems[name]) creatorItems[name] = [];
        creatorItems[name].push(item.id);
      });
    });

    const seen = new Set();
    items.forEach(item => {
      const creators = item.creators.filter(n => n !== 'IDE');
      for (let i = 0; i < creators.length; i++) {
        for (let j = i + 1; j < creators.length; j++) {
          const key = [creators[i], creators[j]].sort().join('|||');
          if (!seen.has(key)) {
            seen.add(key);
            links.push({ source: creators[i], target: creators[j] });
          }
        }
      }
    });

    return { links };
  }

  // ─── Export ───────────────────────────────────────

  window.IDEData = {
    loadData,
    buildCoAuthorshipLinks,
    PILLAR_COLORS,
    PILLAR_LABELS,
    CORE_RESEARCHERS,
    TYPE_SHAPE
  };

})();
