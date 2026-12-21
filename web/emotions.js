export const emotionAxes = [
  { name: '기쁨', color: '#EEC773', levels: ['평온', '기쁨', '즐거움', '희망'], colors: ['#F8E8B8', '#EEC773', '#CC921F', '#8C5D0C'] },
  { name: '신뢰', color: '#85CAA2', levels: ['수용', '의지', '신뢰', '존경'], colors: ['#C7EAD7', '#85CAA2', '#3EA771', '#216E4A'] },
  { name: '두려움', color: '#BEA3E2', levels: ['찜찜함', '걱정', '불안', '공포'], colors: ['#DFD2F2', '#BEA3E2', '#8F63C9', '#643A9A'] },
  { name: '놀람', color: '#EFB98E', levels: ['어리둥절함', '놀람', '당황', '충격'], colors: ['#F7D8BF', '#EFB98E', '#D98743', '#A4511E'] },
  { name: '슬픔', color: '#8FBBEE', levels: ['쓸쓸함', '우울', '슬픔', '비통'], colors: ['#C7DDF4', '#8FBBEE', '#4D8DDE', '#2662B3'] },
  { name: '혐오', color: '#BCCA83', levels: ['시큰둥함', '한심함', '싫음', '증오'], colors: ['#E5E9C4', '#BCCA83', '#879E35', '#556C1E'] },
  { name: '분노', color: '#E39693', levels: ['짜증', '억울함', '화남', '격노'], colors: ['#F3C9C7', '#E39693', '#D15451', '#A32D2B'] },
  { name: '기대', color: '#8BD2DE', levels: ['호기심', '기대', '설렘', '집착'], colors: ['#C7E9EE', '#8BD2DE', '#3599AF', '#1E6C80'] },
  { name: '애정', color: '#EDAFC4', levels: ['다정함', '고마움', '사랑', '애틋함'], colors: ['#F4D0DD', '#EDAFC4', '#D66895', '#A9366F'] },
  { name: '좌절', color: '#ADB7D7', levels: ['아쉬움', '실망', '좌절', '절망'], colors: ['#D8DDEE', '#ADB7D7', '#6E82BD', '#3E5593'] },
  { name: '위축', color: '#CDAACA', levels: ['머뭇거림', '의기소침', '위축감', '수치심'], colors: ['#ECD9EA', '#CDAACA', '#AF70AA', '#81467E'] },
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
