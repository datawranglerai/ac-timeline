import { DATASET_PATH, loadEvents, filterEvents, formatYear, formatEventDate, formatSourceDate, shortGame } from './data.js';
import { createTimeScale, clampViewport, zoomViewport, panViewport } from './timeline-model.js';
import { CHARACTERS, charactersForEvent, charactersForEvents, characterLabelsForEvent } from './characters.js';
import { LIFESPANS } from './lifespan-data.js';
import { createLifespanScale, formatLifeYear, lifeDates, lifeSpan, overlaps, sortCharactersByLifespan } from './lifespan-model.js';
import { escape, icon } from './ui.js';
import { THREADS } from './thread-data.js';
import { resolveThreads, threadViewport } from './thread-model.js';
import { threadChoices, updateThreadPanel, connectedMemories, threadOverlay, threadList } from './thread-view.js';
import { setupAnalytics, trackEvent } from './analytics.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
function decorateIcons(root = document) { root.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); }); }

const eras = [
  { id: 'all', name: 'All eras', min: -Infinity, max: Infinity, color: '#c6ac79' },
  { id: 'isu', name: 'The Isu era', min: -Infinity, max: -2000, color: '#c6ac79' },
  { id: 'ancient', name: 'Ancient world', min: -2000, max: 500, color: '#93aa7a' },
  { id: 'medieval', name: 'Middle Ages', min: 500, max: 1400, color: '#89a9ac' },
  { id: 'renaissance', name: 'Renaissance', min: 1400, max: 1600, color: '#ba8c76' },
  { id: 'empires', name: 'Age of empires', min: 1600, max: 1900, color: '#afa0bc' },
  { id: 'modern', name: 'Modern day', min: 1900, max: Infinity, color: '#abb6a7' },
];
const lanes = [
  { id: 'isu', name: 'Isu & cataclysms', subtitle: 'THE FIRST CIVILIZATION', color: '#c9ad76', icon: 'diamond', categories: ['Isu', 'Extinction Events'] },
  { id: 'eden', name: 'Pieces of Eden', subtitle: 'ISU ARTEFACTS', color: '#91a97a', icon: 'sun', categories: ['Pieces of Eden'] },
  { id: 'lives', name: 'Lives & legacies', subtitle: 'CHARACTERS ACROSS TIME', color: '#88aaa8', icon: 'creed', categories: ['Characters'] },
  { id: 'orders', name: 'Orders & traditions', subtitle: 'CREEDS AND TRADITIONS', color: '#b2947c', icon: 'feather', categories: [] },
];
const laneFor = (event) => lanes.find((lane) => lane.categories.includes(event.category)) || lanes[3];
const state = { events: [], filtered: [], visible: [], query: '', games: [], categories: [], characters: [], view: 'timeline', mode: 'adaptive', viewport: [0, 1], era: 'all', scale: null, groups: new Map(), selectedId: null };
let threads = [];
let guide = null;
let cancelChartGestures = () => {};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let animationsPaused = reducedMotion.matches;
let memoryMedia = [];
let selectedMediaId = null;
const failedPortraits = new Set();
const failedGifs = new Set();
let chronologicalCharacters = [];
let lifespanFrame = 0;
let lifespanInfoOpener = null;
let lifespanRenderKey = '';
const prettyTitle = (event) => event.title.replace(/\[([^\]]+)\]/g, (_, options) => options.split('|')[0]);
const percent = (value) => `${(value * 100).toFixed(5)}%`;
const roundedYear = (value) => Math.round(value) || (value < 0 ? -1 : 1);
function viewPosition(year) { return (state.scale.toUnit(year) - state.viewport[0]) / (state.viewport[1] - state.viewport[0]); }
function sourceImage(event) {
  if (event.image) {
    try { const url = new URL(event.image, document.baseURI); if (['http:', 'https:'].includes(url.protocol)) return url.href; } catch { /* An invalid optional image does not block its memory. */ }
  }
  if (/Edward Kenway Finds Hidden Blade/i.test(event.title)) return './assets/kenway-memory.jpg';
  if (/Edward Kenway is Killed/i.test(event.title)) return './images/edward-kenway-death.png';
  if (/Baby Haytham/i.test(event.title)) return './images/haytham-kenway-birth.png';
  return '';
}

function distinctPortraits(characters) {
  return characters.filter((character, index) => !failedPortraits.has(character.headshot) && characters.findIndex((other) => other.headshot === character.headshot) === index);
}

function characterPortraits(characters, className = 'marker-portraits') {
  return `<span class="${className}" aria-hidden="true">${distinctPortraits(characters).slice(0, 2).map((character) => `<img class="character-portrait" src="${escape(character.headshot)}" alt="" width="32" height="32" decoding="async">`).join('')}</span>`;
}

function renderCharacterGallery() {
  const characters = sortCharactersByLifespan(CHARACTERS, LIFESPANS);
  chronologicalCharacters = characters;
  lifespanRenderKey = '';
  $('#character-gallery').innerHTML = characters.map((character, index) => {
    const count = state.events.filter((event) => charactersForEvent(event).some((person) => person.id === character.id)).length;
    const name = character.displayName || character.name;
    const status = count ? `${count} ${count === 1 ? 'MEMORY' : 'MEMORIES'}` : 'NO MEMORIES YET';
    const dates = lifeDates(LIFESPANS[character.id]);
    return `<button class="character-card" data-character-journey="${character.id}" aria-label="Explore ${escape(name)}: born ${escape(dates.birth)}, died ${escape(dates.death)}; ${status.toLowerCase()}"><span class="character-card-index">${String(index + 1).padStart(2, '0')}</span><img src="${escape(character.fullbody)}" alt="" class="character-figure" loading="lazy" decoding="async" width="150" height="230"><span class="character-card-copy"><small>${status}</small><strong>${escape(name)}</strong><span class="character-dates" aria-hidden="true"><span><i>b.</i> ${escape(dates.birth)}</span><span><i>d.</i> ${escape(dates.death)}</span></span><span>${count ? 'Follow their story' : 'View character'} ${icon('right')}</span></span></button>`;
  }).join('');
  updateGalleryControls();
}

function updateGalleryControls() {
  const gallery = $('#character-gallery');
  $('[data-gallery-direction="-1"]').disabled = gallery.scrollLeft <= 1;
  $('[data-gallery-direction="1"]').disabled = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 1;
  cancelAnimationFrame(lifespanFrame);
  lifespanFrame = requestAnimationFrame(renderLifespanComparison);
}

function lifeSegments(life) {
  const span = lifeSpan(life);
  return life.segments || [{ start: span.start, end: span.end, kind: span.kind }];
}

function lifespanTicks(scale, width) {
  const ranges = [];
  let cursor = scale.minYear;
  for (const gap of scale.breaks) { ranges.push([cursor, gap.from]); cursor = gap.to; }
  ranges.push([cursor, scale.maxYear]);
  const ticks = [];
  for (const [from, to] of ranges) {
    const pixels = (scale.toUnit(to) - scale.toUnit(from)) * width;
    const rough = (to - from) / Math.max(1, pixels / 130);
    const power = 10 ** Math.floor(Math.log10(rough || 1));
    const step = Math.max(1, ([1, 2, 5, 10].find((unit) => unit * power >= rough) || 10) * power);
    for (let year = Math.ceil(from / step) * step, count = 0; year <= to && count < 20; year += step, count++) {
      if (!year) continue;
      const position = scale.toUnit(year);
      if (position > 0.015 && position < 0.985) ticks.push({ year, position });
    }
  }
  const spaced = [];
  for (const tick of ticks.sort((a, b) => a.position - b.position)) {
    if (!spaced.length || (tick.position - spaced.at(-1).position) * width > 62) spaced.push(tick);
  }
  return spaced;
}

function renderLifespanComparison() {
  const gallery = $('#character-gallery');
  const card = gallery.querySelector('.character-card');
  if (!card || !gallery.clientWidth) return;
  const step = card.getBoundingClientRect().width + parseFloat(getComputedStyle(gallery).columnGap);
  const count = Math.min(4, Math.max(2, Math.round(gallery.clientWidth / step)));
  const first = Math.max(0, Math.min(chronologicalCharacters.length - count, Math.round(gallery.scrollLeft / step)));
  const visible = chronologicalCharacters.slice(first, first + count);
  const width = $('#lifespan-axis').clientWidth || 800;
  const renderKey = `${visible.map((character) => character.id).join(',')}:${width}`;
  if (lifespanRenderKey === renderKey) return;
  lifespanRenderKey = renderKey;
  const focusedId = document.activeElement?.closest('#lifespan-rows .lifespan-row')?.dataset.lifeDetails;
  const lives = visible.map((character) => LIFESPANS[character.id] || {});
  // Stored/suspended consciousness can cross a compressed gap; a living span cannot.
  const occupied = lives.map((life) => ({ ...life, segments: lifeSegments(life).flatMap((segment) => segment.kind === 'continuation'
    ? [{ start: segment.start, end: segment.start }, { start: segment.end, end: segment.end }]
    : [segment]) }));
  const scale = createLifespanScale(occupied);
  const hasDates = lives.some((life) => Number.isFinite(lifeSpan(life).start) || Number.isFinite(lifeSpan(life).end));
  const ticks = hasDates ? lifespanTicks(scale, width) : [];
  $('#lifespan-scope').textContent = `${first + 1}–${first + visible.length} / ${chronologicalCharacters.length}`;
  $('#lifespan-axis').innerHTML = ticks.map((tick) => `<span style="left:${percent(tick.position)}">${escape(formatLifeYear(tick.year))}</span>`).join('');
  $('#lifespan-break-note').hidden = !scale.breaks.length;
  const grid = ticks.map((tick) => `<span class="lifespan-grid" style="left:${percent(tick.position)}"></span>`).join('');
  const breaks = scale.breaks.map((gap) => `<span class="lifespan-gap" style="left:${percent(gap.start)};width:${percent(gap.end - gap.start)}" title="${Math.round(gap.to - gap.from).toLocaleString('en-GB')} years compressed">//</span>`).join('');
  $('#lifespan-rows').innerHTML = visible.map((character) => {
    const life = LIFESPANS[character.id] || {}, span = lifeSpan(life), dates = lifeDates(life);
    const name = character.displayName || character.name;
    const segments = lifeSegments(life).filter((segment) => Number.isFinite(segment.start) && Number.isFinite(segment.end));
    const lines = segments.map((segment) => {
      const start = scale.toUnit(segment.start), end = scale.toUnit(segment.end);
      return `<span class="lifespan-segment ${segment.kind === 'life' ? '' : 'is-recorded'}" data-segment="${segment.kind}" style="left:${percent(start)};width:${percent(Math.max(0, end - start))}"></span>`;
    }).join('');
    const cap = (year, open, edge = '') => Number.isFinite(year) ? `<span class="lifespan-cap ${open ? 'is-open' : ''} ${edge}" style="left:${percent(scale.toUnit(year))}"></span>` : '';
    const lastIsContinuation = segments.at(-1)?.kind === 'continuation';
    const caps = cap(span.start, span.startUnknown || life.birthApprox) + cap(span.end, span.endUnknown || life.deathApprox || lastIsContinuation, span.endUnknown || lastIsContinuation ? 'open-end' : '') + (life.deathYear && life.deathYear !== span.end ? cap(life.deathYear, false) : '');
    const sightings = (life.sightings || []).map((year) => cap(year, false)).join('');
    return `<button class="lifespan-row" data-life-details="${character.id}" aria-label="${escape(name)}. Born ${escape(dates.birth)}. Died ${escape(dates.death)}. View date sources." title="${escape(`${name} · ${dates.birth} — ${dates.death}`)}"><span class="lifespan-person">${escape(name)}</span><span class="lifespan-track" aria-hidden="true">${grid}${breaks}${lines}${caps}${sightings}${segments.length ? '' : '<span class="lifespan-undated">Dates unknown</span>'}</span></button>`;
  }).join('');
  if (focusedId) $(`#lifespan-rows [data-life-details="${focusedId}"]`)?.focus({ preventScroll: true });
  const hovered = gallery.querySelector('.character-card:hover');
  highlightLifespan(focusedId || hovered?.dataset.characterJourney);
}

function highlightLifespan(id) {
  for (const row of $$('#lifespan-rows .lifespan-row')) {
    row.classList.toggle('is-current', row.dataset.lifeDetails === id);
    row.classList.toggle('is-overlapping', Boolean(id && overlaps(LIFESPANS[id], LIFESPANS[row.dataset.lifeDetails])));
  }
  for (const card of $$('#character-gallery .character-card')) card.classList.toggle('is-comparing', Boolean(id && card.dataset.characterJourney === id));
}

function lifespanSummary(character) {
  const dates = lifeDates(LIFESPANS[character.id]);
  return `<dl class="character-life-summary"><div><dt>Born</dt><dd>${escape(dates.birth)}</dd></div><div><dt>Died</dt><dd>${escape(dates.death)}</dd></div></dl><button class="text-button life-source-link" data-life-details="${character.id}">Date notes & sources ${icon('up-right')}</button>`;
}

function showLifespanInfo(id) {
  cancelChartGestures();
  const character = CHARACTERS.find((person) => person.id === id);
  const dialog = $('#info-dialog');
  if (!dialog.open) lifespanInfoOpener = document.activeElement;
  const life = character ? LIFESPANS[character.id] || {} : null;
  const dates = life ? lifeDates(life) : null;
  const content = character
    ? `<h2 id="info-title">${escape(character.displayName || character.name)}</h2><dl class="character-life-summary"><div><dt>Born</dt><dd>${escape(dates.birth)}</dd></div><div><dt>Died</dt><dd>${escape(dates.death)}</dd></div></dl><p>${escape(life.note || 'Biographical dates have not been documented yet.')}</p><h3>Sources</h3><ul class="lifespan-sources">${(life.sources || []).map((source) => `<li><a href="${escape(source.url)}" target="_blank" rel="noopener noreferrer">${escape(source.title)} ↗</a></li>`).join('')}</ul>`
    : '<h2 id="info-title">Lives, side by side.</h2><p>The cards run from oldest to newest. They use birth years where known, or the earliest known presence where they are not. People with the same known date share a position.</p><p>The strip puts the characters in view on the same year scale. Longer lines cover more years, and aligned sections show where lives overlap. It updates as you browse the cards.</p><p>Solid lines show dated lives. Dashed lines show incomplete records, suspension or stored consciousness. Open caps mark unknown or approximate boundaries. The end of a record is never treated as a death. “c.” means approximate, while “IE” refers to the separate Isu calendar.</p><p>Large gaps between physical lives may be compressed and are marked with //. A long physical life, such as Kassandra’s, stays proportional. Hover over or focus a character to highlight overlapping records.</p><p>Birth and death metadata come from sources separate from the event CSV. Speculative dates in the CSV remain as events but are not treated as confirmed lifespans. Select a lifespan to see its date notes and sources.</p>';
  $('#info-content').innerHTML = `<div class="dialog-top"><p class="eyebrow">BIOGRAPHICAL DATES</p><button class="close-button" data-close="info" aria-label="Close date information">×</button></div><div class="info-body">${content}</div>`;
  if (!dialog.open) dialog.showModal();
  $('#info-title').tabIndex = -1;
  $('#info-title').focus({ preventScroll: true });
  dialog.scrollTop = 0;
}

function followCharacterJourney(id) {
  const character = CHARACTERS.find((person) => person.id === id);
  if (!character) return;
  trackEvent(`character-${character.id}`, `Explore ${character.displayName || character.name}`);
  const memories = state.events.filter((event) => charactersForEvent(event).some((person) => person.id === id));
  if (!memories.length) { openCharacterProfile(character); return; }
  leaveThread(false);
  resetFilters();
  state.characters = [charactersForEvent(memories[0]).find((character) => character.id === id).name];
  state.view = 'timeline';
  state.era = 'all';
  focusYears(memories[0].year, memories.at(-1).year, 0.12);
  render();
  $('#explorer').scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  $('#timeline-viewport').focus({ preventScroll: true });
}

function openCharacterProfile(character) {
  memoryContextIds = [];
  state.selectedId = null;
  const media = prepareMemoryMedia({ character: character.name });
  const name = character.displayName || character.name;
  $('#memory-content').innerHTML = `<div class="dialog-top"><p class="eyebrow">THE CHARACTER ARCHIVE</p><button class="close-button" data-close="memory" aria-label="Close character details">×</button></div><div class="memory-body"><p class="eyebrow muted">NO MEMORIES YET</p><h2 id="memory-title">${escape(name)}</h2>${character.displayName ? `<p class="character-profile-name">${escape(character.name)}</p>` : ''}${lifespanSummary(character)}${media || `<div class="character-profile-art"><img src="${escape(character.fullbody)}" alt="${escape(name)}" width="240" height="320"></div>`}<p class="memory-description">${escape(name)} has no timeline entries yet.</p><div class="memory-actions"><button class="secondary-button" data-close="memory">Back to characters ${icon('right')}</button></div></div>`;
  renderMemoryMedia();
  presentMemory();
}

function prepareMemoryMedia(event) {
  memoryMedia = charactersForEvent(event).filter((character) => character.gif).map((character) => ({ ...character, label: character.name }));
  memoryMedia = memoryMedia.filter((character, index) => {
    const first = memoryMedia.findIndex((other) => other.gif === character.gif);
    if (first !== index) return false;
    character.label = memoryMedia.filter((other) => other.gif === character.gif).map((other) => other.name).join(' & ');
    return true;
  });
  selectedMediaId = memoryMedia[0]?.id || null;
  return memoryMedia.length ? '<div id="memory-media"></div>' : '';
}

function renderMemoryMedia() {
  const container = $('#memory-media');
  const media = memoryMedia.find((character) => character.id === selectedMediaId);
  if (!container || !media) return;
  const focused = container.contains(document.activeElement) ? document.activeElement.dataset : null;
  const focusedAction = focused?.action, focusedMedia = focused?.memoryMedia;
  const unavailable = failedGifs.has(media.gif);
  const paused = animationsPaused || unavailable;
  const controls = memoryMedia.length > 1 ? `<div class="memory-media-choices" role="group" aria-label="Choose character animation">${memoryMedia.map((character) => `<button data-memory-media="${character.id}" aria-pressed="${character.id === selectedMediaId}">${escape(character.label)}</button>`).join('')}</div>` : '';
  container.innerHTML = `${controls}<figure class="memory-motion"><div class="memory-visual" style="background-image:url('${escape(media.poster)}')"><img class="memory-gif" src="${escape(paused ? media.poster : media.gif)}" alt="${escape(media.label)}" decoding="async" width="500" height="300"></div><figcaption><span>${escape(media.label)}</span>${unavailable ? '<span>Still preview</span>' : `<button class="motion-toggle" data-action="toggle-animation" aria-label="${paused ? 'Play' : 'Pause'} character animation"><span aria-hidden="true">${paused ? '▶' : 'Ⅱ'}</span> ${paused ? 'Play' : 'Pause'}</button>`}</figcaption></figure>`;
  if (focusedAction === 'toggle-animation') (container.querySelector('.motion-toggle') || $('#memory-title')).focus({ preventScroll: true });
  else if (focusedMedia) {
    container.querySelector(`[data-memory-media="${focusedMedia}"]`)?.focus({ preventScroll: true });
    const dialog = $('#memory-dialog');
    dialog.scrollTop += container.getBoundingClientRect().top - dialog.getBoundingClientRect().top - dialog.querySelector('.dialog-top').offsetHeight - 12;
  }
}

function setupFilters() {
  $('#filters').innerHTML = [['games', 'game', 'Games & media'], ['categories', 'category', 'Categories'], ['characters', 'character', 'Characters']].map(([key, field, label]) => {
    const values = [...new Set(field === 'character' ? state.events.flatMap(characterLabelsForEvent) : state.events.map((event) => event[field]))].sort((a, b) => a.localeCompare(b));
    return `<details class="filter" data-filter="${key}"><summary><span id="${key}-label">${label}</span>${icon('down')}</summary><div class="filter-panel"><div class="filter-panel-header"><span>FILTER BY ${label.toUpperCase()}</span><button type="button" data-clear="${key}">Clear</button></div>${values.map((value) => `<label class="filter-option"><input type="checkbox" name="${key}" value="${escape(value)}"><span>${escape(field === 'game' ? shortGame(value) : value)}</span><span class="option-count">${state.events.filter((event) => field === 'character' ? characterLabelsForEvent(event).includes(value) : event[field] === value).length}</span></label>`).join('')}</div></details>`;
  }).join('');
  $('#filters').addEventListener('change', (event) => {
    const input = event.target;
    if (!input.matches('input[type="checkbox"]')) return;
    cancelChartGestures();
    state[input.name] = $$(`input[name="${input.name}"]:checked`).map((checkbox) => checkbox.value);
    render();
    trackEvent(`filter-${input.name}`, `Change ${input.name} filter`);
  });
  $('#filters').addEventListener('click', (event) => {
    const clear = event.target.closest('[data-clear]');
    if (clear) { cancelChartGestures(); state[clear.dataset.clear] = []; syncFilters(); render(); }
  });
  $$('.filter').forEach((details) => details.addEventListener('toggle', () => {
    if (details.open) $$('.filter').forEach((other) => { if (other !== details) other.open = false; });
  }));
}

function syncFilters() {
  const labels = { games: 'Games & media', categories: 'Categories', characters: 'Characters' };
  for (const key of Object.keys(labels)) {
    $(`#${key}-label`).textContent = state[key].length ? `${labels[key]} · ${state[key].length}` : labels[key];
    $(`[data-filter="${key}"]`).classList.toggle('has-selection', state[key].length > 0);
    $$(`input[name="${key}"]`).forEach((input) => { input.checked = state[key].includes(input.value); });
  }
  $('#clear-filters').hidden = !state.query && !state.games.length && !state.categories.length && !state.characters.length;
}

function setupEras() {
  $('#era-navigation').innerHTML = eras.map((era) => `<button class="era-button ${era.id === 'all' ? 'active' : ''}" data-era="${era.id}" data-analytics-event="era-${era.id}" data-analytics-title="Explore ${era.name}" aria-pressed="${era.id === 'all'}" style="--era-color:${era.color}">${era.id === 'all' ? icon('globe') : '<span class="era-dot" aria-hidden="true"></span>'}${era.name}</button>`).join('');
  $('#lane-labels').innerHTML = lanes.map((lane) => `<div class="lane-label" style="--lane-color:${lane.color}">${icon(lane.icon)}<span><strong>${lane.name}</strong><small>${lane.subtitle}</small></span></div>`).join('');
}

function focusYears(min, max, padding = 0.08) {
  cancelChartGestures();
  const left = state.scale.toUnit(min), right = state.scale.toUnit(max);
  const span = Math.max(0.012, right - left);
  state.viewport = clampViewport((left + right - span) / 2 - span * padding, (left + right + span) / 2 + span * padding);
}

function chooseThread() {
  cancelChartGestures();
  $('#thread-choices').innerHTML = threadChoices(threads, guide?.thread);
  const dialog = $('#threads-dialog');
  dialog.showModal();
  dialog.scrollTop = 0;
}

function startThread(id, index, keepDrawer = false) {
  const thread = threads.find(item => item.id === id);
  if (!thread?.steps[index]) return;
  cancelChartGestures();
  $('#threads-dialog').close();
  // Search and facets remain untouched while the guide owns the chart.
  // Branches share a single return point, even after several thread switches.
  const { mode, scale, viewport, era, view } = state;
  const saved = guide?.saved || {
    view, mode, scale, viewport, era,
    pageY: window.scrollY, listY: $('#list-view').scrollTop,
  };
  guide = { thread, index, saved };
  state.view = 'timeline';
  state.era = 'all';
  state.viewport = threadViewport(thread, state.scale);
  $('#thread-steps-toggle').setAttribute('aria-expanded', 'false');
  if (!keepDrawer && $('#memory-dialog').open) {
    memoryOpener = $('#thread-name');
    $('#memory-dialog').close();
  }
  updateThreadPanel(threads, thread, index);
  render();
  if (keepDrawer) {
    openMemory(thread.steps[index].id);
  } else {
    $('#thread-name').focus({ preventScroll: true });
    $('#timeline-shell').scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }
}

function leaveThread(restore = true) {
  if (!guide) return;
  cancelChartGestures();
  const { listY, pageY, ...previous } = guide.saved;
  guide = null;
  Object.assign(state, previous);
  $('#scale-mode').value = state.mode;
  if (restore) {
    render();
    if (state.view === 'list') renderOverview();
    $('#list-view').scrollTop = listY;
    $('#threads-button').focus({ preventScroll: true });
    window.scrollTo({ top: pageY, behavior: 'instant' });
  }
}

function goToStep(index) {
  const step = guide?.thread.steps[index];
  if (!step) return;
  cancelChartGestures();
  guide.index = index;
  const unit = state.scale.toUnit(step.event.year);
  const [start, end] = state.viewport;
  if (unit < start || unit > end) {
    const radius = (end - start) / 2;
    state.viewport = clampViewport(unit - radius, unit + radius);
    state.era = 'all';
  }
  updateThreadPanel(threads, guide.thread, index);
  render();
  if (state.view === 'list') {
    const list = $('#list-view'), row = list.querySelector('[aria-current="step"]');
    list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - row.clientHeight) / 2;
  }
}

function fitThread() {
  navigateViewport(threadViewport(guide.thread, state.scale));
}

function selectEra(id) {
  const era = eras.find((item) => item.id === id);
  if (!era || !state.scale) return;
  cancelChartGestures();
  state.era = id;
  if (id === 'all') state.viewport = [0, 1];
  else {
    const memories = state.events.filter((event) => event.year >= era.min && event.year < era.max);
    if (id === 'isu' && memories.length) {
      focusYears(Math.min(...memories.map((event) => event.year)), Math.max(...memories.map((event) => event.year)), 0.16);
      // Padding must not cross the compressed gap into the next era.
      state.viewport = clampViewport(state.viewport[0], Math.min(state.viewport[1], state.scale.toUnit(era.max)));
    }
    else focusYears(Math.max(state.scale.minYear, era.min), Math.min(state.scale.maxYear, era.max), 0.02);
  }
  render();
}

function getTicks(width) {
  const min = state.scale.fromUnit(state.viewport[0]), max = state.scale.fromUnit(state.viewport[1]);
  const intervals = [];
  let cursor = min;
  state.scale.breaks.forEach((gap) => {
    if (gap.to <= min || gap.from >= max) return;
    if (gap.from > cursor) intervals.push([cursor, gap.from]);
    cursor = Math.max(cursor, gap.to);
  });
  if (cursor < max) intervals.push([cursor, max]);
  const ticks = [];
  for (const [a, b] of intervals) {
    const pixels = (viewPosition(b) - viewPosition(a)) * width;
    const rough = (b - a) / Math.max(1, pixels / (width < 500 ? 74 : 90));
    const power = 10 ** Math.floor(Math.log10(rough || 1));
    const step = Math.max(1, ([1, 2, 5, 10].find((unit) => unit * power >= rough) || 10) * power);
    for (let year = Math.ceil(a / step) * step, count = 0; year <= b && count < 30; year += step, count++) {
      if (year === 0) continue;
      const position = viewPosition(year);
      if (position >= 0.015 && position <= 0.985) ticks.push({ year, position });
    }
  }
  if (!ticks.length) ticks.push({ year: roundedYear(min), position: 0.03 }, { year: roundedYear(max), position: 0.97 });
  return ticks.sort((a, b) => a.position - b.position).filter((tick, index, all) => !index || (tick.position - all[index - 1].position) * width > (width < 500 ? 53 : 64));
}

function renderTimeline() {
  const width = $('#plot-area').clientWidth || 800;
  const ticks = getTicks(width);
  $('#time-axis').innerHTML = ticks.map((tick) => `<span class="time-tick ${tick.position < 0.06 ? 'edge-first' : tick.position > 0.94 ? 'edge-last' : ''}" style="left:${percent(tick.position)}">${formatYear(tick.year)}</span>`).join('');
  state.groups.clear();
  const background = guide ? state.events.filter(event => inViewport(event) && !state.filtered.includes(event)) : state.visible;
  let markup = ticks.map((tick) => `<span class="plot-grid" style="left:${percent(tick.position)}"></span>`).join('');
  markup += lanes.map((lane) => {
    const events = background.filter((event) => laneFor(event).id === lane.id).sort((a, b) => a.year - b.year);
    const groups = [];
    for (const event of events) {
      const x = viewPosition(event.year) * width;
      const last = groups.at(-1);
      if (last && x - last.lastX < 29) { last.events.push(event); last.lastX = x; last.x = last.events.reduce((sum, item) => sum + viewPosition(item.year) * width, 0) / last.events.length; }
      else groups.push({ x, lastX: x, events: [event] });
    }
    let lastLabelRight = -20;
    return `<div class="timeline-lane" ${guide ? 'inert' : ''} style="--lane-color:${lane.color}">${groups.map((group, index) => {
      const id = `${lane.id}-${index}`;
      state.groups.set(id, group.events);
      const event = group.events[0], isCluster = group.events.length > 1;
      const people = charactersForEvents(group.events);
      const hasPortrait = distinctPortraits(people).length > 0;
      const closeNeighbour = (index > 0 && group.x - groups[index - 1].x < 52) || (index < groups.length - 1 && groups[index + 1].x - group.x < 52);
      const offset = hasPortrait && closeNeighbour ? (index % 2 ? 14 : -14) : 0;
      const label = isCluster ? `${group.events.length} memories in this period` : prettyTitle(event);
      const alignment = group.x < 54 ? 'align-start' : group.x > width - 54 ? 'align-end' : '';
      const labelWidth = window.innerWidth <= 700 ? 88 : window.innerWidth <= 1200 ? 105 : 126;
      const labelLeft = alignment === 'align-start' ? group.x + 3 : alignment === 'align-end' ? group.x - 3 - labelWidth : group.x - labelWidth / 2;
      const showLabel = !guide && labelLeft > lastLabelRight + 10;
      if (showLabel) lastLabelRight = labelLeft + labelWidth;
      const date = isCluster && group.events.at(-1).year !== event.year ? `${formatYear(event.year)} – ${formatYear(group.events.at(-1).year)}` : formatEventDate(event);
      const characterLabel = people.length ? ` · ${people.map((person) => person.name).join(', ')}` : '';
      return `<button class="memory-marker ${isCluster ? 'cluster' : ''} ${alignment} ${hasPortrait ? 'has-portrait' : ''}" style="left:${percent(group.x / width)};--avatar-offset:${offset}px" data-group="${id}" aria-label="${escape(`${date}: ${label}${characterLabel}`)}" title="${escape((isCluster ? `${group.events.length} memories. Select to explore or zoom in.` : `${prettyTitle(event)} · ${formatEventDate(event)}`) + characterLabel)}">${hasPortrait ? characterPortraits(people) : ''}${isCluster ? `<span class="cluster-count">${group.events.length}</span>` : ''}${showLabel ? `<span class="memory-label"><small>${escape(isCluster ? `${group.events.length} MEMORIES` : formatEventDate(event))}</small><span class="label-title">${escape(isCluster ? prettyTitle(event) : label)}</span></span>` : ''}</button>`;
    }).join('')}</div>`;
  }).join('');
  if (state.mode === 'adaptive') markup += state.scale.breaks.map((gap) => {
    const start = Math.max(0, viewPosition(gap.from)), end = Math.min(1, viewPosition(gap.to));
    return end > start ? `<div class="gap-region" style="left:${percent(start)};width:${percent(end - start)}"><span title="${Math.round(gap.to - gap.from).toLocaleString()} years with no recorded memories">//</span></div>` : '';
  }).join('');
  if (guide) {
    const laneHeight = parseFloat(getComputedStyle($('#plot-area')).getPropertyValue('--lane-height'));
    const points = [];
    guide.thread.steps.forEach((step, index) => {
      if (!inViewport(step.event)) return;
      state.groups.set(`thread-${index}`, [step.event]);
      points.push({ step, index, lane: lanes.indexOf(laneFor(step.event)), x: viewPosition(step.event.year) * width });
    });
    markup += threadOverlay(points, width, laneHeight, guide.index, step => {
      const person = CHARACTERS.find(item => item.id === step.character);
      return person ? characterPortraits([person]) : '';
    });
  }
  $('#plot-area').innerHTML = markup;
  renderOverview();
  syncMemoryContext();
}

function renderOverview() {
  const bins = Array.from({ length: 180 }, () => 0);
  state.filtered.forEach((event) => { bins[Math.min(179, Math.floor(state.scale.toUnit(event.year) * 180))]++; });
  const maximum = Math.max(1, ...bins);
  $('#overview-marks').innerHTML = bins.map((count, index) => count ? `<rect x="${index * 1000 / 180}" y="${33 - (7 + count / maximum * 22)}" width="2.6" height="${7 + count / maximum * 22}" rx="1" fill="#c1ad7d"/>` : '').join('');
  const [start, end] = state.viewport;
  $('#overview-selection').style.left = percent(start);
  $('#overview-selection').style.width = percent(end - start);
  $('#overview-start').value = Math.round(start * 1000);
  $('#overview-end').value = Math.round(end * 1000);
  $('#overview-start').setAttribute('aria-valuetext', formatYear(roundedYear(state.scale.fromUnit(start))));
  $('#overview-end').setAttribute('aria-valuetext', formatYear(roundedYear(state.scale.fromUnit(end))));
  $('#overview-first').textContent = formatYear(state.events[0].year);
  $('#overview-last').textContent = formatYear(state.events.at(-1).year);
  $('.scale-explanation').innerHTML = state.mode === 'adaptive' && state.scale.breaks.length ? '<span class="break-symbol" aria-hidden="true">//</span> Long gaps in history are compressed' : 'Linear time · equal distance, equal years';
}

function renderList() {
  if (guide) {
    $('#list-view').innerHTML = threadList(guide.thread, guide.index);
    return;
  }
  $('#list-view').innerHTML = state.visible.map((event) => `<button class="list-memory" data-event="${event.id}"><span class="list-date">${escape(formatEventDate(event))}</span><span><strong>${escape(prettyTitle(event))}</strong><small>${escape(event.character === 'Unknown character' ? event.category : event.character)}</small></span><span class="list-game">${escape(shortGame(event.game))}</span><span aria-hidden="true">↗</span></button>`).join('');
}

function inViewport(event) {
  const unit = state.scale.toUnit(event.year);
  return unit >= state.viewport[0] - 1e-9 && unit <= state.viewport[1] + 1e-9;
}

function render() {
  if (!state.scale) return;
  state.filtered = guide ? guide.thread.steps.map(step => step.event) : filterEvents(state.events, state);
  state.visible = guide && state.view === 'list' ? state.filtered : state.filtered.filter(inViewport);
  syncFilters();
  $('#timeline-shell').classList.toggle('following-thread', !!guide);
  $('#thread-panel').hidden = $('#thread-exit').hidden = !guide;
  $('#thread-gap-key').hidden = !guide?.thread.steps.some(step => step.gap);
  $('#reset-label').textContent = guide ? 'Fit thread' : 'Reset view';
  $('#visible-status').textContent = guide
    ? `${state.visible.length} of ${state.filtered.length} thread memories in view`
    : `${state.visible.length} of ${state.events.length} memories in view${state.era !== 'all' ? ` · ${eras.find((era) => era.id === state.era).name}` : ''}`;
  const hasMatches = state.filtered.length > 0;
  $('#timeline-view').hidden = state.view !== 'timeline' || !hasMatches;
  $('#timeline-gap').hidden = !hasMatches || state.visible.length > 0;
  if (!$('#timeline-gap').hidden) {
    $('#timeline-gap p').textContent = guide ? 'No thread memories in this period.' : 'No memories in this period.';
    $('#timeline-gap button').textContent = guide ? 'Show whole thread' : 'Show matching memories';
  }
  $('#list-view').hidden = state.view !== 'list' || !state.visible.length;
  $('#empty-state').hidden = hasMatches && (state.view === 'timeline' || state.visible.length > 0);
  $('#empty-state h3').textContent = hasMatches ? 'No memories in this period.' : 'No memories match your filters.';
  $('#empty-state p').textContent = hasMatches ? 'Widen the date range to see your matching memories.' : 'Try another search or clear your filters.';
  $('#empty-state button').dataset.action = hasMatches ? 'fit-matches' : 'reset-all';
  $('#empty-state button').textContent = hasMatches ? 'Show matching memories' : 'Show all memories';
  $('[data-action="surprise"]').disabled = state.filtered.length === 0;
  $$('[data-era]').forEach((button) => { const active = button.dataset.era === state.era; button.classList.toggle('active', active); button.setAttribute('aria-pressed', active); });
  $$('[data-view]').forEach((button) => { const active = button.dataset.view === state.view; button.classList.toggle('active', active); button.setAttribute('aria-pressed', active); });
  $$('[data-nav]').forEach((link) => link.classList.toggle('active', link.dataset.nav === (state.view === 'timeline' ? 'timeline' : 'archive')));
  const span = state.viewport[1] - state.viewport[0];
  $('#zoom-level').textContent = `${(1 / span).toFixed(span < 0.1 ? 0 : 1).replace('.0', '')}×`;
  $('#zoom-out').disabled = span >= 0.9999;
  $('#zoom-in').disabled = span <= 0.00101;
  $('#pan-left').disabled = state.viewport[0] <= 0;
  $('#pan-right').disabled = state.viewport[1] >= 1;
  if (!$('#timeline-view').hidden) renderTimeline();
  else if (state.view === 'list') renderList();
}

function navigateViewport(viewport, continuous = false) {
  if (!continuous) cancelChartGestures();
  const next = clampViewport(...viewport);
  if (continuous && next.every((value, index) => Math.abs(value - state.viewport[index]) < 1e-12)) return;
  state.viewport = next;
  state.era = 'all';
  render();
}
function zoom(factor, anchor = 0.5) { navigateViewport(zoomViewport(state.viewport, factor, anchor)); }
function pan(direction) { navigateViewport(panViewport(state.viewport, direction * (state.viewport[1] - state.viewport[0]) * 0.25)); }
function resetFilters() { cancelChartGestures(); state.query = ''; state.games = []; state.categories = []; state.characters = []; $('#search').value = ''; }
function resetAll() { resetFilters(); state.viewport = [0, 1]; state.era = 'all'; render(); }

function fitMatchingMemories() {
  if (!state.filtered.length) return;
  if (guide) fitThread();
  else {
    focusYears(state.filtered[0].year, state.filtered.at(-1).year);
    state.era = 'all';
    render();
  }
  const target = state.view === 'timeline' ? $('#timeline-viewport') : $('#list-view button');
  target?.focus({ preventScroll: true });
}

let memoryOpener = null;
let memoryContextIds = [];

function syncMemoryContext() {
  const dialog = $('#memory-dialog');
  $$('.memory-marker.is-selected').forEach((marker) => marker.classList.remove('is-selected'));
  dialog.classList.remove('has-timeline-context');
  if (!dialog.open || state.view !== 'timeline') return;

  const marker = $$('.memory-marker').find((point) =>
    state.groups.get(point.dataset.group)?.some((event) => memoryContextIds.includes(event.id))
  );
  if (!marker) return;
  let rect = marker.getBoundingClientRect();
  const width = document.documentElement.clientWidth, height = window.innerHeight;
  let y = rect.top + rect.height / 2;
  if (y < 60 || y > height - 60) {
    window.scrollBy({ top: y - height * 0.45, behavior: 'instant' });
    rect = marker.getBoundingClientRect();
    y = rect.top + rect.height / 2;
  }
  const x = rect.left + rect.width / 2;
  if (x < 0 || x > width || y < 0 || y > height) return;

  // Keep the actual source point exposed; the native dialog still owns focus.
  const compact = width < 900;
  const margin = compact ? 10 : 20;
  const gap = 72;
  let panelX, panelY, panelWidth, panelHeight;
  if (compact) {
    const below = y < height / 2;
    panelWidth = width - margin * 2;
    panelHeight = Math.min(height * 0.72, (below ? height - y : y) - gap - margin);
    panelX = margin;
    panelY = below ? height - margin - panelHeight : margin;
  } else {
    const right = x < width / 2;
    panelWidth = Math.min(510, (right ? width - x : x) - gap - margin);
    panelHeight = height - margin * 2;
    panelX = right ? width - margin - panelWidth : margin;
    panelY = margin;
  }
  marker.classList.add('is-selected');
  dialog.classList.add('has-timeline-context');
  const properties = { 'focus-x': x, 'focus-y': y, 'panel-x': panelX, 'panel-y': panelY, 'panel-width': panelWidth, 'panel-height': panelHeight };
  for (const [name, value] of Object.entries(properties)) dialog.style.setProperty(`--memory-${name}`, `${value}px`);
}

function presentMemory() {
  cancelChartGestures();
  const dialog = $('#memory-dialog');
  if (!dialog.open) {
    memoryOpener = document.activeElement === document.body ? null : document.activeElement;
    window.scrollTo({ top: window.scrollY, left: window.scrollX, behavior: 'instant' });
    dialog.showModal();
  }
  syncMemoryContext();
  const title = $('#memory-title');
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
  dialog.scrollTop = 0;
}

function openMemory(id) {
  const event = state.events.find((memory) => memory.id === id);
  if (!event) return;
  if (guide) {
    const at = guide.thread.steps.findIndex(step => step.id === id);
    if (at < 0) return;
    if (at !== guide.index || !state.visible.includes(event)) goToStep(at);
  }
  trackEvent('memory-open', 'Open a memory');
  state.selectedId = id;
  memoryContextIds = [id];
  const sequence = state.filtered.length ? state.filtered : state.events;
  const index = sequence.findIndex((memory) => memory.id === id);
  const media = prepareMemoryMedia(event);
  const image = media ? '' : sourceImage(event);
  const connections = connectedMemories(threads, event, guide?.thread);
  const characterNames = characterLabelsForEvent(event).filter((name) => name !== 'Unknown character');
  $('#memory-content').innerHTML = `<div class="dialog-top"><p class="eyebrow">THE MEMORY ARCHIVE <span aria-hidden="true">/</span> ${String(state.events.indexOf(event) + 1).padStart(3, '0')}</p><button class="close-button" data-close="memory" aria-label="Close memory details">×</button></div><div class="memory-body"><p class="memory-year">${escape(formatEventDate(event))}</p><h2 id="memory-title">${escape(prettyTitle(event))}</h2><div class="memory-tags"><span>${escape(event.category)}</span><span>${escape(shortGame(event.game))}</span></div>${media}${image ? `<img class="memory-art" src="${escape(image)}" alt="${escape(prettyTitle(event))}">` : ''}<p class="memory-description">${escape(event.description || 'No description has been added to this memory yet.')}</p>${connections}<dl class="memory-meta"><dt>Character</dt><dd>${escape(event.character)}</dd><dt>Game</dt><dd>${escape(event.game)}</dd>${event.location ? `<dt>Location</dt><dd>${escape(event.location)}</dd>` : ''}<dt>Source</dt><dd>${escape(event.source || 'Not provided')}</dd><dt>Date</dt><dd>${escape(formatEventDate(event))}${event.dateStatus === 'Undated' ? ' · The event date is unknown; the year only positions this record on the chart.' : event.approx ? ' · Approximate, as recorded in the dataset' : ''}</dd>${event.start ? `<dt>Recorded start</dt><dd>${escape(formatSourceDate(event.start))}</dd>` : ''}${event.end ? `<dt>Recorded end</dt><dd>${escape(formatSourceDate(event.end))}</dd>` : ''}</dl>${event.eraInferred ? `<p class="data-note">The source CSV has no era for this memory. ${escape(event.era)} was inferred from its signed Real Year field.</p>` : ''}${event.untitled ? '<p class="data-note">This entry has no title in the source CSV. Its date, character, and description are preserved.</p>' : ''}${event.title !== prettyTitle(event) ? `<p class="data-note">Original title: ${escape(event.title)}</p>` : ''}<div class="memory-actions"><button class="secondary-button" data-focus-event="${event.id}">${icon('timeline')} Find on timeline</button>${characterNames.map((name) => `<button class="secondary-button" data-follow-character="${escape(name)}">${characterNames.length === 1 ? 'Follow this character' : `Follow ${escape(name)}`} ${icon('right')}</button>`).join('')}</div><div class="memory-pager"><button data-event="${sequence[index - 1]?.id || ''}" ${index <= 0 ? 'disabled' : ''}>${icon('left')} ${guide ? 'Previous in thread' : 'Previous memory'}</button><button data-event="${sequence[index + 1]?.id || ''}" ${index < 0 || index === sequence.length - 1 ? 'disabled' : ''}>${guide ? 'Next in thread' : 'Next memory'} ${icon('right')}</button></div></div>`;
  renderMemoryMedia();
  const memoryImage = $('#memory-content .memory-art');
  if (memoryImage) memoryImage.addEventListener('error', () => { memoryImage.hidden = true; }, { once: true });
  presentMemory();
}

let clusterEvents = [];
function openGroup(id) {
  const events = state.groups.get(id);
  if (!events?.length) return;
  if (events.length === 1) return openMemory(events[0].id);
  trackEvent('memory-cluster-open', 'Open a memory cluster');
  clusterEvents = events;
  memoryMedia = [];
  selectedMediaId = null;
  state.selectedId = null;
  memoryContextIds = events.map((event) => event.id);
  $('#memory-content').innerHTML = `<div class="dialog-top"><p class="eyebrow">MEMORIES IN THIS PERIOD</p><button class="close-button" data-close="memory" aria-label="Close memories in this period">×</button></div><div class="memory-body"><p class="memory-year">${escape(formatYear(events[0].year))}${events.at(-1).year !== events[0].year ? ` — ${escape(formatYear(events.at(-1).year))}` : ''}</p><h2 id="memory-title">${events.length} memories in this period.</h2><p class="cluster-intro">These memories sit close together on the timeline. Open one for details, or zoom in for a closer view.</p><div class="memory-actions"><button class="secondary-button" data-action="zoom-cluster">Zoom into this period ${icon('plus')}</button></div><div class="cluster-list">${events.map((event) => `<button class="cluster-memory" data-event="${event.id}">${charactersForEvent(event).length ? characterPortraits(charactersForEvent(event), 'cluster-portraits') : ''}<span class="cluster-memory-copy"><small>${escape(formatEventDate(event))}</small>${escape(prettyTitle(event))}</span><span aria-hidden="true">↗</span></button>`).join('')}</div></div>`;
  presentMemory();
}

function showInfo(type) {
  cancelChartGestures();
  const help = type === 'help';
  trackEvent(help ? 'help-open' : 'about-open', help ? 'Open timeline help' : 'Open About the project');
  $('#info-content').innerHTML = `<div class="dialog-top"><p class="eyebrow">THE ANIMUS ARCHIVE</p><button class="close-button" data-close="info" aria-label="Close information">×</button></div><div class="info-body"><h2 id="info-title">${help ? 'How to use the timeline' : 'About the project'}</h2>${help ? `<p>Each point marks a memory. Choose an era, follow a character or browse the timeline.</p><div class="help-row"><strong>Travel in time</strong><span>Drag the timeline or use the arrow buttons. With the chart focused, use the left and right arrow keys.</span></div><div class="help-row"><strong>Look closer</strong><span>Scroll over the timeline, press + / −, or use the zoom buttons. The overview handles adjust the start and end independently.</span></div><div class="help-row"><strong>Find a story</strong><span>Search names, titles, games or descriptions. You can combine games, categories and characters. Press / to search.</span></div><div class="help-row"><strong>Follow a thread</strong><span>Choose Memory threads or start from Connected memories in a detail panel. Gold lines join the steps. Dashes mark gaps in the record. Exit thread restores your previous view.</span></div><div class="help-row"><strong>Open a memory</strong><span>Select a diamond or numbered group. The list button shows the same memories in chronological order.</span></div><div class="help-row"><strong>Start again</strong><span>Reset view restores all dates and keeps your filters. Press Home when the chart is focused to do the same.</span></div>` : `<p>A fan-made atlas of Assassin's Creed, built from a CSV and a lot of wiki digging. Right now it holds <strong>${state.events.length} memories</strong> from <strong>${new Set(state.events.filter((event) => event.game !== 'Unassigned game').map((event) => event.game)).size} named titles</strong>. It is a work in progress, not a complete record. Sources and dates are reproduced from the supplied CSV, and spoilers are fair game.</p><p>The timeline uses an adaptive scale. Any gap in the data longer than 2,000 years is compressed, with a striped break showing where it happened. Without this, the Isu era would shove everything since 3000 BC into a smudge at the far right, like a bar chart with one bar 40,000 tall. Switch to Linear for a uniformly spaced year scale. The era tabs are navigation ranges, not formal historical boundaries.</p><p>New rows in <a href="./${escape(DATASET_PATH)}" download data-analytics-event="download-csv" data-analytics-title="Download the timeline CSV">the source CSV</a> appear on reload. The filters are built from the available data. "c." marks an approximate date. Undated records have a labelled plotting position, which is not an event date. The archive includes selected game protagonists and significant Isu and Sages, plus a few retained crossover references labelled as such.</p><p>Assassin's Creed and its characters belong to Ubisoft. This is an independent fan project with no official affiliation. The hero image is my PS5 screenshot from Assassin's Creed Mirage. The discovery cards use my PS5 captures from Assassin's Creed Valhalla, Mirage and Shadows.</p>`}</div>`;
  if (!help) {
    $('#info-content .info-body').insertAdjacentHTML('beforeend', `
      <div class="project-support">
        <p>If it saved you an evening of tab-hopping, there's a coffee button below.</p>
        <a class="primary-button coffee-button" data-analytics-event="support-coffee" data-analytics-title="Buy me a coffee" href="https://www.buymeacoffee.com/datawranglerai" target="_blank" rel="noopener noreferrer" aria-label="Buy me a coffee (opens in a new tab)">
          ${icon('coffee')} Buy me a coffee ${icon('up-right')}
        </a>
      </div>`);
  }
  $('#info-dialog').showModal();
}

function setupThreadControls() {
  $('#threads-button').addEventListener('click', chooseThread);
  $('#thread-exit').addEventListener('click', () => leaveThread());
  $('#thread-open').addEventListener('click', () => openMemory(guide.thread.steps[guide.index].id));
  $('#thread-steps-toggle').addEventListener('click', event => {
    const toggle = event.currentTarget;
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
  });
  $('#thread-panel').addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    goToStep(guide.index + (event.key === 'ArrowLeft' ? -1 : 1));
    const selected = $('#thread-steps [aria-current="step"]');
    (selected.offsetWidth ? selected : $('#thread-steps-toggle')).focus({ preventScroll: true });
  });
  for (const [button, offset] of [[$('#thread-previous'), -1], [$('#thread-next'), 1]]) {
    button.addEventListener('click', () => {
      goToStep(guide.index + offset);
      if (button.disabled) $('#thread-open').focus({ preventScroll: true });
    });
  }
  $('#thread-steps').addEventListener('click', event => {
    const stop = event.target.closest('[data-thread-step]');
    if (!stop) return;
    goToStep(Number(stop.dataset.threadStep));
    const toggle = $('#thread-steps-toggle');
    if (toggle.getAttribute('aria-expanded') === 'true' && toggle.offsetWidth) {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus({ preventScroll: true });
      if ($('#thread-panel').getBoundingClientRect().top < 0) {
        $('#thread-panel').scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      }
    }
  });
}

function setupInteractions() {
  setupThreadControls();
  document.addEventListener('click', (event) => {
    const target = event.target.closest('button, a');
    if (!event.target.closest('.filter')) $$('.filter').forEach((details) => { details.open = false; });
    if (!target) return;
    if (target.dataset.era) {
      if (guide) state.view = 'timeline';
      selectEra(target.dataset.era);
    }
    if (target.dataset.eraCard) {
      leaveThread(false);
      resetFilters();
      if (target.dataset.gameCard) state.games = [target.dataset.gameCard];
      state.view = 'timeline';
      selectEra(target.dataset.eraCard);
      $('#explorer').scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
    if (target.dataset.characterJourney) followCharacterJourney(target.dataset.characterJourney);
    if (target.dataset.lifeDetails) showLifespanInfo(target.dataset.lifeDetails);
    if (target.hasAttribute('data-life-help')) showLifespanInfo();
    if (target.dataset.galleryDirection) $('#character-gallery').scrollBy({ left: Number(target.dataset.galleryDirection) * $('#character-gallery').clientWidth * 0.85, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    if (target.dataset.memoryMedia) { selectedMediaId = target.dataset.memoryMedia; renderMemoryMedia(); }
    if (target.dataset.view) { cancelChartGestures(); state.view = target.dataset.view; render(); }
    if (target.dataset.nav) { cancelChartGestures(); state.view = target.dataset.nav === 'archive' ? 'list' : 'timeline'; render(); }
    if (target.dataset.threadId) {
      if (target.dataset.threadId === guide?.thread.id) {
        $('#threads-dialog').close();
        if ($('#memory-dialog').open) {
          memoryOpener = $('#thread-name');
          $('#memory-dialog').close();
          $('#timeline-shell').scrollIntoView({ behavior: 'instant' });
        }
      } else startThread(target.dataset.threadId, Number(target.dataset.startAt || 0));
    }
    if (target.dataset.connectedThread) {
      const index = Number(target.dataset.startAt);
      if (guide?.thread.id === target.dataset.connectedThread) openMemory(guide.thread.steps[index].id);
      else startThread(target.dataset.connectedThread, index, true);
    }
    if (target.dataset.group) openGroup(target.dataset.group);
    if (target.dataset.event) openMemory(target.dataset.event);
    if (target.dataset.close) $(`#${target.dataset.close}-dialog`).close();
    if (target.dataset.focusEvent) {
      const memory = state.events.find((item) => item.id === target.dataset.focusEvent);
      $('#memory-dialog').close(); state.view = 'timeline'; state.era = 'all'; focusYears(memory.year - 40, memory.year + 40); render(); $('#explorer').scrollIntoView({ behavior: 'smooth' });
    }
    if (target.dataset.followCharacter) {
      const character = target.dataset.followCharacter;
      trackEvent('character-follow', 'Follow a character from a memory');
      leaveThread(false);
      resetFilters(); state.characters = [character]; state.viewport = [0, 1]; state.era = 'all'; state.view = 'list'; $('#memory-dialog').close(); render(); $('#explorer').scrollIntoView({ behavior: 'smooth' });
    }
    const action = target.dataset.action;
    if (action === 'help' || action === 'about') showInfo(action);
    if (action === 'reset-all') resetAll();
    if (action === 'fit-matches') fitMatchingMemories();
    if (action === 'toggle-animation') { animationsPaused = !animationsPaused; renderMemoryMedia(); }
    if (action === 'surprise' && state.filtered.length) openMemory(state.filtered[Math.floor(Math.random() * state.filtered.length)].id);
    if (action === 'zoom-cluster') { $('#memory-dialog').close(); focusYears(clusterEvents[0].year, clusterEvents.at(-1).year, 0.2); state.era = 'all'; render(); }
    if (action === 'retry') load();
  });
  $('#search').addEventListener('input', (event) => { cancelChartGestures(); state.query = event.target.value; render(); });
  $('#clear-filters').addEventListener('click', () => { resetFilters(); render(); });
  $('#reset-view').addEventListener('click', () => guide ? fitThread() : navigateViewport([0, 1]));
  $('#zoom-in').addEventListener('click', () => zoom(0.65));
  $('#zoom-out').addEventListener('click', () => zoom(1 / 0.65));
  $('#pan-left').addEventListener('click', () => pan(-1));
  $('#pan-right').addEventListener('click', () => pan(1));
  $('#scale-mode').addEventListener('change', (event) => {
    if (!state.scale) return;
    cancelChartGestures();
    const fullView = state.viewport[1] - state.viewport[0] > 0.9999;
    const years = state.viewport.map((unit) => state.scale.fromUnit(unit));
    state.mode = event.target.value; state.scale = createTimeScale(state.events, state.mode);
    state.viewport = fullView ? [0, 1] : clampViewport(...years.map((year) => state.scale.toUnit(year)));
    render();
    trackEvent(`scale-${state.mode}`, `Use ${state.mode} time scale`);
  });
  document.addEventListener('keydown', (event) => {
    const typing = event.target.matches('input, textarea, select') || event.target.isContentEditable;
    if (document.querySelector('dialog[open]')) return;
    if (event.key === '/' && !typing) { event.preventDefault(); leaveThread(); $('#search').focus(); }
    if (guide && event.key === 'Escape') { leaveThread(); return; }
    if (event.key === 'Escape') $$('.filter').forEach((details) => { details.open = false; });
  });
  for (const dialog of $$('dialog')) dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  $('#memory-dialog').addEventListener('close', () => {
    memoryContextIds = [];
    state.selectedId = null;
    syncMemoryContext();
    const fallback = guide
      ? (state.view === 'list' ? $('.thread-row[aria-current="step"]') : $('.thread-marker[aria-current="step"]')) || $('#thread-open')
      : state.view === 'list' ? $('#list-view button') : $('#timeline-viewport');
    const target = memoryOpener?.isConnected && memoryOpener.getClientRects().length ? memoryOpener : fallback || $('#search');
    target.focus({ preventScroll: true });
    memoryOpener = null;
    memoryMedia = [];
    selectedMediaId = null;
    $('#memory-content').replaceChildren();
  });
  reducedMotion.addEventListener('change', (event) => {
    if (event.matches) animationsPaused = true;
    renderMemoryMedia();
  });
  document.addEventListener('error', (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    if (image.closest('.thread-art, .thread-choice')) image.hidden = true;
    if (image.classList.contains('character-portrait')) {
      failedPortraits.add(image.getAttribute('src'));
      const marker = image.closest('.memory-marker');
      image.remove();
      if (marker && !marker.querySelector('.character-portrait')) marker.classList.remove('has-portrait');
      syncMemoryContext();
    } else if (image.classList.contains('memory-gif')) {
      const media = memoryMedia.find((character) => character.id === selectedMediaId);
      const figure = image.closest('figure');
      if (media && image.getAttribute('src') === media.gif) {
        failedGifs.add(media.gif);
        renderMemoryMedia();
      } else if (figure) figure.hidden = true;
    }
  }, true);
  $('#character-gallery').addEventListener('scroll', updateGalleryControls, { passive: true });
  new ResizeObserver(updateGalleryControls).observe($('#character-gallery'));
  for (const [container, selector, key] of [[$('#character-gallery'), '.character-card', 'characterJourney'], [$('#lifespan-rows'), '.lifespan-row', 'lifeDetails']]) {
    const highlight = (event) => highlightLifespan(event.target.closest(selector)?.dataset[key]);
    container.addEventListener('pointerover', highlight);
    container.addEventListener('focusin', highlight);
    container.addEventListener('pointerleave', () => highlightLifespan(null));
    container.addEventListener('focusout', () => highlightLifespan(null));
  }
  $('#info-dialog').addEventListener('close', () => {
    if (!lifespanInfoOpener) return;
    const target = lifespanInfoOpener.isConnected && lifespanInfoOpener.getClientRects().length ? lifespanInfoOpener : $('[data-life-help]');
    target.focus({ preventScroll: true });
    lifespanInfoOpener = null;
  });
  window.addEventListener('resize', syncMemoryContext);
  window.addEventListener('scroll', syncMemoryContext, { passive: true });
  setupChartGestures();
}

function setupChartGestures() {
  const viewport = $('#timeline-viewport');
  const overview = $('#overview');
  let wheelFrame = 0, pendingWheel = null, drag = null, overviewDrag = null;
  const canNavigate = () => state.scale && !$('#timeline-view').hidden && !document.querySelector('dialog[open]');

  function stopDrag() {
    const current = drag;
    drag = null;
    viewport.classList.remove('dragging');
    if (current && viewport.hasPointerCapture(current.pointerId)) viewport.releasePointerCapture(current.pointerId);
  }
  function stopOverviewDrag() {
    const current = overviewDrag;
    overviewDrag = null;
    if (current && overview.hasPointerCapture(current.pointerId)) overview.releasePointerCapture(current.pointerId);
  }
  cancelChartGestures = () => {
    cancelAnimationFrame(wheelFrame);
    wheelFrame = 0;
    pendingWheel = null;
    stopDrag();
    stopOverviewDrag();
  };

  viewport.addEventListener('keydown', (event) => {
    if (event.key === '+' || event.key === '=') { event.preventDefault(); zoom(0.65); }
    if (event.key === '-') { event.preventDefault(); zoom(1 / 0.65); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); pan(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); pan(1); }
    if (event.key === 'Home') { event.preventDefault(); $('#reset-view').click(); }
  });
  viewport.addEventListener('wheel', (event) => {
    if (!canNavigate()) return;
    const rect = $('#plot-area').getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const pixels = (value, extent) => Number.isFinite(value)
      ? Math.max(-10000, Math.min(10000, value * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? extent : 1))) : 0;
    const dx = pixels(event.deltaX, rect.width), dy = pixels(event.deltaY, rect.height);
    if (!dx && !dy) return;
    if (!pendingWheel && state.viewport[1] - state.viewport[0] > 0.9999 && dy > 0 && Math.abs(dy) >= Math.abs(dx) && !event.ctrlKey) return;
    event.preventDefault();
    if (drag || overviewDrag) return;
    // Accumulate a frame's input, including reversals, without a momentum backlog.
    pendingWheel ??= { dx: 0, dy: 0, anchor: 0.5, pinch: false };
    pendingWheel.dx += dx;
    pendingWheel.dy += dy;
    pendingWheel.anchor = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    pendingWheel.pinch = event.ctrlKey;
    if (wheelFrame) return;
    wheelFrame = requestAnimationFrame(() => {
      const input = pendingWheel;
      pendingWheel = null;
      wheelFrame = 0;
      if (!input || !canNavigate()) return;
      const width = $('#plot-area').clientWidth;
      if (width <= 0) return;
      if (Math.abs(input.dx) > Math.abs(input.dy) && !input.pinch) {
        const shift = Math.max(-0.18, Math.min(0.18, input.dx / width)) * (state.viewport[1] - state.viewport[0]);
        navigateViewport(panViewport(state.viewport, shift), true);
      } else {
        const delta = Math.max(-100, Math.min(100, input.dy));
        navigateViewport(zoomViewport(state.viewport, Math.exp(delta * 0.0018), input.anchor), true);
      }
    });
  }, { passive: false });
  viewport.addEventListener('pointerdown', (event) => {
    if (!canNavigate() || !event.isPrimary || event.button !== 0 || event.target.closest('button') || viewport.clientWidth <= 0) return;
    cancelChartGestures();
    drag = { pointerId: event.pointerId, x: event.clientX, viewport: [...state.viewport], width: $('#plot-area').clientWidth };
    viewport.setPointerCapture(event.pointerId); viewport.classList.add('dragging');
  });
  viewport.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    navigateViewport(panViewport(drag.viewport, -(event.clientX - drag.x) / drag.width * (drag.viewport[1] - drag.viewport[0])), true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    viewport.addEventListener(type, (event) => { if (event.pointerId === drag?.pointerId) stopDrag(); });
  }
  const start = $('#overview-start'), end = $('#overview-end');
  start.addEventListener('input', () => navigateViewport(clampViewport(Math.min(Number(start.value) / 1000, state.viewport[1] - 0.001), state.viewport[1])));
  end.addEventListener('input', () => navigateViewport(clampViewport(state.viewport[0], Math.max(Number(end.value) / 1000, state.viewport[0] + 0.001))));
  overview.addEventListener('pointerdown', (event) => {
    if (!canNavigate() || !event.isPrimary || event.button !== 0) return;
    cancelChartGestures();
    if (event.target.matches('input')) return;
    const rect = overview.getBoundingClientRect(), unit = (event.clientX - rect.left) / rect.width, span = state.viewport[1] - state.viewport[0];
    if (rect.width <= 0) return;
    if (unit < state.viewport[0] || unit > state.viewport[1]) navigateViewport(clampViewport(unit - span / 2, unit + span / 2));
    overviewDrag = { pointerId: event.pointerId, x: event.clientX, viewport: [...state.viewport], width: rect.width };
    overview.setPointerCapture(event.pointerId);
  });
  overview.addEventListener('pointermove', (event) => {
    if (overviewDrag && event.pointerId === overviewDrag.pointerId) navigateViewport(panViewport(overviewDrag.viewport, (event.clientX - overviewDrag.x) / overviewDrag.width), true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    overview.addEventListener(type, (event) => { if (event.pointerId === overviewDrag?.pointerId) stopOverviewDrag(); });
  }
  window.addEventListener('blur', cancelChartGestures);
  window.addEventListener('resize', cancelChartGestures);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelChartGestures(); });
  let resizeFrame = 0;
  new ResizeObserver(() => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(() => { if (state.scale && !$('#timeline-view').hidden) renderTimeline(); }); }).observe(viewport);
}

async function load() {
  $('#loading-state').hidden = false;
  $('#loading-state').innerHTML = '<span class="loading-symbol">◇</span><p>Retrieving the memories…</p>';
  try {
    const response = await fetch(new URL(`../${DATASET_PATH}`, import.meta.url));
    if (!response.ok) throw new Error(`The data file could not be loaded (${response.status}).`);
    const { events, warnings } = loadEvents(await response.text());
    if (!events.length) throw new Error(warnings.join(' ') || 'The dataset has no dated memories yet.');
    state.events = events.sort((a, b) => a.year - b.year);
    threads = resolveThreads(THREADS, state.events, warnings);
    $('#threads-button').hidden = threads.length === 0;
    state.scale = createTimeScale(events, state.mode);
    $('#memory-total').textContent = events.length;
    $('#game-total').textContent = new Set(events.filter((event) => event.game !== 'Unassigned game').map((event) => event.game)).size;
    $('#year-count').textContent = `${(Math.floor((state.events.at(-1).year - state.events[0].year) / 1000) * 1000).toLocaleString('en-GB')}+`;
    const isuYears = events.filter((event) => event.year < eras.find((era) => era.id === 'isu').max).map((event) => event.year);
    if (isuYears.length) $('[data-era-card="isu"] small').textContent = `${formatYear(Math.min(...isuYears))} – ${formatYear(Math.max(...isuYears))}`;
    setupFilters();
    renderCharacterGallery();
    if (warnings.length) {
      let note = $('.data-warning');
      if (!note) { note = document.createElement('p'); note.className = 'data-warning'; $('#timeline-shell').append(note); }
      note.textContent = warnings.join(' ');
    }
    $('#loading-state').hidden = true;
    render();
  } catch (error) {
    $('#loading-state').innerHTML = `<span class="loading-symbol">◇</span><h3>The memory could not be retrieved.</h3><p>${escape(error.message)}</p><button class="secondary-button" data-action="retry">Try again</button>`;
  }
}

setupAnalytics();
decorateIcons();
setupEras();
setupInteractions();
load();
