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
    const shapes = ['01-round', '02-kite', '03-arch', '04-hexagon', '05-triangular', '06-square', '07-drop', '08-spindle', '09-squat', '10-testtube', '11-heart'];
    const makeRecord = (day, favorite, title, offset, bottle = '01-round') => ({
      id: crypto.randomUUID(), owner_id: 'local-demo', created_at: new Date(Date.now() + offset * 1000).toISOString(),
      record_date: `${prefix}-${String(day).padStart(2, '0')}`, record_time: '12:00',
      emotion: '잔잔함', story: '지난 기록', ingredients: { flower: 1 },
      record_items: [{ id: crypto.randomUUID(), kind: 'text', date: `${prefix}-${String(day).padStart(2, '0')}`, time: '12:00', mood: '잔잔함', story: '지난 기록' }],
      title, effect: '작은 빛', is_favorite: favorite,
      palette: ['#9b87ac'], appearance: { bottle, stopper: '01-joy', palette: ['#9b87ac'] },
    });
    const records = shapes.map((bottle, index) => makeRecord(1, false,
      index === 0 ? '첫 포션' : index === 1 ? '다음 포션' : `병 ${bottle}`, index, bottle));
    records.push(makeRecord(2, true, '금빛 포션', shapes.length));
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
    return { silverDate: records[0].record_date, goldDate: records.at(-1).record_date };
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
  assert.equal(await page.locator('#detailTitle').textContent(), '첫 포션');
  assert.equal(await page.locator('#recordBookTitle').textContent(), '첫 포션');
  assert.equal(await page.locator('.cabinet-record-entry').count(), 1);
  assert.equal(await page.locator('.cabinet-ingredient-card').count(), 1);
  assert.equal(await page.locator('#recordBookPrevious').isDisabled(), true);
  await page.locator('#recordBookNext').click();
  assert.equal(await page.locator('#detailTitle').textContent(), '다음 포션');
  await page.locator('#recordBookPrevious').click();
  assert.equal(await page.locator('#detailTitle').textContent(), '첫 포션');
  assert.equal(await page.locator('#recordBookEntries').textContent().then(text => text.includes('지난 기록')), true);
  const detailBox = await box('#potionDetail');
  const calendarBox = await box('.cabinet-art');
  const detailHomeButton = await box('#cabinetHomeButton');
  assert.ok(calendarBox.x + calendarBox.width < detailBox.x, 'calendar stays left of the record book on desktop');
  assert.equal(await page.locator('#recordBookEdit').textContent(), '포션 정보 수정');
  assert.equal(await page.locator('#recordBookDelete').textContent(), '삭제');
  assert.ok(detailHomeButton.y + detailHomeButton.height <= 900, 'workshop button stays visible on desktop');
  await page.screenshot({ path: 'tests/artifacts/cabinet-detail-desktop.png' });
  await page.locator('#recordBookFavorite').click();
  await page.locator('#recordBookFavorite[aria-pressed="true"]').waitFor();
  assert.equal(await page.locator('#recordBookFavorite').getAttribute('aria-pressed'), 'true');
  assert.match(await day(1).locator('img').getAttribute('src'), /cabinet-star-gold/);
  await page.locator('#recordBookEdit').click();
  await page.locator('#detailTitleInput').fill('수정한 포션');
  await page.locator('#detailEffectInput').fill('수정한 효과');
  await page.locator('#detailSave').click();
  await page.locator('.cabinet-record-book').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#detailTitle').textContent(), '수정한 포션');
  const storedTitles = await page.evaluate(async () => {
    const request = indexedDB.open('todays-potion-workshop-demo', 1);
    const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const transaction = db.transaction('potions', 'readonly');
    const getAll = transaction.objectStore('potions').getAll();
    const rows = await new Promise((resolve, reject) => { getAll.onsuccess = () => resolve(getAll.result); getAll.onerror = () => reject(getAll.error); });
    db.close();
    return rows.map(row => row.title);
  });
  assert.ok(storedTitles.includes('수정한 포션'), `edited copy persists: ${storedTitles.join(', ')}`);
  await page.locator('#closeDetail').click();
  assert.equal(await page.locator('#potionDetail').isVisible(), false);
  await page.locator('.cabinet-next').click();
  await page.locator('.cabinet-prev').click();
  assert.match(await day(1).locator('img').getAttribute('src'), /cabinet-star-gold/);
  await page.locator('#cabinetHomeButton').click();
  await page.locator('#viewCabinetButton').click();
  await page.locator('#cabinetScreen').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.documentElement.dataset.homeTransition);
  assert.match(await day(1).locator('img').getAttribute('src'), /cabinet-star-gold/, 'favorite survives reopening');
  await day(1).click();
  assert.equal(await page.locator('#detailTitle').textContent(), '수정한 포션');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'tests/artifacts/cabinet-mobile.png', fullPage: true });
  const mobileDetail = await box('#potionDetail');
  const mobileArt = await box('.cabinet-art');
  assert.ok(mobileDetail.y >= mobileArt.y + mobileArt.height, 'record book follows the calendar on mobile');
  assert.ok(mobileDetail.x >= 0 && mobileDetail.x + mobileDetail.width <= 390, 'record book fits mobile width');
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
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#recordBookDelete').click();
  await page.locator('#potionDetail').waitFor({ state: 'hidden' });
  assert.match(await day(1).locator('img').getAttribute('src'), /cabinet-star-silver/, 'deleting the favorite updates the calendar star');
  await day(1).click();
  assert.equal(await page.locator('#detailTitle').textContent(), '다음 포션');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ art, heading, homeButton, detailHomeButton, mobileArt, mobileButton, silverDate, goldDate, browserErrors: errors }));
} finally {
  await browser.close();
}
