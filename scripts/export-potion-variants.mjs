import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import { emotionAxes } from '../web/emotions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetRoot = path.join(root, 'assets', 'potions', 'lg');
const outputRoot = path.join(root, 'output', 'potion-variants');
const size = 1024;

const variants = [
  {
    file: '01-affection-joy-anticipation.png',
    bottle: '11-heart', stopper: '09-affection',
    emotions: [['애정', 3], ['기쁨', 2], ['기대', 1]],
  },
  {
    file: '02-sadness-fear-trust.png',
    bottle: '07-drop', stopper: '05-sadness',
    emotions: [['슬픔', 3], ['두려움', 2], ['신뢰', 1]],
  },
  {
    file: '03-anger-surprise-joy.png',
    bottle: '04-hexagon', stopper: '07-anger',
    emotions: [['분노', 3], ['놀람', 2], ['기쁨', 1]],
  },
  {
    file: '04-trust-anticipation-disgust.png',
    bottle: '01-round', stopper: '02-trust',
    emotions: [['신뢰', 3], ['기대', 2], ['혐오', 1]],
  },
  {
    file: '05-disappointment-shame-affection.png',
    bottle: '06-square', stopper: '10-disappointment',
    emotions: [['좌절', 3], ['위축', 2], ['애정', 1]],
  },
];

function colorFor(name, intensity) {
  const axis = emotionAxes.find(item => item.name === name);
  if (!axis || intensity < 1 || intensity > 4) throw new Error(`Invalid emotion: ${name} ${intensity}`);
  const hex = axis.colors[intensity - 1];
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
}

function gradientAt(x, colors) {
  const position = x / (size - 1);
  if (position <= 0.35) return colors[0];
  if (position >= 0.65) return colors[2];
  const first = position < 0.5 ? 0 : 1;
  const start = first === 0 ? 0.35 : 0.5;
  const mix = (position - start) / 0.15;
  return colors[first].map((channel, index) => channel * (1 - mix) + colors[first + 1][index] * mix);
}

async function pixels(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== size || info.height !== size || info.channels !== 4) {
    throw new Error(`Expected a ${size}x${size} RGBA asset: ${file}`);
  }
  return data;
}

function rawImage(data) {
  return { input: data, raw: { width: size, height: size, channels: 4 } };
}

function tintLiquid(data, colors) {
  const tinted = Buffer.from(data);
  for (let x = 0; x < size; x++) {
    const color = gradientAt(x, colors);
    for (let y = 0; y < size; y++) {
      const offset = (y * size + x) * 4;
      if (!data[offset + 3]) continue;
      for (let channel = 0; channel < 3; channel++) {
        tinted[offset + channel] = Math.round(data[offset + channel] * color[channel] / 255);
      }
    }
  }
  return tinted;
}

function brightenHighlight(data) {
  const brightened = Buffer.from(data);
  for (let offset = 0; offset < data.length; offset += 4) {
    if (!data[offset + 3]) continue;
    const gray = data[offset] * 0.2126 + data[offset + 1] * 0.7152 + data[offset + 2] * 0.0722;
    const value = Math.max(0, Math.min(255, Math.round((Math.min(255, gray * 2.2) - 128) * 1.15 + 128)));
    brightened[offset] = value;
    brightened[offset + 1] = value;
    brightened[offset + 2] = value;
  }
  return brightened;
}

function stopperFront(data, bottle) {
  if (bottle === '06-square') return Buffer.from(data);
  const front = Buffer.from(data);
  const lip = {
    '11-heart': [30.8, 1.7],
    '07-drop': [30.9, 1.9],
    '04-hexagon': [30.7, 1.7],
    '01-round': [30.8, 1.7],
  }[bottle];
  for (let x = 0; x < size; x++) {
    const percent = x / size * 100;
    const curve = percent >= 38 && percent <= 62
      ? lip[1] * (1 - ((percent - 50) / 12) ** 2)
      : 0;
    const cutoff = (lip[0] + curve) / 100 * size;
    for (let y = Math.ceil(cutoff); y < size; y++) {
      front[(y * size + x) * 4 + 3] = 0;
    }
  }
  return front;
}

await mkdir(outputRoot, { recursive: true });
for (const variant of variants) {
  const bottleRoot = path.join(assetRoot, 'bottles', variant.bottle);
  const [empty, liquid, highlight, stopper] = await Promise.all([
    pixels(path.join(bottleRoot, 'empty.webp')),
    pixels(path.join(bottleRoot, 'liquid.webp')),
    pixels(path.join(bottleRoot, 'highlight.webp')),
    pixels(path.join(assetRoot, 'stoppers', `${variant.stopper}.webp`)),
  ]);
  const colors = variant.emotions.map(([name, intensity]) => colorFor(name, intensity));
  const layers = [];
  if (variant.stopper !== '10-disappointment') layers.push(rawImage(stopper));
  layers.push(rawImage(tintLiquid(liquid, colors)));
  layers.push(rawImage(empty));
  layers.push(rawImage(brightenHighlight(highlight)));
  layers.push(rawImage(stopperFront(stopper, variant.bottle)));
  const target = path.join(outputRoot, variant.file);
  const result = await sharp({ create: { width: size, height: size, channels: 4, background: '#00000000' } })
    .composite(layers)
    .raw()
    .toBuffer();
  // The source WebP layers contain nearly transparent pixels over a large square.
  // Remove that export noise without changing the visible watercolor edges.
  for (let offset = 0; offset < result.length; offset += 4) {
    if (result[offset + 3] > 5) continue;
    result.fill(0, offset, offset + 4);
  }
  await sharp(result, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(target);
  console.log(target);
}
