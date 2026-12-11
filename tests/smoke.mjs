import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const port = 5198;
const url = `http://127.0.0.1:${port}`;
const edge = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    if (vite.exitCode !== null) throw new Error('Vite server ended before browser test');
    try { if ((await fetch(url)).ok) return; } catch { /* still starting */ }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('Vite server did not start');
}

try {
  await waitForServer();
  browser = await chromium.launch({ executablePath: edge, headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  page.on('dialog', dialog => dialog.accept());
  const errors = [];
  const loadedArt = new Set();
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfinished', request => { if (request.url().includes('/candlelit/')) loadedArt.add(request.url().split('/').at(-1)); });
  await page.goto(url);
  await page.locator('#registrationScreen').waitFor({ state: 'visible' });
  await page.waitForLoadState('networkidle');
  await mkdir('tests/artifacts', { recursive: true });
  const registrationBox = await page.locator('.registration-content').boundingBox();
  assert.ok(registrationBox.x >= 0 && registrationBox.x + registrationBox.width <= 390);
  await page.screenshot({ path: 'tests/artifacts/registration.png', fullPage: true });
  for (const deferred of ['desk.webp', 'workshop.webp', 'cabinet.webp', 'book-left.webp', 'book-right.webp']) {
    assert.equal(loadedArt.has(deferred), false, `${deferred} loaded before its screen`);
  }
  await page.locator('#workshopName').fill('달빛 공방');
  await page.locator('input[name="workshopTheme"][value="summer"]').check();
  await page.locator('#enterWorkshopButton').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  assert.match(await page.locator('#workshopWelcome').textContent(), /달빛 공방/);
  assert.equal(await page.locator('#homeScreen').getAttribute('data-theme'), 'summer');
  const cabinetLink = await page.locator('#viewCabinetButton').boundingBox();
  const journalLink = await page.locator('#startButton').boundingBox();
  const mailboxLink = await page.locator('#mailboxButton').boundingBox();
  assert.ok(cabinetLink.x < journalLink.x && mailboxLink.x > journalLink.x);
  assert.ok(journalLink.y > cabinetLink.y && journalLink.y > mailboxLink.y);
  assert.equal(await page.locator('#mailboxButton').isEnabled(), true);
  await page.locator('#viewCabinetButton').click();
  await page.locator('#cabinetScreen').waitFor({ state: 'visible' });
  await page.locator('#cabinetHomeButton').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  await page.locator('#mailboxButton').click();
  await page.locator('#mailboxScreen').waitFor({ state: 'visible' });
  assert.match(await page.locator('#mailboxNotice').textContent(), /체험 중/);
  assert.match(await page.locator('#incomingOrders').textContent(), /샘플 손님/);
  for (const asset of ['note-square.webp', 'note-tall.webp']) {
    assert.equal((await page.request.get(`${url}/candlelit/${asset}`)).ok(), true, `${asset} is available`);
  }
  await page.screenshot({ path: 'tests/artifacts/mailbox.png', fullPage: true });
  await page.locator('#mailboxHomeButton').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  for (const selector of ['#viewCabinetButton img', '#startButton img']) {
    assert.equal(await page.locator(selector).evaluate(img => img.complete && img.naturalWidth > 0), true, `${selector} image loaded`);
  }
  await page.waitForLoadState('networkidle');
  assert.equal(loadedArt.has('workshop.webp'), true);
  await page.getByRole('button', { name: '계정', exact: true }).click();
  const dialog = page.locator('#accountDialog');
  await dialog.waitFor({ state: 'visible' });
  const dialogBox = await dialog.boundingBox();
  assert.ok(dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= 390);
  await page.getByRole('button', { name: '닫기' }).click();
  await page.screenshot({ path: 'tests/artifacts/home.png', fullPage: true });

  await page.locator('#startButton').click();
  await page.locator('#bookNext').click();
  await page.locator('#bookNext').click();
  assert.match(await page.locator('#entryError').textContent(), /하나 이상/);
  await page.locator('#bookBack').click();
  await page.getByRole('button', { name: '샘플 사진으로 체험하기' }).click();
  await page.locator('#photoPreview').waitFor({ state: 'visible' });
  await page.screenshot({ path: 'tests/artifacts/book.png', fullPage: true });
  await page.locator('#bookNext').click();
  await page.locator('#recordStory').fill('밤하늘을 바라보며 잠깐 쉬어 간 날.');
  await page.locator('input[value="설렘"]').check();
  await page.locator('#recordWeather').selectOption('맑음');
  await page.locator('#recordCompanions').fill('친구');
  await page.locator('#entryKind').selectOption('voice');
  await page.locator('#entryFile').setInputFiles({ name: 'hello.wav', mimeType: 'audio/wav', buffer: Buffer.from('RIFF0000WAVEfmt ') });
  await page.locator('#entryStory').fill('친구의 목소리를 남겼다.');
  await page.locator('#addEntryButton').click();
  await page.locator('#entryKind').selectOption('location');
  await page.locator('#entryLat').fill('37.5665');
  await page.locator('#entryLon').fill('126.978');
  await page.locator('#entryStory').fill('시청 앞을 걸었다.');
  await page.locator('#addEntryButton').click();
  await page.locator('#entryKind').selectOption('text');
  await page.locator('#entryStory').fill('아무 매체 없이 남긴 한 줄.');
  await page.locator('#addEntryButton').click();
  await page.locator('#entryKind').selectOption('video');
  await page.locator('#entryUrl').fill('https://example.com/video');
  await page.locator('#entryStory').fill('지나가는 풍경 영상.');
  await page.locator('#addEntryButton').click();
  assert.equal(await page.locator('#journalEntryList .record-item-row').count(), 5);
  assert.equal(loadedArt.has('owl-feather.webp'), false, 'ingredient artwork waits for its screen');
  await page.screenshot({ path: 'tests/artifacts/journal-items.png', fullPage: true });
  await page.locator('#bookNext').click();
  assert.deepEqual(await page.locator('#ingredientGrid .ingredient-card').evaluateAll(cards => cards.map(card => card.dataset.ingredient)),
    ['flower', 'berry', 'leaf', 'feather', 'flower']);
  assert.equal((await page.request.get(`${url}/candlelit/owl-feather.webp`)).ok(), true);
  await page.screenshot({ path: 'tests/artifacts/ingredients.png', fullPage: true });
  await page.locator('#prepareButton').click();
  assert.match(await page.locator('#processHeading').textContent(), /달꽃/);
  await page.screenshot({ path: 'tests/artifacts/process.png', fullPage: true });
  await page.locator('#processAction').click();
  await page.locator('#processNext').click();
  assert.match(await page.locator('#processHeading').textContent(), /밤그늘 열매/);
  for (let i = 0; i < 3; i++) await page.locator('#processPad').tap();
  assert.equal(await page.locator('#processNext').isEnabled(), true);
  await page.locator('#processNext').click();
  assert.match(await page.locator('#processHeading').textContent(), /은빛 잎/);
  for (let i = 0; i < 3; i++) await page.locator('#processAction').click();
  assert.equal(await page.locator('#processNext').isEnabled(), true);
  await page.locator('#processNext').click();
  assert.match(await page.locator('#processHeading').textContent(), /올빼미 깃털/);
  for (let i = 0; i < 3; i++) await page.locator('#processAction').click();
  await page.locator('#processNext').click();
  assert.match(await page.locator('#processHeading').textContent(), /달꽃/);
  await page.locator('#processAction').click();
  await page.locator('#processNext').click();
  await page.screenshot({ path: 'tests/artifacts/brew.png', fullPage: true });
  const stir = await page.locator('#stirPad').boundingBox();
  const cx = stir.x + stir.width / 2;
  const cy = stir.y + stir.height / 2;
  const radius = Math.min(stir.width, stir.height) * .33;
  await page.mouse.move(cx + radius, cy);
  await page.mouse.down();
  for (let i = 1; i <= 36; i++) {
    const angle = i / 36 * Math.PI * 2.3;
    await page.mouse.move(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
  }
  await page.mouse.up();
  assert.equal(await page.locator('#finishButton').isEnabled(), true);
  await page.locator('#finishButton').click();
  await page.screenshot({ path: 'tests/artifacts/result.png', fullPage: true });
  await page.locator('#potionTitle').fill('달빛의 숨결');
  await page.locator('#potionEffect').fill('잠시 쉬어 갈 용기를 건네요.');
  await page.locator('#savePotion').click();
  await page.locator('.cabinet-item').first().waitFor();
  await page.screenshot({ path: 'tests/artifacts/cabinet.png', fullPage: true });
  await page.locator('#cabinetHomeButton').click();
  await page.locator('#mailboxButton').click();
  await page.getByRole('button', { name: '포션 보내기' }).click();
  await page.locator('#deliveryPanel').waitFor({ state: 'visible' });
  assert.match(await page.locator('#deliveryPotion').textContent(), /달빛의 숨결/);
  assert.equal(await page.locator('#sendDeliveryButton').isDisabled(), true);
  await page.locator('#mailboxHomeButton').click();
  await page.locator('#viewCabinetButton').click();
  await page.locator('.cabinet-item').first().waitFor();
  await page.locator('.cabinet-item').first().click();
  await page.locator('#detailEntries img').first().waitFor({ state: 'visible' });
  assert.match(await page.locator('#detailEntries').textContent(), /밤하늘/);
  assert.match(await page.locator('#detailEntries').textContent(), /올빼미 깃털/);
  assert.equal(await page.locator('#detailEntries audio').count(), 1);
  await page.reload();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#registrationScreen').isVisible(), false);
  await page.locator('#viewCabinetButton').click();
  await page.locator('.cabinet-item').first().waitFor();
  await page.locator('.cabinet-item').first().click();
  assert.equal(await page.locator('#detailTitle').textContent(), '달빛의 숨결');
  assert.equal(await page.locator('#detailEntries .detail-entry').count(), 5);
  assert.equal(await page.locator('#detailEntries audio').count(), 1);
  await page.locator('#potionDetail[data-ready="true"]').waitFor();
  await page.locator('#deletePotion').click();
  await page.locator('.cabinet-item').first().waitFor({ state: 'detached' });
  await page.locator('#cabinetEmpty').waitFor({ state: 'visible' });
  await page.locator('#newPotionButton').click();
  await page.locator('#bookNext').click();
  await page.locator('#recordStory').fill('사진 없는 글 한 편');
  await page.locator('#bookNext').click();
  assert.deepEqual(await page.locator('#ingredientGrid .ingredient-card').evaluateAll(cards => cards.map(card => card.dataset.ingredient)), ['feather']);
  await page.locator('#prepareButton').click();
  for (let i = 0; i < 3; i++) await page.locator('#processAction').click();
  await page.locator('#processNext').click();
  await page.locator('#stirButton').click();
  await page.locator('#finishButton').click();
  await page.locator('#savePotion').click();
  await page.locator('.cabinet-item').first().waitFor();
  await page.reload();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  await page.locator('#viewCabinetButton').click();
  await page.locator('.cabinet-item').first().waitFor();
  await page.locator('.cabinet-item').first().click();
  assert.match(await page.locator('#detailEntries').textContent(), /사진 없는 글 한 편/);
  await page.locator('#deletePotion').click();
  await page.locator('#cabinetEmpty').waitFor({ state: 'visible' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('#homeNav').click();
  await page.locator('#homeScreen').waitFor({ state: 'visible' });
  await page.locator('#toast').waitFor({ state: 'hidden' });
  await page.screenshot({ path: 'tests/artifacts/home-desktop.png', fullPage: true });
  assert.deepEqual(errors, []);
  console.log('Mobile browser flow passed: media entries → automatic ingredients → brew → save → reread → text-only record');
} finally {
  await browser?.close();
  vite.kill();
}
