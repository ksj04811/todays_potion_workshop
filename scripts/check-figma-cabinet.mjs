import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const url = process.argv[2] || process.env.CABINET_CHECK_URL || 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: edge, headless: true });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  const initialAssets = await page.evaluate(() => performance.getEntriesByType('resource').map(item => item.name));
  assert.equal(initialAssets.some(name => /\/candlelit\/(cabinet|shop)/.test(name)), false, 'cabinet artwork stays unloaded before entry');
  await page.locator('#workshopName').fill('달빛 공방');
  await page.locator('#enterWorkshopButton').click();
  await page.locator('#viewCabinetButton').click();
  await page.locator('#cabinetScreen.figma-cabinet-mounted').waitFor();
  await page.waitForLoadState('networkidle');

  const box = selector => page.locator(selector).boundingBox();
  const [screen, art, heading, homeButton, month, year, previous, next] = await Promise.all([
    box('#cabinetScreen'), box('.cabinet-art'), box('#cabinetHeading'), box('#cabinetHomeButton'),
    box('.cabinet-month'), box('.cabinet-year'), box('.cabinet-prev'), box('.cabinet-next'),
  ]);
  assert.equal(screen.width, 1440);
  assert.equal(screen.height, 900);
  assert.ok(Math.abs(art.x - 407.5) < 1 && Math.abs(art.y - 160) < 1 && Math.abs(art.width - 625) < 1);
  assert.ok(Math.abs(heading.x - 360) < 1 && Math.abs(heading.y - 61.6) < 1);
  assert.ok(Math.abs(homeButton.x - 1240) < 1 && Math.abs(homeButton.y - 389) < 1);
  assert.ok(previous.x + previous.width < month.x, 'previous month is left of the month number');
  assert.ok(next.x > Math.max(month.x + month.width, year.x + year.width), 'next month clears the month and year');
  assert.ok(previous.y >= art.y && next.y + next.height <= art.y + art.height, 'month controls stay on the parchment');
  const figmaArt = { x: 441, y: 195, width: 557.6, height: 584.824 };
  const numberPosition = (x, y) => ({
    x: art.x + (x - figmaArt.x) * art.width / figmaArt.width,
    y: art.y + (y - figmaArt.y) * art.height / figmaArt.height,
  });
  for (const [day, x, y] of [[1, 636.43, 443], [6, 513, 500], [13, 513, 557], [20, 513, 614], [27, 513, 671], [31, 759.86, 671]]) {
    const digit = await page.locator('.cabinet-day.is-date').filter({ hasText: new RegExp(`^${day}$`) }).locator('span').boundingBox();
    const expected = numberPosition(x, y);
    assert.ok(Math.abs(digit.x - expected.x) <= 2 && Math.abs(digit.y - expected.y) <= 2, `${day}일 숫자가 피그마 칸 좌표와 일치`);
  }
  const expectedDays = await page.evaluate(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  });
  assert.equal(await page.locator('#cabinetScreen .cabinet-day.is-date').count(), expectedDays);
  assert.equal(await page.locator('#homeNav').isVisible(), false);
  assert.equal(await page.locator('#accountButton').isVisible(), false);

  for (const image of await page.locator('.cabinet-art img, #cabinetHomeButton img, .figma-cabinet-backdrop img').all()) {
    assert.ok(await image.evaluate(node => node.complete && node.naturalWidth > 0), `asset loaded: ${await image.getAttribute('src')}`);
  }
  const loadedAssets = await page.evaluate(() => performance.getEntriesByType('resource').map(item => item.name));
  for (const name of ['shop.webp', 'cabinet.webp', 'cabinet-parchment.webp', 'cabinet-candle.webp']) {
    assert.ok(loadedAssets.some(url => url.endsWith(`/candlelit/${name}`)), `${name} loads on cabinet entry`);
  }
  await mkdir('tests/artifacts', { recursive: true });
  await page.screenshot({ path: 'tests/artifacts/cabinet-desktop.png' });

  const { silverDate, goldDate } = await page.evaluate(async () => {
    const now = new Date();
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const makeRecord = (day, favorite) => ({
      id: crypto.randomUUID(), owner_id: 'local-demo', created_at: new Date().toISOString(),
      record_date: `${prefix}-${String(day).padStart(2, '0')}`, record_time: '12:00',
      emotion: '잔잔함', story: '지난 기록', ingredients: {}, record_items: [],
      title: `${day}일의 포션`, effect: '작은 빛', is_favorite: favorite,
    });
    const records = [makeRecord(1, false), makeRecord(2, true)];
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('todays-potion-workshop-demo', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('potions', { keyPath: 'id' });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('potions', 'readwrite');
        for (const record of records) transaction.objectStore('potions').put(record);
        transaction.oncomplete = () => { db.close(); resolve(); };
        transaction.onerror = () => reject(transaction.error);
      };
    });
    return { silverDate: records[0].record_date, goldDate: records[1].record_date };
  });
  await page.locator('#cabinetHomeButton').click();
  await page.locator('#viewCabinetButton').click();
  const day = number => page.locator('.cabinet-day.is-date').filter({ hasText: new RegExp(`^${number}$`) });
  assert.match(await day(1).locator('img').getAttribute('src'), /cabinet-star-silver/);
  assert.match(await day(2).locator('img').getAttribute('src'), /cabinet-star-gold/);
  for (const image of await page.locator('.cabinet-day-mark').all()) {
    assert.ok(await image.evaluate(node => node.complete && node.naturalWidth > 0), 'star artwork loads');
  }
  const emptyDay = day(3);
  const beforeHover = await emptyDay.evaluate(node => getComputedStyle(node).backgroundColor);
  await emptyDay.hover();
  await page.waitForTimeout(200);
  const afterHover = await emptyDay.evaluate(node => getComputedStyle(node).backgroundColor);
  assert.notEqual(afterHover, beforeHover, 'hover changes an empty date cell');
  await page.screenshot({ path: 'tests/artifacts/cabinet-stars.png' });

  await day(1).click();
  await page.locator('.cabinet-day-records .cabinet-item').click();
  await page.locator('#detailFavorite').click();
  await page.locator('#detailFavorite[aria-pressed="true"]').waitFor();
  assert.equal(await page.locator('#detailFavorite').getAttribute('aria-pressed'), 'true');
  assert.match(await day(1).locator('img').getAttribute('src'), /cabinet-star-gold/);
  await page.locator('#closeDetail').click();
  await page.locator('.cabinet-next').click();
  await page.locator('.cabinet-prev').click();
  assert.match(await day(1).locator('img').getAttribute('src'), /cabinet-star-gold/);
  await page.locator('#cabinetHomeButton').click();
  await page.locator('#viewCabinetButton').click();
  await page.locator('#cabinetScreen').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.documentElement.dataset.homeTransition);
  assert.match(await day(1).locator('img').getAttribute('src'), /cabinet-star-gold/, 'favorite survives reopening');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'tests/artifacts/cabinet-mobile.png', fullPage: true });
  const mobileArt = await box('.cabinet-art');
  const mobileButton = await box('#cabinetHomeButton');
  const mobileMonth = await box('.cabinet-month');
  const mobilePrevious = await box('.cabinet-prev');
  const mobileNext = await box('.cabinet-next');
  assert.ok(mobileArt.x >= 0 && mobileArt.x + mobileArt.width <= 390);
  assert.ok(mobileButton.x >= 0 && mobileButton.x + mobileButton.width <= 390);
  assert.ok(mobilePrevious.x + mobilePrevious.width < mobileMonth.x && mobileNext.x > mobileMonth.x + mobileMonth.width);
  assert.ok(mobilePrevious.height >= 44 && mobileNext.height >= 44, 'month controls remain touch sized');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.screenshot({ path: 'tests/artifacts/cabinet-mobile-narrow.png', fullPage: true });
  const narrowMonth = await box('.cabinet-month');
  const narrowPrevious = await box('.cabinet-prev');
  const narrowNext = await box('.cabinet-next');
  assert.ok(narrowPrevious.x + narrowPrevious.width < narrowMonth.x && narrowNext.x > narrowMonth.x + narrowMonth.width);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ art, heading, homeButton, mobileArt, mobileButton, silverDate, goldDate, browserErrors: errors }));
} finally {
  await browser.close();
}
