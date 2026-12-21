import fs from 'node:fs/promises';
import path from 'node:path';
import AdmZip from 'adm-zip';
import sharp from 'sharp';

const archivePath = path.resolve('assets/Candlelit-Grimoire-Apothecary-UI-Kit.zip');
const outputDir = path.resolve('web/public/candlelit');
const prefix = 'Candlelit-Grimoire-Witch-Apothecary-Potion-Craft-UI-Kit/Sprites/';
const archive = new AdmZip(archivePath);
const potionHeroSourceDir = path.resolve('assets/candlelit-source/potion-hero');
const mockupSourceDir = path.resolve('assets/candlelit-source/figma-mockup');
const importedAssetDir = path.resolve('assets/assets');
const figmaHomeSourceDir = path.resolve('assets/candlelit-source/figma-home');
const figmaHomeOutputDir = path.resolve('web/public/figma-home');
const figmaBrewSourceDir = path.resolve('assets/candlelit-source/figma-brew');
const figmaBrewOutputDir = path.resolve('web/public/figma-brew');
const figmaButtonStatesPath = path.resolve('config/figma-button-states.json');
const figmaButtonStates = JSON.parse(await fs.readFile(figmaButtonStatesPath, 'utf8'));
const potionHeroSources = {
  base: path.join(potionHeroSourceDir, 'potion-hero-base.png'),
  neutralGlass: path.join(potionHeroSourceDir, 'potion-hero-neutral-glass.svg'),
  liquidMask: path.join(potionHeroSourceDir, 'potion-hero-liquid-mask.svg'),
  highlight: path.join(potionHeroSourceDir, 'potion-hero-highlight.svg'),
};

function source(name) {
  const entry = archive.getEntry(prefix + name);
  if (!entry) throw new Error(`Candlelit 파일이 없습니다: ${name}`);
  return entry.getData();
}

async function writeWebp(name, sourceName, width, quality = 78, height) {
  const target = path.join(outputDir, name);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const input = sourceName.startsWith('figma:')
    ? await fs.readFile(path.join(potionHeroSourceDir, sourceName.slice(6)))
    : sourceName.startsWith('figma-button:')
    ? await fs.readFile(path.resolve(figmaButtonStates.source))
    : sourceName.startsWith('mockup:')
    ? await fs.readFile(path.join(mockupSourceDir, sourceName.slice(7)))
    : sourceName.startsWith('asset:')
    ? await fs.readFile(path.join(importedAssetDir, sourceName.slice(6)))
    : source(sourceName);
  const image = sharp(input);
  if (height) image.resize(width, height, { fit: 'fill' });
  else image.resize({ width, withoutEnlargement: true });
  await image.webp({ quality, effort: 6 }).toFile(target);
  const stat = await fs.stat(target);
  console.log(`${name}\t${Math.round(stat.size / 1024)} KiB`);
}

const assets = [
  ['front.webp', 'bg/bg_front.png', 1280, 76],
  ['desk.webp', 'bg/bg_desk.png', 1280, 74],
  ['workshop.webp', 'bg/bg_workshop.png', 1280, 74],
  ['shop.webp', 'bg/bg_shop.png', 1280, 74],
  ['counter.webp', 'art/counter.png', 1280, 80],
  ['cauldron.webp', 'art/cauldron_body.png', 520, 84],
  ['cauldron-glow.webp', 'art/cauldron_glow.png', 580, 78],
  ['steam.webp', 'art/steam.png', 220, 76],
  ['potion-hero.webp', 'figma:potion-hero-base.png', 330, 86],
  ['cabinet.webp', 'art/cabinet.png', 840, 80],
  ['cabinet-parchment.webp', 'asset:parchment.webp', 840, 82],
  ['cabinet-candle.webp', 'art/candle_stub.png', 248, 84],
  ['cabinet-star-gold.webp', 'controls/star.png', 80, 88],
  ['cabinet-star-silver.webp', 'controls/star_empty.png', 80, 88],
  ['nightshade.webp', 'icons_xl/ing_nightshade.png', 240, 84],
  ['sage.webp', 'icons_xl/ing_sage.png', 240, 84],
  ['moonpetal.webp', 'icons_xl/ing_moonpetal.png', 240, 84],
  ['owl-feather.webp', 'icons_xl/ing_owl_feather.png', 240, 84],
  ['lavender.webp', 'icons_xl/ing_lavender.png', 240, 84],
  ['wolfsbane.webp', 'icons_xl/ing_wolfsbane.png', 240, 84],
  ['mandrake.webp', 'icons_xl/ing_mandrake.png', 240, 84],
  ['amber.webp', 'icons_xl/ing_amber.png', 240, 84],
  ['moonstone.webp', 'icons_xl/ing_moonstone.png', 240, 84],
  ['phoenix-ash.webp', 'icons_xl/ing_phoenix_ash.png', 240, 84],
  ['spider-silk.webp', 'icons_xl/ing_spider_silk.png', 240, 84],
  ['dragon-scale.webp', 'icons_xl/ing_dragon_scale.png', 240, 84],
  ['bat-wing.webp', 'icons_xl/ing_bat_wing.png', 240, 84],
  ['snail-shell.webp', 'icons_xl/ing_snail_shell.png', 240, 84],
  ['toad-eye.webp', 'icons_xl/ing_toad_eye.png', 240, 84],
  ['toadstool.webp', 'icons_xl/ing_toadstool.png', 240, 84],
  ['pot-strength.webp', 'icons_xl/pot_strength.png', 120, 84],
  ['envelope.webp', 'decos/envelope.png', 120, 84],
  [figmaButtonStates.output, 'figma-button:btn-slate-light.png', 182, 88, 53],
  ['panel-paper.webp', 'panels/panel_paper.png', 220, 86],
  ['note-square.webp', 'decos/note_square.png', 480, 84],
  ['note-tall.webp', 'decos/note_tall.png', 420, 84],
  ['slot.webp', 'controls/slot_disc_empty.png', 160, 84],
  ['ic-glass.webp', 'icons/ic_glass.png', 96, 84],
  ['ic-recipes.webp', 'icons/ic_recipes.png', 96, 84],
  ['google-signin.webp', 'mockup:google-signin.png', 180, 92],
];

const mockupSvgExports = ['snow-far.svg', 'snow-mid.svg', 'snow-near.svg'];
const figmaHomeSvgExports = [
  'cauldron-interior.svg', 'journal-fog.svg', 'journal-amber.svg',
  'journal-ripple-outer.svg', 'journal-ripple-inner.svg',
  ...Array.from({ length: 9 }, (_, index) => `journal-spark-${String(index + 1).padStart(2, '0')}.svg`),
];

function sliceBorder(name) {
  const border = JSON.parse(source(name).toString('utf8')).border;
  if (!Array.isArray(border) || border.length !== 4 || border.some(value => !Number.isFinite(value))) {
    throw new Error(`잘못된 9-slice JSON: ${name}`);
  }
  return border;
}

function sliceRule([left, top, right, bottom]) {
  return `${top} ${right} ${bottom} ${left} fill`;
}

function buildSlicesCss() {
  const paper = sliceBorder('panels/panel_paper.slice.json');
  const [left, top, right, bottom] = figmaButtonStates.border;
  const target = `.${figmaButtonStates.className}`;
  const stateCss = Object.entries(figmaButtonStates.states).map(([state, values]) => {
    const selector = state === 'default' ? target : state === 'hover' ? `${target}:hover:not(:disabled)` : state === 'pressed' ? `${target}:active:not(:disabled)` : `${target}:disabled`;
    return `${selector}{filter:brightness(${values.brightness});transform:translateY(${values.offsetY}px);box-shadow:none}\n${selector}::before{filter:${values.glow}}`;
  }).join('\n');
  return `/* Candlelit *.slice.json 값에서 생성. 순서: left, top, right, bottom. */\n`
    + `${target}{position:relative;isolation:isolate;background:none!important;opacity:1;box-shadow:none}\n`
    + `${target}::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;border-style:solid;border-width:${top}px ${right}px ${bottom}px ${left}px;border-image-source:url('/candlelit/${figmaButtonStates.output}');border-image-slice:${top} ${right} ${bottom} ${left} fill;border-image-width:1}\n`
    + `${stateCss}\n`
    + `.ingredient-card,.process-card,.result-paper,.app-dialog{position:relative;isolation:isolate;background-image:none!important;background-color:transparent!important}\n`
    + `.ingredient-card::before,.process-card::before,.result-paper::before,.app-dialog::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;border-style:solid;border-width:30px;border-image-source:url('/candlelit/panel-paper.webp');border-image-slice:${sliceRule(paper)};border-image-width:1}\n`;
}

const potionHeroSvgExports = [
  ['potion-hero-neutral-glass.svg', potionHeroSources.neutralGlass, 'guide'],
  ['potion-hero-liquid-mask.svg', potionHeroSources.liquidMask, 'mask'],
  ['potion-hero-highlight.svg', potionHeroSources.highlight, 'guide'],
];

function removeGuideStroke(svg) {
  return svg
    .replace(/\s+stroke-width="[^"]*"/g, '')
    .replace(/\s+stroke-linejoin="[^"]*"/g, '')
    .replace(/\s+stroke-opacity="[^"]*"/g, '')
    .replace(/\s+stroke="[^"]*"/g, '');
}

function runtimeSvg(svg, kind) {
  const clean = removeGuideStroke(svg);
  if (kind !== 'mask') return clean;
  return clean.replace(/<path\b([^>]*?)(\/>)/g, (pathTag, attributes) => {
    if (/\sfill="/.test(attributes)) return pathTag;
    return `<path${attributes} fill="white"/>`;
  });
}

const sourceStats = await Promise.all([
  archivePath,
  path.resolve('scripts/build-assets.mjs'),
  figmaButtonStatesPath,
  path.resolve(figmaButtonStates.source),
  path.join(importedAssetDir, 'parchment.webp'),
  ...Object.values(potionHeroSources),
  ...['google-signin.png', ...mockupSvgExports].map(name => path.join(mockupSourceDir, name)),
].map(file => fs.stat(file)));
const sourceTime = Math.max(...sourceStats.map(stat => stat.mtimeMs));
await fs.rm(path.join(outputDir, 'cursor-light.svg'), { force: true });
for (const name of ['btn-slate.webp', 'btn-slate-hover.webp', 'btn-slate-pressed.webp', 'btn-slate-disabled.webp', 'ic-close-cream.webp']) {
  await fs.rm(path.join(outputDir, name), { force: true });
}
await fs.mkdir(figmaHomeOutputDir, { recursive: true });
for (const name of figmaHomeSvgExports) {
  await fs.copyFile(path.join(figmaHomeSourceDir, name), path.join(figmaHomeOutputDir, name));
}
await fs.mkdir(figmaBrewOutputDir, { recursive: true });
await fs.copyFile(path.join(figmaBrewSourceDir, 'cauldron-liquid.svg'), path.join(figmaBrewOutputDir, 'cauldron-liquid.svg'));
const expected = [
  ...assets.map(([name]) => name),
  ...potionHeroSvgExports.map(([name]) => name),
  ...mockupSvgExports,
  'slices.css',
  'book-left.webp',
  'book-right.webp',
  'cauldron-liquid-mask.webp',
  'cauldron-focus-ring.webp',
];
const cached = await Promise.all(expected.map(async name => {
  try { return (await fs.stat(path.join(outputDir, name))).mtimeMs >= sourceTime; }
  catch { return false; }
}));
if (cached.every(Boolean)) {
  console.log(`Candlelit 최적화 이미지 ${expected.length}개 재사용`);
  process.exit(0);
}

for (const [name, input, width, quality] of assets) {
  await writeWebp(name, input, width, quality);
}

for (const [name, sourcePath, kind] of potionHeroSvgExports) {
  const target = path.join(outputDir, name);
  const svg = await fs.readFile(sourcePath, 'utf8');
  await fs.writeFile(target, runtimeSvg(svg, kind));
  console.log(`${name}\t${Math.round((await fs.stat(target)).size / 1024)} KiB`);
}

for (const name of mockupSvgExports) {
  await fs.copyFile(path.join(mockupSourceDir, name), path.join(outputDir, name));
  console.log(`${name}\t${Math.round((await fs.stat(path.join(outputDir, name))).size / 1024)} KiB`);
}

await fs.writeFile(path.join(outputDir, 'slices.css'), buildSlicesCss());

const book = source('art/book_open.png');
for (const [name, left] of [['book-left.webp', 0], ['book-right.webp', 1500]]) {
  const target = path.join(outputDir, name);
  await sharp(book)
    .extract({ left, top: 0, width: 1500, height: 1876 })
    .resize({ width: 650 })
    .webp({ quality: 84, effort: 6 })
    .toFile(target);
  console.log(`${name}\t${Math.round((await fs.stat(target)).size / 1024)} KiB`);
}

const brew = source('art/cauldron_brew.png');
const alpha = await sharp(brew).extractChannel('alpha').toBuffer();
const liquidMask = path.join(outputDir, 'cauldron-liquid-mask.webp');
await sharp({ create: { width: 800, height: 760, channels: 3, background: '#ffffff' } })
  .joinChannel(alpha)
  .resize({ width: 520 })
  .webp({ lossless: true, effort: 6 })
  .toFile(liquidMask);
console.log(`cauldron-liquid-mask.webp\t${Math.round((await fs.stat(liquidMask)).size / 1024)} KiB`);

// Trace the enclosed transparent opening of the same cauldron image used by the
// page. The focus highlight stays just inside that edge, so it follows the art.
const cauldronFocusSource = await sharp(path.join(outputDir, 'cauldron.webp'))
  .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { data: cauldronPixels, info: cauldronInfo } = cauldronFocusSource;
const focusWidth = cauldronInfo.width;
const focusHeight = cauldronInfo.height;
const focusSize = focusWidth * focusHeight;
const cauldronAlpha = index => cauldronPixels[index * 4 + 3];

function connectedPixels(seed, accepts) {
  if (!accepts(seed)) throw new Error('가마솥 수면 테두리의 시작점을 찾지 못했습니다.');
  const found = new Uint8Array(focusSize);
  const queue = new Uint32Array(focusSize);
  let head = 0;
  let tail = 1;
  queue[0] = seed;
  found[seed] = 1;
  while (head < tail) {
    const index = queue[head++];
    const x = index % focusWidth;
    const y = Math.floor(index / focusWidth);
    const neighbors = [
      x > 0 ? index - 1 : -1,
      x + 1 < focusWidth ? index + 1 : -1,
      y > 0 ? index - focusWidth : -1,
      y + 1 < focusHeight ? index + focusWidth : -1,
    ];
    for (const next of neighbors) {
      if (next < 0 || found[next] || !accepts(next)) continue;
      found[next] = 1;
      queue[tail++] = next;
    }
  }
  return found;
}

const opening = connectedPixels(
  Math.floor(focusHeight * .15) * focusWidth + Math.floor(focusWidth / 2),
  index => cauldronAlpha(index) < 40,
);
const body = connectedPixels(
  Math.floor(focusHeight * .04) * focusWidth + Math.floor(focusWidth / 2),
  index => cauldronAlpha(index) >= 40,
);
const focusPixels = Buffer.alloc(focusSize * 4);
for (let y = 0; y < focusHeight; y++) {
  for (let x = 0; x < focusWidth; x++) {
    const index = y * focusWidth + x;
    if (!opening[index]) continue;
    let nearest = 5;
    for (let dy = -4; dy <= 4; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= focusHeight) continue;
      for (let dx = -4; dx <= 4; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= focusWidth || !body[ny * focusWidth + nx]) continue;
        nearest = Math.min(nearest, Math.hypot(dx, dy));
      }
    }
    if (nearest >= 5) continue;
    const strength = Math.max(0, 1 - (nearest - 1) / 4);
    focusPixels.set([255, 242, 195, Math.round(220 * strength * strength)], index * 4);
  }
}
const focusRing = path.join(outputDir, 'cauldron-focus-ring.webp');
await sharp(focusPixels, { raw: { width: focusWidth, height: focusHeight, channels: 4 } })
  .webp({ lossless: true, effort: 6 })
  .toFile(focusRing);
console.log(`cauldron-focus-ring.webp\t${Math.round((await fs.stat(focusRing)).size / 1024)} KiB`);
