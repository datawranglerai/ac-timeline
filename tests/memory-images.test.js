import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { loadEvents, DATASET_PATH } from '../src/data.js';
import { thumbnailFor } from '../src/memory-images.js';

const { events } = loadEvents(await readFile(new URL('../' + DATASET_PATH, import.meta.url), 'utf8'));

test('each memory identifies its illustration separately from its historical sources', () => {
  const originals = new Set();
  for (const e of events) {
    assert.equal(e.image, `assets/memories/${e.id}.webp`);
    assert.equal(thumbnailFor(e), `assets/memories/thumbs/${e.id}.webp`);
    assert.ok(e.imageAlt && e.imageWork && e.imageCredit, e.id);
    assert.ok(['scene', 'subject'].includes(e.imageKind), e.id);
    const source = new URL(e.imageSource), original = new URL(e.imageOriginal);
    assert.equal(source.protocol, 'https:', e.id);
    assert.equal(original.protocol, 'https:', e.id);
    assert.notEqual(source.href, original.href, e.id);
    assert.ok(!originals.has(original.href), `Repeated original for ${e.id}`);
    originals.add(original.href);
    if (source.hostname === 'assassinscreedwiki.accesstheanimus.com') {
      assert.equal(decodeURIComponent(source.pathname), '/wiki/File:' + decodeURIComponent(original.pathname.split('/').at(-1)), e.id);
    }
  }
});

test('full images and thumbnails are distinct local WebPs with no repeated files', async () => {
  const seen = new Map();
  for (const e of events) {
    for (const file of [e.image, thumbnailFor(e)]) {
      const bytes = await readFile(new URL('../' + file, import.meta.url));
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file);
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', file);
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, file);
      const hash = createHash('sha256').update(bytes).digest('hex');
      assert.ok(!seen.has(hash), `${file} repeats ${seen.get(hash)}`);
      seen.set(hash, file);
    }
  }
});

test('missing and imported images do not trigger speculative thumbnail requests', () => {
  for (const image of ['', 'https://example.org/still.png', 'images/example.jpg', 'assets/memories/mem-042.webp']) {
    assert.equal(thumbnailFor({ id: 'mem-043', image }), '');
  }
});
