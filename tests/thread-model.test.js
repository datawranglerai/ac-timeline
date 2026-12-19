import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DATASET_PATH, loadEvents } from '../src/data.js';
import { CHARACTERS, charactersForEvent } from '../src/characters.js';
import { createTimeScale } from '../src/timeline-model.js';
import { THREADS } from '../src/thread-data.js';
import { resolveThreads, connectionsFor, elapsedTime, threadViewport, layoutThread, connectionPath } from '../src/thread-model.js';

const csv = await readFile(new URL(`../${DATASET_PATH}`, import.meta.url), 'utf8');
const { events } = loadEvents(csv);
const threads = resolveThreads(THREADS, events);

test('each curated stop resolves to a unique, sourced memory within its thread', () => {
  const art = new Set(CHARACTERS.map(person => person.id));
  assert.equal(threads.length, THREADS.length, 'A missing memory would hide its entire thread');
  assert.equal(new Set(threads.map(thread => thread.id)).size, threads.length);
  for (const { id, title, group, character, steps } of threads) {
    assert.match(id, /^[a-z][a-z-]*$/);
    assert.ok(title && group && art.has(character), id);
    assert.equal(new Set(steps.map(step => step.id)).size, steps.length, id);
    assert.ok(!steps[0].gap, id);
    for (const [i, step] of steps.entries()) {
      const mark = `${id} ${step.id}`;
      assert.equal(step.event.id, step.id);
      assert.match(step.event.source, /^https:\/\//, mark);
      for (const evidenceId of step.evidence ?? []) {
        const evidence = events.find(event => event.id === evidenceId);
        assert.ok(evidence, `${mark} refers to missing evidence ${evidenceId}`);
        assert.ok(step.sources.includes(evidence.source.split(' | ')[0]));
      }
      if (i) assert.ok(step.sources.includes(steps[i - 1].event.source.split(' | ')[0]), mark);
      assert.ok(step.label && step.relation && step.note, mark);
      if (step.character) assert.ok(charactersForEvent(step.event).some(person => person.id === step.character), mark);
      if (i && !step.event.dateStatus && !steps[i - 1].event.dateStatus) {
        assert.ok(step.event.year >= steps[i - 1].event.year, mark);
      }
    }
  }
});

test('a missing or legacy record cannot create a new link across a gap', () => {
  const reordered = resolveThreads(THREADS, [...events].reverse());
  assert.deepEqual(reordered, threads);
  const warnings = [];
  const partial = resolveThreads(THREADS, events.filter(event => event.id !== 'mem-024'), warnings);
  assert.match(warnings.join(' '), /Reda.*mem-024/);
  assert.ok(!partial.some(thread => thread.id === 'reda'));
  assert.ok(partial.some(thread => thread.id === 'staff'));
  assert.deepEqual(resolveThreads(THREADS, loadEvents('Year,Era,Title\n873,CE,Reda in England').events), []);
});

test('linked memories expose distinct paths at the same stop, including both Isu incarnations', () => {
  const memberships = id => connectionsFor(threads, id).map(({ thread, index }) => {
    assert.equal(thread.steps[index].id, id);
    return thread.id;
  }).sort();
  assert.deepEqual(memberships('mem-057'), ['loki', 'odin']);
  assert.deepEqual(memberships('mem-048'), ['kassandra', 'staff']);
  assert.deepEqual(memberships('mem-147'), ['codex', 'reda']);
  assert.deepEqual(memberships('mem-018'), ['kassandra', 'spear']);
  assert.deepEqual(memberships('missing'), []);
  const spear = threads.find(thread => thread.id === 'spear');
  assert.equal(spear.steps.at(-1).gap, true);
  assert.equal(spear.steps.at(-1).event.year, 2018);
});

test('elapsed years have no year zero and undated placements never generate intervals', () => {
  assert.equal(elapsedTime({ year: -38 }, { year: 873 }), '910 years later');
  assert.equal(elapsedTime({ year: -1 }, { year: 1 }), '1 year later');
  assert.equal(elapsedTime({ year: -422, approx: true }, { year: 2018 }), 'c. 2,439 years later');
  assert.equal(elapsedTime({ year: 2012 }, { year: 2012 }), 'Same year');
  assert.equal(elapsedTime({ year: 873 }, { year: 873, dateStatus: 'Undated' }), '');
  assert.equal(elapsedTime({ year: -540, dateStatus: 'Undated' }, { year: -480 }), '');
  assert.equal(elapsedTime(null, { year: 844 }), '');
});

test('fitting a thread includes all of its stops at either scale, even across a compressed gap', () => {
  for (const mode of ['adaptive', 'linear']) {
    const scale = createTimeScale(events, mode);
    for (const thread of threads) {
      const [start, end] = threadViewport(thread, scale);
      assert.ok(0 <= start && start < end && end <= 1);
      for (const { event } of thread.steps) {
        const unit = scale.toUnit(event.year);
        assert.ok(unit >= start - 1e-9 && unit <= end + 1e-9, thread.id);
      }
    }
  }
});

test('crowded stops keep their exact anchors, reachable targets and editorial path order', () => {
  const points = [3, 5, 8, 10, 10, 11].map((x, index) => ({ x, index, lane: 1 }));
  points.splice(3, 0, { x: 10, lane: 2, index: 6 });
  for (const width of [138, 210, 640, 1080]) {
    const result = layoutThread(points, width, 96);
    assert.deepEqual(result.map(item => item.index), points.map(item => item.index));
    for (const [i, point] of result.entries()) {
      assert.ok(point.x >= 0 && point.x <= width);
      assert.equal(point.anchor, points[i].x);
      if (i) assert.doesNotMatch(connectionPath(result[i - 1], point, width), /NaN|Infinity/);
      for (const other of result.slice(0, i)) {
        assert.ok(Math.abs(point.x - other.x) >= 44 || Math.abs(point.y - other.y) >= 44);
      }
    }
  }
});
