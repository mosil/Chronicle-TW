import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeEventAirQualityCrossRef,
  dateToTimelineFraction,
  getTermIdForDate,
} from './advocacy';
import {
  ACCUMULATING_TERM,
  computeCurrentTermProgress,
  getTimelineEndIso,
  isAccumulatingTerm,
  isSeedAggregate,
  toStatTermId,
} from './currentTerm';
import { ADVOCACY_EVENTS_DATA, TERMS_AGGREGATE } from './dataset';

const days = (month: string, count: number) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`${month}-${String(i + 1).padStart(2, '0')}`, ['00']])
  );

test('任期交接日當天起歸入 2026–2030，前一天仍屬上一屆', () => {
  assert.equal(getTermIdForDate('2026-12-24'), '2022-2026');
  assert.equal(getTermIdForDate('2026-12-25'), '2026-2030');
  assert.equal(getTermIdForDate('2027-06-01'), '2026-2030');
});

test('新任期沒有統計值，不會被當成其他任期計算', () => {
  assert.equal(isAccumulatingTerm('2026-2030'), true);
  assert.equal(toStatTermId('2026-2030'), null);
  assert.equal(toStatTermId('2022-2026'), '2022-2026');
  assert.ok(!TERMS_AGGREGATE.termsMeta.some((t) => t.termId === (ACCUMULATING_TERM.termId as string)));
});

test('累積進度只算新任期內有觀測的日期，重複日期不重複計', () => {
  const progress = computeCurrentTermProgress(
    { '2026-12-24': ['00'], '2026-12-25': ['00', '01'], '2026-12-26': [] },
    { '2026-12-25': ['00'], ...days('2027-01', 20), ...days('2027-02', 19) },
    null
  );
  assert.equal(progress.observedDays, 1 + 20 + 19);
  assert.equal(progress.latestDate, '2027-02-19');
  assert.deepEqual(
    progress.months.map((m) => [m.label, m.observedDays, m.totalDays, m.isValid]),
    [
      ['1 月', 20, 31, true],
      ['2 月', 19, 28, false],
      ['3 月', 0, 31, false],
    ]
  );
});

test('沒有觀測時進度為 0，不報錯', () => {
  const progress = computeCurrentTermProgress();
  assert.equal(progress.observedDays, 0);
  assert.equal(progress.latestDate, null);
});

test('時間軸終點隨最新觀測逐年延長，最多到任期結束', () => {
  assert.equal(getTimelineEndIso(null), '2027-12-24');
  assert.equal(getTimelineEndIso('2026-12-25'), '2027-12-24');
  assert.equal(getTimelineEndIso('2027-12-25'), '2028-12-24');
  assert.equal(getTimelineEndIso('2030-06-01'), '2030-12-24');
  const start = dateToTimelineFraction(ACCUMULATING_TERM.start);
  assert.ok(start > 0.9 && start < 1);
});

test('沒有歷年統計的月份不以其他月份數字頂替', () => {
  const sample = ADVOCACY_EVENTS_DATA.events[0];
  const ref = computeEventAirQualityCrossRef({ ...sample, date: '2027-01-10' }, TERMS_AGGREGATE);
  assert.ok(ref);
  assert.equal(ref.hasAirData, false);
  assert.equal(ref.monthKey, '2027-01');
  assert.equal(ref.termLabel, ACCUMULATING_TERM.label);
});

test('只有歷史匯入腳本產生的彙整檔視為真實觀測', () => {
  assert.equal(isSeedAggregate(TERMS_AGGREGATE), false);
  assert.equal(isSeedAggregate({ generatedFrom: 'MOENV Multi-Year Schema' }), true);
  assert.equal(isSeedAggregate({ generatedFrom: 'scripts/import-moenv-history.mjs' }), false);
});
