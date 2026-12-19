import { colorName } from './colors.js';

const preparation = {
  berry: { action: '빻기', instruction: '막자사발을 세 번 눌러 재료를 빻아주세요.', button: '재료 빻기', sound: 'crush' },
  leaf: { action: '자르기', instruction: '재료 위를 세 번 가로질러 잘라주세요.', button: '재료 자르기', sound: 'cut' },
  flower: { action: '추출하기', instruction: '재료를 길게 눌러 빛깔을 추출하세요.', button: '빛깔 추출하기', sound: 'extract' },
  feather: { action: '다듬기', instruction: '재료를 세 번 눌러 조심히 다듬어 주세요.', button: '재료 다듬기', sound: 'cut' },
};

// Google 문서 '재료 조건'의 등록 조건(문학 ver.)을 카드 설명으로 사용한다.
const ingredientList = [
  ['flower', '달꽃', 'moonpetal', 'flower', '어제의 기억이 마르기 전에 오늘의 기록이 이어질 때'],
  ['lavender', '라벤더', 'lavender', 'flower', '거친 파도 없이, 모든 감정이 잔잔한 물결처럼 가라앉았을 때'],
  ['wolfsbane', '투구꽃', 'wolfsbane', 'flower', '여러 장의 기록 속에 짙은 그늘이 깊게 내려앉을 때'],
  ['berry', '밤그늘 열매', 'nightshade', 'berry', '억누를 수 없는 감정이 수많은 느낌표로 터져 나올 때'],
  ['leaf', '은빛 잎', 'sage', 'leaf', '긴 침묵을 깨고, 오랜만에 다시 책장을 펼칠 때'],
  ['mandrake', '맨드레이크 뿌리', 'mandrake', 'leaf', '혼자만의 시간이 아닌, 누군가의 온기를 기록에 담을 때'],
  ['feather', '올빼미 깃털', 'owl-feather', 'feather', '차곡차곡 눌러 쓴 문장이 긴 밤의 편지처럼 깊어질 때'],
  ['amber', '기억의 호박', 'amber', 'berry', '빛과 그림자가 어긋남 없이 고요한 균형을 이룰 때'],
  ['moonstone', '달빛 돌', 'moonstone', 'flower', '여러 장의 기록 끝에, 따스한 마음이 어둠을 넉넉히 품어낼 때'],
  ['phoenixAsh', '불사조의 재', 'phoenix-ash', 'berry', '잿더미 속 불씨처럼, 기록을 물들인 감정이 유독 뜨거울 때'],
  ['spiderSilk', '거미줄 실', 'spider-silk', 'feather', '짧은 한 장으로는 다 담기지 않아 이야기가 길게 엮일 때'],
  ['dragonScale', '용의 비늘', 'dragon-scale', 'leaf', '그날의 하늘빛과 바람의 결을 함께 남겨둘 때'],
  ['batWing', '박쥐 날개', 'bat-wing', 'feather', '그날의 발걸음이 머문 자리를 지도 위에 새길 때'],
  ['snailShell', '달팽이 껍데기', 'snail-shell', 'leaf', '눈으로 담을 수 없는 그날의 울림을 소리로 간직할 때'],
  ['toadEye', '두꺼비 눈', 'toad-eye', 'berry', '스쳐 가는 찰나의 장면을 빛과 영상으로 붙잡아 둘 때'],
  ['toadstool', '붉은 버섯', 'toadstool', 'leaf', '풀리지 않는 의문들이 물음표가 되어 문장 사이를 맴돌 때'],
];

export const ingredients = Object.fromEntries(ingredientList.map(([key, name, file, tool, criterion]) => [key, {
  name, art: `/candlelit/${file}.webp`, criterion, tool, ...preparation[tool],
}]));
export const ingredientKeys = ingredientList.map(([key]) => key);

const moodEffects = {
  '기쁨': '웃음이 머물던 장면을 반짝이게 해요',
  '신뢰': '곁에 있던 사람의 온기를 떠올리게 해요',
  '두려움': '떨리던 순간을 지나온 용기를 비춰줘요',
  '놀람': '뜻밖의 장면을 선명하게 기억하게 해요',
  '슬픔': '마음이 잠시 쉬어 갈 자리를 마련해요',
  '혐오': '불편했던 순간을 차분히 돌아보게 해요',
  '분노': '뜨거웠던 마음을 천천히 가라앉혀 줘요',
  '기대': '앞으로 펼쳐질 장면을 반짝이게 해요',
  '애정·유대': '소중한 인연의 온기를 오래 간직하게 해요',
  '실망·좌절': '다시 일어설 작은 용기를 건네요',
  '위축·수치': '자신을 다정하게 바라볼 틈을 건네요',
};

export function makeDefaultCopy({ palette, emotion, ingredients: counts }) {
  const color = colorName(palette[0] || '#9b87ac');
  const selected = Object.entries(counts).filter(([, count]) => count > 0).map(([key]) => ingredients[key]?.name).filter(Boolean);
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
