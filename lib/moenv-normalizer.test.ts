import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateCemsSummary,
  CEMS_SUMMARY_SCHEMA_VERSION,
  extractMoenvRecords,
  isAbnormalFlareDesc,
  isActiveFlareDesc,
  isAuxiliaryCemsItem,
  isExceededCemsDesc,
  isSandstormImpactNotice,
  normalizeAqfForecast,
  normalizeRecordKeys,
  normalizeSandstormForecast,
  parseSandstormImpactAreas,
  pickAliasedField,
} from './moenv-normalizer';

test('extractMoenvRecords 與雙別名讀取同時相容頂層陣列、records 包覆與大小寫／底線欄位', () => {
  assert.equal(extractMoenvRecords([{ EPB: '台中市' }]).length, 1);
  assert.equal(extractMoenvRecords({ records: [{ epb_county: '高雄市' }] }).length, 1);
  assert.equal(extractMoenvRecords(null).length, 0);

  const recA = normalizeRecordKeys({
    EPB_COUNTY: '台中市環保局',
    M_VALUE: '42.5',
    POL_NO: 'P001',
    ITEM_DESC: '二氧化硫(SO2)',
    CODE2_DESC: '正常',
  });
  assert.equal(pickAliasedField(recA, ['epb', 'epb_county']), '台中市環保局');
  assert.equal(pickAliasedField(recA, ['m_val', 'm_value']), '42.5');
  assert.equal(pickAliasedField(recA, ['polno', 'pol_no']), 'P001');
  assert.equal(pickAliasedField(recA, ['itemdesc', 'item_desc']), '二氧化硫(SO2)');
  assert.equal(pickAliasedField(recA, ['code2desc', 'code2_desc']), '正常');

  const recB = normalizeRecordKeys({
    epb: '高雄市',
    m_val: '18.2',
    polno: 'P102',
    itemdesc: '氮氧化物(NOx)',
    code2desc: '超標',
  });
  assert.equal(pickAliasedField(recB, ['epb', 'epb_county']), '高雄市');
  assert.equal(pickAliasedField(recB, ['m_val', 'm_value']), '18.2');
  assert.equal(pickAliasedField(recB, ['polno', 'pol_no']), 'P102');
});

test('normalizeAqfForecast 相容 2026/11/10 新增之 TimePeriod 與 4 日預報，並強制 +08:00 轉換', () => {
  const payload = {
    records: [
      {
        Area: '中部',
        ForecastDate: '2026-12-06',
        TimePeriod: '上午',
        AQI: '88',
        MajorPollutant: '細懸浮微粒',
        PublishTime: '2026-12-06 10:30',
        Content: '今日環境風場為偏東風，西半部背風側擴散條件較差，午後受光化作用影響臭氧濃度易上升。',
      },
      {
        area: '中部',
        forecast_date: '2026-12-06',
        time_period: '下午',
        aqi: '112',
        major_pollutant: '臭氧八小時',
        publish_time: '2026/12/06 10:30:00',
        content: '今日環境風場為偏東風，西半部背風側擴散條件較差，午後受光化作用影響臭氧濃度易上升。',
      },
      {
        Area: '中部',
        ForecastDate: '2026-12-07',
        AQI: '75',
        MajorPollutant: '細懸浮微粒',
        PublishTime: '2026-12-06 10:30',
      },
      {
        Area: '中部',
        ForecastDate: '2026-12-08',
        AQI: '64',
        PublishTime: '2026-12-06 10:30',
      },
      {
        Area: '中部',
        ForecastDate: '2026-12-09',
        AQI: '58',
        PublishTime: '2026-12-06 10:30',
      },
      {
        Area: '中部',
        ForecastDate: '2026-12-10',
        AQI: '52',
        PublishTime: '2026-12-06 10:30',
      },
    ],
  };

  const result = normalizeAqfForecast(payload);
  assert.equal(result.valid, true);
  // 2026-12-06 10:30 (+08:00) === 2026-12-06T02:30:00.000Z
  assert.equal(result.sourceUpdatedAt, '2026-12-06T02:30:00.000Z');
  assert.ok(result.content.includes('偏東風'));

  const central = result.areas['中部'];
  // 12/06 上午＋下午，加上 12/07、12/08、12/09 共 4 日（剔除第 5 日 12/10）
  assert.equal(central.length, 5);
  assert.equal(central[0].timePeriod, '上午');
  assert.equal(central[0].aqi, 88);
  assert.equal(central[1].timePeriod, '下午');
  assert.equal(central[1].aqi, 112);
  assert.equal(central[2].timePeriod, '全日');
  assert.equal(central.some((e) => e.forecastDate === '2026-12-10'), false);
});

test('normalizeSandstormForecast 僅於 PublishTime 在 48 小時內視為有效沙塵公告', () => {
  const nowMs = Date.parse('2026-12-06T06:00:00.000Z'); // 2026-12-06 14:00 臺北

  const activeNotice = normalizeSandstormForecast(
    [
      {
        Title: '東北季風挾帶境外沙塵影響臺灣',
        Content: '中國內蒙沙塵隨冷高壓南下，北部及離島 PM10 偏高。',
        Area: '北部、馬祖、金門',
        PublishTime: '2026-12-05 16:00:00', // 22 小時前
      },
    ],
    nowMs
  );
  assert.equal(activeNotice.active, true);
  assert.equal(activeNotice.publishTime, '2026-12-05T08:00:00.000Z');
  // 標題寫「影響臺灣」，涵蓋全部 10 區
  assert.equal(activeNotice.areas.length, 10);

  const staleNotice = normalizeSandstormForecast(
    [
      {
        Title: '舊沙塵公告',
        Content: '已超過 48 小時之舊公告',
        PublishTime: '2026-12-03 10:00:00', // 76 小時前
      },
    ],
    nowMs
  );
  assert.equal(staleNotice.active, false);
});

test('aggregateCemsSummary 過濾舊小時與停爐校正，精準聚合 byCounty 與 byPlant（含超標與 ≥80% 接近上限）', () => {
  const cemsRecords = [
    // 舊小時（12:00）應被最新小時（13:00）過濾掉
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: '台灣電力股份有限公司台中發電廠',
      polno: 'P001',
      itemdesc: '二氧化硫(SO2)',
      m_val: '999',
      std: '60',
      unit: 'ppm',
      code2: '11',
      code2desc: '超標',
      m_time: '2026-12-06 12:00:00',
    },
    // 停爐／校正紀錄（13:00）應被過濾掉
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: '台灣電力股份有限公司台中發電廠',
      polno: 'P002',
      itemdesc: '氮氧化物(NOx)',
      m_val: '220',
      std: '100',
      unit: 'ppm',
      code2: '20',
      code2desc: '停爐',
      m_time: '2026-12-06 13:00:00',
    },
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: '台灣電力股份有限公司台中發電廠',
      polno: 'P003',
      itemdesc: '二氧化硫(SO2)',
      m_val: '80',
      std: '60',
      unit: 'ppm',
      code2: '30',
      code2desc: '全幅校正',
      m_time: '2026-12-06 13:00:00',
    },
    // 台中電廠有效運轉：SO2 接近上限 (50/60 = 0.83)
    {
      epb_county: '台中市環保局',
      cno: 'L0200476',
      abbr: '台灣電力股份有限公司台中發電廠',
      pol_no: 'P001',
      item_desc: '二氧化硫(SO2)',
      m_value: '50',
      std: '60',
      unit: 'ppm',
      code2: '10',
      code2_desc: '正常',
      m_time: '2026/12/06 13:00:00',
    },
    // 台中電廠有效運轉：NOx 正常 (45/100 = 0.45)
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: '台灣電力股份有限公司台中發電廠',
      polno: 'P001',
      itemdesc: '氮氧化物(NOx)',
      m_val: '45',
      std: '100',
      unit: 'ppm',
      code2: '10',
      code2desc: '正常',
      m_time: '2026-12-06 13:00:00',
    },
    // 台中焚化爐：正常運轉
    {
      epb: '臺中市',
      cno: 'L0400100',
      abbr: '臺中市后里資源回收廠',
      polno: 'P101',
      itemdesc: '不透光率',
      m_val: '4',
      std: '20',
      unit: '%',
      code2: '10',
      code2desc: '正常',
      m_time: '2026-12-06 13:00:00',
    },
    // 高雄鋼鐵廠：超標 (165 > 150)
    {
      epb: '高雄市',
      cno: 'E5600111',
      abbr: '中國鋼鐵股份有限公司',
      polno: 'P201',
      itemdesc: '氮氧化物(NOx)',
      m_val: '165',
      std: '150',
      unit: 'ppm',
      code2: '11',
      code2desc: '超過標準',
      m_time: '2026-12-06 13:00:00',
    },
  ];

  const flareRecords = [
    {
      epb: '高雄市',
      cno: 'E5600222',
      abbr: '台灣中油林園石化廠',
      polno: 'F001',
      flow: '320',
      code2desc: '異常排放',
      m_time: '2026-12-06 13:00:00',
    },
  ];

  const summary = aggregateCemsSummary({
    cemsPayload: { records: cemsRecords },
    flarePayload: flareRecords,
    fetchedAt: '2026-12-06T05:15:00.000Z',
  });

  assert.equal(summary.schemaVersion, CEMS_SUMMARY_SCHEMA_VERSION);
  assert.equal(summary.sourceUpdatedAt, '2026-12-06T05:00:00.000Z');
  assert.equal(summary.latestDataHour, '2026-12-06 13:00');
  assert.equal(summary.totalOperatingStacks, 3);
  assert.equal(summary.totalExceededCount, 1);
  assert.equal(summary.totalNearLimitCount, 1);

  const tc = summary.byCounty['臺中市'];
  assert.deepEqual(tc.operatingStacks, { power: 1, industry: 0, incinerator: 1, total: 2 });
  assert.equal(tc.exceededCount, 0);
  assert.equal(tc.nearLimitCount, 1);
  assert.equal(tc.nearLimitItems[0].ratio, 0.83);

  const kh = summary.byCounty['高雄市'];
  assert.equal(kh.exceededCount, 1);
  assert.equal(kh.exceededItems[0].abbr, '中國鋼鐵股份有限公司');
  assert.equal(kh.flareActiveCount, 1);
  assert.equal(kh.flareAbnormalCount, 1);

  const taichungPlant = summary.byPlant['taichung'];
  assert.ok(taichungPlant);
  assert.equal(taichungPlant.powerFacilityId, 'coal-taichung');
  assert.equal(taichungPlant.status, 'near_limit');
  assert.equal(taichungPlant.operatingStacks, 1);
  assert.equal(taichungPlant.pollutants.so2?.maxValue, 50);
  assert.equal(taichungPlant.pollutants.nox?.maxValue, 45);
});

test('CEMS 誤判修復：排除未逾限、過濾停車/起火/歲(檢)修、精準區分輔助測項與 SO2/NO2/CO2、聚合前去重', () => {
  // 否定詞與輔助測項純函式邊界驗證
  assert.equal(isExceededCemsDesc('固定污染源正常運轉，監測設施正常，數值未逾限'), false);
  assert.equal(isExceededCemsDesc('數值逾限'), true);
  assert.equal(isExceededCemsDesc('固定污染源超過排放標準限值'), true);
  assert.equal(isExceededCemsDesc('固定污染源未超過排放標準限值'), false);

  assert.equal(isAuxiliaryCemsItem('氧氣監測設施一小時數據平均值'), true);
  assert.equal(isAuxiliaryCemsItem('含氧率(O2)'), true);
  assert.equal(isAuxiliaryCemsItem('溫度監測設施一小時數據平均值'), true);
  assert.equal(isAuxiliaryCemsItem('排放流率監測設施一小時數據平均值'), true);
  assert.equal(isAuxiliaryCemsItem('二氧化硫(SO2)'), false);
  assert.equal(isAuxiliaryCemsItem('氮氧化物(NO2)'), false);
  assert.equal(isAuxiliaryCemsItem('二氧化碳(CO2)'), false);
  assert.equal(isAuxiliaryCemsItem('二氧化硫(SO₂)'), false);
  assert.equal(isAuxiliaryCemsItem('氮氧化物(NO₂)'), false);
  assert.equal(isAuxiliaryCemsItem('二氧化碳(CO₂)'), false);
  assert.equal(isAuxiliaryCemsItem('氧氣(O₂)'), true);
  assert.equal(isAuxiliaryCemsItem('不透光率(%)'), false);

  // 燃燒塔否定詞驗證（H2）
  assert.equal(isAbnormalFlareDesc('未超標'), false);
  assert.equal(isAbnormalFlareDesc('無異常'), false);
  assert.equal(isAbnormalFlareDesc('異常排放'), true);
  assert.equal(isActiveFlareDesc('未啟用'), false);
  assert.equal(isActiveFlareDesc('正常使用'), true);

  const realLikeRecords = [
    // 1. 正常未逾限（舊版誤判為 exceeded）
    {
      epb: '基隆市',
      cno: 'C1400170',
      abbr: '台灣電力股份有限公司協和發電廠',
      polno: 'P401',
      itemdesc: '二氧化硫監測設施一小時數據平均值',
      m_val: '141.3',
      std: '250',
      unit: 'ppm',
      code2: '10',
      code2desc: '固定污染源正常運轉，防制設施正常運轉/核定使用監測設施/監測設施正常，數值未逾限',
      m_time: '2026-12-31 08:00:00',
    },
    // 2. 停車期間／起火期間／歲(檢)修期間（須全部過濾，不計入 operatingStacks）
    {
      epb: '桃園市',
      cno: 'H4604568',
      abbr: '長生電力股份有限公司',
      polno: 'P004',
      itemdesc: '氮氧化物監測設施一小時數據平均值',
      m_val: '0.08',
      std: '40',
      unit: 'ppm',
      code2: '10',
      code2desc: '固定污染源停車期間，防制設施正常運轉，數值未逾限',
      m_time: '2026-12-31 08:00:00',
    },
    {
      epb: '高雄市',
      cno: 'E5600111',
      abbr: '某工廠',
      polno: 'P001',
      itemdesc: '氮氧化物(NOx)',
      m_val: '10',
      std: '40',
      unit: 'ppm',
      code2: '10',
      code2desc: '固定污染源起火期間，數值未逾限',
      m_time: '2026-12-31 08:00:00',
    },
    {
      epb: '高雄市',
      cno: 'E5600112',
      abbr: '另一工廠',
      polno: 'P002',
      itemdesc: '氮氧化物(NOx)',
      m_val: '10',
      std: '40',
      unit: 'ppm',
      code2: '10',
      code2desc: '歲(檢)修期間，數值未逾限',
      m_time: '2026-12-31 08:00:00',
    },
    // 3. 溫度高於標準但官方明示未逾限（且為輔助測項）→ 不得算超標
    {
      epb: '屏東縣',
      cno: 'T4200001',
      abbr: '某焚化廠',
      polno: 'P001',
      itemdesc: '溫度監測設施一小時數據平均值',
      m_val: '203.97',
      std: '120',
      unit: '℃',
      code2: '10',
      code2desc: '固定污染源正常運轉，數值未逾限',
      m_time: '2026-12-31 08:00:00',
    },
    // 4. 澎湖真超標出現重複列 2 筆 → 聚合前去重，exceededCount 必須為 1 而非 2
    {
      epb: '澎湖縣',
      cno: 'X0501232',
      abbr: '尖山發電廠',
      polno: 'P011',
      itemdesc: '氮氧化物監測設施一小時數據平均值',
      m_val: '506.3',
      std: '363',
      unit: 'ppm',
      code2: '10',
      code2desc: '固定污染源正常運轉，防制設施正常運轉，數值逾限',
      m_time: '2026-12-31 08:00:00',
    },
    {
      epb: '澎湖縣',
      cno: 'X0501232',
      abbr: '尖山發電廠',
      polno: 'P011',
      itemdesc: '氮氧化物監測設施一小時數據平均值',
      m_val: '506.3',
      std: '363',
      unit: 'ppm',
      code2: '10',
      code2desc: '固定污染源正常運轉，防制設施正常運轉，數值逾限',
      m_time: '2026-12-31 08:00:00',
    },
  ];

  const fixed = aggregateCemsSummary({
    cemsPayload: { records: realLikeRecords },
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });

  assert.equal(fixed.schemaVersion, '1.1');
  assert.equal(fixed.totalOperatingStacks, 3, '基隆協和 + 屏東焚化(有效連線) + 澎湖尖山');
  assert.equal(fixed.totalExceededCount, 1, '只有澎湖 1 筆真超標（且已去重）');
  assert.equal(fixed.byCounty['基隆市'].exceededCount, 0);
  assert.equal(fixed.byCounty['桃園市'].operatingStacks.total, 0);
  assert.equal(fixed.byCounty['高雄市'].operatingStacks.total, 0);
  assert.equal(fixed.byCounty['屏東縣'].exceededCount, 0);
  assert.equal(fixed.byCounty['澎湖縣'].exceededCount, 1);
  assert.equal(fixed.byCounty['澎湖縣'].exceededItems.length, 1);

  // M2: 同鍵同時間異值去重必須不受輸入順序影響（保留較高比率／測值），且燃燒塔缺 cno 以 abbr 區分
  const r110 = {
    epb: '高雄市',
    cno: 'E1234567',
    abbr: '測試廠',
    polno: 'P001',
    itemdesc: '二氧化硫(SO2)',
    m_val: '110',
    std: '100',
    unit: 'ppm',
    code2: '10',
    code2desc: '數值逾限',
    m_time: '2026-12-31 08:00:00',
  };
  const r180 = { ...r110, m_val: '180' };
  const flaresNoCno = [
    { epb: '高雄市', abbr: '甲廠', polno: 'F001', flow: '10', code2desc: '啟用', m_time: '2026-12-31 08:00:00' },
    { epb: '高雄市', abbr: '乙廠', polno: 'F001', flow: '12', code2desc: '啟用', m_time: '2026-12-31 08:00:00' },
    { epb: '高雄市', abbr: '丙廠', polno: 'F001', flow: '0', code2desc: '未超標', m_time: '2026-12-31 08:00:00' },
  ];
  const orderA = aggregateCemsSummary({
    cemsPayload: [r110, r180],
    flarePayload: flaresNoCno,
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  const orderB = aggregateCemsSummary({
    cemsPayload: [r180, r110],
    flarePayload: flaresNoCno,
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(orderA.byCounty['高雄市'].exceededItems[0].value, 180);
  assert.equal(orderB.byCounty['高雄市'].exceededItems[0].value, 180);
  assert.equal(orderA.byCounty['高雄市'].flareActiveCount, 2, '缺 cno 不可把甲乙兩廠誤合併');
  assert.equal(orderA.byCounty['高雄市'].flareAbnormalCount, 0, '未超標不可判為異常');

  // 第二輪回歸：H2 進階否定語句、M1 Unicode 下標電廠歸類與去重、M2 比率相同比原值、燃燒塔較新停用覆蓋舊啟用
  assert.equal(isAbnormalFlareDesc('沒有異常'), false);
  assert.equal(isAbnormalFlareDesc('未發生異常'), false);
  assert.equal(isActiveFlareDesc('沒有啟用'), false);

  const unicodeSo2 = {
    epb: '臺中市',
    cno: 'L0200476',
    abbr: '台中發電廠',
    polno: 'P001',
    itemdesc: 'SO₂',
    m_val: '80',
    std: '60',
    unit: 'ppm',
    code2: '10',
    code2desc: '數值逾限',
    m_time: '2026-12-31 08:00:00',
  };
  const asciiSo2 = { ...unicodeSo2, itemdesc: 'SO2' };
  const uniAgg = aggregateCemsSummary({
    cemsPayload: [unicodeSo2, asciiSo2],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(uniAgg.totalExceededCount, 1, 'SO₂ 與 SO2 必須去重為 1 筆');
  assert.equal(uniAgg.byPlant['taichung']?.pollutants.so2?.maxValue, 80, 'SO₂ 必須寫入電廠 so2 峰值');

  const tieA = { ...r110, m_val: '110', std: '100' };
  const tieB = { ...r110, m_val: '220', std: '200' };
  const tieOrder1 = aggregateCemsSummary({ cemsPayload: [tieA, tieB], fetchedAt: '2026-12-31T03:15:00.000Z' });
  const tieOrder2 = aggregateCemsSummary({ cemsPayload: [tieB, tieA], fetchedAt: '2026-12-31T03:15:00.000Z' });
  assert.equal(tieOrder1.byCounty['高雄市'].exceededItems[0].value, 220, '同比率應保留較高原始測值');
  assert.equal(tieOrder2.byCounty['高雄市'].exceededItems[0].value, 220, '反轉順序結果必須一致');

  const flareStop = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      { epb: '高雄市', cno: 'E999', abbr: '丁廠', polno: 'F001', flow: '0', code2desc: '啟用', m_time: '2026-12-31 08:00:00' },
      { epb: '高雄市', cno: 'E999', abbr: '丁廠', polno: 'F001', flow: '0', code2desc: '停用', m_time: '2026-12-31 09:00:00' },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(flareStop.byCounty['高雄市'].flareActiveCount, 0, '較新停用紀錄必須覆蓋舊啟用紀錄');

  // 第三輪回歸：H2 聚合層級否定語句、M2 缺標準與同數值全序決定性去重
  const flareNegAgg = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      { epb: '高雄市', cno: 'E888', abbr: '戊廠', polno: 'F001', flow: '0', code2desc: '未發生排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E888', abbr: '戊廠', polno: 'F002', flow: '0', code2desc: '無黑煙排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E888', abbr: '戊廠', polno: 'F003', flow: '0', code2desc: '無異常排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E888', abbr: '戊廠', polno: 'F004', flow: '0', code2desc: '無異常，但正常使用', m_time: '2026-12-31 09:00:00' },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(flareNegAgg.byCounty['高雄市'].flareActiveCount, 1, '只有「無異常，但正常使用」為啟用');
  assert.equal(flareNegAgg.byCounty['高雄市'].flareAbnormalCount, 0);

  const transA = { ...r110, m_val: '110', std: '50' }; // ratio 2.2
  const transB = { ...r110, m_val: '180', std: '' }; // 無標準
  const transC = { ...r110, m_val: '220', std: '200' }; // ratio 1.1
  const perm1 = aggregateCemsSummary({ cemsPayload: [transA, transB, transC], fetchedAt: '2026-12-31T03:15:00.000Z' });
  const perm2 = aggregateCemsSummary({ cemsPayload: [transC, transB, transA], fetchedAt: '2026-12-31T03:15:00.000Z' });
  const perm3 = aggregateCemsSummary({ cemsPayload: [transB, transC, transA], fetchedAt: '2026-12-31T03:15:00.000Z' });
  assert.equal(perm1.byCounty['高雄市'].exceededItems[0].value, 110, '缺標準不應破壞比率遞移性');
  assert.equal(perm2.byCounty['高雄市'].exceededItems[0].value, 110);
  assert.equal(perm3.byCounty['高雄市'].exceededItems[0].value, 110);

  const flareDesc1 = { epb: '高雄市', cno: 'E777', abbr: '己廠', polno: 'F001', flow: '10', temp: '200', code2desc: '啟用', m_time: '2026-12-31 09:00:00' };
  const flareDesc2 = { ...flareDesc1, code2desc: '正常使用' };
  const fOrder1 = aggregateCemsSummary({ cemsPayload: [], flarePayload: [flareDesc1, flareDesc2], fetchedAt: '2026-12-31T03:15:00.000Z' });
  const fOrder2 = aggregateCemsSummary({ cemsPayload: [], flarePayload: [flareDesc2, flareDesc1], fetchedAt: '2026-12-31T03:15:00.000Z' });
  assert.equal(
    fOrder1.byCounty['高雄市'].flareItems[0].statusDesc,
    fOrder2.byCounty['高雄市'].flareItems[0].statusDesc,
    '燃燒塔同時間同狀態同流量同溫度，反轉順序必須保留相同 statusDesc'
  );
  assert.equal(fOrder1.byCounty['高雄市'].flareItems[0].statusDesc, '正常使用');

  // 第四輪回歸：H2 複合否定語句與子句掃描、M2 全輸出欄位反轉順序 deepEqual + JSON.stringify 一致
  const flareCompoundAgg = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      { epb: '高雄市', cno: 'E666', abbr: '庚廠', polno: 'F001', flow: '0', code2desc: '無異常廢氣排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E666', abbr: '庚廠', polno: 'F002', flow: '0', code2desc: '未發生黑煙或異常排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E666', abbr: '庚廠', polno: 'F003', flow: '0', code2desc: '未啟用排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E666', abbr: '庚廠', polno: 'F004', flow: '0', code2desc: '無異常，但正常使用', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E666', abbr: '庚廠', polno: 'F005', flow: '0', code2desc: '正常使用且無異常', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E666', abbr: '庚廠', polno: 'F006', flow: '0', code2desc: '啟用（無異常）', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E666', abbr: '庚廠', polno: 'F007', flow: '0', code2desc: '未發生異常，但有黑煙', m_time: '2026-12-31 09:00:00' },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(flareCompoundAgg.byCounty['高雄市'].flareActiveCount, 4, '僅 4 筆肯定啟用／異常紀錄生效');
  assert.equal(flareCompoundAgg.byCounty['高雄市'].flareAbnormalCount, 1, '僅「未發生異常，但有黑煙」判為異常');
  assert.equal(isActiveFlareDesc('非計畫性排放'), true);

  const detStacks = [
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: '台中發電廠',
      polno: 'P001',
      itemdesc: '二氧化硫(SO2)',
      m_val: '80',
      std: '60',
      unit: 'ppm',
      code2: '10',
      code2desc: '數值逾限',
      m_time: '2026-12-31 09:00:00',
    },
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: '台中發電廠',
      polno: 'P001',
      itemdesc: '二氧化硫(SO₂)',
      m_val: '80',
      std: '60',
      unit: 'ppm',
      code2: '10',
      code2desc: '數值逾限',
      m_time: '2026-12-31 09:00:00',
    },
    {
      epb: '高雄市',
      cno: 'E5600111',
      abbr: '興達發電廠',
      polno: 'P002',
      itemdesc: '氮氧化物(NOx)',
      m_val: '120',
      std: '100',
      unit: 'ppm',
      code2: '10',
      code2desc: '數值逾限',
      m_time: '2026-12-31 09:00:00',
    },
  ];
  const detFlares = [
    { epb: '高雄市', cno: 'E777', abbr: '己廠A', polno: 'F001', flow: '10', temp: '200', code2desc: '正常使用', m_time: '2026-12-31 09:00:00' },
    { epb: '高雄市', cno: 'E777', abbr: '己廠B', polno: 'F001', flow: '10', temp: '200', code2desc: '正常使用', m_time: '2026-12-31 09:00:00' },
  ];
  const detForward = aggregateCemsSummary({
    cemsPayload: detStacks,
    flarePayload: detFlares,
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  const detReverse = aggregateCemsSummary({
    cemsPayload: [...detStacks].reverse(),
    flarePayload: [...detFlares].reverse(),
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.deepEqual(detForward, detReverse, '反轉輸入順序後完整物件必須相等');
  assert.equal(JSON.stringify(detForward), JSON.stringify(detReverse), '反轉輸入順序後 JSON 序列化必須完全一致');

  // 第五輪回歸：H2 並列子句切分與否定範圍、M2-① pollutants 鍵順序固定、M2-② 煙道 cno 最終決勝
  const flareParallelAgg = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      { epb: '高雄市', cno: 'E555', abbr: '辛廠', polno: 'F001', flow: '0', code2desc: '無異常且正常使用', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E555', abbr: '辛廠', polno: 'F002', flow: '0', code2desc: '無異常並正常使用', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E555', abbr: '辛廠', polno: 'F003', flow: '0', code2desc: '未超標且有黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E555', abbr: '辛廠', polno: 'F004', flow: '0', code2desc: '無異常並沒有黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E555', abbr: '辛廠', polno: 'F005', flow: '0', code2desc: '未發生黑煙或異常排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E555', abbr: '辛廠', polno: 'F006', flow: '0', code2desc: '無異常且無黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E555', abbr: '辛廠', polno: 'F007', flow: '0', code2desc: '不再排放', m_time: '2026-12-31 09:00:00' },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(flareParallelAgg.byCounty['高雄市'].flareActiveCount, 3, '並列肯定子句必須保留（F001/F002/F003）');
  assert.equal(flareParallelAgg.byCounty['高雄市'].flareAbnormalCount, 1, '「未超標且有黑煙」必須判為異常');
  assert.deepEqual(
    flareParallelAgg.byCounty['高雄市'].flareItems.map((item) => [item.polNo, item.status]),
    [
      ['F003', 'abnormal'],
      ['F001', 'active'],
      ['F002', 'active'],
    ],
    '逐筆核對並列子句燃燒塔編號與狀態'
  );

  // 第六輪回歸：H2 補齊「並沒／並不／沒／不曾／不見／不具」對稱否定詞，逐筆斷言 (polNo, status)
  const flareMeiAgg = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F001', flow: '0', code2desc: '無異常且正常使用', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F002', flow: '0', code2desc: '無異常並正常使用', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F003', flow: '0', code2desc: '未超標且有黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F004', flow: '0', code2desc: '無異常且並沒排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F005', flow: '0', code2desc: '未超標且並沒黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F006', flow: '0', code2desc: '無異常且沒黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F007', flow: '0', code2desc: '並沒黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F008', flow: '0', code2desc: '無異常且並不排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F009', flow: '0', code2desc: '未超標且不見黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E444', abbr: '壬廠', polno: 'F010', flow: '0', code2desc: '不斷排放', m_time: '2026-12-31 09:00:00' },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(flareMeiAgg.byCounty['高雄市'].flareActiveCount, 4);
  assert.equal(flareMeiAgg.byCounty['高雄市'].flareAbnormalCount, 1);
  assert.deepEqual(
    flareMeiAgg.byCounty['高雄市'].flareItems.map((item) => [item.polNo, item.status]),
    [
      ['F003', 'abnormal'],
      ['F001', 'active'],
      ['F002', 'active'],
      ['F010', 'active'],
    ],
    '逐筆核對「並沒／並不／沒／不見」否定詞排除與「不斷排放」肯定保留'
  );

  // 第七輪回歸：H2 移除無條件「並無／並未／並沒／並不」，改由「並」切分子句後交給嚴格前瞻規則處理
  const flareBingBuAgg = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      { epb: '高雄市', cno: 'E333', abbr: '癸廠', polno: 'F001', flow: '0', code2desc: '設備運轉並不斷排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E333', abbr: '癸廠', polno: 'F002', flow: '0', code2desc: '設備運轉並不斷冒出黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E333', abbr: '癸廠', polno: 'F003', flow: '0', code2desc: '正常使用並不斷冒出黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E333', abbr: '癸廠', polno: 'F004', flow: '0', code2desc: '並不時出現黑煙', m_time: '2026-12-31 09:00:00' },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(flareBingBuAgg.byCounty['高雄市'].flareActiveCount, 4);
  assert.equal(flareBingBuAgg.byCounty['高雄市'].flareAbnormalCount, 3);
  assert.deepEqual(
    flareBingBuAgg.byCounty['高雄市'].flareItems.map((item) => [item.polNo, item.status]),
    [
      ['F002', 'abnormal'],
      ['F003', 'abnormal'],
      ['F004', 'abnormal'],
      ['F001', 'active'],
    ],
    '逐筆核對「並不斷／並不時」肯定語境保留'
  );

  // 第八輪回歸：H2 收斂為「否定優先＋固定肯定副詞排除」，覆蓋「並不會／並不冒」與既有肯定對照
  const flareNegPriorityAgg = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      { epb: '高雄市', cno: 'E222', abbr: '甲子廠', polno: 'F001', flow: '0', code2desc: '並不會排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E222', abbr: '甲子廠', polno: 'F002', flow: '0', code2desc: '正常使用並不冒黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E222', abbr: '甲子廠', polno: 'F003', flow: '0', code2desc: '並不會出現黑煙', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E222', abbr: '甲子廠', polno: 'F004', flow: '0', code2desc: '設備運轉並不斷排放', m_time: '2026-12-31 09:00:00' },
      { epb: '高雄市', cno: 'E222', abbr: '甲子廠', polno: 'F005', flow: '0', code2desc: '並不時出現黑煙', m_time: '2026-12-31 09:00:00' },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(flareNegPriorityAgg.byCounty['高雄市'].flareActiveCount, 3);
  assert.equal(flareNegPriorityAgg.byCounty['高雄市'].flareAbnormalCount, 1);
  assert.deepEqual(
    flareNegPriorityAgg.byCounty['高雄市'].flareItems.map((item) => [item.polNo, item.status]),
    [
      ['F005', 'abnormal'],
      ['F002', 'active'],
      ['F004', 'active'],
    ],
    '逐筆核對「並不會／並不冒」排除與「不斷／不時」保留'
  );

  // 第九輪回歸：H3 官方 AQX_P_493 FlareNo 別名、H4 M_Value 依 Item/ItemDesc/Unit 嚴格分流與同小時多測項合併
  const officialTempOnly = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AA02',
        Item: 'A281',
        ItemDesc: '母火溫度',
        M_Value: '24.83',
        Unit: '℃',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AA03',
        Item: 'A281',
        M_Value: '24.83',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AA04',
        Item: 'A248',
        ItemDesc: '淨熱值',
        M_Value: '8500',
        Unit: 'kcal/Nm3',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.ok(officialTempOnly.sourceUpdatedAt, '官方 FlareNo 紀錄不得遭略過');
  assert.equal(officialTempOnly.byCounty['雲林縣'].flareActiveCount, 0, '溫度／熱值／無單位純代碼 M_Value 絕不可誤判為啟用');
  assert.deepEqual(officialTempOnly.byCounty['雲林縣'].flareItems, []);

  const officialMultiMetric = [
    {
      Epb_County: '雲林縣',
      CNO: 'P5801234',
      Abbr: '某石化廠',
      FlareNo: 'AA02',
      Item: 'A281',
      ItemDesc: '母火溫度',
      M_Value: '24.83',
      Unit: '℃',
      Code2Desc: '正常',
      M_Time: '2026-12-31 09:00:00',
    },
    {
      Epb_County: '雲林縣',
      CNO: 'P5801234',
      Abbr: '某石化廠',
      FlareNo: 'AA02',
      Item: 'A282',
      ItemDesc: '排放流率',
      M_Value: '320.5',
      Unit: 'Nm3/hr',
      Code2Desc: '正常',
      M_Time: '2026-12-31 09:00:00',
    },
  ];
  const offFwd = aggregateCemsSummary({ cemsPayload: [], flarePayload: officialMultiMetric, fetchedAt: '2026-12-31T03:15:00.000Z' });
  const offRev = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [...officialMultiMetric].reverse(),
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(offFwd.byCounty['雲林縣'].flareActiveCount, 1);
  assert.equal(offFwd.byCounty['雲林縣'].flareItems[0].polNo, 'AA02');
  assert.equal(offFwd.byCounty['雲林縣'].flareItems[0].flowRate, 320.5);
  assert.equal(offFwd.byCounty['雲林縣'].flareItems[0].temp, 24.8);
  assert.deepEqual(offFwd, offRev, '同座燃燒塔多測項正反序物件必須相等');
  assert.equal(JSON.stringify(offFwd), JSON.stringify(offRev), '同座燃燒塔多測項正反序 JSON 必須完全一致');

  // 第十輪回歸：H4-1 單位優先與嚴格互斥分流（交錯名稱與純體積單位）
  const officialCrossCases = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AB01',
        Item: 'A281',
        ItemDesc: '流量計溫度',
        M_Value: '24.83',
        Unit: '℃',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AB02',
        Item: 'A248',
        ItemDesc: '流量加權淨熱值',
        M_Value: '8500',
        Unit: 'kcal/Nm3',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AB03',
        Item: 'A299',
        ItemDesc: '累積體積',
        M_Value: '24.83',
        Unit: 'Nm3',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.ok(officialCrossCases.sourceUpdatedAt, '交錯情境有效紀錄不得遭略過');
  assert.equal(officialCrossCases.byCounty['雲林縣'].flareActiveCount, 0, '溫度／熱值／純體積單位不得誤判啟用');
  assert.deepEqual(officialCrossCases.byCounty['雲林縣'].flareItems, []);

  const officialTempAndFlow = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AB04',
        Item: 'A281',
        ItemDesc: '流量計溫度',
        M_Value: '24.83',
        Unit: '℃',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AB04',
        Item: 'A282',
        ItemDesc: '廢氣排放流率',
        M_Value: '320.5',
        Unit: 'Nm3/hr',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(officialTempAndFlow.byCounty['雲林縣'].flareActiveCount, 1);
  assert.equal(officialTempAndFlow.byCounty['雲林縣'].flareItems[0].flowRate, 320.5);
  assert.equal(officialTempAndFlow.byCounty['雲林縣'].flareItems[0].temp, 24.8);
  assert.equal(officialTempAndFlow.byCounty['雲林縣'].flareItems[0].status, 'active');

  // 第十一輪回歸：H4-1a itemCode 參與關鍵詞分類、H4-1b 移除 sc?m 中的 sm 誤放行
  const officialItemCodeAndUnit = aggregateCemsSummary({
    cemsPayload: [],
    flarePayload: [
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AC01',
        Item: 'TEMP',
        ItemDesc: '',
        M_Value: '24.83',
        Unit: 'Nm3/hr',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AC02',
        Item: 'FLOW',
        ItemDesc: '',
        M_Value: '24.83',
        Unit: '',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AC03',
        Item: 'FLOW',
        ItemDesc: '',
        M_Value: '24.83',
        Unit: 'Nm3',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
      {
        Epb_County: '雲林縣',
        CNO: 'P5801234',
        Abbr: '某石化廠',
        FlareNo: 'AC04',
        Item: 'A282',
        ItemDesc: '廢氣排放流率',
        M_Value: '24.83',
        Unit: 'sm',
        Code2Desc: '正常',
        M_Time: '2026-12-31 09:00:00',
      },
    ],
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(officialItemCodeAndUnit.byCounty['雲林縣'].flareActiveCount, 2);
  assert.deepEqual(
    officialItemCodeAndUnit.byCounty['雲林縣'].flareItems.map((item) => [
      item.polNo,
      item.status,
      item.flowRate,
    ]),
    [
      ['AC02', 'active', 24.83],
      ['AC03', 'active', 24.83],
    ],
    '逐筆核對 itemCode 參與分類與移除 sm 非白名單單位'
  );

  const multiPollutantRows = [
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: '台中發電廠',
      polno: 'P001',
      itemdesc: 'SO₂',
      m_val: '50',
      std: '60',
      unit: 'ppm',
      code2: '10',
      code2desc: '正常',
      m_time: '2026-12-31 09:00:00',
    },
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: '台中發電廠',
      polno: 'P001',
      itemdesc: 'NOx',
      m_val: '45',
      std: '100',
      unit: 'ppm',
      code2: '10',
      code2desc: '正常',
      m_time: '2026-12-31 09:00:00',
    },
  ];
  const mpFwd = aggregateCemsSummary({ cemsPayload: multiPollutantRows, fetchedAt: '2026-12-31T03:15:00.000Z' });
  const mpRev = aggregateCemsSummary({
    cemsPayload: [...multiPollutantRows].reverse(),
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.deepEqual(mpFwd, mpRev, '同電廠多污染物正反序物件必須相等');
  assert.equal(JSON.stringify(mpFwd), JSON.stringify(mpRev), '同電廠多污染物 pollutants 鍵順序必須固定');

  const cnoTieRows = [
    {
      epb: '臺中市',
      cno: 'L0200476',
      abbr: 'L0200476',
      polno: 'P001',
      itemdesc: 'SO2',
      m_val: '80',
      std: '60',
      unit: 'ppm',
      code2: '10',
      code2desc: '數值逾限',
      m_time: '2026-12-31 09:00:00',
    },
    {
      epb: '臺中市',
      cno: '',
      abbr: 'L0200476',
      polno: 'P001',
      itemdesc: 'SO2',
      m_val: '80',
      std: '60',
      unit: 'ppm',
      code2: '10',
      code2desc: '數值逾限',
      m_time: '2026-12-31 09:00:00',
    },
  ];
  const cnoFwd = aggregateCemsSummary({ cemsPayload: cnoTieRows, fetchedAt: '2026-12-31T03:15:00.000Z' });
  const cnoRev = aggregateCemsSummary({
    cemsPayload: [...cnoTieRows].reverse(),
    fetchedAt: '2026-12-31T03:15:00.000Z',
  });
  assert.deepEqual(cnoFwd, cnoRev, '同鍵但 cno 空／非空反轉順序後物件必須相等');
  assert.equal(JSON.stringify(cnoFwd), JSON.stringify(cnoRev), '同鍵但 cno 空／非空反轉順序後 JSON 必須完全一致');
  assert.equal(cnoFwd.byCounty['臺中市'].exceededItems[0].cno, 'L0200476', '必須穩定保留有 cno 之紀錄');
});

test('normalizeAqfForecast 多次發布並存時只取最新一次，並剔除已過去的日期', () => {
  const row = (publish: string, date: string, aqi: string, content: string) => ({
    area: '北部',
    publishtime: publish,
    forecastdate: date,
    aqi,
    content,
  });
  const rows = [
    row('2026-12-24 10:30', '2026-12-24', '55', '24日新原文。'),
    row('2026-12-24 10:30', '2026-12-25', '60', '24日新原文。'),
    // 舊發布排在後面且原文較長，都不得覆蓋新發布
    row('2026-12-19 10:30', '2026-12-19', '90', '19日舊原文，篇幅比較長，不應該被選中。'),
    row('2026-12-22 10:30', '2026-12-25', '99', '22日舊原文，篇幅比較長，不應該被選中。'),
  ];
  for (const payload of [rows, [...rows].reverse()]) {
    const result = normalizeAqfForecast(payload, Date.parse('2026-12-25T04:15:00.000Z'));
    assert.equal(result.content, '24日新原文。');
    assert.equal(result.sourceUpdatedAt, '2026-12-24T02:30:00.000Z');
    assert.deepEqual(
      result.areas['北部'].map((e) => [e.forecastDate, e.aqi]),
      [['2026-12-25', 60]]
    );
  }
});

test('isSandstormImpactNotice 能分辨「無顯著影響」與真正受影響的公告', () => {
  // 環境部 2026-12-24 實際公告
  assert.equal(isSandstormImpactNotice('115年12月25日10時前沙塵對臺灣無顯著影響。'), false);
  assert.equal(isSandstormImpactNotice('蒙古有沙塵發生，預估對臺灣無明顯影響，請持續留意影響。'), false);
  assert.equal(isSandstormImpactNotice('沙塵影響已結束。'), false);
  assert.equal(isSandstormImpactNotice(''), false);
  assert.equal(isSandstormImpactNotice('本島無顯著影響，馬祖、金門 PM10 偏高。'), true);
  assert.equal(isSandstormImpactNotice('東北季風挾帶沙塵影響北部及離島。'), true);
});

test('normalizeAqfForecast 最新發布缺區或缺原文時留空，不以舊發布遞補', () => {
  const nowMs = Date.parse('2026-12-24T04:00:00.000Z');
  const row = (area: string, publish: string, content: string, aqi = '70') => ({
    area,
    publishtime: publish,
    forecastdate: '2026-12-24',
    aqi,
    content,
  });
  const missingArea = normalizeAqfForecast(
    [
      row('北部', '2026-12-24 10:30', '24日新原文。'),
      row('高屏', '2026-12-24 08:30', '24日舊原文，篇幅比較長。'),
    ],
    nowMs
  );
  assert.equal(missingArea.areas['北部'].length, 1);
  assert.deepEqual(missingArea.areas['高屏'], []);
  assert.equal(missingArea.content, '24日新原文。');

  const missingContent = normalizeAqfForecast(
    [row('北部', '2026-12-24 10:30', ''), row('北部', '2026-12-24 08:30', '24日舊原文。')],
    nowMs
  );
  assert.equal(missingContent.content, '');
  assert.deepEqual(missingContent.contentByDate, {});
  assert.equal(missingContent.valid, true);

  // 60 分鐘內視為同一次發布，重複列以較新者為準
  const sameIssue = normalizeAqfForecast(
    [
      row('高屏', '2026-12-24 09:30', '24日原文。', '90'),
      row('北部', '2026-12-24 09:40', '24日原文。', '60'),
      row('北部', '2026-12-24 10:30', '24日原文。', '66'),
    ],
    nowMs
  );
  assert.equal(sameIssue.areas['高屏'][0].aqi, 90);
  assert.equal(sameIssue.areas['北部'][0].aqi, 66);
});

test('parseSandstormImpactAreas 逐子句判讀，只有肯定且點名境內地區才生效', () => {
  for (const text of [
    '。',
    '本日沙塵監測正常。',
    '沙塵影響預報。115年12月25日10時前沙塵對臺灣無顯著影響。',
    '中國北方沙塵影響華北地區，預估對臺灣無顯著影響。',
    '蒙古發生沙塵，請持續留意後續消息。',
    '受偏東風影響，沙塵未南下，對臺灣無顯著影響。',
    '沙塵影響臺灣北部，已於上午結束。',
    '請留意沙塵影響臺灣。',
  ]) {
    assert.deepEqual(parseSandstormImpactAreas(text), [], text);
  }
  assert.deepEqual(parseSandstormImpactAreas('未來沙塵將影響臺灣北部。'), ['北部']);
  assert.deepEqual(parseSandstormImpactAreas('未來36小時沙塵將影響臺灣北部。'), ['北部']);
  assert.deepEqual(parseSandstormImpactAreas('北部沙塵影響已結束，金門仍受沙塵影響。'), ['金門']);
  assert.deepEqual(parseSandstormImpactAreas('北部沙塵影響已結束，惟中南部及離島仍受影響。'), [
    '中部',
    '雲嘉南',
    '高屏',
    '馬祖',
    '金門',
    '澎湖',
  ]);
  assert.equal(parseSandstormImpactAreas('沙塵將影響全臺。').length, 10);
  assert.deepEqual(parseSandstormImpactAreas('沙塵將影響臺灣本島。'), [
    '北部',
    '竹苗',
    '中部',
    '雲嘉南',
    '高屏',
    '宜蘭',
    '花東',
  ]);
  // Area 欄位只能補充，不得單獨生效，也不得擴大到被否定的地區
  assert.deepEqual(parseSandstormImpactAreas('馬祖 PM10 偏高，金門無影響。', ['金門', '澎湖']), [
    '馬祖',
    '澎湖',
  ]);
  assert.deepEqual(parseSandstormImpactAreas('本日沙塵監測正常。', ['北部']), []);
});

test('normalizeSandstormForecast 依官方欄位（PublishTime、Subject、Content）解析影響區', () => {
  const nowMs = Date.parse('2026-12-24T04:00:00.000Z');
  const parse = (subject: string, content: string) =>
    normalizeSandstormForecast(
      [{ PublishTime: '2026-12-24 08:00', Subject: subject, Content: content }],
      nowMs
    );
  assert.deepEqual(parse('沙塵影響預報', '北部已結束，金門仍受影響。').areas, ['金門']);
  const empty = parse('', '');
  assert.deepEqual([empty.active, empty.areas], [false, []]);
  assert.equal(parse('沙塵影響預報', '115年12月25日10時前沙塵對臺灣無顯著影響。').active, false);
});
