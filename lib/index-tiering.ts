export const INDEX_SCHEMA_VERSION = 2;
export const HOT_WINDOW_DAYS_DEFAULT = 90;

export interface YearlyIndexFile {
  schemaVersion: 2;
  year: number;
  updatedAt: string;
  availableDates: Record<string, string[]>;
}

export interface TieredIndexBundle {
  schemaVersion: 2;
  hotWindowDays: number;
  cutoffDate: string | null;
  availableYears: number[];
  hotAvailableDates: Record<string, string[]>;
  yearlyFiles: Record<number, YearlyIndexFile>;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoDate(date: string): boolean {
  const match = ISO_DATE_PATTERN.exec(date);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function getYearFromIsoDate(date: string): number | null {
  if (!isValidIsoDate(date)) return null;
  return Number(date.slice(0, 4));
}

/**
 * 正規化單日小時清單（濾除非法值、補零至 2 位、去重並依數字由小到大排序）。
 */
export function normalizeHourList(hours: readonly unknown[]): string[] {
  const set = new Set<string>();
  for (const raw of hours) {
    const str = String(raw ?? '').trim();
    if (!/^\d{1,2}$/.test(str)) continue;
    const num = Number(str);
    if (!Number.isInteger(num) || num < 0 || num > 23) continue;
    set.add(String(num).padStart(2, '0'));
  }
  return Array.from(set).sort((a, b) => Number(a) - Number(b));
}

/**
 * 合併多份 availableDates 索引並保持日期由舊到新、小時由 00 到 23 排序。
 */
export function mergeAvailableDates(
  ...maps: Array<Record<string, string[]> | null | undefined>
): Record<string, string[]> {
  const bucket = new Map<string, Set<string>>();

  for (const map of maps) {
    if (!map || typeof map !== 'object') continue;
    for (const [date, rawHours] of Object.entries(map)) {
      if (!isValidIsoDate(date) || !Array.isArray(rawHours)) continue;
      const normalized = normalizeHourList(rawHours);
      if (normalized.length === 0) continue;
      let existing = bucket.get(date);
      if (!existing) {
        existing = new Set<string>();
        bucket.set(date, existing);
      }
      for (const h of normalized) {
        existing.add(h);
      }
    }
  }

  const sortedDates = Array.from(bucket.keys()).sort((a, b) => a.localeCompare(b));
  const merged: Record<string, string[]> = {};
  for (const date of sortedDates) {
    merged[date] = Array.from(bucket.get(date) ?? []).sort((a, b) => Number(a) - Number(b));
  }
  return merged;
}

/**
 * 計算含基準日共 windowDays 天之熱索引起始日期（純 UTC 日曆運算，支援跨年與閏年）。
 * 例：referenceDate = '2026-01-15', windowDays = 90 -> '2025-10-18'（含起迄共 90 日）。
 */
export function computeHotWindowCutoffDate(
  referenceDate: string,
  windowDays: number = HOT_WINDOW_DAYS_DEFAULT
): string {
  if (!isValidIsoDate(referenceDate)) {
    throw new Error(`無效的基準日期：${referenceDate}`);
  }
  const safeDays = Math.max(1, Math.floor(windowDays));
  const [y, m, d] = referenceDate.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d) - (safeDays - 1) * 24 * 60 * 60 * 1000;
  const cutoff = new Date(utcMs);
  const cy = cutoff.getUTCFullYear();
  const cm = String(cutoff.getUTCMonth() + 1).padStart(2, '0');
  const cd = String(cutoff.getUTCDate()).padStart(2, '0');
  return `${cy}-${cm}-${cd}`;
}

/**
 * 判斷指定基準日計算熱視窗時，是否需要額外讀取前一年度的冷索引來補齊跨年尾端日期。
 * 若需跨年則回傳前一年度整數（例如 2025），否則回傳 null。
 */
export function getPreviousYearNeededForHotWindow(
  referenceDate: string,
  windowDays: number = HOT_WINDOW_DAYS_DEFAULT
): number | null {
  if (!isValidIsoDate(referenceDate)) return null;
  const refYear = Number(referenceDate.slice(0, 4));
  const cutoffDate = computeHotWindowCutoffDate(referenceDate, windowDays);
  const cutoffYear = Number(cutoffDate.slice(0, 4));
  return cutoffYear < refYear ? refYear - 1 : null;
}

/**
 * 擷取可用年份清單（去重並由新到舊排序，例如 [2026, 2025]）。
 */
export function extractAvailableYears(
  availableDates: Record<string, string[]>,
  extraYears: readonly number[] = []
): number[] {
  const years = new Set<number>();
  for (const [date, hours] of Object.entries(availableDates)) {
    if (!Array.isArray(hours) || hours.length === 0) continue;
    const year = getYearFromIsoDate(date);
    if (year !== null) years.add(year);
  }
  for (const year of extraYears) {
    if (Number.isInteger(year) && year >= 1970 && year <= 2100) {
      years.add(year);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

/**
 * 依近 N 天滾動視窗裁剪熱索引（若未提供 referenceDate，則以現有最新日期作為基準日）。
 */
export function sliceHotAvailableDates(
  availableDates: Record<string, string[]>,
  options?: {
    referenceDate?: string;
    windowDays?: number;
  }
): {
  hotAvailableDates: Record<string, string[]>;
  cutoffDate: string | null;
} {
  const normalized = mergeAvailableDates(availableDates);
  const dates = Object.keys(normalized);
  if (dates.length === 0) {
    return { hotAvailableDates: {}, cutoffDate: null };
  }

  const windowDays = Math.max(1, Math.floor(options?.windowDays ?? HOT_WINDOW_DAYS_DEFAULT));
  const referenceDate =
    options?.referenceDate && isValidIsoDate(options.referenceDate)
      ? options.referenceDate
      : dates[dates.length - 1];
  const cutoffDate = computeHotWindowCutoffDate(referenceDate, windowDays);

  const hotAvailableDates: Record<string, string[]> = {};
  for (const date of dates) {
    if (date >= cutoffDate) {
      hotAvailableDates[date] = normalized[date];
    }
  }

  return { hotAvailableDates, cutoffDate };
}

/**
 * 將單一或合併後的 availableDates 拆分為「按年冷索引（data/index/YYYY.json）」與「近 90 天熱索引」。
 */
export function buildTieredIndexBundle(
  availableDates: Record<string, string[]>,
  options: {
    updatedAt: string;
    referenceDate?: string;
    windowDays?: number;
    extraYears?: readonly number[];
  }
): TieredIndexBundle {
  const merged = mergeAvailableDates(availableDates);
  const windowDays = Math.max(1, Math.floor(options.windowDays ?? HOT_WINDOW_DAYS_DEFAULT));

  const perYearMap = new Map<number, Record<string, string[]>>();
  for (const [date, hours] of Object.entries(merged)) {
    const year = getYearFromIsoDate(date);
    if (year === null) continue;
    let bucket = perYearMap.get(year);
    if (!bucket) {
      bucket = {};
      perYearMap.set(year, bucket);
    }
    bucket[date] = hours;
  }

  const yearlyFiles: Record<number, YearlyIndexFile> = {};
  for (const [year, yearDates] of perYearMap.entries()) {
    yearlyFiles[year] = {
      schemaVersion: INDEX_SCHEMA_VERSION,
      year,
      updatedAt: options.updatedAt,
      availableDates: yearDates,
    };
  }

  const { hotAvailableDates, cutoffDate } = sliceHotAvailableDates(merged, {
    referenceDate: options.referenceDate,
    windowDays,
  });

  const availableYears = extractAvailableYears(merged, options.extraYears);

  return {
    schemaVersion: INDEX_SCHEMA_VERSION,
    hotWindowDays: windowDays,
    cutoffDate,
    availableYears,
    hotAvailableDates,
    yearlyFiles,
  };
}
