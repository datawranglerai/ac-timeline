import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { DATASET_PATH, filterEvents, formatYear, loadEvents } from '../src/data.js';
import { characterLabelsForEvent } from '../src/characters.js';
import { checkFastNavigation } from './navigation-checks.mjs';
import { checkCharacterMedia } from './media-checks.mjs';
import { checkLifespans } from './lifespan-checks.mjs';
import { checkThreads } from './thread-checks.mjs';

// Optional browser verification: use an installed Playwright, or point to an existing one.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5173';
const errors = [];
const checks = [];
await mkdir('output', { recursive: true });
const sourceCsv = await readFile(new URL(`../${DATASET_PATH}`, import.meta.url), 'utf8');
const { events: sourceEvents, warnings: sourceWarnings } = loadEvents(sourceCsv);
assert.equal(sourceWarnings.length, 0, 'The browser fixture expects a warning-free published dataset');
const chronologicalEvents = [...sourceEvents].sort((a, b) => a.year - b.year);
const total = sourceEvents.length;
const gameTotal = new Set(sourceEvents.map(({ game }) => game).filter((game) => game !== 'Unassigned game')).size;
const countGame = (game) => sourceEvents.filter((event) => event.game === game).length;
const countEra = (min, max) => sourceEvents.filter(({ year }) => year >= min && year < max).length;
const visibleCount = (count = total) => new RegExp(`${count} of ${total}`);

async function assertMemoryContext(page) {
  const point = page.locator('.memory-marker.is-selected');
  assert.equal(await point.count(), 1);
  const { x, y, panel, spotlight } = await page.locator('#memory-dialog').evaluate((dialog) => {
    const marker = document.querySelector('.memory-marker.is-selected').getBoundingClientRect();
    const panel = dialog.getBoundingClientRect();
    const backdrop = getComputedStyle(dialog, '::backdrop');
    return { x: marker.x + marker.width / 2, y: marker.y + marker.height / 2, panel: { x: panel.x, y: panel.y, width: panel.width, height: panel.height }, spotlight: { x: parseFloat(dialog.style.getPropertyValue('--memory-focus-x')), y: parseFloat(dialog.style.getPropertyValue('--memory-focus-y')), image: backdrop.backgroundImage, blur: backdrop.backdropFilter } };
  });
  assert.ok(x < panel.x - 25 || x > panel.x + panel.width + 25 || y < panel.y - 25 || y > panel.y + panel.height + 25, 'The selected point must remain exposed beside the panel');
  assert.ok(Math.abs(spotlight.x - x) < 1 && Math.abs(spotlight.y - y) < 1, 'The spotlight follows the actual marker');
  assert.match(spotlight.image, /radial-gradient/);
  assert.equal(spotlight.blur, 'none');
  return { x, y, panel };
}

try {
  const staticPage = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  await staticPage.goto(base);
  assert.equal(await staticPage.locator('h1').innerText(), 'Assassin’s Creed timeline');
  assert.equal(await staticPage.locator('#loading-state').isVisible(), false);
  const download = staticPage.locator('#explorer a[download]');
  assert.equal(await download.isVisible(), true);
  assert.equal(await download.getAttribute('href'), `./${DATASET_PATH}`);
  for (const [path, type] of [['robots.txt', 'text/plain'], ['sitemap.xml', 'application/xml']]) {
    const response = await staticPage.request.get(new URL(path, base).href);
    assert.equal(response.status(), 200);
    assert.equal(response.headers()['content-type'].split(';')[0], type);
  }
  await staticPage.close();
  checks.push('crawler files and timeline download available without JavaScript');

  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base);
  await page.waitForSelector('.memory-marker');
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('#memory-total').innerText(), String(total));
  assert.equal(await page.locator('#game-total').innerText(), String(gameTotal));
  assert.match(await page.locator('[data-era-card="isu"] small').innerText(), new RegExp(formatYear(Math.min(...sourceEvents.map(({ year }) => year))).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(await page.locator('#visible-status').innerText(), visibleCount());
  await page.screenshot({ path: 'output/desktop.png', fullPage: true });
  checks.push(`all ${total} published source records load; desktop screenshot`);

  for (const { card, game, era } of [
    { card: '.mirage-card', game: "Assassin's Creed Mirage", era: 'medieval' },
    { card: '.shadows-card', game: "Assassin's Creed Shadows", era: 'renaissance' },
  ]) {
    await page.getByRole('button', { name: 'Chronological list view', exact: true }).click();
    await page.locator('#search').fill('no-memory-matches-xyz');
    await page.locator(card).click();
    assert.equal(await page.locator('#search').inputValue(), '');
    assert.equal(await page.locator('#timeline-view').isVisible(), true);
    assert.equal(await page.locator('input[name="games"]:checked').count(), 1);
    assert.equal(await page.locator('input[name="games"]:checked').inputValue(), game);
    assert.equal(await page.locator(`[data-era="${era}"]`).getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#visible-status').innerText(), visibleCount(countGame(game)));
  }
  await page.locator('.isu-card').click();
  assert.equal(await page.locator('input[name="games"]:checked').count(), 0);
  assert.match(await page.locator('#visible-status').innerText(), visibleCount(countEra(-Infinity, -2000)));
  await page.locator('#reset-view').click();
  assert.match(await page.locator('#visible-status').innerText(), visibleCount());
  checks.push('Mirage and Shadows discovery cards clear prior searches, select their game and era, restore the timeline, and reset cleanly through the Isu card');

  await page.locator('#zoom-in').evaluate((button) => {
    for (let index = 0; index < 30; index++) button.click();
  });
  assert.equal(await page.locator('#timeline-view').isVisible(), true, 'Rapid zooming into a gap must leave the timeline and its controls usable');
  assert.equal(await page.locator('#empty-state').isVisible(), false);
  assert.equal(await page.locator('#zoom-out').isEnabled(), true);
  await page.locator('#zoom-out').evaluate((button) => {
    for (let index = 0; index < 30; index++) button.click();
  });
  assert.match(await page.locator('#visible-status').innerText(), visibleCount());
  checks.push('rapid zoom through empty periods keeps the timeline mounted and recovers without resetting filters');
  await checkFastNavigation(page);
  checks.push('desktop rapid wheel bursts in both scales, input reversal, gesture cancellation, and recovery preserving filters');

  await page.getByRole('button', { name: 'Chronological list view', exact: true }).click();
  assert.equal(await page.locator('.list-memory').count(), total);
  await page.locator('.list-memory').first().click();
  assert.equal(await page.locator('.memory-marker.is-selected').count(), 0);
  assert.equal(await page.locator('#memory-title').innerText(), chronologicalEvents[0].title);
  await page.getByRole('button', { name: 'Next memory', exact: true }).click();
  assert.match(await page.locator('.memory-meta').innerText(), /Character[\s\S]+Game[\s\S]+Source[\s\S]+Date/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'memory-title');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#memory-dialog').evaluate((el) => el.open), false);
  assert.equal(await page.locator('.list-memory').first().evaluate((el) => el === document.activeElement), true);
  checks.push('chronology, detail contents, and Escape dismissal');

  await page.locator('#search').fill('altair');
  assert.equal(await page.locator('.list-memory').count(), filterEvents(sourceEvents, { query: 'altair' }).length);
  await page.locator('#clear-filters').click();
  await page.locator('[data-filter="games"] summary').click();
  await page.locator(`input[name="games"][value="Assassin's Creed II"]`).check();
  assert.equal(await page.locator('.list-memory').count(), countGame("Assassin's Creed II"));
  await page.locator('[data-filter="characters"] summary').click();
  await page.locator('input[name="characters"][value="Ezio Auditore da Firenze"]').check();
  assert.equal(await page.locator('.list-memory').count(), sourceEvents.filter((event) => event.game === "Assassin's Creed II" && characterLabelsForEvent(event).includes('Ezio Auditore da Firenze')).length);
  await page.locator('#clear-filters').click();
  checks.push('accent-insensitive search, dynamic games, and combined character filters');

  await page.locator('[data-filter="games"] summary').click();
  await page.locator(`input[name="games"][value="Assassin's Creed Shadows"]`).check();
  assert.equal(await page.locator('.list-memory').count(), countGame("Assassin's Creed Shadows"));
  await page.locator('.list-memory').first().click();
  assert.match(await page.locator('.memory-meta').innerText(), /Assassin's Creed Shadows/);
  assert.ok((await page.locator('.memory-description').innerText()).trim().length > 20);
  await page.keyboard.press('Escape');
  await page.locator('[data-filter="categories"] summary').click();
  await page.locator('input[name="categories"][value="Artefacts"]').check();
  assert.equal(await page.locator('.list-memory').count(), sourceEvents.filter((event) => event.game === "Assassin's Creed Shadows" && event.category === 'Artefacts').length);
  await page.getByRole('button', { name: 'Timeline view', exact: true }).click();
  await page.locator('[data-era="renaissance"]').click();
  assert.match(await page.locator('#visible-status').innerText(), visibleCount(sourceEvents.filter((event) => event.game === "Assassin's Creed Shadows" && event.category === 'Artefacts').length));
  await page.locator('.memory-marker.cluster').click();
  await assertMemoryContext(page);
  await page.locator('.cluster-memory').first().click();
  assert.match(await page.locator('.memory-tags').innerText(), /Artefacts/);
  assert.match(await page.locator('.memory-meta').innerText(), /Assassin's Creed Shadows/);
  await page.keyboard.press('Escape');
  await page.locator('#clear-filters').click();
  await page.locator('#reset-view').click();
  await page.getByRole('button', { name: 'Chronological list view', exact: true }).click();
  checks.push('all Shadows memories, approximate Naoe date, Artefacts filter, and timeline detail spotlight');

  await page.locator('#search').fill('no-memory-matches-xyz');
  assert.equal(await page.locator('#empty-state').isVisible(), true);
  assert.equal(await page.locator('[data-action="surprise"]').isDisabled(), true);
  await page.getByRole('button', { name: 'Show all memories', exact: true }).click();
  assert.equal(await page.locator('.list-memory').count(), total);
  await page.locator('#search').fill('Daniel Cross');
  await page.locator('.list-memory').first().click();
  assert.ok((await page.locator('#memory-title').innerText()).trim().length > 0);
  assert.match(await page.locator('.memory-meta').innerText(), /Daniel Cross/);
  await page.keyboard.press('Escape');
  await page.locator('#clear-filters').click();
  checks.push('empty-state recovery and corrected record metadata');

  const sourcedLocation = sourceEvents.find(({ location }) => location);
  await page.locator(`[data-event="${sourcedLocation.id}"]`).click();
  assert.ok((await page.locator('.memory-meta').innerText()).includes(sourcedLocation.location));
  await page.keyboard.press('Escape');
  const undated = sourceEvents.find(({ dateStatus }) => dateStatus === 'Undated');
  if (undated) {
    await page.locator(`[data-event="${undated.id}"]`).click();
    assert.match(await page.locator('.memory-year').innerText(), /^Undated · placed at c\./);
    assert.match(await page.locator('.memory-meta').innerText(), /event date is unknown; the year only positions this record on the chart/);
    await page.keyboard.press('Escape');
  }
  assert.equal(await page.locator('#clear-filters').isVisible(), false, 'Opening a memory leaves the filters clear');
  checks.push('published location metadata and explicit undated plotting anchors');

  await page.getByRole('button', { name: 'Timeline view', exact: true }).click();
  await page.locator('[data-era="isu"]').click();
  assert.match(await page.locator('#visible-status').innerText(), visibleCount(countEra(-Infinity, -2000)));
  await page.locator('#reset-view').click();
  await page.locator('#zoom-in').click();
  assert.notEqual(await page.locator('#zoom-level').innerText(), '1×');
  const beforePan = await page.locator('#overview-start').inputValue();
  await page.locator('#pan-right').click();
  assert.ok(Number(await page.locator('#overview-start').inputValue()) > Number(beforePan));
  await page.locator('#timeline-viewport').focus();
  await page.keyboard.press('Home');
  assert.equal(await page.locator('#zoom-level').innerText(), '1×');
  await page.locator('#scale-mode').selectOption('linear');
  assert.equal(await page.locator('.gap-region').count(), 0);
  assert.match(await page.locator('#visible-status').innerText(), visibleCount());
  await page.locator('#scale-mode').selectOption('adaptive');
  assert.equal(await page.locator('.gap-region').count(), 1);
  checks.push('Isu range, zoom, pan, keyboard reset, and both time scales');

  await page.locator('#timeline-viewport').scrollIntoViewIfNeeded();
  const chart = await page.locator('#timeline-viewport').boundingBox();
  await page.mouse.move(chart.x + chart.width * 0.7, chart.y + 16);
  await page.mouse.wheel(0, -150);
  await page.waitForFunction(() => document.querySelector('#zoom-level').textContent !== '1×');
  const beforeDrag = Number(await page.locator('#overview-start').inputValue());
  await page.mouse.move(chart.x + chart.width * 0.5, chart.y + 20);
  await page.mouse.down();
  await page.mouse.move(chart.x + chart.width * 0.4, chart.y + 20, { steps: 5 });
  await page.mouse.up();
  assert.ok(Number(await page.locator('#overview-start').inputValue()) > beforeDrag);
  await page.locator('#overview-end').focus();
  const beforeBrush = Number(await page.locator('#overview-end').inputValue());
  await page.keyboard.press('ArrowLeft');
  assert.ok(Number(await page.locator('#overview-end').inputValue()) < beforeBrush);
  await page.locator('#reset-view').click();
  checks.push('actual scroll zoom, pointer drag, and keyboard overview handles');

  await page.locator('.memory-marker.cluster').first().click();
  await assertMemoryContext(page);
  assert.ok(await page.locator('.cluster-memory').count() > 1);
  await page.locator('.cluster-memory').first().click();
  await assertMemoryContext(page);
  assert.equal(await page.locator('#memory-dialog').evaluate((el) => el.open), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'memory-title');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.memory-marker.is-selected'));
  assert.equal(await page.locator('.memory-marker.is-selected').count(), 0);
  await page.locator('[data-era="renaissance"]').click();
  assert.match(await page.locator('#visible-status').innerText(), visibleCount(countEra(1400, 1600)));
  // Each lane orders its own points from left to right.
  const characterPoints = page.locator('.memory-marker[data-group^="lives-"]');
  await characterPoints.first().click();
  const context = await assertMemoryContext(page);
  assert.ok(context.panel.x > context.x, 'A point on the left opens the panel to its right');
  assert.equal(await page.locator('.memory-marker.is-selected').evaluate((point) => getComputedStyle(point, '::after').animationName), 'memory-beacon');
  await page.screenshot({ path: 'output/memory-context-desktop.png' });
  await page.getByRole('button', { name: 'Next memory', exact: true }).click();
  await assertMemoryContext(page);
  await page.setViewportSize({ width: 1000, height: 820 });
  await page.waitForFunction(() => document.querySelector('#memory-dialog').getBoundingClientRect().right <= innerWidth);
  await assertMemoryContext(page);
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.keyboard.press('Escape');
  await characterPoints.last().click();
  const rightContext = await assertMemoryContext(page);
  assert.ok(rightContext.panel.x + rightContext.panel.width < rightContext.x, 'A point on the right opens the panel to its left');
  await page.mouse.click(rightContext.x, rightContext.y);
  assert.equal(await page.locator('#memory-dialog').evaluate((dialog) => dialog.open), false);
  await characterPoints.first().click();
  await page.locator('[data-follow-character]').click();
  assert.equal(await page.locator('#list-view').isVisible(), true);
  assert.ok(await page.locator('.list-memory').count() > 0);
  assert.equal(await page.locator('input[name="characters"]:checked').count(), 1);
  checks.push('cluster drill-down, curated eras, and character journey');

  await page.getByRole('button', { name: /About the project/ }).click();
  assert.match(await page.locator('#info-content').innerText(), /gap in the data longer than 2,000 years is compressed/);
  const sourceUrl = await page.locator('#info-content a[download]').getAttribute('href');
  assert.equal(sourceUrl, `./${DATASET_PATH}`);
  const downloadedSource = await page.request.get(new URL(sourceUrl, base).href);
  assert.equal(downloadedSource.status(), 200);
  assert.match(await downloadedSource.text(), /Start,End,Category,Character,Game,Location/);
  await page.keyboard.press('Escape');
  await page.locator('#clear-filters').click();
  await page.locator('[data-nav="timeline"]').click();
  await page.locator('#reset-view').click();
  await page.locator('[data-era="renaissance"]').click();
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo({ top: 0, behavior: 'instant' }); });
  await page.screenshot({ path: 'output/renaissance.png', fullPage: true });
  checks.push('project information and focused-era screenshot');

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  mobile.on('pageerror', (error) => errors.push(error.message));
  await mobile.goto(base);
  await mobile.waitForSelector('.memory-marker');
  await mobile.evaluate(() => document.fonts.ready);
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mobile.screenshot({ path: 'output/mobile.png', fullPage: true });
  await checkFastNavigation(mobile, { mobile: true });
  checks.push('mobile rapid navigation and empty-period recovery');
  await mobile.locator('[data-filter="characters"] summary').click();
  const filterBox = await mobile.locator('[data-filter="characters"] .filter-panel').boundingBox();
  assert.ok(filterBox.x >= 0 && filterBox.x + filterBox.width <= 390);
  await mobile.keyboard.press('Escape');
  await mobile.locator('[data-filter="games"] summary').click();
  await mobile.locator(`input[name="games"][value="Assassin's Creed Shadows"]`).check();
  assert.match(await mobile.locator('#visible-status').innerText(), visibleCount(countGame("Assassin's Creed Shadows")));
  await mobile.locator('#clear-filters').click();
  const mobileMarker = mobile.locator('.memory-marker:not(.cluster)').first();
  await mobileMarker.evaluate((point) => {
    const y = point.getBoundingClientRect().top + point.clientHeight / 2;
    window.scrollBy({ top: y - innerHeight * 0.3, behavior: 'instant' });
  });
  await mobileMarker.click();
  const mobileContext = await assertMemoryContext(mobile);
  assert.ok(mobileContext.panel.y > mobileContext.y, 'The compact panel leaves the point above it');
  await mobile.screenshot({ path: 'output/memory-context-mobile.png' });
  await mobile.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await mobile.locator('.memory-marker.is-selected').evaluate((point) => getComputedStyle(point, '::after').animationName), 'none');
  await mobile.keyboard.press('Escape');
  await mobileMarker.evaluate((point) => {
    const y = point.getBoundingClientRect().top + point.clientHeight / 2;
    window.scrollBy({ top: y - innerHeight * 0.72, behavior: 'instant' });
  });
  await mobileMarker.click();
  const lowerContext = await assertMemoryContext(mobile);
  assert.ok(lowerContext.panel.y + lowerContext.panel.height < lowerContext.y, 'The compact panel leaves the point below it');
  await mobile.getByRole('button', { name: 'Close memory details', exact: true }).click();
  await mobile.waitForFunction(() => !document.querySelector('.memory-marker.is-selected'));
  assert.equal(await mobile.locator('.memory-marker.is-selected').count(), 0);
  checks.push('selected-point spotlight, opposing panel placement, resize tracking, dismissal, and reduced motion');
  await mobile.getByRole('button', { name: 'Chronological list view', exact: true }).click();
  await mobile.locator('.list-memory').first().click();
  const dialogBox = await mobile.locator('#memory-dialog').boundingBox();
  assert.ok(dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= 390);
  checks.push('390px mobile layout, filter bounds, list, and detail dialog');

  const failure = await browser.newPage();
  await failure.route('**/data/**', (route) => route.fulfill({ status: 503, body: 'Unavailable' }));
  await failure.goto(base);
  await failure.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  await failure.unroute('**/data/**');
  await failure.getByRole('button', { name: 'Try again', exact: true }).click();
  await failure.waitForSelector('.memory-marker');
  assert.match(await failure.locator('#visible-status').innerText(), visibleCount());
  checks.push('failed CSV loading and successful retry');

  const expanded = await browser.newPage();
  await expanded.route('**/data/**', (route) => route.fulfill({ status: 200, contentType: 'text/csv', body: sourceCsv.trimEnd() + '\n2050,FALSE,CE,2050,2050-01-01,2050-01-01,Future lore,New hero,Future AC,Test City,https://example.com/future,New chapter,,An added memory.,\n' }));
  await expanded.goto(base);
  await expanded.waitForSelector('.memory-marker');
  assert.equal(await expanded.locator('#memory-total').innerText(), String(total + 1));
  assert.match(await expanded.locator('#overview-last').innerText(), /2050 CE/);
  await expanded.locator('[data-filter="games"] summary').click();
  await expanded.locator('input[name="games"][value="Future AC"]').check();
  assert.match(await expanded.locator('#visible-status').innerText(), new RegExp(`1 of ${total + 1}`));
  checks.push('a new CSV game/year appears automatically in counts, bounds, and filters');

  assert.deepEqual(errors, []);
  await checkThreads(browser, base);
  checks.push('memory threads, links, branching, guided visits, navigation restoration and mobile sequence');
  await checkCharacterMedia(browser, base);
  await checkLifespans(browser, base);
  checks.push('chronological birth/death cards, shared lifespan scale, overlaps and gaps, uncertainty, sources, and mobile comparison');
  checks.push('unique credited memory images, on-demand full artwork, responsive fallbacks, static reduced-motion media, and untouched gallery figures');
  console.log(JSON.stringify({ passed: checks, pageErrors: errors, screenshots: ['output/desktop.png', 'output/renaissance.png', 'output/mobile.png'] }, null, 2));
} finally { await browser.close(); }
