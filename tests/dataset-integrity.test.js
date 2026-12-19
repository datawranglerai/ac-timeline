import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DATASET_PATH, parseCSV, loadEvents, filterEvents } from '../src/data.js';
import { CHARACTERS, characterLabelsForEvent, charactersForEvent } from '../src/characters.js';
import { LIFESPANS } from '../src/lifespan-data.js';

const csv = await readFile(new URL(`../${DATASET_PATH}`, import.meta.url), 'utf8');
const rows = parseCSV(csv);
const { events, warnings } = loadEvents(csv);
const audit = JSON.parse(await readFile(new URL('../data/audit/records.json', import.meta.url), 'utf8'));

test('all 110 original records remain accounted for alongside sourced additions', () => {
  assert.equal(audit.originalRecordCount, 110);
  assert.deepEqual(audit.records.map(({ record }) => record), Array.from({ length: 110 }, (_, index) => index + 1));
  assert.equal(rows.length, audit.records.length + audit.additions.length);
  assert.deepEqual(audit.additions.map(({ publishedRecord }) => publishedRecord),
    audit.additions.map((_, index) => audit.originalRecordCount + index + 1));
  for (const entry of audit.records) {
    const expected = { ...entry.original, 'Date Status': '', ...entry.changes };
    assert.deepEqual(rows[entry.record - 1], expected, `Original record ${entry.record} must remain in the CSV`);
    assert.ok(entry.sources.length > 0 && entry.findings.length > 0, `Evidence for record ${entry.record}`);
    assert.equal(expected.Description, entry.descriptionFinal);
  }
  for (const entry of audit.additions) {
    assert.deepEqual(rows[entry.publishedRecord - 1], entry.row);
    assert.equal(entry.row.Description, entry.descriptionFinal);
    assert.ok(entry.sources.length > 0 && entry.rationale, `Evidence for addition ${entry.publishedRecord}`);
  }
});

test('published memories have permanent IDs mirrored in the audit ledger', () => {
  const ids = rows.map((row) => row['Memory ID']);
  assert.equal(new Set(ids).size, rows.length);
  assert.deepEqual(events.map(({ id }) => id), ids);
  for (const entry of audit.records) assert.equal(entry.changes['Memory ID'], ids[entry.record - 1]);
  for (const entry of audit.additions) assert.equal(entry.row['Memory ID'], ids[entry.publishedRecord - 1]);
});

test('the approved chronology includes both film eras and distinguishes estimates from undated quests', () => {
  const additions = audit.additions.filter(({ proposal }) => proposal);
  const dates = (proposal) => additions.filter((entry) => entry.proposal === proposal)
    .map(({ publishedRecord }) => events[publishedRecord - 1].year);
  for (const [prefix, years] of [
    ['A', [-75000, -48, -48, -38, -30, 423, 878, 887, 1090, 1129, 1307, 1506, 1524, 1582, 1585, 1783, 1916, 2017]],
    ['B', [-47, 873, 1758, 1794, 1908, 2014, [1492, 2016], 2023]],
    ['X', [2023]],
  ]) {
    years.forEach((year, index) => {
      const id = prefix + String(index + 1).padStart(2, '0');
      assert.deepEqual(dates(id), [year].flat(), id);
    });
  }
  for (const { proposal, row, sources } of additions) {
    if (['A03', 'B02'].includes(proposal)) assert.equal(row['Date Status'], 'Undated');
    if (['A03', 'X01'].includes(proposal)) assert.equal(row.Category, 'Crossover references');
    if (['A08', 'A14', 'B08', 'X01'].includes(proposal)) assert.equal(row.Approx, 'TRUE');
    assert.deepEqual(row.Source.split(' | '), sources.map(({ url }) => url), proposal);
    if (proposal === 'X01') assert.doesNotMatch(row.Character, /Aiden/);
  }
});

test('the eight revisions retain their sources and their distinct chronological links', () => {
  const revisions = audit.records.filter(({ proposal }) => proposal);
  const expected = {
    R01: /Darius.*Egypt/, R02: /Aletheia.*Pieces of Eden/, R03: /Alamut.*Loki/,
    R04: /Masyaf/, R05: /Great Purge/, R06: /Kassandra.*died/,
    R07: /Aletheia.*Staff/, R08: /2012.*magnetic field/,
  };
  assert.deepEqual(revisions.map(({ proposal }) => proposal).sort(), Object.keys(expected));
  for (const { proposal, record, sources } of revisions) {
    const event = events[record - 1];
    assert.match(`${event.title} ${event.description}`, expected[proposal], proposal);
    assert.deepEqual(event.source.split(' | '), sources.map(({ url }) => url), proposal);
  }
});

test('shared encounters appear in the participating characters’ journeys', () => {
  for (const [year, title, ids] of [
    [-48, /Reda/, ['reda', 'bayek']],
    [873, /Reda/, ['reda', 'eivor']],
    [873, /Ravensthorpe/, ['hytham', 'eivor', 'basim']],
    [873, /Codex/, ['hytham', 'eivor', 'reda']],
    [887, /Skye/, ['kassandra', 'eivor']],
    [1191, /kills Al Mualim/, ['altair', 'almualim']],
    [2014, /Garneau/, ['aiden']],
    [2018, /Staff/, ['kassandra', 'layla']],
  ]) {
    const event = events.find((item) => item.year === year && title.test(item.title));
    assert.ok(event, String(title));
    for (const id of ids) {
      const { name } = CHARACTERS.find((character) => character.id === id);
      assert.ok(filterEvents(events, { characters: [name] }).includes(event), `${name} → ${event.title}`);
    }
  }
  for (const id of ['naoe', 'yasuke']) {
    assert.ok(LIFESPANS[id].lastKnownYear >= 1585);
    assert.equal(LIFESPANS[id].deathYear, null);
  }
});

test('Masyaf retains one death and the Unity finale precedes Dead Kings', () => {
  assert.equal(events.filter(({ year, title }) => year === 1257 && /death|dies/i.test(title)).length, 1);
  assert.ok(events.some(({ year, title }) => year === 1257 && /Masyaf/.test(title)));
  const arno = filterEvents(events, { characters: ['Arno Victor Dorian'] });
  assert.equal(arno.find(({ title }) => /Germain/.test(title))?.start, '1794-07-28');
  assert.equal(arno.find(({ title }) => /Saint-Denis/.test(title))?.start, '1794-08-07');
});

test('published dataset has complete metadata, canonical participants and consistent signed years', () => {
  assert.deepEqual(warnings, []);
  for (const [index, row] of rows.entries()) {
    const label = `Record ${index + 1}: ${row.Title}`;
    for (const field of ['Title', 'Description', 'Category', 'Game', 'Source']) {
      assert.ok(row[field]?.trim(), `${label}: ${field} is required`);
    }
    assert.match(row['Memory ID'], /^mem-\d{3,}$/, `${label}: permanent Memory ID`);
    for (const [field, value] of Object.entries(row)) {
      assert.equal(value, value.trim(), `${label}: trim ${field}`);
      assert.doesNotMatch(value, /[\u00ad\u200b\u2060\ufeff]|utm_source=chatgpt|oaicite|turn\d+(?:search|view)/u, `${label}: text hygiene in ${field}`);
    }
    assert.ok(['BCE', 'CE'].includes(row.Era), label);
    assert.ok(['TRUE', 'FALSE'].includes(row.Approx), label);
    assert.equal(Number(row['Real Year']), Number(row.Year) * (row.Era === 'BCE' ? -1 : 1), label);
    assert.doesNotMatch(row.Game, /;|DLC|Those Who Are Treasured/, `${label}: one base work per game facet`);
    assert.ok(['', 'Undated'].includes(row['Date Status']), `${label}: known date status`);
    assert.doesNotMatch(row.Character, /[,&]/, `${label}: use semicolon-separated names`);
    for (const person of row.Character.split(';').map((name) => name.trim()).filter(Boolean)) {
      const canonical = characterLabelsForEvent({ character: person });
      assert.deepEqual(canonical, [person], `${label}: canonical participant ${person}`);
    }
    assert.match(row.Source, /https:\/\//, `${label}: traceable source URL`);
    for (const raw of row.Source.matchAll(/https:\/\/[^\s|]+/g)) {
      assert.equal(new URL(raw[0]).protocol, 'https:', label);
    }
    const dates = ['Start', 'End'].map((field) => row[field]).filter(Boolean);
    for (const date of dates) {
      assert.match(date, /^-?\d{4,}-\d{2}-\d{2}$/, `${label}: consistent full date format`);
      const [, year, month, day] = /^(-?\d+)-(\d{2})-(\d{2})$/.exec(date).map(Number);
      assert.equal(Math.sign(year), row.Era === 'BCE' ? -1 : 1, `${label}: date era`);
      const daysInMonth = [31, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      assert.ok(month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth[month - 1], `${label}: calendar date`);
    }
    if (row['Date Status'] === 'Undated') {
      assert.equal(row.Approx, 'TRUE', label);
      assert.equal(row.Start, '', `${label}: an undated event has no recorded start`);
      assert.equal(row.End, '', `${label}: an undated event has no recorded end`);
    }
  }
});

test('Connor entries resolve to his character card and canonical character filter', () => {
  const connor = CHARACTERS.find(({ id }) => id === 'connor');
  const matches = filterEvents(events, { characters: [connor.name] });
  assert.ok(matches.length >= 2, 'Existing Connor memories must remain accessible');
  for (const event of matches) assert.ok(charactersForEvent(event).some(({ id }) => id === connor.id));
});
