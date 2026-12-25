import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { YearlyTrendsFile } from './types';
import {
  buildExportableTrendSvg,
  buildSegmentedSmoothPaths,
  buildTrendPaths,
  buildYearlyTrendSeries,
  CALIBRATION_LABEL,
  computeYearlyMetricValue,
  getVisibleNeutralTermBands,
  HORIZONTAL_SCROLL_THRESHOLD,
  NEUTRAL_TERM_INTERVALS,
  PM25_STD_CURRENT,
  PM25_STD_LEGACY,
} from './yearlyTrends';

const yearlyTrendsJsonPath = path.join(
  process.cwd(),
  'public/data/aggregates/yearly_trends.json'
);
const YEARLY_DATA = JSON.parse(
  fs.readFileSync(yearlyTrendsJsonPath, 'utf8')
) as YearlyTrendsFile;

test('yearly_trends.json covers all 22 Taiwan counties across 2008-2025 with national baseline', () => {
  const countyNames = Object.keys(YEARLY_DATA.counties);
  assert.equal(countyNames.length, 22);
  assert.equal(YEARLY_DATA.defaultRangeStart, 2014);
  assert.equal(YEARLY_DATA.national.length, 18);
  assert.equal(YEARLY_DATA.national[0].year, 2008);
  assert.equal(YEARLY_DATA.national[YEARLY_DATA.national.length - 1].year, 2025);

  for (const name of countyNames) {
    assert.ok(!name.startsWith('台'), `縣市名稱須正規化為「臺」：${name}`);
    const years = YEARLY_DATA.counties[name].years;
    assert.equal(years.length, 18);
    assert.equal(years[0].year, 2008);
    assert.equal(years[years.length - 1].year, 2025);
  }
});

test('buildYearlyTrendSeries respects recent_terms default (2014-2025) and expands dynamically on all mode', () => {
  const recent = buildYearlyTrendSeries(YEARLY_DATA, '高雄市', 'pm25', 'recent_terms');
  assert.equal(recent.visibleStartYear, 2014);
  assert.equal(recent.visibleEndYear, 2025);
  assert.equal(recent.points.length, 12);
  assert.equal(recent.needsHorizontalScroll, false);
  assert.ok(recent.bestPoint !== null);
  // 2013 年以前的 PM2.5 未經校正，2014 年不計算年增減
  assert.equal(recent.points[0].yoyDelta, null);
  assert.notEqual(recent.points[1].yoyDelta, null);
  assert.equal(recent.calibrationIndex, null);

  const all = buildYearlyTrendSeries(YEARLY_DATA, '高雄市', 'pm25', 'all');
  assert.equal(all.visibleStartYear, 2008);
  assert.equal(all.visibleEndYear, 2025);
  assert.equal(all.points.length, 18);
  assert.equal(all.needsHorizontalScroll, all.points.length > HORIZONTAL_SCROLL_THRESHOLD);
  assert.equal(all.needsHorizontalScroll, true);
  // 顯示 2008 年起時，區間變化仍從 2014 年起算
  assert.equal(all.points[all.calibrationIndex!].year, 2014);
  assert.equal(all.firstValidPoint?.year, 2014);
  assert.equal(all.rangeDelta, recent.rangeDelta);
});

test('dynamically expands to earlier years (e.g., 1998-2026) and safely handles pre-2006 null PM2.5 gaps', () => {
  const synthetic: YearlyTrendsFile = {
    schemaVersion: '1.0',
    dataMode: 'seed',
    dataNotice: '測試擴充資料',
    generatedFrom: 'test',
    defaultRangeStart: 2014,
    national: [
      { year: 1998, pm25Avg: null, o3Avg: 34, no2Avg: 18, aqiOver100Days: 112 },
      { year: 2002, pm25Avg: null, o3Avg: 36, no2Avg: 17, aqiOver100Days: 105 },
      { year: 2006, pm25Avg: 31.4, o3Avg: 40, no2Avg: 16, aqiOver100Days: 94 },
      { year: 2007, pm25Avg: 29.8, o3Avg: 41, no2Avg: 15.5, aqiOver100Days: 88 },
      { year: 2008, pm25Avg: 28.2, o3Avg: 42, no2Avg: 15.2, aqiOver100Days: 82 },
    ],
    counties: {
      臺北市: {
        zone: 'north',
        years: [
          { year: 1998, pm25Avg: null, o3Avg: 31, no2Avg: 24, aqiOver100Days: 65 },
          { year: 2002, pm25Avg: null, o3Avg: 33, no2Avg: 23, aqiOver100Days: 58 },
          { year: 2006, pm25Avg: 24.5, o3Avg: 36, no2Avg: 21, aqiOver100Days: 42 },
          { year: 2007, pm25Avg: 23.1, o3Avg: 37, no2Avg: 20.5, aqiOver100Days: 38 },
          { year: 2008, pm25Avg: 21.8, o3Avg: 38, no2Avg: 20.0, aqiOver100Days: 33 },
        ],
      },
    },
  };

  const series = buildYearlyTrendSeries(synthetic, '台北市', 'pm25', 'all');
  assert.equal(series.county, '臺北市');
  assert.equal(series.allStartYear, 1998);
  assert.equal(series.hasMissingValues, true);
  assert.equal(series.points[0].value, null);
  assert.equal(series.points[0].isMissingPm25, true);
  assert.equal(series.points[0].missingReason, '該年有效資料不足');
  assert.equal(series.bestPoint?.year, 2008);

  // Segmented smooth curve must skip null coordinates cleanly with zero NaN
  const paths = buildSegmentedSmoothPaths([
    null,
    null,
    { x: 100, y: 120 },
    { x: 180, y: 135 },
    { x: 260, y: 150 },
  ]);
  assert.equal(paths.length, 1);
  assert.ok(!paths[0].includes('NaN'));
});

test('computes all 4 annual metrics accurately and finds highest score for good air score metric', () => {
  const sample = YEARLY_DATA.counties['臺中市'].years.find((y) => y.year === 2024);
  assert.ok(sample);

  const pm25 = computeYearlyMetricValue(sample, 'pm25');
  const score = computeYearlyMetricValue(sample, 'score');
  const over100 = computeYearlyMetricValue(sample, 'over100');
  const cigs = computeYearlyMetricValue(sample, 'cigs');

  assert.equal(pm25, sample.pm25Avg);
  assert.ok(score !== null && score >= 0 && score <= 100);
  assert.equal(over100, sample.aqiOver100Days);
  assert.equal(cigs, Number(((sample.pm25Avg ?? 0) / 22).toFixed(2)));

  const scoreSeries = buildYearlyTrendSeries(YEARLY_DATA, '臺中市', 'score', 'recent_terms');
  assert.ok(scoreSeries.bestPoint !== null);
  const maxScore = Math.max(
    ...scoreSeries.points.map((p) => p.value ?? -Infinity)
  );
  assert.equal(scoreSeries.bestPoint.value, maxScore);
});

test('neutral 4-year term intervals contain strictly year ranges with zero politician names', () => {
  for (const band of NEUTRAL_TERM_INTERVALS) {
    assert.match(band.label, /^\d{4}–\d{4}$/);
  }
  const visible = getVisibleNeutralTermBands([
    2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026,
  ]);
  assert.equal(visible.length, 4); // 2011-2014 (covers 2014), 2015-2018, 2019-2022, 2023-2026
  assert.equal(visible[1].label, '2015–2018');
  assert.equal(visible[2].label, '2019–2022');
  assert.equal(visible[3].label, '2023–2026');
});

test('buildExportableTrendSvg produces valid standalone SVG with standards, notice, and watermark', () => {
  const series = buildYearlyTrendSeries(YEARLY_DATA, '高雄市', 'pm25', 'recent_terms');
  const svg = buildExportableTrendSvg({
    series,
    worldTheme: 'papercraft',
    showNationalAvg: true,
    showPm25Standards: true,
    showNeutralTermBands: true,
    dataNotice: YEARLY_DATA.dataNotice,
  });

  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('高雄市'));
  assert.ok(svg.includes(`現行標準 ${PM25_STD_CURRENT.toFixed(1)}`));
  assert.ok(svg.includes(`舊制標準 ${PM25_STD_LEGACY.toFixed(1)}`));
  assert.ok(svg.includes('air.chronicle.tw'));
  assert.ok(!svg.includes('NaN'));

  const wuxiaSvg = buildExportableTrendSvg({
    series,
    worldTheme: 'wuxia',
    showNationalAvg: true,
    showPm25Standards: true,
    showNeutralTermBands: true,
    dataNotice: YEARLY_DATA.dataNotice,
  });
  assert.ok(wuxiaSvg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(wuxiaSvg.includes('#F3EEE3'));
  assert.ok(wuxiaSvg.includes('#B83B2E'));
  assert.ok(!wuxiaSvg.includes('NaN'));

  const xianxiaSvg = buildExportableTrendSvg({
    series,
    worldTheme: 'xianxia',
    showNationalAvg: true,
    showPm25Standards: true,
    showNeutralTermBands: true,
    dataNotice: YEARLY_DATA.dataNotice,
  });
  assert.ok(xianxiaSvg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(xianxiaSvg.includes('#0F1D28'));
  assert.ok(xianxiaSvg.includes('#47B89B'));
  assert.ok(!xianxiaSvg.includes('NaN'));
});

test('趨勢線在 2014 年分界處斷開，匯出圖卡同樣標示', () => {
  const coords = [0, 1, 2, 3].map((i) => ({ x: i * 10, y: 20 }));
  assert.equal(buildTrendPaths(coords, null).length, 1);
  assert.equal(buildTrendPaths(coords, 2).length, 2);

  const svg = buildExportableTrendSvg({
    series: buildYearlyTrendSeries(YEARLY_DATA, '高雄市', 'pm25', 'all'),
    worldTheme: 'papercraft',
    showNationalAvg: true,
    showPm25Standards: false,
    showNeutralTermBands: false,
    dataNotice: YEARLY_DATA.dataNotice,
  });
  assert.ok(svg.includes(CALIBRATION_LABEL));
  assert.ok(!svg.includes('NaN'));
});
