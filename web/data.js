import { colorName } from './colors.js';

export const ingredients = {
  berry: { name: '밤그늘 열매', art: '/candlelit/nightshade.webp', action: '빻기', instruction: '막자사발을 세 번 눌러 열매를 빻아주세요.', button: '열매 빻기', sound: 'crush' },
  leaf: { name: '은빛 잎', art: '/candlelit/sage.webp', action: '자르기', instruction: '잎 위를 세 번 가로질러 잘라주세요.', button: '잎 자르기', sound: 'cut' },
  flower: { name: '달꽃', art: '/candlelit/moonpetal.webp', action: '추출하기', instruction: '꽃을 길게 눌러 빛깔을 추출하세요.', button: '꽃 추출하기', sound: 'extract' },
  feather: { name: '올빼미 깃털', art: '/candlelit/owl-feather.webp', action: '다듬기', instruction: '깃털을 세 번 눌러 조심히 다듬어 주세요.', button: '깃털 다듬기', sound: 'cut' },
};

const moodEffects = {
  '잔잔함': '고요한 순간을 천천히 떠올리게 해요',
  '기쁨': '웃음이 머물던 장면을 반짝이게 해요',
  '설렘': '마음이 뛰던 첫 순간을 되살려요',
  '나른함': '느린 하루에 포근한 숨을 더해요',
  '무거움': '무거웠던 마음을 잠시 내려놓게 해요',
};

export function makeDefaultCopy({ palette, emotion, ingredients: counts }) {
  const color = colorName(palette[0] || '#9b87ac');
  const processed = {
    berry: '곱게 빻은 밤그늘 열매',
    leaf: '잘게 자른 은빛 잎',
    flower: '빛깔을 추출한 달꽃',
    feather: '다듬은 올빼미 깃털',
  };
  const selected = Object.entries(counts).filter(([, count]) => count > 0).map(([key]) => processed[key]);
  return {
    title: `${color} ${emotion || '하루'}의 포션`,
    effect: `${moodEffects[emotion] || '그날의 기억을 조용히 떠올리게 해요'}.${selected.length ? ` ${selected.join(', ')}의 기운을 담았어요.` : ''}`,
  };
}

export function countIngredients(counts) {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

export function describeIngredients(counts) {
  return Object.entries(counts).filter(([key, count]) => ingredients[key] && Number.isFinite(count) && count > 0).map(([key, count]) => `${ingredients[key].name} ${count}개`).join(' · ');
}
