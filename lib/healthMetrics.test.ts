import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCitizenHealthSummary,
  calculateAnnualCigarettes,
  calculateAQHI,
  calculateEquivalentCigarettes,
  calculateGoodAirScore,
  calculateRawAQHI,
  evaluateActivities,
  getCitizenMapVisual,
  getGoodAirScoreBand,
} from './healthMetrics';
import { computeTermComparison } from './analytics';
import { parseUrlState, serializeUrlState, type AppUrlState } from './air-quality';
import { DATA_INDEX } from './dataset';
import type { PollutantReading } from './types';

test('calculateAQHI matches exact Canadian official exponential formula', () => {
  const reading = { pm25: 28.5, o3: 41, no2: 18.2 };
  const expectedRaw =
    (1000 / 10.4) *
    ((Math.exp(0.000537 * 41) - 1) +
      (Math.exp(0.000871 * 18.2) - 1) +
      (Math.exp(0.000487 * 28.5) - 1));
  const raw = calculateRawAQHI(reading);
  assert.ok(Math.abs(raw - expectedRaw) < 1e-10);
  assert.equal(calculateAQHI(reading), Math.round(expectedRaw * 10) / 10);
  assert.equal(calculateAQHI(reading), 5.0);
});

test('calculateGoodAirScore clamps cleanly to [0, 100] and classifies bands accurately', () => {
  assert.equal(calculateGoodAirScore(0), 100);
  assert.equal(calculateGoodAirScore(0.5), 100);
  assert.equal(calculateGoodAirScore(15), 0);
  assert.equal(calculateGoodAirScore(5.0), Math.round(108 - 5.0 * 8.2)); // 67
  assert.equal(getGoodAirScoreBand(92), '森林清新');
  assert.equal(getGoodAirScoreBand(78), '舒適宜人');
  assert.equal(getGoodAirScoreBand(60), '尚可留意');
  assert.equal(getGoodAirScoreBand(59), '空污警戒');
});

test('calculateEquivalentCigarettes and annual cumulative cigarettes match Berkeley Earth ratio', () => {
  assert.equal(calculateEquivalentCigarettes(22), 1.0);
  assert.equal(calculateEquivalentCigarettes(11), 0.5);
  assert.equal(calculateEquivalentCigarettes(33), 1.5);
  assert.equal(calculateAnnualCigarettes(22), 365);
  assert.equal(calculateAnnualCigarettes(11), 183);
});

test('evaluateActivities applies exact v1.3 Section 4.1 green / yellow / red thresholds', () => {
  // Clean morning air -> all 4 green
  const clean: PollutantReading = {
    aqi: 32,
    pm25: 9,
    pm10: 22,
    o3: 32,
    no2: 8,
    so2: 1.2,
    co: 0.22,
    wd: 45,
    ws: 3.4,
  };
  const cleanActs = evaluateActivities(clean);
  assert.equal(cleanActs.jogging.light, 'green');
  assert.equal(cleanActs.ventilation.light, 'green');
  assert.equal(cleanActs.sensitive.light, 'green');
  assert.equal(cleanActs.laundry.light, 'green');

  // High ozone afternoon with low PM2.5 -> jogging red, laundry green
  const highO3: PollutantReading = {
    aqi: 122,
    pm25: 18,
    pm10: 42,
    o3: 92,
    no2: 14,
    so2: 1.6,
    co: 0.35,
    wd: 280,
    ws: 2.8,
  };
  const o3Acts = evaluateActivities(highO3);
  assert.equal(o3Acts.jogging.light, 'red');
  assert.equal(o3Acts.laundry.light, 'green');

  // Heavy PM2.5 stagnant leeward buildup -> all 4 red
  const heavyPm: PollutantReading = {
    aqi: 158,
    pm25: 62,
    pm10: 125,
    o3: 55,
    no2: 28,
    so2: 4.1,
    co: 0.72,
    wd: 15,
    ws: 1.4,
  };
  const pmActs = evaluateActivities(heavyPm);
  assert.equal(pmActs.jogging.light, 'red');
  assert.equal(pmActs.ventilation.light, 'red');
  assert.equal(pmActs.sensitive.light, 'red');
  assert.equal(pmActs.laundry.light, 'red');

  const summary = buildCitizenHealthSummary('高雄市', heavyPm);
  assert.ok(summary.score !== null);
  assert.ok(summary.plainSummary.includes('高雄市'));
  assert.ok(summary.score < 60);
  assert.ok(summary.plainConclusion.length > 0 && summary.plainConclusion.length <= 12);
  assert.ok(summary.plainAction.length > 0 && summary.plainAction.length <= 15);

  for (const actSet of [cleanActs, o3Acts, pmActs]) {
    for (const advice of Object.values(actSet)) {
      assert.ok(
        advice.reason.length > 0 && advice.reason.length <= 10,
        `生活建議「${advice.reason}」應精簡於 10 字以內（實際 ${advice.reason.length} 字）`
      );
    }
  }
});

test('getCitizenMapVisual resolves colors and short labels across all 4 citizen modes', () => {
  const sample: PollutantReading = {
    aqi: 82,
    pm25: 27,
    pm10: 54,
    o3: 44,
    no2: 17,
    so2: 2.0,
    co: 0.41,
    wd: 20,
    ws: 2.3,
  };
  const scoreVis = getCitizenMapVisual('臺中市', sample, 'score', 'jogging', 'watercolor');
  assert.ok(scoreVis.valueText.endsWith('分'));
  assert.ok(scoreVis.fill.startsWith('#'));

  const cigsVis = getCitizenMapVisual('臺中市', sample, 'cigs', 'jogging', 'watercolor');
  assert.ok(cigsVis.valueText.endsWith('支'));

  const actVis = getCitizenMapVisual('臺中市', sample, 'activity', 'ventilation', 'watercolor');
  assert.equal(actVis.valueText, '留意');
});

test('computeTermComparison exposes citizen Good Air Score and annual cigarettes delta', () => {
  const res = computeTermComparison('高雄市', '2018-2022', '2022-2026', 'pm25', 'full');
  assert.ok(res);
  assert.ok(res.scoreB > res.scoreA, 'Good Air Score should improve from 2018-2022 to 2022-2026');
  assert.ok(res.scoreDelta > 0);
  assert.ok(res.annualCigsB < res.annualCigsA, 'Annual equivalent cigarettes should drop');
  assert.ok(res.annualCigsDelta < 0);
  assert.equal(res.monthlyScoreA.length, 12);
  assert.equal(res.monthlyScoreB.length, 12);
});

test('URL state roundtrip preserves ?tab=home|params|terms and citizen/termView parameters', () => {
  const defaults: AppUrlState = {
    tab: 'home',
    citizenMode: 'score',
    activity: 'jogging',
    termView: 'citizen',
    mode: 'single',
    metric: 'aqi',
    palette: 'watercolor',
    timeA: { date: '2025-12-10', hour: '18' },
    timeB: { date: '2025-12-10', hour: '06' },
    zone: 'all',
    county: null,
    termA: '2018-2022',
    termB: '2022-2026',
    season: 'full',
  };

  const stateHome: AppUrlState = {
    ...defaults,
    tab: 'home',
    citizenMode: 'activity',
    activity: 'sensitive',
    county: '臺中市',
  };
  const qsHome = serializeUrlState(stateHome);
  const parsedHome = parseUrlState(new URLSearchParams(qsHome), DATA_INDEX.availableDates, defaults);
  assert.equal(parsedHome.tab, 'home');
  assert.equal(parsedHome.citizenMode, 'activity');
  assert.equal(parsedHome.activity, 'sensitive');
  assert.equal(parsedHome.county, '臺中市');

  const stateTerms: AppUrlState = {
    ...defaults,
    tab: 'terms',
    mode: 'terms',
    termView: 'citizen',
    season: 'winter',
  };
  const qsTerms = serializeUrlState(stateTerms);
  const parsedTerms = parseUrlState(
    new URLSearchParams(qsTerms),
    DATA_INDEX.availableDates,
    defaults
  );
  assert.equal(parsedTerms.tab, 'terms');
  assert.equal(parsedTerms.termView, 'citizen');
  assert.equal(parsedTerms.season, 'winter');
});
