export const mediaKinds = {
  photo: { label: '사진', ingredient: 'flower' },
  video: { label: '동영상 링크', ingredient: 'flower' },
  voice: { label: '음성', ingredient: 'berry' },
  music: { label: '음악', ingredient: 'berry' },
  location: { label: '위치', ingredient: 'leaf' },
  text: { label: '글', ingredient: 'feather' },
};

export function ingredientFor(kind) { return mediaKinds[kind]?.ingredient || null; }

export function ingredientCounts(entries) {
  const counts = { berry: 0, leaf: 0, flower: 0, feather: 0 };
  for (const entry of entries) {
    const ingredient = ingredientFor(entry.kind);
    if (ingredient) counts[ingredient]++;
  }
  return counts;
}

export function usableUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}
