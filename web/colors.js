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

export async function preparePhoto(file) {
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
  return { blob, previewUrl: URL.createObjectURL(blob) };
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
