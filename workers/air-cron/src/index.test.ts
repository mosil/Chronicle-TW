import test from 'node:test';
import assert from 'node:assert/strict';
import workerHandler, {
  buildPowerLivePayload,
  extractLatestMoenvPublishTime,
  extractMoenvRecords,
  extractTaipowerSourceUpdatedAt,
  mergePowerDailyHour,
  parseTaipowerPlantLoads,
  parseTaipowerPowerSnapshot,
  parseTaipowerReservePayload,
  readJsonResponse,
  pickMoenvField,
  runHourlySync,
  runMonthlyRollup,
  type DataIndexFile,
  type Env,
  type PowerDailyFile,
  type PowerLiveFile,
} from './index';
import type { YearlyIndexFile } from '../../../lib/index-tiering';
import {
  POWER_HISTORY_ALL_KEY,
  type PowerHistoryIndexFile,
  type PowerMonthlyDailyAggregateFile,
} from '../../../lib/power-history';
import type { StationDaysFile } from '../../../scripts/air-history-stats.mjs';

/**
 * 記憶體版模擬 R2Bucket，供測試雙管線寫入、分層索引與錯誤隔離
 */
function createMemoryR2Bucket() {
  const store = new Map<string, { body: string; cacheControl?: string }>();

  const bucket = {
    async get(key: string) {
      const hit = store.get(key);
      if (!hit) return null;
      return {
        async json() {
          return JSON.parse(hit.body);
        },
        async text() {
          return hit.body;
        },
      };
    },
    async put(
      key: string,
      value: string,
      options?: { httpMetadata?: { cacheControl?: string } }
    ) {
      store.set(key, {
        body: String(value),
        cacheControl: options?.httpMetadata?.cacheControl,
      });
    },
    async list(options?: { prefix?: string; limit?: number; cursor?: string }) {
      const prefix = options?.prefix ?? '';
      const all = Array.from(store.keys())
        .filter((k) => k.startsWith(prefix))
        .sort()
        .map((key) => ({ key }));
      const offset = options?.cursor ? Number(options.cursor) : 0;
      const pageSize = options?.limit ?? all.length;
      const slice = all.slice(offset, offset + pageSize);
      const nextOffset = offset + slice.length;
      const truncated = nextOffset < all.length;
      return {
        objects: slice,
        truncated,
        ...(truncated ? { cursor: String(nextOffset) } : {}),
      };
    },
  } as unknown as R2Bucket;

  return { bucket, store };
}

function buildSampleTaipowerRows(): unknown[] {
  return [
    ['<b>燃氣(LNG)</b>', '<span>大潭#1</span>', '742.7', '668.4', '90.0%', ''],
    ['<b>燃氣(LNG)</b>', '通霄#1', '892.6', '714.1', '80.0%', ''],
    ['<b>燃氣(LNG)</b>', '興達新#1', '1,300.0', '910.0', '70.0%', ''],
    ['<b>燃氣(LNG)</b>', '小計', '20,000.0', '16,000.0', '80.0%', ''],
    ['<b>燃煤(Coal)</b>', '<span>台中#1</span>', '550.0', '440.0', '80.0%', ''],
    ['<b>燃煤(Coal)</b>', '台中#2', '550.0', '330.0', '60.0%', ''],
    ['<b>燃煤(Coal)</b>', '台中小計', '5,500.0', '5,500.0', '100.0%', ''],
    ['<b>燃煤(Coal)</b>', '林口#1', '800.0', '640.0', '80.0%', ''],
    ['<b>太陽能(Solar)</b>', '全臺太陽光電', '13,000.0', '6,200.0', '47.7%', ''],
    ['<b>太陽能(Solar)</b>', '總計', '13,000.0', '6,200.0', '47.7%', ''],
    ['<b>風力(Wind)</b>', '全臺風力發電', '3,500.0', '2,400.0', '68.6%', ''],
    ['<b>水力(Hydro)</b>', '德基', '234.0', '180.0', '76.9%', ''],
    ['<b>抽蓄發電(Pumping Gen)</b>', '明潭#1', '267.0', '200.0', '74.9%', ''],
    ['<b>抽蓄負載(Pumping Load)</b>', '明潭抽水', '1,600.0', '-320.0', '-20.0%', ''],
    ['<b>汽電共生(Co-Gen)</b>', '汽電共生', '1,500.0', '950.0', '63.3%', ''],
    ['<b>燃油(Oil)</b>', '協和#3', '500.0', '100.0', '20.0%', ''],
    ['<b>儲能(Energy Storage)</b>', '電池儲能', '560.0', '420.0', '75.0%', ''],
    ['<b>核能(Nuclear)</b>', '核三#2', '951.0', '0.0', '0.0%', '除役'],
    ['合計', '全系統總計', '55,000.0', '35,000.0', '63.6%', ''],
  ];
}

function buildSampleMoenvRecords(publishTime = '2026/12/01 13:00:00') {
  const counties = [
    '臺北市',
    '新北市',
    '桃園市',
    '臺中市',
    '彰化縣',
    '雲林縣',
    '嘉義縣',
    '臺南市',
    '高雄市',
    '屏東縣',
    '宜蘭縣',
    '花蓮縣',
  ];
  return counties.map((county, idx) => ({
    SiteName: `測站${idx + 1}`,
    County: county,
    AQI: String(42 + idx),
    'PM2.5': String(12.5 + idx * 0.5),
    PM10: '30',
    O3: '35',
    NO2: '10',
    SO2: '2',
    CO: '0.3',
    WindDirec: '45',
    WindSpeed: '3.2',
    PublishTime: idx === 0 ? publishTime.replace(/\d{2}:\d{2}:\d{2}$/, '11:00:00') : publishTime,
  }));
}

test('extractMoenvRecords 同時相容環境部 v2 頂層陣列與 { records } 物件格式', () => {
  const topLevelArray = [
    { SiteName: '忠明', County: '臺中市', 'PM2.5': '22.4', PublishTime: '2026/12/01 16:00:00' },
  ];
  const wrappedObject = {
    records: [
      { sitename: '中山', county: '臺北市', 'pm2.5': '14.1', publishtime: '2026-12-01 16:00' },
    ],
  };

  assert.equal(extractMoenvRecords(topLevelArray).length, 1);
  assert.equal(extractMoenvRecords(wrappedObject).length, 1);
  assert.equal(extractMoenvRecords({ unexpected: true }).length, 0);
  assert.equal(extractMoenvRecords(null).length, 0);
});

test('extractLatestMoenvPublishTime 取全部測站中最大合法 publishtime 並轉為 UTC ISO', () => {
  const latest = extractLatestMoenvPublishTime([
    { PublishTime: 'invalid' },
    { PublishTime: '2026/12/01 11:00:00' },
    { PublishTime: '2026/12/01 14:00:00' },
    { PublishTime: '2026/12/01 12:00:00' },
  ]);
  assert.equal(latest.sourceUpdatedAt, '2026-12-01T06:00:00.000Z');
  assert.equal(latest.dateStr, '2026-12-01');
  assert.equal(latest.hourStr, '14');
});

test('extractTaipowerSourceUpdatedAt 支援台電空鍵與標準鍵，解析失敗回傳 null 不拋錯', () => {
  assert.equal(
    extractTaipowerSourceUpdatedAt({ '': '2026-12-01 13:10', aaData: [] }),
    '2026-12-01T05:10:00.000Z'
  );
  assert.equal(
    extractTaipowerSourceUpdatedAt({ datetime: '2026/12/01 13:00' }),
    '2026-12-01T05:00:00.000Z'
  );
  assert.equal(extractTaipowerSourceUpdatedAt({ '': '無效時間格式', aaData: [] }), null);
  assert.equal(extractTaipowerSourceUpdatedAt({ aaData: [] }), null);
});

test('pickMoenvField 同時相容小寫、大寫與駝峰欄位名稱', () => {
  const upperRow = {
    SiteName: '忠明',
    County: '台中市',
    AQI: '68',
    'PM2.5': '21.5',
    WindSpeed: '3.2',
    WindDirec: '45',
    PublishTime: '2026/12/01 16:00:00',
  };
  assert.equal(pickMoenvField(upperRow, ['sitename', 'SiteName']), '忠明');
  assert.equal(pickMoenvField(upperRow, ['county', 'County']), '台中市');
  assert.equal(pickMoenvField(upperRow, ['pm2.5', 'PM2.5']), '21.5');
  assert.equal(pickMoenvField(upperRow, ['wind_speed', 'WindSpeed']), '3.2');
  assert.equal(pickMoenvField(upperRow, ['wind_direc', 'WindDirec']), '45');
  assert.equal(pickMoenvField(upperRow, ['publishtime', 'PublishTime']), '2026/12/01 16:00:00');
});

test('parseTaipowerPlantLoads 動態偵測 row[1]/row[2] 並自動過濾小計列與 HTML 標籤', () => {
  const rows = [
    ['<b>燃煤(Coal)</b>', '<span>台中#1</span>', '550.0', '440.0', '80.0%', ''],
    ['<b>燃煤(Coal)</b>', '台中#2', '550.0', '330.0', '60.0%', ''],
    ['<b>燃煤(Coal)</b>', '台中小計', '5,500.0', '5,500.0', '100.0%', ''],
    ['<b>燃煤(Coal)</b>', '小計', '12,000.0', '9,000.0', '75.0%', ''],
    ['1', '燃氣(LNG)', '<b>大潭#1</b>', '742.7', '668.4', '90.0%', ''],
    ['燃煤', '興達#3', '1,000.0', '500.0', '50.0%', ''],
  ];

  const loads = parseTaipowerPlantLoads(rows);
  assert.equal(loads.taichung, 70);
  assert.equal(loads.datan, 90);
  assert.equal(loads.hsinta, 50);
});

test('parseTaipowerPowerSnapshot 正確彙總全臺 8 大能源別並嚴格排除小計／總計／合計列', () => {
  const snapshot = parseTaipowerPowerSnapshot(buildSampleTaipowerRows());

  assert.equal(snapshot.skippedSummaryRows, 4);
  assert.equal(snapshot.categoriesMW.gas, Math.round(668.4 + 714.1 + 910));
  assert.equal(snapshot.categoriesMW.coal, 440 + 330 + 640);
  assert.equal(snapshot.categoriesMW.solar, 6200);
  assert.equal(snapshot.categoriesMW.wind, 2400);
  assert.equal(snapshot.categoriesMW.hydro_pumped, 180 + 200);
  assert.equal(snapshot.categoriesMW.cogen, 950 + 100);
  assert.equal(snapshot.categoriesMW.storage, 420);
  assert.equal(snapshot.categoriesMW.nuclear, 0);
  assert.equal(snapshot.pumpedChargingMW, 320);
  assert.equal(snapshot.pumpedMode, 'charging');

  const expectedTotal =
    snapshot.categoriesMW.gas +
    snapshot.categoriesMW.coal +
    snapshot.categoriesMW.solar +
    snapshot.categoriesMW.wind +
    snapshot.categoriesMW.hydro_pumped +
    snapshot.categoriesMW.cogen +
    snapshot.categoriesMW.storage +
    snapshot.categoriesMW.nuclear;
  assert.equal(snapshot.totalGenerationMW, expectedTotal);
  assert.equal(snapshot.facilities.length, 21);
  assert.equal(snapshot.plantLoads.taichung, 70);
});

/** 取自台電 d006001/001.json 於 2026-12-25 11:20 的實際欄位與數值（節錄） */
function taipowerRow(fuel: string, unit: string, cap: string, net: string, note = ' ') {
  return {
    機組類型: fuel,
    機組名稱: unit,
    '裝置容量(MW)': cap,
    '淨發電量(MW)': net,
    '淨發電量/裝置容量比(%)': '-',
    備註: note,
  };
}

test('parseTaipowerPowerSnapshot 支援台電現行物件格式，新機組、抽蓄、電池與燃料油皆歸類正確', () => {
  const storageLoad = '儲能負載(Energy Storage System Load)</b>';
  const snapshot = parseTaipowerPowerSnapshot([
    taipowerRow('燃氣', '興達新CC#1', '1300.0', '1260.2'),
    taipowerRow('燃氣', '興達新CC#2(註10)', '-', '1270.4'),
    taipowerRow('燃氣', '小計', '17216.3(27.989%)', '10615.3(37.847%)', ''),
    taipowerRow('燃煤', '台中#3', '550.0', '472.0', '友善降載減排'),
    taipowerRow('燃料油', '協和#4', '500.0', '140.6'),
    taipowerRow('燃料油', '核二Gas1', '-', '10.0'),
    taipowerRow('燃料油', '離島其它(註4)', '44.2', 'N/A'),
    taipowerRow('風力', '台中港', '35.0', '22.6'),
    taipowerRow('風力', '海洋竹南', '128.0', '121.2'),
    taipowerRow('風力', '海能風', '376.0', '335.2'),
    taipowerRow('水力', '谷關#3', '54.4', '17.8'),
    taipowerRow('儲能', '明潭#1', '267.0', '100.0'),
    taipowerRow('儲能', '電池(註16)', '868.4', '50.0'),
    taipowerRow('其它再生能源', '生質能(Biofuel)', '60.7', '37.4'),
    taipowerRow(storageLoad, '大觀二#1', '-', '-243.3'),
    taipowerRow(storageLoad, '電池(註16)', '-', '-472.6'),
  ]);

  assert.equal(snapshot.skippedSummaryRows, 1);
  assert.equal(snapshot.categoriesMW.gas, 2531); // 含未公告容量的新機組
  assert.equal(snapshot.categoriesMW.coal, 472);
  assert.equal(snapshot.categoriesMW.cogen, 188); // 燃料油 150.6 + 生質能 37.4
  assert.equal(snapshot.categoriesMW.nuclear, 0); // 核二備用燃油機組不是核能
  assert.equal(snapshot.categoriesMW.wind, 479);
  assert.equal(snapshot.categoriesMW.hydro_pumped, 118); // 明潭抽蓄歸回水力
  assert.equal(snapshot.categoriesMW.storage, 50);
  assert.equal(snapshot.pumpedChargingMW, 243);
  assert.equal(snapshot.storageChargingMW, 473);
  assert.equal(snapshot.pumpedMode, 'charging');

  assert.equal(snapshot.plantLoads.taichung, 86); // 不混入「台中港」風力
  assert.equal(snapshot.plantLoads.hsinta, 97); // 未公告容量者不列入負載率

  const facility = (id: string) => snapshot.facilities.find((f) => f.id === id)!;
  assert.equal(facility('wind-miaoli').currentMW, 456);
  assert.equal(facility('wind-miaoli').capacityMW, 504);
  assert.equal(facility('gas-hsinta').currentMW, 2531);
  assert.ok(facility('gas-hsinta').note.includes('含 1 部尚未公告裝置容量'));
  assert.ok(facility('coal-mailiao').note.includes('未列出此電廠'));
  assert.equal(facility('nuclear-npp2').status, 'decommissioned');
});

test('readJsonResponse 移除台電檔案開頭的 BOM（Workers 執行環境不會自動略過）', async () => {
  // Node.js 的 Response 會自行去除 BOM，因此直接模擬 Workers 回傳保留 BOM 的文字
  const withBom = { text: async () => '\uFEFF{"DateTime":"2026-12-25T12:00:00","aaData":[]}' };
  assert.deepEqual(await readJsonResponse(withBom), { DateTime: '2026-12-25T12:00:00', aaData: [] });
  assert.deepEqual(await readJsonResponse({ text: async () => '[1]' }), [1]);
});

test('parseTaipowerReservePayload 可解析台電開放平台 d006020 的多筆 records 格式', () => {
  assert.deepEqual(
    parseTaipowerReservePayload({
      success: 'true',
      records: [
        { curr_load: '2804.7', curr_util_rate: '73' },
        { fore_peak_dema_load: '2830.0', fore_peak_resv_rate: '15.40', fore_peak_resv_indicator: 'G' },
        { yday_peak_dema_load: '3231.7', yday_peak_resv_rate: '27.40' },
      ],
    }),
    { reserveMarginPct: 15.4, reserveMarginSource: 'forecast_peak', totalLoadMW: 28047 }
  );
});

test('parseTaipowerReservePayload 與 mergePowerDailyHour 正確處理萬瓩換算與逐時排序合併', () => {
  const reserve = parseTaipowerReservePayload({
    records: [{ curr_load: '3424.0', fore_peak_resv_rate: '12.6' }],
  });
  assert.equal(reserve.totalLoadMW, 34240);
  assert.equal(reserve.reserveMarginPct, 12.6);

  const snapshot = parseTaipowerPowerSnapshot(buildSampleTaipowerRows());
  const live = buildPowerLivePayload(snapshot, '2026-12-01', '13', reserve, {
    fetchedAt: '2026-12-01T05:15:00.000Z',
    sourceUpdatedAt: '2026-12-01T05:10:00.000Z',
  });
  assert.equal(live.dataMode, 'live');
  assert.equal(live.reserveStatus, 'green');
  assert.equal(live.fetchedAt, '2026-12-01T05:15:00.000Z');
  assert.equal(live.sourceUpdatedAt, '2026-12-01T05:10:00.000Z');
  assert.equal(live.energyMix.length, 8);

  assert.equal(live.reserveMarginSource, 'forecast_peak');
  assert.equal(
    buildPowerLivePayload(snapshot, '2026-12-01', '13', { reserveMarginPct: null, totalLoadMW: 1000 })
      .reserveMarginSource,
    'estimated'
  );
  assert.equal(
    buildPowerLivePayload(snapshot, '2026-12-01', '13', {
      reserveMarginPct: null,
      totalLoadMW: 9_999_999,
    }).reserveMarginSource,
    'unavailable'
  );

  const first = mergePowerDailyHour(null, '2026-12-01', {
    hour: '14',
    totalLoadMW: 34500,
    reserveMarginPct: 11.8,
    gasMW: 14000,
    coalMW: 9800,
    solarMW: 5200,
    windMW: 2400,
    hydroPumpedMW: 900,
    nuclearMW: 0,
    cogenMW: 980,
    storageMW: 420,
    pumpedMode: 'standby',
  });
  const merged = mergePowerDailyHour(first, '2026-12-01', {
    hour: '13',
    totalLoadMW: 34240,
    reserveMarginPct: 12.6,
    gasMW: 13800,
    coalMW: 9700,
    solarMW: 6200,
    windMW: 2400,
    hydroPumpedMW: 850,
    nuclearMW: 0,
    cogenMW: 980,
    storageMW: 450,
    pumpedMode: 'charging',
  });

  assert.equal(merged.dataMode, 'live');
  assert.deepEqual(
    merged.hours.map((h) => h.hour),
    ['13', '14']
  );
});

test('runHourlySync 錯誤隔離與電力雙時間戳記：環境部 API 失敗時，電力管線仍寫入 live.json（含 SWR 快取與雙時間戳記）', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('data.moenv.gov.tw')) {
      return new Response('MOENV 503 Maintenance', { status: 503 });
    }
    if (url.includes('d006001/001.json')) {
      return new Response(
        JSON.stringify({ '': '2026-12-01 13:10', aaData: buildSampleTaipowerRows() }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (url.includes('d006020/001.json')) {
      return new Response(
        JSON.stringify({ records: [{ curr_load: '1420.0', fore_peak_resv_rate: '11.4' }] }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const scheduledTime = Date.UTC(2026, 11, 1, 5, 15, 0); // 2026-12-01 13:15 UTC+8
    const result = await runHourlySync(
      {
        AIR_DATA: bucket,
        MOENV_API_KEY: 'TEST_KEY_NOT_REAL',
      } as Env,
      scheduledTime
    );

    assert.equal(result.airWrittenKeys.length, 0);
    assert.deepEqual(result.powerWrittenKeys, [
      'data/power/live.json',
      'data/power/daily/2026-12-01.json',
      'data/power/aggregates/daily/2026-12.json',
      'data/power/index.json',
    ]);

    const liveEntry = store.get('data/power/live.json');
    assert.ok(liveEntry);
    assert.equal(liveEntry.cacheControl, 'public, max-age=300, stale-while-revalidate=60');
    const liveJson = JSON.parse(liveEntry.body) as PowerLiveFile;
    assert.equal(liveJson.dataMode, 'live');
    assert.equal(liveJson.fetchedAt, '2026-12-01T05:15:00.000Z');
    assert.equal(liveJson.sourceUpdatedAt, '2026-12-01T05:10:00.000Z');
    assert.equal(liveJson.reserveMarginPct, 11.4);

    const dailyEntry = store.get('data/power/daily/2026-12-01.json');
    assert.ok(dailyEntry);
    assert.equal(dailyEntry.cacheControl, 'public, max-age=300');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runHourlySync 熱冷索引分層、跨年 90 天合併與差異化 Cache-Control', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();

  // 預先放入前一年（2025）冷索引：含 90 天內尾端（2025-12-20）與超過 90 天之舊日期（2025-05-01）
  const prevYearSeed: YearlyIndexFile = {
    schemaVersion: 2,
    year: 2025,
    updatedAt: '2025-12-31T16:00:00.000Z',
    availableDates: {
      '2025-05-01': ['10'],
      '2025-12-20': ['14', '15'],
    },
  };
  await bucket.put('data/index/2025.json', JSON.stringify(prevYearSeed));

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('data.moenv.gov.tw')) {
      return new Response(
        JSON.stringify(buildSampleMoenvRecords('2026/01/15 13:00:00')),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Taipower Timeout', { status: 504 });
  }) as typeof fetch;

  try {
    const scheduledTime = Date.UTC(2026, 0, 15, 5, 15, 0); // 2026-01-15 13:15 UTC+8
    const result = await runHourlySync(
      {
        AIR_DATA: bucket,
        MOENV_API_KEY: 'TEST_KEY_NOT_REAL',
      } as Env,
      scheduledTime
    );

    assert.deepEqual(result.airWrittenKeys, [
      'data/daily/2026-01-15.json',
      'data/index/2026.json',
      'data/index.json',
    ]);
    assert.equal(result.powerWrittenKeys.length, 0);

    // 驗證當年度冷索引快取為 1800 秒
    const year2026Entry = store.get('data/index/2026.json');
    assert.ok(year2026Entry);
    assert.equal(year2026Entry.cacheControl, 'public, max-age=1800');
    const year2026Json = JSON.parse(year2026Entry.body) as YearlyIndexFile;
    assert.equal(year2026Json.schemaVersion, 2);
    assert.equal(year2026Json.year, 2026);
    assert.deepEqual(year2026Json.availableDates['2026-01-15'], ['13']);

    // 驗證熱索引具備雙時間戳記、SWR 快取，且自動跨年保留 2025-12-20 並剔除 2025-05-01
    const hotEntry = store.get('data/index.json');
    assert.ok(hotEntry);
    assert.equal(hotEntry.cacheControl, 'public, max-age=300, stale-while-revalidate=60');
    const hotJson = JSON.parse(hotEntry.body) as DataIndexFile;
    assert.equal(hotJson.schemaVersion, 2);
    assert.equal(hotJson.hotWindowDays, 90);
    assert.equal(hotJson.fetchedAt, '2026-01-15T05:15:00.000Z');
    assert.equal(hotJson.sourceUpdatedAt, '2026-01-15T05:00:00.000Z');
    assert.deepEqual(hotJson.availableYears, [2026, 2025]);
    assert.deepEqual(Object.keys(hotJson.availableDates), ['2025-12-20', '2026-01-15']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runMonthlyRollup 跨年 1 月執行時，將上年度冷索引升級為 86400s 歷史長快取並同步熱索引', async () => {
  const { bucket, store } = createMemoryR2Bucket();
  await bucket.put(
    'data/daily/2025-12-31.json',
    JSON.stringify({
      date: '2025-12-31',
      scenarioTitle: '2025/12/31',
      scenarioNote: 'test',
      hours: {
        '10': {
          counties: {
            臺北市: { aqi: 42, pm25: 12, pm10: 25, o3: 32, no2: 11, so2: 2, co: 0.3, wd: 45, ws: 3 },
          },
          stations: {},
        },
      },
    })
  );

  // 2026-01-01 09:30 臺北時間（UTC 01:30）
  await runMonthlyRollup({ AIR_DATA: bucket, MOENV_API_KEY: 'TEST' } as Env, Date.UTC(2026, 0, 1, 1, 30, 0));

  const year2025Entry = store.get('data/index/2025.json');
  assert.ok(year2025Entry);
  assert.equal(year2025Entry.cacheControl, 'public, max-age=86400');
  const hotEntry = store.get('data/index.json');
  assert.ok(hotEntry);
  const hotJson = JSON.parse(hotEntry.body) as DataIndexFile;
  assert.deepEqual(hotJson.availableDates['2025-12-31'], ['10']);
});

function buildStationDaily(date: string, pm25: number, hourCount: number): string {
  const reading = { aqi: 60, pm25, pm10: 25, o3: 32, no2: 11, so2: 0, co: 0.3, wd: 45, ws: 3, missing: ['so2'] };
  return JSON.stringify({
    date,
    scenarioTitle: date,
    scenarioNote: 'test',
    hours: Object.fromEntries(
      Array.from({ length: hourCount }, (_, h) => [
        String(h).padStart(2, '0'),
        { counties: {}, stations: { 台南: reading, 未知測站: reading } },
      ])
    ),
  });
}

test('runMonthlyRollup 存成測站日統計，不改動任期與年度彙整，重跑結果相同', async () => {
  const { bucket, store } = createMemoryR2Bucket();
  const aggregates = ['data/aggregates/terms_monthly.json', 'data/aggregates/yearly_trends.json'];
  for (const key of aggregates) await bucket.put(key, '{"generatedFrom":"scripts/import-moenv-history.mjs"}');
  await bucket.put('data/daily/2026-12-24.json', buildStationDaily('2026-12-24', 40, 24));
  await bucket.put('data/daily/2026-12-25.json', buildStationDaily('2026-12-25', 40, 10));
  const env = { AIR_DATA: bucket, MOENV_API_KEY: 'TEST' } as Env;
  const runAt = Date.UTC(2027, 0, 1, 1, 30, 0);

  await runMonthlyRollup(env, runAt);
  const key = 'data/aggregates/station_days/2026-12.json';
  const first = store.get(key)!.body;
  await runMonthlyRollup(env, runAt);
  assert.equal(store.get(key)!.body, first);

  const { month, stationDays } = JSON.parse(first) as StationDaysFile;
  assert.equal(month, '2026-12');
  assert.deepEqual(stationDays.map((d) => [d.station, d.date, d.pm25]), [
    ['臺南', '2026-12-24', 40],
    // 有效時數不足 16 小時，不計日平均
    ['臺南', '2026-12-25', null],
  ]);
  assert.ok(stationDays[0].aqi! > 100);

  for (const aggregateKey of aggregates) {
    assert.equal(store.get(aggregateKey)!.body, '{"generatedFrom":"scripts/import-moenv-history.mjs"}');
  }
  assert.equal(store.get('data/daily/2026-12-24.json')!.cacheControl, 'public, max-age=604800');
  const index = JSON.parse(store.get('data/index/2026.json')!.body) as YearlyIndexFile;
  assert.equal(index.availableDates['2026-12-24'].length, 24);
});

test('Worker fetch() 健康檢查僅回傳唯讀布林狀態且絕不外洩金鑰', async () => {
  const fakeSecret = 'SUPER_SECRET_MOENV_TOKEN_DO_NOT_LEAK';
  const res = await workerHandler.fetch!(
    new Request('https://chronicle-tw-air-cron.example.workers.dev/'),
    {
      MOENV_API_KEY: fakeSecret,
      AIR_DATA: {} as R2Bucket,
    },
    {} as ExecutionContext
  );
  const text = await res.text();
  assert.equal(text.includes(fakeSecret), false);
  const json = JSON.parse(text);
  assert.deepEqual(json, {
    service: 'chronicle-tw-air-cron',
    status: 'ok',
    hasApiKey: true,
    hasR2: true,
    pipelines: ['air-hourly', 'power-hourly', 'air-monthly-rollup', 'power-monthly-rollup'],
    crons: ['15 * * * *', '30 1 1 * *'],
  });
});

test('runHourlySync 產出 data/air/forecast.json 與 data/air/cems-summary.json（含分頁上限與正確 Cache-Control）', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();
  const cemsOffsetsSeen: string[] = [];
  let aqfUrl = '';
  let sandstormUrl = '';

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const u = new URL(urlStr);

    if (urlStr.includes('/aqx_p_432')) {
      const base = buildSampleMoenvRecords('2026/12/06 13:00:00');
      // 臺北市加兩站：與原站 45° 合計為 [45, 350, 10]，並含一站風場缺值
      const extra = [
        { ...base[0], SiteName: '測站甲', WindDirec: '350' },
        { ...base[0], SiteName: '測站乙', WindDirec: '10' },
        { ...base[0], SiteName: '測站丙', WindDirec: '', WindSpeed: '' },
        // 風速缺值或接近靜風的測站，風向不得納入縣市風向
        { ...base[0], SiteName: '測站丁', WindDirec: '180', WindSpeed: '' },
        // 新北市改為兩站對沖、宜蘭縣改為靜風
        { ...base[1], SiteName: '測站戊', WindDirec: '224', WindSpeed: '5.0' },
      ];
      base[10].WindSpeed = '0';
      base[11].WindDirec = '';
      return new Response(JSON.stringify([...base, ...extra]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (urlStr.includes('/aqf_p_01')) {
      aqfUrl = urlStr;
      return new Response(
        JSON.stringify({
          records: [
            {
              Area: '中部',
              ForecastDate: '2026-12-06',
              TimePeriod: '下午',
              AQI: '108',
              MajorPollutant: '細懸浮微粒',
              PublishTime: '2026-12-06 10:30',
              Content: '今日偏東風背風側擴散條件較差，午後受光化作用影響臭氧濃度易上升。',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (urlStr.includes('/sandst_p_01')) {
      sandstormUrl = urlStr;
      return new Response(
        JSON.stringify([
          {
            Title: '境外沙塵南下',
            Content: '東北季風挾帶沙塵影響北部及離島。',
            Area: '北部、馬祖',
            PublishTime: '2026-12-06 08:00:00',
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (urlStr.includes('/aqx_p_187')) {
      const offset = u.searchParams.get('offset') ?? '0';
      cemsOffsetsSeen.push(offset);
      // 模擬回傳 1000 筆滿頁觸發分頁上限驗證（最多只抓 5 頁：0, 1000, 2000, 3000, 4000）
      const rows = Array.from({ length: 1000 }, (_, i) => ({
        epb: i % 2 === 0 ? '臺中市' : '高雄市',
        cno: i === 0 && offset === '0' ? 'L0200476' : `E5600${(i % 5) + 1}`,
        abbr: i === 0 && offset === '0' ? '台灣電力股份有限公司台中發電廠' : '中國鋼鐵股份有限公司',
        polno: `P00${(i % 3) + 1}`,
        itemdesc: '二氧化硫(SO2)',
        m_val: i === 0 && offset === '0' ? '52' : '25',
        std: '60',
        unit: 'ppm',
        code2: '10',
        code2desc: '正常',
        m_time: '2026-12-06 13:00:00',
      }));
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (urlStr.includes('/aqx_p_493')) {
      return new Response(
        JSON.stringify([
          {
            epb: '高雄市',
            cno: 'E5600222',
            abbr: '台灣中油林園石化廠',
            polno: 'F001',
            flow: '180',
            code2desc: '啟用排放',
            m_time: '2026-12-06 13:00:00',
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (urlStr.includes('d006001/001.json')) {
      return new Response(
        JSON.stringify({ '': '2026-12-06 13:10', aaData: buildSampleTaipowerRows() }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const scheduledTime = Date.UTC(2026, 11, 6, 5, 15, 0); // 2026-12-06 13:15 UTC+8
    const result = await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      scheduledTime
    );

    assert.deepEqual(cemsOffsetsSeen, ['0', '1000', '2000', '3000', '4000']);
    assert.deepEqual(result.supplementalAirWrittenKeys, [
      'data/air/forecast.json',
      'data/air/cems-summary.json',
    ]);

    assert.ok(aqfUrl.includes('sort=publishtime%20desc'), '預報須指定最新優先');
    assert.ok(sandstormUrl.includes('sort=publishtime%20desc'), '沙塵公告須指定最新優先');

    const daily = JSON.parse(store.get('data/daily/2026-12-06.json')!.body);
    const snapshot = daily.hours['13'];
    assert.equal(snapshot.counties['臺北市'].wd, 15, '縣市風向須為向量平均（算術平均會得 135）');
    assert.deepEqual(snapshot.stations['測站丙'].missing, ['wd', 'ws']);
    assert.equal('missing' in snapshot.stations['測站甲'], false);
    assert.equal(snapshot.counties['臺北市'].ws, 3.2);
    assert.equal(snapshot.counties['新北市'].wd, 224, '風向對沖時採風速最大測站的實測風向');
    assert.equal(snapshot.counties['宜蘭縣'].wd, 0);
    assert.equal('missing' in snapshot.counties['宜蘭縣'], false, '靜風不是缺值');
    assert.deepEqual(snapshot.counties['花蓮縣'].missing, ['wd']);

    const forecastEntry = store.get('data/air/forecast.json');
    assert.ok(forecastEntry);
    assert.equal(forecastEntry.cacheControl, 'public, max-age=1800, stale-while-revalidate=120');
    const forecastJson = JSON.parse(forecastEntry.body);
    assert.equal(forecastJson.sandstorm.active, true);
    assert.equal(forecastJson.areas['中部'][0].timePeriod, '下午');
    assert.equal('driverTags' in forecastJson, false);
    assert.ok(forecastJson.contentByDate['2026-12-06'].includes('背風側'));
    assert.deepEqual(forecastJson.sandstorm.areas, ['北部', '馬祖', '金門', '澎湖']);

    const cemsEntry = store.get('data/air/cems-summary.json');
    assert.ok(cemsEntry);
    assert.equal(cemsEntry.cacheControl, 'public, max-age=600, stale-while-revalidate=60');
    assert.ok(Buffer.byteLength(cemsEntry.body, 'utf8') < 30 * 1024, 'cems-summary.json 應小於 30 KB');
    const cemsJson = JSON.parse(cemsEntry.body);
    assert.equal(cemsJson.byPlant.taichung.status, 'near_limit');
    assert.equal(cemsJson.byCounty['高雄市'].flareActiveCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runHourlySync 故障隔離：四支新環境部 API 全部失敗時，主空品 aqx_p_432 與電力管線仍完整寫入', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket } = createMemoryR2Bucket();

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (
      urlStr.includes('/aqf_p_01') ||
      urlStr.includes('/sandst_p_01') ||
      urlStr.includes('/aqx_p_187') ||
      urlStr.includes('/aqx_p_493')
    ) {
      return new Response('Upstream Error', { status: 503 });
    }
    if (urlStr.includes('/aqx_p_432')) {
      return new Response(JSON.stringify(buildSampleMoenvRecords('2026/12/06 13:00:00')), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (urlStr.includes('d006001/001.json')) {
      return new Response(
        JSON.stringify({ '': '2026-12-06 13:10', aaData: buildSampleTaipowerRows() }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const scheduledTime = Date.UTC(2026, 11, 6, 5, 15, 0);
    const result = await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      scheduledTime
    );

    assert.equal(result.airWrittenKeys.includes('data/daily/2026-12-06.json'), true);
    assert.equal(result.airWrittenKeys.includes('data/index.json'), true);
    assert.equal(result.powerWrittenKeys.includes('data/power/live.json'), true);
    assert.deepEqual(result.supplementalAirWrittenKeys, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('parseTaipowerPowerSnapshot 正確拆分混合燃料電廠 plantReadings、排除負載容量並標記未公告容量機組', () => {
  const rows: unknown[] = [
    ['<b>燃煤(Coal)</b>', '台中#1', '550.0', '440.0', '80.0%', ''],
    ['<b>燃氣(LNG)</b>', '臺中新燃氣#1', '-', '910.0', '-', '試運轉'],
    ['<b>輕油(Diesel)</b>', '台中輕油#1', '70.0', '0.0', '0.0%', ''],
    ['<b>風力(Wind)</b>', '台中港風力', '100.0', '80.0', '80.0%', ''],
    ['<b>燃油(Oil)</b>', '協和#3', '500.0', '100.0', '20.0%', ''],
    ['<b>燃氣(LNG)</b>', '南部#1', '280.0', '200.0', '71.4%', ''],
    ['<b>燃煤(Coal)</b>', '和平#1', '648.6', '500.0', '77.1%', ''],
    ['<b>燃煤(Coal)</b>', '大林#1', '800.0', '640.0', '80.0%', ''],
    ['<b>燃料油(Fuel Oil)</b>', '核二氣渦輪', '60.0', '15.0', '25.0%', ''],
    ['<b>核能(Nuclear)</b>', '核二#1', '985.0', '0.0', '0.0%', '除役'],
    ['<b>水力(Hydro)</b>', '大觀一#1', '100.0', '40.0', '40.0%', ''],
    ['<b>抽蓄發電(Pumping Gen)</b>', '大觀二#1', '250.0', '120.0', '48.0%', ''],
    ['<b>水力(Hydro)</b>', '谷關#3', '45.0', '30.0', '66.7%', ''],
    ['<b>水力(Hydro)</b>', '德基#1', '78.0', '32.8', '42.1%', ''],
    ['<b>抽蓄發電(Pumping Gen)</b>', '明潭#1', '267.0', '200.0', '74.9%', ''],
    ['<b>抽蓄負載(Pumping Load)</b>', '明潭抽水', '1,600.0', '-320.0', '-20.0%', ''],
  ];

  const snapshot = parseTaipowerPowerSnapshot(rows);
  // 未公告容量之「臺中新燃氣#1」不得以出力 910 灌入 capMW，應記為 unratedUnits: 1
  assert.deepEqual(snapshot.plantReadings['coal-taichung'], {
    capMW: 620,
    unratedUnits: 1,
    byFuel: { coal: 440, gas: 910, oil: 0 },
  });
  assert.deepEqual(snapshot.plantReadings['thermal-hsiehho'], {
    capMW: 500,
    byFuel: { oil: 100 },
  });
  assert.deepEqual(snapshot.plantReadings['gas-nanpu'], {
    capMW: 280,
    byFuel: { gas: 200 },
  });
  assert.deepEqual(snapshot.plantReadings['coal-hoping'], {
    capMW: 648.6,
    byFuel: { coal: 500 },
  });
  assert.deepEqual(snapshot.plantReadings['thermal-dalin'], {
    capMW: 800,
    byFuel: { coal: 640 },
  });
  // 核二備用燃油氣渦輪不得混入 nuclear-npp2
  assert.deepEqual(snapshot.plantReadings['nuclear-npp2'], {
    capMW: 985,
    byFuel: { nuclear: 0 },
  });
  // 大觀二排除大觀一；德基排除谷關
  assert.deepEqual(snapshot.plantReadings['hydro-daguan'], {
    capMW: 250,
    byFuel: { hydro_pumped: 120 },
  });
  assert.deepEqual(snapshot.plantReadings['hydro-deji'], {
    capMW: 78,
    byFuel: { hydro_pumped: 32.8 },
  });
  // 明潭抽蓄負載不得混入 hydro-mingtan，也不得重複計入全臺 totalInstalledMW
  assert.deepEqual(snapshot.plantReadings['hydro-mingtan'], {
    capMW: 267,
    byFuel: { hydro_pumped: 200 },
  });
  const expectedInstalled =
    550 + 0 + 70 + 100 + 500 + 280 + 648.6 + 800 + 60 + 985 + 100 + 250 + 45 + 78 + 267;
  assert.equal(snapshot.totalInstalledMW, Math.round(expectedInstalled));
});

test('runHourlySync 連續兩小時寫入日檔 plants、月彙整與電力索引並正確累計峰值', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();
  let taichungCoalOutput = 440;

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes('/aqx_p_432')) {
      return new Response('down', { status: 503 });
    }
    if (urlStr.includes('d006001/001.json')) {
      return new Response(
        JSON.stringify({
          '': '2026-12-01 13:10',
          aaData: [
            ['<b>燃煤(Coal)</b>', '台中#1', '550.0', String(taichungCoalOutput), '80.0%', ''],
            ['<b>燃氣(LNG)</b>', '臺中新燃氣#1', '1,300.0', '910.0', '70.0%', ''],
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      Date.UTC(2026, 11, 1, 5, 15, 0) // 13:15 UTC+8
    );

    taichungCoalOutput = 520;
    await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      Date.UTC(2026, 11, 1, 6, 15, 0) // 14:15 UTC+8
    );

    const daily = JSON.parse(store.get('data/power/daily/2026-12-01.json')!.body) as PowerDailyFile;
    assert.equal(daily.hours.length, 2);
    assert.equal(daily.hours[0].totalInstalledMW, 1850);
    assert.deepEqual(daily.hours[1].plants?.['coal-taichung'], {
      capMW: 1850,
      byFuel: { coal: 520, gas: 910 },
    });

    const aggEntry = store.get('data/power/aggregates/daily/2026-12.json');
    assert.ok(aggEntry);
    assert.equal(aggEntry.cacheControl, 'public, max-age=300, stale-while-revalidate=60');
    const agg = JSON.parse(aggEntry.body) as PowerMonthlyDailyAggregateFile;
    const tcDay = agg.days['2026-12-01']['coal-taichung'];
    assert.equal(tcDay.validHours, 2);
    assert.equal(tcDay.maxHourlyMW, 1430);
    assert.equal(tcDay.sumMWhByFuel.coal, 960);
    assert.ok(agg.days['2026-12-01'][POWER_HISTORY_ALL_KEY]);

    const idxEntry = store.get('data/power/index.json');
    assert.ok(idxEntry);
    const idx = JSON.parse(idxEntry.body) as PowerHistoryIndexFile;
    assert.equal(idx.firstDate, '2026-12-01');
    assert.equal(idx.lastDate, '2026-12-01');
    assert.deepEqual(idx.months, ['2026-12']);
    assert.deepEqual(idx.recentDates, ['2026-12-01']);
    const tcMeta = idx.plants.find((p) => p.id === 'coal-taichung');
    assert.deepEqual(tcMeta?.fuels, ['coal', 'gas']);
    assert.equal(tcMeta?.firstMeasuredDate, '2026-12-01');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runHourlySync B-3 遇既有損毀月彙整與索引時略過覆寫以保護歷史資料', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();
  await bucket.put('data/power/aggregates/daily/2026-12.json', '{broken-json');
  await bucket.put('data/power/index.json', '{broken-index');

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes('/aqx_p_432')) return new Response('down', { status: 503 });
    if (urlStr.includes('d006001/001.json')) {
      return new Response(
        JSON.stringify({
          '': '2026-12-01 13:10',
          aaData: [['<b>燃煤(Coal)</b>', '台中#1', '550.0', '440.0', '80.0%', '']],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const res = await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      Date.UTC(2026, 11, 1, 5, 15, 0)
    );
    assert.equal(res.powerWrittenKeys.includes('data/power/live.json'), true);
    assert.equal(res.powerWrittenKeys.includes('data/power/daily/2026-12-01.json'), true);
    assert.equal(res.powerWrittenKeys.includes('data/power/aggregates/daily/2026-12.json'), false);
    assert.equal(res.powerWrittenKeys.includes('data/power/index.json'), false);
    assert.equal(store.get('data/power/aggregates/daily/2026-12.json')?.body, '{broken-json');
    assert.equal(store.get('data/power/index.json')?.body, '{broken-index');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runMonthlyRollup 在無空品日檔時仍獨立完成上月電力月結、排除無效日檔並刷新 lastUpdated', async () => {
  const { bucket, store } = createMemoryR2Bucket();
  // 預置較舊的 index.json，驗證月結會刷新 lastUpdated 並正確排序 recentDates
  const olderIndex: PowerHistoryIndexFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    lastUpdated: '2026-11-29T10:00:00+08:00',
    firstDate: '2026-11-29',
    lastDate: '2026-11-29',
    recentDates: ['2026-11-29'],
    months: ['2026-11'],
    plants: [],
  };
  await bucket.put('data/power/index.json', JSON.stringify(olderIndex));

  const validDay: PowerDailyFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-11-30',
    scenarioTitle: '2026/11/30 全臺即時電力逐時紀錄',
    scenarioNote: 'test',
    hours: [
      {
        hour: '10',
        totalLoadMW: 30000,
        reserveMarginPct: 12,
        gasMW: 14000,
        coalMW: 10000,
        solarMW: 3000,
        windMW: 2000,
        hydroPumpedMW: 500,
        nuclearMW: 0,
        cogenMW: 400,
        storageMW: 100,
        pumpedMode: 'standby',
        totalInstalledMW: 55000,
        plants: {
          'coal-taichung': { capMW: 7078, byFuel: { coal: 3200, gas: 1800 } },
        },
      },
    ],
  };
  // 無效日檔：空 hours、seed 模式、跨月日期
  const emptyDay: PowerDailyFile = { ...validDay, date: '2026-11-28', hours: [] };
  const seedDay: PowerDailyFile = { ...validDay, date: '2026-11-27', dataMode: 'seed' };
  const wrongMonthDay: PowerDailyFile = { ...validDay, date: '2026-12-01' };

  await bucket.put('data/power/daily/2026-11-30.json', JSON.stringify(validDay));
  await bucket.put('data/power/daily/2026-11-28.json', JSON.stringify(emptyDay));
  await bucket.put('data/power/daily/2026-11-27.json', JSON.stringify(seedDay));
  await bucket.put('data/power/daily/2026-11-26.json', JSON.stringify(wrongMonthDay));

  await runMonthlyRollup(
    { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
    Date.UTC(2026, 11, 1, 1, 30, 0) // 2026-12-01 09:30 UTC+8
  );

  const archivedDaily = store.get('data/power/daily/2026-11-30.json');
  assert.equal(archivedDaily?.cacheControl, 'public, max-age=604800');
  // 無效日檔不應被升級封存
  assert.equal(store.get('data/power/daily/2026-11-28.json')?.cacheControl, undefined);
  assert.equal(store.get('data/power/daily/2026-11-27.json')?.cacheControl, undefined);
  assert.equal(store.get('data/power/daily/2026-11-26.json')?.cacheControl, undefined);

  const monthlyAggEntry = store.get('data/power/aggregates/daily/2026-11.json');
  assert.ok(monthlyAggEntry);
  assert.equal(monthlyAggEntry.cacheControl, 'public, max-age=86400');
  const monthlyAgg = JSON.parse(monthlyAggEntry.body) as PowerMonthlyDailyAggregateFile;
  assert.deepEqual(Object.keys(monthlyAgg.days), ['2026-11-30']);
  assert.equal(monthlyAgg.days['2026-11-30']['coal-taichung'].sumMWhByFuel.coal, 3200);

  const powerIdxEntry = store.get('data/power/index.json');
  assert.ok(powerIdxEntry);
  const powerIdx = JSON.parse(powerIdxEntry.body) as PowerHistoryIndexFile;
  assert.deepEqual(powerIdx.months, ['2026-11']);
  assert.equal(powerIdx.firstDate, '2026-11-29');
  assert.equal(powerIdx.lastDate, '2026-11-30');
  assert.deepEqual(powerIdx.recentDates, ['2026-11-29', '2026-11-30']);
  assert.equal(powerIdx.lastUpdated, '2026-12-01T09:00:00+08:00');
});

test('runHourlySync B-3 遇合法 JSON 但結構損毀之 {} 與 [] 時仍判 corrupt 並保護原檔', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();
  await bucket.put('data/power/aggregates/daily/2026-12.json', '{}');
  await bucket.put('data/power/index.json', '[]');

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes('/aqx_p_432')) return new Response('down', { status: 503 });
    if (urlStr.includes('d006001/001.json')) {
      return new Response(
        JSON.stringify({
          '': '2026-12-01 13:10',
          aaData: [['<b>燃煤(Coal)</b>', '台中#1', '550.0', '440.0', '80.0%', '']],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const res = await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      Date.UTC(2026, 11, 1, 5, 15, 0)
    );
    assert.equal(res.powerWrittenKeys.includes('data/power/aggregates/daily/2026-12.json'), false);
    assert.equal(res.powerWrittenKeys.includes('data/power/index.json'), false);
    assert.equal(store.get('data/power/aggregates/daily/2026-12.json')?.body, '{}');
    assert.equal(store.get('data/power/index.json')?.body, '[]');

    // 再測：有部分欄位但缺必填欄位（schemaVersion/dataMode/updatedAt、firstDate/lastDate）
    const partialAgg = JSON.stringify({ month: '2026-12', days: {} });
    const partialIdx = JSON.stringify({
      lastUpdated: '2026-12-01T10:00:00+08:00',
      recentDates: [],
      months: [],
      plants: [],
    });
    await bucket.put('data/power/aggregates/daily/2026-12.json', partialAgg);
    await bucket.put('data/power/index.json', partialIdx);

    const res2 = await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      Date.UTC(2026, 11, 1, 5, 15, 0)
    );
    assert.equal(res2.powerWrittenKeys.includes('data/power/aggregates/daily/2026-12.json'), false);
    assert.equal(res2.powerWrittenKeys.includes('data/power/index.json'), false);
    assert.equal(store.get('data/power/aggregates/daily/2026-12.json')?.body, partialAgg);
    assert.equal(store.get('data/power/index.json')?.body, partialIdx);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runMonthlyRollup 支援 R2 cursor 完整分頁封存且不讓較新的 index.lastUpdated 倒退', async () => {
  const { bucket, store } = createMemoryR2Bucket();
  // 預置比排程時間（09:00）更新的 lastUpdated
  const newerIndex: PowerHistoryIndexFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    lastUpdated: '2026-12-01T12:00:00+08:00',
    firstDate: '2026-11-29',
    lastDate: '2026-11-30',
    recentDates: ['2026-11-29', '2026-11-30'],
    months: ['2026-11'],
    plants: [],
  };
  await bucket.put('data/power/index.json', JSON.stringify(newerIndex));

  const dayTemplate: PowerDailyFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-11-29',
    scenarioTitle: 'test',
    scenarioNote: 'test',
    hours: [
      {
        hour: '10',
        totalLoadMW: 30000,
        reserveMarginPct: 12,
        gasMW: 14000,
        coalMW: 10000,
        solarMW: 3000,
        windMW: 2000,
        hydroPumpedMW: 500,
        nuclearMW: 0,
        cogenMW: 400,
        storageMW: 100,
        pumpedMode: 'standby',
        totalInstalledMW: 55000,
      },
    ],
  };
  await bucket.put('data/power/daily/2026-11-29.json', JSON.stringify({ ...dayTemplate, date: '2026-11-29' }));
  await bucket.put('data/power/daily/2026-11-30.json', JSON.stringify({ ...dayTemplate, date: '2026-11-30' }));

  // 強制模擬每頁只回 1 筆並附 cursor / truncated
  const origList = bucket.list.bind(bucket);
  bucket.list = (async (options?: R2ListOptions) => {
    return origList({ ...options, limit: 1 });
  }) as typeof bucket.list;

  await runMonthlyRollup(
    { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
    Date.UTC(2026, 11, 1, 1, 30, 0)
  );

  assert.equal(store.get('data/power/daily/2026-11-29.json')?.cacheControl, 'public, max-age=604800');
  assert.equal(store.get('data/power/daily/2026-11-30.json')?.cacheControl, 'public, max-age=604800');
  const agg = JSON.parse(store.get('data/power/aggregates/daily/2026-11.json')!.body) as PowerMonthlyDailyAggregateFile;
  assert.deepEqual(Object.keys(agg.days), ['2026-11-29', '2026-11-30']);
  const idx = JSON.parse(store.get('data/power/index.json')!.body) as PowerHistoryIndexFile;
  // 不得倒退回 09:00
  assert.equal(idx.lastUpdated, '2026-12-01T12:00:00+08:00');
});

test('Worker B-3 與月結遇既有 dataMode=seed 之月檔或索引時拒絕混源覆寫為 live', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();
  const seedAgg = JSON.stringify({
    schemaVersion: '1.0',
    dataMode: 'seed',
    month: '2026-12',
    updatedAt: '2026-12-01T00:00:00.000Z',
    days: {},
  });
  const seedIdx = JSON.stringify({
    schemaVersion: '1.0',
    dataMode: 'seed',
    lastUpdated: '2026-12-01T08:00:00+08:00',
    firstDate: null,
    lastDate: null,
    recentDates: [],
    months: [],
    plants: [],
  });
  await bucket.put('data/power/aggregates/daily/2026-12.json', seedAgg);
  await bucket.put('data/power/index.json', seedIdx);

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes('/aqx_p_432')) return new Response('down', { status: 503 });
    if (urlStr.includes('d006001/001.json')) {
      return new Response(
        JSON.stringify({
          '': '2026-12-01 13:10',
          aaData: [['<b>燃煤(Coal)</b>', '台中#1', '550.0', '440.0', '80.0%', '']],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const res = await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      Date.UTC(2026, 11, 1, 5, 15, 0)
    );
    assert.equal(res.powerWrittenKeys.includes('data/power/aggregates/daily/2026-12.json'), false);
    assert.equal(res.powerWrittenKeys.includes('data/power/index.json'), false);
    assert.equal(store.get('data/power/aggregates/daily/2026-12.json')?.body, seedAgg);
    assert.equal(store.get('data/power/index.json')?.body, seedIdx);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 月結遇既有 seed 月檔與索引也必須拒絕混源覆寫
  const prevSeedAgg = JSON.stringify({
    schemaVersion: '1.0',
    dataMode: 'seed',
    month: '2026-11',
    updatedAt: '2026-11-30T00:00:00.000Z',
    days: {},
  });
  await bucket.put('data/power/aggregates/daily/2026-11.json', prevSeedAgg);
  await bucket.put(
    'data/power/daily/2026-11-30.json',
    JSON.stringify({
      schemaVersion: '1.0',
      dataMode: 'live',
      date: '2026-11-30',
      scenarioTitle: 'test',
      scenarioNote: 'test',
      hours: [
        {
          hour: '10',
          totalLoadMW: 30000,
          reserveMarginPct: 12,
          gasMW: 14000,
          coalMW: 10000,
          solarMW: 3000,
          windMW: 2000,
          hydroPumpedMW: 500,
          nuclearMW: 0,
          cogenMW: 400,
          storageMW: 100,
          pumpedMode: 'standby',
          totalInstalledMW: 55000,
        },
      ],
    })
  );

  await runMonthlyRollup(
    { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
    Date.UTC(2026, 11, 1, 1, 30, 0)
  );
  assert.equal(store.get('data/power/aggregates/daily/2026-11.json')?.body, prevSeedAgg);
  assert.equal(store.get('data/power/index.json')?.body, seedIdx);
});

test('mergePowerDailyHour 與 B-2 拒絕既有 seed 日檔混源，且 B-3／月結保留既有較完整單廠紀錄', async () => {
  // 1. mergePowerDailyHour 直接拒絕 seed 日檔
  assert.throws(
    () =>
      mergePowerDailyHour(
        {
          schemaVersion: '1.0',
          dataMode: 'seed',
          date: '2026-12-01',
          scenarioTitle: 'seed',
          scenarioNote: 'seed',
          hours: [],
        },
        '2026-12-01',
        {
          hour: '13',
          totalLoadMW: 30000,
          reserveMarginPct: 12,
          gasMW: 14000,
          coalMW: 10000,
          solarMW: 3000,
          windMW: 2000,
          hydroPumpedMW: 500,
          nuclearMW: 0,
          cogenMW: 400,
          storageMW: 100,
          pumpedMode: 'standby',
        }
      ),
    /拒絕將既有 seed 電力日檔混源合併/
  );

  // 2. runHourlySync B-2 遇既有 seed 日檔時略過 B-2 與 B-3（保留原檔）
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();
  const seedDaily = JSON.stringify({
    schemaVersion: '1.0',
    dataMode: 'seed',
    date: '2026-12-01',
    scenarioTitle: 'seed',
    scenarioNote: 'seed',
    hours: [],
  });
  await bucket.put('data/power/daily/2026-12-01.json', seedDaily);

  globalThis.fetch = (async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes('/aqx_p_432')) return new Response('down', { status: 503 });
    if (urlStr.includes('d006001/001.json')) {
      return new Response(
        JSON.stringify({
          '': '2026-12-01 13:10',
          aaData: [['<b>燃煤(Coal)</b>', '台中#1', '550.0', '440.0', '80.0%', '']],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const res = await runHourlySync(
      { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
      Date.UTC(2026, 11, 1, 5, 15, 0)
    );
    assert.equal(res.powerWrittenKeys.includes('data/power/live.json'), true);
    assert.equal(res.powerWrittenKeys.includes('data/power/daily/2026-12-01.json'), false);
    assert.equal(res.powerWrittenKeys.includes('data/power/aggregates/daily/2026-12.json'), false);
    assert.equal(store.get('data/power/daily/2026-12-01.json')?.body, seedDaily);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 3. B-3 與月結遇到既有 coal-taichung validHours=5 時，不被 validHours=1 的日檔蓋掉
  const richerMonth: PowerMonthlyDailyAggregateFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    month: '2026-11',
    updatedAt: '2026-11-30T10:00:00.000Z',
    days: {
      '2026-11-30': {
        [POWER_HISTORY_ALL_KEY]: {
          capacityMW: 55000,
          validHours: 5,
          maxHourlyMW: 32000,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 50000 },
          avgMWByFuel: { coal: 10000 },
        },
        'coal-taichung': {
          capacityMW: 7078,
          validHours: 5,
          maxHourlyMW: 5000,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 15000 },
          avgMWByFuel: { coal: 3000 },
        },
      },
    },
  };
  await bucket.put('data/power/aggregates/daily/2026-11.json', JSON.stringify(richerMonth));
  await bucket.put(
    'data/power/daily/2026-11-30.json',
    JSON.stringify({
      schemaVersion: '1.0',
      dataMode: 'live',
      date: '2026-11-30',
      scenarioTitle: 'shorter',
      scenarioNote: 'shorter',
      hours: [
        {
          hour: '10',
          totalLoadMW: 30000,
          reserveMarginPct: 12,
          gasMW: 14000,
          coalMW: 10000,
          solarMW: 3000,
          windMW: 2000,
          hydroPumpedMW: 500,
          nuclearMW: 0,
          cogenMW: 400,
          storageMW: 100,
          pumpedMode: 'standby',
          totalInstalledMW: 55000,
        },
      ],
    })
  );
  await runMonthlyRollup(
    { AIR_DATA: bucket, MOENV_API_KEY: 'TEST_KEY_NOT_REAL' } as Env,
    Date.UTC(2026, 11, 1, 1, 30, 0)
  );
  const afterRollup = JSON.parse(
    store.get('data/power/aggregates/daily/2026-11.json')!.body
  ) as PowerMonthlyDailyAggregateFile;
  assert.equal(afterRollup.days['2026-11-30']['coal-taichung'].validHours, 5);
  assert.equal(afterRollup.days['2026-11-30'][POWER_HISTORY_ALL_KEY].validHours, 5);
});

