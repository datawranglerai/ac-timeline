import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DATASET_PATH } from '../src/data.js';

const home = 'https://assassinscreed.fyi/';
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const meta = new Map([...html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]+)"/g)]
  .map(([, name, value]) => [name, value]));

test('the crawler rules and sitemap point to the canonical homepage', async () => {
  const robots = await readFile(new URL('../robots.txt', import.meta.url), 'utf8');
  const sitemap = await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8');
  assert.match(robots, /^User-agent: \*\s+Allow: \/$/m);
  assert.doesNotMatch(robots, /^Disallow:\s*\//im);
  assert.equal(robots.match(/^Sitemap: (\S+)/m)?.[1], home + 'sitemap.xml');
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url), [home]);
  assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1], home);
  assert.doesNotMatch(meta.get('robots'), /noindex|nofollow|nosnippet|none/i);
});

test('the social preview uses the page title, description and existing hero image', () => {
  assert.equal(meta.get('og:url'), home);
  assert.equal(meta.get('og:title'), html.match(/<title>([^<]+)<\/title>/)[1]);
  assert.equal(meta.get('og:description'), meta.get('description'));
  const hero = html.match(/<link rel="preload" href="([^"]+)" as="image"/)[1];
  assert.equal(decodeURI(meta.get('og:image')), decodeURI(new URL(hero, home).href));
  assert.ok(meta.get('og:image:alt'));
});

test('the machine-readable dataset and visible download both point to the live CSV', () => {
  const json = html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1];
  const graph = JSON.parse(json)['@graph'];
  const site = graph.find((item) => item['@type'] === 'WebSite');
  const dataset = graph.find((item) => item['@type'] === 'Dataset');
  assert.equal(site.url, home);
  assert.equal(site.name, meta.get('og:site_name'));
  assert.equal(dataset.isPartOf['@id'], site['@id']);
  assert.equal(dataset.name, html.match(/<h1[^>]*>([^<]+)<\/h1>/)[1]);
  assert.equal(dataset.distribution.encodingFormat, 'text/csv');
  assert.equal(decodeURI(dataset.distribution.contentUrl), home + DATASET_PATH);
  assert.equal(html.match(/<a href="([^"]+)" download/)[1], './' + DATASET_PATH);
});
