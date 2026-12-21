import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const port = 5199;
const url = `http://127.0.0.1:${port}`;
const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    if (vite.exitCode !== null) throw new Error('Vite server ended before result test');
    try { if ((await fetch(url)).ok) return; } catch { /* still starting */ }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('Vite server did not start');
}

try {
  await waitForServer();
  browser = await chromium.launch({ executablePath: edge, headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.locator('#registrationScreen').waitFor({ state: 'visible' });
  await page.locator('#workshopName').fill('달빛 공방');
  await page.locator('input[name="workshopTheme"][value="summer"]').check();
  await page.locator('#enterWorkshopButton').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  await page.locator('#startButton').click();
  await page.locator('#journalScreen').waitFor({ state: 'visible' });
  await page.locator('#bookNext').click();
  await page.locator('#recordStory').fill('오늘의 조용한 순간을 기록했다.');
  await page.locator('#finishJournalButton').click();
  await page.locator('#ingredientsScreen').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#ingredientGrid .ingredient-card').count(), 1);
  await page.locator('#prepareButton').click();
  await page.locator('#processScreen').waitFor({ state: 'visible' });
  await page.locator('.process-card-image').first().focus();
  await page.keyboard.press('Enter');
  await page.locator('#processBoil').waitFor({ state: 'visible' });
  await page.locator('#processBoil').click();
  await page.locator('#brewScreen').waitFor({ state: 'visible' });
  await page.locator('#stirPad').focus();
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
  await page.locator('#finishButton').waitFor({ state: 'visible' });
  await page.locator('#finishButton').click();
  await page.locator('#resultScreen').waitFor({ state: 'visible' });

  assert.equal(await page.locator('#homeNav').isVisible(), false);
  assert.equal(await page.locator('#accountButton').isVisible(), false);
  assert.equal((await page.locator('#savePotion').textContent()).trim(), '공방으로');
  assert.equal(await page.locator('#resultBottle .bottle-base').evaluate(img => img.complete && img.naturalWidth > 0), true);
  assert.equal(await page.locator('#savePotion img').evaluate(img => img.complete && img.naturalWidth > 0), true);
  assert.match(await page.locator('#resultScreen').evaluate(section => getComputedStyle(section).backgroundImage), /workshop\.webp/);
  await mkdir('tests/artifacts', { recursive: true });
  await page.screenshot({ path: 'tests/artifacts/result-updated-mobile.png', fullPage: true });
  const mobileBottle = await page.locator('.result-bottle-stage').boundingBox();
  const mobilePaper = await page.locator('.result-paper').boundingBox();
  const mobileAction = await page.locator('#savePotion').boundingBox();
  assert.ok(mobileBottle.y + mobileBottle.height <= mobilePaper.y);
  assert.ok(mobilePaper.y + mobilePaper.height < mobileAction.y);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);

  await page.setViewportSize({ width: 320, height: 700 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: 'tests/artifacts/result-updated-narrow.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  const desktopBottle = await page.locator('.result-bottle-stage').boundingBox();
  const desktopPaper = await page.locator('.result-paper').boundingBox();
  const desktopAction = await page.locator('#savePotion').boundingBox();
  assert.ok(desktopBottle.x + desktopBottle.width < desktopPaper.x);
  assert.ok(Math.abs(desktopBottle.width - desktopPaper.width) < 1);
  assert.ok(Math.abs((desktopBottle.x + desktopPaper.x + desktopPaper.width) / 2 - 720) < 1);
  assert.ok(desktopAction.y > desktopPaper.y + desktopPaper.height);
  assert.ok(Math.abs(desktopAction.x + desktopAction.width / 2 - 720) < 1);
  await page.screenshot({ path: 'tests/artifacts/result-updated-desktop.png', fullPage: true });

  await page.locator('#potionTitle').fill('');
  await page.locator('#savePotion').click();
  assert.match(await page.locator('#saveError').textContent(), /이름과 효과/);
  assert.equal(await page.locator('#resultScreen').isVisible(), true);
  await page.locator('#potionTitle').fill('달빛의 숨결');
  await page.locator('#potionEffect').fill('잠시 쉬어 갈 용기를 건네요.');
  await page.locator('#savePotion').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  await page.locator('#viewCabinetButton').click();
  await page.locator('.cabinet-day.has-potions').first().waitFor();
  await page.locator('.cabinet-day.has-potions').first().click();
  assert.equal(await page.locator('#detailTitle').textContent(), '달빛의 숨결');
  assert.deepEqual(errors, []);
  console.log('Result screen layout and save flow passed.');
} finally {
  await browser?.close();
  vite.kill();
}
