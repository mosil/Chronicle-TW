import test from 'node:test';
import assert from 'node:assert/strict';
import workerHandler, {
  buildPowerLivePayload,
  extractMoenvRecords,
  mergePowerDailyHour,
  parseTaipowerPlantLoads,
  parseTaipowerPowerSnapshot,
  parseTaipowerReservePayload,
  pickMoenvField,
  runHourlySync,
  type Env,
  type PowerDailyFile,
  type PowerLiveFile,
} from './index';

/**
 * 記憶體版模擬 R2Bucket，供測試雙管線寫入與錯誤隔離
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
    async list() {
      return { objects: [] };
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

function buildSampleMoenvRecords() {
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
    PublishTime: '2026/12/01 13:00:00',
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

  // 嚴格略過 4 列小計／總計／合計列，絕不重複加總
  assert.equal(snapshot.skippedSummaryRows, 4);
  assert.equal(snapshot.categoriesMW.gas, Math.round(668.4 + 714.1 + 910)); // 2293
  assert.equal(snapshot.categoriesMW.coal, 440 + 330 + 640); // 1410
  assert.equal(snapshot.categoriesMW.solar, 6200);
  assert.equal(snapshot.categoriesMW.wind, 2400);
  assert.equal(snapshot.categoriesMW.hydro_pumped, 180 + 200); // 380（抽蓄負載不計入發電量）
  assert.equal(snapshot.categoriesMW.cogen, 950 + 100); // 1050（含燃油併入）
  assert.equal(snapshot.categoriesMW.storage, 420);
  assert.equal(snapshot.categoriesMW.nuclear, 0);

  // 抽蓄負載 320 MW 應判定為 charging
  assert.equal(snapshot.pumpedChargingMW, 320);
  assert.equal(snapshot.pumpedMode, 'charging');

  // 驗證總發電量精確等於 8 大類別總和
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

  // 21 座代表設施應完整產出，且台中電廠負載率與 /air 一致
  assert.equal(snapshot.facilities.length, 21);
  assert.equal(snapshot.plantLoads.taichung, 70);
  const taichungFac = snapshot.facilities.find((f) => f.id === 'coal-taichung');
  assert.equal(taichungFac?.currentMW, 770);
  assert.equal(taichungFac?.loadPct, 70);
});

test('parseTaipowerReservePayload 與 mergePowerDailyHour 正確處理萬瓩換算與逐時排序合併', () => {
  const reserve = parseTaipowerReservePayload({
    records: [{ curr_load: '3424.0', fore_peak_resv_rate: '12.6' }],
  });
  assert.equal(reserve.totalLoadMW, 34240);
  assert.equal(reserve.reserveMarginPct, 12.6);

  const snapshot = parseTaipowerPowerSnapshot(buildSampleTaipowerRows());
  const live = buildPowerLivePayload(snapshot, '2026-12-01', '13', reserve);
  assert.equal(live.dataMode, 'live');
  assert.equal(live.reserveStatus, 'green');
  assert.equal(live.energyMix.length, 8);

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

test('runHourlySync 錯誤隔離：環境部 API 失敗時，電力管線仍成功寫入 data/power/live.json 與 daily', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('data.moenv.gov.tw')) {
      return new Response('MOENV 503 Maintenance', { status: 503 });
    }
    if (url.includes('d006001/001.json')) {
      return new Response(JSON.stringify({ aaData: buildSampleTaipowerRows() }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.includes('loadpara.json')) {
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

    // 環境部失敗不寫空品檔，但電力管線完整寫入 live.json 與 daily/2026-12-01.json
    assert.equal(result.airWrittenKeys.length, 0);
    assert.deepEqual(result.powerWrittenKeys, [
      'data/power/live.json',
      'data/power/daily/2026-12-01.json',
    ]);

    const liveEntry = store.get('data/power/live.json');
    assert.ok(liveEntry);
    assert.equal(liveEntry.cacheControl, 'public, max-age=300');
    const liveJson = JSON.parse(liveEntry.body) as PowerLiveFile;
    assert.equal(liveJson.dataMode, 'live');
    assert.equal(liveJson.reserveMarginPct, 11.4);
    assert.equal(liveJson.reserveStatus, 'green');
    assert.equal(liveJson.energyMix.length, 8);

    const dailyEntry = store.get('data/power/daily/2026-12-01.json');
    assert.ok(dailyEntry);
    assert.equal(dailyEntry.cacheControl, 'public, max-age=300');
    const dailyJson = JSON.parse(dailyEntry.body) as PowerDailyFile;
    assert.equal(dailyJson.dataMode, 'live');
    assert.equal(dailyJson.hours.length, 1);
    assert.equal(dailyJson.hours[0].hour, '13');
    assert.equal(dailyJson.hours[0].solarMW, 6200);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runHourlySync 錯誤隔離：台電 API 失敗時，環境部空品管線仍成功寫入 daily 與 index.json', async () => {
  const originalFetch = globalThis.fetch;
  const { bucket, store } = createMemoryR2Bucket();

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('data.moenv.gov.tw')) {
      return new Response(JSON.stringify(buildSampleMoenvRecords()), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('Taipower Timeout', { status: 504 });
  }) as typeof fetch;

  try {
    const scheduledTime = Date.UTC(2026, 11, 1, 5, 15, 0);
    const result = await runHourlySync(
      {
        AIR_DATA: bucket,
        MOENV_API_KEY: 'TEST_KEY_NOT_REAL',
      } as Env,
      scheduledTime
    );

    assert.deepEqual(result.airWrittenKeys, ['data/daily/2026-12-01.json', 'data/index.json']);
    assert.equal(result.powerWrittenKeys.length, 0);
    assert.ok(store.has('data/daily/2026-12-01.json'));
    assert.ok(store.has('data/index.json'));
  } finally {
    globalThis.fetch = originalFetch;
  }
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
    pipelines: ['air-hourly', 'power-hourly', 'air-monthly-rollup'],
    crons: ['15 * * * *', '30 1 1 * *'],
  });
});
