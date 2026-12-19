import assert from 'node:assert/strict';

async function overviewRange(page) {
  return page.locator('#overview-selection').evaluate((selection) => ({
    left: selection.style.left,
    width: selection.style.width,
  }));
}

async function chooseThread(page, id) {
  await page.locator('#threads-button').click();
  const dialog = page.locator('#threads-dialog');
  assert.equal(await dialog.evaluate((element) => element.open), true);
  await dialog.locator(`[data-thread-id="${id}"]`).click();
  await page.locator('#thread-panel').waitFor({ state: 'visible' });
  assert.equal(await dialog.evaluate((element) => element.open), false);
}

/** Verify curated Memory Threads without coupling to their visual coordinates. */
export async function checkThreads(browser, base) {
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => errors.push(error.message));

  try {
    await page.goto(base);
    await page.waitForSelector('.memory-marker');

    // A thread temporarily owns navigation, then restores the previous archive state.
    await page.locator('#search').fill('Kassandra');
    await page.locator('#zoom-in').click();
    await page.getByRole('button', { name: 'Chronological list view', exact: true }).click();
    const prior = {
      query: await page.locator('#search').inputValue(),
      range: await overviewRange(page),
      listVisible: await page.locator('#list-view').isVisible(),
    };
    await chooseThread(page, 'reda');
    assert.equal(await page.locator('#timeline-view').isVisible(), true);
    assert.match(await page.locator('#thread-panel').innerText(), /Reda across the centuries/i);

    const threadSteps = page.locator('#thread-panel [data-thread-step]');
    assert.ok(await threadSteps.count() >= 4);
    await page.locator('#thread-panel [data-thread-step="2"]').click();
    assert.match(await page.locator('#thread-panel').innerText(), /910 years/i);
    assert.equal(await page.locator('#thread-panel [data-thread-step="2"]').getAttribute('aria-current'), 'step');
    assert.ok(await page.locator('#plot-area .thread-path').count() > 0);
    assert.ok(await page.locator('#plot-area .thread-marker').count() > 0);
    const ordinaryOpacity = await page.locator('#plot-area .memory-marker:not(.is-thread)').first().evaluate((marker) => Number.parseFloat(getComputedStyle(marker).opacity));
    assert.ok(ordinaryOpacity < 1, 'Memories outside the active thread should recede');

    const activeBefore = await page.locator('#thread-panel [aria-current="step"]').getAttribute('data-thread-step');
    await page.locator('#thread-previous').click();
    assert.equal(Number(await page.locator('#thread-panel [aria-current="step"]').getAttribute('data-thread-step')), Number(activeBefore) - 1);
    await page.locator('#thread-next').click();
    assert.equal(await page.locator('#thread-panel [aria-current="step"]').getAttribute('data-thread-step'), activeBefore);
    await page.keyboard.press('ArrowRight');
    assert.ok(await page.locator('#thread-next').isDisabled());
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('#thread-panel [aria-current="step"]').getAttribute('data-thread-step'), activeBefore);

    // Opening a step keeps the thread active and retains the normal memory actions.
    await page.locator('#thread-open').click();
    assert.equal(await page.locator('#memory-dialog').evaluate((element) => element.open), true);
    assert.ok(await page.locator('#memory-dialog .memory-pager [data-event]').count() > 0);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#thread-panel').isVisible(), true);
    await page.screenshot({ path: 'output/memory-thread-desktop.png', fullPage: true });

    await page.locator('#thread-exit').click();
    assert.equal(await page.locator('#thread-panel').isVisible(), false);
    assert.equal(await page.locator('#search').inputValue(), prior.query);
    assert.deepEqual(await overviewRange(page), prior.range);
    assert.equal(await page.locator('#list-view').isVisible(), prior.listVisible);

    // Known custody gaps use a dashed connector.
    await page.locator('#clear-filters').click();
    await page.locator('#reset-view').click();
    await chooseThread(page, 'spear');
    assert.ok(await page.locator('#plot-area .thread-path.is-gap').count() > 0);
    assert.match(await page.locator('#thread-panel').innerText(), /Spear of Leonidas/i);
    await page.locator('.thread-marker[data-group="thread-1"]').click();
    assert.match(await page.locator('.memory-year').innerText(), /Undated/);
    assert.doesNotMatch(await page.locator('#thread-note').innerText(), /years later/);
    await page.keyboard.press('Escape');
    await page.locator('[data-view="list"]').click();
    assert.equal(await page.locator('.thread-row').count(), await threadSteps.count());
    assert.equal(await page.locator('.thread-row[aria-current="step"]').getAttribute('data-event'), 'mem-019');
    await page.locator('#thread-exit').click();

    // Memory details surface every thread containing that event.
    await page.getByRole('button', { name: 'Chronological list view', exact: true }).click();
    const staffHandover = page.locator('#list-view [data-event="mem-048"]');
    assert.equal(await staffHandover.count(), 1);
    await staffHandover.click();
    const connections = page.locator('#memory-dialog .memory-connections');
    assert.equal(await connections.locator('[data-thread-id="staff"]').count(), 1);
    assert.equal(await connections.locator('[data-thread-id="kassandra"]').count(), 1);
    await connections.locator('summary').first().click();
    assert.ok(await connections.locator('a[href^="https://"]:visible').count() >= 2);
    assert.ok(await page.locator('#memory-dialog .memory-pager [data-event]').count() > 0, 'Thread links must not replace chronological paging');
    await connections.locator('[data-thread-id="staff"]').click();
    assert.equal(await page.locator('#memory-dialog').evaluate((element) => element.open), false);
    assert.equal(await page.locator('#thread-panel').isVisible(), true);
    assert.match(await page.locator('#thread-panel').innerText(), /Staff of Hermes/i);
    assert.equal(await page.locator('#thread-panel [aria-current="step"]').getAttribute('data-thread-step'), '1');
    await page.locator('#thread-branches [data-thread-id="kassandra"]').click();
    assert.match(await page.locator('#thread-name').textContent(), /Kassandra/);
    await page.locator('#thread-open').click();
    assert.match(await page.locator('#memory-title').textContent(), /Kassandra passes the Staff/);

    // Changing story via a neighbour keeps the drawer on the new thread.
    await page.locator('.connection-link[data-connected-thread="staff"][data-start-at="2"]').click();
    assert.match(await page.locator('#memory-title').textContent(), /Basim/);
    assert.equal(await page.locator('#memory-dialog .memory-pager button').last().isDisabled(), true);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#memory-dialog', { state: 'hidden' });
    assert.match(await page.locator('#thread-name').textContent(), /Staff of Hermes/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#list-view').isVisible(), true);
    assert.ok(await staffHandover.isVisible());

    await page.locator('[data-view="timeline"]').click();
    await chooseThread(page, 'loki');
    await page.locator('#scale-mode').selectOption('linear');
    await page.locator('#reset-view').click();
    assert.equal(await page.locator('.thread-marker').count(), await threadSteps.count());
    await page.locator('[data-era="renaissance"]').click();
    assert.ok(await page.locator('#timeline-gap').isVisible());
    await page.locator('#thread-next').click();
    assert.ok(await page.locator('.thread-marker[aria-current="step"]').isVisible());
    await page.locator('#thread-exit').click();
    assert.equal(await page.locator('#scale-mode').inputValue(), 'adaptive');

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    mobile.on('pageerror', (error) => errors.push(error.message));
    await mobile.goto(base);
    await mobile.waitForSelector('.memory-marker');
    await chooseThread(mobile, 'reda');
    assert.equal(await mobile.locator('#thread-steps-toggle').getAttribute('aria-expanded'), 'false');
    await mobile.locator('#thread-steps-toggle').click();
    assert.equal(await mobile.locator('#thread-steps-toggle').getAttribute('aria-expanded'), 'true');
    assert.equal(await mobile.locator('#thread-steps').isVisible(), true);
    assert.ok(await mobile.locator('#thread-steps [data-thread-step]').count() >= 4);
    await mobile.locator('#thread-steps [data-thread-step="2"]').click();
    assert.match(await mobile.locator('#thread-panel').innerText(), /910 years/i);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await mobile.screenshot({ path: 'output/memory-thread-mobile.png', fullPage: true });
    await mobile.close();

    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
