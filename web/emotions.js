export const emotionAxes = [
  { name: '기쁨', color: '#d6ad70', levels: ['평온', '기쁨', '즐거움', '희망'], colors: ['#FFF0B3', '#FFD15C', '#F5A623', '#B86B00'] },
  { name: '신뢰', color: '#86a796', levels: ['수용', '의지', '신뢰', '존경'], colors: ['#D4F0DC', '#7FD19C', '#34A362', '#165E35'] },
  { name: '두려움', color: '#797d9e', levels: ['찜찜함', '걱정', '불안', '공포'], colors: ['#E6DCF5', '#B99AE8', '#7C52C9', '#3E1E7A'] },
  { name: '놀람', color: '#cb9879', levels: ['어리둥절함', '놀람', '당황', '충격'], colors: ['#CDF5F7', '#6FD9E8', '#1AA3C4', '#0B566E'] },
  { name: '슬픔', color: '#7e91ad', levels: ['쓸쓸함', '우울', '슬픔', '비통'], colors: ['#D4E4F7', '#7DAEE3', '#316EC4', '#153A73'] },
  { name: '혐오', color: '#85997b', levels: ['시큰둥함', '한심함', '싫음', '증오'], colors: ['#E6ECC9', '#B9C972', '#7E912E', '#424F0E'] },
  { name: '분노', color: '#b9756e', levels: ['짜증', '억울함', '화남', '격노'], colors: ['#FAD2D2', '#EE8282', '#D63838', '#821414'] },
  { name: '기대', color: '#ad91b8', levels: ['호기심', '기대', '설렘', '집착'], colors: ['#FFE0CC', '#FFA873', '#EB6E26', '#993A06'] },
  { name: '애정·유대', color: '#c897a3', levels: ['다정함', '고마움', '사랑', '애틋함'], colors: ['#F7CDDD', '#ED8DB4', '#D44A84', '#871E4B'] },
  { name: '실망·좌절', color: '#9385a3', levels: ['아쉬움', '실망', '좌절', '절망'], colors: ['#E1E5EB', '#A9B3C2', '#637082', '#2F3845'] },
  { name: '위축·수치', color: '#978785', levels: ['머뭇거림', '의기소침', '위축감', '수치심'], colors: ['#EBD8E6', '#C995BC', '#945485', '#542148'] },
];

export function emotionLevel(name, intensity) {
  const axis = emotionAxes.find(item => item.name === name) || emotionAxes[0];
  return axis.levels[Math.max(0, Math.min(3, Math.round(Number(intensity) || 1) - 1))];
}

function strongestEmotions(entries) {
  const strongest = new Map();
  for (const entry of entries) {
    const axis = emotionAxes.find(item => item.name === entry.mood);
    if (!axis) continue;
    const strength = Math.max(1, Math.min(4, Number(entry.intensity) || 1));
    if (!strongest.has(axis.name) || strength > strongest.get(axis.name).strength) {
      strongest.set(axis.name, { strength, axis });
    }
  }
  return [...strongest.values()]
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 3);
}

export function dominantEmotionPalette(entries) {
  return strongestEmotions(entries).map(({ axis }) => axis.color);
}

export function stirringEmotionPalette(entries) {
  return strongestEmotions(entries).map(({ axis, strength }) => axis.colors[Math.round(strength) - 1]);
}
