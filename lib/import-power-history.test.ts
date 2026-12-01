import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPowerHistoryMixFromCsvs, normalizeCountyName } from '../scripts/import-power-history.mjs';

test('normalizeCountyName 正確將縣市「台」字正規化為「臺」', () => {
  assert.equal(normalizeCountyName('台北市'), '臺北市');
  assert.equal(normalizeCountyName('台中市'), '臺中市');
  assert.equal(normalizeCountyName('台南市'), '臺南市');
  assert.equal(normalizeCountyName('台東縣'), '臺東縣');
  assert.equal(normalizeCountyName('彰化縣'), '彰化縣');
});

test('buildPowerHistoryMixFromCsvs 支援動態年份區間、排碳係數與縣市綠電轉換', () => {
  const generationMixCsv = [
    '年份,核能占比,燃煤占比,燃氣占比,再生能源占比,其他占比,電力排碳係數,再生能源總裝置容量,部分年度',
    '2012,18.1,48.5,26.2,3.4,3.8,0.532,3700,false',
    '2025,1.3,35.4,45.8,15.4,2.1,0.452,24450,false',
    '2027,0.0,29.5,49.0,19.8,1.7,0.415,30200,true',
  ].join('\n');

  const countyRenewablesCsv = [
    '年份,縣市,太陽能,風力,水力',
    '2012,台南市,90,0,50',
    '2012,彰化縣,60,120,0',
    '2027,台南市,4900,0,58',
    '2027,彰化縣,2600,3100,0',
  ].join('\n');

  const result = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    countyRenewablesCsv,
  });

  assert.equal(result.dataMode, 'live');
  assert.deepEqual(
    result.years.map((y: { year: number }) => y.year),
    [2012, 2025, 2027]
  );
  assert.equal(result.years[2].carbonFactorKgPerKwh, 0.415);
  assert.equal(result.years[2].isPartialYear, true);
  assert.equal(result.countyRenewables2014['臺南市'].solarMW, 90);
  assert.equal(result.countyRenewables2014['臺南市'].dominantSource, '太陽能');
  assert.equal(result.countyRenewables2026['彰化縣'].windMW, 3100);
  assert.equal(result.countyRenewables2026['彰化縣'].totalMW, 5700);
  assert.equal(result.countyRenewables2026['彰化縣'].dominantSource, '風力');
  assert.equal(Object.keys(result.countyRenewables2026).length, 22);
});
