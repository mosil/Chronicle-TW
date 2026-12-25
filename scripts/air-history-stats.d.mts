/** scripts/air-history-stats.mjs 的型別宣告，供 Worker 與測試共用同一套日統計規則 */

export type StationMetricKey = 'pm25' | 'pm10' | 'o3' | 'no2' | 'so2' | 'co';

export interface StationDaySummary {
  pm25: number | null;
  /** 全日平均 */
  o3: number | null;
  o3Max8h: number | null;
  no2: number | null;
  /** 2025 年標準 */
  aqi: number | null;
  /** 2024 年以前標準，只用於核對官方年報 */
  aqiLegacy: number | null;
}

export interface StationDay extends StationDaySummary {
  station: string;
  date: string;
}

export interface StationDaysFile {
  month: string;
  stationDays: StationDay[];
}

export interface OfficialCheck {
  year: number;
  label: string;
  official: number;
  actual: number;
  isOk: boolean;
}

export declare const HISTORY_STATIONS: Map<string, { county: string; isGeneral: boolean }>;
export function normalizeStationName(raw: unknown): string;
export function summarizeStationDay(
  hoursByMetric: Record<StationMetricKey, (number | null)[]>
): StationDaySummary;
export function findContiguousEnd(observedDates: Set<string>, start: string, end: string): string | null;
export function buildTermsFile(
  stationDays: StationDay[],
  countyToZone: Record<string, string>
): import('../lib/types').TermsAggregateFile;
export function buildYearlyTrendsFile(
  stationDays: StationDay[],
  countyToZone: Record<string, string>
): import('../lib/types').YearlyTrendsFile;
export function compareWithOfficial(stationDays: StationDay[]): OfficialCheck[];
