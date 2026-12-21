import { currentUser, listPotions, savePotion, saveWorkshopProfile } from './store.js';

export const previewDate = '2026-12-21';

export async function prepareCabinetPreview() {
  const user = await currentUser();
  await saveWorkshopProfile({ name: '체험 공방', theme: 'winter' }, user);
  const existing = new Set((await listPotions(user)).map(record => record.id));

  let flowerBlob;
  if (!existing.has('cabinet-preview-first')) {
    const response = await fetch('/candlelit/moonpetal.webp');
    if (!response.ok) throw new Error('체험 사진을 불러오지 못했어요.');
    flowerBlob = await response.blob();
  }

  const records = [
    {
      id: 'cabinet-preview-first', created_at: '2026-12-21T03:00:00.000Z',
      record_date: previewDate, record_time: '12:00', emotion: '기쁨', story: '오늘은 달꽃을 발견했다.',
      title: '달빛의 숨결', effect: '하루의 마음을 부드럽게 가라앉혀 줍니다.',
      palette: ['#eac970'], appearance: { bottle: '01-round', stopper: '01-joy', palette: ['#eac970'] },
      ingredients: { flower: 1, lavender: 1 },
      record_items: [
        { id: 'cabinet-preview-first-note', kind: 'text', date: previewDate, time: '12:00', mood: '기쁨', intensity: 2, weather: '맑음', story: '조용한 오후, 창가에서 오래 머물렀다.' },
        { id: 'cabinet-preview-first-photo', kind: 'photo', date: previewDate, time: '12:20', mood: '기쁨', intensity: 2, weather: '맑음', name: '달꽃.webp', mime: 'image/webp', blob: flowerBlob, story: '빛을 받은 꽃잎의 색을 기억해 두고 싶었다.' },
      ],
    },
    {
      id: 'cabinet-preview-second', created_at: '2026-12-21T10:00:00.000Z',
      record_date: previewDate, record_time: '19:00', emotion: '신뢰', story: '저녁에 나눈 이야기가 오래 남았다.',
      title: '저녁의 온기', effect: '따뜻한 기억을 천천히 떠올리게 해 줍니다.',
      palette: ['#b2a2df'], appearance: { bottle: '10-testtube', stopper: '02-trust', palette: ['#b2a2df'] },
      ingredients: { flower: 1, leaf: 1 },
      record_items: [
        { id: 'cabinet-preview-second-note', kind: 'text', date: previewDate, time: '19:00', mood: '신뢰', intensity: 3, weather: '맑음', companions: '친구', story: '친구와 나눈 작은 이야기가 마음에 남았다.' },
      ],
    },
  ];

  for (const record of records) {
    if (!existing.has(record.id)) await savePotion(record, user);
  }
  return previewDate;
}
