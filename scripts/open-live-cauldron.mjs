import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const port = 5201;
const url = `http://127.0.0.1:${port}`;
const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;

try {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (vite.exitCode !== null) throw new Error('미리보기 서버를 시작하지 못했습니다.');
    try { if ((await fetch(url)).ok) break; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 200));
    if (attempt === 49) throw new Error('미리보기 서버에 연결하지 못했습니다.');
  }

  browser = await chromium.launch({ executablePath: edge, headless: false });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(url);
  await page.locator('#workshopName').fill('미리보기 공방');
  await page.locator('#enterWorkshopButton').click();
  await page.locator('#startButton').click();
  await page.locator('#recordStory').fill('오늘 본 풍경');
  await page.locator('#bookNext').click();
  await page.locator('#recordStory').fill('오늘 남긴 마음');
  await page.locator('#finishJournalButton').click();
  await page.locator('#prepareButton').click();
  await page.locator('#processScreen.process-figma-mounted').waitFor({ state: 'visible' });
  await page.bringToFront();
  console.log(`LIVE_PREVIEW_READY ${url}`);
  await new Promise(resolve => browser.once('disconnected', resolve));
} finally {
  await browser?.close();
  vite.kill();
}
