import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHourSnapshot,
  getStationsForCounty,
  SOURCES_AND_PLANTS,
  TERMS_AGGREGATE,
} from './dataset';
import {
  analyzeCountyWeather,
  analyzePollutionSources,
  buildTermSnapshotForMap,
  computeSubPeriodComparison,
  computeTermComparison,
  getAlignedExceedanceDays,
  haversineDistanceKm,
  rankCountiesByExcessImprovement,
} from './analytics';
import { buildAirForecastPayload } from './air-attribution';
import { parseUrlState, serializeUrlState } from './air-quality';

test('terms_monthly.json contains all 22 Taiwan counties across 3 statutory terms since 2014-12-25', () => {
  assert.equal(TERMS_AGGREGATE.referenceStart, '2014-12-25');
  const countyNames = Object.keys(TERMS_AGGREGATE.counties);
  assert.equal(countyNames.length, 22);

  for (const name of countyNames) {
    const rec = TERMS_AGGREGATE.counties[name];
    for (const termId of ['2014-2018', '2018-2022', '2022-2026'] as const) {
      const t = rec.terms[termId];
      assert.ok(t, `${name} missing ${termId}`);
      assert.equal(t.monthlyPm25.length, 12);
      assert.equal(t.monthlyAqi.length, 12);
      assert.equal(t.monthlyO3.length, 12);
      assert.ok(t.pm25WinterAvg > t.pm25Avg, `${name} winter PM2.5 should exceed full-year avg`);
    }
  }
});

test('computeTermComparison accurately calibrates national & zone excess improvement and seasonal alignment', () => {
  const full = computeTermComparison('臺中市', '2018-2022', '2022-2026', 'pm25', 'full');
  assert.ok(full);
  assert.equal(full.countyName, '臺中市');
  assert.equal(full.zoneId, 'central');
  assert.ok(full.delta < 0, 'Taichung PM2.5 should improve from 2018-2022 to 2022-2026');
  assert.ok(full.improvementPct > 0);
  // Excess improvement must equal county improvement minus national improvement (within 0.1 rounding)
  const expectedExcess = Math.round((full.improvementPct - full.nationalImprovementPct) * 10) / 10;
  assert.equal(full.excessVsNationalPts, expectedExcess);

  // Winter mode yields higher concentration values than full-year mode
  const winter = computeTermComparison('臺中市', '2018-2022', '2022-2026', 'pm25', 'winter');
  assert.ok(winter);
  assert.ok(winter.valueA > full.valueA);
  assert.ok(winter.valueB > full.valueB);

  // Same-month alignment for summer months (Jun-Aug) yields much lower PM2.5 than winter months (Dec-Feb)
  const summerMonths = computeTermComparison(
    '高雄市',
    '2018-2022',
    '2022-2026',
    'pm25',
    'months',
    [6, 7, 8]
  );
  const winterMonths = computeTermComparison(
    '高雄市',
    '2018-2022',
    '2022-2026',
    'pm25',
    'months',
    [12, 1, 2]
  );
  assert.ok(summerMonths && winterMonths);
  assert.ok(winterMonths.valueA > summerMonths.valueA * 1.8);
});

test('sub-period comparison supports by-election / acting governance periods with annualization', () => {
  const sub = computeSubPeriodComparison(
    '高雄市',
    'kh-2018-p1',
    'kh-2020-p2',
    'pm25',
    'winter'
  );
  assert.ok(sub);
  assert.equal(sub.subA.parentTermId, '2018-2022');
  assert.equal(sub.subB.parentTermId, '2018-2022');
  assert.ok(sub.valueB < sub.valueA);
  assert.ok(sub.annualizedOver100A > 0);
  assert.deepEqual(sub.uncoveredSubs, []);
});

test('子期間沒有涵蓋所選月份時標示不可比較，改選共同月份後可比較', () => {
  const compare = (mode: 'full' | 'winter' | 'months', months?: number[]) =>
    computeSubPeriodComparison('高雄市', 'kh-2018-p1', 'kh-2020-acting', 'pm25', mode, months)!;
  assert.deepEqual(compare('full').uncoveredSubs.map((s) => s.id), ['kh-2020-acting']);
  assert.deepEqual(compare('winter').uncoveredSubs.map((s) => s.id), ['kh-2020-acting']);
  assert.deepEqual(compare('months', [6, 7, 8]).uncoveredSubs, []);
});

test('超標天數以每年計算，未滿四年的任期不會因天數較少而看似改善', () => {
  const stats = TERMS_AGGREGATE.nationalBaseline['2022-2026'];
  const meta = TERMS_AGGREGATE.termsMeta.find((t) => t.termId === '2022-2026')!;
  const years = (Date.parse(meta.dataEnd) - Date.parse(meta.start)) / 86_400_000 / 365.25;
  const { over100 } = getAlignedExceedanceDays(stats, 'full');
  assert.ok(Math.abs(over100 - stats.aqiOver100Days / years) < 1.5);
  const winter = getAlignedExceedanceDays(stats, 'winter').over100;
  const summer = getAlignedExceedanceDays(stats, 'months', [4, 5, 6, 7, 8, 9]).over100;
  assert.ok(Math.abs(winter + summer - over100) < 0.2);
});

test('O3 地圖用每日最大 8 小時平均，好空氣分數用全日平均', () => {
  const max8h = buildTermSnapshotForMap('2018-2022', 'full').counties['臺北市'].o3;
  const hourly = buildTermSnapshotForMap('2018-2022', 'full', [], 'hourly').counties['臺北市'].o3;
  assert.ok(max8h > hourly);
});

test('buildTermSnapshotForMap and rankCountiesByExcessImprovement cover all 22 counties sorted descending', () => {
  const snap = buildTermSnapshotForMap('2022-2026', 'winter');
  assert.equal(Object.keys(snap.counties).length, 22);
  assert.ok(snap.counties['臺北市'].pm25 > 0);

  const ranking = rankCountiesByExcessImprovement('2018-2022', '2022-2026', 'pm25', 'full');
  assert.equal(ranking.length, 22);
  for (let i = 1; i < ranking.length; i += 1) {
    assert.ok(ranking[i - 1].excessVsNationalPts >= ranking[i].excessVsNationalPts);
  }
});

test('analyzePollutionSources returns valid TEDS 100% shares, 24h series, background reference, and upwind plants', () => {
  // Verify TEDS sum = 100 across all 22 counties
  for (const [county, share] of Object.entries(SOURCES_AND_PLANTS.tedsShares)) {
    assert.equal(share.point + share.line + share.area, 100, `${county} TEDS must sum to 100`);
  }

  // Case 1: 2025-12-10 18:00 (Strong northeast monsoon transboundary + lee accumulation in Changhua/Kaohsiung)
  const changhuaMonsoon = analyzePollutionSources('彰化縣', '2025-12-10', '18');
  assert.ok(changhuaMonsoon);
  assert.ok(changhuaMonsoon.hourlySeries.length >= 8);
  assert.ok(changhuaMonsoon.backgroundReference.fugueiPm25 !== null);
  assert.ok(changhuaMonsoon.backgroundReference.matsuPm25 !== null);

  // Under N/NE wind (wd ~ 15°-35°), Taichung power plant (24.21N, 120.48E) is directly upwind of Changhua (24.04N, 120.47E)!
  const taichungPlant = changhuaMonsoon.powerPlantCorrelations.find(
    (p) => p.plant.id === 'taichung'
  );
  assert.ok(taichungPlant);
  assert.equal(taichungPlant.isUpwind, true);
  assert.ok(taichungPlant.distanceKm < 35);

  // Case 2: 2026-11-30 18:00 (Autumn commute in Kaohsiung — traffic + industrial stations present)
  const khCommute = analyzePollutionSources('高雄市', '2026-11-30', '18');
  assert.ok(khCommute);
  assert.ok(khCommute.hourlySeries.length >= 12);
  assert.ok(khCommute.trafficIncrementNo2 !== null);
  assert.ok(khCommute.industrialIncrementSo2 !== null);
  assert.ok(haversineDistanceKm(120.1973, 22.8559, 120.3358, 22.5364) > 30);
});

test('URL serialization supports Step 2 terms mode params without breaking Step 1 defaults', () => {
  const available = { '2025-12-10': ['06', '18'] };
  const defaults = {
    mode: 'single' as const,
    metric: 'aqi' as const,
    palette: 'watercolor' as const,
    timeA: { date: '2025-12-10', hour: '06' },
    timeB: { date: '2025-12-10', hour: '18' },
    zone: 'all' as const,
    county: null,
  };

  const qs = serializeUrlState({
    ...defaults,
    mode: 'terms',
    metric: 'pm25',
    termA: '2014-2018',
    termB: '2022-2026',
    season: 'winter',
    county: '高雄市',
  });
  const parsed = parseUrlState(new URLSearchParams(qs), available, defaults);
  assert.equal(parsed.mode, 'terms');
  assert.equal(parsed.termA, '2014-2018');
  assert.equal(parsed.termB, '2022-2026');
  assert.equal(parsed.season, 'winter');
  assert.equal(parsed.county, '高雄市');
});

test('analyzePollutionSources 測站類型平均排除缺值，某類全缺時不以 0 比較', (t) => {
  const slot = { date: '2026-11-30', hour: '18' };
  const snapshot = getHourSnapshot(slot)!;
  const original = snapshot.stations;
  t.after(() => {
    snapshot.stations = original;
  });

  const stations = getStationsForCounty('臺中市');
  const base = original[stations.find((s) => original[s.name])!.name];
  const names = (type: string) => stations.filter((s) => s.type === type).map((s) => s.name);
  const general = names('general');
  const traffic = names('traffic');
  assert.ok(general.length >= 2 && traffic.length >= 1);

  snapshot.stations = {
    [general[0]]: { ...base, pm25: 30, no2: 20 },
    [general[1]]: { ...base, pm25: 0, no2: 0, missing: ['pm25', 'no2'] },
    [traffic[0]]: { ...base, pm25: 0, no2: 35, missing: ['pm25'] },
  };
  const result = analyzePollutionSources('臺中市', slot.date, slot.hour)!;
  const generalGroup = result.stationGroupAverages.find((g) => g.type === 'general')!;
  assert.equal(generalGroup.pm25, 30);
  assert.equal(generalGroup.no2, 20);
  assert.equal(result.trafficIncrementPm25, null);
  assert.equal(result.trafficIncrementNo2, 15);
  assert.equal(result.stationGroupAverages.some((g) => g.type === 'traffic'), false);
});

test('背景測站參考值：缺值或沒有資料時為 null，不以 0 顯示', (t) => {
  const slot = { date: '2026-11-30', hour: '18' };
  const snapshot = getHourSnapshot(slot)!;
  const original = snapshot.stations;
  t.after(() => {
    snapshot.stations = original;
  });
  const base = original['富貴角'];
  snapshot.stations = { 富貴角: { ...base, pm25: 0, missing: ['pm25'] } };
  assert.deepEqual(analyzePollutionSources('高雄市', slot.date, slot.hour)!.backgroundReference, {
    fugueiPm25: null,
    matsuPm25: null,
  });
});

test('analyzeCountyWeather 只在觀測日為今天時套用預報，並排除富貴角強風', () => {
  const timeSlot = { date: '2026-12-25', hour: '12' };
  const snapshot = getHourSnapshot({ date: '2026-11-30', hour: '18' })!;
  const base = snapshot.counties['新北市'];
  const at = (ws: number) => ({ ...base, aqi: 40, ws });
  const forecast = buildAirForecastPayload({
    aqfPayload: [
      {
        area: '北部',
        forecastdate: '2026-12-25',
        aqi: '60',
        publishtime: '2026-12-25 10:30',
        content: '東北風可能挾帶微量境外污染物移入。',
      },
    ],
    fetchedAt: '2026-12-25T04:15:00.000Z',
  });
  const build = (isToday: boolean) =>
    analyzeCountyWeather({
      countyName: '新北市',
      snapshot: {
        counties: { 新北市: at(5) },
        stations: { 富貴角: at(11), 板橋: at(1.5), 三重: at(2), 永和: at(2) },
      },
      timeSlot,
      forecast,
      isToday,
    })!;
  assert.equal(build(true).headline, '今天空氣不錯，髒空氣沒有積在這裡，適合出門走走。');
  assert.equal(build(true).layers.atmosphere.regional.national.length, 1);
  assert.equal(build(false).headline, '這天空氣不錯，髒空氣沒有積在這裡。');
  assert.equal(build(false).layers.atmosphere.regional.national.length, 0);
  assert.equal(
    analyzeCountyWeather({ countyName: '新北市', snapshot: null, timeSlot, forecast, isToday: true }),
    null
  );
});
