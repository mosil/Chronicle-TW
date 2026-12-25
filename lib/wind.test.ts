import test from 'node:test';
import assert from 'node:assert/strict';
import { averageWindDirection, computeWindVectorMean, resolveCountyWindDirection } from './wind';

test('averageWindDirection 跨 0°/360° 時採向量平均', () => {
  assert.equal(averageWindDirection([350, 10]), 0);
  assert.equal(averageWindDirection([80, 100]), 90);
  // 2026-12-25 12 時臺南三站皆吹偏北風，算術平均會誤得約 217°
  assert.equal(averageWindDirection([346, 316, 350]), 337);
});

test('averageWindDirection 無有效值或風向完全抵銷時回傳 null', () => {
  assert.equal(averageWindDirection([]), null);
  assert.equal(averageWindDirection([Number.NaN]), null);
  assert.equal(averageWindDirection([0, 180]), null);
});

test('computeWindVectorMean 提供一致度 R', () => {
  assert.deepEqual(computeWindVectorMean([]), { direction: null, consistency: null });
  assert.equal(computeWindVectorMean([340, 340, 340]).direction, 340);
  assert.ok(computeWindVectorMean([340, 340, 340]).consistency! > 0.999);
  assert.ok(computeWindVectorMean([0, 179]).consistency! < 0.01);
});

test('resolveCountyWindDirection 風向幾乎抵銷時不產生兩站都沒吹過的 90°', () => {
  const result = resolveCountyWindDirection([
    { wd: 0, ws: 2 },
    { wd: 179, ws: 3 },
  ]);
  assert.equal(result.direction, 179);
  assert.ok(result.consistency! < 0.3);
  assert.equal(result.missing, false);
});

test('resolveCountyWindDirection 只採風向風速皆有效且 ≥ 0.5 m/s 的測站，並區分靜風與缺值', () => {
  // 甲站 90° 但風速缺值、丙站接近靜風，都不得影響乙站的 0°
  assert.equal(
    resolveCountyWindDirection([
      { wd: 90, ws: null },
      { wd: 0, ws: 3 },
      { wd: 120, ws: 0.4 },
    ]).direction,
    0
  );
  const calm = resolveCountyWindDirection([{ wd: 0, ws: 0 }]);
  assert.deepEqual([calm.direction, calm.missing], [null, false]);
  const absent = resolveCountyWindDirection([{ wd: null, ws: 2 }]);
  assert.deepEqual([absent.direction, absent.missing], [null, true]);
});
