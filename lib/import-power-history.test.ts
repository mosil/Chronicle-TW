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

const ALL_22_COUNTIES = [
  '臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市',
  '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣',
  '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣',
];

function makeFullCountyCsv(years: number[]) {
  const rows = ['年份,縣市,太陽能,風力,水力'];
  for (const yr of years) {
    for (const county of ALL_22_COUNTIES) {
      rows.push(`${yr},${county},100,20,10`);
    }
  }
  return rows.join('\n');
}

test('buildPowerHistoryMixFromCsvs 沿用 seed 基準時誠實維持 seed，完全覆蓋或沿用 live 時才標 live', () => {
  const generationMixCsv = [
    '年份,核能占比,燃煤占比,燃氣占比,再生能源占比,其他占比,電力排碳係數,再生能源總裝置容量',
    '2014,16.3,46.9,29.8,3.8,3.2,0.521,4070',
    '2026,0.0,32.0,47.5,18.2,2.3,0.435,28000',
  ].join('\n');

  const seedBaseline = {
    schemaVersion: '1.0',
    dataMode: 'seed',
    countyRenewables2014: {
      臺北市: { solarMW: 10, windMW: 0, hydroMW: 0, totalMW: 10, dominantSource: '太陽能' },
    },
    countyRenewables2026: {
      臺北市: { solarMW: 80, windMW: 0, hydroMW: 0, totalMW: 80, dominantSource: '太陽能' },
    },
    unitEvents: [{ id: 'ev-seed', title: '示範事件' }],
  };

  // 1. 缺縣市 CSV + 缺事件 → 兩項皆沿用 seed
  const bothFallback = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    fallbackBaseline: seedBaseline,
  });
  assert.equal(bothFallback.dataMode, 'seed');
  assert.match(bothFallback.dataNotice, /縣市再生能源裝置容量與機組事件/);

  // 2. 縣市僅含部分且臺北市缺列（實際沿用 seed）+ 明確傳入空事件陣列
  const partialCounty = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    countyRenewablesCsv: '年份,縣市,太陽能,風力,水力\n2014,彰化縣,60,120,0\n2026,彰化縣,260,310,0',
    fallbackBaseline: seedBaseline,
    unitEvents: [],
  });
  assert.equal(partialCounty.dataMode, 'seed');
  assert.match(partialCounty.dataNotice, /縣市再生能源裝置容量/);
  assert.doesNotMatch(partialCounty.dataNotice, /機組事件/);

  // 3. 完整 22 縣市但省略 unitEvents（沿用非空 seed 事件）
  const eventsFallback = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    countyRenewablesCsv: makeFullCountyCsv([2014, 2026]),
    fallbackBaseline: seedBaseline,
  });
  assert.equal(eventsFallback.dataMode, 'seed');
  assert.match(eventsFallback.dataNotice, /機組事件/);

  // 4. 完整 22 縣市 + 明確傳入 unitEvents → 純 live
  const fullLive = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    countyRenewablesCsv: makeFullCountyCsv([2014, 2026]),
    fallbackBaseline: seedBaseline,
    unitEvents: [{ id: 'ev-live', title: '官方事件' }],
  });
  assert.equal(fullLive.dataMode, 'live');

  // 5. 無效縣市列（三欄皆非數值）應略過，且單一年度兩端一致不虛構差異
  const invalidAndSingleYear = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    countyRenewablesCsv: [
      '年份,縣市,太陽能,風力,水力',
      '2025,臺中市,N/A,-,null',
      '2025,臺南市,500,0,10',
    ].join('\n'),
    fallbackBaseline: seedBaseline,
    unitEvents: [],
  });
  assert.equal(invalidAndSingleYear.dataMode, 'seed');
  assert.deepEqual(
    invalidAndSingleYear.countyRenewables2014['臺北市'],
    invalidAndSingleYear.countyRenewables2026['臺北市']
  );
  assert.equal(invalidAndSingleYear.countyRenewables2026['臺中市'].totalMW, 0);

  // 6. 沿用既有 live 基準 → 仍維持 live
  const fromLiveBaseline = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    countyRenewablesCsv: makeFullCountyCsv([2014, 2026]),
    fallbackBaseline: { ...seedBaseline, dataMode: 'live' },
  });
  assert.equal(fromLiveBaseline.dataMode, 'live');

  // 7. 單一年度且 2026 基準為空物件時，必須逐縣市退回 2014 基準並維持 seed
  const singleYear2014Fallback = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    countyRenewablesCsv: [
      '年份,縣市,太陽能,風力,水力',
      '2025,臺北市,N/A,-,null',
      '2025,臺南市,500,0,10',
    ].join('\n'),
    fallbackBaseline: {
      schemaVersion: '1.0',
      dataMode: 'seed',
      countyRenewables2014: {
        臺北市: { solarMW: 10, windMW: 0, hydroMW: 0, totalMW: 10, dominantSource: '太陽能' },
      },
      countyRenewables2026: {},
      unitEvents: [],
    },
    unitEvents: [],
  });
  assert.equal(singleYear2014Fallback.dataMode, 'seed');
  assert.equal(singleYear2014Fallback.countyRenewables2014['臺北市'].totalMW, 10);
  assert.equal(singleYear2014Fallback.countyRenewables2026['臺北市'].totalMW, 10);
});
