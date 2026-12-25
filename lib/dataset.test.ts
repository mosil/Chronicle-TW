import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCountyAirAttribution } from './air-attribution';
import {
  DATA_INDEX,
  describeObservationStatus,
  fetchAirForecast,
  fetchDailyDataset,
  fetchDataIndex,
  fetchPowerDaily,
  fetchPowerLive,
  getLatestAvailableSlot,
  getPreviousAvailableSlot,
  getTaiwanTodayIsoDate,
} from './dataset';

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
