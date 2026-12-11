import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePhoto, centralCrop, extractPalette } from '../web/colors.js';
import { makeDefaultCopy } from '../web/data.js';

test('사진 중앙 60%를 시각 분석 대상으로 사용한다', () => {
  assert.deepEqual(centralCrop(1000, 500), { x: 200, y: 100, width: 600, height: 300 });
});

test('대표색을 많아야 세 가지 추리고 투명 픽셀은 무시한다', () => {
  const pixels = new Uint8ClampedArray([
    255, 0, 0, 255, 255, 0, 0, 255,
    0, 0, 255, 255, 0, 255, 0, 0,
  ]);
  const palette = extractPalette(pixels, 2, 2);
  assert.ok(palette.length >= 2 && palette.length <= 3);
  assert.ok(palette.includes('#ff0000'));
  assert.ok(palette.includes('#0000ff'));
  assert.ok(!palette.includes('#00ff00'));
});

test('AI 없이도 편집 가능한 기본 포션 문구를 만든다', () => {
  const copy = makeDefaultCopy({ palette: ['#7a56ae'], emotion: '설렘', ingredients: { berry: 2, leaf: 0, flower: 1 } });
  assert.match(copy.title, /설렘/);
  assert.match(copy.effect, /밤그늘 열매/);
  assert.match(copy.effect, /달꽃/);
});

test('사진이 아닌 파일에는 입력 오류를 돌려준다', async () => {
  await assert.rejects(analyzePhoto({ type: 'text/plain', size: 10 }), /이미지 파일/);
});
