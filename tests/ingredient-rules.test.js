import test from 'node:test';
import assert from 'node:assert/strict';
import { matchedIngredientKeys, ingredientRuleOrder } from '../web/ingredient-rules.js';

const today = '2026-12-19';
const page = (values = {}) => ({ kind: 'text', story: '하루', date: today, mood: '놀람', intensity: 2.5, ...values });

test('첨부와 기록 필드가 맞으면 해당 재료를 각각 만든다', () => {
  const keys = matchedIngredientKeys([
    page({ kind: 'voice', blob: {}, story: '첫 장' }),
    page({ kind: 'photo', blob: {}, story: '둘째 장' }),
    page({ kind: 'location', location: '서울', weather: '비', companions: '친구', story: '셋째 장' }),
  ], [], today);
  assert.deepEqual(keys, ['snailShell', 'toadEye', 'spiderSilk', 'batWing', 'mandrake', 'dragonScale', 'amber']);
});

test('문장 길이와 문장 부호, 감정 강도의 경계값을 적용한다', () => {
  const text = '?'.repeat(3) + '!'.repeat(5) + '가'.repeat(492);
  assert.deepEqual(matchedIngredientKeys([page({ story: text, intensity: 3 })], [], today),
    ['toadstool', 'feather', 'berry', 'phoenixAsh']);
  assert.deepEqual(matchedIngredientKeys([page({ story: '가'.repeat(499), intensity: 2.01 })], [], today), []);
  assert.deepEqual(matchedIngredientKeys([page({ intensity: 2 })], [], today), ['lavender']);
});

test('긍정·부정·중립 감정으로 어두움, 균형, 따뜻함을 판정한다', () => {
  assert.deepEqual(matchedIngredientKeys([page({ mood: '두려움' }), page({ mood: '슬픔' })], [], today), ['wolfsbane']);
  assert.deepEqual(matchedIngredientKeys([page({ mood: '기쁨' }), page({ mood: '애정·유대' })], [], today), ['moonstone']);
  assert.deepEqual(matchedIngredientKeys([page(), page()], [], today), ['amber']);
});

test('이전 기록과 어제·오늘 기록 날짜를 구분한다', () => {
  assert.deepEqual(matchedIngredientKeys([page()], [{ record_date: '2026-12-11' }], today), ['leaf']);
  assert.deepEqual(matchedIngredientKeys([page()], [{ record_date: '2026-12-18' }], today), ['flower']);
  assert.deepEqual(matchedIngredientKeys([page({ date: '2026-12-18' })], [{ record_date: today }], today), []);
});

test('맞는 조건이 없으면 0개, 여러 개면 문서 순서대로 최대 8개다', () => {
  assert.deepEqual(matchedIngredientKeys([page()], [], today), []);
  const many = [
    page({ kind: 'voice', blob: {}, date: '2026-12-18', mood: '두려움', intensity: 4, story: '?'.repeat(9) + '!'.repeat(15) + '가'.repeat(500) }),
    page({ kind: 'photo', blob: {}, mood: '슬픔', intensity: 4 }),
    page({ kind: 'location', location: '서울', weather: '비', companions: '친구', mood: '분노', intensity: 4 }),
  ];
  const result = matchedIngredientKeys(many, [{ record_date: '2026-12-10' }], today);
  assert.deepEqual(result, ingredientRuleOrder.slice(0, 8));
});
