import test from 'node:test';
import assert from 'node:assert/strict';
import { TERMS_AGGREGATE, SOURCES_AND_PLANTS } from './dataset';
import {
  analyzePollutionSources,
  buildTermSnapshotForMap,
  computeSubPeriodComparison,
  computeTermComparison,
  haversineDistanceKm,
  rankCountiesByExcessImprovement,
} from './analytics';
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

test('analyzePollutionSources returns valid TEDS 100% shares, 24h series, background verdict, and upwind plants', () => {
  // Verify TEDS sum = 100 across all 22 counties
  for (const [county, share] of Object.entries(SOURCES_AND_PLANTS.tedsShares)) {
    assert.equal(share.point + share.line + share.area, 100, `${county} TEDS must sum to 100`);
  }

  // Case 1: 2025-12-10 18:00 (Strong northeast monsoon transboundary + lee accumulation in Changhua/Kaohsiung)
  const changhuaMonsoon = analyzePollutionSources('彰化縣', '2025-12-10', '18');
  assert.ok(changhuaMonsoon);
  assert.ok(changhuaMonsoon.hourlySeries.length >= 8);
  assert.ok(changhuaMonsoon.backgroundCheck.fugueiPm25 !== null);
  assert.ok(changhuaMonsoon.backgroundCheck.matsuPm25 !== null);
  assert.ok(
    changhuaMonsoon.backgroundCheck.verdictCode === 'transboundary' ||
      changhuaMonsoon.backgroundCheck.verdictCode === 'mixed'
  );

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
