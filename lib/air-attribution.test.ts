import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeStationFingerprint,
  buildAirForecastPayload,
  buildCountyAirAttribution,
  type CountyAirAttributionResult,
  type StationReadingInput,
} from './air-attribution';
import { aggregateCemsSummary, type AirForecastFile } from './moenv-normalizer';
import type { PollutantReading } from './types';

function makeReading(overrides: Partial<PollutantReading> = {}): PollutantReading {
  return {
    aqi: 42,
    pm25: 11.2,
    pm10: 24,
    o3: 32,
    no2: 10.5,
    so2: 1.8,
    co: 0.3,
    wd: 45,
    ws: 3.4,
    ...overrides,
  };
}

function kinds(result: CountyAirAttributionResult): string[] {
  return result.layers.atmosphere.regional.signals.map((s) => s.kind);
}

/** 以單日原文建立預報檔（發布與抓取皆為 2026-12-25） */
function makeForecast(content: string, extra: Partial<AirForecastFile> = {}): AirForecastFile {
  return {
    ...buildAirForecastPayload({
      aqfPayload: [
        {
          area: '高屏',
          forecastdate: '2026-12-25',
          aqi: '80',
          publishtime: '2026-12-25 10:30',
          content,
        },
      ],
      fetchedAt: '2026-12-25T04:15:00.000Z',
    }),
    ...extra,
  };
}

function makeStations(ws: number, count = 2): StationReadingInput[] {
  return Array.from({ length: count }, (_, i) => ({
    name: `測站${i + 1}`,
    type: 'general' as const,
    reading: makeReading({ ws }),
  }));
}

test('analyzeStationFingerprint 正確判定微風滯留、交通主導與午後光化臭氧指紋', () => {
  const fp = analyzeStationFingerprint({
    countyReading: makeReading({ aqi: 118, o3: 68, no2: 24, ws: 1.4 }),
    hour: 15,
    stations: [
      { name: '西屯', type: 'general', reading: makeReading({ no2: 14, co: 0.35, ws: 1.5, o3: 66 }) },
      { name: '忠明', type: 'traffic', reading: makeReading({ no2: 26, co: 0.72, ws: 1.3, o3: 58 }) },
      { name: '沙鹿', type: 'industrial', reading: makeReading({ no2: 16, so2: 5.2, ws: 1.4, o3: 62 }) },
    ],
  });

  assert.equal(fp.weakWindStagnation, true);
  assert.equal(fp.avgWindSpeed, 1.4);
  assert.equal(fp.trafficDominance, true);
  assert.equal(fp.trafficNo2Delta, 12);
  assert.equal(fp.photochemicalOzone, true);
  assert.equal(fp.industrialSulfur, true);
});

test('buildCountyAirAttribution 空氣良好（AQI <= 50）時語氣溫和且徽章上限為 3 個', () => {
  const forecast = buildAirForecastPayload({
    aqfPayload: [
      {
        Area: '北部',
        ForecastDate: '2026-12-06',
        TimePeriod: '全日',
        AQI: '40',
        MajorPollutant: '',
        PublishTime: '2026-12-06 10:30',
        Content: '今日受東北季風影響，北部擴散條件良好。',
      },
    ],
    fetchedAt: '2026-12-06T03:15:00.000Z',
  });

  const result = buildCountyAirAttribution({
    countyName: '台北市',
    reading: makeReading({ aqi: 38, pm25: 9.5, ws: 4.1 }),
    hour: 10,
    forecast,
    tedsShare: { point: 8, line: 62, area: 30 },
  });

  assert.equal(result.countyName, '臺北市');
  assert.equal(result.areaName, '北部');
  assert.equal(result.isCleanAir, true);
  assert.ok(result.badges.length >= 1 && result.badges.length <= 3);
  assert.equal(result.badges[0].tone, 'good');
  assert.equal(result.headline, '今天空氣不錯，風幫忙吹散了髒空氣，適合出門走走。');
  assert.equal(result.compactSummary.length, 3);
  assert.ok(result.layers.tedsBaseline.note.includes('年度背景，非此刻單小時比例'));
});

test('buildCountyAirAttribution 空氣偏高時整合三層真實證據、CEMS 超標與上風電廠，且絕不超出 3 個徽章', () => {
  const forecast = buildAirForecastPayload({
    aqfPayload: [
      {
        Area: '中部',
        ForecastDate: '2026-12-06',
        TimePeriod: '下午',
        AQI: '125',
        MajorPollutant: '細懸浮微粒',
        PublishTime: '2026-12-06 10:30',
        Content: '偏東風背風側擴散條件較差，中南部污染物易累積，午後臭氧易上升。',
      },
    ],
    sandstormPayload: [
      {
        Subject: '境外沙塵影響西半部',
        Content: '冷高壓挾帶境外沙塵南下。',
        PublishTime: '2026-12-06 08:00:00',
      },
    ],
    fetchedAt: '2026-12-06T05:15:00.000Z',
    nowMs: Date.parse('2026-12-06T06:00:00.000Z'),
  });

  const cems = aggregateCemsSummary({
    cemsPayload: [
      {
        epb: '臺中市',
        cno: 'L0200476',
        abbr: '台灣電力股份有限公司台中發電廠',
        polno: 'P001',
        itemdesc: '二氧化硫(SO2)',
        m_val: '72',
        std: '60',
        unit: 'ppm',
        code2: '11',
        code2desc: '超標',
        m_time: '2026-12-06 13:00:00',
      },
    ],
    fetchedAt: '2026-12-06T05:15:00.000Z',
  });

  const result = buildCountyAirAttribution({
    countyName: '臺中市',
    reading: makeReading({ aqi: 132, pm25: 48.2, o3: 66, no2: 26, ws: 1.3 }),
    hour: 14,
    stations: [
      { name: '西屯', type: 'general', reading: makeReading({ no2: 14, ws: 1.4, o3: 65 }) },
      { name: '忠明', type: 'traffic', reading: makeReading({ no2: 24, ws: 1.2, o3: 58 }) },
    ],
    forecast,
    cems,
    nearbyPlants: [
      { id: 'coal-taichung', name: '台中電廠', shortName: '台中', fuel: '燃煤', loadPct: 82, isUpwind: true, sameCounty: true },
    ],
    tedsShare: { point: 36, line: 38, area: 26 },
  });

  assert.equal(result.isCleanAir, false);
  assert.equal(result.badges.length, 3);
  assert.equal(result.layers.atmosphere.sandstormActive, true);
  assert.equal(result.layers.realtimeObservation.hasCemsAnomaly, true);
  assert.equal(result.layers.realtimeObservation.nearbyPowerPlants[0].id, 'taichung');
  assert.equal(result.layers.realtimeObservation.nearbyPowerPlants[0].cemsStatus, 'exceeded');
  assert.ok(result.headline.includes('境外沙塵'));
  assert.ok(result.compactSummary[0].startsWith('大氣推手：'));
  assert.ok(result.compactSummary[1].startsWith('此刻觀測：'));
  assert.ok(result.compactSummary[2].startsWith('結構基準（TEDS 13.0 年度）：'));
});

test('預報成因只套用到它描述的日期，「無顯著影響」公告不得變成沙塵徽章', () => {
  const forecast = buildAirForecastPayload({
    aqfPayload: ['2026-12-24', '2026-12-25'].map((date) => ({
      area: '高屏',
      forecastdate: date,
      aqi: '80',
      publishtime: '2026-12-24 10:30',
      content:
        '24日清晨中南部有局部霧或低雲。\n25日環境風場轉為東北風，中南部污染物稍易累積。\n28日至29日可能引發地表揚塵現象。',
    })),
    sandstormPayload: [
      { content: '115年12月25日10時前沙塵對臺灣無顯著影響。', publishtime: '2026-12-24 08:00' },
    ],
    fetchedAt: '2026-12-25T04:15:27.000Z',
  });
  const reading = makeReading({ aqi: 103, pm25: 32.3, ws: 2.5 });
  const today = buildCountyAirAttribution({
    countyName: '高雄市',
    reading,
    date: '2026-12-25',
    hour: 12,
    forecast,
  });
  assert.equal(today.layers.atmosphere.todayForecast?.forecastDate, '2026-12-25');
  assert.equal(today.layers.atmosphere.sandstormActive, false);
  assert.equal(today.headline.includes('沙塵'), false);
  assert.deepEqual(kinds(today), ['accumulation']);
  assert.equal(today.headline, '今天空氣較差，在地排放的髒空氣可能不容易散開。');

  // 查看歷史日期：不得拿目前的預報解釋過去
  const past = buildCountyAirAttribution({
    countyName: '高雄市',
    reading,
    date: '2026-11-30',
    hour: 12,
    forecast,
  });
  assert.equal(past.layers.atmosphere.todayForecast, null);
  assert.deepEqual(kinds(past), []);
  assert.deepEqual(past.layers.atmosphere.regional.national, []);
  assert.equal(past.layers.atmosphere.officialContentExcerpt, '');

  // 舊檔缺 contentByDate 且公告已被誤標為生效時，仍須自行修正
  const { contentByDate: _omitted, ...legacy } = forecast;
  void _omitted;
  const fromLegacy = buildCountyAirAttribution({
    countyName: '高雄市',
    reading,
    date: '2026-12-25',
    hour: 12,
    forecast: { ...legacy, sandstorm: { ...forecast.sandstorm, active: true } },
  });
  assert.equal(fromLegacy.layers.atmosphere.sandstormActive, false);
  assert.deepEqual(kinds(fromLegacy), ['accumulation']);
});

test('風速缺值（數值以 0 填補）不得被判成微風滯留', () => {
  const missing = makeReading({ ws: 0, wd: 0, missing: ['wd', 'ws'] });
  assert.equal(analyzeStationFingerprint({ countyReading: missing }).weakWindStagnation, false);

  const mixed = analyzeStationFingerprint({
    countyReading: makeReading(),
    stations: [
      { name: '甲', type: 'general', reading: makeReading({ ws: 3 }) },
      { name: '乙', type: 'general', reading: missing },
    ],
  });
  assert.equal(mixed.avgWindSpeed, 3);
  assert.equal(mixed.weakWindStagnation, false);
});

test('回看昨天時不輸出預報成因、原文摘錄或沙塵標籤，即使原文仍含昨天的敘述', () => {
  const forecast = buildAirForecastPayload({
    aqfPayload: [
      {
        area: '高屏',
        forecastdate: '2026-12-25',
        aqi: '80',
        publishtime: '2026-12-24 10:30',
        content: '24日中南部污染物易累積。25日中南部污染物稍易累積。',
      },
    ],
    sandstormPayload: [{ subject: '沙塵影響臺灣', publishtime: '2026-12-25 08:00' }],
    fetchedAt: '2026-12-25T04:15:00.000Z',
  });
  const build = (date: string) =>
    buildCountyAirAttribution({
      countyName: '高雄市',
      reading: makeReading({ aqi: 103 }),
      date,
      hour: 12,
      forecast,
    });
  assert.ok(forecast.contentByDate?.['2026-12-24']);
  assert.equal(build('2026-12-25').layers.atmosphere.sandstormActive, true);
  const { atmosphere } = build('2026-12-24').layers;
  assert.deepEqual(atmosphere.regional.signals, []);
  assert.equal(atmosphere.officialContentExcerpt, '');
  assert.equal(atmosphere.sandstormActive, false);
  assert.equal(atmosphere.sandstormTitle, '');
});

test('AQI 缺值不得判成空氣良好，也不給成因', () => {
  const result = buildCountyAirAttribution({
    countyName: '高雄市',
    reading: makeReading({ aqi: 0, pm25: 40, missing: ['aqi'] }),
    date: '2026-12-25',
    forecast: makeForecast('25日中南部污染物易累積。'),
  });
  assert.equal(result.aqi, null);
  assert.equal(result.isCleanAir, false);
  assert.ok(result.headline.includes('沒有 AQI 觀測'));
  assert.deepEqual(result.badges, []);
  assert.equal(result.layers.atmosphere.regional.check, 'insufficient');
});

test('同日上下午預報依觀測小時選取，且預報主污染物不得變成即時臭氧訊號', () => {
  const rows = (periods: Array<[string, string]>) =>
    buildAirForecastPayload({
      aqfPayload: periods.map(([period, pollutant], i) => ({
        area: '高屏',
        forecastdate: '2026-12-25',
        timeperiod: period,
        aqi: String(80 + i),
        majorpollutant: pollutant,
        publishtime: '2026-12-25 07:30',
      })),
      fetchedAt: '2026-12-25T04:15:00.000Z',
    });
  const build = (forecast: AirForecastFile, hour: number) =>
    buildCountyAirAttribution({
      countyName: '高雄市',
      reading: makeReading({ aqi: 80, o3: 20 }),
      hour,
      forecast,
    });
  const both = rows([
    ['上午', '臭氧八小時'],
    ['下午', '細懸浮微粒'],
  ]);
  const period = (r: CountyAirAttributionResult) =>
    r.layers.atmosphere.todayForecast?.timePeriod ?? null;
  assert.equal(period(build(both, 16)), '下午');
  assert.equal(period(build(both, 12)), '下午');
  assert.equal(period(build(both, 11)), '上午');
  assert.equal(
    build(both, 11).layers.realtimeObservation.fingerprint.photochemicalOzone,
    false
  );
  assert.equal(period(build(rows([['全日', '細懸浮微粒']]), 16)), '全日');
  assert.equal(period(build(rows([['上午', '細懸浮微粒']]), 16)), null);
});

test('沙塵徽章只給公告涵蓋的空品區', () => {
  const forecast = makeForecast('25日環境風場為東北風。', {
    sandstorm: {
      active: true,
      publishTime: '2026-12-25T00:00:00.000Z',
      title: '沙塵影響預報',
      content: '北部已結束，金門仍受影響。',
      areas: ['金門'],
    },
  });
  const build = (countyName: string) =>
    buildCountyAirAttribution({ countyName, reading: makeReading({ aqi: 90 }), forecast });
  assert.ok(build('金門縣').badges.some((b) => b.id === 'sandstorm'));
  assert.ok(build('金門縣').headline.includes('沙塵'));
  for (const county of ['臺北市', '高雄市']) {
    assert.equal(build(county).layers.atmosphere.sandstormActive, false);
    assert.equal(build(county).badges.some((b) => b.id === 'sandstorm'), false);
  }
});

test('標題語氣：良好、累積、境外並存、矛盾與沒有天氣訊號', () => {
  const headline = (content: string, aqi: number, ws: number, countyName = '高雄市') =>
    buildCountyAirAttribution({
      countyName,
      reading: makeReading({ aqi, ws }),
      stations: makeStations(ws),
      forecast: makeForecast(content),
    }).headline;
  assert.equal(headline('', 25, 3), '今天空氣不錯，風幫忙吹散了髒空氣，適合出門走走。');
  assert.equal(headline('', 25, 2.3), '今天空氣不錯，髒空氣沒有積在這裡，適合出門走走。');
  assert.equal(
    headline('中南部污染物稍易累積。', 80, 2.5),
    '今天空氣普通，在地排放的髒空氣可能不容易散開。'
  );
  assert.equal(
    headline('高屏可能有境外污染物移入，污染物稍易累積。', 120, 2.5),
    '兩件事疊在一起：可能有境外污染移入，在地排放也不容易散開。'
  );
  // 良好時一律先說空氣不錯，預報與實測矛盾不佔標題
  assert.equal(
    headline('高屏受境外污染物影響。', 30, 2.5),
    '今天空氣不錯，髒空氣沒有積在這裡，適合出門走走。'
  );
  assert.equal(
    headline('環境風場為東北風。', 120, 2.5),
    '今天空氣較差，預報沒有特別提到這裡的原因，先看實測數值。'
  );
  assert.equal(
    headline('', 120, 2.5),
    '今天空氣較差，目前沒有預報可以說明原因，先看實測數值。'
  );
  assert.ok(headline('環境風場為東北風。', 80, 2.5).startsWith('今天空氣普通，預報沒有'));
});

test('偏高且預報與實測矛盾時，矛盾只留在依據，標題仍可採用當地實測', () => {
  const build = (ws: number) =>
    buildCountyAirAttribution({
      countyName: '高雄市',
      reading: makeReading({ aqi: 120, ws }),
      stations: makeStations(ws),
      forecast: makeForecast('高屏擴散條件良好。'),
    });
  for (const ws of [1.2, 2.5]) {
    const { regional } = build(ws).layers.atmosphere;
    assert.equal(regional.check, 'conflict');
    assert.ok(regional.basis.some((b) => b.includes('不一致')));
    assert.equal(build(ws).badges.some((b) => b.id === 'forecast_conflict'), false);
  }
  assert.equal(build(1.2).headline, '今天空氣較差，在地排放的髒空氣不容易散開。');
  assert.equal(build(2.5).headline, '今天空氣較差，預報沒有特別提到這裡的原因，先看實測數值。');
});

test('isPast：開頭用「這天」、不建議出門，也不套用預報', () => {
  const build = (aqi: number, ws: number, missing?: PollutantReading['missing']) =>
    buildCountyAirAttribution({
      countyName: '高雄市',
      reading: makeReading({ aqi, ws, missing }),
      stations: makeStations(ws),
      isPast: true,
      forecast: makeForecast('東北風可能挾帶微量境外污染物移入，中南部污染物易累積。'),
    });
  assert.equal(build(30, 2.5).headline, '這天空氣不錯，髒空氣沒有積在這裡。');
  assert.equal(build(30, 4).headline, '這天空氣不錯，風幫忙吹散了髒空氣。');
  assert.equal(build(120, 1.2).headline, '這天空氣較差，在地排放的髒空氣不容易散開。');
  assert.ok(build(80, 2.5).headline.startsWith('這天空氣普通'));
  assert.ok(build(0, 2.5, ['aqi']).headline.startsWith('這天沒有 AQI'));

  const { atmosphere } = build(120, 2.5).layers;
  assert.deepEqual(atmosphere.regional.signals, []);
  assert.deepEqual(atmosphere.regional.national, []);
  assert.equal(atmosphere.sourceUpdatedAt, null);
  assert.equal(atmosphere.officialContentExcerpt, '');
});

test('當地風速排除背景站；只有背景站的縣市維持原做法', () => {
  const headline = (countyName: string, stations: StationReadingInput[]) =>
    buildCountyAirAttribution({ countyName, reading: makeReading({ aqi: 30, ws: 5 }), stations })
      .headline;
  const background = (name: string, ws: number): StationReadingInput => ({
    name,
    type: 'background',
    reading: makeReading({ ws }),
  });
  assert.equal(headline('新北市', [...makeStations(2, 3), background('富貴角', 11)]).includes('吹散'), false);
  assert.equal(headline('新北市', [...makeStations(3.5, 3), background('富貴角', 11)]).includes('吹散'), true);
  // 市區測站全部斷線時，不得改由富貴角代表新北市
  assert.equal(headline('新北市', [background('富貴角', 11)]).includes('吹散'), false);
  assert.equal(headline('連江縣', [background('馬祖', 5)]).includes('吹散'), true);
  assert.equal(headline('金門縣', [background('金門', 5)]).includes('吹散'), true);
});

test('單卡徽章不重複標題、不含 CEMS 與電廠類，最多 2 枚', () => {
  const build = (content: string, aqi: number, ws = 2.5) =>
    buildCountyAirAttribution({
      countyName: '高雄市',
      reading: makeReading({ aqi, ws }),
      forecast: makeForecast(content),
      nearbyPlants: [{ id: 'dalin', name: '大林電廠', loadPct: 95, sameCounty: true }],
    }).weatherBadges.map((b) => b.id);
  assert.deepEqual(build('', 30, 4), []);
  assert.deepEqual(build('中南部污染物稍易累積。', 80), []);
  assert.deepEqual(
    build('中南部污染物稍易累積；彰化以南沿海地區風速較強，可能引發地表揚塵。', 80),
    ['surface_dust']
  );
  assert.deepEqual(
    build('高屏可能有境外污染物移入，污染物稍易累積，可能引發地表揚塵，午後臭氧易上升，有局部霧。', 80),
    ['surface_dust', 'ozone']
  );
  assert.deepEqual(build('環境風場為東北風。', 80, 1.2), ['weak_wind']);
});

test('hedged 訊號不得用 alert、天氣類徽章最多 2 枚，且文案不踩紅線', () => {
  const contents = [
    '',
    '高屏可能有微量境外污染物移入，污染物稍易累積，可能引發地表揚塵，午後臭氧易上升，有局部霧。',
    '高屏受境外污染物影響，擴散條件不佳。',
    '高屏擴散條件良好。',
  ];
  const weatherIds = new Set([
    'clean_dispersion',
    'sandstorm',
    'external',
    'accumulation',
    'surface_dust',
    'ozone',
    'fog',
    'weak_wind',
  ]);
  for (const content of contents) {
    for (const aqi of [30, 80, 130]) {
      for (const ws of [1, 2.5, 4]) {
        const result = buildCountyAirAttribution({
          countyName: '高雄市',
          reading: makeReading({ aqi, ws, o3: 70 }),
          stations: makeStations(ws),
          hour: 14,
          forecast: makeForecast(content),
        });
        assert.ok(result.badges.length <= 3);
        assert.ok(result.badges.filter((b) => weatherIds.has(b.id)).length <= 2);
        const text = [
          result.headline,
          ...result.badges.map((b) => b.label),
          ...result.compactSummary.slice(0, 2),
          ...result.layers.atmosphere.regional.basis,
        ].join('\n');
        assert.ok(result.weatherBadges.length <= 2);
        assert.doesNotMatch(text, /元凶|季風害的|安全|逆溫|混合層|氣候|降雨洗除|沒有明顯的天氣因素|%/);
        if (content === contents[1]) {
          assert.equal(result.badges.some((b) => b.tone === 'alert'), false);
        }
      }
    }
  }
});

// --- docs/spec/air-attribution-and-cems.md §5.7 必測 6 項 ---------------------

const NORTHEASTERLY_ANCHORS: Record<string, PollutantReading> = {
  富貴角: makeReading({ wd: 20, ws: 5 }),
  馬祖: makeReading({ wd: 10, ws: 4 }),
  馬公: makeReading({ wd: 25, ws: 6 }),
  恆春: makeReading({ wd: 40, ws: 8 }),
};

test('§5.7-1 富貴角偏高、中段乾淨時，高屏不得標為境外移入', () => {
  for (const aqi of [40, 110]) {
    const result = buildCountyAirAttribution({
      countyName: '高雄市',
      reading: makeReading({ aqi, ws: 1.5 }),
      stations: makeStations(1.5),
      stationsByName: {
        ...NORTHEASTERLY_ANCHORS,
        富貴角: makeReading({ aqi: 150, pm25: 60, wd: 20, ws: 5 }),
      },
      counties: { 臺南市: makeReading({ pm25: 8 }) },
      forecast: makeForecast('東北風可能挾帶微量境外污染物移入。'),
    });
    assert.equal(kinds(result).includes('external'), false);
    assert.equal(result.headline.includes('境外'), false);
    // 未點名地區的敘述仍保留在全臺概況
    assert.equal(result.layers.atmosphere.regional.national[0].kind, 'external');
  }
});

test('§5.7-2 上風區同時偏高只列為觀測依據，不產生傳輸或境外訊號', () => {
  const result = buildCountyAirAttribution({
    countyName: '高雄市',
    reading: makeReading({ aqi: 110, pm25: 38, ws: 1.5 }),
    stations: makeStations(1.5),
    stationsByName: NORTHEASTERLY_ANCHORS,
    counties: { 臺南市: makeReading({ pm25: 32 }), 雲林縣: makeReading({ pm25: 28 }) },
  });
  assert.deepEqual(kinds(result), ['accumulation']);
  const { basis } = result.layers.atmosphere.regional;
  assert.ok(basis.includes('上風處的雲嘉南目前細懸浮微粒偏高'));
  assert.doesNotMatch(`${basis.join()}${result.headline}`, /傳輸|飄|先.{0,4}後/);
});

test('§5.7-3 原文分區不互相污染，減弱句不得判為境外', () => {
  const build = (countyName: string, content: string) =>
    kinds(
      buildCountyAirAttribution({
        countyName,
        reading: makeReading({ aqi: 90 }),
        forecast: makeForecast(content),
      })
    );
  const split = '境外影響北部，中南部擴散不佳。';
  assert.deepEqual(build('臺北市', split), ['external']);
  assert.deepEqual(build('高雄市', split), ['accumulation']);
  assert.deepEqual(build('花蓮縣', split), []);
  assert.deepEqual(build('臺北市', '北部境外影響減弱。'), []);
});

test('§5.7-4 預報與實測矛盾時停止輸出成因', () => {
  const result = buildCountyAirAttribution({
    countyName: '高雄市',
    reading: makeReading({ aqi: 35, ws: 2 }),
    stationsByName: NORTHEASTERLY_ANCHORS,
    forecast: makeForecast('高屏受境外污染物影響。'),
  });
  assert.equal(result.layers.atmosphere.regional.check, 'conflict');
  assert.deepEqual(kinds(result), []);
  assert.equal(result.badges.some((b) => b.id === 'external'), false);
});

test('§5.7-5 靜風或只有恆春強風時，不得說「風幫忙吹散」', () => {
  const calm = buildCountyAirAttribution({
    countyName: '宜蘭縣',
    reading: makeReading({ aqi: 30, ws: 0 }),
    stations: makeStations(0),
  });
  assert.equal(calm.headline.includes('吹散'), false);

  const hengchun = { name: '恆春', type: 'background' as const, reading: makeReading({ ws: 9 }) };
  const pingtung = buildCountyAirAttribution({
    countyName: '屏東縣',
    reading: makeReading({ aqi: 40, ws: 3.7 }),
    stations: [...makeStations(1), hengchun],
    stationsByName: NORTHEASTERLY_ANCHORS,
  });
  assert.equal(pingtung.headline.includes('吹散'), false);
  assert.equal(pingtung.layers.realtimeObservation.fingerprint.avgWindSpeed, 1);
  const onlyHengchun = buildCountyAirAttribution({
    countyName: '屏東縣',
    reading: makeReading({ aqi: 40, ws: 9 }),
    stations: [hengchun],
  });
  assert.equal(onlyHengchun.headline.includes('吹散'), false);
});

test('§5.7-6 舊檔缺新欄位、含舊 driverTags 與測站缺值都能安全通過', () => {
  const { contentByDate: _omitted, ...legacy } = makeForecast('25日中南部污染物稍易累積。');
  void _omitted;
  const result = buildCountyAirAttribution({
    countyName: '高雄市',
    reading: makeReading({ aqi: 90, ws: 0, wd: 0, missing: ['ws', 'wd'] }),
    stationsByName: {
      富貴角: makeReading({ wd: 350 }),
      馬祖: makeReading({ wd: 10 }),
      馬公: makeReading({ wd: 0 }),
      恆春: makeReading({ wd: 0, ws: 0, missing: ['wd', 'ws'] }),
    },
    forecast: {
      ...legacy,
      driverTags: [{ id: 'transboundary_dust', label: '境外移入／沙塵' }],
    } as AirForecastFile,
  });
  assert.deepEqual(kinds(result), ['accumulation']);
  assert.equal(result.layers.atmosphere.synopticWind.direction, 0);
  assert.equal(result.layers.atmosphere.synopticWind.type, 'northeasterly');
  assert.equal(result.headline.includes('境外'), false);

  const bare = buildCountyAirAttribution({ countyName: '高雄市', reading: makeReading() });
  assert.equal(bare.layers.atmosphere.synopticWind.type, 'unclear');
  assert.equal(bare.layers.atmosphere.synopticWind.direction, null);
});

test('測站指紋的弱風門檻以未四捨五入的平均風速比較', () => {
  const run = (speeds: number[]) =>
    analyzeStationFingerprint({
      countyReading: makeReading(),
      stations: speeds.map((ws, i) => ({
        name: `測站${i}`,
        type: 'general' as const,
        reading: makeReading({ ws }),
      })),
    });
  assert.equal(run([1.9, 2.0]).weakWindStagnation, true);
  assert.equal(run([2.0, 2.0]).weakWindStagnation, false);
});
