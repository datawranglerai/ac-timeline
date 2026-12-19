import { CHARACTERS } from './characters.js';
import { formatEventDate, shortGame } from './data.js';
import { connectionsFor, elapsedTime, layoutThread, connectionPath } from './thread-model.js';
import { escape, icon } from './ui.js';
import { thumbnailFor } from './memory-images.js';

const artwork = new Map(CHARACTERS.map(person => [person.id, person]));
const groupIcons = {
  'Across the centuries': 'globe', 'Bloodlines': 'threads', 'Pieces of Eden': 'sun',
  'Isu and reincarnation': 'diamond', 'Orders and organisations': 'feather',
};
const stepDate = event => event.dateStatus === 'Undated' ? 'Undated' : formatEventDate(event);
const number = n => String(n).padStart(2, '0');

function relationship(steps, i) {
  const step = steps[i];
  const elapsed = elapsedTime(steps[i - 1]?.event, step.event);
  return [step.relation, step.gap && 'Gap in the record', elapsed].filter(Boolean).join(' · ');
}

export function threadChoices(threads, active) {
  const groups = new Set(threads.map(thread => thread.group));
  const covers = new Set();
  return [...groups].map(group => {
    const choices = threads.filter(thread => thread.group === group).map(thread => {
      const current = thread === active;
      const candidates = thread.steps.filter(step => thumbnailFor(step.event) && !covers.has(step.id));
      const cover = candidates.find(step => step.character === thread.character) ?? candidates[0];
      if (cover) covers.add(cover.id);
      return `<button class="thread-choice" data-thread-id="${thread.id}" aria-pressed="${current}">
        ${cover ? `<img src="${escape(thumbnailFor(cover.event))}" alt="" width="34" height="34">` : icon(groupIcons[group])}
        <span>${escape(thread.title)}<small>${thread.steps.length} memories</small></span>
        ${current ? '<small>Following</small>' : icon('right')}
      </button>`;
    });
    return `<section><h3 class="eyebrow">${escape(group)}</h3>${choices.join('')}</section>`;
  }).join('');
}

export function updateThreadPanel(threads, thread, index) {
  const { steps } = thread;
  const step = steps[index];
  const panel = document.getElementById('thread-panel');
  const select = selector => panel.querySelector(selector);
  const rail = select('#thread-steps');
  if (rail.dataset.thread !== thread.id) {
    rail.dataset.thread = thread.id;
    select('#thread-name').textContent = thread.title;
    select('#thread-steps-toggle span').textContent = `All ${steps.length} memories`;
    rail.innerHTML = steps.map((item, i) => `<button data-thread-step="${i}" class="thread-stop${item.gap ? ' after-gap' : ''}${steps[i + 1]?.gap ? ' before-gap' : ''}"
      aria-label="${escape(`Step ${i + 1}, ${stepDate(item.event)}. ${item.event.title}`)}">
      <i aria-hidden="true"></i><small>${stepDate(item.event)}</small><span>${escape(item.label)}</span></button>`).join('');
  }
  Array.from(rail.children).forEach((stop, i) => stop.setAttribute('aria-current', i === index ? 'step' : 'false'));
  const person = artwork.get(step.character);
  const art = select('.thread-art');
  const imageKey = person?.id || thread.group;
  if (art.dataset.image !== imageKey) {
    art.dataset.image = imageKey;
    art.innerHTML = person
      ? `<img src="${person.fullbody}" alt="" width="150" height="230">`
      : icon(groupIcons[thread.group]);
  }
  select('#thread-kicker').textContent = `Memory ${number(index + 1)} / ${number(steps.length)}  ·  ${stepDate(step.event)}  ·  ${shortGame(step.event.game)}`;
  select('#thread-note').innerHTML = `<strong>${escape(relationship(steps, index))}</strong> ${escape(step.note)}`;
  select('#thread-open').setAttribute('aria-label', `Open memory: ${step.event.title}`);
  select('#thread-previous').disabled = index === 0;
  select('#thread-next').disabled = index === steps.length - 1;
  const branches = connectionsFor(threads, step.id).filter(entry => entry.thread !== thread);
  select('#thread-branches').innerHTML = branches.map(({ thread: other, index: at }) =>
    `<button data-thread-id="${other.id}" data-start-at="${at}">Also in ${escape(other.title)} ${icon('up-right')}</button>`
  ).join('');
}

function neighbour(thread, index, direction) {
  const destination = thread.steps[index + direction];
  if (!destination) return '';
  const link = thread.steps[Math.max(index, index + direction)];
  const earlier = direction < 0;
  return `<button class="connection-link" data-connected-thread="${thread.id}" data-start-at="${index + direction}">
    ${icon(earlier ? 'left' : 'right')}
    <span><small>${earlier ? 'Previous' : 'Next'} · ${stepDate(destination.event)} · ${escape(link.relation)}${link.gap ? ' · Gap in the record' : ''}</small>
    ${escape(destination.event.title)}</span>
  </button>`;
}

function sourceLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') {
      const name = decodeURIComponent(url.pathname.split('/').at(-1)).replace(/[-_]/g, ' ');
      return `<a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${escape(name || url.hostname)} · ${escape(url.hostname)} ${icon('up-right')}</a>`;
    }
  } catch { /* Source labels can also be plain text. */ }
  return `<span>${escape(value)}</span>`;
}

export function connectedMemories(threads, event, active) {
  const matches = connectionsFor(threads, event.id);
  if (!matches.length) return '';
  matches.sort((a, b) => Number(b.thread === active) - Number(a.thread === active));
  const sections = matches.map(({ thread, index }) => {
    const { steps } = thread;
    const action = thread === active ? 'Return to thread' : 'Follow this thread';
    const sources = [...new Set([...steps[index].sources, ...(steps[index + 1]?.sources ?? [])])];
    return `<section class="connection">
      <h4>${escape(thread.title)} <small>${index + 1} / ${steps.length}</small></h4>
      <p><strong>${escape(relationship(steps, index))}.</strong> ${escape(steps[index].note)}</p>
      ${neighbour(thread, index, -1)}${neighbour(thread, index, 1)}
      <div class="connection-actions">
        <button class="text-button" data-thread-id="${thread.id}" data-start-at="${index}" aria-label="${action}: ${escape(thread.title)}">${action} ${icon('right')}</button>
        ${sources.length ? `<details><summary>Sources (${sources.length})</summary>${sources.map(sourceLink).join('')}</details>` : ''}
      </div>
    </section>`;
  });
  return `<section class="memory-connections"><h3 class="eyebrow">${icon('threads')} Connected memories</h3>${sections.join('')}</section>`;
}

export function threadList(thread, current) {
  return thread.steps.map(({ event, gap }, i) =>
    `<button class="list-memory thread-row${gap ? ' after-gap' : ''}" data-event="${event.id}" aria-current="${i === current ? 'step' : 'false'}">
      <span class="list-date">${stepDate(event)}</span>
      <span><strong>${escape(event.title)}</strong><small>${escape(relationship(thread.steps, i))}</small></span>
      <span class="list-game">${escape(shortGame(event.game))}</span><span aria-hidden="true">↗</span>
    </button>`
  ).join('');
}

// The navigator has equal-width steps. These coordinates belong only to the
// time-scaled chart, and are recalculated on every viewport/scale change.
export function threadOverlay(points, width, laneHeight, current, portrait) {
  const stops = layoutThread(points, width, laneHeight);
  const paths = [], markers = [];
  const labelled = [];
  // Reserve space for the current label before considering neighbouring labels.
  for (const point of [...stops].sort((a, b) => Number(b.index === current) - Number(a.index === current))) {
    const size = 74;
    const left = Math.max(-15, Math.min(width + 15 - size, point.x - size / 2));
    if (point.compact || labelled.some(label => label.lane === point.lane && Math.abs(left - label.left) < size + 3)) continue;
    labelled.push({ lane: point.lane, left });
    point.labelOffset = left - point.x;
  }
  for (const [i, point] of stops.entries()) {
    const { x, y, anchor, step, index } = point;
    const prev = stops[i - 1];
    if (prev && prev.index === index - 1) {
      paths.push(`<path class="thread-path${step.gap ? ' is-gap' : ''}${index === current ? ' is-current' : ''}" d="${connectionPath(prev, point, width)}"/>`);
    }
    if (Math.abs(anchor - x) > 1) {
      const top = point.lane * laneHeight + 3;
      paths.push(`<path class="thread-leader${index === current ? ' is-current' : ''}" d="M${anchor} ${top}v5L${x} ${y}"/><circle cx="${anchor}" cy="${top}" r="1.7" class="thread-anchor"/>`);
    }
    const name = `${index + 1}. ${formatEventDate(step.event)} · ${step.event.title}`;
    const label = point.labelOffset == null ? '' : `<span class="thread-point-label" style="left:calc(50% + ${point.labelOffset}px)">${escape(step.label)}<small>${stepDate(step.event)}</small></span>`;
    markers.push(`<button class="memory-marker thread-marker is-thread" data-group="thread-${index}" aria-current="${index === current ? 'step' : 'false'}" aria-label="${escape(name)}" title="${escape(name)}" style="left:${x}px;top:${y}px">
      <span class="thread-medallion"><span>${index + 1}</span>${portrait(step)}</span>${label}
    </button>`);
  }
  return `<svg class="thread-lines" aria-hidden="true">${paths.join('')}</svg>${markers.join('')}`;
}
