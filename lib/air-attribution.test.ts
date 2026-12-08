import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeStationFingerprint,
  buildAirForecastPayload,
  buildCountyAirAttribution,
  extractForecastDriverTags,
} from './air-attribution';
import { aggregateCemsSummary } from './moenv-normalizer';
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

test('extractForecastDriverTags 精準擷取六類大氣推手與 48 小時內沙塵公告', () => {
  const tags = extractForecastDriverTags(
    '今日受東北季風影響，北部迎風面擴散佳，中南部偏東風背風側擴散條件較差，午後受光化作用影響臭氧濃度易上升；清晨局部濃霧逆溫，濁水溪沿岸留意河川揚塵。',
    { active: true, title: '境外沙塵南下', content: '北方沙塵隨高壓影響臺灣' }
  );
  const ids = new Set(tags.map((t) => t.id));
  assert.ok(ids.has('transboundary_dust'));
  assert.ok(ids.has('northeast_monsoon'));
  assert.ok(ids.has('leeward_stagnation'));
  assert.ok(ids.has('photochemical_ozone'));
  assert.ok(ids.has('fog_inversion'));
  assert.ok(ids.has('river_dust'));
});

test('analyzeStationFingerprint 正確判定微風滯留、交通主導與午後光化臭氧指紋', () => {
  const fp = analyzeStationFingerprint({
    countyReading: makeReading({ aqi: 118, o3: 68, no2: 24, ws: 1.4 }),
    hour: 15,
    majorPollutant: '臭氧八小時',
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

test('buildCountyAirAttribution 空氣良好（AQI <= 50）時溫和呈現擴散佳且徽章上限為 3 個', () => {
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
  assert.ok(result.headline.includes('擴散條件良好'));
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
        Title: '境外沙塵影響西半部',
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
