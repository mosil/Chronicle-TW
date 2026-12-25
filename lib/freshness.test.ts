import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describeStaleForecast,
  evaluateFreshness,
  formatDurationZh,
  formatTaipeiDisplayTime,
  parseTaipeiTimeToIso,
} from './freshness';

test('parseTaipeiTimeToIso parses MOENV, Taipower, and ISO formats independent of local TZ', () => {
  // 環境部斜線格式（無時區，強制視為 +08:00）
  assert.equal(parseTaipeiTimeToIso('2026/12/06 10:00:00'), '2026-12-06T02:00:00.000Z');
  assert.equal(parseTaipeiTimeToIso('2026/1/5 8:05'), '2026-01-05T00:05:00.000Z');

  // 台電連字號格式（無時區，強制視為 +08:00）
  assert.equal(parseTaipeiTimeToIso('2026-12-06 10:00'), '2026-12-06T02:00:00.000Z');
  assert.equal(parseTaipeiTimeToIso('2026-12-06 00:30:15'), '2026-12-05T16:30:15.000Z');

  // 已附明確時區之 ISO 字串
  assert.equal(parseTaipeiTimeToIso('2026-12-06T10:00:00+08:00'), '2026-12-06T02:00:00.000Z');
  assert.equal(parseTaipeiTimeToIso('2026-12-06T02:00:00Z'), '2026-12-06T02:00:00.000Z');

  // 非法日期或空白字串應安全回傳 null
  assert.equal(parseTaipeiTimeToIso(''), null);
  assert.equal(parseTaipeiTimeToIso(null), null);
  assert.equal(parseTaipeiTimeToIso('2026-02-30 10:00'), null);
  assert.equal(parseTaipeiTimeToIso('2026/12/06 25:00:00'), null);
  assert.equal(parseTaipeiTimeToIso('not-a-date'), null);
});

test('formatTaipeiDisplayTime formats UTC ISO strictly in Asia/Taipei (+08:00)', () => {
  assert.equal(formatTaipeiDisplayTime('2026-12-06T02:00:00.000Z', 'time'), '10:00');
  assert.equal(formatTaipeiDisplayTime('2026-12-06T02:00:00.000Z', 'mdhm'), '12/06 10:00');
  assert.equal(
    formatTaipeiDisplayTime('2026-12-05T16:30:00.000Z', 'datetime'),
    '2026/12/06 00:30'
  );
  assert.equal(formatTaipeiDisplayTime('invalid', 'time'), null);
});

test('formatDurationZh uses concise elder-friendly Traditional Chinese units', () => {
  assert.equal(formatDurationZh(0), '0 分鐘');
  assert.equal(formatDurationZh(45), '45 分鐘');
  assert.equal(formatDurationZh(180), '3 小時');
  assert.equal(formatDurationZh(24 * 60 * 2), '2 天');
});

test('evaluateFreshness marks fresh data when within 120 minutes', () => {
  const nowMs = Date.parse('2026-12-06T03:00:00.000Z'); // 臺北 11:00
  const result = evaluateFreshness({
    source: 'air',
    fetchedAt: '2026-12-06T02:15:00.000Z',
    sourceUpdatedAt: '2026-12-06T02:00:00.000Z', // 臺北 10:00 (60 分鐘前)
    nowMs,
  });

  assert.equal(result.status, 'fresh');
  assert.equal(result.cause, 'none');
  assert.equal(result.ageMinutes, 60);
  assert.equal(result.displayTime, '10:00');
  assert.equal(result.badgeText, '資料最新・10:00 更新');
});

test('evaluateFreshness attributes official_source when fetchedAt is fresh but sourceUpdatedAt is delayed', () => {
  const nowMs = Date.parse('2026-12-06T02:00:00.000Z'); // 臺北 10:00
  const result = evaluateFreshness({
    source: 'air',
    fetchedAt: '2026-12-06T01:45:00.000Z', // 15 分鐘前抓取成功
    sourceUpdatedAt: '2026-12-05T23:00:00.000Z', // 臺北 07:00（3 小時前）
    nowMs,
  });

  assert.equal(result.status, 'delayed');
  assert.equal(result.cause, 'official_source');
  assert.equal(result.ageMinutes, 180);
  assert.equal(result.displayTime, '07:00');
  assert.equal(result.badgeText, '環境部已 3 小時未更新・顯示 07:00 紀錄');
});

test('evaluateFreshness attributes worker_pipeline when fetchedAt itself is stale (> 360m)', () => {
  const nowMs = Date.parse('2026-12-06T10:00:00.000Z'); // 臺北 18:00
  const result = evaluateFreshness({
    source: 'power',
    fetchedAt: '2026-12-06T02:10:00.000Z', // 7 小時 50 分前
    sourceUpdatedAt: '2026-12-06T02:00:00.000Z', // 臺北 10:00（8 小時前）
    nowMs,
  });

  assert.equal(result.status, 'stale');
  assert.equal(result.cause, 'worker_pipeline');
  assert.equal(result.ageMinutes, 480);
  assert.equal(result.displayTime, '10:00');
  assert.equal(result.badgeText, '資料同步延遲 8 小時・顯示 10:00 紀錄');
});

test('evaluateFreshness guards against client clock skew (future timestamps clamp age to 0)', () => {
  const nowMs = Date.parse('2026-12-06T01:00:00.000Z');
  const result = evaluateFreshness({
    source: 'air',
    fetchedAt: '2026-12-06T02:00:00.000Z',
    sourceUpdatedAt: '2026-12-06T02:00:00.000Z',
    nowMs,
  });

  assert.equal(result.status, 'fresh');
  assert.equal(result.ageMinutes, 0);
  assert.equal(result.fetchedAgeMinutes, 0);
  assert.equal(result.sourceAgeMinutes, 0);
});

test('evaluateFreshness falls back cleanly to legacyUpdatedAt when dual fields are absent', () => {
  const nowMs = Date.parse('2026-12-06T05:00:00.000Z'); // 臺北 13:00
  const result = evaluateFreshness({
    source: 'power',
    legacyUpdatedAt: '2026-12-06T10:00:00+08:00', // 3 小時前
    nowMs,
  });

  assert.equal(result.status, 'delayed');
  assert.equal(result.cause, 'worker_pipeline');
  assert.equal(result.ageMinutes, 180);
  assert.equal(result.displayTime, '10:00');
});

test('evaluateFreshness marks network fallback clearly', () => {
  const nowMs = Date.parse('2026-12-06T05:00:00.000Z');
  const result = evaluateFreshness({
    source: 'air',
    legacyUpdatedAt: '2026-11-30T14:00:00+08:00',
    isFallback: true,
    nowMs,
  });

  assert.equal(result.status, 'fallback');
  assert.equal(result.cause, 'network_fallback');
  assert.ok(result.badgeText.includes('離線基準'));
});

test('describeStaleForecast 只在預報發布超過 24 小時才提醒，並寫出發布時間', () => {
  const published = '2026-12-24T02:30:00.000Z';
  const at = (hours: number) => Date.parse(published) + hours * 3_600_000;
  assert.equal(describeStaleForecast(published, at(6)), null);
  assert.equal(describeStaleForecast(published, at(24)), null);
  assert.equal(
    describeStaleForecast(published, at(25)),
    '環境部預報超過 24 小時沒有更新，目前用的是 12/24 10:30 發布的舊預報。'
  );
  assert.equal(describeStaleForecast(null, at(25)), null);
  assert.equal(describeStaleForecast('不是時間', at(25)), null);
});
