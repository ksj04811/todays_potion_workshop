export const ingredients = {
  berry: { name: '밤그늘 열매', art: '/candlelit/nightshade.webp', action: '빻기', instruction: '막자사발을 세 번 눌러 열매를 빻아주세요.', button: '열매 빻기', sound: 'crush' },
  leaf: { name: '은빛 잎', art: '/candlelit/sage.webp', action: '자르기', instruction: '잎 위를 세 번 가로질러 잘라주세요.', button: '잎 자르기', sound: 'cut' },
  flower: { name: '달꽃', art: '/candlelit/moonpetal.webp', action: '추출하기', instruction: '꽃을 길게 눌러 빛깔을 추출하세요.', button: '꽃 추출하기', sound: 'extract' },
  feather: { name: '올빼미 깃털', art: '/candlelit/owl-feather.webp', action: '다듬기', instruction: '깃털을 세 번 눌러 조심히 다듬어 주세요.', button: '깃털 다듬기', sound: 'cut' },
};

export function countIngredients(counts) {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

export function describeIngredients(counts) {
  return Object.entries(counts).filter(([key, count]) => ingredients[key] && Number.isFinite(count) && count > 0).map(([key, count]) => `${ingredients[key].name} ${count}개`).join(' · ');
}
