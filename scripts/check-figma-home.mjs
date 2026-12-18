import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const port = 5199;
const url = `http://127.0.0.1:${port}`;
const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;

try {
  for (let i = 0; i < 50; i++) {
    if (vite.exitCode !== null) throw new Error('Vite server ended before browser check');
    try { if ((await fetch(url)).ok) break; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  browser = await chromium.launch({ executablePath: edge, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.locator('#workshopName').fill('달빛 공방');
  await page.locator('#enterWorkshopButton').click();
  await page.locator('#homeScreen.figma-home-mounted').waitFor({ state: 'visible' });
  await page.waitForLoadState('networkidle');

  const box = selector => page.locator(selector).boundingBox();
  const [scene, cauldron, interior, counter, cabinet, journal] = await Promise.all([
    box('.figma-home-canvas'), box('.figma-home-cauldron'), box('.figma-home-interior'),
    box('.figma-home-counter'), box('#viewCabinetButton'), box('#startButton'),
  ]);
  assert.ok(Math.abs(scene.width - 1440) <= 1 && Math.abs(scene.height - 900) <= 1, 'shader canvas fills the scene');
  assert.ok(Math.abs(cauldron.x - 578.45) <= 2 && Math.abs(cauldron.y - 402.15) <= 2, 'cauldron matches Figma');
  assert.ok(Math.abs(interior.x - cauldron.x) <= 1 && Math.abs(interior.y - cauldron.y) <= 1, 'interior aligns with cauldron');
  assert.ok(Math.abs(counter.y - 677) <= 2, 'counter matches Figma');
  assert.ok(Math.abs(cabinet.x - 84) <= 2 && Math.abs(cabinet.y - 389) <= 2, 'cabinet button matches Figma');
  assert.ok(Math.abs(journal.x - 662) <= 2 && Math.abs(journal.y - 728) <= 2, 'journal button matches Figma');

  for (const image of await page.locator('.figma-home-scene img, #startButton .figma-home-decoration').all()) {
    assert.ok(await image.evaluate(node => node.complete && node.naturalWidth > 0), 'every Figma asset loads');
  }
  assert.deepEqual(errors, [], 'no browser errors');
  await mkdir('tests/artifacts', { recursive: true });
  await page.screenshot({ path: 'tests/artifacts/figma-home-desktop.png' });

  await page.locator('#viewCabinetButton').click();
  await page.locator('#cabinetScreen').waitFor({ state: 'visible' });
  await page.locator('#cabinetHomeButton').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  await page.locator('#startButton').click();
  await page.locator('#journalScreen').waitFor({ state: 'visible' });
  console.log('Figma workshop desktop check passed');
} finally {
  await browser?.close();
  vite.kill();
}
