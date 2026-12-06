import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTieredIndexBundle,
  computeHotWindowCutoffDate,
  extractAvailableYears,
  getPreviousYearNeededForHotWindow,
  mergeAvailableDates,
  sliceHotAvailableDates,
} from './index-tiering';

test('computeHotWindowCutoffDate handles cross-year and leap-year boundaries accurately', () => {
  // 2026-01-15 含當日往前 90 天 -> 2025-10-18
  assert.equal(computeHotWindowCutoffDate('2026-01-15', 90), '2025-10-18');
  // 2024 閏年：2024-03-01 含當日往前 3 天 -> 2024-02-28 (2/28, 2/29, 3/01)
  assert.equal(computeHotWindowCutoffDate('2024-03-01', 3), '2024-02-28');
  assert.equal(computeHotWindowCutoffDate('2026-06-01', 1), '2026-06-01');
});

test('getPreviousYearNeededForHotWindow detects Jan–Mar cross-year requirement', () => {
  assert.equal(getPreviousYearNeededForHotWindow('2026-01-15', 90), 2025);
  assert.equal(getPreviousYearNeededForHotWindow('2026-03-31', 90), null);
  assert.equal(getPreviousYearNeededForHotWindow('2026-03-30', 90), 2025);
  assert.equal(getPreviousYearNeededForHotWindow('2026-07-18', 90), null);
});

test('mergeAvailableDates deduplicates, pads, and sorts both dates and hours ascending', () => {
  const merged = mergeAvailableDates(
    {
      '2026-01-02': ['14', '8', '14', 'invalid', '25'],
      '2025-12-31': ['23', '0'],
    },
    {
      '2026-01-02': ['09', '08'],
      'bad-date': ['12'],
    }
  );

  assert.deepEqual(Object.keys(merged), ['2025-12-31', '2026-01-02']);
  assert.deepEqual(merged['2025-12-31'], ['00', '23']);
  assert.deepEqual(merged['2026-01-02'], ['08', '09', '14']);
});

test('sliceHotAvailableDates trims older records while retaining cross-year 90-day tail', () => {
  const source: Record<string, string[]> = {
    '2025-10-17': ['12'], // 超過 90 天，應剔除
    '2025-10-18': ['12'], // 剛好第 90 天，應保留
    '2025-12-31': ['23'],
    '2026-01-15': ['10'],
  };

  const { hotAvailableDates, cutoffDate } = sliceHotAvailableDates(source, {
    referenceDate: '2026-01-15',
    windowDays: 90,
  });

  assert.equal(cutoffDate, '2025-10-18');
  assert.deepEqual(Object.keys(hotAvailableDates), [
    '2025-10-18',
    '2025-12-31',
    '2026-01-15',
  ]);
});

test('buildTieredIndexBundle splits multi-year index into yearly cold files + compact hot index', () => {
  const multiYear: Record<string, string[]> = {
    '2024-05-01': ['10'],
    '2025-12-10': ['08', '14'],
    '2026-01-05': ['09'],
    '2026-01-15': ['10', '11'],
  };

  const bundle = buildTieredIndexBundle(multiYear, {
    updatedAt: '2026-01-15T03:00:00.000Z',
    referenceDate: '2026-01-15',
    windowDays: 90,
  });

  assert.equal(bundle.schemaVersion, 2);
  assert.equal(bundle.hotWindowDays, 90);
  assert.deepEqual(bundle.availableYears, [2026, 2025, 2024]);
  assert.deepEqual(Object.keys(bundle.hotAvailableDates), [
    '2025-12-10',
    '2026-01-05',
    '2026-01-15',
  ]);
  assert.deepEqual(Object.keys(bundle.yearlyFiles[2024].availableDates), ['2024-05-01']);
  assert.deepEqual(Object.keys(bundle.yearlyFiles[2025].availableDates), ['2025-12-10']);
  assert.deepEqual(Object.keys(bundle.yearlyFiles[2026].availableDates), [
    '2026-01-05',
    '2026-01-15',
  ]);
});

test('extractAvailableYears merges extraYears and sorts descending', () => {
  const years = extractAvailableYears(
    { '2026-01-01': ['08'] },
    [2024, 2025, 2026]
  );
  assert.deepEqual(years, [2026, 2025, 2024]);
});
