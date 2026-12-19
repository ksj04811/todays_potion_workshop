// Google 문서 '재료 조건' 표의 순서. 여러 조건이 맞으면 이 순서로 최대 8개를 보여 준다.
export const ingredientRuleOrder = [
  'snailShell', 'toadEye', 'spiderSilk', 'leaf', 'wolfsbane', 'toadstool',
  'batWing', 'mandrake', 'dragonScale', 'feather', 'flower', 'berry',
  'phoenixAsh', 'lavender', 'amber', 'moonstone',
];

const positiveMoods = new Set(['기쁨', '신뢰', '기대', '애정·유대']);
const negativeMoods = new Set(['두려움', '슬픔', '혐오', '분노', '실망·좌절', '위축·수치']);
const dayMilliseconds = 24 * 60 * 60 * 1000;

function dayNumber(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(day) && new Date(day).toISOString().slice(0, 10) === value ? day / dayMilliseconds : null;
}

function localDateKey(date) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function priorRecordDates(records) {
  return records.flatMap(record => {
    const items = Array.isArray(record?.record_items) ? record.record_items : [];
    return items.length ? items.map(item => item.date || record.record_date) : [record?.record_date];
  }).filter(value => dayNumber(value) !== null);
}

export function matchedIngredientKeys(pages, previousRecords = [], today = localDateKey(new Date())) {
  const entries = Array.isArray(pages) ? pages.filter(page => page && typeof page === 'object') : [];
  if (!entries.length) return [];

  const pageCount = entries.length;
  const allText = entries.map(page => String(page.story || '')).join('');
  const intensities = entries.map(page => Number(page.intensity)).filter(value => Number.isFinite(value) && value >= 1 && value <= 4);
  const avgEmotionIntensity = intensities.length ? intensities.reduce((sum, value) => sum + value, 0) / intensities.length : null;
  const posCount = entries.filter(page => positiveMoods.has(page.mood)).length;
  const negCount = entries.filter(page => negativeMoods.has(page.mood)).length;
  const currentDates = entries.map(page => page.date).filter(value => dayNumber(value) !== null);
  const historyDates = priorRecordDates(previousRecords);
  const firstCurrentDay = currentDates.length ? Math.min(...currentDates.map(dayNumber)) : dayNumber(today);
  const lastPreviousDay = Math.max(...historyDates.map(dayNumber).filter(day => day < firstCurrentDay));
  const daysSinceLastEntry = Number.isFinite(lastPreviousDay) ? firstCurrentDay - lastPreviousDay : null;
  const yesterday = new Date((dayNumber(today) - 1) * dayMilliseconds).toISOString().slice(0, 10);

  const matches = {
    snailShell: entries.some(page => page.audio != null || (['voice', 'music'].includes(page.kind) && (page.blob || page.url || page.media_path))),
    toadEye: entries.some(page => (Array.isArray(page.media) && page.media.length > 0) || (['photo', 'video'].includes(page.kind) && (page.blob || page.url || page.photo_path || page.media_path))),
    spiderSilk: pageCount >= 3,
    leaf: daysSinceLastEntry !== null && daysSinceLastEntry >= 7,
    wolfsbane: pageCount >= 2 && negCount >= posCount + 2,
    toadstool: allText.split('?').length - 1 >= 3 * pageCount,
    batWing: entries.some(page => (page.location != null && page.location !== '') || (page.kind === 'location' && Number.isFinite(page.lat) && Number.isFinite(page.lon))),
    mandrake: entries.some(page => String(page.companions || '').trim().length > 0),
    dragonScale: entries.some(page => String(page.weather || '').trim().length > 0),
    feather: allText.length >= 500,
    flower: currentDates.includes(today) && [...currentDates, ...historyDates].includes(yesterday),
    berry: allText.split('!').length - 1 >= 5 * pageCount,
    phoenixAsh: avgEmotionIntensity !== null && avgEmotionIntensity >= 3,
    lavender: avgEmotionIntensity !== null && avgEmotionIntensity <= 2,
    amber: pageCount >= 2 && Math.abs(posCount - negCount) <= 1,
    moonstone: pageCount >= 2 && posCount >= negCount + 2,
  };
  return ingredientRuleOrder.filter(key => matches[key]).slice(0, 8);
}
