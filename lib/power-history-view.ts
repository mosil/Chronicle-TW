import type { WorldThemeId } from './types';
import type { PowerDailyFile, PowerHourlyRecord } from './power';
import {
  isValidCalendarDate,
  POWER_HISTORY_ALL_KEY,
  POWER_HISTORY_PLANTS,
  type PowerDailyPlantAggregate,
  type PowerHistoryFuelKey,
  type PowerMonthlyDailyAggregateFile,
} from './power-history';

export type PowerHistoryRangePreset = '24h' | '7d' | '30d' | '90d' | '1y' | 'all' | 'custom';
export type PowerHistoryDisplayMode = 'stack_fuel' | 'share_pct' | 'stack_plant';
export type PowerHistoryResolution = 'auto' | 'hourly' | 'daily' | 'monthly';
export type EffectiveResolution = 'hourly' | 'daily' | 'monthly';

export const MAX_HISTORY_SELECTED_PLANTS = 8;
export const MAX_HOURLY_SPAN_DAYS = 14;

/** 堆疊面積圖由下而上之固定燃料順序 */
export const POWER_HISTORY_FUEL_ORDER: readonly PowerHistoryFuelKey[] = [
  'coal',
  'oil',
  'gas',
  'nuclear',
  'cogen',
  'hydro_pumped',
  'wind',
  'solar',
  'storage',
];

export const VALID_POWER_HISTORY_RANGES: ReadonlySet<PowerHistoryRangePreset> = new Set([
  '24h',
  '7d',
  '30d',
  '90d',
  '1y',
  'all',
  'custom',
]);

export const VALID_POWER_HISTORY_DISPLAYS: ReadonlySet<PowerHistoryDisplayMode> = new Set([
  'stack_fuel',
  'share_pct',
  'stack_plant',
]);

export const VALID_POWER_HISTORY_RESOLUTIONS: ReadonlySet<PowerHistoryResolution> = new Set([
  'auto',
  'hourly',
  'daily',
  'monthly',
]);

const VALID_PLANT_ID_SET: ReadonlySet<string> = new Set(POWER_HISTORY_PLANTS.map((p) => p.id));

export interface FuelVisualStyle {
  key: PowerHistoryFuelKey;
  label: string;
  colors: Record<WorldThemeId, string>;
  /** 圖例與色覺輔助之線型／記號語意 */
  markerShape: 'circle' | 'square' | 'diamond' | 'triangle';
}

export const POWER_HISTORY_FUEL_STYLE: Record<PowerHistoryFuelKey, FuelVisualStyle> = {
  coal: {
    key: 'coal',
    label: '燃煤',
    colors: {
      papercraft: '#5F666D',
      castlevania: '#7E8696',
      storybook: '#7F6A62',
      wuxia: '#495257',
      xianxia: '#5C7685',
    },
    markerShape: 'square',
  },
  oil: {
    key: 'oil',
    label: '燃油',
    colors: {
      papercraft: '#994732',
      castlevania: '#B95443',
      storybook: '#B55D45',
      wuxia: '#9A3F32',
      xianxia: '#B56651',
    },
    markerShape: 'diamond',
  },
  gas: {
    key: 'gas',
    label: '燃氣',
    colors: {
      papercraft: '#C97A2E',
      castlevania: '#E0913E',
      storybook: '#CE8540',
      wuxia: '#B87634',
      xianxia: '#D99648',
    },
    markerShape: 'circle',
  },
  nuclear: {
    key: 'nuclear',
    label: '核能',
    colors: {
      papercraft: '#6E508A',
      castlevania: '#A78BFA',
      storybook: '#7F6A9E',
      wuxia: '#665C7A',
      xianxia: '#9A8FD6',
    },
    markerShape: 'triangle',
  },
  cogen: {
    key: 'cogen',
    label: '汽電共生與其他',
    colors: {
      papercraft: '#8C7A5B',
      castlevania: '#9A8B74',
      storybook: '#9E8E72',
      wuxia: '#837A68',
      xianxia: '#8BA2A0',
    },
    markerShape: 'square',
  },
  hydro_pumped: {
    key: 'hydro_pumped',
    label: '水力／抽蓄',
    colors: {
      papercraft: '#2D6F9A',
      castlevania: '#38BDF8',
      storybook: '#4F7FA3',
      wuxia: '#426B7F',
      xianxia: '#5BB6CE',
    },
    markerShape: 'circle',
  },
  wind: {
    key: 'wind',
    label: '風力',
    colors: {
      papercraft: '#267863',
      castlevania: '#34D399',
      storybook: '#4D7C62',
      wuxia: '#3E7366',
      xianxia: '#45B89A',
    },
    markerShape: 'triangle',
  },
  solar: {
    key: 'solar',
    label: '太陽能',
    colors: {
      papercraft: '#C9961E',
      castlevania: '#FACC15',
      storybook: '#D9A130',
      wuxia: '#B89030',
      xianxia: '#F0C764',
    },
    markerShape: 'diamond',
  },
  storage: {
    key: 'storage',
    label: '儲能',
    colors: {
      papercraft: '#3B8A9C',
      castlevania: '#22D3EE',
      storybook: '#5C99A3',
      wuxia: '#4B828E',
      xianxia: '#68DCE0',
    },
    markerShape: 'square',
  },
};

export const POWER_HISTORY_PLANT_PALETTE: Record<WorldThemeId, readonly string[]> = {
  papercraft: ['#2B6E9E', '#C97A2E', '#267863', '#8E4A49', '#6E508A', '#C9961E', '#5F666D', '#3B8A9C'],
  castlevania: ['#38BDF8', '#E0913E', '#34D399', '#F472B6', '#A78BFA', '#FACC15', '#94A3B8', '#22D3EE'],
  storybook: ['#4F7FA3', '#CE8540', '#4D7C62', '#B55D45', '#7F6A9E', '#D9A130', '#7F6A62', '#5C99A3'],
  wuxia: ['#426B7F', '#B87634', '#3E7366', '#9A3F32', '#665C7A', '#B89030', '#495257', '#4B828E'],
  xianxia: ['#5BB6CE', '#D99648', '#45B89A', '#D67B6B', '#9A8FD6', '#F0C764', '#72909E', '#68DCE0'],
};

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/**
 * 正規化歷史分析電廠選取清單：
 * - 白名單過濾（限 `__all__` 或 16 座直讀電廠 ID）
 * - 去重並限制上限 8 座
 * - `__all__` 與個別電廠互斥
 * - 空陣列安全改回預設 `['__all__']`
 */
export function normalizeHistoryPlantSelection(
  ids: readonly string[] | undefined | null
): string[] {
  if (!Array.isArray(ids) || ids.length === 0) return [POWER_HISTORY_ALL_KEY];

  const deduped: string[] = [];
  const seen = new Set<string>();
  let hasAll = false;

  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (trimmed === POWER_HISTORY_ALL_KEY) {
      hasAll = true;
      continue;
    }
    if (!VALID_PLANT_ID_SET.has(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    deduped.push(trimmed);
    if (deduped.length >= MAX_HISTORY_SELECTED_PLANTS) break;
  }

  if (hasAll || deduped.length === 0) return [POWER_HISTORY_ALL_KEY];
  return deduped;
}

/** 純 UTC 曆日加減，完全避免瀏覽器本地時區或日光節約偏移 */
export function addUtcDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/** 含起迄兩端之總日數 */
export function diffUtcDaysInclusive(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

export function listDatesInRange(startDate: string, endDate: string): string[] {
  if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate) || startDate > endDate) {
    return [];
  }
  const out: string[] = [];
  const span = diffUtcDaysInclusive(startDate, endDate);
  for (let i = 0; i < span; i++) {
    out.push(addUtcDays(startDate, i));
  }
  return out;
}

export function listMonthsInRange(startDate: string, endDate: string): string[] {
  if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate) || startDate > endDate) {
    return [];
  }
  const months = new Set<string>();
  const startYM = startDate.slice(0, 7);
  const endYM = endDate.slice(0, 7);
  let [y, m] = startYM.split('-').map(Number);
  const [ey, em] = endYM.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    months.add(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return Array.from(months);
}

function clampDate(dateStr: string, minDate: string, maxDate: string): string {
  if (dateStr < minDate) return minDate;
  if (dateStr > maxDate) return maxDate;
  return dateStr;
}

export interface ResolvedDateRange {
  startDate: string;
  endDate: string;
  spanDays: number;
  wasClamped: boolean;
}

export function resolveHistoryDateRange(params: {
  preset: PowerHistoryRangePreset;
  customStart?: string | null;
  customEnd?: string | null;
  firstDate: string | null;
  lastDate: string | null;
}): ResolvedDateRange | null {
  const { preset, customStart, customEnd, firstDate, lastDate } = params;
  if (!firstDate || !lastDate || !isValidCalendarDate(firstDate) || !isValidCalendarDate(lastDate)) {
    return null;
  }
  if (firstDate > lastDate) return null;

  let rawStart = firstDate;
  let rawEnd = lastDate;

  if (preset === '24h') {
    rawStart = addUtcDays(lastDate, -1);
    rawEnd = lastDate;
  } else if (preset === '7d') {
    rawStart = addUtcDays(lastDate, -6);
    rawEnd = lastDate;
  } else if (preset === '30d') {
    rawStart = addUtcDays(lastDate, -29);
    rawEnd = lastDate;
  } else if (preset === '90d') {
    rawStart = addUtcDays(lastDate, -89);
    rawEnd = lastDate;
  } else if (preset === '1y') {
    rawStart = addUtcDays(lastDate, -364);
    rawEnd = lastDate;
  } else if (preset === 'all') {
    rawStart = firstDate;
    rawEnd = lastDate;
  } else if (preset === 'custom') {
    const validStart = customStart && isValidCalendarDate(customStart) ? customStart : addUtcDays(lastDate, -29);
    const validEnd = customEnd && isValidCalendarDate(customEnd) ? customEnd : lastDate;
    if (validStart <= validEnd) {
      rawStart = validStart;
      rawEnd = validEnd;
    } else {
      rawStart = validEnd;
      rawEnd = validStart;
    }
  }

  const startDate = clampDate(rawStart, firstDate, lastDate);
  const endDate = clampDate(rawEnd, firstDate, lastDate);
  const finalStart = startDate <= endDate ? startDate : endDate;
  const finalEnd = startDate <= endDate ? endDate : startDate;

  return {
    startDate: finalStart,
    endDate: finalEnd,
    spanDays: diffUtcDaysInclusive(finalStart, finalEnd),
    wasClamped: finalStart !== rawStart || finalEnd !== rawEnd,
  };
}

export function resolveEffectiveResolution(
  requested: PowerHistoryResolution,
  spanDays: number,
  hasHourlyData: boolean
): { effective: EffectiveResolution; notice?: string } {
  if (requested === 'hourly') {
    if (spanDays > MAX_HOURLY_SPAN_DAYS) {
      return {
        effective: 'daily',
        notice: `逐時解析度限 ${MAX_HOURLY_SPAN_DAYS} 天內區間，目前為 ${spanDays} 天，已自動改以逐日平均顯示。`,
      };
    }
    if (!hasHourlyData) {
      return {
        effective: 'daily',
        notice: '此區間無完整逐時原檔，已自動改以逐日平均顯示。',
      };
    }
    return { effective: 'hourly' };
  }

  if (requested === 'daily') return { effective: 'daily' };
  if (requested === 'monthly') return { effective: 'monthly' };

  // auto
  if (spanDays <= 7 && hasHourlyData) return { effective: 'hourly' };
  if (spanDays <= 180) return { effective: 'daily' };
  return { effective: 'monthly' };
}

/**
 * 內部統一「原子單元」（逐時模式 = 單小時；日／月模式 = 單日彙整）。
 * KPI 永遠由此原子層級計算，切換逐日／逐月圖表不會讓 KPI 跳動，
 * 且 Brush 切片落在月中時，月桶會自動由原子日資料重新聚合！
 */
export interface HistoryAtomRecord {
  /** 圖表與 Brush 顯示鍵：逐時為 YYYY-MM-DD HH:00，逐日為 YYYY-MM-DD */
  key: string;
  date: string;
  hour?: string;
  label: string;
  /** 本格預期時數（逐時固定 1；逐日預設 24，live 末日依已觀測最大小時調整） */
  expectedHoursPerEntity: number;
  hasAnyData: boolean;
  /** 選定 N 廠中，本格具有有效資料的電廠數 */
  presentEntityCount: number;
  /** 選定 N 廠中，本格皆有有效資料 */
  allEntitiesPresent: boolean;
  /** 各實體（__all__ 或單廠 ID）於本格的原始摘要 */
  entityReadings: Record<
    string,
    {
      capacityMW: number;
      unratedUnits: number;
      validHours: number;
      maxHourlyMW: number;
      zeroOutputHours: number;
      totalMWh: number;
      sumMWhByFuel: Partial<Record<PowerHistoryFuelKey, number>>;
    }
  >;
}

export interface PowerHistoryDataset {
  selectedPlants: string[];
  isAllTaiwan: boolean;
  isSingleEntity: boolean;
  startDate: string;
  endDate: string;
  preset: PowerHistoryRangePreset;
  displayMode: PowerHistoryDisplayMode;
  effectiveResolution: EffectiveResolution;
  resolutionNotice?: string;
  atoms: HistoryAtomRecord[];
  /** 是否為 24h 退回最後有效日彙整之提示 */
  fallbackToDailyNotice?: string;
  /** 資料來源說明：逐時或日彙整 */
  sourceGranularity: 'hourly' | 'daily';
}

export interface HistoryChartPoint {
  key: string;
  date: string;
  hour?: string;
  month?: string;
  label: string;
  shortLabel: string;
  hasData: boolean;
  /** 是否為所有選定電廠皆具完整觀測（多廠部分缺測時為 false，堆疊面積圖自動斷開不補零） */
  hasCompleteData: boolean;
  /** 多廠中僅部分電廠有觀測（不可畫入完整堆疊面積或偽造占比） */
  isPartialEntity: boolean;
  isPartialBucket: boolean;
  totalMW: number;
  capacityMW: number | null;
  bySeries: Record<string, number>;
  bySeriesSharePct: Record<string, number>;
  validHours: number;
  expectedHours: number;
  presentEntityCount: number;
  allEntitiesPresent: boolean;
}

export interface PowerHistoryKpiSummary {
  /** 單實體取最後有效點容量；多廠取最後共同有效點容量合計；<=0 或無共同點為 null */
  capacityMW: number | null;
  minCapacityMW: number | null;
  maxCapacityMW: number | null;
  hasCapacityChange: boolean;
  capacityAsOfDate: string | null;
  unratedUnits: number;
  /** 期間發電量（GWh，有效觀測時段累積） */
  generationGWh: number | null;
  /** 容量因數（%）：成對排除未知容量（capacityMW <= 0），分母 <= 0 為 null */
  capacityFactorPct: number | null;
  /** 是否使用日末容量估算（日／月模式為 true，逐時模式為 false） */
  isDailyCapacityEstimate: boolean;
  /** 因缺少裝置容量而被成對排除於容量因數計算外的有效時數 */
  excludedUnknownCapacityHours: number;
  /** 最高逐時出力（MW）：多廠非逐時或共同有效時數為 0 時為 null */
  maxHourlyMW: number | null;
  maxHourlyAt: string | null;
  /** 零出力時數：多廠非逐時或共同有效時數為 0 時為 null */
  zeroOutputHours: number | null;
  /** 多廠逐時模式下之共同有效小時數 */
  commonValidHours: number | null;
  hourlyMetricsExact: boolean;
  multiPlantNotice?: string;
  /** 有效資料時數（多廠為電廠-時數） */
  validHours: number;
  expectedHours: number;
  coveragePct: number;
  isLowCoverage: boolean;
  /** 是否為多廠涵蓋率提示單位 */
  isPlantHoursUnit: boolean;
}

export interface PowerHistoryViewResult {
  points: HistoryChartPoint[];
  seriesKeys: string[];
  kpi: PowerHistoryKpiSummary;
  /** 切片後的實際起迄日期（含 Brush） */
  activeStartDate: string;
  activeEndDate: string;
  activeStartLabel: string;
  activeEndLabel: string;
  /** 用於底部 Brush 軸之未裁切總覽點（與 atoms 對齊，或按月呈現） */
  brushStartIdx: number;
  brushEndIdx: number;
  atomCount: number;
}

function readHourlyAllTaiwan(h: PowerHourlyRecord) {
  const rawFuels: Array<[PowerHistoryFuelKey, unknown]> = [
    ['gas', h.gasMW],
    ['coal', h.coalMW],
    ['solar', h.solarMW],
    ['wind', h.windMW],
    ['hydro_pumped', h.hydroPumpedMW],
    ['nuclear', h.nuclearMW],
    ['cogen', h.cogenMW],
    ['storage', h.storageMW],
  ];
  const sums: Partial<Record<PowerHistoryFuelKey, number>> = {};
  let total = 0;
  let validCount = 0;
  for (const [k, v] of rawFuels) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      const clamped = Math.max(0, v);
      sums[k] = clamped;
      total += clamped;
      validCount += 1;
    }
  }
  if (validCount === 0) return null;
  const capMW =
    typeof h.totalInstalledMW === 'number' && Number.isFinite(h.totalInstalledMW) && h.totalInstalledMW > 0
      ? round1(h.totalInstalledMW)
      : 0;
  return {
    capacityMW: capMW,
    unratedUnits: 0,
    validHours: 1,
    maxHourlyMW: round1(total),
    zeroOutputHours: total === 0 ? 1 : 0,
    totalMWh: round1(total),
    sumMWhByFuel: sums,
  };
}

function readHourlyPlant(h: PowerHourlyRecord, plantId: string) {
  const reading = h.plants?.[plantId];
  if (!reading || !reading.byFuel || typeof reading.byFuel !== 'object') return null;
  const sums: Partial<Record<PowerHistoryFuelKey, number>> = {};
  let total = 0;
  let validCount = 0;
  for (const [fuelKey, rawVal] of Object.entries(reading.byFuel)) {
    if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      const clamped = Math.max(0, rawVal);
      sums[fuelKey as PowerHistoryFuelKey] = clamped;
      total += clamped;
      validCount += 1;
    }
  }
  if (validCount === 0) return null;
  const capMW =
    typeof reading.capMW === 'number' && Number.isFinite(reading.capMW) && reading.capMW >= 0
      ? round1(reading.capMW)
      : 0;
  const unratedUnits =
    typeof reading.unratedUnits === 'number' && Number.isFinite(reading.unratedUnits) && reading.unratedUnits > 0
      ? Math.round(reading.unratedUnits)
      : 0;
  return {
    capacityMW: capMW,
    unratedUnits,
    validHours: 1,
    maxHourlyMW: round1(total),
    zeroOutputHours: total === 0 ? 1 : 0,
    totalMWh: round1(total),
    sumMWhByFuel: sums,
  };
}

function readDailyAggregate(agg: PowerDailyPlantAggregate | undefined) {
  if (!agg || agg.validHours <= 0) return null;
  const sums: Partial<Record<PowerHistoryFuelKey, number>> = {};
  let totalMWh = 0;
  for (const [fuelKey, rawVal] of Object.entries(agg.sumMWhByFuel)) {
    if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal >= 0) {
      sums[fuelKey as PowerHistoryFuelKey] = rawVal;
      totalMWh += rawVal;
    }
  }
  return {
    capacityMW: Number.isFinite(agg.capacityMW) && agg.capacityMW >= 0 ? round1(agg.capacityMW) : 0,
    unratedUnits: typeof agg.unratedUnits === 'number' && agg.unratedUnits > 0 ? Math.round(agg.unratedUnits) : 0,
    validHours: agg.validHours,
    maxHourlyMW: round1(agg.maxHourlyMW),
    zeroOutputHours: agg.zeroOutputHours,
    totalMWh: round1(totalMWh),
    sumMWhByFuel: sums,
  };
}

function shiftDateHour(dateStr: string, hourNum: number, deltaHours: number): { date: string; hour: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hourNum + deltaHours));
  return {
    date: dt.toISOString().slice(0, 10),
    hour: String(dt.getUTCHours()).padStart(2, '0'),
  };
}

function findLatestObservedHour(
  dailyFiles: ReadonlyMap<string, PowerDailyFile>
): { date: string; hourNum: number } | null {
  const dates = Array.from(dailyFiles.keys()).sort();
  for (let i = dates.length - 1; i >= 0; i--) {
    const d = dates[i];
    const file = dailyFiles.get(d);
    if (!file || !Array.isArray(file.hours) || file.hours.length === 0) continue;
    let maxHr = -1;
    for (const rec of file.hours) {
      const hr = Number(rec.hour);
      if (Number.isInteger(hr) && hr >= 0 && hr <= 23 && hr > maxHr) {
        maxHr = hr;
      }
    }
    if (maxHr >= 0) return { date: d, hourNum: maxHr };
  }
  return null;
}

export interface BuildPowerHistoryDatasetInput {
  selectedPlants: readonly string[];
  startDate: string;
  endDate: string;
  preset: PowerHistoryRangePreset;
  displayMode: PowerHistoryDisplayMode;
  requestedResolution: PowerHistoryResolution;
  monthlyFiles: ReadonlyMap<string, PowerMonthlyDailyAggregateFile>;
  dailyFiles: ReadonlyMap<string, PowerDailyFile>;
  indexLastDate: string | null;
  /** 來源或索引更新時間戳（ISO-8601），供計算 live 末日之臺灣時間已應涵蓋小時數，完全獨立於 validHours */
  indexLastUpdatedAt?: string | null;
  dataMode: 'seed' | 'live';
}

/**
 * 依據 UTC ISO 時間戳推算該日（targetDate）在臺灣時間（UTC+8）截至目前已應涵蓋的小時數（1–24）。
 * 若時間戳無效或與 targetDate 不同日，回傳 null（由呼叫端保守採 24 小時）。
 */
export function getTaiwanElapsedHoursForDate(
  isoTimestamp: string | null | undefined,
  targetDate: string
): number | null {
  if (!isoTimestamp || typeof isoTimestamp !== 'string') return null;
  const ms = Date.parse(isoTimestamp);
  if (!Number.isFinite(ms)) return null;
  const tw = new Date(ms + 8 * 60 * 60 * 1000);
  const twDate = tw.toISOString().slice(0, 10);
  if (twDate !== targetDate) return null;
  const twHour = tw.getUTCHours();
  return Math.max(1, Math.min(24, twHour + 1));
}

export function buildPowerHistoryDataset(input: BuildPowerHistoryDatasetInput): PowerHistoryDataset {
  const selectedPlants = normalizeHistoryPlantSelection(input.selectedPlants);
  const isAllTaiwan = selectedPlants.length === 1 && selectedPlants[0] === POWER_HISTORY_ALL_KEY;
  const isSingleEntity = selectedPlants.length === 1;
  const displayMode: PowerHistoryDisplayMode =
    input.displayMode === 'stack_plant' && isSingleEntity ? 'stack_fuel' : input.displayMode;

  const spanDays =
    isValidCalendarDate(input.startDate) && isValidCalendarDate(input.endDate) && input.startDate <= input.endDate
      ? diffUtcDaysInclusive(input.startDate, input.endDate)
      : 0;

  const latestObserved = findLatestObservedHour(input.dailyFiles);
  const hasHourlyData = latestObserved !== null;

  const resDecision = resolveEffectiveResolution(input.requestedResolution, spanDays, hasHourlyData);
  let effectiveResolution = resDecision.effective;
  let resolutionNotice = resDecision.notice;
  let fallbackToDailyNotice: string | undefined;

  if (input.preset === '24h' && hasHourlyData && latestObserved) {
    effectiveResolution = 'hourly';
    resolutionNotice = undefined;
    if (input.indexLastDate && latestObserved.date < input.indexLastDate) {
      fallbackToDailyNotice = `最新日（${input.indexLastDate}）尚無逐時原檔，目前 24h 視窗改以最後可得逐時檔（${latestObserved.date} ${String(latestObserved.hourNum).padStart(2, '0')}:00）往前計算。`;
    }
  } else if (input.preset === '24h' && !hasHourlyData) {
    effectiveResolution = 'daily';
    fallbackToDailyNotice = `目前無法取得逐時原檔，已退回顯示最後有效日（${input.endDate}）的日彙整資料。`;
  }

  const atoms: HistoryAtomRecord[] = [];

  if (effectiveResolution === 'hourly' && latestObserved) {
    // 建置每小時索引表方便 O(1) 查找
    const hourLookup = new Map<string, PowerHourlyRecord>();
    for (const [d, file] of input.dailyFiles.entries()) {
      for (const h of file.hours) {
        hourLookup.set(`${d}_${h.hour}`, h);
      }
    }

    const slots: Array<{ date: string; hour: string }> = [];
    if (input.preset === '24h') {
      for (let back = 23; back >= 0; back--) {
        slots.push(shiftDateHour(latestObserved.date, latestObserved.hourNum, -back));
      }
    } else {
      const dates = listDatesInRange(input.startDate, input.endDate);
      for (const d of dates) {
        let maxHr = 23;
        if (input.indexLastDate !== null && d === input.indexLastDate) {
          if (input.dataMode === 'live') {
            const elapsed = getTaiwanElapsedHoursForDate(input.indexLastUpdatedAt, d);
            const observedMaxHr = latestObserved.date === d ? latestObserved.hourNum : 0;
            maxHr = elapsed !== null ? Math.max(elapsed - 1, observedMaxHr) : 23;
          } else if (latestObserved.date === input.indexLastDate) {
            maxHr = latestObserved.hourNum;
          }
        }
        for (let hr = 0; hr <= maxHr; hr++) {
          slots.push({ date: d, hour: String(hr).padStart(2, '0') });
        }
      }
    }

    for (const slot of slots) {
      const hRec = hourLookup.get(`${slot.date}_${slot.hour}`);
      const entityReadings: HistoryAtomRecord['entityReadings'] = {};
      if (hRec) {
        for (const id of selectedPlants) {
          const parsed = id === POWER_HISTORY_ALL_KEY ? readHourlyAllTaiwan(hRec) : readHourlyPlant(hRec, id);
          if (parsed) entityReadings[id] = parsed;
        }
      }
      const presentCount = Object.keys(entityReadings).length;
      atoms.push({
        key: `${slot.date} ${slot.hour}:00`,
        date: slot.date,
        hour: slot.hour,
        label: `${slot.date.slice(5).replace('-', '/')} ${slot.hour}:00`,
        expectedHoursPerEntity: 1,
        hasAnyData: presentCount > 0,
        presentEntityCount: presentCount,
        allEntitiesPresent: presentCount === selectedPlants.length,
        entityReadings,
      });
    }

    return {
      selectedPlants,
      isAllTaiwan,
      isSingleEntity,
      startDate: slots[0]?.date ?? input.startDate,
      endDate: slots[slots.length - 1]?.date ?? input.endDate,
      preset: input.preset,
      displayMode,
      effectiveResolution: 'hourly',
      resolutionNotice,
      fallbackToDailyNotice,
      atoms,
      sourceGranularity: 'hourly',
    };
  }

  // 日彙整層級（daily / monthly 共用，保證 KPI 不因解析度切換而變動）
  const dates =
    input.preset === '24h' && !hasHourlyData
      ? [input.endDate]
      : listDatesInRange(input.startDate, input.endDate);

  for (const date of dates) {
    const month = date.slice(0, 7);
    const dayEntry = input.monthlyFiles.get(month)?.days?.[date];
    const entityReadings: HistoryAtomRecord['entityReadings'] = {};

    if (dayEntry) {
      for (const id of selectedPlants) {
        const parsed = readDailyAggregate(dayEntry[id]);
        if (parsed) {
          entityReadings[id] = parsed;
        }
      }
    }

    // 末日預期時數嚴格以 indexLastUpdatedAt 換算之臺灣時間已應涵蓋小時數為下限，
    // 並與完整 dayEntry（含 __all__ 與所有未選取電廠）之最大有效小時數取較大值，
    // 確保涵蓋率分母完全獨立於電廠選取範圍、不會發生 validHours > expectedHours，且排程中斷仍維持 2/12 = 16.7%。
    let expectedHoursPerEntity = 24;
    if (input.dataMode === 'live' && input.indexLastDate !== null && date === input.indexLastDate) {
      const elapsed = getTaiwanElapsedHoursForDate(input.indexLastUpdatedAt, date) ?? 24;
      let observedMaxHours = 0;
      if (dayEntry) {
        for (const r of Object.values(dayEntry)) {
          if (r && typeof r.validHours === 'number' && r.validHours > observedMaxHours) {
            observedMaxHours = r.validHours;
          }
        }
      }
      expectedHoursPerEntity = Math.min(24, Math.max(elapsed, observedMaxHours));
    }

    const presentCount = Object.keys(entityReadings).length;
    atoms.push({
      key: date,
      date,
      label: date.replace(/-/g, '/'),
      expectedHoursPerEntity,
      hasAnyData: presentCount > 0,
      presentEntityCount: presentCount,
      allEntitiesPresent: presentCount === selectedPlants.length,
      entityReadings,
    });
  }

  return {
    selectedPlants,
    isAllTaiwan,
    isSingleEntity,
    startDate: dates[0] ?? input.startDate,
    endDate: dates[dates.length - 1] ?? input.endDate,
    preset: input.preset,
    displayMode,
    effectiveResolution,
    resolutionNotice,
    fallbackToDailyNotice,
    atoms,
    sourceGranularity: 'daily',
  };
}

/**
 * 依據 Brush 起迄索引切片原子資料，同步產出繪圖點與精準 6 項 KPI。
 */
export function computePowerHistoryView(
  dataset: PowerHistoryDataset,
  brushRange?: { startIdx: number; endIdx: number } | null
): PowerHistoryViewResult {
  const totalAtoms = dataset.atoms.length;
  if (totalAtoms === 0) {
    return {
      points: [],
      seriesKeys: [],
      kpi: {
        capacityMW: null,
        minCapacityMW: null,
        maxCapacityMW: null,
        hasCapacityChange: false,
        capacityAsOfDate: null,
        unratedUnits: 0,
        generationGWh: null,
        capacityFactorPct: null,
        isDailyCapacityEstimate: dataset.sourceGranularity === 'daily',
        excludedUnknownCapacityHours: 0,
        maxHourlyMW: null,
        maxHourlyAt: null,
        zeroOutputHours: null,
        commonValidHours: dataset.isSingleEntity ? null : 0,
        hourlyMetricsExact: false,
        multiPlantNotice: undefined,
        validHours: 0,
        expectedHours: 0,
        coveragePct: 0,
        isLowCoverage: true,
        isPlantHoursUnit: !dataset.isSingleEntity,
      },
      activeStartDate: dataset.startDate,
      activeEndDate: dataset.endDate,
      activeStartLabel: dataset.startDate.replace(/-/g, '/'),
      activeEndLabel: dataset.endDate.replace(/-/g, '/'),
      brushStartIdx: 0,
      brushEndIdx: 0,
      atomCount: 0,
    };
  }

  const rawStart = brushRange ? Math.round(brushRange.startIdx) : 0;
  const rawEnd = brushRange ? Math.round(brushRange.endIdx) : totalAtoms - 1;
  const clampedStart = Math.max(0, Math.min(totalAtoms - 1, Math.min(rawStart, rawEnd)));
  const clampedEnd = Math.max(0, Math.min(totalAtoms - 1, Math.max(rawStart, rawEnd)));
  const sliced = dataset.atoms.slice(clampedStart, clampedEnd + 1);

  const entityCount = dataset.selectedPlants.length;
  const isSingle = dataset.isSingleEntity;

  // === 1. 由原子層級計算 6 項 KPI（不隨 daily / monthly 呈現切換而改變） ===
  let totalMWh = 0;
  let totalValidHours = 0;
  let totalExpectedHours = 0;
  let maxUnratedUnits = 0;

  let cfIncludedMWh = 0;
  let cfIncludedCapHours = 0;
  let excludedUnknownCapHours = 0;

  let lastCapMW: number | null = null;
  let lastCapDate: string | null = null;
  let minCapMW: number | null = null;
  let maxCapMW: number | null = null;

  let maxHourlyMW: number | null = null;
  let maxHourlyAt: string | null = null;
  let zeroOutputHours = 0;
  let commonValidHours = 0;

  for (const atom of sliced) {
    totalExpectedHours += atom.expectedHoursPerEntity * entityCount;

    let atomCapSum = 0;
    let atomHasUnknownCap = false;
    let atomUnratedSum = 0;

    for (const id of dataset.selectedPlants) {
      const r = atom.entityReadings[id];
      if (!r) continue;
      totalMWh += r.totalMWh;
      totalValidHours += r.validHours;
      atomUnratedSum += r.unratedUnits;

      if (r.capacityMW > 0) {
        cfIncludedMWh += r.totalMWh;
        cfIncludedCapHours += r.capacityMW * r.validHours;
        atomCapSum += r.capacityMW;
      } else {
        excludedUnknownCapHours += r.validHours;
        atomHasUnknownCap = true;
      }
    }

    // 多廠 unratedUnits 先於同一時點加總，再取區間內最大值，避免低估同時併存之未公告容量機組數
    if (atomUnratedSum > maxUnratedUnits) maxUnratedUnits = atomUnratedSum;

    // 容量統計：單實體取有資料且容量>0點；多廠取共同有效且皆具已知容量點
    if (atom.allEntitiesPresent) {
      if (!atomHasUnknownCap && atomCapSum > 0) {
        const roundedCap = round1(atomCapSum);
        lastCapMW = roundedCap;
        lastCapDate = atom.date;
        if (minCapMW === null || roundedCap < minCapMW) minCapMW = roundedCap;
        if (maxCapMW === null || roundedCap > maxCapMW) maxCapMW = roundedCap;
      }

      if (isSingle) {
        const r = atom.entityReadings[dataset.selectedPlants[0]];
        if (r) {
          commonValidHours += r.validHours;
          zeroOutputHours += r.zeroOutputHours;
          if (maxHourlyMW === null || r.maxHourlyMW > maxHourlyMW) {
            maxHourlyMW = r.maxHourlyMW;
            maxHourlyAt = atom.label;
          }
        }
      } else if (dataset.sourceGranularity === 'hourly') {
        // 多選電廠逐時：僅在所有選廠皆有效的共同小時精準計算同時最高出力與同時零出力
        let combinedHourMW = 0;
        for (const id of dataset.selectedPlants) {
          combinedHourMW += atom.entityReadings[id]?.totalMWh ?? 0;
        }
        const roundedCombined = round1(combinedHourMW);
        commonValidHours += 1;
        if (roundedCombined === 0) zeroOutputHours += 1;
        if (maxHourlyMW === null || roundedCombined > maxHourlyMW) {
          maxHourlyMW = roundedCombined;
          maxHourlyAt = atom.label;
        }
      }
    }
  }

  const hourlyMetricsExact = isSingle
    ? totalValidHours > 0
    : dataset.sourceGranularity === 'hourly' && commonValidHours > 0;

  let multiPlantNotice: string | undefined;
  if (!isSingle && dataset.sourceGranularity !== 'hourly') {
    multiPlantNotice = '多廠同時最高與零出力需 ≤ 14 天逐時原檔，日／月彙整無法精準加總。';
  } else if (!isSingle && dataset.sourceGranularity === 'hourly' && commonValidHours === 0) {
    multiPlantNotice = '所選區間內無所有電廠共同有效的小時。';
  }

  const coveragePct =
    totalExpectedHours > 0 ? round1(Math.min(100, (totalValidHours / totalExpectedHours) * 100)) : 0;

  const capacityFactorPct =
    cfIncludedCapHours > 0 ? round1((cfIncludedMWh / cfIncludedCapHours) * 100) : null;

  const hasCapacityChange =
    minCapMW !== null && maxCapMW !== null && Math.abs(maxCapMW - minCapMW) >= 0.5;

  // === 2. 產出圖表點序列（hourly / daily / monthly） ===
  const usedSeries = new Set<string>();
  const points: HistoryChartPoint[] = [];

  const finalizePoint = (p: {
    key: string;
    date: string;
    hour?: string;
    month?: string;
    label: string;
    shortLabel: string;
    hasData: boolean;
    isPartialBucket: boolean;
    capacityMW: number | null;
    bySeries: Record<string, number>;
    validHours: number;
    expectedHours: number;
    presentEntityCount: number;
    allEntitiesPresent: boolean;
  }): HistoryChartPoint => {
    const cleanSeries: Record<string, number> = {};
    let totalMW = 0;
    for (const [k, v] of Object.entries(p.bySeries)) {
      const val = round1(Math.max(0, v));
      if (val > 0) usedSeries.add(k);
      cleanSeries[k] = val;
      totalMW += val;
    }
    const sharePct: Record<string, number> = {};
    if (totalMW > 0) {
      for (const [k, val] of Object.entries(cleanSeries)) {
        sharePct[k] = round1((val / totalMW) * 100);
      }
    }
    const hasCompleteData = p.hasData && p.allEntitiesPresent;
    const isPartialEntity = p.hasData && !p.allEntitiesPresent;
    return {
      key: p.key,
      date: p.date,
      hour: p.hour,
      month: p.month,
      label: p.label,
      shortLabel: p.shortLabel,
      hasData: p.hasData,
      hasCompleteData,
      isPartialEntity,
      isPartialBucket: p.isPartialBucket,
      totalMW: round1(totalMW),
      capacityMW: p.capacityMW,
      bySeries: cleanSeries,
      bySeriesSharePct: hasCompleteData ? sharePct : {},
      validHours: p.validHours,
      expectedHours: p.expectedHours,
      presentEntityCount: p.presentEntityCount,
      allEntitiesPresent: p.allEntitiesPresent,
    };
  };

  if (dataset.effectiveResolution === 'monthly') {
    // 依 YYYY-MM 分桶，且自動處理月中邊界桶（從原子日資料精準重建）
    const monthBuckets = new Map<string, HistoryAtomRecord[]>();
    for (const atom of sliced) {
      const ym = atom.date.slice(0, 7);
      const list = monthBuckets.get(ym) ?? [];
      list.push(atom);
      monthBuckets.set(ym, list);
    }

    for (const ym of Array.from(monthBuckets.keys()).sort()) {
      const bucketAtoms = monthBuckets.get(ym) ?? [];
      const [yNum, mNum] = ym.split('-').map(Number);
      const daysInFullMonth = new Date(Date.UTC(yNum, mNum, 0)).getUTCDate();
      const isPartialBucket = bucketAtoms.length < daysInFullMonth;

      const bySeries: Record<string, number> = {};
      let bucketValidHours = 0;
      let bucketExpectedHours = 0;
      let capMW: number | null = null;
      let anyData = false;
      const presentEntityIds = new Set<string>();

      // 各廠月平均出力採該廠自身有效時數加權（避免涵蓋率差異拉低平均）
      const entityValidHrs: Record<string, number> = {};
      const entitySumMWh: Record<string, number> = {};
      const entityFuelMWh: Record<string, Partial<Record<PowerHistoryFuelKey, number>>> = {};
      const entityLastCap: Record<string, number> = {};

      for (const atom of bucketAtoms) {
        bucketExpectedHours += atom.expectedHoursPerEntity * entityCount;
        if (atom.hasAnyData) anyData = true;

        for (const id of dataset.selectedPlants) {
          const r = atom.entityReadings[id];
          if (!r) continue;
          presentEntityIds.add(id);
          bucketValidHours += r.validHours;
          entityValidHrs[id] = (entityValidHrs[id] ?? 0) + r.validHours;
          entitySumMWh[id] = (entitySumMWh[id] ?? 0) + r.totalMWh;
          if (r.capacityMW > 0) entityLastCap[id] = r.capacityMW;

          const fMap = entityFuelMWh[id] ?? {};
          for (const [fk, mv] of Object.entries(r.sumMWhByFuel)) {
            const key = fk as PowerHistoryFuelKey;
            fMap[key] = (fMap[key] ?? 0) + (mv ?? 0);
          }
          entityFuelMWh[id] = fMap;
        }
      }

      // 月模式區分「時間缺測」（由 validHours/expectedHours 反映）與「電廠缺測」：
      // 單廠或全臺只要當月有資料即屬完整實體，不可因缺 1 天就被判為部分電廠缺測而隱藏整月圖形。
      const allEntitiesPresentInMonth = anyData && presentEntityIds.size === entityCount;

      if (anyData) {
        let capSum = 0;
        let allHaveCap = true;
        for (const id of dataset.selectedPlants) {
          const eCap = entityLastCap[id];
          if (eCap && eCap > 0) capSum += eCap;
          else allHaveCap = false;

          const eHrs = entityValidHrs[id] ?? 0;
          if (eHrs <= 0) continue;
          if (dataset.displayMode === 'stack_plant') {
            bySeries[id] = (entitySumMWh[id] ?? 0) / eHrs;
          } else {
            const fMap = entityFuelMWh[id] ?? {};
            for (const [fk, mv] of Object.entries(fMap)) {
              bySeries[fk] = (bySeries[fk] ?? 0) + (mv ?? 0) / eHrs;
            }
          }
        }
        capMW = allHaveCap && capSum > 0 ? round1(capSum) : null;
      }

      points.push(
        finalizePoint({
          key: ym,
          date: bucketAtoms[0]?.date ?? `${ym}-01`,
          month: ym,
          label: isPartialBucket ? `${ym}（部分日數 ${bucketAtoms.length} 天）` : ym,
          shortLabel: `${Number(ym.slice(5, 7))}月`,
          hasData: anyData,
          isPartialBucket,
          capacityMW: capMW,
          bySeries,
          validHours: bucketValidHours,
          expectedHours: bucketExpectedHours,
          presentEntityCount: presentEntityIds.size,
          allEntitiesPresent: allEntitiesPresentInMonth,
        })
      );
    }
  } else {
    // hourly 或 daily：直接一一對應
    for (const atom of sliced) {
      const bySeries: Record<string, number> = {};
      let validHours = 0;
      let capSum = 0;
      let allHaveCap = atom.allEntitiesPresent;

      for (const id of dataset.selectedPlants) {
        const r = atom.entityReadings[id];
        if (!r) {
          allHaveCap = false;
          continue;
        }
        validHours += r.validHours;
        if (r.capacityMW > 0) capSum += r.capacityMW;
        else allHaveCap = false;

        if (dataset.displayMode === 'stack_plant') {
          bySeries[id] = r.totalMWh / r.validHours;
        } else {
          for (const [fk, mv] of Object.entries(r.sumMWhByFuel)) {
            bySeries[fk] = (bySeries[fk] ?? 0) + (mv ?? 0) / r.validHours;
          }
        }
      }

      const shortLabel =
        dataset.effectiveResolution === 'hourly'
          ? atom.hour === '00'
            ? `${Number(atom.date.slice(5, 7))}/${Number(atom.date.slice(8, 10))}`
            : `${atom.hour}:00`
          : Number(atom.date.slice(8, 10)) === 1
            ? `${Number(atom.date.slice(5, 7))}月`
            : String(Number(atom.date.slice(8, 10)));

      points.push(
        finalizePoint({
          key: atom.key,
          date: atom.date,
          hour: atom.hour,
          label: atom.label,
          shortLabel,
          hasData: atom.hasAnyData,
          isPartialBucket: false,
          capacityMW: allHaveCap && capSum > 0 ? round1(capSum) : null,
          bySeries,
          validHours,
          expectedHours: atom.expectedHoursPerEntity * entityCount,
          presentEntityCount: atom.presentEntityCount,
          allEntitiesPresent: atom.allEntitiesPresent,
        })
      );
    }
  }

  // 固定系列順序：fuel 依 POWER_HISTORY_FUEL_ORDER，plant 依選定順序
  const seriesKeys =
    dataset.displayMode === 'stack_plant'
      ? dataset.selectedPlants.filter((id) => usedSeries.has(id) || dataset.selectedPlants.includes(id))
      : POWER_HISTORY_FUEL_ORDER.filter((f) => usedSeries.has(f));

  return {
    points,
    seriesKeys,
    kpi: {
      capacityMW: lastCapMW,
      minCapacityMW: minCapMW,
      maxCapacityMW: maxCapMW,
      hasCapacityChange,
      capacityAsOfDate: lastCapDate,
      unratedUnits: maxUnratedUnits,
      generationGWh: totalValidHours > 0 ? round1(totalMWh / 1000) : null,
      capacityFactorPct,
      isDailyCapacityEstimate: dataset.sourceGranularity === 'daily',
      excludedUnknownCapacityHours: excludedUnknownCapHours,
      maxHourlyMW: hourlyMetricsExact ? maxHourlyMW : null,
      maxHourlyAt: hourlyMetricsExact ? maxHourlyAt : null,
      zeroOutputHours: hourlyMetricsExact ? zeroOutputHours : null,
      commonValidHours: isSingle ? null : commonValidHours,
      hourlyMetricsExact,
      multiPlantNotice,
      validHours: totalValidHours,
      expectedHours: totalExpectedHours,
      coveragePct,
      isLowCoverage: coveragePct < 90,
      isPlantHoursUnit: !isSingle,
    },
    activeStartDate: sliced[0]?.date ?? dataset.startDate,
    activeEndDate: sliced[sliced.length - 1]?.date ?? dataset.endDate,
    activeStartLabel: sliced[0]?.label ?? dataset.startDate.replace(/-/g, '/'),
    activeEndLabel: sliced[sliced.length - 1]?.label ?? dataset.endDate.replace(/-/g, '/'),
    brushStartIdx: clampedStart,
    brushEndIdx: clampedEnd,
    atomCount: totalAtoms,
  };
}

/**
 * 計算整齊易讀之 Y 軸上限（確保至少 4 條乾淨等距刻度）。
 */
export function computeNiceYAxisMax(maxValue: number): { max: number; ticks: number[] } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return { max: 100, ticks: [0, 25, 50, 75, 100] };
  }
  const padded = maxValue * 1.1;
  const rawStep = padded / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceFactor = 1;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 5) niceFactor = 5;
  else niceFactor = 10;

  const step = niceFactor * magnitude;
  const max = Math.ceil(padded / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) {
    ticks.push(Math.round(v));
  }
  return { max, ticks };
}

/**
 * 將包含缺測（或部分缺測）點的序列拆分為連續有效區段（每段存原始索引），
 * 讓 SVG 面積圖遇到缺測自動斷開 path，絕不連成假面積或將未觀測電廠補零；
 * 若某段長度 === 1，元件改繪孤立柱條或標記點以防零寬不可見。
 */
export function splitContiguousRuns<T extends { hasData: boolean }>(
  items: readonly T[],
  isValid: (item: T) => boolean = (item) => item.hasData
): Array<Array<{ item: T; index: number }>> {
  const runs: Array<Array<{ item: T; index: number }>> = [];
  let current: Array<{ item: T; index: number }> = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (isValid(item)) {
      current.push({ item, index: i });
    } else if (current.length > 0) {
      runs.push(current);
      current = [];
    }
  }
  if (current.length > 0) runs.push(current);
  return runs;
}

export function getPowerHistoryPlantMeta(id: string) {
  if (id === POWER_HISTORY_ALL_KEY) {
    return {
      id: POWER_HISTORY_ALL_KEY,
      name: '全臺總計',
      shortName: '全臺總計',
      county: '全臺',
      airLinkCounty: undefined as string | undefined,
    };
  }
  const found = POWER_HISTORY_PLANTS.find((p) => p.id === id);
  return (
    found ?? {
      id,
      name: id,
      shortName: id,
      county: '',
      airLinkCounty: undefined as string | undefined,
    }
  );
}
