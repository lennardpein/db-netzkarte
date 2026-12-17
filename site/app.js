/* DB Netzkarte – map of the German rail network */
(() => {
  'use strict';

  // ---------------------------------------------------------------- i18n
  const T = {
    de: {
      title: 'DB Netzkarte',
      subtitle: 'Höchstgeschwindigkeit, Takt im Fern- und Regionalverkehr und geplante Sperrungen im deutschen Schienennetz.',
      layer: 'Ebene',
      color_ttl: 'Farbe = Höchstgeschwindigkeit',
      m_speed: 'Nur Höchstgeschwindigkeit (alle Strecken)',
      m_ice: 'Nur ICE',
      m_fv: 'Fernverkehr (ICE + IC/EC)',
      m_rv: 'Regionalverkehr (RE/RB)',
      m_sb: 'S-Bahn',
      overlays: 'Zusatzebenen',
      ov_closures: 'Baustellen & Sperrungen',
      ov_stations: 'Bahnhöfe',
      ov_construction: 'Strecken im Bau',
      ov_minor: 'Nebengleise & Nebenstrecken',
      closures: 'Baustellen & Sperrungen',
      cl_all: 'Alle Zeiträume',
      cl_full: 'Vollsperrung',
      cl_partial: 'Teilsperrung / eingleisig',
      cl_done: 'Abgeschlossen',
      cl_none: 'Keine erfassten Sperrungen in diesem Monat.',
      speed_ttl: 'Zulässige Höchstgeschwindigkeit',
      unknown: 'unbekannt',
      freq_ttl: 'Breite = Züge pro Stunde und Richtung (06–22 Uhr)',
      every2h: 'alle 2 h',
      perh: '× / h',
      width_note: 'Dünne graue Linien: Strecken ohne diesen Verkehr.',
      speed_note: 'Alle Strecken, breiter = schneller. Quelle: OpenStreetMap (maxspeed).',
      track: 'Strecke',
      line_no: 'Streckennr.',
      speed: 'Höchstgeschw.',
      electrified: 'Elektrifiziert',
      yes: 'ja', no: 'nein',
      highspeed: 'Schnellfahrstrecke',
      ice: 'ICE', ic: 'IC/EC & sonst. FV', rv: 'Regionalverkehr', sb: 'S-Bahn',
      lines: 'Linien',
      under_construction: 'Im Bau',
      deps: 'Abfahrten / Tag',
      period: 'Zeitraum',
      type: 'Art',
      status: 'Status',
      completed: 'abgeschlossen', ongoing: 'laufend', planned: 'geplant',
      full: 'Vollsperrung', partial: 'Teilsperrung',
      postponed: 'verschoben (nach 2031, ohne Termin)', postponed_s: 'verschoben',
      program: 'Programm',
      route: 'Verlauf',
      notes: 'Hinweis',
      src: 'Quellen',
      meta: (m) => `Fahrplandaten: Referenztag ${fmtDate(m.reference_day)} (${m.window} Uhr). Stand: ${fmtDate(m.built.slice(0, 10))}.`,
      sources: 'Daten: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap-Mitwirkende</a> (Strecken, Geschwindigkeiten), <a href="https://gtfs.de" target="_blank" rel="noopener">gtfs.de</a> / DELFI e.V. (Fahrpläne, CC BY 4.0), DB InfraGO (Generalsanierung, Baumaßnahmen). Karte: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>.',
      method: 'Die Zugzahlen werden aus dem Fahrplan berechnet, indem jede Fahrt zwischen zwei Halten auf das Streckennetz gelegt wird. Bei parallelen Strecken kann die Zuordnung abweichen. Sperrungsdaten sind händisch gepflegt und ohne Gewähr.',
    },
    en: {
      title: 'DB Network Map',
      subtitle: 'Maximum line speed, long-distance and regional train frequency, and planned closures on the German rail network.',
      layer: 'Layer',
      color_ttl: 'Colour = maximum speed',
      m_speed: 'Max speed only (all lines)',
      m_ice: 'ICE only',
      m_fv: 'Long-distance (ICE + IC/EC)',
      m_rv: 'Regional trains (RE/RB)',
      m_sb: 'S-Bahn',
      overlays: 'Overlays',
      ov_closures: 'Construction & closures',
      ov_stations: 'Stations',
      ov_construction: 'Lines under construction',
      ov_minor: 'Sidings & minor lines',
      closures: 'Construction & closures',
      cl_all: 'All periods',
      cl_full: 'Full closure',
      cl_partial: 'Partial / single-track',
      cl_done: 'Completed',
      cl_none: 'No recorded closures in this month.',
      speed_ttl: 'Maximum permitted speed',
      unknown: 'unknown',
      freq_ttl: 'Width = trains per hour per direction (06:00–22:00)',
      every2h: 'every 2 h',
      perh: '× / h',
      width_note: 'Thin grey lines: no such service.',
      speed_note: 'All lines, wider = faster. Source: OpenStreetMap (maxspeed).',
      track: 'Line',
      line_no: 'Line no.',
      speed: 'Max speed',
      electrified: 'Electrified',
      yes: 'yes', no: 'no',
      highspeed: 'High-speed line',
      ice: 'ICE', ic: 'IC/EC & other LD', rv: 'Regional', sb: 'S-Bahn',
      lines: 'Lines',
      under_construction: 'Under construction',
      deps: 'Departures / day',
      period: 'Period',
      type: 'Type',
      status: 'Status',
      completed: 'completed', ongoing: 'ongoing', planned: 'planned',
      full: 'Full closure', partial: 'Partial closure',
      postponed: 'postponed (after 2031, no date)', postponed_s: 'postponed',
      program: 'Programme',
      route: 'Route',
      notes: 'Notes',
      src: 'Sources',
      meta: (m) => `Timetable: reference day ${fmtDate(m.reference_day)} (${m.window}). Built ${fmtDate(m.built.slice(0, 10))}.`,
      sources: 'Data: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> (tracks, speeds), <a href="https://gtfs.de" target="_blank" rel="noopener">gtfs.de</a> / DELFI e.V. (timetables, CC BY 4.0), DB InfraGO (Generalsanierung, construction). Basemap: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>.',
      method: 'Train counts are computed from the timetable by laying every run between two stops onto the track network. Assignment may differ where lines run in parallel. Closure data is curated by hand and may be incomplete.',
    },
  };
  let lang = localStorage.getItem('lang') || (navigator.language || 'de').slice(0, 2);
  if (!T[lang]) lang = 'en';
  const t = (k) => T[lang][k] ?? k;

  function fmtDate(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    const loc = lang === 'de' ? 'de-DE' : 'en-GB';
    if (!m) return y;
    const date = new Date(Date.UTC(+y, +m - 1, d ? +d : 1));
    return date.toLocaleDateString(loc, d ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } : { month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  function fmtPeriod(p) {
    if (!p.start && !p.end) return t('postponed');
    return `${fmtDate(p.start)} – ${fmtDate(p.end)}`;
  }
  const statusKey = (p) => (!p.start && !p.end ? 'postponed_s' : p.status);

  // ---------------------------------------------------------------- palette
  // Ordinal blue ramp for speed (light = slow, dark = fast)
  // Speed: green (slow) -> red (fast)
  const SPEED = [
    [0, '#2e9e4f', '≤ 100'],
    [101, '#8cc63f', '101–140'],
    [141, '#e0b800', '141–160'],
    [161, '#f39200', '161–200'],
    [201, '#e8501f', '201–250'],
    [251, '#c0172b', '> 250'],
  ];
  const UNKNOWN = '#a8a7a0';
  const BASE = '#aeada6';
  const INK2 = '#52514e';
  const CRIT = '#7b2cbf', SERIOUS = '#a77de0', DONE = '#b9b8b0';

  // ---------------------------------------------------------------- map
  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);
  const PM_URL = new URL('data/network.pmtiles', location.href).href;

  const map = new maplibregl.Map({
    container: 'map',
    style: 'https://tiles.openfreemap.org/styles/positron',
    center: [10.4, 51.2],
    zoom: 5.6,
    minZoom: 4,
    maxZoom: 16,
    hash: true,
    attributionControl: { compact: true },
  });
  window.__map = map;
  if (window.innerWidth > 640) map.setPadding({ left: 360, top: 0, right: 0, bottom: 0 });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');

  const valueExpr = (mode) => mode === 'fv'
    ? ['+', ['coalesce', ['get', 'ice'], 0], ['coalesce', ['get', 'ic'], 0]]
    : ['coalesce', ['get', mode], 0];

  // width in px for a given trains/hour value at reference zoom ~6
  const widthStops = (v) => ['interpolate', ['linear'], v, 0, 0, 0.3, 1.3, 1, 2.4, 2, 4, 4, 7, 8, 11, 16, 15, 30, 19];
  const scaleByZoom = (expr) => ['interpolate', ['linear'], ['zoom'], 5, ['*', 0.75, expr], 8, expr, 12, ['*', 1.8, expr]];

  function speedColor() {
    const e = ['step', ['coalesce', ['get', 'v'], -1], UNKNOWN];
    SPEED.forEach(([min, col]) => e.push(min, col));
    return e;
  }
  function speedWidth() {
    const v = ['coalesce', ['get', 'v'], 0];
    const w = ['step', v, 0.7, 101, 1.0, 161, 1.5, 201, 2.1, 251, 2.8];
    return ['interpolate', ['linear'], ['zoom'], 5, ['*', 0.8, w], 9, ['*', 1.4, w], 13, ['*', 2.4, w]];
  }

  const isMinor = ['any', ['!=', ['get', 'u'], 'main'], ['==', ['get', 'st'], 'construction']];

  map.on('load', async () => {
    // Hide the basemap's own railways – we draw our own.
    for (const l of map.getStyle().layers) {
      if (/rail/.test(l.id)) map.setLayoutProperty(l.id, 'visibility', 'none');
    }
    const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;

    map.addSource('net', { type: 'vector', url: 'pmtiles://' + PM_URL, attribution: '© OpenStreetMap, DELFI/gtfs.de' });

    // Lines under construction
    map.addLayer({
      id: 'construction', type: 'line', source: 'net', 'source-layer': 'tracks',
      filter: ['==', ['get', 'st'], 'construction'],
      layout: { visibility: 'none', 'line-cap': 'butt' },
      paint: { 'line-color': '#6250d6', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1, 12, 3], 'line-dasharray': [2, 1.5] },
    }, firstLabel);

    // Base network (grey) – used under frequency modes
    map.addLayer({
      id: 'base', type: 'line', source: 'net', 'source-layer': 'tracks',
      filter: ['==', ['get', 'st'], 'active'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': BASE, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.6, 10, 1.2, 14, 2] },
    }, firstLabel);

    // Speed layer
    map.addLayer({
      id: 'speed', type: 'line', source: 'net', 'source-layer': 'tracks',
      filter: ['==', ['get', 'st'], 'active'],
      layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['coalesce', ['get', 'v'], 0] },
      paint: { 'line-color': speedColor(), 'line-width': speedWidth() },
    }, firstLabel);

    // Frequency layer (width = trains/hour)
    map.addLayer({
      id: 'freq', type: 'line', source: 'net', 'source-layer': 'tracks',
      filter: ['>', valueExpr('fv'), 0.04],
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': valueExpr('fv') },
      paint: { 'line-color': speedColor(), 'line-opacity': 0.95, 'line-width': scaleByZoom(widthStops(valueExpr('fv'))) },
    }, firstLabel);

    // Closures
    const closures = await fetch('data/closures.geojson').then((r) => r.ok ? r.json() : { type: 'FeatureCollection', features: [] }).catch(() => ({ type: 'FeatureCollection', features: [] }));
    closures.features.forEach((f, i) => {
      const p = f.properties;
      f.id = i;
      p.s_num = dateNum(p.start, false);
      p.e_num = dateNum(p.end, true);
    });
    window.__closures = closures;
    map.addSource('closures', { type: 'geojson', data: closures });
    map.addLayer({
      id: 'closures-halo', type: 'line', source: 'closures',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 7, 12, 14], 'line-opacity': 0.85 },
    }, firstLabel);
    map.addLayer({
      id: 'closures-full', type: 'line', source: 'closures',
      filter: ['==', ['get', 'closure_type'], 'full'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'status'], 'completed'], DONE, CRIT],
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 4, 12, 8],
        'line-opacity': ['case', ['==', ['get', 's_num'], 99999999], 0.45, 1],
      },
    }, firstLabel);
    map.addLayer({
      id: 'closures-partial', type: 'line', source: 'closures',
      filter: ['!=', ['get', 'closure_type'], 'full'],
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'status'], 'completed'], DONE, SERIOUS],
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 4, 12, 8],
        'line-dasharray': [2, 1],
      },
    }, firstLabel);

    // Stations
    map.addLayer({
      id: 'stations', type: 'circle', source: 'net', 'source-layer': 'stations',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['case', ['==', ['get', 'fv'], 1], 2, 1], 10, ['case', ['==', ['get', 'fv'], 1], 4.5, 3], 14, 7],
        'circle-color': '#ffffff',
        'circle-stroke-color': '#0b0b0b',
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 12, 1.6],
      },
    });
    const labelLayout = {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10.5, 12, 12.5],
      'text-offset': [0.6, 0], 'text-anchor': 'left',
      'symbol-sort-key': ['-', 0, ['+', ['*', 10, ['+', ['coalesce', ['get', 'ice'], 0], ['coalesce', ['get', 'ic'], 0]]], ['get', 'deps']]],
    };
    const labelPaint = { 'text-color': '#0b0b0b', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 };
    // three label tiers: hubs at country zoom, long-distance stops mid zoom, everything close in
    [
      ['station-labels-1', 0, 7.5, ['>=', ['+', ['coalesce', ['get', 'ice'], 0], ['coalesce', ['get', 'ic'], 0]], 70]],
      ['station-labels-2', 7.5, 11, ['any', ['==', ['get', 'fv'], 1], ['>=', ['get', 'deps'], 250]]],
      ['station-labels-3', 11, 24, null],
    ].forEach(([id, minzoom, maxzoom, filter]) => {
      const l = { id, type: 'symbol', source: 'net', 'source-layer': 'stations', minzoom, maxzoom, layout: labelLayout, paint: labelPaint };
      if (filter) l.filter = filter;
      map.addLayer(l);
    });

    setupUI();
    fetch('data/meta.json').then((r) => r.json()).then((m) => { window.__meta = m; renderMeta(); }).catch(() => {});
  });

  // ---------------------------------------------------------------- closures helpers
  function dateNum(s, isEnd) {
    if (!s) return isEnd ? 0 : 99999999; // postponed / no date: never inside a month window
    const p = String(s).split('-');
    const y = +p[0];
    let m = p[1] ? +p[1] : (isEnd ? 12 : 1);
    let d = p[2] ? +p[2] : (isEnd ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 1);
    return y * 10000 + m * 100 + d;
  }
  const MONTH0 = { y: 2024, m: 1 };
  const monthFromIdx = (i) => ({ y: MONTH0.y + Math.floor((MONTH0.m - 1 + i) / 12), m: ((MONTH0.m - 1 + i) % 12) + 1 });
  const today = new Date();
  const todayIdx = (today.getFullYear() - MONTH0.y) * 12 + today.getMonth();

  function closureFilter() {
    const all = document.getElementById('cl-all').checked;
    if (all) return null;
    const { y, m } = monthFromIdx(+document.getElementById('month').value);
    const s = y * 10000 + m * 100 + 1;
    const e = y * 10000 + m * 100 + 31;
    return ['all', ['<=', ['get', 's_num'], e], ['>=', ['get', 'e_num'], s]];
  }

  function applyClosureFilter() {
    const f = closureFilter();
    const base = {
      'closures-full': ['==', ['get', 'closure_type'], 'full'],
      'closures-partial': ['!=', ['get', 'closure_type'], 'full'],
      'closures-halo': null,
    };
    for (const [id, b] of Object.entries(base)) {
      const parts = [b, f].filter(Boolean);
      map.setFilter(id, parts.length ? (parts.length === 1 ? parts[0] : ['all', ...parts]) : null);
    }
    const slider = document.getElementById('month');
    const { y, m } = monthFromIdx(+slider.value);
    document.getElementById('month-label').textContent = document.getElementById('cl-all').checked
      ? '2024 – 2036'
      : new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    slider.disabled = document.getElementById('cl-all').checked;
    renderClosureList();
  }

  function renderClosureList() {
    const ul = document.getElementById('closure-list');
    const fc = window.__closures;
    if (!fc) return;
    const all = document.getElementById('cl-all').checked;
    const { y, m } = monthFromIdx(+document.getElementById('month').value);
    const s = y * 10000 + m * 100 + 1, e = y * 10000 + m * 100 + 31;
    const items = fc.features
      .filter((f) => all || (f.properties.s_num <= e && f.properties.e_num >= s))
      .sort((a, b) => a.properties.s_num - b.properties.s_num || a.properties.name.localeCompare(b.properties.name));
    ul.innerHTML = '';
    if (!items.length) {
      ul.innerHTML = `<li class="empty">${t('cl_none')}</li>`;
      return;
    }
    for (const f of items) {
      const p = f.properties;
      const li = document.createElement('li');
      li.className = `${p.closure_type} ${p.status}${!p.start ? ' postponed' : ''}`;
      li.innerHTML = `<div class="n">${esc(p.name)}</div><div class="d">${fmtPeriod(p)} · ${t(p.closure_type)} · ${t(statusKey(p))}</div>`;
      li.addEventListener('click', () => {
        const b = bbox(f.geometry);
        if (b) map.fitBounds(b, { padding: { top: 60, bottom: 60, left: window.innerWidth > 640 ? 380 : 40, right: 60 }, maxZoom: 10 });
        showClosurePopup(f, b ? [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2] : null);
      });
      ul.appendChild(li);
    }
  }

  function bbox(g) {
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90, n = 0;
    for (const line of g.coordinates) for (const [x, y] of line) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); n++; }
    return n ? [[x0, y0], [x1, y1]] : null;
  }

  // ---------------------------------------------------------------- popups
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function fmtTph(v) {
    if (!v) return '–';
    if (v < 0.75) return `${t('every2h')} (${v.toFixed(1)})`;
    return `${v >= 10 ? Math.round(v) : (Math.round(v * 2) / 2).toString().replace('.', lang === 'de' ? ',' : '.')} ${t('perh')}`;
  }

  let popup = null;
  function openPopup(lngLat, html) {
    if (popup) popup.remove();
    popup = new maplibregl.Popup({ maxWidth: '340px', closeButton: true }).setLngLat(lngLat).setHTML(html).addTo(map);
  }

  function showClosurePopup(f, lngLat) {
    const p = f.properties;
    let src = [];
    try { src = JSON.parse(p.sources || '[]'); } catch (_) {}
    const html = `<div class="pp">
      <h3>${esc(p.name)}</h3>
      <div style="margin-bottom:6px"><span class="badge ${p.status === 'completed' ? 'completed' : p.closure_type}">${p.closure_type === 'full' ? '⛔' : '⚠'} ${t(p.closure_type)}</span> <span style="color:var(--ink-2)">${t(statusKey(p))}</span></div>
      <table>
        <tr><td>${t('period')}</td><td>${fmtPeriod(p)}</td></tr>
        <tr><td>${t('program')}</td><td>${esc(p.program)}</td></tr>
        <tr><td>${t('route')}</td><td>${esc(p.via)}</td></tr>
        ${p.db_lines ? `<tr><td>${t('line_no')}</td><td>${esc(p.db_lines)}</td></tr>` : ''}
        ${p.notes ? `<tr><td>${t('notes')}</td><td>${esc(p.notes)}</td></tr>` : ''}
        ${src.length ? `<tr><td>${t('src')}</td><td>${src.slice(0, 4).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">[${i + 1}]</a>`).join(' ')}</td></tr>` : ''}
      </table></div>`;
    if (lngLat) openPopup(lngLat, html);
  }

  function setupPopups() {
    const clickable = ['closures-full', 'closures-partial', 'stations', 'freq', 'speed', 'base', 'construction'];
    map.on('click', (e) => {
      const feats = map.queryRenderedFeatures([[e.point.x - 5, e.point.y - 5], [e.point.x + 5, e.point.y + 5]], { layers: clickable.filter((l) => map.getLayer(l) && map.getLayoutProperty(l, 'visibility') !== 'none') });
      if (!feats.length) return;
      const order = (f) => clickable.indexOf(f.layer.id);
      feats.sort((a, b) => order(a) - order(b));
      const f = feats[0];
      if (f.layer.id.startsWith('closures')) {
        const full = window.__closures.features.find((x) => x.id === f.id) || f;
        return showClosurePopup(full, e.lngLat);
      }
      const p = f.properties;
      if (f.layer.id === 'stations') {
        const rows = ['ice', 'ic', 'rv', 'sb'].filter((k) => p[k]).map((k) => `<tr><td>${t(k)}</td><td>${p[k]}</td></tr>`).join('');
        return openPopup(e.lngLat, `<div class="pp"><h3>${esc(p.name)}</h3><table><tr><td colspan="2" style="color:var(--ink-2)">${t('deps')}</td></tr>${rows}</table></div>`);
      }
      // track
      const title = p.name || (p.ref ? `${t('track')} ${p.ref}` : t('track'));
      const freqRows = ['ice', 'ic', 'rv', 'sb'].map((k) => `<tr><td>${t(k)}</td><td>${fmtTph(p[k])}</td></tr>`).join('');
      openPopup(e.lngLat, `<div class="pp"><h3>${esc(title)}</h3><table>
        ${p.st === 'construction' ? `<tr><td colspan="2"><b>${t('under_construction')}</b></td></tr>` : ''}
        ${p.ref ? `<tr><td>${t('line_no')}</td><td>${esc(p.ref)}</td></tr>` : ''}
        <tr><td>${t('speed')}</td><td>${p.v ? p.v + ' km/h' : t('unknown')}</td></tr>
        <tr><td>${t('electrified')}</td><td>${+p.el ? t('yes') : t('no')}${+p.hs ? ' · ' + t('highspeed') : ''}</td></tr>
        <tr><td colspan="2" style="padding-top:5px;color:var(--ink-2)">${t('freq_ttl')}</td></tr>
        ${freqRows}
      </table>${p.lines ? `<div class="lines"><b>${t('lines')}:</b> ${esc(p.lines)}</div>` : ''}</div>`);
    });
    for (const l of clickable) {
      map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; });
    }
  }

  // ---------------------------------------------------------------- mode + legend
  let mode = 'fv';
  function setMode(m) {
    mode = m;
    const isSpeed = m === 'speed';
    map.setLayoutProperty('speed', 'visibility', isSpeed ? 'visible' : 'none');
    map.setLayoutProperty('freq', 'visibility', isSpeed ? 'none' : 'visible');
    if (!isSpeed) {
      const v = valueExpr(m);
      map.setFilter('freq', ['>', v, 0.04]);
      map.setLayoutProperty('freq', 'line-sort-key', v);
      map.setPaintProperty('freq', 'line-width', scaleByZoom(widthStops(v)));
    }
    map.setPaintProperty('base', 'line-color', isSpeed ? UNKNOWN : BASE);
    applyMinor();
    renderLegend();
  }

  function applyMinor() {
    const showMinor = document.getElementById('ov-minor').checked;
    const active = ['==', ['get', 'st'], 'active'];
    const f = showMinor ? active : ['all', active, ['==', ['get', 'u'], 'main']];
    map.setFilter('base', mode === 'speed' ? ['all', f, ['!', ['has', 'v']]] : f);
    map.setFilter('speed', showMinor ? active : ['all', active, ['==', ['get', 'u'], 'main']]);
  }

  function renderLegend() {
    const el = document.getElementById('legend');
    const speedRows = (widths) =>
      SPEED.map(([, col, lab], i) => `<div><span class="sw" style="height:${widths ? widths[i] : 5}px;background:${col}"></span>${lab} km/h</div>`).join('') +
      `<div><span class="sw" style="height:${widths ? 2 : 5}px;background:${UNKNOWN}"></span>${t('unknown')}</div>`;
    if (mode === 'speed') {
      el.innerHTML = `<div class="ttl">${t('speed_ttl')}</div>` + speedRows([2, 2.5, 3, 4, 5, 6]) + `<div class="note">${t('speed_note')}</div>`;
      return;
    }
    const samples = [[0.5, t('every2h')], [1, '1' + t('perh')], [2, '2' + t('perh')], [4, '4' + t('perh')], [8, '8' + t('perh')]];
    if (mode === 'sb' || mode === 'rv') samples.push([16, '16' + t('perh')]);
    const px = (v) => { const s = [[0, 0], [0.3, 1.3], [1, 2.4], [2, 4], [4, 7], [8, 11], [16, 15], [30, 19]]; for (let i = 1; i < s.length; i++) if (v <= s[i][0]) { const [a, wa] = s[i - 1], [b, wb] = s[i]; return wa + (wb - wa) * (v - a) / (b - a); } return 18; };
    el.innerHTML =
      `<div class="ttl">${t('color_ttl')}</div><div class="legend-grid">${speedRows(null)}</div>` +
      `<div class="ttl" style="margin-top:6px">${t('freq_ttl')}</div>` +
      samples.map(([v, lab]) => `<div><span class="sw" style="height:${Math.max(1.5, px(v)).toFixed(1)}px;background:${INK2}"></span>${lab}</div>`).join('') +
      `<div class="note">${t('width_note')}</div>`;
  }

  function renderMeta() {
    const m = window.__meta;
    if (m) document.getElementById('meta').textContent = T[lang].meta(m);
  }

  function applyLang() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
    document.querySelectorAll('[data-i18n-html]').forEach((n) => { n.innerHTML = t(n.dataset.i18nHtml); });
    document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
    document.title = lang === 'de' ? 'DB Netzkarte – Geschwindigkeit, Takt & Baustellen' : 'DB Network Map – speed, frequency & closures';
  }

  // ---------------------------------------------------------------- UI wiring
  function setupUI() {
    applyLang();
    document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => setMode(r.value)));
    const vis = (id, on) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    document.getElementById('ov-closures').addEventListener('change', (e) => {
      ['closures-halo', 'closures-full', 'closures-partial'].forEach((id) => vis(id, e.target.checked));
      document.getElementById('closure-section').style.opacity = e.target.checked ? 1 : 0.5;
    });
    document.getElementById('ov-stations').addEventListener('change', (e) => { ['stations', 'station-labels-1', 'station-labels-2', 'station-labels-3'].forEach((id) => vis(id, e.target.checked)); });
    document.getElementById('ov-construction').addEventListener('change', (e) => vis('construction', e.target.checked));
    document.getElementById('ov-minor').addEventListener('change', applyMinor);

    const slider = document.getElementById('month');
    slider.value = Math.max(0, Math.min(+slider.max, todayIdx));
    slider.addEventListener('input', applyClosureFilter);
    document.getElementById('cl-all').addEventListener('change', applyClosureFilter);

    document.querySelectorAll('.lang button').forEach((b) => b.addEventListener('click', () => {
      lang = b.dataset.lang; localStorage.setItem('lang', lang);
      applyLang(); renderLegend(); renderMeta(); applyClosureFilter();
    }));
    document.getElementById('collapse').addEventListener('click', () => document.getElementById('panel').classList.toggle('collapsed'));

    setupPopups();
    setMode('fv');
    applyClosureFilter();
  }
})();
