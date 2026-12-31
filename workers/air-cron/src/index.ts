/**
 * 島嶼編年史（Chronicle-TW）純 Cloudflare Workers 定期資料排程
 * 涵蓋 VOL. 01《島嶼氣息》（空品）與 VOL. 02《島嶼電流》（電力）雙管線，彼此採完全獨立錯誤隔離。
 *
 * 排程分工：
 * - `15 * * * *`（每小時第 15 分）：
 *   【上游擷取】
 *   1. 攜帶 `env.MOENV_API_KEY` 擷取環境部 `aqx_p_432` 即時空品（最多 3 次重試）
 *   2. 單次擷取台電 `d006001/001.json` 各機組即時發電量開放資料（免金鑰），同時供空品與電力共用
 *   3. 選配擷取台電備轉容量開放資料（失敗則自動採安全推估，絕不中斷主流程）
 *   【獨立寫入區塊 A：VOL. 01 空品管線】
 *   - `data/daily/YYYY-MM-DD.json`（Cache-Control: public, max-age=300）
 *   - `data/index.json`（dataMode: "live", Cache-Control: public, max-age=300）
 *   - `data/factors/sources_and_plants.json`（同步更新 7 座主要火力電廠負載率）
 *   【獨立寫入區塊 B：VOL. 02 電力管線】
 *   - `data/power/live.json`（dataMode: "live", 8 大能源別占比、備轉燈號與 21 座代表設施即時狀態，max-age=300）
 *   - `data/power/daily/YYYY-MM-DD.json`（dataMode: "live", 24 小時日夜鴨子曲線逐時合併，max-age=300）
 *
 * - `30 1 1 * *`（每月 1 日 UTC 01:30 ＝ 臺灣時間 09:30）：
 *   1. 掃描上個月所有 `data/daily/YYYY-MM-*.json`
 *   2. 存成測站日統計 `data/aggregates/station_days/YYYY-MM.json`，供歷史匯入腳本合併計算任期與年度
 *   3. 同步該年度冷索引 `data/index/YYYY.json` 與熱索引 `data/index.json`
 *   4. 將已定案之上月歷史日檔升級為長快取（Cache-Control: public, max-age=604800）
 */

import { buildAirForecastPayload } from '../../../lib/air-attribution';
import { parseTaipeiTimeToIso } from '../../../lib/freshness';
import {
  extractAvailableYears,
  getPreviousYearNeededForHotWindow,
  HOT_WINDOW_DAYS_DEFAULT,
  INDEX_SCHEMA_VERSION,
  mergeAvailableDates,
  sliceHotAvailableDates,
  type YearlyIndexFile,
} from '../../../lib/index-tiering';
import {
  aggregateCemsSummary,
  extractMoenvRecords as extractMoenvRecordsShared,
} from '../../../lib/moenv-normalizer';
import {
  classifyTaipowerPlantFuel,
  isValidPowerHistoryIndexFile,
  isValidPowerMonthlyAggregateFile,
  matchPowerHistoryPlant,
  mergeDayAggregatePreservingPlants,
  mergePowerHistoryIndex,
  mergePowerMonthlyAggregate,
  pickLaterIsoTimestamp,
  summarizePowerDailyForAggregate,
  type PowerDailyPlantAggregate,
  type PowerHistoryFuelKey,
  type PowerHistoryIndexFile,
  type PowerMonthlyDailyAggregateFile,
  type PowerPlantHourReading,
} from '../../../lib/power-history';
import type { ReadingMetricKey } from '../../../lib/types';
import { resolveCountyWindDirection, type StationWindSample } from '../../../lib/wind';
import {
  HISTORY_STATIONS,
  normalizeStationName,
  summarizeStationDay,
  type StationDay,
  type StationDaysFile,
} from '../../../scripts/air-history-stats.mjs';

export interface Env {
  AIR_DATA: R2Bucket;
  MOENV_API_KEY: string;
  MOENV_DATASET_ID?: string;
  MOENV_API_BASE?: string;
  TAIPOWER_GENARY_URL?: string;
  TAIPOWER_RESERVE_URL?: string;
  DATA_PREFIX?: string;
}

interface PollutantReading {
  aqi: number;
  pm25: number;
  pm10: number;
  o3: number;
  no2: number;
  so2: number;
  co: number;
  wd: number;
  ws: number;
  /** 上游缺值的測項；數值仍填 0 以相容既有前端 */
  missing?: ReadingMetricKey[];
}

interface HourSnapshot {
  counties: Record<string, PollutantReading>;
  stations: Record<string, PollutantReading>;
  plantLoads?: Record<string, number>;
}

interface DailyAirQualityFile {
  date: string;
  scenarioTitle: string;
  scenarioNote: string;
  hours: Record<string, HourSnapshot>;
}

export interface DataIndexFile {
  schemaVersion?: number;
  hotWindowDays?: number;
  availableYears?: number[];
  fetchedAt?: string | null;
  sourceUpdatedAt?: string | null;
  dataMode: 'seed' | 'live';
  lastUpdated: string;
  availableDates: Record<string, string[]>;
  bookmarks: unknown[];
  mayorTerms: { termId: string; label: string; start: string; end: string }[];
}

interface PowerPlantMeta {
  id: string;
  name: string;
  shortName: string;
  county: string;
  fuel: string;
  capacityMW: number;
  defaultLoadPct: number;
  lon: number;
  lat: number;
}

interface SourcesAndPlantsFile {
  stations: unknown[];
  powerPlants: PowerPlantMeta[];
  tedsShares: Record<string, { point: number; line: number; area: number }>;
}

// ============================================================================
// VOL. 02《島嶼電流》靜態預聚合型別（與 lib/power.ts Schema 100% 一致）
// ============================================================================

export type PowerEnergyCategory =
  | 'gas'
  | 'coal'
  | 'solar'
  | 'wind'
  | 'hydro_pumped'
  | 'nuclear'
  | 'cogen'
  | 'storage';

export type ReserveLightLevel = 'green' | 'yellow' | 'orange' | 'red';

export interface PowerEnergyMixItem {
  id: PowerEnergyCategory;
  label: string;
  mw: number;
  pct: number;
  note: string;
}

export interface PowerFacilityRecord {
  id: string;
  name: string;
  shortName: string;
  category: PowerEnergyCategory;
  county: string;
  status: 'operating' | 'standby' | 'decommissioned';
  capacityMW: number;
  currentMW: number;
  loadPct: number;
  lon: number;
  lat: number;
  note: string;
  airLinkCounty?: string;
}

export interface PowerLiveFile {
  schemaVersion: string;
  dataMode: 'seed' | 'live';
  lastUpdated: string;
  fetchedAt?: string | null;
  sourceUpdatedAt?: string | null;
  sourceAttribution: string;
  dataNotice: string;
  totalGenerationMW: number;
  totalLoadMW: number;
  reserveMarginPct: number;
  /** 備轉容量率的來源；舊資料沒有此欄位 */
  reserveMarginSource?: ReserveMarginSource;
  reserveStatus: ReserveLightLevel;
  pumpedMode?: 'charging' | 'discharging' | 'standby';
  energyMix: PowerEnergyMixItem[];
  facilities: PowerFacilityRecord[];
}

export interface PowerHourlyRecord {
  hour: string;
  totalLoadMW: number;
  reserveMarginPct: number;
  reserveMarginSource?: ReserveMarginSource;
  gasMW: number;
  coalMW: number;
  solarMW: number;
  windMW: number;
  hydroPumpedMW: number;
  nuclearMW: number;
  cogenMW: number;
  storageMW: number;
  pumpedMode: 'charging' | 'discharging' | 'standby';
  /** 選填：當小時全臺裝置容量合計（MW） */
  totalInstalledMW?: number;
  /** 選填：16 座直讀實測電廠當小時依燃料拆分之出力 */
  plants?: Record<string, PowerPlantHourReading>;
}

export interface PowerDailyFile {
  schemaVersion: string;
  dataMode: 'seed' | 'live';
  date: string;
  scenarioTitle: string;
  scenarioNote: string;
  hours: PowerHourlyRecord[];
}

export interface ParsedTaipowerPowerSnapshot {
  totalGenerationMW: number;
  totalInstalledMW: number;
  categoriesMW: Record<PowerEnergyCategory, number>;
  pumpedChargingMW: number;
  /** 電池儲能充電負載（MW），與抽蓄抽水分開計算 */
  storageChargingMW: number;
  pumpedMode: 'charging' | 'discharging' | 'standby';
  plantLoads: Record<string, number>;
  /** 16 座直讀實測電廠之當小時容量與分燃料出力（MW） */
  plantReadings: Record<string, PowerPlantHourReading>;
  facilities: PowerFacilityRecord[];
  validUnitRows: number;
  skippedSummaryRows: number;
}

const HOT_INDEX_CACHE = 'public, max-age=300, stale-while-revalidate=60';
const FORECAST_CACHE = 'public, max-age=1800, stale-while-revalidate=120';
const CEMS_SUMMARY_CACHE = 'public, max-age=600, stale-while-revalidate=60';
const CURRENT_YEAR_INDEX_CACHE = 'public, max-age=1800';
const HISTORICAL_YEAR_INDEX_CACHE = 'public, max-age=86400';
const SHORT_CACHE = 'public, max-age=300';
const AGGREGATE_CACHE = 'public, max-age=3600';
const ARCHIVE_CACHE = 'public, max-age=604800';

const SUPPLEMENTAL_TIMEOUT_MS = 8000;
const CEMS_PAGE_LIMIT = 1000;
const CEMS_MAX_PAGES = 5;

const DEFAULT_TAIPOWER_GENARY_URL =
  'https://service.taipower.com.tw/data/opendata/apply/file/d006001/001.json';
const DEFAULT_TAIPOWER_RESERVE_URL =
  'https://service.taipower.com.tw/data/opendata/apply/file/d006020/001.json';

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'data.moenv.gov.tw',
  'service.taipower.com.tw',
  'www.taipower.com.tw',
]);

const INVALID_SYMBOL_RE = /^(?:#|\*|x|X|A|-|NR|ND|N\/A|null|NaN|--|-999|-99)$/i;

const PLANT_MATCHERS: { id: string; keywords: string[] }[] = [
  { id: 'linkou', keywords: ['林口'] },
  { id: 'datan', keywords: ['大潭'] },
  { id: 'tongxiao', keywords: ['通霄'] },
  { id: 'taichung', keywords: ['台中', '臺中'] },
  { id: 'mailiao', keywords: ['麥寮'] },
  { id: 'hsinta', keywords: ['興達'] },
  { id: 'dalin', keywords: ['大林'] },
];

interface BaseFacilityTemplate {
  id: string;
  name: string;
  shortName: string;
  category: PowerEnergyCategory;
  county: string;
  status: 'operating' | 'standby' | 'decommissioned';
  capacityMW: number;
  lon: number;
  lat: number;
  note: string;
  airLinkCounty?: string;
  matchKeywords?: string[];
  regionalShareWeight?: number;
}

const POWER_FACILITY_TEMPLATES: BaseFacilityTemplate[] = [
  {
    id: 'wind-changhua',
    name: '彰化離岸風場群',
    shortName: '彰化離岸',
    category: 'wind',
    county: '彰化縣',
    status: 'operating',
    capacityMW: 2450,
    lon: 120.14,
    lat: 24.08,
    note: '臺灣規模最大離岸風電聚落，秋冬東北季風期間發電效能尤為顯著。',
    matchKeywords: ['離岸一期', '離岸二期', '沃', '芳一', '芳二', '中能風', '龍A', '龍B', '龍三'],
    regionalShareWeight: 0.68,
  },
  {
    id: 'wind-miaoli',
    name: '苗栗竹南離岸風場',
    shortName: '苗栗離岸',
    category: 'wind',
    county: '苗栗縣',
    status: 'operating',
    capacityMW: 504,
    lon: 120.68,
    lat: 24.71,
    note: '含臺灣首座商轉示範風場（海洋風電）與海能風場，穩定併入北部電網。',
    matchKeywords: ['海洋竹南', '海能風'],
    regionalShareWeight: 0.16,
  },
  {
    id: 'wind-yunlin',
    name: '雲林離岸風場',
    shortName: '雲林離岸',
    category: 'wind',
    county: '雲林縣',
    status: 'operating',
    capacityMW: 640,
    lon: 120.02,
    lat: 23.68,
    note: '位於雲林外海，與中南部光電形成日夜互補綠電走廊。',
    matchKeywords: ['允湖', '允西'],
    regionalShareWeight: 0.16,
  },
  {
    id: 'solar-tainan',
    name: '臺南七股光電專區',
    shortName: '臺南光電',
    category: 'solar',
    county: '臺南市',
    status: 'operating',
    capacityMW: 4650,
    lon: 120.12,
    lat: 23.14,
    note: '全臺太陽光電裝置容量冠軍縣市，含漁電共生與屋頂型案場。',
    regionalShareWeight: 0.43,
  },
  {
    id: 'solar-changhua',
    name: '彰化彰濱光電園區',
    shortName: '彰濱光電',
    category: 'solar',
    county: '彰化縣',
    status: 'operating',
    capacityMW: 2480,
    lon: 120.38,
    lat: 24.05,
    note: '結合崙尾東水面光電與工業區屋頂型光電，就近供應中部產業用電。',
    regionalShareWeight: 0.23,
  },
  {
    id: 'solar-chiayi',
    name: '嘉義布袋鹽灘光電',
    shortName: '嘉義光電',
    category: 'solar',
    county: '嘉義縣',
    status: 'operating',
    capacityMW: 1820,
    lon: 120.17,
    lat: 23.38,
    note: '利用廢棄鹽灘地轉型光電並劃設生態保育濕地緩衝區。',
    regionalShareWeight: 0.18,
  },
  {
    id: 'solar-pingtung',
    name: '屏東林邊佳冬光電',
    shortName: '屏東光電',
    category: 'solar',
    county: '屏東縣',
    status: 'operating',
    capacityMW: 1680,
    lon: 120.52,
    lat: 22.43,
    note: '南臺灣高日照區域，為午間削峰與南電北送主力之一。',
    regionalShareWeight: 0.16,
  },
  {
    id: 'hydro-mingtan',
    name: '明潭抽蓄水力電廠',
    shortName: '明潭抽蓄',
    category: 'hydro_pumped',
    county: '南投縣',
    status: 'operating',
    capacityMW: 1602,
    lon: 120.87,
    lat: 23.84,
    note: '臺灣最重要的巨型水力電池：午間吸收多餘光電抽水、傍晚日落秒級放水補位。',
    matchKeywords: ['明潭'],
  },
  {
    id: 'hydro-daguan',
    name: '大觀抽蓄水力電廠',
    shortName: '大觀抽蓄',
    category: 'hydro_pumped',
    county: '南投縣',
    status: 'operating',
    capacityMW: 1000,
    lon: 120.88,
    lat: 23.86,
    note: '與明潭共同利用日月潭作為上池，扮演臺灣日夜鴨子曲線關鍵減震器。',
    matchKeywords: ['大觀'],
  },
  {
    id: 'hydro-deji',
    name: '大甲溪德基水力電廠',
    shortName: '德基水力',
    category: 'hydro_pumped',
    county: '臺中市',
    status: 'operating',
    capacityMW: 1150,
    lon: 121.16,
    lat: 24.25,
    note: '大甲溪流域梯級水力發電系統，兼具尖峰調度與防洪供水功能。',
    matchKeywords: ['德基', '大甲溪', '青山', '谷關', '天輪', '馬鞍'],
  },
  {
    id: 'gas-datan',
    name: '大潭燃氣發電廠',
    shortName: '大潭燃氣',
    category: 'gas',
    county: '桃園市',
    status: 'operating',
    capacityMW: 7220,
    lon: 121.049,
    lat: 25.025,
    note: '北臺灣供電核心，高效複循環機組承接北部基載。',
    airLinkCounty: '桃園市',
    matchKeywords: ['大潭'],
  },
  {
    id: 'gas-tongxiao',
    name: '通霄燃氣發電廠',
    shortName: '通霄燃氣',
    category: 'gas',
    county: '苗栗縣',
    status: 'operating',
    capacityMW: 3400,
    lon: 120.673,
    lat: 24.491,
    note: '中北部重要天然氣調節電廠，具備快速升降載能力。',
    airLinkCounty: '苗栗縣',
    matchKeywords: ['通霄'],
  },
  {
    id: 'gas-hsinta',
    name: '興達電廠（燃氣為主／燃煤轉備用）',
    shortName: '興達電廠',
    category: 'gas',
    county: '高雄市',
    status: 'operating',
    capacityMW: 4326,
    lon: 120.197,
    lat: 22.856,
    note: '舊燃煤退場轉備用，由複循環燃氣機組接棒供電。',
    airLinkCounty: '高雄市',
    matchKeywords: ['興達'],
  },
  {
    id: 'coal-taichung',
    name: '台中火力發電廠（燃煤減載＋新燃氣）',
    shortName: '台中電廠',
    category: 'coal',
    county: '臺中市',
    status: 'operating',
    capacityMW: 5500,
    lon: 120.481,
    lat: 24.212,
    note: '空污季維持減煤降載調度，並推進新建燃氣機組以氣代煤。',
    airLinkCounty: '臺中市',
    matchKeywords: ['台中', '臺中'],
  },
  {
    id: 'coal-linkou',
    name: '林口火力發電廠',
    shortName: '林口電廠',
    category: 'coal',
    county: '新北市',
    status: 'operating',
    capacityMW: 2400,
    lon: 121.298,
    lat: 25.121,
    note: '超超臨界燃煤機組搭配低硫煤配比與室內煤倉，支援北部用電。',
    airLinkCounty: '新北市',
    matchKeywords: ['林口'],
  },
  {
    id: 'coal-mailiao',
    name: '麥寮火力發電廠',
    shortName: '麥寮電廠',
    category: 'coal',
    county: '雲林縣',
    status: 'operating',
    capacityMW: 1800,
    lon: 120.184,
    lat: 23.797,
    note: '民營燃煤電廠，正配合減煤目標評估轉型天然氣發電機組。',
    airLinkCounty: '雲林縣',
    matchKeywords: ['麥寮'],
  },
  {
    id: 'nuclear-npp1',
    name: '核一廠（石門・除役中）',
    shortName: '核一除役',
    category: 'nuclear',
    county: '新北市',
    status: 'decommissioned',
    capacityMW: 1272,
    lon: 121.588,
    lat: 25.286,
    note: '1、2 號機已於 2018–2019 年執照屆期停機，目前進行除役拆除作業。',
    matchKeywords: ['核一'],
  },
  {
    id: 'nuclear-npp2',
    name: '核二廠（萬里・除役中）',
    shortName: '核二除役',
    category: 'nuclear',
    county: '新北市',
    status: 'decommissioned',
    capacityMW: 1970,
    lon: 121.663,
    lat: 25.203,
    note: '1、2 號機已於 2021–2023 年停機進入除役階段。',
    matchKeywords: ['核二'],
  },
  {
    id: 'nuclear-npp3',
    name: '核三廠（恆春・除役中）',
    shortName: '核三除役',
    category: 'nuclear',
    county: '屏東縣',
    status: 'decommissioned',
    capacityMW: 1902,
    lon: 120.752,
    lat: 21.958,
    note: '1 號機於 2024 年 7 月、2 號機於 2025 年 5 月運轉執照期滿停機除役。',
    matchKeywords: ['核三'],
  },
  {
    id: 'storage-longtan',
    name: '龍潭超高壓儲能中心',
    shortName: '龍潭儲能',
    category: 'storage',
    county: '桃園市',
    status: 'operating',
    capacityMW: 300,
    lon: 121.21,
    lat: 24.86,
    note: '北臺灣電網級電池儲能樞紐，提供毫秒級頻率調節與尖峰補位。',
    regionalShareWeight: 0.54,
  },
  {
    id: 'storage-kaohsiung',
    name: '高雄路北光儲調度中心',
    shortName: '路北儲能',
    category: 'storage',
    county: '高雄市',
    status: 'operating',
    capacityMW: 260,
    lon: 120.28,
    lat: 22.84,
    note: '銜接南臺灣太陽光電與高屏重工業負載，穩定日落斜坡段供電。',
    regionalShareWeight: 0.46,
  },
];

const ENERGY_MIX_META: Array<{
  id: PowerEnergyCategory;
  label: string;
  note: string;
}> = [
  { id: 'gas', label: '燃氣', note: '複循環機組主力基載與快速調頻（含民營燃氣）' },
  { id: 'coal', label: '燃煤', note: '台電與民營燃煤機組即時出力' },
  { id: 'solar', label: '太陽能', note: '全臺併網太陽光電即時發電量' },
  { id: 'wind', label: '風力', note: '全臺離岸與陸域風機即時發電量' },
  { id: 'hydro_pumped', label: '水力與抽蓄', note: '慣常水力與明潭／大觀抽蓄發電即時調度' },
  { id: 'cogen', label: '汽電共生', note: '汽電共生與燃油／輕油／其他併網發電彙總' },
  { id: 'storage', label: '儲能系統', note: '電網級電池儲能即時出力與頻率輔助' },
  { id: 'nuclear', label: '核能', note: '核能發電機組即時運轉狀態' },
];

function roundTo(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function normalizeCountyName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^台/, '臺');
}

function parseCleanNumber(raw: unknown, maxValue = 2000): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text || INVALID_SYMBOL_RE.test(text) || /[#*xXA]/.test(text)) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num < 0 || num > maxValue) return null;
  return num;
}

function parseSignedNumber(raw: unknown, maxAbsValue = 100000): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim().replace(/,/g, '');
  if (!text || INVALID_SYMBOL_RE.test(text)) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || Math.abs(num) > maxAbsValue) return null;
  return num;
}

/**
 * 同時相容環境部 v2 直接回傳頂層陣列 `[...]` 與物件包覆 `{ records: [...] }` 兩種結構
 */
export function extractMoenvRecords(payload: unknown): Record<string, unknown>[] {
  const rawList = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === 'object' &&
        Array.isArray((payload as { records?: unknown }).records)
      ? (payload as { records: unknown[] }).records
      : [];

  return rawList.filter(
    (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object'
  );
}

/**
 * 讀取環境部測站欄位，同時相容小寫、大寫與駝峰命名寫法（如 sitename/SiteName、pm2.5/PM2.5）
 */
export function pickMoenvField(record: Record<string, unknown>, candidates: string[]): unknown {
  for (const key of candidates) {
    if (key in record && record[key] !== undefined && record[key] !== null) {
      return record[key];
    }
  }
  const lowerSet = new Set(candidates.map((k) => k.toLowerCase()));
  for (const [k, v] of Object.entries(record)) {
    if (lowerSet.has(k.toLowerCase()) && v !== undefined && v !== null) {
      return v;
    }
  }
  return undefined;
}

function stripHtmlTags(raw: unknown): string {
  return String(raw ?? '')
    .replace(/<[^>]*>/g, '')
    .trim();
}

function isSummaryRow(cleanedCells: string[]): boolean {
  return cleanedCells
    .slice(0, 4)
    .some((cell) => /小計|總計|合計|subtotal|\btotal\b/i.test(cell));
}

function classifyTaipowerFuelCategory(
  fuelText: string,
  unitText: string
): { category: PowerEnergyCategory; isLoad: boolean } | null {
  const combined = `${fuelText} ${unitText}`;
  // 抽水或充電是用電而非發電；電池與抽蓄分開計算
  if (/抽蓄負載|儲能負載|(?:pumping|storage\s*system)\s*load/i.test(combined)) {
    return { category: /電池|battery/i.test(unitText) ? 'storage' : 'hydro_pumped', isLoad: true };
  }
  // 核二、核三的備用燃油機組不是核能，須先於核能判斷
  if (/燃料油/.test(fuelText)) {
    return { category: 'cogen', isLoad: false };
  }
  // 台電將抽蓄機組與電池同列「儲能」，明潭與大觀二歸回水力與抽蓄
  if (/儲能/.test(fuelText) && /明潭|大觀二|抽蓄/.test(unitText)) {
    return { category: 'hydro_pumped', isLoad: false };
  }
  if (/核能|nuclear|核一|核二|核三/i.test(combined)) {
    return { category: 'nuclear', isLoad: false };
  }
  if (/燃煤|coal|民營電廠-燃煤/i.test(fuelText)) {
    return { category: 'coal', isLoad: false };
  }
  if (/燃氣|lng|gas|民營電廠-燃氣/i.test(fuelText)) {
    return { category: 'gas', isLoad: false };
  }
  if (/太陽能|太陽光電|solar/i.test(combined)) {
    return { category: 'solar', isLoad: false };
  }
  if (/風力|離岸風|wind/i.test(combined)) {
    return { category: 'wind', isLoad: false };
  }
  if (/抽蓄發電|pumping\s*gen|水力|hydro/i.test(combined)) {
    return { category: 'hydro_pumped', isLoad: false };
  }
  if (/儲能|電池|energy\s*storage|storage/i.test(combined)) {
    return { category: 'storage', isLoad: false };
  }
  if (/汽電共生|co-?gen|燃油|輕油|柴油|oil|diesel|地熱|生質能|其[他它]再生/i.test(combined)) {
    return { category: 'cogen', isLoad: false };
  }
  return null;
}

/**
 * 台電 aaData 有兩種格式：舊版每列為陣列，現行版每列為帶中文欄名的物件。
 * 統一轉為 [燃料別, 機組名稱, 裝置容量, 淨發電量, 比率%, 備註] 陣列；無法辨識時回傳 null。
 */
function normalizeTaipowerRow(row: unknown): unknown[] | null {
  if (Array.isArray(row)) return row;
  if (!row || typeof row !== 'object') return null;
  const entries = Object.entries(row as Record<string, unknown>);
  const pick = (pattern: RegExp) => entries.find(([key]) => pattern.test(key.trim()))?.[1] ?? '';
  const unitName = pick(/^機組名稱/);
  if (!unitName) return null;
  return [
    pick(/^機組類型/),
    unitName,
    pick(/^裝置容量/),
    pick(/^淨發電量(?!\s*\/)/),
    pick(/^淨發電量\s*\//),
    pick(/^備註/),
  ];
}

const THERMAL_CATEGORIES: ReadonlySet<PowerEnergyCategory> = new Set(['gas', 'coal', 'cogen']);

/** 避免同名不同能源誤配，例如「台中港」風力不可算進台中火力電廠 */
function isSameFacilityFamily(facility: PowerEnergyCategory, unit: PowerEnergyCategory): boolean {
  return facility === 'gas' || facility === 'coal' ? THERMAL_CATEGORIES.has(unit) : facility === unit;
}

function detectTaipowerRowColumns(cleanedCells: string[]): {
  fuelText: string;
  unitText: string;
  nameColIdx: number;
} | null {
  // 7 欄常見變體：[序號, 燃料別, 機組名稱, 裝置容量, 淨發電量, 比率%, 備註]
  if (cleanedCells.length >= 6 && /^\d+$/.test(cleanedCells[0])) {
    return {
      fuelText: cleanedCells[1] ?? '',
      unitText: cleanedCells[2] ?? '',
      nameColIdx: 2,
    };
  }
  // 標準 6 欄格式：[燃料別, 機組名稱, 裝置容量, 淨發電量, 比率%, 備註]
  if (cleanedCells.length >= 4) {
    return {
      fuelText: cleanedCells[0] ?? '',
      unitText: cleanedCells[1] ?? '',
      nameColIdx: 1,
    };
  }
  return null;
}

/**
 * 單次完整解析台電 d006001/001.json 之 aaData：
 * 1. 嚴格過濾「小計／總計／合計」列，避免任何重複加總
 * 2. 彙總全臺 8 大能源別（gas/coal/solar/wind/hydro_pumped/nuclear/cogen/storage）即時發電量（MW）
 * 3. 偵測抽蓄負載狀態（charging / discharging / standby）
 * 4. 同步計算 7 座主要火力電廠運轉負載率（供 /air 使用）與 21 座代表設施即時狀態（供 /power 使用）
 */
export function parseTaipowerPowerSnapshot(rows: unknown[]): ParsedTaipowerPowerSnapshot {
  const categoriesMW: Record<PowerEnergyCategory, number> = {
    gas: 0,
    coal: 0,
    solar: 0,
    wind: 0,
    hydro_pumped: 0,
    nuclear: 0,
    cogen: 0,
    storage: 0,
  };

  let totalInstalledMW = 0;
  let pumpedChargingMW = 0;
  let storageChargingMW = 0;
  let validUnitRows = 0;
  let skippedSummaryRows = 0;

  const plantAcc = new Map<string, { net: number; cap: number }>();
  const facilityAcc = new Map<string, { net: number; cap: number; unratedUnits: number }>();
  const plantHistoryAcc = new Map<
    string,
    { capMW: number; unratedUnits: number; byFuel: Partial<Record<PowerHistoryFuelKey, number>> }
  >();

  for (const rawRow of rows) {
    const row = normalizeTaipowerRow(rawRow);
    if (!row || row.length < 4) continue;
    const cleanedCells = row.map(stripHtmlTags);

    if (isSummaryRow(cleanedCells)) {
      skippedSummaryRows += 1;
      continue;
    }

    const cols = detectTaipowerRowColumns(cleanedCells);
    if (!cols) continue;

    // 機組名稱後方依序為裝置容量、淨發電量；測試中的新機組容量會是「-」，但仍有發電，不可略過
    const ratedCap = parseSignedNumber(cleanedCells[cols.nameColIdx + 1], 50000);
    const rawNet = parseSignedNumber(cleanedCells[cols.nameColIdx + 2], 50000);
    if (rawNet === null) continue;
    const capVal = Math.max(0, ratedCap ?? 0);

    // 1. 分類至全臺 8 大能源別（供 /power）
    const fuelClass = classifyTaipowerFuelCategory(cols.fuelText, cols.unitText);
    if (!fuelClass) continue;

    validUnitRows += 1;

    if (fuelClass.isLoad || rawNet < 0) {
      if (fuelClass.category === 'hydro_pumped') pumpedChargingMW += Math.abs(rawNet);
      else if (fuelClass.category === 'storage') storageChargingMW += Math.abs(rawNet);
    } else {
      categoriesMW[fuelClass.category] += rawNet;
    }
    if (fuelClass.isLoad) continue;

    // 排除抽蓄／儲能負載列，避免發電與抽水重複計入全臺發電裝置容量
    totalInstalledMW += capVal;

    // 1b. 累積 16 座直讀實測電廠之當小時容量與分燃料出力（供電力歷史月彙整）
    const plantFuel = classifyTaipowerPlantFuel(cols.fuelText, cols.unitText);
    if (plantFuel && !plantFuel.isLoad) {
      const matchedHistoryPlant = matchPowerHistoryPlant(cols.unitText, plantFuel.fuel);
      if (matchedHistoryPlant) {
        const prev = plantHistoryAcc.get(matchedHistoryPlant.id) ?? {
          capMW: 0,
          unratedUnits: 0,
          byFuel: {},
        };
        const net = Math.max(0, rawNet);
        // 未公告容量機組不以出力充當容量，另計 unratedUnits 保留真實未知狀態
        prev.capMW += capVal;
        if (capVal === 0 && net > 0) prev.unratedUnits += 1;
        prev.byFuel[plantFuel.fuel] = (prev.byFuel[plantFuel.fuel] ?? 0) + net;
        plantHistoryAcc.set(matchedHistoryPlant.id, prev);
      }
    }

    // 2. 彙總 7 座主要火力電廠負載率（供 /air）；沒有公告容量的機組無法計算負載率，不列入
    const matchedPlant = THERMAL_CATEGORIES.has(fuelClass.category)
      ? PLANT_MATCHERS.find((m) => m.keywords.some((kw) => cols.unitText.includes(kw)))
      : undefined;
    if (matchedPlant && capVal > 0 && rawNet >= 0) {
      const prev = plantAcc.get(matchedPlant.id) ?? { net: 0, cap: 0 };
      prev.cap += capVal;
      prev.net += rawNet;
      plantAcc.set(matchedPlant.id, prev);
    }

    // 3. 配對 21 座代表設施之直讀電廠機組；未公告容量者以目前出力作為容量下限
    const matchedFacility = POWER_FACILITY_TEMPLATES.find(
      (tpl) =>
        isSameFacilityFamily(tpl.category, fuelClass.category) &&
        tpl.matchKeywords?.some((kw) => cols.unitText.includes(kw))
    );
    if (matchedFacility) {
      const prev = facilityAcc.get(matchedFacility.id) ?? { net: 0, cap: 0, unratedUnits: 0 };
      const net = Math.max(0, rawNet);
      const isUnrated = capVal === 0 && net > 0;
      prev.cap += isUnrated ? net : capVal;
      prev.net += net;
      if (isUnrated) prev.unratedUnits += 1;
      facilityAcc.set(matchedFacility.id, prev);
    }
  }

  // 四捨五入各大類別 MW
  (Object.keys(categoriesMW) as PowerEnergyCategory[]).forEach((cat) => {
    categoriesMW[cat] = Math.round(categoriesMW[cat]);
  });

  const totalGenerationMW = Object.values(categoriesMW).reduce((sum, v) => sum + v, 0);
  const plantLoads: Record<string, number> = {};
  for (const [id, { net, cap }] of plantAcc.entries()) {
    if (cap > 0) {
      plantLoads[id] = Math.max(0, Math.min(100, Math.round((net / cap) * 100)));
    }
  }

  const pumpedMode: 'charging' | 'discharging' | 'standby' =
    pumpedChargingMW >= 80
      ? 'charging'
      : categoriesMW.hydro_pumped >= 600
        ? 'discharging'
        : 'standby';

  // 組合 21 座代表設施之即時出力與負載率
  const facilities: PowerFacilityRecord[] = POWER_FACILITY_TEMPLATES.map((tpl) => {
    const direct = facilityAcc.get(tpl.id);
    if (direct && direct.cap > 0) {
      const currentMW = Math.round(direct.net);
      const capacityMW = Math.round(direct.cap);
      const loadPct = Math.max(0, Math.min(100, Math.round((currentMW / capacityMW) * 100)));
      return {
        id: tpl.id,
        name: tpl.name,
        shortName: tpl.shortName,
        category: tpl.category,
        county: tpl.county,
        status: tpl.status === 'decommissioned' && currentMW === 0 ? 'decommissioned' : 'operating',
        capacityMW,
        currentMW,
        loadPct,
        lon: tpl.lon,
        lat: tpl.lat,
        note:
          direct.unratedUnits > 0
            ? `${tpl.note}（含 ${direct.unratedUnits} 部尚未公告裝置容量的機組，容量暫以目前出力計。）`
            : tpl.note,
        ...(tpl.airLinkCounty ? { airLinkCounty: tpl.airLinkCounty } : {}),
      };
    }

    if (tpl.regionalShareWeight !== undefined) {
      const catTotal = categoriesMW[tpl.category];
      const currentMW = Math.round(catTotal * tpl.regionalShareWeight);
      const loadPct =
        tpl.capacityMW > 0
          ? Math.max(0, Math.min(100, Math.round((currentMW / tpl.capacityMW) * 100)))
          : 0;
      return {
        id: tpl.id,
        name: tpl.name,
        shortName: tpl.shortName,
        category: tpl.category,
        county: tpl.county,
        status: tpl.status,
        capacityMW: tpl.capacityMW,
        currentMW,
        loadPct,
        lon: tpl.lon,
        lat: tpl.lat,
        note: tpl.note,
        ...(tpl.airLinkCounty ? { airLinkCounty: tpl.airLinkCounty } : {}),
      };
    }

    return {
      id: tpl.id,
      name: tpl.name,
      shortName: tpl.shortName,
      category: tpl.category,
      county: tpl.county,
      status: tpl.status,
      capacityMW: tpl.capacityMW,
      currentMW: 0,
      loadPct: 0,
      lon: tpl.lon,
      lat: tpl.lat,
      note:
        tpl.status === 'decommissioned'
          ? tpl.note
          : `${tpl.note}（台電即時資料目前未列出此電廠，無法顯示即時出力。）`,
      ...(tpl.airLinkCounty ? { airLinkCounty: tpl.airLinkCounty } : {}),
    };
  });

  const plantReadings: Record<string, PowerPlantHourReading> = {};
  for (const [id, acc] of plantHistoryAcc.entries()) {
    const fuelEntries = Object.entries(acc.byFuel);
    if (acc.capMW <= 0 && fuelEntries.length === 0) continue;
    const byFuel: Partial<Record<PowerHistoryFuelKey, number>> = {};
    for (const [fuelKey, value] of fuelEntries) {
      byFuel[fuelKey as PowerHistoryFuelKey] = roundTo(value ?? 0, 1);
    }
    plantReadings[id] = {
      capMW: roundTo(acc.capMW, 1),
      ...(acc.unratedUnits > 0 ? { unratedUnits: acc.unratedUnits } : {}),
      byFuel,
    };
  }

  return {
    totalGenerationMW,
    totalInstalledMW: Math.round(totalInstalledMW),
    categoriesMW,
    pumpedChargingMW: Math.round(pumpedChargingMW),
    storageChargingMW: Math.round(storageChargingMW),
    pumpedMode,
    plantLoads,
    plantReadings,
    facilities,
    validUnitRows,
    skippedSummaryRows,
  };
}

/**
 * 相容舊版匯出函式：直接回傳 7 座主要火力發電廠運轉負載率（%）
 */
export function parseTaipowerPlantLoads(rows: unknown[]): Record<string, number> {
  return parseTaipowerPowerSnapshot(rows).plantLoads;
}

/**
 * 備轉容量率的來源：
 * - forecast_peak：台電公布的「今日預估尖峰備轉容量率」，不是該時段的即時值
 * - current：台電公布的即時備轉容量率
 * - estimated：台電資料缺值，由裝置容量與負載推估
 * - unavailable：無法推估，數值僅為相容舊版前端的填補值，不得顯示
 */
export type ReserveMarginSource = 'forecast_peak' | 'current' | 'estimated' | 'unavailable';

export function getReserveStatusLevel(reserveMarginPct: number): ReserveLightLevel {
  if (reserveMarginPct >= 10) return 'green';
  if (reserveMarginPct >= 6) return 'yellow';
  if (reserveMarginPct >= 3) return 'orange';
  return 'red';
}

export interface TaipowerReserveInfo {
  reserveMarginPct: number | null;
  /** 只有 reserveMarginPct 有值時才有來源 */
  reserveMarginSource?: 'forecast_peak' | 'current';
  totalLoadMW: number | null;
}

/**
 * 解析台電備轉容量開放資料（d006020/001.json）
 * 支援 records 陣列或頂層物件；單位「萬瓩」自動換算為 MW（×10）
 */
export function parseTaipowerReservePayload(payload: unknown): TaipowerReserveInfo {
  const candidates: Record<string, unknown>[] = [];
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.records)) {
      for (const item of obj.records) {
        if (item && typeof item === 'object') candidates.push(item as Record<string, unknown>);
      }
    }
    candidates.push(obj);
  }

  let reserveMarginPct: number | null = null;
  let reserveMarginSource: TaipowerReserveInfo['reserveMarginSource'];
  let totalLoadMW: number | null = null;

  for (const rec of candidates) {
    if (reserveMarginPct === null) {
      const rawPct = pickMoenvField(rec, [
        'reserve_margin',
        'fore_peak_resv_rate',
        'curr_reserve_rate',
        'reserveMarginPct',
      ]);
      const parsedPct = parseSignedNumber(rawPct, 100);
      if (parsedPct !== null && parsedPct >= 0) {
        reserveMarginPct = roundTo(parsedPct, 1);
        reserveMarginSource =
          rawPct === pickMoenvField(rec, ['fore_peak_resv_rate']) ? 'forecast_peak' : 'current';
      }
    }

    if (totalLoadMW === null) {
      const rawLoad = pickMoenvField(rec, ['curr_load', 'total_load_mw', 'currLoad']);
      const parsedLoad = parseSignedNumber(rawLoad, 100000);
      if (parsedLoad !== null && parsedLoad > 0) {
        // 台電 curr_load 常見單位為「萬瓩」（約 2000–4500），轉為 MW 需 ×10
        totalLoadMW = parsedLoad < 10000 ? Math.round(parsedLoad * 10) : Math.round(parsedLoad);
      }
    }
  }

  return {
    reserveMarginPct,
    ...(reserveMarginSource ? { reserveMarginSource } : {}),
    totalLoadMW,
  };
}

/**
 * 建立符合 PowerLiveFile Schema 的即時電力 JSON（dataMode: "live"）
 */
export function buildPowerLivePayload(
  snapshot: ParsedTaipowerPowerSnapshot,
  dateStr: string,
  hourStr: string,
  reserveOverride?: TaipowerReserveInfo,
  timestamps?: { fetchedAt?: string | null; sourceUpdatedAt?: string | null }
): PowerLiveFile {
  const totalGen = Math.max(1, snapshot.totalGenerationMW);
  const totalLoadMW =
    reserveOverride?.totalLoadMW && reserveOverride.totalLoadMW > 0
      ? reserveOverride.totalLoadMW
      : Math.max(
          0,
          snapshot.totalGenerationMW - snapshot.pumpedChargingMW - snapshot.storageChargingMW
        );

  // 台電備轉資料缺值時才推估，並以 reserveMarginSource 標明，前端不得顯示成正式燈號
  const official = reserveOverride?.reserveMarginPct ?? null;
  const canEstimate = snapshot.totalInstalledMW > totalLoadMW && totalLoadMW > 0;
  const reserveMarginSource: ReserveMarginSource =
    official !== null
      ? (reserveOverride?.reserveMarginSource ?? 'forecast_peak')
      : canEstimate
        ? 'estimated'
        : 'unavailable';
  const estimatedMargin = canEstimate
    ? roundTo(
        Math.min(28, Math.max(5.5, ((snapshot.totalInstalledMW * 0.82 - totalLoadMW) / totalLoadMW) * 100)),
        1
      )
    : 10.5;
  const reserveMarginPct = official ?? estimatedMargin;

  const energyMix: PowerEnergyMixItem[] = ENERGY_MIX_META.map((meta) => {
    const mw = snapshot.categoriesMW[meta.id] ?? 0;
    return {
      id: meta.id,
      label: meta.label,
      mw,
      pct: roundTo((mw / totalGen) * 100, 1),
      note: meta.note,
    };
  });

  return {
    schemaVersion: '1.0',
    dataMode: 'live',
    lastUpdated: `${dateStr}T${hourStr}:00:00+08:00`,
    ...(timestamps?.fetchedAt !== undefined ? { fetchedAt: timestamps.fetchedAt } : {}),
    ...(timestamps?.sourceUpdatedAt !== undefined
      ? { sourceUpdatedAt: timestamps.sourceUpdatedAt }
      : {}),
    sourceAttribution:
      '台灣電力公司「今日電力資訊／各機組發電量開放資料」（依政府資料開放授權條款 OGDL 1.0）',
    dataNotice:
      '由 Cloudflare Workers 每小時自動擷取台電公開資料並寫入 R2，數值僅供能源科普與公共觀測參考，實際調度以台電公告為準。',
    totalGenerationMW: snapshot.totalGenerationMW,
    totalLoadMW,
    reserveMarginPct,
    reserveMarginSource,
    reserveStatus: getReserveStatusLevel(reserveMarginPct),
    pumpedMode: snapshot.pumpedMode,
    energyMix,
    facilities: snapshot.facilities,
  };
}

/**
 * 將當下小時電力快照合併寫入當日 24 小時鴨子曲線（data/power/daily/YYYY-MM-DD.json）
 */
export function mergePowerDailyHour(
  existing: PowerDailyFile | null,
  dateStr: string,
  hourRecord: PowerHourlyRecord
): PowerDailyFile {
  if (existing && existing.dataMode !== 'live') {
    throw new Error(`拒絕將既有 ${existing.dataMode} 電力日檔混源合併為 live`);
  }
  const existingHours = Array.isArray(existing?.hours) ? existing.hours : [];
  const filtered = existingHours.filter((item) => item.hour !== hourRecord.hour);
  const mergedHours = [...filtered, hourRecord].sort((a, b) => a.hour.localeCompare(b.hour));

  return {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: dateStr,
    scenarioTitle: `${dateStr.replace(/-/g, '/')} 全臺即時電力逐時紀錄`,
    scenarioNote:
      '由 Cloudflare Workers 每小時自動同步台灣電力公司開放資料累積繪製之日夜鴨子曲線。',
    hours: mergedHours,
  };
}

function avgOrZero(values: number[], decimals = 1): number {
  if (values.length === 0) return 0;
  return roundTo(values.reduce((s, v) => s + v, 0) / values.length, decimals);
}

/** 列出缺值測項；全部有值時回傳空物件，避免日檔多出空欄位。 */
function missingMetrics(
  values: Record<ReadingMetricKey, number | null>
): { missing?: ReadingMetricKey[] } {
  const missing = (Object.keys(values) as ReadingMetricKey[]).filter((k) => values[k] === null);
  return missing.length > 0 ? { missing } : {};
}

function avgOrNull(values: Array<number | null | undefined>, decimals = 1): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  return roundTo(valid.reduce((s, v) => s + v, 0) / valid.length, decimals);
}

function assertAllowedHttpsUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname)) {
    throw new Error(`不允許存取未列入白名單之外部主機：${parsed.hostname}`);
  }
  return parsed;
}

/**
 * 讀取 JSON 回應並移除開頭的 BOM。台電檔案帶有 BOM，Cloudflare Workers 的 res.json() 不會自動略過
 *（Node.js 會），直接解析會拋出 SyntaxError。
 */
export async function readJsonResponse<T>(res: Pick<Response, 'text'>): Promise<T> {
  return JSON.parse((await res.text()).replace(/^\uFEFF/, '')) as T;
}

async function fetchJsonWithRetry<T>(
  rawUrl: string,
  maxRetries = 3,
  timeoutMs = 15000
): Promise<{ data: T; status: number }> {
  assertAllowedHttpsUrl(rawUrl);
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(rawUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Chronicle-TW-AirCron/2.0 (+https://chronicle.tw)',
        },
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await readJsonResponse<T>(res);
      return { data, status: res.status };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < maxRetries) {
        const delayMs = 600 * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('外部 API 擷取失敗');
}

function getTaipeiDateParts(date: Date): {
  dateStr: string;
  hourStr: string;
  year: number;
  month: number;
} {
  // 以 UTC+8 換算臺灣標準時間（無日光節約時間）
  const tw = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const year = tw.getUTCFullYear();
  const month = tw.getUTCMonth() + 1;
  const day = tw.getUTCDate();
  const hour = tw.getUTCHours();
  return {
    dateStr: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    hourStr: String(hour).padStart(2, '0'),
    year,
    month,
  };
}

async function readR2Json<T>(bucket: R2Bucket, key: string): Promise<T | null> {
  const obj = await bucket.get(key);
  if (!obj) return null;
  try {
    return (await obj.json()) as T;
  } catch {
    return null;
  }
}

type ReadR2JsonResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'missing' }
  | { status: 'corrupt'; error: unknown };

/** 完整分頁列出 R2 物件；若達上限仍 truncated 則標記 incomplete，避免以不完整清單覆寫彙整 */
async function listAllR2Objects(
  bucket: R2Bucket,
  prefix: string,
  maxPages = 20
): Promise<{ objects: R2Object[]; incomplete: boolean }> {
  const objects: R2Object[] = [];
  let cursor: string | undefined;
  let incomplete = false;

  for (let page = 0; page < maxPages; page += 1) {
    const res = await bucket.list({
      prefix,
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    objects.push(...res.objects);
    if (!res.truncated) {
      incomplete = false;
      break;
    }
    if (page === maxPages - 1 || !res.cursor) {
      incomplete = true;
      break;
    }
    cursor = res.cursor;
  }
  return { objects, incomplete };
}

/** 嚴格區分「檔案不存在」與「讀取／JSON 解析／結構損毀」，防止覆寫既有歷史彙整或索引 */
async function readR2JsonStrict<T>(
  bucket: R2Bucket,
  key: string,
  validator: (value: unknown) => value is T
): Promise<ReadR2JsonResult<T>> {
  const obj = await bucket.get(key);
  if (!obj) return { status: 'missing' };
  try {
    const data: unknown = await obj.json();
    if (!validator(data)) {
      return { status: 'corrupt', error: new Error(`Invalid JSON schema for ${key}`) };
    }
    return { status: 'ok', data };
  } catch (error) {
    return { status: 'corrupt', error };
  }
}

async function writeR2Json(
  bucket: R2Bucket,
  key: string,
  payload: unknown,
  cacheControl: string
): Promise<void> {
  await bucket.put(key, `${JSON.stringify(payload)}\n`, {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      cacheControl,
    },
  });
}

/**
 * 掃描環境部全部測站紀錄，取最新一筆合法 publishtime 並嚴格以臺北時區（+08:00）轉為 UTC ISO。
 */
export function extractLatestMoenvPublishTime(records: Record<string, unknown>[]): {
  sourceUpdatedAt: string | null;
  dateStr: string | null;
  hourStr: string | null;
} {
  let maxMs = Number.NEGATIVE_INFINITY;
  let maxIso: string | null = null;

  for (const r of records) {
    const rawPub = pickMoenvField(r, ['publishtime', 'PublishTime', 'publish_time']);
    if (typeof rawPub !== 'string' && typeof rawPub !== 'number') continue;
    const iso = parseTaipeiTimeToIso(String(rawPub));
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && ms > maxMs) {
      maxMs = ms;
      maxIso = iso;
    }
  }

  if (!maxIso || !Number.isFinite(maxMs)) {
    return { sourceUpdatedAt: null, dateStr: null, hourStr: null };
  }

  const tw = getTaipeiDateParts(new Date(maxMs));
  return {
    sourceUpdatedAt: maxIso,
    dateStr: tw.dateStr,
    hourStr: tw.hourStr,
  };
}

/**
 * 擷取台電 001.json 頂層官方更新時間（相容 ""、datetime、UpdateTime、updateTime、time），
 * 解析失敗安全回傳 null，絕不中斷電力管線寫入。
 */
export function extractTaipowerSourceUpdatedAt(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const candidateKeys = ['', 'datetime', 'Datetime', 'DateTime', 'UpdateTime', 'updateTime', 'time', 'updatedAt'];
  for (const key of candidateKeys) {
    const val = obj[key];
    if (typeof val !== 'string' || !val.trim()) continue;
    const iso = parseTaipeiTimeToIso(val);
    if (iso) return iso;
  }
  return null;
}

const DEFAULT_MAYOR_TERMS: DataIndexFile['mayorTerms'] = [
  { termId: '2014-2018', label: '2014–2018 任期', start: '2014-12-25', end: '2018-12-24' },
  { termId: '2018-2022', label: '2018–2022 任期', start: '2018-12-25', end: '2022-12-24' },
  { termId: '2022-2026', label: '2022–2026 任期', start: '2022-12-25', end: '2026-12-24' },
];

/**
 * 同步寫入年度冷索引（data/index/YYYY.json）與近 90 天熱索引（data/index.json），
 * 支援跨年自動讀取前一年冷索引補齊 90 天滾動視窗。
 */
async function syncTieredAirIndex(
  bucket: R2Bucket,
  prefix: string,
  params: {
    targetYear: number;
    currentTaipeiYear: number;
    referenceDate: string;
    addedDates: Record<string, string[]>;
    lastUpdated: string;
    fetchedAt: string;
    sourceUpdatedAt: string | null;
  }
): Promise<string[]> {
  const written: string[] = [];
  const indexKey = `${prefix}/index.json`;
  const yearlyKey = `${prefix}/index/${params.targetYear}.json`;

  const [existingIndex, existingYearly] = await Promise.all([
    readR2Json<DataIndexFile>(bucket, indexKey),
    readR2Json<YearlyIndexFile>(bucket, yearlyKey),
  ]);

  // 向下相容：若 R2 尚未執行遷移腳本，先從既有 index.json 篩出該年度日期避免遺失
  const legacySameYearDates: Record<string, string[]> = {};
  for (const [date, hours] of Object.entries(existingIndex?.availableDates ?? {})) {
    if (date.startsWith(`${params.targetYear}-`)) {
      legacySameYearDates[date] = hours;
    }
  }

  const mergedYearDates = mergeAvailableDates(
    legacySameYearDates,
    existingYearly?.availableDates,
    params.addedDates
  );

  const yearlyPayload: YearlyIndexFile = {
    schemaVersion: INDEX_SCHEMA_VERSION,
    year: params.targetYear,
    updatedAt: params.fetchedAt,
    availableDates: mergedYearDates,
  };

  const yearlyCache =
    params.targetYear < params.currentTaipeiYear
      ? HISTORICAL_YEAR_INDEX_CACHE
      : CURRENT_YEAR_INDEX_CACHE;

  await writeR2Json(bucket, yearlyKey, yearlyPayload, yearlyCache);
  written.push(yearlyKey);

  // 若 90 天視窗跨越年界（每年 1–3 月），讀取前一年冷索引合併後再裁剪
  const prevYearNeeded = getPreviousYearNeededForHotWindow(
    params.referenceDate,
    HOT_WINDOW_DAYS_DEFAULT
  );
  let prevYearDates: Record<string, string[]> | null = null;
  if (prevYearNeeded !== null && prevYearNeeded !== params.targetYear) {
    const prevYearFile = await readR2Json<YearlyIndexFile>(
      bucket,
      `${prefix}/index/${prevYearNeeded}.json`
    );
    prevYearDates = prevYearFile?.availableDates ?? null;
  }

  const combinedForHot = mergeAvailableDates(
    existingIndex?.availableDates,
    prevYearDates,
    mergedYearDates
  );
  const { hotAvailableDates } = sliceHotAvailableDates(combinedForHot, {
    referenceDate: params.referenceDate,
    windowDays: HOT_WINDOW_DAYS_DEFAULT,
  });

  const extraYears: number[] = [
    ...(existingIndex?.availableYears ?? []),
    params.targetYear,
    ...(prevYearNeeded !== null && prevYearDates && Object.keys(prevYearDates).length > 0
      ? [prevYearNeeded]
      : []),
  ];
  const availableYears = extractAvailableYears(combinedForHot, extraYears);

  const updatedIndex: DataIndexFile = {
    schemaVersion: INDEX_SCHEMA_VERSION,
    hotWindowDays: HOT_WINDOW_DAYS_DEFAULT,
    availableYears,
    fetchedAt: params.fetchedAt,
    sourceUpdatedAt: params.sourceUpdatedAt,
    dataMode: 'live',
    lastUpdated: params.lastUpdated,
    availableDates: hotAvailableDates,
    bookmarks: existingIndex?.bookmarks ?? [],
    mayorTerms: existingIndex?.mayorTerms ?? DEFAULT_MAYOR_TERMS,
  };

  await writeR2Json(bucket, indexKey, updatedIndex, HOT_INDEX_CACHE);
  written.push(indexKey);
  return written;
}

/**
 * 單次擷取台電 001.json，同時產出 /air 電廠負載率與 /power 全臺 8 大能源別結構
 * 採獨立 try / catch，即使台電逾時或維護亦絕不影響環境部空品管線
 */
async function fetchTaipowerSnapshot(url: string): Promise<{
  snapshot: ParsedTaipowerPowerSnapshot | null;
  sourceUpdatedAt: string | null;
  httpStatus: number | null;
  rawRowCount: number;
}> {
  try {
    const { data: raw, status } = await fetchJsonWithRetry<
      Record<string, unknown> & { aaData?: unknown[] }
    >(url, 2, 12000);
    const rows = Array.isArray(raw?.aaData) ? raw.aaData : [];
    const snapshot = parseTaipowerPowerSnapshot(rows);
    const sourceUpdatedAt = extractTaipowerSourceUpdatedAt(raw);

    console.log(
      `[air-cron][taipower] HTTP ${status}，原始列數=${rows.length}，有效機組列=${snapshot.validUnitRows}，略過小計列=${snapshot.skippedSummaryRows}，全臺總發電=${snapshot.totalGenerationMW} MW，官方時間=${sourceUpdatedAt ?? 'null'}，配對火力電廠數=${Object.keys(snapshot.plantLoads).length}`
    );
    if (rows.length > 0 && snapshot.validUnitRows === 0) {
      console.error(
        `[air-cron][taipower] 收到 ${rows.length} 列但沒有任何一列能解析，台電可能已更改欄位格式，請檢查 normalizeTaipowerRow。`
      );
    }
    return { snapshot, sourceUpdatedAt, httpStatus: status, rawRowCount: rows.length };
  } catch (err) {
    console.error(
      `[air-cron][taipower] 擷取台電 001.json 失敗（不影響環境部空品管線）：${String(err)}`
    );
    return { snapshot: null, sourceUpdatedAt: null, httpStatus: null, rawRowCount: 0 };
  }
}

async function fetchTaipowerReserveSafe(url: string): Promise<TaipowerReserveInfo> {
  try {
    const { data, status } = await fetchJsonWithRetry<unknown>(url, 1, 8000);
    const parsed = parseTaipowerReservePayload(data);
    console.log(
      `[air-cron][power-reserve] HTTP ${status}，備轉容量率=${parsed.reserveMarginPct ?? '推估'}%，總負載=${parsed.totalLoadMW ?? '推估'} MW`
    );
    return parsed;
  } catch (err) {
    console.warn(
      `[air-cron][power-reserve] 擷取台電備轉開放資料逾時或失敗，將改採系統安全推估（不中斷電力寫入）：${String(err)}`
    );
    return { reserveMarginPct: null, totalLoadMW: null };
  }
}

/**
 * 單次逾時保護擷取環境部 v2 附加資料集（共用 MOENV_API_KEY、8 秒 AbortSignal.timeout、獨立 try/catch）。
 */
async function fetchMoenvSupplementalJson(
  apiBase: string,
  datasetId: string,
  apiKey: string,
  queryParams: Record<string, string>,
  timeoutMs = SUPPLEMENTAL_TIMEOUT_MS
): Promise<{ data: unknown | null; status: number | null }> {
  const url = new URL(`${apiBase}/${datasetId}`);
  url.searchParams.set('format', 'json');
  for (const [k, v] of Object.entries(queryParams)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set('api_key', apiKey);
  // 官方範例的 sort 參數以 %20 分隔（publishtime%20desc），URLSearchParams 預設輸出 +
  const requestUrl = url.toString().replace(/\+/g, '%20');
  assertAllowedHttpsUrl(requestUrl);

  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : (() => {
          controller = new AbortController();
          timer = setTimeout(() => controller?.abort(), timeoutMs);
          return controller.signal;
        })();

  try {
    const res = await fetch(requestUrl, {
      signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Chronicle-TW-AirCron/2.0 (+https://chronicle.tw)',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await readJsonResponse<unknown>(res);
    return { data, status: res.status };
  } catch (err) {
    console.warn(
      `[air-cron][moenv-supplemental] 擷取 ${datasetId} 失敗或逾時（已隔離，不影響空品與電力主流程）：${String(err)}`
    );
    return { data: null, status: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * 安全分頁擷取環境部 AQX_P_187（CEMS 1 小時值）：
 * 每頁 limit=1000、最多 5 頁上限、每頁獨立 8 秒逾時保護；若單頁筆數 < 1000 即提早結束。
 */
async function fetchCemsPaginatedSafe(
  apiBase: string,
  apiKey: string
): Promise<{ records: Record<string, unknown>[]; pagesFetched: number }> {
  const allRecords: Record<string, unknown>[] = [];
  let pagesFetched = 0;

  for (let page = 0; page < CEMS_MAX_PAGES; page += 1) {
    const offset = page * CEMS_PAGE_LIMIT;
    const { data } = await fetchMoenvSupplementalJson(
      apiBase,
      'aqx_p_187',
      apiKey,
      { limit: String(CEMS_PAGE_LIMIT), offset: String(offset) },
      SUPPLEMENTAL_TIMEOUT_MS
    );
    if (data === null) break;
    pagesFetched += 1;
    const pageRecords = extractMoenvRecordsShared(data);
    allRecords.push(...pageRecords);
    if (pageRecords.length < CEMS_PAGE_LIMIT) {
      break;
    }
  }

  return { records: allRecords, pagesFetched };
}

/**
 * 每小時排程（15 * * * *）：
 * 以完全獨立的錯誤隔離區塊執行「VOL. 01 空品管線」、「VOL. 02 電力管線」
 * 以及附加「空品成因預報（forecast.json）」與「CEMS 煙囪雙聚合（cems-summary.json）」管線。
 */
export async function runHourlySync(env: Env, scheduledTime: number): Promise<{
  airWrittenKeys: string[];
  powerWrittenKeys: string[];
  supplementalAirWrittenKeys: string[];
}> {
  const airWrittenKeys: string[] = [];
  const powerWrittenKeys: string[] = [];
  const supplementalAirWrittenKeys: string[] = [];

  if (!env.AIR_DATA) {
    console.error('[air-cron][r2] 尚未綁定 AIR_DATA R2 儲存桶，已安全中止此次排程。');
    return { airWrittenKeys, powerWrittenKeys, supplementalAirWrittenKeys };
  }

  const prefix = (env.DATA_PREFIX || 'data').replace(/\/+$/, '');
  const datasetId = env.MOENV_DATASET_ID || 'aqx_p_432';
  const apiBase = (env.MOENV_API_BASE || 'https://data.moenv.gov.tw/api/v2').replace(/\/+$/, '');
  const taipowerUrl = env.TAIPOWER_GENARY_URL || DEFAULT_TAIPOWER_GENARY_URL;
  const taipowerReserveUrl = env.TAIPOWER_RESERVE_URL || DEFAULT_TAIPOWER_RESERVE_URL;
  const fallbackTw = getTaipeiDateParts(new Date(scheduledTime));
  const fetchedAt = new Date(scheduledTime).toISOString();

  // 單次擷取台電 001.json（內部自帶 try / catch，供空品與電力共用）
  const { snapshot: taipowerSnapshot, sourceUpdatedAt: taipowerSourceUpdatedAt } =
    await fetchTaipowerSnapshot(taipowerUrl);
  const plantLoads = taipowerSnapshot?.plantLoads ?? {};

  // ==========================================================================
  // 獨立區塊 A（try / catch）：VOL. 01《島嶼氣息》環境部空品管線
  // ==========================================================================
  try {
    if (!env.MOENV_API_KEY) {
      console.error('[air-cron][moenv] 尚未設定 MOENV_API_KEY Secret，略過空品管線（不影響電力寫入）。');
    } else {
      const moenvUrl = new URL(`${apiBase}/${datasetId}`);
      moenvUrl.searchParams.set('format', 'json');
      moenvUrl.searchParams.set('limit', '1000');
      moenvUrl.searchParams.set('api_key', env.MOENV_API_KEY);

      const { data: payload, status: moenvHttpStatus } = await fetchJsonWithRetry<unknown>(
        moenvUrl.toString(),
        3,
        15000
      );
      const records = extractMoenvRecords(payload);
      const payloadShape = Array.isArray(payload) ? 'top-level-array' : 'records-object';
      console.log(
        `[air-cron][moenv] 擷取 ${datasetId} 成功：HTTP ${moenvHttpStatus}，格式=${payloadShape}，原始筆數=${records.length}`
      );

      if (records.length === 0) {
        console.error(
          `[air-cron][moenv] HTTP ${moenvHttpStatus} 回傳 0 筆測站資料，安全跳過不寫入空品空時段。`
        );
      } else {
        const latestPub = extractLatestMoenvPublishTime(records);
        const dateStr = latestPub.dateStr ?? fallbackTw.dateStr;
        const hourStr = latestPub.hourStr ?? fallbackTw.hourStr;
        const airSourceUpdatedAt = latestPub.sourceUpdatedAt;

        const stations: Record<string, PollutantReading> = {};
        const countyBuckets = new Map<
          string,
          {
            aqi: number[];
            pm25: number[];
            pm10: number[];
            o3: number[];
            no2: number[];
            so2: number[];
            co: number[];
            wind: StationWindSample[];
            ws: number[];
          }
        >();

        for (const r of records) {
          const county = normalizeCountyName(pickMoenvField(r, ['county', 'County']));
          const siteName = String(
            pickMoenvField(r, ['sitename', 'SiteName', 'site_name']) ?? ''
          ).trim();
          if (!county || !siteName) continue;

          const aqi = parseCleanNumber(pickMoenvField(r, ['aqi', 'AQI']), 600);
          const pm25 = parseCleanNumber(pickMoenvField(r, ['pm2.5', 'PM2.5', 'pm25', 'PM25']), 1000);
          const pm10 = parseCleanNumber(pickMoenvField(r, ['pm10', 'PM10']), 2000);
          const o3 = parseCleanNumber(pickMoenvField(r, ['o3', 'O3']), 500);
          const no2 = parseCleanNumber(pickMoenvField(r, ['no2', 'NO2']), 500);
          const so2 = parseCleanNumber(pickMoenvField(r, ['so2', 'SO2']), 500);
          const co = parseCleanNumber(pickMoenvField(r, ['co', 'CO']), 100);
          const wd = parseCleanNumber(
            pickMoenvField(r, ['wind_direc', 'WindDirec', 'windDirec']),
            360
          );
          const ws = parseCleanNumber(
            pickMoenvField(r, ['wind_speed', 'WindSpeed', 'windSpeed']),
            80
          );

          if (aqi === null && pm25 === null && pm10 === null && o3 === null) continue;

          stations[siteName] = {
            aqi: Math.round(aqi ?? 0),
            pm25: roundTo(pm25 ?? 0, 1),
            pm10: Math.round(pm10 ?? 0),
            o3: Math.round(o3 ?? 0),
            no2: roundTo(no2 ?? 0, 1),
            so2: roundTo(so2 ?? 0, 1),
            co: roundTo(co ?? 0, 2),
            wd: Math.round(wd ?? 0),
            ws: roundTo(ws ?? 0, 1),
            ...missingMetrics({ aqi, pm25, pm10, o3, no2, so2, co, wd, ws }),
          };

          if (!countyBuckets.has(county)) {
            countyBuckets.set(county, {
              aqi: [],
              pm25: [],
              pm10: [],
              o3: [],
              no2: [],
              so2: [],
              co: [],
              wind: [],
              ws: [],
            });
          }
          const b = countyBuckets.get(county)!;
          if (aqi !== null) b.aqi.push(aqi);
          if (pm25 !== null) b.pm25.push(pm25);
          if (pm10 !== null) b.pm10.push(pm10);
          if (o3 !== null) b.o3.push(o3);
          if (no2 !== null) b.no2.push(no2);
          if (so2 !== null) b.so2.push(so2);
          if (co !== null) b.co.push(co);
          b.wind.push({ wd, ws });
          if (ws !== null) b.ws.push(ws);
        }

        const counties: Record<string, PollutantReading> = {};
        for (const [county, b] of countyBuckets.entries()) {
          const countyWind = resolveCountyWindDirection(b.wind);
          counties[county] = {
            aqi: avgOrZero(b.aqi, 0),
            pm25: avgOrZero(b.pm25, 1),
            pm10: avgOrZero(b.pm10, 0),
            o3: avgOrZero(b.o3, 0),
            no2: avgOrZero(b.no2, 1),
            so2: avgOrZero(b.so2, 1),
            co: avgOrZero(b.co, 2),
            wd: countyWind.direction ?? 0,
            ws: avgOrZero(b.ws, 1),
            ...missingMetrics({
              aqi: avgOrNull(b.aqi, 0),
              pm25: avgOrNull(b.pm25, 1),
              pm10: avgOrNull(b.pm10, 0),
              o3: avgOrNull(b.o3, 0),
              no2: avgOrNull(b.no2, 1),
              so2: avgOrNull(b.so2, 1),
              co: avgOrNull(b.co, 2),
              // 全縣靜風不是缺值：wd 為 0 且不標記
              wd: countyWind.missing ? null : (countyWind.direction ?? 0),
              ws: avgOrNull(b.ws, 1),
            }),
          };
        }

        if (Object.keys(counties).length < 10) {
          console.warn(
            `[air-cron][moenv] 有效縣市數=${Object.keys(counties).length}（低於安全門檻 10），略過空品寫入以保護既有資料。`
          );
        } else {
          // A-1. 合併寫入 data/daily/YYYY-MM-DD.json
          const dailyKey = `${prefix}/daily/${dateStr}.json`;
          const existingDaily = await readR2Json<DailyAirQualityFile>(env.AIR_DATA, dailyKey);
          const updatedDaily: DailyAirQualityFile = existingDaily
            ? {
                ...existingDaily,
                hours: {
                  ...existingDaily.hours,
                  [hourStr]: {
                    counties,
                    stations,
                    ...(Object.keys(plantLoads).length > 0 ? { plantLoads } : {}),
                  },
                },
              }
            : {
                date: dateStr,
                scenarioTitle: `${dateStr.replace(/-/g, '/')} 即時空品同步紀錄`,
                scenarioNote: '由 Cloudflare Workers 每小時自動同步環境部與台灣電力公司開放資料。',
                hours: {
                  [hourStr]: {
                    counties,
                    stations,
                    ...(Object.keys(plantLoads).length > 0 ? { plantLoads } : {}),
                  },
                },
              };

          await writeR2Json(env.AIR_DATA, dailyKey, updatedDaily, SHORT_CACHE);
          airWrittenKeys.push(dailyKey);
          console.log(`[air-cron][r2] 已寫入 ${dailyKey}（時段=${hourStr}:00）`);

          // A-2. 更新年度冷索引 data/index/YYYY.json 與近 90 天熱索引 data/index.json
          const targetYear = Number(dateStr.slice(0, 4));
          const syncedIndexKeys = await syncTieredAirIndex(env.AIR_DATA, prefix, {
            targetYear,
            currentTaipeiYear: fallbackTw.year,
            referenceDate: dateStr,
            addedDates: { [dateStr]: [hourStr] },
            lastUpdated: `${dateStr}T${hourStr}:00:00+08:00`,
            fetchedAt,
            sourceUpdatedAt: airSourceUpdatedAt,
          });
          airWrittenKeys.push(...syncedIndexKeys);
          console.log(
            `[air-cron][r2] 已寫入分層索引 [${syncedIndexKeys.join(', ')}]（dataMode=live，sourceUpdatedAt=${airSourceUpdatedAt ?? 'null'}）`
          );

          // A-3. 若有台電火力電廠負載率，同步更新 factors/sources_and_plants.json
          if (Object.keys(plantLoads).length > 0) {
            try {
              const factorsKey = `${prefix}/factors/sources_and_plants.json`;
              const existingFactors = await readR2Json<SourcesAndPlantsFile>(
                env.AIR_DATA,
                factorsKey
              );
              if (existingFactors && Array.isArray(existingFactors.powerPlants)) {
                const refreshed: SourcesAndPlantsFile = {
                  ...existingFactors,
                  powerPlants: existingFactors.powerPlants.map((plant) => ({
                    ...plant,
                    defaultLoadPct: plantLoads[plant.id] ?? plant.defaultLoadPct,
                  })),
                };
                await writeR2Json(env.AIR_DATA, factorsKey, refreshed, SHORT_CACHE);
                airWrittenKeys.push(factorsKey);
                console.log(`[air-cron][r2] 已寫入 ${factorsKey}（已更新電廠負載率）`);
              }
            } catch (err) {
              console.error(
                `[air-cron][r2] 更新 factors/sources_and_plants.json 失敗（不影響空品日檔）：${String(err)}`
              );
            }
          }
        }
      }
    }
  } catch (err) {
    console.error(
      `[air-cron][moenv] 空品管線執行失敗（已隔離，不影響電力管線繼續寫入）：${String(err)}`
    );
  }

  // ==========================================================================
  // 獨立區塊 B（try / catch）：VOL. 02《島嶼電流》即時電力與日夜鴨子曲線管線
  // ==========================================================================
  try {
    if (!taipowerSnapshot || taipowerSnapshot.totalGenerationMW <= 0) {
      console.warn(
        '[air-cron][power] 此次未取得有效台電發電總量，略過寫入 data/power/* 以保護既有檔案。'
      );
    } else {
      const reserveInfo = await fetchTaipowerReserveSafe(taipowerReserveUrl);
      const powerDateStr = fallbackTw.dateStr;
      const powerHourStr = fallbackTw.hourStr;

      // B-1. 寫入 data/power/live.json（dataMode: "live"，附雙時間戳記與 SWR 快取）
      const liveKey = `${prefix}/power/live.json`;
      const livePayload = buildPowerLivePayload(
        taipowerSnapshot,
        powerDateStr,
        powerHourStr,
        reserveInfo,
        {
          fetchedAt,
          sourceUpdatedAt: taipowerSourceUpdatedAt,
        }
      );
      await writeR2Json(env.AIR_DATA, liveKey, livePayload, HOT_INDEX_CACHE);
      powerWrittenKeys.push(liveKey);
      console.log(
        `[air-cron][r2] 已寫入 ${liveKey}（dataMode=live，總發電=${livePayload.totalGenerationMW} MW，備轉=${livePayload.reserveMarginPct}%（${livePayload.reserveMarginSource}），sourceUpdatedAt=${taipowerSourceUpdatedAt ?? 'null'}）`
      );

      // B-2. 讀取並逐時合併寫入 data/power/daily/YYYY-MM-DD.json
      const powerDailyKey = `${prefix}/power/daily/${powerDateStr}.json`;
      const existingPowerDaily = await readR2Json<PowerDailyFile>(env.AIR_DATA, powerDailyKey);
      if (existingPowerDaily && existingPowerDaily.dataMode !== 'live') {
        console.error(
          `[air-cron][power] 既有日檔 ${powerDailyKey} 為 ${existingPowerDaily.dataMode} 模式，拒絕混源合併改標為 live，略過 B-2 與 B-3。`
        );
      } else {
        const hasPlantReadings = Object.keys(taipowerSnapshot.plantReadings).length > 0;
        const hourRecord: PowerHourlyRecord = {
          hour: powerHourStr,
          totalLoadMW: livePayload.totalLoadMW,
          reserveMarginPct: livePayload.reserveMarginPct,
          reserveMarginSource: livePayload.reserveMarginSource,
          gasMW: taipowerSnapshot.categoriesMW.gas,
          coalMW: taipowerSnapshot.categoriesMW.coal,
          solarMW: taipowerSnapshot.categoriesMW.solar,
          windMW: taipowerSnapshot.categoriesMW.wind,
          hydroPumpedMW: taipowerSnapshot.categoriesMW.hydro_pumped,
          nuclearMW: taipowerSnapshot.categoriesMW.nuclear,
          cogenMW: taipowerSnapshot.categoriesMW.cogen,
          storageMW: taipowerSnapshot.categoriesMW.storage,
          pumpedMode: taipowerSnapshot.pumpedMode,
          totalInstalledMW: taipowerSnapshot.totalInstalledMW,
          ...(hasPlantReadings ? { plants: taipowerSnapshot.plantReadings } : {}),
        };

        const mergedPowerDaily = mergePowerDailyHour(existingPowerDaily, powerDateStr, hourRecord);
        await writeR2Json(env.AIR_DATA, powerDailyKey, mergedPowerDaily, SHORT_CACHE);
        powerWrittenKeys.push(powerDailyKey);
        console.log(
          `[air-cron][r2] 已寫入 ${powerDailyKey}（時段=${powerHourStr}:00，累積時段數=${mergedPowerDaily.hours.length}）`
        );

        // B-3. 更新電力日彙整月檔與歷史索引（獨立 try/catch，失敗不影響 B-1 / B-2）
        try {
          const powerMonth = powerDateStr.slice(0, 7);
          const dayAgg = summarizePowerDailyForAggregate(
            mergedPowerDaily,
            taipowerSnapshot.totalInstalledMW
          );

          const monthlyAggKey = `${prefix}/power/aggregates/daily/${powerMonth}.json`;
          const existingMonthlyAggRes = await readR2JsonStrict(
            env.AIR_DATA,
            monthlyAggKey,
            (v): v is PowerMonthlyDailyAggregateFile => isValidPowerMonthlyAggregateFile(v, powerMonth)
          );
          const existingMonthData =
            existingMonthlyAggRes.status === 'ok' && existingMonthlyAggRes.data.dataMode === 'live'
              ? existingMonthlyAggRes.data
              : null;
          // 保留既有更完整的單廠實測紀錄（防止缺 plants 或較少 validHours 覆蓋）
          const safeDayAgg = mergeDayAggregatePreservingPlants(
            existingMonthData?.days?.[powerDateStr],
            dayAgg
          );

          if (existingMonthlyAggRes.status === 'corrupt') {
            console.error(
              `[air-cron][power] 既有月彙整 ${monthlyAggKey} 解析失敗，略過覆寫以保護歷史資料：${String(existingMonthlyAggRes.error)}`
            );
          } else if (
            existingMonthlyAggRes.status === 'ok' &&
            existingMonthlyAggRes.data.dataMode !== 'live'
          ) {
            console.error(
              `[air-cron][power] 既有月彙整 ${monthlyAggKey} 為 ${existingMonthlyAggRes.data.dataMode} 模式，拒絕混源覆寫為 live。`
            );
          } else {
            const mergedMonthlyAgg = mergePowerMonthlyAggregate(existingMonthData, {
              month: powerMonth,
              dateStr: powerDateStr,
              dayAgg: safeDayAgg,
              updatedAt: fetchedAt,
              dataMode: 'live',
            });
            await writeR2Json(env.AIR_DATA, monthlyAggKey, mergedMonthlyAgg, HOT_INDEX_CACHE);
            powerWrittenKeys.push(monthlyAggKey);
          }

          const powerIndexKey = `${prefix}/power/index.json`;
          const existingPowerIndexRes = await readR2JsonStrict(
            env.AIR_DATA,
            powerIndexKey,
            isValidPowerHistoryIndexFile
          );
          if (existingPowerIndexRes.status === 'corrupt') {
            console.error(
              `[air-cron][power] 既有電力索引 ${powerIndexKey} 解析失敗，略過覆寫以保護索引資料：${String(existingPowerIndexRes.error)}`
            );
          } else if (
            existingPowerIndexRes.status === 'ok' &&
            existingPowerIndexRes.data.dataMode !== 'live'
          ) {
            console.error(
              `[air-cron][power] 既有電力索引 ${powerIndexKey} 為 ${existingPowerIndexRes.data.dataMode} 模式，拒絕混源覆寫為 live。`
            );
          } else {
            const mergedPowerIndex = mergePowerHistoryIndex(
              existingPowerIndexRes.status === 'ok' ? existingPowerIndexRes.data : null,
              {
                dateStr: powerDateStr,
                month: powerMonth,
                lastUpdated: livePayload.lastUpdated,
                fetchedAt,
                sourceUpdatedAt: taipowerSourceUpdatedAt,
                dayAgg: safeDayAgg,
                dataMode: 'live',
              }
            );
            await writeR2Json(env.AIR_DATA, powerIndexKey, mergedPowerIndex, HOT_INDEX_CACHE);
            powerWrittenKeys.push(powerIndexKey);
          }

          console.log(
            `[air-cron][r2] 電力月彙整／索引步驟完成（直讀電廠數=${Object.keys(taipowerSnapshot.plantReadings).length}）`
          );
        } catch (aggErr) {
          console.error(
            `[air-cron][power] 電力月彙整／索引更新失敗（已隔離，不影響 live 與 daily 寫入）：${String(aggErr)}`
          );
        }
      }
    }
  } catch (err) {
    console.error(
      `[air-cron][power] 電力管線執行失敗（已隔離，不影響空品資料寫入）：${String(err)}`
    );
  }

  // ==========================================================================
  // 獨立區塊 C（try / catch）：環境部空品成因預報（AQF_P_01 ＋ SANDST_P_01）
  // ==========================================================================
  if (env.MOENV_API_KEY) {
    try {
      const [aqfRes, sandstormRes] = await Promise.all([
        // 資料集保留多次發布，須指定最新優先，否則 1000 筆上限可能只拿到舊預報
        fetchMoenvSupplementalJson(apiBase, 'aqf_p_01', env.MOENV_API_KEY, {
          limit: '1000',
          sort: 'publishtime desc',
        }),
        fetchMoenvSupplementalJson(apiBase, 'sandst_p_01', env.MOENV_API_KEY, {
          limit: '200',
          sort: 'publishtime desc',
        }),
      ]);

      const forecastBundle = buildAirForecastPayload({
        aqfPayload: aqfRes.data ?? [],
        sandstormPayload: sandstormRes.data ?? [],
        fetchedAt,
        nowMs: scheduledTime,
        dataMode: 'live',
      });

      if (forecastBundle.hasAnyData) {
        const { hasAnyData: _discard, ...forecastPayload } = forecastBundle;
        void _discard;
        const forecastKey = `${prefix}/air/forecast.json`;
        await writeR2Json(env.AIR_DATA, forecastKey, forecastPayload, FORECAST_CACHE);
        supplementalAirWrittenKeys.push(forecastKey);
        console.log(
          `[air-cron][r2] 已寫入 ${forecastKey}（涵蓋日期=${Object.keys(forecastPayload.contentByDate ?? {}).length}，沙塵啟用=${forecastPayload.sandstorm.active}，sourceUpdatedAt=${forecastPayload.sourceUpdatedAt ?? 'null'}）`
        );
      } else {
        console.warn('[air-cron][forecast] AQF_P_01 與 SANDST_P_01 均無有效資料，略過寫入以保護既有 R2 檔案。');
      }
    } catch (err) {
      console.error(
        `[air-cron][forecast] 空品預報管線執行失敗（已隔離，不影響主空品與電力寫入）：${String(err)}`
      );
    }

    // ==========================================================================
    // 獨立區塊 D（try / catch）：CEMS 煙囪與廢氣燃燒塔雙聚合（AQX_P_187 ＋ AQX_P_493）
    // ==========================================================================
    try {
      const [cemsRes, flareRes] = await Promise.all([
        fetchCemsPaginatedSafe(apiBase, env.MOENV_API_KEY),
        fetchMoenvSupplementalJson(apiBase, 'aqx_p_493', env.MOENV_API_KEY, { limit: '1000' }),
      ]);

      const cemsSummary = aggregateCemsSummary({
        cemsPayload: cemsRes.records,
        flarePayload: flareRes.data ?? [],
        fetchedAt,
        dataMode: 'live',
      });

      if (cemsSummary.sourceUpdatedAt !== null) {
        const cemsKey = `${prefix}/air/cems-summary.json`;
        await writeR2Json(env.AIR_DATA, cemsKey, cemsSummary, CEMS_SUMMARY_CACHE);
        supplementalAirWrittenKeys.push(cemsKey);
        console.log(
          `[air-cron][r2] 已寫入 ${cemsKey}（分頁=${cemsRes.pagesFetched}，原始筆數=${cemsRes.records.length}，運轉煙囪=${cemsSummary.totalOperatingStacks}，超標=${cemsSummary.totalExceededCount}，接近上限=${cemsSummary.totalNearLimitCount}）`
        );
      } else {
        console.warn('[air-cron][cems] AQX_P_187 與 AQX_P_493 均無有效最新小時資料，略過寫入以保護既有 R2 檔案。');
      }
    } catch (err) {
      console.error(
        `[air-cron][cems] CEMS 聚合管線執行失敗（已隔離，不影響主空品與電力寫入）：${String(err)}`
      );
    }
  }

  console.log(
    `[air-cron] 排程結束：排程時間=${fallbackTw.dateStr} ${fallbackTw.hourStr}:00，空品寫入=[${airWrittenKeys.join(', ')}]，電力寫入=[${powerWrittenKeys.join(', ')}]，附加空品寫入=[${supplementalAirWrittenKeys.join(', ')}]`
  );

  return { airWrittenKeys, powerWrittenKeys, supplementalAirWrittenKeys };
}

const STATION_DAY_METRICS = ['pm25', 'pm10', 'o3', 'no2', 'so2', 'co'] as const;

/** 舊日檔沒有 missing 清單，缺值以 0 儲存，故 0 一律視為缺值 */
function readObservedValue(
  reading: PollutantReading | undefined,
  metric: (typeof STATION_DAY_METRICS)[number]
): number | null {
  if (!reading || reading.missing?.includes(metric)) return null;
  return reading[metric] > 0 ? reading[metric] : null;
}

/** 將單日逐時檔換算成測站日統計；規則與歷史匯入共用，之後才能和歷年資料合併計算 */
function buildStationDays(daily: DailyAirQualityFile): StationDay[] {
  const readingsByStation = new Map<string, (PollutantReading | undefined)[]>();
  for (const [hour, snapshot] of Object.entries(daily.hours)) {
    for (const [name, reading] of Object.entries(snapshot.stations ?? {})) {
      const station = normalizeStationName(name);
      if (!HISTORY_STATIONS.has(station)) continue;
      const hours = readingsByStation.get(station) ?? Array.from({ length: 24 }, () => undefined);
      hours[Number(hour)] = reading;
      readingsByStation.set(station, hours);
    }
  }
  return [...readingsByStation].map(([station, hours]) => {
    const valuesOf = (metric: (typeof STATION_DAY_METRICS)[number]) =>
      hours.map((reading) => readObservedValue(reading, metric));
    return {
      station,
      date: daily.date,
      ...summarizeStationDay({
        pm25: valuesOf('pm25'),
        pm10: valuesOf('pm10'),
        o3: valuesOf('o3'),
        no2: valuesOf('no2'),
        so2: valuesOf('so2'),
        co: valuesOf('co'),
      }),
    };
  });
}

/**
 * 每月 1 日排程（30 1 1 * *，臺灣時間 09:30）：
 * 讀取上個月所有 daily/*.json，存成一份測站日統計，並將日檔套用長快取（max-age=604800）。
 *
 * 任期與年度彙整不在這裡更新：單月資料無法正確併入多年平均，
 * 一律由 scripts/import-moenv-history.mjs 合併歷年資料後重新計算。
 */
export async function runMonthlyRollup(env: Env, scheduledTime: number): Promise<void> {
  const prefix = (env.DATA_PREFIX || 'data').replace(/\/+$/, '');
  const nowTw = getTaipeiDateParts(new Date(scheduledTime));
  const fetchedAt = new Date(scheduledTime).toISOString();

  const prevYear = nowTw.month === 1 ? nowTw.year - 1 : nowTw.year;
  const prevMonth = nowTw.month === 1 ? 12 : nowTw.month - 1;
  const prevMonthPrefix = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
  // 區塊 A：空品上月測站日統計與長快取升級（與電力月結獨立隔離）
  try {
    const listPrefix = `${prefix}/daily/${prevMonthPrefix}-`;
    const listed = await env.AIR_DATA.list({ prefix: listPrefix, limit: 100 });
    if (listed.objects.length === 0) {
      console.log(`[air-cron] 上月（${prevMonthPrefix}）尚無 daily 資料，略過空品月度彙整。`);
    } else {
      const rolledUpDates: Record<string, string[]> = {};
      const stationDays: StationDay[] = [];

      for (const obj of listed.objects) {
        const daily = await readR2Json<DailyAirQualityFile>(env.AIR_DATA, obj.key);
        if (!daily?.date || !daily.hours) continue;
        rolledUpDates[daily.date] = Object.keys(daily.hours);
        stationDays.push(...buildStationDays(daily));
        await writeR2Json(env.AIR_DATA, obj.key, daily, ARCHIVE_CACHE);
      }

      // 整月覆寫，重跑結果相同
      const stationDaysFile: StationDaysFile = { month: prevMonthPrefix, stationDays };
      await writeR2Json(
        env.AIR_DATA,
        `${prefix}/aggregates/station_days/${prevMonthPrefix}.json`,
        stationDaysFile,
        AGGREGATE_CACHE
      );

      // 同步上月所屬年度冷索引與熱索引（確保跨年 1 月 1 日將前一年完整收斂為 86400s 長快取）
      if (Object.keys(rolledUpDates).length > 0) {
        const existingIndex = await readR2Json<DataIndexFile>(env.AIR_DATA, `${prefix}/index.json`);
        await syncTieredAirIndex(env.AIR_DATA, prefix, {
          targetYear: prevYear,
          currentTaipeiYear: nowTw.year,
          referenceDate: nowTw.dateStr,
          addedDates: rolledUpDates,
          lastUpdated: existingIndex?.lastUpdated ?? `${nowTw.dateStr}T${nowTw.hourStr}:00:00+08:00`,
          fetchedAt,
          sourceUpdatedAt: existingIndex?.sourceUpdatedAt ?? null,
        });
      }

      console.log(
        `[air-cron] 已完成 ${prevMonthPrefix} 空品月度彙整（${listed.objects.length} 個日檔升級長快取並同步年度冷索引）。`
      );
    }
  } catch (err) {
    console.error(`[air-cron][moenv] 空品月度彙整失敗（已隔離，不影響電力月結）：${String(err)}`);
  }

  // 區塊 B：電力上月日檔長快取升級、月彙整重算與索引同步（獨立隔離）
  try {
    const powerListPrefix = `${prefix}/power/daily/${prevMonthPrefix}-`;
    const powerListed = await listAllR2Objects(env.AIR_DATA, powerListPrefix);
    if (powerListed.incomplete) {
      console.error(
        `[air-cron][power] 上月（${prevMonthPrefix}）R2 分頁未完整列出（達上限或缺少 cursor），中止電力月結封存以保護既有歷史。`
      );
    } else if (powerListed.objects.length === 0) {
      console.log(`[air-cron] 上月（${prevMonthPrefix}）尚無 power/daily 資料，略過電力月度彙整。`);
    } else {
      const powerIndexKey = `${prefix}/power/index.json`;
      const existingPowerIndexRes = await readR2JsonStrict(
        env.AIR_DATA,
        powerIndexKey,
        isValidPowerHistoryIndexFile
      );
      const monthlyAggKey = `${prefix}/power/aggregates/daily/${prevMonthPrefix}.json`;
      const existingMonthlyAggRes = await readR2JsonStrict(
        env.AIR_DATA,
        monthlyAggKey,
        (v): v is PowerMonthlyDailyAggregateFile =>
          isValidPowerMonthlyAggregateFile(v, prevMonthPrefix)
      );

      const indexSeedConflict =
        existingPowerIndexRes.status === 'ok' && existingPowerIndexRes.data.dataMode !== 'live';
      const monthlySeedConflict =
        existingMonthlyAggRes.status === 'ok' && existingMonthlyAggRes.data.dataMode !== 'live';
      const skipMonthlyWrite = existingMonthlyAggRes.status === 'corrupt' || monthlySeedConflict;
      const skipIndexWrite = existingPowerIndexRes.status === 'corrupt' || indexSeedConflict;

      if (existingPowerIndexRes.status === 'corrupt') {
        console.error(
          `[air-cron][power] 月結時既有電力索引 ${powerIndexKey} 解析失敗，將略過覆寫索引：${String(existingPowerIndexRes.error)}`
        );
      } else if (indexSeedConflict) {
        console.error(
          `[air-cron][power] 月結時既有電力索引 ${powerIndexKey} 為 ${existingPowerIndexRes.data.dataMode} 模式，拒絕混源覆寫為 live。`
        );
      }
      if (existingMonthlyAggRes.status === 'corrupt') {
        console.error(
          `[air-cron][power] 月結時既有月彙整 ${monthlyAggKey} 解析失敗，將略過覆寫月彙整：${String(existingMonthlyAggRes.error)}`
        );
      } else if (monthlySeedConflict) {
        console.error(
          `[air-cron][power] 月結時既有月彙整 ${monthlyAggKey} 為 ${existingMonthlyAggRes.data.dataMode} 模式，拒絕混源覆寫為 live。`
        );
      }

      let mergedMonthlyAgg: PowerMonthlyDailyAggregateFile | null =
        !skipMonthlyWrite && existingMonthlyAggRes.status === 'ok'
          ? existingMonthlyAggRes.data
          : null;
      let nextPowerIndex: PowerHistoryIndexFile | null =
        !skipIndexWrite && existingPowerIndexRes.status === 'ok'
          ? existingPowerIndexRes.data
          : null;
      const rollupLastUpdated = `${nowTw.dateStr}T${nowTw.hourStr}:00:00+08:00`;
      const effectiveLastUpdated = pickLaterIsoTimestamp(
        nextPowerIndex?.lastUpdated,
        rollupLastUpdated
      );
      let archivedCount = 0;

      for (const obj of powerListed.objects) {
        const daily = await readR2Json<PowerDailyFile>(env.AIR_DATA, obj.key);
        if (
          !daily ||
          daily.dataMode !== 'live' ||
          !daily.date?.startsWith(`${prevMonthPrefix}-`) ||
          !Array.isArray(daily.hours) ||
          daily.hours.length === 0
        ) {
          continue;
        }
        const dayAgg: Record<string, PowerDailyPlantAggregate> =
          summarizePowerDailyForAggregate(daily);
        if (Object.keys(dayAgg).length === 0) continue;

        const safeDayAgg = mergeDayAggregatePreservingPlants(
          mergedMonthlyAgg?.days?.[daily.date],
          dayAgg
        );

        await writeR2Json(env.AIR_DATA, obj.key, daily, ARCHIVE_CACHE);
        archivedCount += 1;

        if (!skipMonthlyWrite) {
          mergedMonthlyAgg = mergePowerMonthlyAggregate(mergedMonthlyAgg, {
            month: prevMonthPrefix,
            dateStr: daily.date,
            dayAgg: safeDayAgg,
            updatedAt: fetchedAt,
            dataMode: 'live',
          });
        }
        if (!skipIndexWrite) {
          nextPowerIndex = mergePowerHistoryIndex(nextPowerIndex, {
            dateStr: daily.date,
            month: prevMonthPrefix,
            lastUpdated: effectiveLastUpdated,
            fetchedAt,
            sourceUpdatedAt: nextPowerIndex?.sourceUpdatedAt ?? null,
            dayAgg: safeDayAgg,
            dataMode: 'live',
          });
        }
      }

      if (!skipMonthlyWrite && mergedMonthlyAgg) {
        await writeR2Json(
          env.AIR_DATA,
          monthlyAggKey,
          mergedMonthlyAgg,
          HISTORICAL_YEAR_INDEX_CACHE
        );
      }
      if (!skipIndexWrite && nextPowerIndex) {
        await writeR2Json(env.AIR_DATA, powerIndexKey, nextPowerIndex, HOT_INDEX_CACHE);
      }
      console.log(
        `[air-cron] 已完成 ${prevMonthPrefix} 電力月度彙整（${archivedCount} 個日檔升級長快取並封存月彙整）。`
      );
    }
  } catch (err) {
    console.error(`[air-cron][power] 電力月度彙整失敗（已隔離，不影響空品月結）：${String(err)}`);
  }
}

const workerHandler: ExportedHandler<Env> = {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (controller.cron === '30 1 1 * *') {
      ctx.waitUntil(runMonthlyRollup(env, controller.scheduledTime));
      return;
    }
    ctx.waitUntil(runHourlySync(env, controller.scheduledTime));
  },

  async fetch(_request: Request, env: Env): Promise<Response> {
    // 安全唯讀健康檢查端點：僅回傳布林狀態與排程清單，絕不外洩任何金鑰內容
    return new Response(
      JSON.stringify({
        service: 'chronicle-tw-air-cron',
        status: 'ok',
        hasApiKey: Boolean(env.MOENV_API_KEY),
        hasR2: Boolean(env.AIR_DATA),
        pipelines: ['air-hourly', 'power-hourly', 'air-monthly-rollup', 'power-monthly-rollup'],
        crons: ['15 * * * *', '30 1 1 * *'],
      }),
      {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        },
      }
    );
  },
};

export default workerHandler;
