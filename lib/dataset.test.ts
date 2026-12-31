import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCountyAirAttribution } from './air-attribution';
import {
  clearPowerHistoryCache,
  DATA_INDEX,
  describeObservationStatus,
  fetchAirCemsSummaryWithStatus,
  fetchAirForecast,
  fetchDailyDataset,
  fetchDataIndex,
  fetchPowerDaily,
  fetchPowerDailyValidatedResult,
  fetchPowerHistoryIndexWithStatus,
  fetchPowerLive,
  fetchPowerMonthlyAggregateResult,
  getLatestAvailableSlot,
  getPreviousAvailableSlot,
  getTaiwanTodayIsoDate,
  isValidCemsSummaryFile,
} from './dataset';
import cemsSeedJson from '../public/data/air/cems-summary.json';

test('getLatestAvailableSlot 自動從 availableDates 鎖定最新日期與最新有效小時', () => {
  const latestSeed = getLatestAvailableSlot(DATA_INDEX.availableDates);
  assert.ok(latestSeed);
  assert.equal(latestSeed.date, '2026-11-30');
  assert.equal(latestSeed.hour, '21');

  const customDates = {
    '2026-04-12': ['06', '09', '23'],
    '2026-04-15': ['03', '14', '08'],
    '2026-04-14': ['21'],
  };
  assert.deepEqual(getLatestAvailableSlot(customDates), {
    date: '2026-04-15',
    hour: '14',
  });
});

test('getPreviousAvailableSlot 挑選同日較早時段或前一日有效時段做為對比基準', () => {
  const prev = getPreviousAvailableSlot(DATA_INDEX.availableDates, {
    date: '2026-11-30',
    hour: '21',
  });
  assert.equal(prev.date, '2026-11-30');
  assert.notEqual(prev.hour, '21');
  assert.ok(DATA_INDEX.availableDates['2026-11-30'].includes(prev.hour));

  const singleHourDates = {
    '2026-04-14': ['12', '18'],
    '2026-04-15': ['07'],
  };
  assert.deepEqual(getPreviousAvailableSlot(singleHourDates, { date: '2026-04-15', hour: '07' }), {
    date: '2026-04-14',
    hour: '18',
  });
});

test('describeObservationStatus 嚴格區分 seed 示範觀測基準、live 當日即時觀測與非當日即時同步', () => {
  const fixedNow = new Date('2026-12-01T06:00:00Z'); // 臺灣時間 2026-12-01 14:00
  assert.equal(getTaiwanTodayIsoDate(fixedNow), '2026-12-01');

  const seedStatus = describeObservationStatus({
    dataMode: 'seed',
    lastUpdated: '2026-12-01T14:00:00+08:00',
    selectedDate: '2026-12-01',
    now: fixedNow,
  });
  assert.equal(seedStatus.isSeedMode, true);
  assert.equal(seedStatus.isLiveToday, false);
  assert.equal(seedStatus.benchmarkLabel, '示範觀測基準');

  const liveTodayStatus = describeObservationStatus({
    dataMode: 'live',
    lastUpdated: '2026-12-01T14:00:00+08:00',
    selectedDate: '2026-12-01',
    now: fixedNow,
  });
  assert.equal(liveTodayStatus.isSeedMode, false);
  assert.equal(liveTodayStatus.isLiveToday, true);
  assert.equal(liveTodayStatus.badgeLabel, '今日即時觀測');
  assert.equal(liveTodayStatus.benchmarkLabel, '今日即時觀測');

  const liveEarlierStatus = describeObservationStatus({
    dataMode: 'live',
    lastUpdated: '2026-11-30T21:00:00+08:00',
    selectedDate: '2026-11-30',
    now: fixedNow,
  });
  assert.equal(liveEarlierStatus.isSeedMode, false);
  assert.equal(liveEarlierStatus.isLiveToday, false);
  assert.equal(liveEarlierStatus.badgeLabel, '即時資料已同步');
  assert.equal(liveEarlierStatus.benchmarkLabel, '即時觀測基準');
});

test('fetchDataIndex / fetchDailyDataset / fetchAirForecast / fetchPowerLive / fetchPowerDaily 一律附帶 cache: no-store 防快取', async () => {
  const capturedCalls: { url: string; cache?: RequestCache }[] = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    capturedCalls.push({ url, cache: init?.cache });
    return new Response(null, { status: 404 });
  }) as typeof fetch;

  try {
    await fetchDataIndex('https://air-data.chronicle.tw/data');
    await fetchDailyDataset('2026-11-30', 'https://air-data.chronicle.tw/data');
    // 遠端讀取失敗時回傳 null，不退回內建示範預報
    assert.equal(await fetchAirForecast('https://air-data.chronicle.tw/data'), null);
    await fetchPowerLive('https://air-data.chronicle.tw/data');
    await fetchPowerDaily('2026-12-01', 'https://air-data.chronicle.tw/data');
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(capturedCalls.length, 5);
  for (const call of capturedCalls) {
    assert.equal(call.cache, 'no-store', `${call.url} 必須設定 cache: 'no-store'`);
  }
});

test('fetchAirForecast 接受新舊格式，格式不符或連線失敗時回傳 null', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  const load = (body: string) => {
    globalThis.fetch = (async () => new Response(body, { status: 200 })) as typeof fetch;
    return fetchAirForecast('https://air-data.chronicle.tw/data');
  };
  const legacy = {
    schemaVersion: '1.0',
    dataMode: 'live',
    fetchedAt: '2026-12-25T04:15:00.000Z',
    sourceUpdatedAt: '2026-12-25T02:30:00.000Z',
    content: '25日中南部污染物稍易累積。',
    driverTags: [{ id: 'transboundary_dust', label: '境外移入／沙塵' }],
    areas: { 高屏: [] },
    sandstorm: { active: false, publishTime: null, title: '', content: '', areas: [] },
    sourceAttribution: '環境部',
  };

  // 舊檔：有 driverTags、沒有 contentByDate，引擎仍能取得當日敘述
  const forecast = await load(JSON.stringify(legacy));
  assert.ok(forecast);
  const result = buildCountyAirAttribution({
    countyName: '高雄市',
    reading: { aqi: 90, pm25: 30, pm10: 50, o3: 30, no2: 10, so2: 2, co: 0.3, wd: 20, ws: 2.5 },
    date: '2026-12-25',
    forecast,
  });
  assert.deepEqual(
    result.layers.atmosphere.regional.signals.map((s) => s.kind),
    ['accumulation']
  );
  assert.ok(
    await load(JSON.stringify({ ...legacy, contentByDate: { '2026-12-25': '污染物易累積' } }))
  );

  for (const broken of [
    null,
    [],
    {},
    { ...legacy, fetchedAt: '不是時間' },
    { ...legacy, content: undefined },
    { ...legacy, areas: { 高屏: {} } },
    { ...legacy, contentByDate: { '2026-12-25': 1 } },
    { ...legacy, dataMode: 'unknown' },
  ]) {
    assert.equal(await load(JSON.stringify(broken)), null, JSON.stringify(broken));
  }
  assert.equal(await load('<html>'), null);

  globalThis.fetch = (async () => {
    throw new Error('離線');
  }) as typeof fetch;
  assert.equal(await fetchAirForecast('https://air-data.chronicle.tw/data'), null);
});

test('電力歷史載入器嚴禁 seed/live 混源、區分 404 與錯誤、快取鍵隨 indexRevision 失效並擋重複小時', async (t) => {
  const originalFetch = globalThis.fetch;
  clearPowerHistoryCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearPowerHistoryCache();
  });

  // 遠端索引壞檔應誠實標示 isFallback=true 且 status=error，回退內建 seed
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ schemaVersion: '1.0', dataMode: 'live', broken: true }), {
      status: 200,
    })) as typeof fetch;
  const badIdx = await fetchPowerHistoryIndexWithStatus('https://air-data.chronicle.tw/data');
  assert.equal(badIdx.status, 'error');
  assert.equal(badIdx.isFallback, true);
  assert.equal(badIdx.data.dataMode, 'seed');

  // 月檔若回傳 seed 但期待 live，必須攔截回傳 error（嚴禁混源）
  const seedMonth = {
    schemaVersion: '1.0',
    dataMode: 'seed',
    month: '2026-11',
    updatedAt: '2026-12-01T00:00:00.000Z',
    days: {},
  };
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(seedMonth), { status: 200 })) as typeof fetch;
  const mixedRes = await fetchPowerMonthlyAggregateResult('2026-11', {
    baseUrl: 'https://air-data.chronicle.tw/data',
    expectedDataMode: 'live',
    indexRevision: 'rev-1',
  });
  assert.equal(mixedRes.status, 'error');

  // 404 回傳 not_found，不可誤報為 error
  globalThis.fetch = (async () => new Response(null, { status: 404 })) as typeof fetch;
  const notFoundRes = await fetchPowerMonthlyAggregateResult('2026-10', {
    baseUrl: 'https://air-data.chronicle.tw/data',
    expectedDataMode: 'live',
    indexRevision: 'rev-1',
  });
  assert.equal(notFoundRes.status, 'not_found');

  // 快取鍵隨 indexRevision 失效
  let fetchCount = 0;
  const validLiveMonth = { ...seedMonth, dataMode: 'live' };
  globalThis.fetch = (async () => {
    fetchCount += 1;
    return new Response(JSON.stringify(validLiveMonth), { status: 200 });
  }) as typeof fetch;
  await fetchPowerMonthlyAggregateResult('2026-11', {
    baseUrl: 'https://air-data.chronicle.tw/data',
    expectedDataMode: 'live',
    indexRevision: 'rev-1',
  });
  await fetchPowerMonthlyAggregateResult('2026-11', {
    baseUrl: 'https://air-data.chronicle.tw/data',
    expectedDataMode: 'live',
    indexRevision: 'rev-1',
  });
  assert.equal(fetchCount, 1, '同 indexRevision 應命中快取');
  await fetchPowerMonthlyAggregateResult('2026-11', {
    baseUrl: 'https://air-data.chronicle.tw/data',
    expectedDataMode: 'live',
    indexRevision: 'rev-2',
  });
  assert.equal(fetchCount, 2, 'indexRevision 更新後快取應失效重抓');

  // 逐時日檔若含有重複小時必須攔截
  const dupHourDaily = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-12-30',
    scenarioTitle: '',
    scenarioNote: '',
    hours: [
      { hour: '08', totalLoadMW: 1000, reserveMarginPct: 10, gasMW: 1000, coalMW: 0, solarMW: 0, windMW: 0, hydroPumpedMW: 0, nuclearMW: 0, cogenMW: 0, storageMW: 0, pumpedMode: 'standby' },
      { hour: '08', totalLoadMW: 1000, reserveMarginPct: 10, gasMW: 1000, coalMW: 0, solarMW: 0, windMW: 0, hydroPumpedMW: 0, nuclearMW: 0, cogenMW: 0, storageMW: 0, pumpedMode: 'standby' },
    ],
  };
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(dupHourDaily), { status: 200 })) as typeof fetch;
  const dupRes = await fetchPowerDailyValidatedResult('2026-12-30', {
    baseUrl: 'https://air-data.chronicle.tw/data',
    expectedDataMode: 'live',
    indexRevision: 'rev-1',
  });
  assert.equal(dupRes.status, 'error');

  // useSeedOnly 讀取內建 2026-12-31 示範日檔與 2026-12 月檔
  const seedDailyRes = await fetchPowerDailyValidatedResult('2026-12-31', {
    expectedDataMode: 'seed',
    indexRevision: 'seed',
    useSeedOnly: true,
  });
  assert.equal(seedDailyRes.status, 'ok');
  const seedMonthRes = await fetchPowerMonthlyAggregateResult('2026-12', {
    expectedDataMode: 'seed',
    indexRevision: 'seed',
    useSeedOnly: true,
  });
  assert.equal(seedMonthRes.status, 'ok');

  // M4: useSeedOnly=true 但 expectedDataMode='live' 時必須拒絕回傳示範資料
  const refusedSeedMonth = await fetchPowerMonthlyAggregateResult('2026-12', {
    expectedDataMode: 'live',
    indexRevision: 'rev-1',
    useSeedOnly: true,
  });
  assert.equal(refusedSeedMonth.status, 'error');
  const refusedSeedDaily = await fetchPowerDailyValidatedResult('2026-12-31', {
    expectedDataMode: 'live',
    indexRevision: 'rev-1',
    useSeedOnly: true,
  });
  assert.equal(refusedSeedDaily.status, 'error');
});

test('fetchAirCemsSummaryWithStatus 以 schemaVersion 1.1 攔截舊版 1.0 誤判檔，且帶 cache: no-store', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const capturedCaches: Array<RequestCache | undefined> = [];
  const baseValid = {
    schemaVersion: '1.1',
    dataMode: 'live',
    fetchedAt: '2026-12-31T03:15:00.000Z',
    sourceUpdatedAt: '2026-12-31T00:00:00.000Z',
    latestDataHour: '2026-12-31 08:00',
    totalOperatingStacks: 100,
    totalExceededCount: 1,
    totalNearLimitCount: 0,
    byCounty: {},
    byPlant: {},
    sourceAttribution: '環境部',
    disclaimer: '免責說明',
  };

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    capturedCaches.push(init?.cache);
    return new Response(JSON.stringify({ ...baseValid, schemaVersion: '1.0' }), { status: 200 });
  }) as typeof fetch;
  const legacyRes = await fetchAirCemsSummaryWithStatus('https://air-data.chronicle.tw/data');
  assert.equal(legacyRes.status, 'legacy_version');
  assert.equal(capturedCaches[0], 'no-store');

  globalThis.fetch = (async () =>
    new Response(JSON.stringify(baseValid), { status: 200 })) as typeof fetch;
  const okRes = await fetchAirCemsSummaryWithStatus('https://air-data.chronicle.tw/data');
  assert.equal(okRes.status, 'ok');

  globalThis.fetch = (async () => new Response(null, { status: 404 })) as typeof fetch;
  assert.equal((await fetchAirCemsSummaryWithStatus('https://air-data.chronicle.tw/data')).status, 'not_found');

  globalThis.fetch = (async () => {
    throw new Error('offline');
  }) as typeof fetch;
  assert.equal((await fetchAirCemsSummaryWithStatus('https://air-data.chronicle.tw/data')).status, 'error');

  // H1: 巢狀欄位損壞必須被攔截回傳 error，不可讓前端渲染崩潰
  const sampleAnomaly = {
    cno: 'E1',
    abbr: '廠',
    county: '高雄市',
    polNo: 'P1',
    itemDesc: 'SO2',
    value: 10,
    std: 20,
    unit: 'ppm',
    ratio: 0.5,
    status: 'near_limit',
    statusDesc: '正常',
    industry: 'industry',
  };
  const sampleCounty = {
    county: '高雄市',
    operatingStacks: { power: 0, industry: 1, incinerator: 0, total: 1 },
    exceededCount: 0,
    exceededItems: [],
    nearLimitCount: 0,
    nearLimitItems: [],
    flareActiveCount: 0,
    flareAbnormalCount: 0,
    flareItems: [],
  };
  for (const broken of [
    { ...baseValid, latestDataHour: {} },
    { ...baseValid, latestDataHour: 'abc' },
    { ...baseValid, byCounty: { 高雄市: {} } },
    { ...baseValid, byPlant: { x: null } },
    { ...baseValid, byCounty: { 高雄市: { ...sampleCounty, exceededItems: [{ ...sampleAnomaly, ratio: {} }] } } },
    { ...baseValid, byCounty: { 高雄市: { ...sampleCounty, exceededItems: [{ ...sampleAnomaly, industry: 1 }] } } },
    { ...baseValid, byCounty: { 高雄市: { ...sampleCounty, exceededItems: [{ ...sampleAnomaly, statusDesc: null }] } } },
    {
      ...baseValid,
      byCounty: {
        高雄市: {
          ...sampleCounty,
          flareItems: [{ cno: 'E1', abbr: '廠', county: '高雄市', polNo: 'F1', status: 'active', statusDesc: '啟用', flowRate: { toString: null } }],
        },
      },
    },
  ]) {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify(broken), { status: 200 })) as typeof fetch;
    assert.equal((await fetchAirCemsSummaryWithStatus('https://air-data.chronicle.tw/data')).status, 'error');
  }

  // L2: 內建示範 cems-summary.json 通過完整驗證，且 totalOperatingStacks 與各縣市加總一致
  assert.equal(isValidCemsSummaryFile(cemsSeedJson), true);
  const summed = Object.values(cemsSeedJson.byCounty).reduce(
    (acc, c) => acc + c.operatingStacks.total,
    0
  );
  assert.equal(cemsSeedJson.totalOperatingStacks, summed);
});
