import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const port = 5201;
const url = `http://127.0.0.1:${port}`;
const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;

try {
  for (let attempt = 0; attempt < 50; attempt++) {
    try { if ((await fetch(url)).ok) break; } catch { /* server starting */ }
    if (attempt === 49) throw new Error('Vite server did not start');
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  browser = await chromium.launch({ executablePath: edge, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.locator('#workshopName').fill('테스트 공방');
  await page.locator('#enterWorkshopButton').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  await page.evaluate(async () => {
    const date = new Date();
    const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
    const tomorrow = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-02`;
    const records = [
      { id: 'cabinet-flow-1', record_date: today, created_at: `${today}T09:00:00.000Z`, title: 'First potion', effect: 'First effect', appearance: { bottle: '01-round', stopper: '01-joy', palette: ['#e5b867'] } },
      { id: 'cabinet-flow-2', record_date: tomorrow, created_at: `${tomorrow}T10:00:00.000Z`, title: 'Second potion', effect: 'Second effect', appearance: { bottle: '10-testtube', stopper: '02-trust', palette: ['#a898d6'] } },
    ].map(record => ({ ...record, owner_id: 'local-demo', record_time: '09:00', ingredients: { flower: 1 }, record_items: [{ id: `${record.id}-item`, kind: 'text', date: record.record_date, time: '09:00', story: 'A short note' }] }));
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('todays-potion-workshop-demo', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('potions', { keyPath: 'id' });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('potions', 'readwrite');
        records.forEach(record => tx.objectStore('potions').put(record));
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  });
  await page.locator('#viewCabinetButton').click();
  await page.locator('.cabinet-day.has-potions').first().click();
  assert.equal(await page.locator('#cabinetScreen').getAttribute('data-cabinet-view'), 'potion');
  await page.locator('#detailBottle .bottle-base').evaluate(img => new Promise((resolve, reject) => {
    if (img.complete && img.naturalWidth) return resolve();
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', reject, { once: true });
  }));
  assert.equal(await page.locator('.cabinet-record-book').isVisible(), false);
  await mkdir('tests/artifacts', { recursive: true });
  await page.screenshot({ path: 'tests/artifacts/cabinet-potion-desktop.png', fullPage: true });
  await page.locator('#detailRecipe').click();
  assert.equal(await page.locator('#cabinetScreen').getAttribute('data-cabinet-view'), 'recipe');
  assert.equal(await page.locator('#potionCabinet').isVisible(), false);
  const [bottle, book] = await Promise.all([page.locator('.detail-bottle-stage').boundingBox(), page.locator('.cabinet-record-book').boundingBox()]);
  assert.ok(bottle.x + bottle.width < book.x, 'bottle is left of the record book');
  await page.locator('#detailNext').click();
  assert.equal(await page.locator('#recordBookTitle').textContent(), 'Second potion');
  assert.equal(await page.locator('#detailEffect').textContent(), 'Second effect');
  await page.locator('#detailEdit').click();
  assert.equal(await page.locator('#detailTitleInput').count(), 0);
  await page.locator('#detailEffectInput').fill('Edited effect');
  await page.locator('#detailSave').click();
  await page.waitForFunction(() => document.getElementById('recordBookEffect').textContent === 'Edited effect');
  assert.equal(await page.locator('#recordBookEffect').textContent(), 'Edited effect');
  await page.locator('#detailFavorite').click();
  await page.waitForFunction(() => document.getElementById('recordBookFavorite').getAttribute('aria-pressed') === 'true');
  assert.equal(await page.locator('#recordBookFavorite').getAttribute('aria-pressed'), 'true');
  await page.locator('#recordBookEdit').click();
  await page.locator('#recordBookTitleInput').fill('Edited title');
  await page.locator('#recordBookSave').click();
  await page.waitForFunction(() => document.getElementById('detailTitle').textContent === 'Edited title');
  assert.equal(await page.locator('#detailTitle').textContent(), 'Edited title');
  await mkdir('tests/artifacts', { recursive: true });
  await page.screenshot({ path: 'tests/artifacts/cabinet-recipe-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 1150, height: 900 });
  const narrowBook = await page.locator('.cabinet-record-book').boundingBox();
  assert.ok(narrowBook.x + narrowBook.width <= 1150, 'record book fits at the desktop breakpoint');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: 'tests/artifacts/cabinet-recipe-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 320, height: 700 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.locator('#closeRecipe').click();
  assert.equal(await page.locator('#cabinetScreen').getAttribute('data-cabinet-view'), 'potion');
  await page.locator('#closeDetail').click();
  assert.equal(await page.locator('#cabinetScreen').getAttribute('data-cabinet-view'), 'calendar');
  const preview = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  preview.on('pageerror', error => errors.push(error.message));
  await preview.goto(`${url}/?preview=cabinet`);
  await preview.locator('#cabinetScreen[data-cabinet-view="potion"]').waitFor();
  assert.equal(await preview.locator('.cabinet-day.has-potions').count(), 1);
  assert.equal(await preview.locator('#detailTitle').textContent(), '달빛의 숨결');
  await preview.screenshot({ path: 'tests/artifacts/cabinet-preview.png', fullPage: true });
  await preview.locator('#detailNext').click();
  assert.equal(await preview.locator('#detailTitle').textContent(), '저녁의 온기');
  await preview.locator('#detailRecipe').click();
  assert.equal(await preview.locator('#recordBookTitle').textContent(), '저녁의 온기');
  assert.deepEqual(errors, []);
  console.log('Cabinet potion and recipe flow passed.');
} finally {
  await browser?.close();
  vite.kill();
}
