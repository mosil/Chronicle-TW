import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateCemsSummary,
  extractMoenvRecords,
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
