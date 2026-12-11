export function rgbHex(rgb) {
  return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function srgb(v) {
  const n = v / 255;
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
}

function lab(rgb) {
  const [r, g, b] = rgb.map(srgb);
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
  const z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
  const f = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function distance(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

export function extractPalette(pixels, width, height) {
  const samples = [];
  const buckets = new Map();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const alpha = pixels[i + 3] / 255;
      if (alpha < 0.08) continue;
      const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
      const center = 1 - Math.min(1, Math.hypot((x + .5) / width - .5, (y + .5) / height - .5) * 1.4);
      const weight = alpha * (1 + center);
      const key = rgb.map(v => Math.floor(v / 24)).join('-');
      buckets.set(key, (buckets.get(key) || 0) + weight);
      samples.push({ rgb, lab: lab(rgb), weight, key });
    }
  }
  if (!samples.length) return [];
  const dominantBucket = [...buckets].sort((a, b) => b[1] - a[1])[0][0];
  const first = samples.find(sample => sample.key === dominantBucket);
  const centers = [first.lab.slice()];
  for (let n = 1; n < 3; n++) {
    let choice = null;
    let best = 0;
    for (const sample of samples) {
      const score = Math.min(...centers.map(center => distance(sample.lab, center))) * sample.weight;
      if (score > best) { best = score; choice = sample; }
    }
    if (!choice || best < 20) break;
    centers.push(choice.lab.slice());
  }
  let groups = [];
  for (let iteration = 0; iteration < 12; iteration++) {
    groups = centers.map(() => ({ weight: 0, lab: [0, 0, 0], rgb: [0, 0, 0] }));
    for (const sample of samples) {
      let nearest = 0;
      for (let i = 1; i < centers.length; i++) {
        if (distance(sample.lab, centers[i]) < distance(sample.lab, centers[nearest])) nearest = i;
      }
      const group = groups[nearest];
      group.weight += sample.weight;
      for (let i = 0; i < 3; i++) {
        group.lab[i] += sample.lab[i] * sample.weight;
        group.rgb[i] += sample.rgb[i] * sample.weight;
      }
    }
    centers.forEach((center, i) => { if (groups[i].weight) centers[i] = groups[i].lab.map(v => v / groups[i].weight); });
  }
  const sorted = groups.filter(group => group.weight).map((group, i) => ({
    lab: centers[i], rgb: group.rgb.map(v => Math.round(v / group.weight)), weight: group.weight,
  })).sort((a, b) => b.weight - a.weight);
  const distinct = [];
  for (const group of sorted) {
    if (distinct.every(existing => distance(existing.lab, group.lab) >= 12 ** 2)) distinct.push(group);
  }
  return distinct.slice(0, 3).map(group => rgbHex(group.rgb));
}

export function centralCrop(width, height) {
  return { x: width * .2, y: height * .2, width: width * .6, height: height * .6 };
}

async function decodeImage(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { /* Safari and unsupported formats use the image element below. */ }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('decode'));
      image.src = url;
    });
  } finally { URL.revokeObjectURL(url); }
}

export async function analyzePhoto(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('이미지 파일을 선택해 주세요.');
  if (file.size > 20 * 1024 * 1024) throw new Error('20MB 이하의 사진을 선택해 주세요.');
  let image;
  try { image = await decodeImage(file); }
  catch { throw new Error('사진을 읽지 못했어요. JPG, PNG 또는 WEBP로 다시 선택해 주세요.'); }
  const width = image.width || image.naturalWidth;
  const height = image.height || image.naturalHeight;
  if (!width || !height || width * height > 40_000_000) {
    image.close?.();
    throw new Error('사진의 픽셀 크기가 너무 커요. 다른 사진을 선택해 주세요.');
  }
  const sample = document.createElement('canvas');
  sample.width = sample.height = 96;
  const sampleContext = sample.getContext('2d', { willReadFrequently: true });
  const crop = centralCrop(width, height);
  sampleContext.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, 96, 96);
  const palette = extractPalette(sampleContext.getImageData(0, 0, 96, 96).data, 96, 96);
  if (!palette.length) { image.close?.(); throw new Error('투명한 부분만 있는 사진이에요.'); }
  const scale = Math.min(1, 1280 / Math.max(width, height));
  const output = document.createElement('canvas');
  output.width = Math.max(1, Math.round(width * scale));
  output.height = Math.max(1, Math.round(height * scale));
  const context = output.getContext('2d');
  context.fillStyle = '#f6ead0';
  context.fillRect(0, 0, output.width, output.height);
  context.drawImage(image, 0, 0, output.width, output.height);
  image.close?.();
  let blob;
  for (const quality of [.82, .72, .62, .5]) {
    blob = await new Promise(resolve => output.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 1_000_000) break;
  }
  if (!blob || blob.size > 1_000_000) throw new Error('사진을 줄이지 못했어요. 더 작은 사진을 선택해 주세요.');
  return { blob, palette, previewUrl: URL.createObjectURL(blob) };
}

export function colorName(hex) {
  const value = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16));
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 24) return max < 90 ? '밤빛' : max > 200 ? '달빛' : '안개빛';
  if (r >= g && r >= b) return g > b * 1.45 ? '호박빛' : '장밋빛';
  if (g >= r && g >= b) return b > r * 1.2 ? '청록빛' : '숲빛';
  return r > g * 1.2 ? '보랏빛' : '푸른빛';
}
