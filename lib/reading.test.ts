import test from 'node:test';
import assert from 'node:assert/strict';
import { computeComparisonDelta, formatWindDirection, formatWindSpeed } from './air-quality';
import { analyzePollutionSources } from './analytics';
import { fetchDailyDataset, getHourSnapshot } from './dataset';
import {
  buildCitizenHealthSummary,
  evaluateActivities,
  formatHealthHudText,
  getCitizenMapVisual,
} from './healthMetrics';
import { markLegacyMissing, readMetric, readWindDirection } from './reading';
import type { DailyAirQualityFile, PollutantReading } from './types';

const BASE: PollutantReading = {
  aqi: 60, pm25: 18, pm10: 35, o3: 40, no2: 12, so2: 2, co: 0.3, wd: 45, ws: 2,
};

function daily(date: string, hours: Record<string, PollutantReading>): DailyAirQualityFile {
  return {
    date,
    hours: Object.fromEntries(
      Object.entries(hours).map(([h, r]) => [h, { counties: { 花蓮縣: r }, stations: { 花蓮: r } }])
    ),
  } as unknown as DailyAirQualityFile;
}

test('readMetric 缺測為 null，實測 0 仍為 0', () => {
  assert.equal(readMetric({ ...BASE, pm25: 0 }, 'pm25'), 0);
  assert.equal(readMetric({ ...BASE, pm25: 0, missing: ['pm25'] }, 'pm25'), null);
  assert.equal(readMetric(undefined, 'pm25'), null);
});

test('風向缺測或靜風時不當成北風，真正的 0 度北風仍保留', () => {
  assert.equal(readWindDirection({ ...BASE, wd: 0, ws: 0.2 }), null);
  assert.equal(formatWindDirection({ ...BASE, wd: 0, ws: 0.2 }), '靜風');
  assert.equal(readWindDirection({ ...BASE, wd: 0, missing: ['wd'] }), null);
  assert.equal(formatWindDirection({ ...BASE, wd: 0, missing: ['wd'] }), '風向缺測');
  assert.equal(formatWindDirection({ ...BASE, wd: 0, ws: 3 }), '北風');
  assert.equal(formatWindSpeed({ ...BASE, ws: 0, missing: ['ws'] }), '風速缺測');
});

test('PM2.5 缺測時不給分數、AQHI、吸菸支數與綠燈', () => {
  const missing: PollutantReading = { ...BASE, pm25: 0, missing: ['pm25'] };
  const health = buildCitizenHealthSummary('花蓮縣', missing);
  assert.equal(health.score, null);
  assert.equal(health.aqhi, null);
  assert.equal(health.cigsPerDay, null);
  assert.equal(health.scoreBand, '資料不足');
  assert.match(health.plainSummary, /PM2\.5缺測/);
  for (const advice of Object.values(health.activities)) assert.equal(advice.light, 'unknown');
  assert.equal(formatHealthHudText(health), '資料不足（PM2.5缺測）');
  for (const mode of ['score', 'aqhi', 'cigs', 'activity'] as const) {
    const visual = getCitizenMapVisual('花蓮縣', missing, mode, 'jogging', 'watercolor');
    assert.equal(visual.valueText, '—');
    assert.equal(visual.levelIndex, -1);
  }
});

test('只有臭氧缺測時，仍可給吸菸支數與曬衣建議', () => {
  const health = buildCitizenHealthSummary('花蓮縣', { ...BASE, o3: 0, missing: ['o3'] });
  assert.equal(health.score, null);
  assert.equal(health.cigsPerDay, 0.8);
  assert.equal(health.activities.laundry.light, 'green');
  assert.equal(health.activities.jogging.light, 'unknown');
});

test('部分缺測但現有測項已超標時，仍如實給不建議', () => {
  const activities = evaluateActivities({ ...BASE, pm25: 60, no2: 0, missing: ['no2'] });
  assert.equal(activities.ventilation.light, 'red');
  assert.equal(activities.laundry.light, 'red');
  assert.equal(activities.sensitive.light, 'unknown');
});

test('任一時段缺測時不比較差值', () => {
  assert.equal(computeComparisonDelta('pm25', BASE, { ...BASE, pm25: 0, missing: ['pm25'] }), null);
  assert.ok(computeComparisonDelta('pm25', BASE, { ...BASE, pm25: 0 }));
});

test('沒有缺測標記的舊時段把 0 視為缺測，新時段與風場不受影響', () => {
  const zero = { ...BASE, pm25: 0, wd: 0 };
  const old = markLegacyMissing(daily('2026-12-10', { '15': zero }));
  assert.deepEqual(old.hours['15'].counties['花蓮縣'].missing, ['pm25']);
  assert.deepEqual(old.hours['15'].stations['花蓮'].missing, ['pm25']);
  const mixed = markLegacyMissing(daily('2026-12-25', { '19': zero, '20': zero }));
  assert.deepEqual(mixed.hours['19'].counties['花蓮縣'].missing, ['pm25']);
  assert.equal(mixed.hours['20'].counties['花蓮縣'].missing, undefined);
  const fresh = daily('2026-12-26', { '01': zero });
  assert.equal(markLegacyMissing(fresh), fresh);
});

test('成因分析：缺測不當成 0，靜風不列上風電廠', async (t) => {
  const calm: PollutantReading = {
    ...BASE, no2: 0, so2: 0, co: 0, wd: 0, ws: 0.1, missing: ['no2', 'so2', 'co'],
  };
  const file = {
    date: '2026-12-27',
    hours: { '08': { counties: { 臺中市: calm }, stations: {} } },
  };
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(file)));
  await fetchDailyDataset('2026-12-27', 'https://example.test/data');
  assert.ok(getHourSnapshot({ date: '2026-12-27', hour: '08' }));
  const result = analyzePollutionSources('臺中市', '2026-12-27', '08');
  assert.ok(result);
  assert.equal(result.trafficPeakInsight.hasDoublePeak, false);
  assert.equal(result.trafficPeakInsight.peakNo2, null);
  assert.equal(result.industrialSo2Insight.peakSo2, null);
  assert.ok(result.powerPlantCorrelations.every((p) => !p.isUpwind));
});
