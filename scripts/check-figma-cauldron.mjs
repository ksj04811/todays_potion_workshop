import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const port = 5200;
const url = `http://127.0.0.1:${port}`;
const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
vite.stderr.on('data', chunk => process.stderr.write(chunk));
let browser;

async function drag(page, start, end) {
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 });
  await page.mouse.up();
}

try {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (vite.exitCode !== null) throw new Error('Vite server ended before browser check');
    try { if ((await fetch(url)).ok) break; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 200));
    if (attempt === 49) throw new Error('Vite server did not start');
  }
  browser = await chromium.launch({ executablePath: edge, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.locator('#workshopName').fill('가마솥 점검 공방');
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
  await page.locator('#prepareButton').click();
  await page.locator('#processScreen.process-figma-mounted').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#processHeading').textContent(), '가마솥에 재료 넣기');
  assert.match(await page.locator('#processScreen .scene-intro').textContent(), /오른쪽의 재료를 가마솥 안으로 끌어 넣으세요/);
  assert.equal(await page.locator('#processStatus').count(), 0, 'no bottom instruction appears');
  assert.equal(await page.locator('#processCards .process-card').count(), 2);
  assert.equal(await page.locator('#processPrevious').isVisible(), false);
  assert.equal(await page.locator('#processNext').isVisible(), true);
  const desktopPanelBefore = await page.locator('#processPanel').boundingBox();
  await page.locator('#processNext').click();
  assert.equal(await page.locator('#processPrevious').isVisible(), true);
  await page.locator('#processPrevious').click();
  assert.equal(await page.locator('#processPrevious').isVisible(), false);
  await mkdir('tests/artifacts', { recursive: true });
  await page.screenshot({ path: 'tests/artifacts/cauldron-ingredients-desktop.png', fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'mobile layout does not overflow horizontally');
  await page.screenshot({ path: 'tests/artifacts/cauldron-ingredients-mobile-start.png', fullPage: true });
  const panelBefore = await page.locator('#processPanel').boundingBox();
  const image = await page.locator('#processCards .process-card-image').first().boundingBox();
  const water = await page.locator('#processWater').boundingBox();
  const badDrop = { x: 0, y: 0, width: 20, height: 20 };
  await page.mouse.move(image.x + image.width / 2, image.y + image.height / 2);
  await page.mouse.down();
  assert.equal(await page.locator('#processCards .process-card-name').first().isVisible(), true, 'paper and name stay in place while only the art moves');
  assert.equal(await page.locator('.process-drag-image').count(), 1);
  await page.mouse.move(badDrop.x + badDrop.width / 2, badDrop.y + badDrop.height / 2, { steps: 12 });
  await page.mouse.up();
  assert.equal(await page.locator('#processCount').textContent(), '0 / 5 재료 넣음');
  assert.equal(await page.locator('#processCards .process-card-image').first().evaluate(node => node.classList.contains('is-dragging')), false);
  assert.equal(await page.locator('.process-drag-image').count(), 0);
  await page.mouse.move(image.x + image.width / 2, image.y + image.height / 2);
  await page.mouse.down();
  await page.mouse.move(water.x + water.width / 2, water.y + water.height / 2, { steps: 12 });
  assert.equal(await page.locator('#processCauldron').evaluate(node => node.classList.contains('is-target')), true, 'water highlights while dragging');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#processWater').evaluate(node => getComputedStyle(node).boxShadow), 'none', 'water target has no border');
  assert.match(await page.locator('#processLiquid').evaluate(node => getComputedStyle(node).filter), /brightness/, 'water color changes on target');
  await page.screenshot({ path: 'tests/artifacts/cauldron-ingredients-target.png', fullPage: true });
  await page.mouse.up();
  assert.equal(await page.locator('#processCards .process-card').first().evaluate(node => node.classList.contains('is-consumed')), true);
  await page.waitForFunction(() => document.getElementById('processCount').textContent === '1 / 5 재료 넣음');
  let twoCardX;
  for (let count = 2; count <= 5; count++) {
    await page.locator('#processCards .process-card-image').first().press('Enter');
    await page.waitForFunction(expected => document.getElementById('processCount').textContent.startsWith(`${expected} /`), count);
    if (count === 3) twoCardX = (await page.locator('#processCards .process-card').first().boundingBox()).x;
    if (count === 4) {
      const oneCardX = (await page.locator('#processCards .process-card').first().boundingBox()).x;
      assert.ok(Math.abs(oneCardX - twoCardX) < 1, 'one remaining card keeps the two-card left edge');
    }
  }
  assert.equal(await page.locator('#processBoil').isVisible(), true);
  const panelAfter = await page.locator('#processPanel').boundingBox();
  for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(panelAfter[key] - panelBefore[key]) < 1, `mobile panel ${key} stays fixed when boil appears`);
  const boilButton = await page.locator('#processBoil').boundingBox();
  assert.ok(boilButton.y >= panelAfter.y + panelAfter.height, 'boil button appears below the panel');
  await page.screenshot({ path: 'tests/artifacts/cauldron-ingredients-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  const desktopPanelAfter = await page.locator('#processPanel').boundingBox();
  for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(desktopPanelAfter[key] - desktopPanelBefore[key]) < 1, `desktop panel ${key} stays fixed when boil appears`);
  await page.locator('#processBoil').click();
  await page.locator('#brewScreen').waitFor({ state: 'visible' });
  assert.deepEqual(errors, []);
  console.log('Cauldron ingredient screen: layout, carousel, invalid drop, water drop, fade, and boil transition verified.');
} finally {
  await browser?.close();
  vite.kill();
}
