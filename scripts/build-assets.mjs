import fs from 'node:fs/promises';
import path from 'node:path';
import AdmZip from 'adm-zip';
import sharp from 'sharp';

const archivePath = path.resolve('assets/Candlelit-Grimoire-Apothecary-UI-Kit.zip');
const outputDir = path.resolve('web/public/candlelit');
const prefix = 'Candlelit-Grimoire-Witch-Apothecary-Potion-Craft-UI-Kit/Sprites/';
const archive = new AdmZip(archivePath);

function source(name) {
  const entry = archive.getEntry(prefix + name);
  if (!entry) throw new Error(`Candlelit 파일이 없습니다: ${name}`);
  return entry.getData();
}

async function writeWebp(name, sourceName, width, quality = 78) {
  const target = path.join(outputDir, name);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const input = source(sourceName);
  const artwork = name === 'potion-hero.webp' ? await neutralPotion(input) : input;
  await sharp(artwork)
    .resize({ width, withoutEnlargement: true })
    .webp({ quality, effort: 6 })
    .toFile(target);
  const stat = await fs.stat(target);
  console.log(`${name}\t${Math.round(stat.size / 1024)} KiB`);
}

async function neutralPotion(input) {
  const { data, info } = await sharp(input).raw().toBuffer({ resolveWithObject: true });
  for (let y = 170; y < info.height; y++) {
    for (let x = 75; x < Math.min(335, info.width); x++) {
      const i = (y * info.width + x) * info.channels;
      if (data[i + 3] < 20) continue;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (b - r < 17 || b - g < 25 || b < 100) continue;
      const lightness = Math.round(.2126 * r + .7152 * g + .0722 * b);
      data[i] = Math.min(255, lightness + 14);
      data[i + 1] = Math.min(255, lightness + 7);
      data[i + 2] = lightness;
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).png().toBuffer();
}

const assets = [
  ['front.webp', 'bg/bg_front.png', 1280, 76],
  ['desk.webp', 'bg/bg_desk.png', 1280, 74],
  ['workshop.webp', 'bg/bg_workshop.png', 1280, 74],
  ['counter.webp', 'art/counter.png', 1280, 80],
  ['cauldron.webp', 'art/cauldron_body.png', 520, 84],
  ['cauldron-glow.webp', 'art/cauldron_glow.png', 580, 78],
  ['steam.webp', 'art/steam.png', 220, 76],
  ['potion-hero.webp', 'art/potion_hero.png', 330, 86],
  ['cabinet.webp', 'art/cabinet.png', 840, 80],
  ['nightshade.webp', 'icons_xl/ing_nightshade.png', 240, 84],
  ['sage.webp', 'icons_xl/ing_sage.png', 240, 84],
  ['moonpetal.webp', 'icons_xl/ing_moonpetal.png', 240, 84],
  ['owl-feather.webp', 'icons_xl/ing_owl_feather.png', 240, 84],
  ['btn-slate.webp', 'buttons/btn_slate.png', 276, 88],
  ['panel-paper.webp', 'panels/panel_paper.png', 220, 86],
  ['note-square.webp', 'decos/note_square.png', 480, 84],
  ['note-tall.webp', 'decos/note_tall.png', 420, 84],
  ['slot.webp', 'controls/slot_disc_empty.png', 160, 84],
  ['envelope.webp', 'decos/envelope.png', 210, 84],
  ['ic-glass.webp', 'icons/ic_glass.png', 96, 84],
  ['ic-recipes.webp', 'icons/ic_recipes.png', 96, 84],
];

const sourceTime = Math.max((await fs.stat(archivePath)).mtimeMs, (await fs.stat(path.resolve('scripts/build-assets.mjs'))).mtimeMs);
const expected = [...assets.map(([name]) => name), 'book-left.webp', 'book-right.webp', 'cauldron-liquid-mask.webp'];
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
