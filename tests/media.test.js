import test from 'node:test';
import assert from 'node:assert/strict';
import { ingredientFor, ingredientCounts, usableUrl } from '../web/media.js';

test('기록 항목마다 종류에 따라 별도 재료가 생긴다', () => {
  assert.deepEqual(['photo','video','voice','music','location','text'].map(ingredientFor),
    ['flower','flower','berry','berry','leaf','feather']);
  assert.deepEqual(ingredientCounts([
    { kind: 'photo' }, { kind: 'video' }, { kind: 'voice' }, { kind: 'music' },
    { kind: 'location' }, { kind: 'text' }, { kind: 'text' },
  ]), { berry: 2, leaf: 1, flower: 2, feather: 2 });
});

test('외부 링크는 웹 주소만 받아들인다', () => {
  assert.equal(usableUrl('https://example.com/video'), 'https://example.com/video');
  assert.equal(usableUrl('javascript:alert(1)'), null);
  assert.equal(usableUrl('file:///private'), null);
});
