import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DATA_BASE_URL,
  DATA_INDEX,
  isRemoteDataSourceConfigured,
  resolveDataUrl,
} from './dataset';
import { resolveCountyWindDirection } from './wind';
import {
  buildAggregatesFromDaily,
  cleanMoenvValue,
  computeHourlyAqi,
  ingestCsvText,
  normalizeCounty,
  resolveCountyWindDirection as resolveCountyWindForImport,
} from '../scripts/import-moenv-history.mjs';

test('dataset base URL defaults to /data and resolves Cloudflare R2 URLs safely', () => {
  assert.equal(DATA_BASE_URL, '/data');
  assert.equal(isRemoteDataSourceConfigured('/data'), false);
  assert.equal(
    isRemoteDataSourceConfigured('https://air-data.chronicle.tw/data'),
    true
  );

  assert.equal(resolveDataUrl('index.json'), '/data/index.json');
  assert.equal(
    resolveDataUrl('/daily/2026-11-30.json', 'https://air-data.chronicle.tw/data/'),
    'https://air-data.chronicle.tw/data/daily/2026-11-30.json'
  );
  assert.throws(() => resolveDataUrl('../secret.json'));
  assert.equal(DATA_INDEX.dataMode, 'seed');
});

test('cleanMoenvValue filters MOENV invalid flags and normalizes county names to 臺', () => {
  for (const bad of ['#', '*', 'x', 'X', 'A', '-', 'NR', 'ND', '-999', '', '18#', '24*', '-3']) {
    assert.equal(cleanMoenvValue(bad), null, `應過濾無效值：${bad}`);
  }
  assert.equal(cleanMoenvValue('15.4'), 15.4);
  assert.equal(cleanMoenvValue('0'), 0);

  assert.equal(normalizeCounty('台北市'), '臺北市');
  assert.equal(normalizeCounty('台中市'), '臺中市');
  assert.equal(normalizeCounty('台南市'), '臺南市');
  assert.equal(normalizeCounty('台東縣'), '臺東縣');
  assert.equal(normalizeCounty('台北縣'), '新北市');
});

test('import-moenv-history ingests wide & long CSV dynamically and preserves null PM2.5 for early years', () => {
  const dailyBucket = new Map();
  const stationCountyMap = new Map([
    ['中山', '臺北市'],
    ['前金', '高雄市'],
  ]);

  // 模擬 2005 年早期尚未建置 PM2.5 測站之長表（僅有 O3、NO2、PM10），以及 2018 年完整寬表
  const longCsv2005 = [
    'sitename,county,monitordate,pm2.5,pm10,o3,no2,so2,co,wind_direc,wind_speed',
    '中山,台北市,2005-01-15 08:00,#,52,38,24.5,3.1,0.55,45,3.2',
    '前金,高雄市,2005-01-15 08:00,NR,98,42,21.0,4.8,0.62,315,2.1',
  ].join('\n');

  const wideCsv2018 = [
    '測站,縣市,日期,測項,00,01,02,03,04,05,06,07,08,09,10,11,12',
    '前金,高雄市,2018/11/10,PM2.5,28,27,26,*,25,24,23,22,38,40,35,30,28',
    '前金,高雄市,2018/11/10,O3,30,29,28,27,26,25,24,32,48,55,62,68,64',
    '前金,高雄市,2018/11/10,NO2,18,17,16,15,15,16,20,25,28,24,20,18,17',
  ].join('\n');

  const count1 = ingestCsvText(longCsv2005, dailyBucket, stationCountyMap);
  const count2 = ingestCsvText(wideCsv2018, dailyBucket, stationCountyMap);
  assert.ok(count1 >= 2);
  assert.ok(count2 >= 20);

  const { dailyFiles, termsMonthlyFile, yearlyTrendsFile, indexFile } =
    buildAggregatesFromDaily(dailyBucket) as unknown as {
      dailyFiles: Map<string, unknown>;
      termsMonthlyFile: {
        counties: Record<string, { terms: Record<string, { pm25Avg: number }> }>;
      };
      yearlyTrendsFile: {
        counties: Record<
          string,
          { years: Array<{ year: number; pm25Avg: number | null; o3Avg: number | null }> }
        >;
      };
      indexFile: {
        dataMode: string;
        availableDates: Record<string, string[]>;
      };
    };

  assert.equal(indexFile.dataMode, 'live');
  assert.ok(dailyFiles.has('2005-01-15'));
  assert.ok(dailyFiles.has('2018-11-10'));
  assert.ok(indexFile.availableDates['2018-11-10'].includes('08'));

  // 2005 年應動態出現於 yearly_trends.json，且 PM2.5 安全輸出為 null（非 0 或 NaN）
  const tpe2005 = yearlyTrendsFile.counties['臺北市'].years.find((y) => y.year === 2005);
  assert.ok(tpe2005);
  assert.equal(tpe2005.pm25Avg, null);
  assert.equal(tpe2005.o3Avg, 38);

  // 2018 年高雄市應落入 2014-2018 法定任期且 PM2.5 > 0
  const khhTerm1 = termsMonthlyFile.counties['高雄市'].terms['2014-2018'];
  assert.ok(khhTerm1);
  assert.ok(khhTerm1.pm25Avg > 20);
  const hourlyAqi = computeHourlyAqi({
    pm25: 38,
    pm10: null,
    o3: 48,
    no2: 28,
    so2: null,
    co: null,
  });
  assert.ok(hourlyAqi !== null && hourlyAqi > 100);
});

test('匯入腳本的縣市風向規則與 lib/wind.ts 一致，並區分靜風與缺值', () => {
  const cases = [
    [{ wd: 45, ws: 3 }, { wd: 350, ws: 3 }, { wd: 10, ws: 3 }],
    [{ wd: 0, ws: 2 }, { wd: 179, ws: 3 }],
    [{ wd: 90, ws: null }, { wd: 0, ws: 3 }],
    [{ wd: 90, ws: 0.4 }, { wd: 200, ws: 0 }],
    [{ wd: null, ws: 2 }],
    [],
  ];
  for (const samples of cases) {
    const { direction, missing } = resolveCountyWindDirection(samples);
    assert.equal(resolveCountyWindForImport(samples), missing ? null : (direction ?? 0));
  }

  const bucket = new Map();
  ingestCsvText(
    [
      'sitename,county,monitordate,pm2.5,pm10,o3,no2,so2,co,wind_direc,wind_speed',
      '中山,臺北市,2026-01-15 08:00,10,20,30,10,1,0.3,90,0',
      '前金,高雄市,2026-01-15 08:00,10,20,30,10,1,0.3,,2.1',
    ].join('\n'),
    bucket,
    new Map()
  );
  const { dailyFiles } = buildAggregatesFromDaily(bucket) as unknown as {
    dailyFiles: Map<
      string,
      { hours: Record<string, { counties: Record<string, { wd: number; missing?: string[] }> }> }
    >;
  };
  const { counties } = dailyFiles.get('2026-01-15')!.hours['08'];
  assert.equal(counties['臺北市'].wd, 0);
  assert.equal(counties['臺北市'].missing, undefined);
  assert.deepEqual(counties['高雄市'].missing, ['wd']);
});
