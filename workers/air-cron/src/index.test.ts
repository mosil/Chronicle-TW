import test from 'node:test';
import assert from 'node:assert/strict';
import workerHandler, {
  extractMoenvRecords,
  pickMoenvField,
  parseTaipowerPlantLoads,
} from './index';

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
    // 標準 6 欄格式（機組位於 row[1]）
    ['<b>燃煤(Coal)</b>', '<span>台中#1</span>', '550.0', '440.0', '80.0%', ''],
    ['<b>燃煤(Coal)</b>', '台中#2', '550.0', '330.0', '60.0%', ''],
    // 小計列必須略過，不可重複加總
    ['<b>燃煤(Coal)</b>', '台中小計', '5,500.0', '5,500.0', '100.0%', ''],
    ['<b>燃煤(Coal)</b>', '小計', '12,000.0', '9,000.0', '75.0%', ''],
    // 另一版本格式（機組位於 row[2]）
    ['1', '燃氣(LNG)', '<b>大潭#1</b>', '742.7', '668.4', '90.0%', ''],
    // 含逗號千分位與 HTML 標籤
    ['燃煤', '興達#3', '1,000.0', '500.0', '50.0%', ''],
  ];

  const loads = parseTaipowerPlantLoads(rows);
  // 台中：(440 + 330) / (550 + 550) = 770 / 1100 = 70%
  assert.equal(loads.taichung, 70);
  // 大潭：668.4 / 742.7 ≈ 90%
  assert.equal(loads.datan, 90);
  // 興達：500 / 1000 = 50%
  assert.equal(loads.hsinta, 50);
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
    crons: ['15 * * * *', '30 1 1 * *'],
  });
});
