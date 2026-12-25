import type { SelectableTermId, TermId } from './types';

/**
 * 進行中的新任期。統計資料尚未累積完成，刻意不放進 TermId 與 terms_monthly.json：
 * 任何需要任期統計數值的函式只收 TermId，型別檢查即可擋下拿新任期去計算分數或排名。
 */
export const ACCUMULATING_TERM = {
  termId: '2026-2030',
  label: '2026–2030 任期',
  shortLabel: '2026–30',
  start: '2026-12-25',
  end: '2030-12-24',
} as const;

/** 一個月至少要有幾天觀測才算完整月（本站自訂門檻，非官方標準） */
export const MIN_VALID_DAYS_PER_MONTH = 20;

/** 開放同期比較前須累積的完整月（任期第一個 1–3 月） */
const FIRST_FULL_MONTHS = ['2027-01', '2027-02', '2027-03'] as const;

export interface TermMonthProgress {
  monthKey: string;
  label: string;
  observedDays: number;
  totalDays: number;
  isValid: boolean;
}

export interface CurrentTermProgress {
  observedDays: number;
  /** 新任期內最新一筆觀測日期；尚無觀測時為 null */
  latestDate: string | null;
  months: TermMonthProgress[];
}

export function isAccumulatingTerm(
  termId: SelectableTermId
): termId is typeof ACCUMULATING_TERM.termId {
  return termId === ACCUMULATING_TERM.termId;
}

/** 有完整統計的任期原樣回傳，進行中的任期回傳 null。 */
export function toStatTermId(termId: SelectableTermId): TermId | null {
  return isAccumulatingTerm(termId) ? null : termId;
}

/** 依日期索引計算新任期累積進度；任期開始前的日期不計入。 */
export function computeCurrentTermProgress(
  ...availableDates: (Record<string, string[]> | null | undefined)[]
): CurrentTermProgress {
  const observed = new Set<string>();
  for (const index of availableDates) {
    for (const [date, hours] of Object.entries(index ?? {})) {
      if (date >= ACCUMULATING_TERM.start && date <= ACCUMULATING_TERM.end && hours.length > 0) {
        observed.add(date);
      }
    }
  }
  const dates = [...observed].sort();
  return {
    observedDays: dates.length,
    latestDate: dates[dates.length - 1] ?? null,
    months: FIRST_FULL_MONTHS.map((monthKey) => {
      const [year, month] = monthKey.split('-').map(Number);
      const observedDays = dates.filter((d) => d.startsWith(`${monthKey}-`)).length;
      return {
        monthKey,
        label: `${month} 月`,
        observedDays,
        totalDays: new Date(Date.UTC(year, month, 0)).getUTCDate(),
        isValid: observedDays >= MIN_VALID_DAYS_PER_MONTH,
      };
    }),
  };
}

/**
 * 編年史時間軸終點：新任期先留一年寬度，之後隨最新觀測逐年延長到任期結束，
 * 避免一次留滿四年而壓窄過去的曲線。
 */
export function getTimelineEndIso(latestDate: string | null): string {
  const lastYear = Number(ACCUMULATING_TERM.end.slice(0, 4));
  for (let year = Number(ACCUMULATING_TERM.start.slice(0, 4)) + 1; year < lastYear; year += 1) {
    const end = `${year}-12-24`;
    if (!latestDate || latestDate <= end) return end;
  }
  return ACCUMULATING_TERM.end;
}

const HISTORY_IMPORT_SOURCE = 'scripts/import-moenv-history.mjs';

/** 彙整檔是否為示範資料；僅由歷史匯入腳本產生者視為真實觀測，來源不明一律視為示範。 */
export function isSeedAggregate(file: { generatedFrom: string }): boolean {
  return file.generatedFrom !== HISTORY_IMPORT_SOURCE;
}
