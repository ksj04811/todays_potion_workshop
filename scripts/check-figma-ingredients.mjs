import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const port = 5199;
const url = `http://127.0.0.1:${port}`;
const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
vite.stderr.on('data', chunk => process.stderr.write(chunk));
let browser;

try {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (vite.exitCode !== null) throw new Error('Vite server ended before browser check');
    try { if ((await fetch(url)).ok) break; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 200));
    if (attempt === 49) throw new Error('Vite server did not start');
  }
  browser = await chromium.launch({ executablePath: edge, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.locator('#workshopName').fill('재료 점검 공방');
  await page.locator('#enterWorkshopButton').click();
  await page.locator('#startButton').click();
  for (let index = 0; index < 5; index++) {
    await page.locator('#recordStory').fill(`임시 기록 ${index + 1}`);
    if (index === 0) {
      await page.locator('#recordWeather').selectOption('비');
      await page.locator('#recordCompanions').fill('친구');
    }
    if (index < 4) await page.locator('#bookNext').click();
  }
  await page.locator('#finishJournalButton').click();
  await page.locator('#ingredientsScreen').waitFor({ state: 'visible' });
  await page.locator('#ingredientsScreen.figma-ingredients-mounted').waitFor();
  assert.equal(await page.locator('#homeNav').isVisible(), false);
  assert.equal(await page.locator('#accountButton').isVisible(), false);
  for (const id of ['ingredientsBack', 'prepareButton']) {
    const button = page.locator(`#${id}`);
    assert.equal(await button.evaluate(element => element.classList.contains('borderless-button')), true);
    assert.match(await button.evaluate(element => getComputedStyle(element, '::before').borderImageSource), /btn-slate-borderless\.webp/);
  }
  assert.equal(await page.locator('#ingredientGrid .ingredient-card').count(), 5);
  assert.deepEqual(await page.locator('#ingredientGrid .ingredient-card').evaluateAll(cards => cards.map(card => card.dataset.ingredient)),
    ['spiderSilk', 'mandrake', 'dragonScale', 'lavender', 'moonstone']);
  assert.equal(await page.locator('#ingredientGrid .ingredient-card[data-ingredient="mandrake"] .ingredient-criterion').textContent(),
    '혼자만의 시간이 아닌, 누군가의 온기를 기록에 담을 때');
  assert.deepEqual(await page.locator('#ingredientGrid .ingredient-row').evaluateAll(rows => rows.map(row => row.children.length)), [3, 2]);
  assert.equal(await page.locator('#ingredientCatalogButton').count(), 0);
  const grid = await page.locator('#ingredientGrid').boundingBox();
  assert.ok(Math.abs(grid.x + grid.width / 2 - 720) < 2, 'five-card group is centered');
  const title = await page.locator('#ingredientsHeading').boundingBox();
  const firstCard = await page.locator('#ingredientGrid .ingredient-card').first().boundingBox();
  assert.ok(firstCard.y - title.y - title.height >= 28, 'title has breathing room above cards');
  const frame = await page.locator('#ingredientGrid .ingredient-art-frame').first().boundingBox();
  const art = await page.locator('#ingredientGrid .ingredient-art-frame img').first().boundingBox();
  assert.ok(art.width < frame.width && art.height < frame.height, 'ingredient art is inset within the card');
  assert.equal(await page.locator('#ingredientGrid .ingredient-art-frame img').first().evaluate(img => img.complete && img.naturalWidth > 0), true);
  await mkdir('tests/artifacts', { recursive: true });
  await page.screenshot({ path: 'tests/artifacts/ingredients-figma-five.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'mobile ingredient cards fit the viewport');
  await page.screenshot({ path: 'tests/artifacts/ingredients-figma-five-mobile.png', fullPage: true });
  assert.equal(await page.locator('#ingredientGrid .ingredient-card').evaluateAll(cards => cards.every(card => {
    const cardBottom = card.getBoundingClientRect().bottom;
    return card.querySelector('.ingredient-criterion').getBoundingClientRect().bottom <= cardBottom - 8;
  })), true, 'literary descriptions stay inside mobile cards');
  assert.deepEqual(errors, []);
  console.log('Ingredient screen: top controls hidden, borderless buttons, and five-card layout verified.');
} finally {
  await browser?.close();
  vite.kill();
}
