export const mediaKinds = {
  photo: { label: '사진' },
  video: { label: '동영상' },
  voice: { label: '음성' },
  music: { label: '음악' },
  location: { label: '위치' },
  text: { label: '글' },
  file: { label: '기타 파일' },
};

export function usableUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}
