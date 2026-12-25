import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeAirShareState,
  parseSharedSlot,
  readSharedSlotsFromQuery,
  readSharedSlotsFromToken,
} from './shareCodec';
import { getYearsToLoad, resolveSharedSlots } from './shared-slots';

const REMOTE = {
  '2026-12-24': ['07', '08'],
  '2026-12-25': ['12', '13'],
};
const STATE = {
  tab: 'params', mode: 'split', metric: 'pm25', palette: 'watercolor', zone: 'all', county: null,
  timeA: { date: '2026-12-24', hour: '08' },
  timeB: { date: '2026-12-25', hour: '12' },
} as const;

test('分享碼的正式站日期不在內建索引時，仍保留原始時段並可還原', () => {
  const shared = readSharedSlotsFromToken(encodeAirShareState({ ...STATE }));
  assert.deepEqual(shared, { timeA: STATE.timeA, timeB: STATE.timeB });
  assert.deepEqual(resolveSharedSlots(shared, REMOTE), { ...shared, notFound: [] });
});

test('舊版查詢參數同樣保留時段，格式不合法者略過', () => {
  assert.deepEqual(readSharedSlotsFromQuery(new URLSearchParams('timeA=2026-12-24_08&tB=2026-12-25_12')), {
    timeA: STATE.timeA,
    timeB: STATE.timeB,
  });
  for (const raw of ['2026-13-40_08', '2026-12-24_24', '2026-12-24', '<script>', 5, null]) {
    assert.equal(parseSharedSlot(raw), null);
  }
});

test('查無資料時改用最新時段並回報，不默默換日期', () => {
  const missing = { date: '2025-03-01', hour: '08' };
  assert.deepEqual(getYearsToLoad({ timeA: missing, timeB: STATE.timeB }, REMOTE), [2025]);
  const resolved = resolveSharedSlots({ timeA: missing, timeB: null }, REMOTE);
  assert.deepEqual(resolved?.timeA, { date: '2026-12-25', hour: '13' });
  assert.deepEqual(resolved?.notFound, [missing]);
});

test('連結沒有指定時段時用最新時段，且不視為查無資料', () => {
  const resolved = resolveSharedSlots({ timeA: null, timeB: null }, REMOTE);
  assert.deepEqual(resolved?.timeA, { date: '2026-12-25', hour: '13' });
  assert.deepEqual(resolved?.notFound, []);
  assert.equal(resolveSharedSlots({ timeA: null, timeB: null }, {}), null);
});
