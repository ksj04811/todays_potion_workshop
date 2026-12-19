import test from 'node:test';
import assert from 'node:assert/strict';
import { usableUrl } from '../web/media.js';
import { ingredients, ingredientKeys } from '../web/data.js';

test('외부 링크는 웹 주소만 받아들인다', () => {
  assert.equal(usableUrl('https://example.com/video'), 'https://example.com/video');
  assert.equal(usableUrl('javascript:alert(1)'), null);
  assert.equal(usableUrl('file:///private'), null);
});

test('16종 재료에 문학 버전 등록 조건 설명이 붙는다', () => {
  assert.equal(ingredientKeys.length, 16);
  assert.equal(new Set(ingredientKeys).size, 16);
  for (const key of ingredientKeys) {
    assert.ok(ingredients[key].art.endsWith('.webp'));
    assert.ok(ingredients[key].criterion);
  }
  assert.equal(ingredients.snailShell.criterion, '눈으로 담을 수 없는 그날의 울림을 소리로 간직할 때');
  assert.equal(ingredients.toadEye.criterion, '스쳐 가는 찰나의 장면을 빛과 영상으로 붙잡아 둘 때');
  assert.equal(ingredients.spiderSilk.criterion, '짧은 한 장으로는 다 담기지 않아 이야기가 길게 엮일 때');
});
