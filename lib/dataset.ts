import indexJson from '../public/data/index.json';
import factorsJson from '../public/data/factors/sources_and_plants.json';
import termsMonthlyJson from '../public/data/aggregates/terms_monthly.json';
import yearlyTrendsJson from '../public/data/aggregates/yearly_trends.json';
import advocacyEventsJson from '../public/data/events/advocacy_events.json';
import powerPlantHistoryJson from '../public/data/factors/power_plant_history.json';
import daily20251210 from '../public/data/daily/2025-12-10.json';
import daily20260718 from '../public/data/daily/2026-07-18.json';
import daily20261130 from '../public/data/daily/2026-11-30.json';
import powerLiveJson from '../public/data/power/live.json';
import powerDaily20261201Json from '../public/data/power/daily/2026-12-01.json';
import powerDaily20261231Json from '../public/data/power/daily/2026-12-31.json';
import powerHistoryMixJson from '../public/data/power/history_mix.json';
import powerHistoryIndexJson from '../public/data/power/index.json';
import powerAgg202611Json from '../public/data/power/aggregates/daily/2026-11.json';
import powerAgg202612Json from '../public/data/power/aggregates/daily/2026-12.json';
import type {
  AdvocacyEventsFile,
  DailyAirQualityFile,
  DataIndexFile,
  HourSnapshot,
  PollutantReading,
  PowerPlantHistoryFile,
  SourcesAndPlantsFile,
  TermsAggregateFile,
  TimeSlot,
  YearlyTrendsFile,
} from './types';
import type {
  PowerDailyFile,
  PowerHistoryIndexFile,
  PowerHistoryMixFile,
  PowerLiveFile,
  PowerMonthlyDailyAggregateFile,
} from './power';
import {
  isValidCalendarDate,
  isValidPowerHistoryIndexFile,
  isValidPowerMonthlyAggregateFile,
  isValidYearMonth,
} from './power-history';
import { normalizeCountyName } from './air-quality';
import { markLegacyMissing } from './reading';
import type { YearlyIndexFile } from './index-tiering';
import {
  CEMS_SUMMARY_SCHEMA_VERSION,
  type AirForecastFile,
  type CemsSummaryFile,
} from './moenv-normalizer';

export type { YearlyIndexFile };

/**
 * 靜態資料基底網址設定：
 * - 本機開發與內建示範預覽預設讀取 "/data"（public/data/）
 * - 正式部署至 Cloudflare Pages 時，僅需將環境變數 NEXT_PUBLIC_DATA_BASE_URL
 *   設為 "https://air-data.chronicle.tw/data" 即可無痛切換至 Cloudflare R2 即時資料。
 */
export const DATA_BASE_URL: string = (
  process.env.NEXT_PUBLIC_DATA_BASE_URL || '/data'
).replace(/\/+$/, '');

/**
 * 將相對資料路徑安全組合成完整靜態 JSON 網址，避免路徑穿越或雙斜線錯誤。
 */
export function resolveDataUrl(
  relativePath: string,
  baseUrl: string = DATA_BASE_URL
): string {
  const cleanBase = (baseUrl || '/data').replace(/\/+$/, '');
  const cleanRel = relativePath.replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..')) {
    throw new Error(`無效的資料路徑：${relativePath}`);
  }
  return `${cleanBase}/${cleanRel}`;
}

/**
 * 判斷目前是否已設定遠端靜態資料來源（例如 Cloudflare R2 公開網域）。
 */
export function isRemoteDataSourceConfigured(baseUrl: string = DATA_BASE_URL): boolean {
  return /^https?:\/\//i.test(baseUrl);
}

export const DATA_INDEX = indexJson as DataIndexFile;
export const SOURCES_AND_PLANTS = factorsJson as SourcesAndPlantsFile;
export const TERMS_AGGREGATE = termsMonthlyJson as TermsAggregateFile;
export const YEARLY_TRENDS_DATA = yearlyTrendsJson as YearlyTrendsFile;
export const ADVOCACY_EVENTS_DATA = advocacyEventsJson as AdvocacyEventsFile;
export const POWER_PLANT_HISTORY_DATA = powerPlantHistoryJson as PowerPlantHistoryFile;
export const POWER_LIVE_DATA = powerLiveJson as PowerLiveFile;
export const POWER_DAILY_20261201 = powerDaily20261201Json as PowerDailyFile;
export const POWER_DAILY_20261231 = powerDaily20261231Json as PowerDailyFile;
export const POWER_HISTORY_MIX = powerHistoryMixJson as PowerHistoryMixFile;
export const POWER_HISTORY_INDEX_SEED = powerHistoryIndexJson as PowerHistoryIndexFile;

const SEED_POWER_MONTHLY_MAP: Record<string, PowerMonthlyDailyAggregateFile> = {
  '2026-11': powerAgg202611Json as PowerMonthlyDailyAggregateFile,
  '2026-12': powerAgg202612Json as PowerMonthlyDailyAggregateFile,
};

const SEED_POWER_DAILY_HISTORY_MAP: Record<string, PowerDailyFile> = {
  '2026-12-31': POWER_DAILY_20261231,
};

const DAILY_MAP: Record<string, DailyAirQualityFile> = {
  '2025-12-10': daily20251210 as DailyAirQualityFile,
  '2026-07-18': daily20260718 as DailyAirQualityFile,
  '2026-11-30': daily20261130 as DailyAirQualityFile,
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 統一遠端 JSON 讀取封裝，失敗時回傳 null 由呼叫端安全降級至內建示範資料。
 * 即時資料（index.json、daily/、air/forecast.json、power/live.json、power/daily/）一律啟用 cache: 'no-store' 防止瀏覽器舊快取。
 */
async function fetchJsonSafely<T>(
  relativePath: string,
  baseUrl: string = DATA_BASE_URL,
  options?: { noStore?: boolean }
): Promise<T | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const url = resolveDataUrl(relativePath, baseUrl);
    const init: RequestInit = {
      headers: { Accept: 'application/json' },
      ...(options?.noStore ? { cache: 'no-store' as RequestCache } : {}),
    };
    const res = await fetch(url, init);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const YEARLY_INDEX_CACHE = new Map<string, YearlyIndexFile | null>();
const YEARLY_INDEX_INFLIGHT = new Map<string, Promise<YearlyIndexFile | null>>();

export function clearYearlyIndexCache(): void {
  YEARLY_INDEX_CACHE.clear();
  YEARLY_INDEX_INFLIGHT.clear();
}

export async function fetchDataIndexWithStatus(
  baseUrl: string = DATA_BASE_URL
): Promise<{ data: DataIndexFile; isFallback: boolean }> {
  const remote = await fetchJsonSafely<DataIndexFile>('index.json', baseUrl, { noStore: true });
  if (remote && remote.availableDates && typeof remote.lastUpdated === 'string') {
    return { data: remote, isFallback: false };
  }
  return {
    data: DATA_INDEX,
    isFallback: isRemoteDataSourceConfigured(baseUrl),
  };
}

export async function fetchDataIndex(
  baseUrl: string = DATA_BASE_URL
): Promise<DataIndexFile> {
  const { data } = await fetchDataIndexWithStatus(baseUrl);
  return data;
}

/**
 * 按需懶載入指定年度之冷索引（data/index/YYYY.json）：
 * - 內建記憶體快取與併發請求 Promise 去重（同一年份不會重複發送請求）
 * - 遇到 404 或網路異常時安全回傳 null，不中斷介面
 */
export async function fetchYearlyIndex(
  year: number,
  baseUrl: string = DATA_BASE_URL
): Promise<YearlyIndexFile | null> {
  if (!Number.isInteger(year) || year < 1970 || year > 2100) return null;
  const cacheKey = `${baseUrl}::${year}`;
  if (YEARLY_INDEX_CACHE.has(cacheKey)) {
    return YEARLY_INDEX_CACHE.get(cacheKey) ?? null;
  }

  const inflight = YEARLY_INDEX_INFLIGHT.get(cacheKey);
  if (inflight) return inflight;

  const task = fetchJsonSafely<YearlyIndexFile>(`index/${year}.json`, baseUrl)
    .then((parsed) => {
      const valid =
        parsed &&
        typeof parsed.year === 'number' &&
        parsed.availableDates &&
        typeof parsed.availableDates === 'object'
          ? parsed
          : null;
      YEARLY_INDEX_CACHE.set(cacheKey, valid);
      return valid;
    })
    .finally(() => {
      YEARLY_INDEX_INFLIGHT.delete(cacheKey);
    });

  YEARLY_INDEX_INFLIGHT.set(cacheKey, task);
  return task;
}

export async function fetchDailyDataset(
  date: string,
  baseUrl: string = DATA_BASE_URL
): Promise<DailyAirQualityFile | null> {
  if (!DATE_PATTERN.test(date)) return null;
  const remote = await fetchJsonSafely<DailyAirQualityFile>(`daily/${date}.json`, baseUrl, {
    noStore: true,
  });
  if (remote && remote.hours) {
    const daily = markLegacyMissing({ ...remote, date });
    DAILY_MAP[date] = daily;
    return daily;
  }
  return DAILY_MAP[date] ?? null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 只檢查歸因引擎會用到的形狀；舊檔可以缺 contentByDate，也可以多出 driverTags。 */
function isAirForecastFile(value: unknown): value is AirForecastFile {
  if (!isPlainObject(value)) return false;
  const { dataMode, fetchedAt, content, contentByDate, areas, sandstorm } = value;
  return (
    (dataMode === 'seed' || dataMode === 'live') &&
    typeof fetchedAt === 'string' &&
    Number.isFinite(Date.parse(fetchedAt)) &&
    typeof content === 'string' &&
    (contentByDate === undefined ||
      (isPlainObject(contentByDate) &&
        Object.values(contentByDate).every((text) => typeof text === 'string'))) &&
    isPlainObject(areas) &&
    Object.values(areas).every(Array.isArray) &&
    (sandstorm === undefined ||
      (isPlainObject(sandstorm) &&
        (sandstorm.areas === undefined || Array.isArray(sandstorm.areas))))
  );
}

/**
 * 讀取空品預報。讀取失敗或格式不符時回傳 null，不退回內建示範預報，
 * 以免把示範內容當成今天的官方預報。
 */
export async function fetchAirForecast(
  baseUrl: string = DATA_BASE_URL
): Promise<AirForecastFile | null> {
  const parsed = await fetchJsonSafely<unknown>('air/forecast.json', baseUrl, { noStore: true });
  return isAirForecastFile(parsed) ? parsed : null;
}

export type CemsSummaryFetchResult =
  | { status: 'ok'; data: CemsSummaryFile }
  | { status: 'legacy_version' }
  | { status: 'not_found' }
  | { status: 'error' };

const isNonNegInt = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isNullableFiniteNum = (v: unknown): v is number | null =>
  v === null || (typeof v === 'number' && Number.isFinite(v));
const isOptionalNullableFiniteNum = (v: unknown): v is number | null | undefined =>
  v === undefined || isNullableFiniteNum(v);
const CEMS_HOUR_RE = /^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):00$/;

function isValidCemsAnomalyItem(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.cno === 'string' &&
    typeof value.abbr === 'string' &&
    typeof value.county === 'string' &&
    typeof value.polNo === 'string' &&
    typeof value.itemDesc === 'string' &&
    typeof value.value === 'number' &&
    Number.isFinite(value.value) &&
    isNullableFiniteNum(value.std) &&
    typeof value.unit === 'string' &&
    isNullableFiniteNum(value.ratio) &&
    (value.status === 'near_limit' || value.status === 'exceeded') &&
    typeof value.statusDesc === 'string' &&
    (value.industry === 'power' || value.industry === 'industry' || value.industry === 'incinerator') &&
    (value.plantId === undefined || typeof value.plantId === 'string')
  );
}

function isValidFlareSummaryItem(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.cno === 'string' &&
    typeof value.abbr === 'string' &&
    typeof value.county === 'string' &&
    typeof value.polNo === 'string' &&
    (value.status === 'active' || value.status === 'abnormal') &&
    typeof value.statusDesc === 'string' &&
    isOptionalNullableFiniteNum(value.flowRate) &&
    isOptionalNullableFiniteNum(value.temp)
  );
}

function isValidPollutantPeak(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isPlainObject(value)) return false;
  return (
    typeof value.maxValue === 'number' &&
    Number.isFinite(value.maxValue) &&
    isNullableFiniteNum(value.std) &&
    typeof value.unit === 'string' &&
    isNullableFiniteNum(value.ratio) &&
    typeof value.polNo === 'string'
  );
}

function isValidCountyCemsSummary(value: unknown): boolean {
  if (!isPlainObject(value) || !isPlainObject(value.operatingStacks)) return false;
  const os = value.operatingStacks;
  if (
    !isNonNegInt(os.power) ||
    !isNonNegInt(os.industry) ||
    !isNonNegInt(os.incinerator) ||
    !isNonNegInt(os.total)
  ) {
    return false;
  }
  if (
    !isNonNegInt(value.exceededCount) ||
    !isNonNegInt(value.nearLimitCount) ||
    !isNonNegInt(value.flareActiveCount) ||
    !isNonNegInt(value.flareAbnormalCount)
  ) {
    return false;
  }
  return (
    typeof value.county === 'string' &&
    Array.isArray(value.exceededItems) &&
    value.exceededItems.every(isValidCemsAnomalyItem) &&
    Array.isArray(value.nearLimitItems) &&
    value.nearLimitItems.every(isValidCemsAnomalyItem) &&
    Array.isArray(value.flareItems) &&
    value.flareItems.every(isValidFlareSummaryItem)
  );
}

function isValidPlantCemsSummary(value: unknown): boolean {
  if (!isPlainObject(value) || !isPlainObject(value.pollutants)) return false;
  return (
    typeof value.plantId === 'string' &&
    (value.powerFacilityId === undefined || typeof value.powerFacilityId === 'string') &&
    typeof value.name === 'string' &&
    typeof value.shortName === 'string' &&
    typeof value.county === 'string' &&
    isNonNegInt(value.operatingStacks) &&
    (value.status === 'normal' || value.status === 'near_limit' || value.status === 'exceeded') &&
    isValidPollutantPeak(value.pollutants.so2) &&
    isValidPollutantPeak(value.pollutants.nox) &&
    isValidPollutantPeak(value.pollutants.opacity) &&
    isNonNegInt(value.exceededCount) &&
    isNonNegInt(value.nearLimitCount) &&
    Array.isArray(value.anomalies) &&
    value.anomalies.every(isValidCemsAnomalyItem)
  );
}

export function isValidCemsSummaryFile(value: unknown): value is CemsSummaryFile {
  if (!isPlainObject(value)) return false;
  if (value.schemaVersion !== CEMS_SUMMARY_SCHEMA_VERSION) return false;
  if (value.dataMode !== 'seed' && value.dataMode !== 'live') return false;
  if (typeof value.fetchedAt !== 'string' || !Number.isFinite(Date.parse(value.fetchedAt))) {
    return false;
  }
  if (
    value.sourceUpdatedAt !== null &&
    (typeof value.sourceUpdatedAt !== 'string' || !Number.isFinite(Date.parse(value.sourceUpdatedAt)))
  ) {
    return false;
  }
  if (
    value.latestDataHour !== null &&
    (typeof value.latestDataHour !== 'string' || !CEMS_HOUR_RE.test(value.latestDataHour))
  ) {
    return false;
  }
  if (
    !isNonNegInt(value.totalOperatingStacks) ||
    !isNonNegInt(value.totalExceededCount) ||
    !isNonNegInt(value.totalNearLimitCount)
  ) {
    return false;
  }
  if (!isPlainObject(value.byCounty) || !isPlainObject(value.byPlant)) return false;
  if (!Object.values(value.byCounty).every(isValidCountyCemsSummary)) return false;
  if (!Object.values(value.byPlant).every(isValidPlantCemsSummary)) return false;
  return typeof value.disclaimer === 'string' && typeof value.sourceAttribution === 'string';
}

/**
 * 讀取固定污染源 CEMS 與燃燒塔摘要（`air/cems-summary.json`）：
 * - 一律使用 `cache: 'no-store'`；失敗或格式不符不退回示範檔
 * - 若遠端仍為舊版 `schemaVersion: '1.0'`（含「未逾限」誤判問題），回傳 `legacy_version` 擋下假超標
 */
export async function fetchAirCemsSummaryWithStatus(
  baseUrl: string = DATA_BASE_URL
): Promise<CemsSummaryFetchResult> {
  const res = await fetchJsonWithStatus<unknown>('air/cems-summary.json', baseUrl, {
    noStore: true,
  });
  if (res.status !== 'ok') return res;
  if (isPlainObject(res.data) && res.data.schemaVersion === '1.0') {
    return { status: 'legacy_version' };
  }
  return isValidCemsSummaryFile(res.data) ? { status: 'ok', data: res.data } : { status: 'error' };
}

export async function fetchSourcesAndPlants(
  baseUrl: string = DATA_BASE_URL
): Promise<SourcesAndPlantsFile> {
  const remote = await fetchJsonSafely<SourcesAndPlantsFile>(
    'factors/sources_and_plants.json',
    baseUrl
  );
  if (remote && Array.isArray(remote.stations) && Array.isArray(remote.powerPlants)) {
    return remote;
  }
  return SOURCES_AND_PLANTS;
}

export async function fetchTermsAggregate(
  baseUrl: string = DATA_BASE_URL
): Promise<TermsAggregateFile> {
  const remote = await fetchJsonSafely<TermsAggregateFile>(
    'aggregates/terms_monthly.json',
    baseUrl
  );
  if (remote && remote.counties && remote.nationalBaseline) {
    return remote;
  }
  return TERMS_AGGREGATE;
}

export async function fetchYearlyTrends(
  baseUrl: string = DATA_BASE_URL
): Promise<YearlyTrendsFile> {
  const remote = await fetchJsonSafely<YearlyTrendsFile>(
    'aggregates/yearly_trends.json',
    baseUrl
  );
  if (remote && remote.counties && Array.isArray(remote.national)) {
    return remote;
  }
  return YEARLY_TRENDS_DATA;
}

export async function fetchAdvocacyEvents(
  baseUrl: string = DATA_BASE_URL
): Promise<AdvocacyEventsFile> {
  const remote = await fetchJsonSafely<AdvocacyEventsFile>(
    'events/advocacy_events.json',
    baseUrl
  );
  if (remote && Array.isArray(remote.events)) {
    return remote;
  }
  return ADVOCACY_EVENTS_DATA;
}

export async function fetchPowerPlantHistory(
  baseUrl: string = DATA_BASE_URL
): Promise<PowerPlantHistoryFile> {
  const remote = await fetchJsonSafely<PowerPlantHistoryFile>(
    'factors/power_plant_history.json',
    baseUrl
  );
  if (remote && Array.isArray(remote.plants)) {
    return remote;
  }
  return POWER_PLANT_HISTORY_DATA;
}

export async function fetchPowerLiveWithStatus(
  baseUrl: string = DATA_BASE_URL
): Promise<{ data: PowerLiveFile; isFallback: boolean }> {
  const remote = await fetchJsonSafely<PowerLiveFile>('power/live.json', baseUrl, {
    noStore: true,
  });
  if (remote && Array.isArray(remote.energyMix) && Array.isArray(remote.facilities)) {
    return { data: remote, isFallback: false };
  }
  return {
    data: POWER_LIVE_DATA,
    isFallback: isRemoteDataSourceConfigured(baseUrl),
  };
}

export async function fetchPowerLive(
  baseUrl: string = DATA_BASE_URL
): Promise<PowerLiveFile> {
  const { data } = await fetchPowerLiveWithStatus(baseUrl);
  return data;
}

/** 讀取逐時電力；讀不到時回傳 null，由呼叫端決定如何告知使用者，不默默換成示範日 */
export async function fetchPowerDaily(
  date: string,
  baseUrl: string = DATA_BASE_URL
): Promise<PowerDailyFile | null> {
  if (!DATE_PATTERN.test(date)) return null;
  const remote = await fetchJsonSafely<PowerDailyFile>(`power/daily/${date}.json`, baseUrl, {
    noStore: true,
  });
  return remote && Array.isArray(remote.hours) && remote.hours.length > 0 ? remote : null;
}

export async function fetchPowerHistoryMix(
  baseUrl: string = DATA_BASE_URL
): Promise<PowerHistoryMixFile> {
  const remote = await fetchJsonSafely<PowerHistoryMixFile>('power/history_mix.json', baseUrl);
  if (remote && Array.isArray(remote.years) && Array.isArray(remote.unitEvents)) {
    return remote;
  }
  return POWER_HISTORY_MIX;
}

export type FetchResourceResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'not_found' }
  | { status: 'error' };

async function fetchJsonWithStatus<T>(
  relativePath: string,
  baseUrl: string = DATA_BASE_URL,
  options?: { noStore?: boolean }
): Promise<FetchResourceResult<T>> {
  if (typeof fetch !== 'function') return { status: 'error' };
  try {
    const url = resolveDataUrl(relativePath, baseUrl);
    const init: RequestInit = {
      headers: { Accept: 'application/json' },
      ...(options?.noStore ? { cache: 'no-store' as RequestCache } : {}),
    };
    const res = await fetch(url, init);
    if (res.status === 404) return { status: 'not_found' };
    if (!res.ok) return { status: 'error' };
    return { status: 'ok', data: (await res.json()) as T };
  } catch {
    return { status: 'error' };
  }
}

const POWER_MONTHLY_CACHE = new Map<string, PowerMonthlyDailyAggregateFile>();
const POWER_MONTHLY_INFLIGHT = new Map<string, Promise<FetchResourceResult<PowerMonthlyDailyAggregateFile>>>();
const POWER_DAILY_HISTORY_CACHE = new Map<string, PowerDailyFile>();
const POWER_DAILY_HISTORY_INFLIGHT = new Map<string, Promise<FetchResourceResult<PowerDailyFile>>>();

/** 清除電力歷史月彙整與逐時日檔之記憶體快取（供測試或手動重試使用） */
export function clearPowerHistoryCache(): void {
  POWER_MONTHLY_CACHE.clear();
  POWER_MONTHLY_INFLIGHT.clear();
  POWER_DAILY_HISTORY_CACHE.clear();
  POWER_DAILY_HISTORY_INFLIGHT.clear();
}

function isValidPowerDailyForHistory(
  value: unknown,
  expectedDate: string,
  expectedDataMode: 'seed' | 'live'
): value is PowerDailyFile {
  if (!isPlainObject(value)) return false;
  if (value.schemaVersion !== '1.0') return false;
  if (value.dataMode !== expectedDataMode) return false;
  if (value.date !== expectedDate) return false;
  if (!Array.isArray(value.hours) || value.hours.length === 0) return false;
  const seenHours = new Set<string>();
  for (const h of value.hours) {
    if (!isPlainObject(h)) return false;
    if (typeof h.hour !== 'string' || !/^([01]\d|2[0-3])$/.test(h.hour)) return false;
    if (seenHours.has(h.hour)) return false;
    seenHours.add(h.hour);
  }
  return true;
}

/**
 * 讀取電力歷史分層索引（`power/index.json`）：
 * - 一律使用 `cache: 'no-store'` 並以 `isValidPowerHistoryIndexFile()` 嚴格驗證
 * - 取得失敗或驗證不通過時降級為內建示範索引（`dataMode: 'seed'`），並以 `isFallback` 誠實告知呼叫端
 */
export async function fetchPowerHistoryIndexWithStatus(
  baseUrl: string = DATA_BASE_URL
): Promise<{ status: 'ok' | 'not_found' | 'error'; data: PowerHistoryIndexFile; isFallback: boolean }> {
  const res = await fetchJsonWithStatus<unknown>('power/index.json', baseUrl, { noStore: true });
  if (res.status === 'ok') {
    if (isValidPowerHistoryIndexFile(res.data)) {
      return { status: 'ok', data: res.data, isFallback: false };
    }
    return {
      status: 'error',
      data: POWER_HISTORY_INDEX_SEED,
      isFallback: true,
    };
  }
  return {
    status: res.status,
    data: POWER_HISTORY_INDEX_SEED,
    isFallback: isRemoteDataSourceConfigured(baseUrl),
  };
}

/**
 * 讀取電力歷史月彙整檔（`power/aggregates/daily/YYYY-MM.json`）：
 * - 嚴禁 `seed` / `live` 混源：必須符合 `expectedDataMode`
 * - `useSeedOnly` 為真（遠端索引失敗降級為示範模式）時僅讀內建示範檔，絕不混入遠端
 * - 快取鍵綁定 `baseUrl`、`expectedDataMode`、`indexRevision` 與月份；失敗與當月不長期快取
 */
export async function fetchPowerMonthlyAggregateResult(
  month: string,
  options: {
    baseUrl?: string;
    expectedDataMode: 'seed' | 'live';
    indexRevision: string;
    isCurrentMonth?: boolean;
    useSeedOnly?: boolean;
  }
): Promise<FetchResourceResult<PowerMonthlyDailyAggregateFile>> {
  if (!isValidYearMonth(month)) return { status: 'error' };
  const baseUrl = options.baseUrl ?? DATA_BASE_URL;

  if (options.useSeedOnly) {
    if (options.expectedDataMode !== 'seed') return { status: 'error' };
    const seedFile = SEED_POWER_MONTHLY_MAP[month];
    if (seedFile && isValidPowerMonthlyAggregateFile(seedFile, month)) {
      return { status: 'ok', data: seedFile };
    }
    return { status: 'not_found' };
  }

  const cacheKey = `${baseUrl}::${options.expectedDataMode}::${options.indexRevision}::${month}`;
  if (!options.isCurrentMonth && POWER_MONTHLY_CACHE.has(cacheKey)) {
    const cached = POWER_MONTHLY_CACHE.get(cacheKey);
    if (cached) return { status: 'ok', data: cached };
  }

  const inflight = POWER_MONTHLY_INFLIGHT.get(cacheKey);
  if (inflight) return inflight;

  const task = fetchJsonWithStatus<unknown>(`power/aggregates/daily/${month}.json`, baseUrl, {
    noStore: Boolean(options.isCurrentMonth),
  })
    .then((res): FetchResourceResult<PowerMonthlyDailyAggregateFile> => {
      if (res.status !== 'ok') return res;
      if (
        !isValidPowerMonthlyAggregateFile(res.data, month) ||
        res.data.dataMode !== options.expectedDataMode
      ) {
        return { status: 'error' };
      }
      if (!options.isCurrentMonth) {
        POWER_MONTHLY_CACHE.set(cacheKey, res.data);
      }
      return { status: 'ok', data: res.data };
    })
    .finally(() => {
      POWER_MONTHLY_INFLIGHT.delete(cacheKey);
    });

  POWER_MONTHLY_INFLIGHT.set(cacheKey, task);
  return task;
}

/**
 * 讀取電力歷史分析專用之逐時日檔（`power/daily/YYYY-MM-DD.json`）：
 * - 嚴格驗證 `schemaVersion`、`dataMode`、`date` 與小時唯一性（不影響既有即時分頁 `fetchPowerDaily`）
 * - 嚴禁混源；快取鍵含 `indexRevision`；最新日與失敗結果不長期快取
 */
export async function fetchPowerDailyValidatedResult(
  date: string,
  options: {
    baseUrl?: string;
    expectedDataMode: 'seed' | 'live';
    indexRevision: string;
    isLatestDate?: boolean;
    useSeedOnly?: boolean;
  }
): Promise<FetchResourceResult<PowerDailyFile>> {
  if (!isValidCalendarDate(date)) return { status: 'error' };
  const baseUrl = options.baseUrl ?? DATA_BASE_URL;

  if (options.useSeedOnly) {
    if (options.expectedDataMode !== 'seed') return { status: 'error' };
    const seedDaily = SEED_POWER_DAILY_HISTORY_MAP[date];
    if (seedDaily && isValidPowerDailyForHistory(seedDaily, date, 'seed')) {
      return { status: 'ok', data: seedDaily };
    }
    return { status: 'not_found' };
  }

  const cacheKey = `${baseUrl}::${options.expectedDataMode}::${options.indexRevision}::${date}`;
  if (!options.isLatestDate && POWER_DAILY_HISTORY_CACHE.has(cacheKey)) {
    const cached = POWER_DAILY_HISTORY_CACHE.get(cacheKey);
    if (cached) return { status: 'ok', data: cached };
  }

  const inflight = POWER_DAILY_HISTORY_INFLIGHT.get(cacheKey);
  if (inflight) return inflight;

  const task = fetchJsonWithStatus<unknown>(`power/daily/${date}.json`, baseUrl, {
    noStore: Boolean(options.isLatestDate),
  })
    .then((res): FetchResourceResult<PowerDailyFile> => {
      if (res.status !== 'ok') return res;
      if (!isValidPowerDailyForHistory(res.data, date, options.expectedDataMode)) {
        return { status: 'error' };
      }
      if (!options.isLatestDate) {
        POWER_DAILY_HISTORY_CACHE.set(cacheKey, res.data);
      }
      return { status: 'ok', data: res.data };
    })
    .finally(() => {
      POWER_DAILY_HISTORY_INFLIGHT.delete(cacheKey);
    });

  POWER_DAILY_HISTORY_INFLIGHT.set(cacheKey, task);
  return task;
}

/**
 * 取得臺灣時區（UTC+8）當日 ISO 日期字串（YYYY-MM-DD），不依賴使用者作業系統本地時區。
 */
export function getTaiwanTodayIsoDate(now: Date = new Date()): string {
  const taiwanMs = now.getTime() + 8 * 60 * 60 * 1000;
  const d = new Date(taiwanMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 從 index.json 的 availableDates 自動鎖定「最新日期與最新有效小時」，避免寫死舊日期。
 */
export function getLatestAvailableSlot(
  availableDates: Record<string, string[]>
): TimeSlot | null {
  const validEntries = Object.entries(availableDates)
    .filter(([date, hours]) => DATE_PATTERN.test(date) && Array.isArray(hours) && hours.length > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  if (validEntries.length === 0) return null;

  const [latestDate, rawHours] = validEntries[validEntries.length - 1];
  const sortedHours = [...rawHours]
    .map((h) => String(h).padStart(2, '0'))
    .sort((a, b) => Number(a) - Number(b));
  const latestHour = sortedHours[sortedHours.length - 1];
  if (!latestHour) return null;

  return { date: latestDate, hour: latestHour };
}

/**
 * 搭配最新觀測時段挑選合適的對比基準時段（優先同日約 6–12 小時前，或同日最早時段／前一日最新時段）。
 */
export function getPreviousAvailableSlot(
  availableDates: Record<string, string[]>,
  latestSlot: TimeSlot
): TimeSlot {
  const sameDayHours = [...(availableDates[latestSlot.date] ?? [])]
    .map((h) => String(h).padStart(2, '0'))
    .sort((a, b) => Number(a) - Number(b));

  const latestNum = Number(latestSlot.hour);
  if (sameDayHours.length >= 2) {
    const preferredEarlier = [...sameDayHours]
      .reverse()
      .find((h) => latestNum - Number(h) >= 6 && latestNum - Number(h) <= 14);
    if (preferredEarlier) {
      return { date: latestSlot.date, hour: preferredEarlier };
    }
    const earliest = sameDayHours[0];
    if (earliest && earliest !== latestSlot.hour) {
      return { date: latestSlot.date, hour: earliest };
    }
  }

  const dates = Object.keys(availableDates)
    .filter((d) => DATE_PATTERN.test(d) && (availableDates[d]?.length ?? 0) > 0)
    .sort((a, b) => a.localeCompare(b));
  const idx = dates.indexOf(latestSlot.date);
  if (idx > 0) {
    const prevDate = dates[idx - 1];
    const prevHours = [...(availableDates[prevDate] ?? [])]
      .map((h) => String(h).padStart(2, '0'))
      .sort((a, b) => Number(a) - Number(b));
    if (prevHours.length > 0) {
      return { date: prevDate, hour: prevHours[prevHours.length - 1] };
    }
  }

  return latestSlot;
}

export interface ObservationStatusCopy {
  isSeedMode: boolean;
  isLiveToday: boolean;
  badgeLabel: string;
  benchmarkLabel: string;
}

/**
 * 誠實區分示範資料與當日即時觀測狀態：
 * - dataMode === 'seed'：誠實標示「擬真示範資料模式」與「示範觀測基準」
 * - dataMode === 'live' 且觀測日期為臺灣當日：顯示「今日即時觀測」
 * - dataMode === 'live' 但非當日：顯示「即時資料已同步」與「即時觀測基準」
 */
export function describeObservationStatus(params: {
  dataMode?: 'seed' | 'live';
  lastUpdated?: string;
  selectedDate?: string;
  now?: Date;
}): ObservationStatusCopy {
  const isSeedMode = (params.dataMode ?? 'seed') !== 'live';
  if (isSeedMode) {
    return {
      isSeedMode: true,
      isLiveToday: false,
      badgeLabel: '擬真示範資料模式',
      benchmarkLabel: '示範觀測基準',
    };
  }

  const todayIso = getTaiwanTodayIsoDate(params.now);
  const obsDate =
    params.selectedDate && DATE_PATTERN.test(params.selectedDate)
      ? params.selectedDate
      : typeof params.lastUpdated === 'string' && DATE_PATTERN.test(params.lastUpdated.slice(0, 10))
        ? params.lastUpdated.slice(0, 10)
        : '';
  const isLiveToday = obsDate === todayIso;

  return {
    isSeedMode: false,
    isLiveToday,
    badgeLabel: isLiveToday ? '今日即時觀測' : '即時資料已同步',
    benchmarkLabel: isLiveToday ? '今日即時觀測' : '即時觀測基準',
  };
}

export function getDailyDataset(date: string): DailyAirQualityFile | null {
  return DAILY_MAP[date] ?? null;
}

export function getHourSnapshot(slot: TimeSlot): HourSnapshot | null {
  const daily = DAILY_MAP[slot.date];
  if (!daily) return null;
  return daily.hours[slot.hour] ?? null;
}

export function getCountyReading(
  snapshot: HourSnapshot | null,
  countyName: string
): PollutantReading | undefined {
  if (!snapshot) return undefined;
  const canonical = normalizeCountyName(countyName);
  return snapshot.counties[canonical];
}

export function getStationsForCounty(countyName: string) {
  const canonical = normalizeCountyName(countyName);
  return SOURCES_AND_PLANTS.stations.filter((st) => st.county === canonical);
}

export interface CountyHourlyPoint {
  hour: string;
  reading: PollutantReading;
}

export function getCountyHourlySeries(date: string, countyName: string): CountyHourlyPoint[] {
  const daily = DAILY_MAP[date];
  if (!daily) return [];
  const canonical = normalizeCountyName(countyName);
  return Object.entries(daily.hours)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([hour, snapshot]) => ({
      hour,
      reading: snapshot.counties[canonical],
    }))
    .filter((entry): entry is CountyHourlyPoint => Boolean(entry.reading));
}

export function getAvailableDateMeta(
  source: DataIndexFile | Record<string, string[]> = DATA_INDEX
): {
  date: string;
  label: string;
  scenarioTitle: string;
  scenarioNote: string;
  hours: string[];
}[] {
  const availableDates =
    source && typeof source === 'object' && 'availableDates' in source
      ? (source as DataIndexFile).availableDates
      : (source as Record<string, string[]>);

  return Object.entries(availableDates ?? {})
    .filter(([date, hours]) => DATE_PATTERN.test(date) && Array.isArray(hours) && hours.length > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, hours]) => {
      const daily = DAILY_MAP[date];
      return {
        date,
        label: date.replace(/-/g, '/'),
        scenarioTitle: daily?.scenarioTitle ?? `${date.replace(/-/g, '/')} 觀測紀錄`,
        scenarioNote: daily?.scenarioNote ?? '',
        hours,
      };
    });
}
