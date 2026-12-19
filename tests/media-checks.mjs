import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DATASET_PATH, loadEvents } from '../src/data.js';
import { CHARACTERS } from '../src/characters.js';

const sourceCsv = await readFile(new URL(`../${DATASET_PATH}`, import.meta.url), 'utf8');
const { events: sourceEvents, warnings } = loadEvents(sourceCsv);
assert.deepEqual(warnings, []);
const total = sourceEvents.length;
const illustrated = sourceEvents.find(({ id }) => id === 'mem-032') || sourceEvents[0];
const other = sourceEvents.find(({ id }) => id !== illustrated.id);
const fullPath = (event) => `assets/memories/${event.id}.webp`;
const thumbPath = (event) => `assets/memories/thumbs/${event.id}.webp`;

function assertImageMetadata(event) {
  assert.equal(event.image, fullPath(event), `${event.id}: local full image`);
  assert.ok(event.imageAlt.trim(), `${event.id}: useful alt text`);
  assert.ok(event.imageCredit.trim(), `${event.id}: visible credit`);
  assert.ok(event.imageWork.trim(), `${event.id}: work of origin`);
  assert.match(event.imageSource, /^https:\/\//, `${event.id}: attribution page`);
  assert.match(event.imageOriginal, /^https:\/\//, `${event.id}: original image`);
  assert.ok(['scene', 'subject'].includes(event.imageKind), `${event.id}: disclosed image relevance`);
}

async function assertMemoryFigure(page, event) {
  const figure = page.locator('#memory-content figure.memory-figure');
  assert.equal(await figure.count(), 1);
  const art = figure.locator('img.memory-art');
  await art.evaluate((image) => image.decode());
  assert.match(await art.getAttribute('src'), new RegExp(`${event.id}\\.webp$`));
  assert.equal(await art.getAttribute('alt'), event.imageAlt);
  const caption = await figure.locator('.memory-credit').textContent();
  assert.ok(caption.includes(event.imageWork));
  if (event.imageKind === 'subject') assert.ok(caption.includes(event.imageAlt));
  assert.match(await figure.locator('.memory-credit').innerText(), new RegExp(event.imageCredit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(await figure.locator('a.image-source').getAttribute('href'), event.imageSource);
  assert.equal(await figure.locator('a.image-original').getAttribute('href'), event.imageOriginal);
  assert.equal(await page.locator('#memory-content .memory-gif').count(), 0, 'Timeline memories use credited stills, never character GIFs');
}

export async function checkCharacterMedia(browser, base) {
  for (const event of sourceEvents) assertImageMetadata(event);
  assert.equal(new Set(sourceEvents.map(({ image }) => image)).size, total, 'Every memory owns a distinct local image path');

  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const fullRequests = [];
  const gifRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/\/assets\/memories\/mem-\d+\.webp$/.test(request.url())) fullRequests.push(request.url());
    if (/\/GIFs\/.*\.gif$/.test(request.url())) gifRequests.push(request.url());
  });
  try {
    await page.goto(base);
    await page.waitForSelector('.memory-marker.has-portrait');
    assert.equal(fullRequests.length, 0, 'Full-resolution memory art loads only after a memory opens');
    assert.equal(gifRequests.length, 0, 'Timeline and gallery do not preload animated GIFs');

    const markerImages = page.locator('.memory-marker img.character-portrait');
    assert.ok(await markerImages.count() > 0);
    for (const src of await markerImages.evaluateAll((images) => images.map((image) => image.getAttribute('src')))) {
      assert.match(src, /assets\/memories\/thumbs\/mem-\d+\.webp$/);
      assert.doesNotMatch(src, /avatars\/portraits/);
    }
    const markers = page.locator('.memory-marker');
    for (let index = 0; index < await markers.count(); index += 1) {
      const marker = markers.nth(index);
      const count = await marker.locator('img.character-portrait').count();
      assert.ok(count <= 2, 'A timeline marker shows at most two memory thumbnails');
      if (!(await marker.getAttribute('class')).includes('cluster')) assert.equal(count, 1);
    }

    assert.equal(await page.locator('.character-card').count(), CHARACTERS.length);
    for (const src of await page.locator('.character-card img.character-figure').evaluateAll((images) => images.map((image) => image.getAttribute('src')))) {
      assert.match(src, /assets\/avatars\/figures\/[a-z]+\.webp$/);
    }

    await page.locator('#search').fill(illustrated.title);
    assert.equal(await page.locator('.memory-marker').count(), 1);
    const point = page.locator('.memory-marker');
    assert.match(await point.locator('img.character-portrait').getAttribute('src'), new RegExp(`${illustrated.id}\\.webp$`));
    await point.click();
    await assertMemoryFigure(page, illustrated);
    assert.equal(fullRequests.filter((request) => request.endsWith(`/${fullPath(illustrated)}`)).length, 1);
    await page.screenshot({ path: 'output/memory-art-desktop.png' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#memory-content img'));

    await page.locator('#clear-filters').click();
    await page.getByRole('button', { name: 'Chronological list view', exact: true }).click();
    await page.locator(`[data-event="${illustrated.id}"]`).click();
    await assertMemoryFigure(page, illustrated);
    const nextButton = page.getByRole('button', { name: 'Next memory', exact: true });
    const nextId = await nextButton.getAttribute('data-event');
    const next = sourceEvents.find(({ id }) => id === nextId);
    assert.ok(next);
    await nextButton.click();
    await assertMemoryFigure(page, next);
    assert.notEqual(await page.locator('.memory-art').getAttribute('src'), illustrated.image);
    await page.keyboard.press('Escape');

    // Exercise every file through the same static server that hosts the CSV.
    // This runs after the on-demand checks to keep the initial cache cold.
    await page.evaluate(async paths => {
      for (const path of paths) {
        const image = new Image();
        image.src = path;
        try { await image.decode(); }
        catch { throw new Error(`Invalid or missing memory artwork: ${path}`); }
      }
    }, sourceEvents.flatMap(event => [thumbPath(event), event.image]));

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    mobile.on('pageerror', (error) => errors.push(error.message));
    await mobile.emulateMedia({ reducedMotion: 'reduce' });
    await mobile.goto(base);
    await mobile.waitForSelector('.memory-marker');
    await mobile.getByRole('button', { name: 'Chronological list view', exact: true }).click();
    await mobile.locator(`[data-event="${other.id}"]`).click();
    await assertMemoryFigure(mobile, other);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await mobile.screenshot({ path: 'output/memory-art-mobile.png' });
    await mobile.close();

    const fallback = await browser.newPage();
    fallback.on('pageerror', (error) => errors.push(error.message));
    await fallback.route(`**/${fullPath(illustrated)}`, (route) => route.abort());
    await fallback.goto(base);
    await fallback.waitForSelector('.memory-marker');
    await fallback.getByRole('button', { name: 'Chronological list view', exact: true }).click();
    await fallback.locator(`[data-event="${illustrated.id}"]`).click();
    await fallback.waitForFunction((id) => document.querySelector('.memory-art')?.getAttribute('src').endsWith(`/thumbs/${id}.webp`), illustrated.id);
    assert.equal(await fallback.locator('.memory-credit').isVisible(), true);
    await fallback.close();

    const missing = await browser.newPage();
    missing.on('pageerror', (error) => errors.push(error.message));
    await missing.route(`**/${fullPath(illustrated)}`, (route) => route.abort());
    await missing.route(`**/${thumbPath(illustrated)}`, (route) => route.abort());
    await missing.goto(base);
    await missing.waitForSelector('.memory-marker');
    await missing.getByRole('button', { name: 'Chronological list view', exact: true }).click();
    await missing.locator(`[data-event="${illustrated.id}"]`).click();
    await missing.waitForFunction(() => document.querySelector('figure.memory-figure')?.hidden);
    assert.equal(await missing.locator('.memory-gif').count(), 0);
    await missing.close();

    const brokenMarker = await browser.newPage();
    brokenMarker.on('pageerror', (error) => errors.push(error.message));
    await brokenMarker.route(`**/${thumbPath(illustrated)}`, (route) => route.abort());
    await brokenMarker.goto(base);
    await brokenMarker.waitForSelector('.memory-marker');
    await brokenMarker.locator('#search').fill(illustrated.title);
    await brokenMarker.waitForFunction(() => document.querySelectorAll('.memory-marker').length === 1 && !document.querySelector('.memory-marker.has-portrait'));
    assert.equal(await brokenMarker.locator('.memory-marker img').count(), 0);
    await brokenMarker.close();

    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
