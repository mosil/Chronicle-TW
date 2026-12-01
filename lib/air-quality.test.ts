import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeComparisonDelta,
  formatPollutantValue,
  formatWindCompass,
  getLevelIndex,
  getPollutantColor,
  normalizeCountyName,
  parseTimeSlotKey,
  parseUrlState,
  serializeUrlState,
  stepAvailableHour,
} from './air-quality';
import type { PollutantReading } from './types';

test('normalizeCountyName converts 台 prefix to canonical 臺', () => {
  assert.equal(normalizeCountyName('台北市'), '臺北市');
  assert.equal(normalizeCountyName('台中市'), '臺中市');
  assert.equal(normalizeCountyName('台南市'), '臺南市');
  assert.equal(normalizeCountyName('台東縣'), '臺東縣');
  assert.equal(normalizeCountyName('高雄市'), '高雄市');
  assert.equal(normalizeCountyName(' 臺北市 '), '臺北市');
});

test('getLevelIndex and getPollutantColor map values accurately for both palettes', () => {
  assert.equal(getLevelIndex('aqi', 42), 0);
  assert.equal(getLevelIndex('aqi', 85), 1);
  assert.equal(getLevelIndex('aqi', 132), 2);
  assert.equal(getLevelIndex('aqi', 165), 3);
  assert.equal(getLevelIndex('aqi', 220), 4);
  assert.equal(getLevelIndex('aqi', 320), 5);

  assert.equal(getPollutantColor('aqi', 42, 'watercolor'), '#7FB685');
  assert.equal(getPollutantColor('aqi', 42, 'official'), '#00E800');
  assert.equal(getPollutantColor('pm25', 45, 'watercolor'), '#E38B4F');
  assert.equal(getPollutantColor('pm25', 45, 'official'), '#FF7E00');
  assert.equal(getPollutantColor('o3', 98, 'watercolor'), '#C95A49');
  assert.equal(getPollutantColor('aqi', null, 'watercolor'), '#E8E2D6');
});

test('computeComparisonDelta calculates improvement, worsening, and zero-base safely', () => {
  const readingA: PollutantReading = {
    aqi: 120,
    pm25: 42.0,
    pm10: 82,
    o3: 45,
    no2: 18,
    so2: 3.1,
    co: 0.45,
    wd: 30,
    ws: 4.0,
  };
  const readingB: PollutantReading = {
    aqi: 62,
    pm25: 18.0,
    pm10: 40,
    o3: 68,
    no2: 18,
    so2: 1.5,
    co: 0.25,
    wd: 20,
    ws: 2.1,
  };

  const improved = computeComparisonDelta('pm25', readingA, readingB);
  assert.ok(improved);
  assert.equal(improved.direction, 'improved');
  assert.equal(improved.delta, -24);
  assert.equal(improved.percentChange, -57);
  assert.match(improved.summaryLabel, /改善 -24\.0 \(-57%\)/);

  const worsened = computeComparisonDelta('o3', readingA, readingB);
  assert.ok(worsened);
  assert.equal(worsened.direction, 'worsened');
  assert.equal(worsened.delta, 23);

  const flat = computeComparisonDelta('no2', readingA, readingB);
  assert.ok(flat);
  assert.equal(flat.direction, 'unchanged');
  assert.equal(flat.delta, 0);

  const zeroBase = computeComparisonDelta('pm25', { ...readingA, pm25: 0 }, readingB);
  assert.ok(zeroBase);
  assert.equal(zeroBase.percentChange, null);
});

test('valid-time lookup rejects missing hours and steps only across available hours', () => {
  const available = {
    '2025-12-10': ['00', '06', '12', '18'],
  };

  assert.deepEqual(parseTimeSlotKey('2025-12-10_06', available), {
    date: '2025-12-10',
    hour: '06',
  });
  assert.equal(parseTimeSlotKey('2025-12-10_07', available), null);
  assert.equal(parseTimeSlotKey('2099-01-01_00', available), null);

  assert.deepEqual(stepAvailableHour({ date: '2025-12-10', hour: '06' }, available, 1), {
    date: '2025-12-10',
    hour: '12',
  });
  assert.deepEqual(stepAvailableHour({ date: '2025-12-10', hour: '18' }, available, 1), {
    date: '2025-12-10',
    hour: '00',
  });
  assert.deepEqual(stepAvailableHour({ date: '2025-12-10', hour: '00' }, available, -1), {
    date: '2025-12-10',
    hour: '18',
  });
});

test('URL search params serialize comparison state only (no palette/theme) and parse legacy keys cleanly', () => {
  const available = {
    '2025-12-10': ['06', '18'],
    '2026-07-18': ['08', '14'],
  };
  const defaults = {
    mode: 'single' as const,
    metric: 'aqi' as const,
    palette: 'watercolor' as const,
    timeA: { date: '2025-12-10', hour: '06' },
    timeB: { date: '2025-12-10', hour: '18' },
    zone: 'all' as const,
    county: null,
  };

  const query = serializeUrlState({
    mode: 'swipe',
    metric: 'o3',
    palette: 'official',
    timeA: { date: '2026-07-18', hour: '08' },
    timeB: { date: '2026-07-18', hour: '14' },
    zone: 'central',
    county: '台中市',
  });

  // Personal visual preference (palette / theme) must NEVER leak into share URLs
  assert.doesNotMatch(query, /palette=/);
  assert.doesNotMatch(query, /theme=/);
  assert.match(query, /timeA=2026-07-18_08/);
  assert.match(query, /timeB=2026-07-18_14/);
  assert.match(query, /region=central/);

  const parsed = parseUrlState(new URLSearchParams(query), available, defaults);
  assert.equal(parsed.mode, 'swipe');
  assert.equal(parsed.metric, 'o3');
  assert.equal(parsed.palette, 'watercolor');
  assert.deepEqual(parsed.timeA, { date: '2026-07-18', hour: '08' });
  assert.deepEqual(parsed.timeB, { date: '2026-07-18', hour: '14' });
  assert.equal(parsed.zone, 'central');
  assert.equal(parsed.county, '臺中市');

  // Legacy URLs with tA / tB / zone / palette still parse gracefully
  const legacyParsed = parseUrlState(
    new URLSearchParams('mode=swipe&tA=2026-07-18_08&tB=2026-07-18_14&zone=central&palette=official'),
    available,
    defaults
  );
  assert.equal(legacyParsed.palette, 'official');
  assert.equal(legacyParsed.zone, 'central');
  assert.deepEqual(legacyParsed.timeA, { date: '2026-07-18', hour: '08' });
  assert.deepEqual(legacyParsed.timeB, { date: '2026-07-18', hour: '14' });

  const invalid = parseUrlState(
    new URLSearchParams('mode=invalid&tA=2025-12-10_99&metric=unknown'),
    available,
    defaults
  );
  assert.equal(invalid.mode, 'single');
  assert.equal(invalid.metric, 'aqi');
  assert.deepEqual(invalid.timeA, defaults.timeA);
});

test('formatPollutantValue and formatWindCompass format scientific outputs cleanly', () => {
  assert.equal(formatPollutantValue('aqi', 84.6), '85');
  assert.equal(formatPollutantValue('pm25', 28.54), '28.5');
  assert.equal(formatPollutantValue('co', 0.425), '0.43');
  assert.equal(formatPollutantValue('pm25', undefined), '—');

  assert.equal(formatWindCompass(0), '北風');
  assert.equal(formatWindCompass(40), '東北風');
  assert.equal(formatWindCompass(225), '西南風');
  assert.equal(formatWindCompass(355), '北風');
});
