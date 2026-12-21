import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const port = 5202;
const url = `http://127.0.0.1:${port}`;
const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
const browsers = [];

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (vite.exitCode !== null) throw new Error('미리보기 서버를 시작하지 못했습니다.');
    try { if ((await fetch(url)).ok) return; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('미리보기 서버에 연결하지 못했습니다.');
}

async function openPreview(viewport, mobile) {
  const browser = await chromium.launch({ executablePath: edge, headless: false });
  browsers.push(browser);
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  await page.goto(url);
  await page.locator('#workshopName').fill('미리보기 공방');
  await page.locator('#enterWorkshopButton').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  await page.evaluate(async () => {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const request = indexedDB.open('todays-potion-workshop-demo', 1);
    const db = await new Promise((resolve, reject) => {
      request.onupgradeneeded = () => request.result.createObjectStore('potions', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const records = [
      { title: '달빛의 숨결', effect: '잠시 쉬어 갈 용기를 건네요.', palette: ['#8a78ac', '#c2a5be', '#8daea1'] },
      { title: '작은 별빛', effect: '오늘의 반짝임을 오래 간직해요.', palette: ['#b78e54', '#e5c88d', '#9fa9b9'] },
    ];
    const transaction = db.transaction('potions', 'readwrite');
    for (const [index, potion] of records.entries()) {
      transaction.objectStore('potions').put({
        ...potion,
        id: crypto.randomUUID(), owner_id: 'local-demo',
        created_at: new Date(Date.now() + index * 1000).toISOString(),
        record_date: date, record_time: '20:00', emotion: '기쁨',
        story: '', ingredients: {}, record_items: [], is_favorite: false,
        appearance: { bottle: '01-round', stopper: '01-joy', palette: potion.palette },
      });
    }
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });
  await page.locator('#viewCabinetButton').click();
  await page.locator('.cabinet-day.has-potions').first().waitFor();
  await page.locator('.cabinet-day.has-potions').first().click();
  await page.locator('#detailTitle').filter({ hasText: '달빛의 숨결' }).waitFor();
  await page.bringToFront();
  return page;
}

try {
  await waitForServer();
  const desktop = await openPreview({ width: 1440, height: 900 }, false);
  const mobile = await openPreview({ width: 390, height: 844 }, true);
  console.log(`LIVE_CABINET_READY desktop=${desktop.url()} mobile=${mobile.url()}`);
  await Promise.all(browsers.map(browser => browser.isConnected()
    ? new Promise(resolve => browser.once('disconnected', resolve)) : Promise.resolve()));
} finally {
  await Promise.all(browsers.map(browser => browser.close().catch(() => {})));
  vite.kill();
}
