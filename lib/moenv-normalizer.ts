/**
 * 環境部 v2 OpenData 容錯正規化與雙聚合模組（零環境相依、純函式）
 * 支援四支資料集：AQF_P_01、SANDST_P_01、AQX_P_187、AQX_P_493。
 *
 * 設計原則：
 * 1. 同時相容頂層陣列 `[...]` 與 `{ records: [...] }` 格式
 * 2. 鍵名一律小寫正規化＋雙別名讀取（如 epb ?? epb_county、m_val ?? m_value、polno ?? pol_no 等）
 * 3. 相容 AQF_P_01 2026/11/10 新增之 TimePeriod（全日／上午／下午）與 4 日預報
 * 4. 所有時間字串嚴格透過 parseTaipeiTimeToIso（+08:00）換算為 UTC ISO
 */

import {
  ALL_TAIWAN_COUNTIES,
  COUNTY_TO_MOENV_AREA,
  MOENV_AIR_AREAS,
  normalizeMoenvAreaName,
  normalizeTaiwanCounty,
  type MoenvAirAreaName,
} from './air-area-map';
import { splitForecastContentByDate, toTaipeiDate } from './forecast-dates';
import { formatTaipeiDisplayTime, parseTaipeiTimeToIso } from './freshness';
import { parseAreaMentions } from './regional-attribution';
import {
  classifyCemsIndustry,
  matchCemsRecordToPlant,
  type CemsIndustryCategory,
} from './power-plant-cems-map';

export interface AirForecastDayEntry {
  area: MoenvAirAreaName;
  forecastDate: string; // YYYY-MM-DD
  timePeriod: string; // 全日 | 上午 | 下午
  aqi: number | null;
  majorPollutant: string;
  minorPollutant: string;
  minorPollutantAqi: number | null;
}

export interface SandstormNotice {
  active: boolean;
  publishTime: string | null;
  title: string;
  content: string;
  /** 公告肯定句點名的空品區（依標準順序）；未生效時為空陣列 */
  areas: string[];
}

export interface AirForecastFile {
  schemaVersion: string;
  dataMode: 'seed' | 'live';
  fetchedAt: string;
  sourceUpdatedAt: string | null;
  content: string;
  /** 原文依日期拆分（YYYY-MM-DD → 當日敘述）。舊檔沒有此欄位，由歸因引擎即時拆分。 */
  contentByDate?: Record<string, string>;
  areas: Record<MoenvAirAreaName, AirForecastDayEntry[]>;
  sandstorm: SandstormNotice;
  sourceAttribution: string;
}

export type CemsStatusLevel = 'normal' | 'near_limit' | 'exceeded';

export interface CemsAnomalyItem {
  cno: string;
  abbr: string;
  county: string;
  polNo: string;
  itemDesc: string;
  value: number;
  std: number | null;
  unit: string;
  ratio: number | null;
  status: 'near_limit' | 'exceeded';
  statusDesc: string;
  industry: CemsIndustryCategory;
  plantId?: string;
}

export interface FlareSummaryItem {
  cno: string;
  abbr: string;
  county: string;
  polNo: string;
  status: 'active' | 'abnormal';
  statusDesc: string;
  flowRate?: number | null;
  temp?: number | null;
}

export interface CountyCemsSummary {
  county: string;
  operatingStacks: {
    power: number;
    industry: number;
    incinerator: number;
    total: number;
  };
  exceededCount: number;
  exceededItems: CemsAnomalyItem[];
  nearLimitCount: number;
  nearLimitItems: CemsAnomalyItem[];
  flareActiveCount: number;
  flareAbnormalCount: number;
  flareItems: FlareSummaryItem[];
}

export interface PlantCemsPollutantPeak {
  maxValue: number;
  std: number | null;
  unit: string;
  ratio: number | null;
  polNo: string;
}

export interface PlantCemsSummary {
  plantId: string;
  powerFacilityId?: string;
  name: string;
  shortName: string;
  county: string;
  operatingStacks: number;
  status: CemsStatusLevel;
  pollutants: {
    so2?: PlantCemsPollutantPeak;
    nox?: PlantCemsPollutantPeak;
    opacity?: PlantCemsPollutantPeak;
  };
  exceededCount: number;
  nearLimitCount: number;
  anomalies: CemsAnomalyItem[];
}

export interface CemsSummaryFile {
  schemaVersion: string;
  dataMode: 'seed' | 'live';
  fetchedAt: string;
  sourceUpdatedAt: string | null;
  latestDataHour: string | null;
  totalOperatingStacks: number;
  totalExceededCount: number;
  totalNearLimitCount: number;
  byCounty: Record<string, CountyCemsSummary>;
  byPlant: Record<string, PlantCemsSummary>;
  sourceAttribution: string;
  disclaimer: string;
}

export const CEMS_SUMMARY_SCHEMA_VERSION = '1.1';

export const CEMS_STANDARD_DISCLAIMER =
  '本監測摘要係依環境部固定污染源連續自動監測（CEMS）公開小時值彙整，僅反映煙道當下即時連線數值；法規超標認定仍須依主管機關排除起停爐、設備校正與法定豁免時數後之正式查核公告為準。';

export const FORECAST_SOURCE_ATTRIBUTION =
  '環境部大氣環境司「空氣品質預報（AQF_P_01）」與「沙塵預報（SANDST_P_01）」（依政府資料開放授權條款 OGDL 1.0）';

export const CEMS_SOURCE_ATTRIBUTION =
  '環境部「固定污染源連續自動監測設施即時監測資料（AQX_P_187）」與「廢氣燃燒塔監測資料（AQX_P_493）」（依政府資料開放授權條款 OGDL 1.0）';

const INVALID_NUM_RE = /^(?:#|\*|x|X|-|--|NR|ND|N\/A|NA|null|NaN|-999|-99)$/i;
/** 與最新發布時間相差在此範圍內者視為同一次發布 */
const SAME_ISSUE_TOLERANCE_MS = 60 * 60 * 1000;
const SANDSTORM_ACTIVE_WINDOW_MS = 48 * 60 * 60 * 1000;
const CEMS_LATEST_HOUR_TOLERANCE_MS = 59 * 60 * 1000;

const NON_OPERATING_DESC_RE =
  /停爐|停機|停車(?:[（(]爐[)）])?期間|起火(?:[（(]爐[)）])?期間|歲(?:[（(]檢[)）])?修|校正|零點|全幅|故障|維修|保養|無效|斷線|停止運轉|暫停|檢測中|起爐|停工|未運轉/;
const NON_OPERATING_CODE2 = new Set(['20', '30', '31', '32', '33', '40', '50', '90', '91', '92', '99']);
const NEGATED_EXCEEDED_DESC_RE =
  /(?:未|無|非|並未|尚未|並沒有|並無)(?:超過?(?:排放)?標準(?:限值)?|超標|逾標|逾限)/;
const NEGATED_EXCEEDED_DESC_GLOBAL_RE =
  /(?:未|無|非|並未|尚未|並沒有|並無)(?:超過?(?:排放)?標準(?:限值)?|超標|逾標|逾限)/g;
const POSITIVE_EXCEEDED_DESC_RE = /(?:超過?(?:排放)?標準|超標|逾標|逾限)/;
const FLARE_CLAUSE_SPLIT_RE =
  /[，,；;。！!（）()\n]+|(?:但是?|惟|卻|不過|然而|而且|並且|同時|並|且)/;
const FLARE_CLAUSE_NEGATION_RE =
  /(?:尚未|未曾|沒有|未有|未見|停止|暫停|停用|未(?!知|明)|無|沒|非(?=(?:異常|超標|逾標|黑煙|警報|緊急|啟用|排放|燃燒|正常使用))|不(?!(?:斷|時|停|間斷|定期|止|可避免|免|禁|乏|穩定|正常)))/;
const POSITIVE_FLARE_ABNORMAL_RE = /異常|超標|逾標|黑煙|警報|緊急/;
const POSITIVE_FLARE_ACTIVE_RE = /啟用|排放|燃燒中|正常使用/;
const FLARE_FLOW_ITEM_RE = /流[量率]|風量|flow/i;
const FLARE_FLOW_RATE_UNIT_RE =
  /^(?:(?:n?m[3³]|scm|l)\s*\/\s*(?:hr?|min|sec|s|d)|cmh|scmh|lpm|scfm|cfm)$/i;
const FLARE_FLOW_VOLUME_UNIT_RE = /^(?:n?m[3³]|scm|l)$/i;
const FLARE_TEMP_ITEM_RE = /溫度|temp/i;
const FLARE_TEMP_UNIT_RE = /^(?:℃|℉|°\s*[cf]|deg\.?\s*[cf])$/i;
const FLARE_NON_FLOW_ITEM_RE =
  /熱值|濃度|硫|體積|壓力|壓差|濕度|水分|含氧|氧氣|比例|比率|時間|累計|累積/i;

/**
 * 嚴格互斥分流 AQX_P_493 通用 M_Value 所屬測項類型（單位優先、白名單放行）：
 * 確保同一個 M_Value 絕不會同時寫入 flowRate 與 temp，且非流量單位（如 ℃、kcal/Nm3、ppm、%）
 * 或純體積單位（無明確流率測項之 Nm3）絕不誤觸發 flowRate > 0。
 */
function classifyFlareMetricKind(
  itemDesc: string,
  itemCode: string,
  unit: string
): 'temp' | 'flow' | 'other' | 'legacy' {
  const u = unit.trim();
  const desc = `${itemDesc} ${itemCode}`.trim();
  if (!desc && !u) return 'legacy';
  if (u) {
    if (FLARE_TEMP_UNIT_RE.test(u)) return 'temp';
    if (FLARE_FLOW_RATE_UNIT_RE.test(u)) {
      return !FLARE_TEMP_ITEM_RE.test(desc) && !FLARE_NON_FLOW_ITEM_RE.test(desc)
        ? 'flow'
        : 'other';
    }
    if (FLARE_FLOW_VOLUME_UNIT_RE.test(u)) {
      return FLARE_FLOW_ITEM_RE.test(desc) &&
        !FLARE_TEMP_ITEM_RE.test(desc) &&
        !FLARE_NON_FLOW_ITEM_RE.test(desc)
        ? 'flow'
        : 'other';
    }
    // 任何未列入流率／體積／溫度白名單的非空單位（如 kcal/Nm3、mg/Nm3、ppm、%、kPa）一律歸為 other
    return 'other';
  }
  if (FLARE_TEMP_ITEM_RE.test(desc)) return 'temp';
  if (FLARE_NON_FLOW_ITEM_RE.test(desc)) return 'other';
  if (FLARE_FLOW_ITEM_RE.test(desc)) return 'flow';
  return 'other';
}
const AUXILIARY_CEMS_ITEM_RE =
  /(?:氧氣|含氧率|(?<![A-Z0-9])O2(?![A-Z0-9])|溫度|排放流率|排氣流率|流率|濕度|含水量|水分|壓差|靜壓)/i;

/**
 * 依標點與轉折詞切分子句，並僅保留各子句中第一個否定詞之前的肯定區段。
 * 契約邊界：針對環境部 AQX_P_493 短狀態字串採「子句切分＋否定優先」保守規則
 * （排除高頻肯定副詞如不斷／不時／不停／不間斷／不定期／不穩定／不正常），並非通用自然語言剖析器。
 */
function extractAffirmativeFlareClauses(desc: string): string[] {
  if (!desc) return [];
  return desc
    .split(FLARE_CLAUSE_SPLIT_RE)
    .map((clause) => {
      const trimmed = clause.trim();
      if (!trimmed) return '';
      const negIdx = trimmed.search(FLARE_CLAUSE_NEGATION_RE);
      return negIdx === -1 ? trimmed : trimmed.slice(0, negIdx);
    })
    .filter(Boolean);
}

function compareCodeUnits(a: string, b: string): number {
  return a === b ? 0 : a > b ? 1 : -1;
}

function compareNullableNum(a: number | null, b: number | null): number {
  const x = a ?? -Infinity;
  const y = b ?? -Infinity;
  return x === y ? 0 : x > y ? 1 : -1;
}

/** 正規化化學式 Unicode 下標（如 SO₂ → SO2、NO₂ → NO2、CO₂ → CO2、O₂ → O2） */
export function normalizeChemicalSubscripts(text: string): string {
  return text
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4');
}

/** 判斷官方狀態文字是否真的表示超標／逾限（先排除「未逾限／無超標」等否定用語） */
export function isExceededCemsDesc(desc: string): boolean {
  if (!desc) return false;
  const cleaned = desc.replace(NEGATED_EXCEEDED_DESC_GLOBAL_RE, '');
  return POSITIVE_EXCEEDED_DESC_RE.test(cleaned);
}

/** 辨識燃燒塔是否真正異常（以子句否定區段截斷，排除複合否定語句） */
export function isAbnormalFlareDesc(desc: string): boolean {
  return extractAffirmativeFlareClauses(desc).some((part) => POSITIVE_FLARE_ABNORMAL_RE.test(part));
}

/** 辨識燃燒塔是否真正啟用（以子句否定區段截斷，排除複合否定語句） */
export function isActiveFlareDesc(desc: string): boolean {
  return extractAffirmativeFlareClauses(desc).some((part) => POSITIVE_FLARE_ACTIVE_RE.test(part));
}

/** 辨識氧氣、溫度、排放流率等非污染物輔助監測測項（共用下標正規化，絕不誤排 SO₂/NO₂/CO₂ 與不透光率） */
export function isAuxiliaryCemsItem(itemDesc: string): boolean {
  if (!itemDesc) return false;
  return AUXILIARY_CEMS_ITEM_RE.test(normalizeChemicalSubscripts(itemDesc));
}

function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * 同時相容環境部 v2 頂層陣列 `[...]` 與物件包覆 `{ records: [...] }` 兩種回應格式。
 */
export function extractMoenvRecords(payload: unknown): Record<string, unknown>[] {
  const list = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === 'object' &&
        Array.isArray((payload as { records?: unknown }).records)
      ? (payload as { records: unknown[] }).records
      : [];

  return list.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === 'object' && !Array.isArray(item)
  );
}

/**
 * 將單筆紀錄的所有鍵名正規化為小寫去空白，方便跨版本雙別名容錯讀取。
 */
export function normalizeRecordKeys(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    const lk = k.trim().toLowerCase();
    if (lk && !(lk in out && out[lk] !== undefined && out[lk] !== null && out[lk] !== '')) {
      out[lk] = v;
    }
  }
  return out;
}

/**
 * 依優先順序從已小寫正規化之紀錄中讀取第一個非空欄位值。
 */
export function pickAliasedField(
  lowerRecord: Record<string, unknown>,
  aliases: readonly string[]
): unknown {
  for (const alias of aliases) {
    const key = alias.toLowerCase();
    const val = lowerRecord[key];
    if (val !== undefined && val !== null) {
      if (typeof val === 'string' && val.trim() === '') continue;
      return val;
    }
  }
  return undefined;
}

export function pickAliasedString(
  lowerRecord: Record<string, unknown>,
  aliases: readonly string[]
): string {
  const val = pickAliasedField(lowerRecord, aliases);
  if (val === undefined || val === null) return '';
  return String(val).trim();
}

export function parseMoenvNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim().replace(/,/g, '');
  if (!text || INVALID_NUM_RE.test(text)) return null;
  const num = Number(text);
  if (!Number.isFinite(num)) return null;
  return num;
}

function normalizeDateOnly(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(trimmed);
  if (!match) return null;
  const y = match[1];
  const m = match[2].padStart(2, '0');
  const d = match[3].padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeTimePeriod(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '全日';
  if (/上午|早|am/i.test(trimmed)) return '上午';
  if (/下午|晚|pm/i.test(trimmed)) return '下午';
  if (/全日|全天|all/i.test(trimmed)) return '全日';
  return trimmed;
}

const TIME_PERIOD_ORDER: Record<string, number> = {
  全日: 0,
  上午: 1,
  下午: 2,
};

function createEmptyAreaForecastMap(): Record<MoenvAirAreaName, AirForecastDayEntry[]> {
  const map = {} as Record<MoenvAirAreaName, AirForecastDayEntry[]>;
  for (const area of MOENV_AIR_AREAS) {
    map[area] = [];
  }
  return map;
}

/**
 * 解析環境部 AQF_P_01 空品預報（相容 2026/11/10 新增之 TimePeriod 與 4 日預報）。
 *
 * 資料集會同時保留多次發布：一律以全檔最新發布為準（60 分鐘內視為同一次），並剔除已過去的日期。
 * 最新發布缺某區或缺原文時就留空，不以舊發布遞補，避免把已撤回的研判重新顯示。
 * `nowMs` 省略時以最新發布日為基準日。
 */
export function normalizeAqfForecast(payload: unknown, nowMs?: number): {
  valid: boolean;
  sourceUpdatedAt: string | null;
  content: string;
  contentByDate: Record<string, string>;
  areas: Record<MoenvAirAreaName, AirForecastDayEntry[]>;
} {
  const areas = createEmptyAreaForecastMap();
  const rows: Array<{
    rec: Record<string, unknown>;
    areaRaw: string;
    forecastDateRaw: string;
    contentRaw: string;
    pubIso: string | null;
    publishMs: number;
  }> = [];
  for (const raw of extractMoenvRecords(payload)) {
    const rec = normalizeRecordKeys(raw);
    const areaRaw = pickAliasedString(rec, ['area', 'air_area', 'areaname']);
    const forecastDateRaw = pickAliasedString(rec, ['forecastdate', 'forecast_date', 'fdate']);
    const contentRaw = pickAliasedString(rec, ['content', 'forecast_content', 'summary']);
    // 確認確實為預報紀錄（避免非預報資料集誤入）
    if (!areaRaw && !forecastDateRaw && !contentRaw) continue;

    const pubIso = parseTaipeiTimeToIso(
      pickAliasedString(rec, ['publishtime', 'publish_time', 'datacreationdate'])
    );
    const publishMs = pubIso ? Date.parse(pubIso) : Number.NEGATIVE_INFINITY;
    rows.push({ rec, areaRaw, forecastDateRaw, contentRaw, pubIso, publishMs });
  }

  // 新到舊排序後只留最新一次發布；全檔都沒有發布時間時才全部保留
  rows.sort((a, b) => (a.publishMs === b.publishMs ? 0 : b.publishMs - a.publishMs));
  const latestPublishMs = rows[0]?.publishMs ?? Number.NEGATIVE_INFINITY;
  const latestPublishIso = rows[0]?.pubIso ?? null;
  const latestRows = Number.isFinite(latestPublishMs)
    ? rows.filter((r) => latestPublishMs - r.publishMs <= SAME_ISSUE_TOLERANCE_MS)
    : rows;

  let bestContent = '';
  let bestContentMs = Number.NEGATIVE_INFINITY;
  let bestContentIso: string | null = null;
  let matchedForecastRows = 0;
  const latestByArea = new Map<MoenvAirAreaName, Map<string, AirForecastDayEntry>>();

  for (const { rec, areaRaw, forecastDateRaw, contentRaw, pubIso, publishMs } of latestRows) {
    // 較新者優先；同一發布時間才比長度取較完整者
    if (
      contentRaw &&
      (!bestContent || (publishMs === bestContentMs && contentRaw.length > bestContent.length))
    ) {
      bestContent = contentRaw;
      bestContentMs = publishMs;
      bestContentIso = pubIso;
    }

    const area = normalizeMoenvAreaName(areaRaw);
    const forecastDate = normalizeDateOnly(forecastDateRaw);
    if (!area || !forecastDate) continue;

    matchedForecastRows += 1;
    const timePeriod = normalizeTimePeriod(
      pickAliasedString(rec, ['timeperiod', 'time_period', 'period'])
    );
    const aqi = parseMoenvNumber(pickAliasedField(rec, ['aqi', 'forecast_aqi']));
    const majorPollutant = pickAliasedString(rec, ['majorpollutant', 'major_pollutant']);
    const minorPollutant = pickAliasedString(rec, ['minorpollutant', 'minor_pollutant']);
    const minorPollutantAqi = parseMoenvNumber(
      pickAliasedField(rec, ['minorpollutantaqi', 'minor_pollutant_aqi'])
    );

    const entries = latestByArea.get(area) ?? new Map<string, AirForecastDayEntry>();
    latestByArea.set(area, entries);
    const key = `${forecastDate}|${timePeriod}`;
    if (entries.has(key)) continue;
    entries.set(key, {
      area,
      forecastDate,
      timePeriod,
      aqi: aqi !== null ? Math.round(aqi) : null,
      majorPollutant,
      minorPollutant,
      minorPollutantAqi: minorPollutantAqi !== null ? Math.round(minorPollutantAqi) : null,
    });
  }

  // 每區依日期與時段排序，自基準日起保留最多 4 日（含同日上／下午）
  const baseDate = toTaipeiDate(nowMs ?? latestPublishIso);
  for (const [area, entries] of latestByArea.entries()) {
    const list = Array.from(entries.values()).filter(
      (e) => !baseDate || e.forecastDate >= baseDate
    );
    list.sort((a, b) => {
      const dateCmp = a.forecastDate.localeCompare(b.forecastDate);
      if (dateCmp !== 0) return dateCmp;
      return (TIME_PERIOD_ORDER[a.timePeriod] ?? 9) - (TIME_PERIOD_ORDER[b.timePeriod] ?? 9);
    });
    const distinctDates = Array.from(new Set(list.map((e) => e.forecastDate))).slice(0, 4);
    const keepDates = new Set(distinctDates);
    areas[area] = list.filter((e) => keepDates.has(e.forecastDate));
  }

  return {
    valid: matchedForecastRows > 0 || bestContent.length > 0,
    sourceUpdatedAt: latestPublishIso,
    content: bestContent,
    contentByDate: splitForecastContentByDate(bestContent, bestContentIso),
    areas,
  };
}

const SANDSTORM_ENDED_RE = /解除|結束|遠離|離開|消散|恢復正常/;
const SANDSTORM_STILL_ACTIVE_RE = /(?:未|尚未|仍未)(?:完全)?(?:解除|結束|遠離|離開|消散|恢復正常)/g;
// 「未來」的「未」不是否定；「不排除、不斷、不僅」也不是
const SANDSTORM_NEGATED_RE =
  /無沙塵|(?:無|沒有|未(?!來)|不(?!排除|斷|僅|只|但|佳|良))[^，]{0,10}(?:影響|偏高)|影響[^，]{0,4}(?:有限|不大|不明顯|輕微|甚微|減弱|趨緩)|機率(?:低|不高)/;
const SANDSTORM_IMPACT_RE = /影響|偏高|升高|橘色提醒|紅色警示|籠罩|抵達/;
const SANDSTORM_ADVISORY_RE = /留意|注意|監控|監測(?!站|值|數據|結果)|關注|觀察|是否|評估/;
const SANDSTORM_PAST_RE = /昨|日前|先前|曾/;
// 「影響常出現在冬、春季」「以3月至4月最為頻繁」是季節常態說明，不是這次的影響
const SANDSTORM_GENERAL_RE = /常(?:出現|發生|見)|頻繁|每年|往年|歷年/;

/**
 * 逐子句判讀沙塵公告，回傳「肯定受影響」的空品區（空陣列代表公告不生效）。
 *
 * 子句須同時點名臺灣或境內地區，並肯定表示影響或濃度偏高；帶有否定、解除、結束或提醒語氣者不算。
 * 肯定與否定涵蓋同一區時，以點名較明確（範圍較小）者為準，同等明確時以否定為準：
 * 「本島無顯著影響，馬祖偏高」只有馬祖；「影響臺灣，惟南部無影響」則扣除南部。
 */
export function parseSandstormImpactAreas(
  text: string,
  extraAreas: readonly string[] = []
): MoenvAirAreaName[] {
  const affirmed = new Map<MoenvAirAreaName, number>();
  const denied = new Map<MoenvAirAreaName, number>();
  const mark = (target: Map<MoenvAirAreaName, number>, scope: Map<MoenvAirAreaName, number>) => {
    for (const [area, size] of scope) target.set(area, Math.min(size, target.get(area) ?? size));
  };

  for (const sentence of text.split(/[。；;！!\n]/)) {
    let previousScope = new Map<MoenvAirAreaName, number>();
    for (const raw of sentence.split(/[，,]|(?=惟)|(?<!不)(?=但)/)) {
      const clause = raw.replace(SANDSTORM_STILL_ACTIVE_RE, '持續');
      if (!clause.trim()) continue;
      const { mentions, wholeTaiwan } = parseAreaMentions(clause);
      const scope = new Map<MoenvAirAreaName, number>();
      for (const { counties, areaCount } of mentions) {
        for (const county of counties) {
          const area = COUNTY_TO_MOENV_AREA[county];
          scope.set(area, Math.min(areaCount, scope.get(area) ?? areaCount));
        }
      }
      if (wholeTaiwan) {
        for (const area of MOENV_AIR_AREAS) {
          if (!scope.has(area)) scope.set(area, MOENV_AIR_AREAS.length);
        }
      }

      const ended = SANDSTORM_ENDED_RE.test(clause);
      if (scope.size === 0) {
        // 「沙塵影響臺灣北部，已於上午結束」：省略主詞的解除句回指前一子句的地區
        if (ended && /已/.test(clause)) mark(denied, previousScope);
        continue;
      }
      previousScope = scope;
      if (ended || SANDSTORM_NEGATED_RE.test(clause)) {
        mark(denied, scope);
      } else if (
        SANDSTORM_IMPACT_RE.test(clause) &&
        !SANDSTORM_ADVISORY_RE.test(clause) &&
        !SANDSTORM_GENERAL_RE.test(clause) &&
        !SANDSTORM_PAST_RE.test(clause)
      ) {
        mark(affirmed, scope);
      }
    }
  }

  const isActive = (area: MoenvAirAreaName) =>
    affirmed.has(area) && affirmed.get(area)! < (denied.get(area) ?? Number.POSITIVE_INFINITY);
  if (!MOENV_AIR_AREAS.some(isActive)) return [];
  // 官方另附 Area 欄位時合併，但不得擴大到公告否定的地區
  const extra = new Set(
    extraAreas.flatMap((token) =>
      parseAreaMentions(token).mentions.flatMap((m) =>
        m.counties.map((c) => COUNTY_TO_MOENV_AREA[c])
      )
    )
  );
  return MOENV_AIR_AREAS.filter((area) => isActive(area) || (extra.has(area) && !denied.has(area)));
}

/** 判斷沙塵公告是否表示臺灣或境內地區受影響；有公告不等於受影響。 */
export function isSandstormImpactNotice(text: string): boolean {
  return parseSandstormImpactAreas(text).length > 0;
}

/**
 * 解析環境部 SANDST_P_01 沙塵預報。
 * 僅當最新 PublishTime 距今在 48 小時以內，且公告肯定表示境內地區受影響時標記 active: true。
 */
export function normalizeSandstormForecast(
  payload: unknown,
  nowMs: number = Date.now()
): SandstormNotice {
  const records = extractMoenvRecords(payload);
  let latestMs = Number.NEGATIVE_INFINITY;
  let latestIso: string | null = null;
  let latestTitle = '';
  let latestContent = '';
  const areasSet = new Set<string>();

  for (const raw of records) {
    const rec = normalizeRecordKeys(raw);
    const title = pickAliasedString(rec, ['title', 'subject', 'sandstorm_title']);
    const content = pickAliasedString(rec, ['content', 'description', 'forecast_content', 'memo']);
    const areaRaw = pickAliasedString(rec, ['area', 'impact_area', 'county']);
    const pubRaw = pickAliasedString(rec, ['publishtime', 'publish_time', 'datacreationdate', 'forecastdate']);

    if (!title && !content && !pubRaw) continue;

    const pubIso = parseTaipeiTimeToIso(pubRaw);
    if (!pubIso) continue;
    const ms = Date.parse(pubIso);
    if (!Number.isFinite(ms)) continue;

    if (ms > latestMs) {
      latestMs = ms;
      latestIso = pubIso;
      latestTitle = title;
      latestContent = content;
      areasSet.clear();
    }
    if (ms === latestMs && areaRaw) {
      for (const token of areaRaw.split(/[、,，/\s]+/)) {
        const cleaned = token.trim();
        if (cleaned) areasSet.add(cleaned);
      }
    }
  }

  if (!latestIso || !Number.isFinite(latestMs)) {
    return {
      active: false,
      publishTime: null,
      title: '',
      content: '',
      areas: [],
    };
  }

  const ageMs = Math.max(0, nowMs - latestMs);
  const impactAreas =
    ageMs <= SANDSTORM_ACTIVE_WINDOW_MS
      ? parseSandstormImpactAreas(`${latestTitle}。${latestContent}`, Array.from(areasSet))
      : [];

  return {
    active: impactAreas.length > 0,
    publishTime: latestIso,
    title: latestTitle,
    content: latestContent,
    areas: impactAreas,
  };
}

function normalizePollutantBucket(itemDesc: string): 'so2' | 'nox' | 'opacity' | null {
  const text = normalizeChemicalSubscripts(itemDesc).trim().toUpperCase();
  if (!text) return null;
  if (/SO2|二氧化硫/.test(text)) return 'so2';
  if (/NOX|氮氧化物|NO2|一氧化氮/.test(text)) return 'nox';
  if (/不透光|粒狀物|OPACITY|PM|TSP/.test(text)) return 'opacity';
  return null;
}

/**
 * 判斷是否為非正常運轉／無效小時紀錄：
 * 一律優先過濾停機、停車(爐)期間、起火(爐)期間、歲(檢)修、校正等狀態，
 * 不得因後段含「數值未逾限」或相關字詞而誤放行。
 */
function isNonOperatingCemsRecord(code2: string, code2Desc: string): boolean {
  const desc = code2Desc.trim();
  if (desc && NON_OPERATING_DESC_RE.test(desc)) return true;
  const normCode = code2.trim();
  if (normCode && NON_OPERATING_CODE2.has(normCode) && !/正常|連線/.test(desc)) {
    return true;
  }
  return false;
}

/**
 * 依原始精度判定 CEMS 單筆測項狀態（四捨五入僅留給輸出顯示）：
 * 1. 輔助測項（氧氣、溫度、流率、濕度、壓差）一律列 normal，不計入超標或接近上限。
 * 2. 官方明確指出超標／逾限（已排除「未逾限」）或代碼 11，列 exceeded。
 * 3. 官方明示「未逾限／未超標」時，不因 rawValue > rawStd 誤判為 exceeded（防折算基準差異）。
 */
function classifyCemsReadingStatus(
  rawValue: number,
  rawStd: number | null,
  code2: string,
  code2Desc: string,
  itemDesc: string
): { status: CemsStatusLevel; ratio: number | null } {
  const hasStd = rawStd !== null && rawStd > 0;
  const rawRatio = hasStd ? rawValue / rawStd : null;
  const displayRatio = rawRatio !== null ? roundTo(rawRatio, 2) : null;

  if (isAuxiliaryCemsItem(itemDesc)) {
    return { status: 'normal', ratio: displayRatio };
  }
  if (isExceededCemsDesc(code2Desc) || code2.trim() === '11') {
    return { status: 'exceeded', ratio: displayRatio };
  }

  const explicitlyNotExceeded = NEGATED_EXCEEDED_DESC_RE.test(code2Desc);
  if (explicitlyNotExceeded) {
    if (rawRatio !== null && rawRatio >= 0.8 && rawValue <= (rawStd ?? 0)) {
      return { status: 'near_limit', ratio: displayRatio };
    }
    return { status: 'normal', ratio: displayRatio };
  }

  if (hasStd && rawValue > rawStd) {
    return { status: 'exceeded', ratio: displayRatio };
  }
  if (rawRatio !== null && rawRatio >= 0.8) {
    return { status: 'near_limit', ratio: displayRatio };
  }
  return { status: 'normal', ratio: displayRatio };
}

function createEmptyCountyCems(county: string): CountyCemsSummary {
  return {
    county,
    operatingStacks: { power: 0, industry: 0, incinerator: 0, total: 0 },
    exceededCount: 0,
    exceededItems: [],
    nearLimitCount: 0,
    nearLimitItems: [],
    flareActiveCount: 0,
    flareAbnormalCount: 0,
    flareItems: [],
  };
}

interface ParsedCemsRow {
  county: string;
  cno: string;
  abbr: string;
  polNo: string;
  itemDesc: string;
  rawValue: number;
  rawStd: number | null;
  value: number;
  std: number | null;
  unit: string;
  code2: string;
  code2Desc: string;
  timestampMs: number;
  timestampIso: string;
}

/**
 * 彙整環境部 AQX_P_187（CEMS 1 小時值）與 AQX_P_493（廢氣燃燒塔 1 小時值）
 * 產出精簡、體積 < 30 KB 之雙索引摘要（byCounty 22 縣市 ＋ byPlant 主力火力電廠）。
 */
export function aggregateCemsSummary(params: {
  cemsPayload: unknown;
  flarePayload?: unknown;
  fetchedAt: string;
  dataMode?: 'seed' | 'live';
}): CemsSummaryFile {
  const rawCems = extractMoenvRecords(params.cemsPayload);
  const rawFlares = extractMoenvRecords(params.flarePayload ?? []);

  const parsedRows: ParsedCemsRow[] = [];
  let maxTimeMs = Number.NEGATIVE_INFINITY;
  let maxTimeIso: string | null = null;

  for (const raw of rawCems) {
    const rec = normalizeRecordKeys(raw);
    const county = normalizeTaiwanCounty(
      pickAliasedString(rec, ['epb', 'epb_county', 'county', 'epb_name'])
    );
    const cno = pickAliasedString(rec, ['cno', 'control_no', 'fac_no']);
    const polNo = pickAliasedString(rec, ['polno', 'pol_no', 'pipe_no']);
    const itemDesc = pickAliasedString(rec, ['itemdesc', 'item_desc', 'item', 'itemname']);
    if (!county || !polNo || !itemDesc) continue;

    const mTimeRaw = pickAliasedString(rec, ['m_time', 'mtime', 'datacreationdate', 'publishtime']);
    const mTimeIso = parseTaipeiTimeToIso(mTimeRaw);
    if (!mTimeIso) continue;
    const mTimeMs = Date.parse(mTimeIso);
    if (!Number.isFinite(mTimeMs)) continue;

    const code2 = pickAliasedString(rec, ['code2', 'code_2', 'status_code']);
    const code2Desc = pickAliasedString(rec, ['code2desc', 'code2_desc', 'statusdesc', 'status']);
    if (isNonOperatingCemsRecord(code2, code2Desc)) continue;

    const value = parseMoenvNumber(pickAliasedField(rec, ['m_val', 'm_value', 'val', 'value']));
    if (value === null || value < 0) continue;

    const stdRaw = parseMoenvNumber(pickAliasedField(rec, ['std', 'standard', 'std_val']));
    const std = stdRaw !== null && stdRaw > 0 ? stdRaw : null;
    const unit = pickAliasedString(rec, ['unit', 'itemunit', 'm_unit']);
    const abbr = pickAliasedString(rec, ['abbr', 'fac_name', 'company', 'company_name']) || cno || '未具名固定污染源';

    if (mTimeMs > maxTimeMs) {
      maxTimeMs = mTimeMs;
      maxTimeIso = mTimeIso;
    }

    parsedRows.push({
      county,
      cno,
      abbr,
      polNo,
      itemDesc,
      rawValue: value,
      rawStd: std,
      value: roundTo(value, 2),
      std: std !== null ? roundTo(std, 2) : null,
      unit,
      code2,
      code2Desc: code2Desc || '正常',
      timestampMs: mTimeMs,
      timestampIso: mTimeIso,
    });
  }

  // 只保留最新有效小時資料（剔除超過 59 分鐘以前之過期小時），並在聚合前依測項身分去重避免灌水計數
  const latestRowsRaw = Number.isFinite(maxTimeMs)
    ? parsedRows.filter((row) => maxTimeMs - row.timestampMs <= CEMS_LATEST_HOUR_TOLERANCE_MS)
    : [];

  const statusSeverity = (s: CemsStatusLevel) => (s === 'exceeded' ? 2 : s === 'near_limit' ? 1 : 0);
  const dedupedRowMap = new Map<string, ParsedCemsRow>();
  for (const row of latestRowsRaw) {
    const normalizedItemKey = normalizeChemicalSubscripts(row.itemDesc)
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');
    const key = `${row.county}|${row.cno || row.abbr}|${row.polNo}|${normalizedItemKey}`;
    const prev = dedupedRowMap.get(key);
    if (!prev) {
      dedupedRowMap.set(key, row);
      continue;
    }
    if (row.timestampMs > prev.timestampMs) {
      dedupedRowMap.set(key, row);
    } else if (row.timestampMs === prev.timestampMs) {
      const prevSt = statusSeverity(
        classifyCemsReadingStatus(prev.rawValue, prev.rawStd, prev.code2, prev.code2Desc, prev.itemDesc).status
      );
      const nextSt = statusSeverity(
        classifyCemsReadingStatus(row.rawValue, row.rawStd, row.code2, row.code2Desc, row.itemDesc).status
      );
      if (nextSt > prevSt) {
        dedupedRowMap.set(key, row);
      } else if (nextSt === prevSt) {
        // 同時間、同嚴重度時採嚴格全序（可遞移、不受輸入順序影響）：
        // 有標準者優先 → 原始比率 → 原始測值 → 狀態文字 → 原始標準 → itemDesc → abbr → unit → code2
        const prevRatio = prev.rawStd !== null && prev.rawStd > 0 ? prev.rawValue / prev.rawStd : null;
        const nextRatio = row.rawStd !== null && row.rawStd > 0 ? row.rawValue / row.rawStd : null;
        const prevHasRatio = prevRatio !== null ? 1 : 0;
        const nextHasRatio = nextRatio !== null ? 1 : 0;
        let cmp = nextHasRatio - prevHasRatio;
        if (cmp === 0 && prevRatio !== null && nextRatio !== null && nextRatio !== prevRatio) {
          cmp = nextRatio > prevRatio ? 1 : -1;
        }
        if (cmp === 0 && row.rawValue !== prev.rawValue) {
          cmp = row.rawValue > prev.rawValue ? 1 : -1;
        }
        if (cmp === 0) cmp = compareCodeUnits(row.code2Desc, prev.code2Desc);
        if (cmp === 0) cmp = compareNullableNum(row.rawStd, prev.rawStd);
        if (cmp === 0) cmp = compareCodeUnits(row.itemDesc, prev.itemDesc);
        if (cmp === 0) cmp = compareCodeUnits(row.cno, prev.cno);
        if (cmp === 0) cmp = compareCodeUnits(row.abbr, prev.abbr);
        if (cmp === 0) cmp = compareCodeUnits(row.unit, prev.unit);
        if (cmp === 0) cmp = compareCodeUnits(row.code2, prev.code2);
        if (cmp > 0) {
          dedupedRowMap.set(key, row);
        }
      }
    }
  }
  const latestRows = Array.from(dedupedRowMap.values());

  const byCounty: Record<string, CountyCemsSummary> = {};
  for (const county of ALL_TAIWAN_COUNTIES) {
    byCounty[county] = createEmptyCountyCems(county);
  }

  const countyStacks = new Map<
    string,
    { power: Set<string>; industry: Set<string>; incinerator: Set<string> }
  >();
  for (const county of ALL_TAIWAN_COUNTIES) {
    countyStacks.set(county, {
      power: new Set<string>(),
      industry: new Set<string>(),
      incinerator: new Set<string>(),
    });
  }

  const byPlant: Record<string, PlantCemsSummary> = {};
  const plantStacks = new Map<string, Set<string>>();

  for (const row of latestRows) {
    const matchedPlant = matchCemsRecordToPlant({
      county: row.county,
      abbr: row.abbr,
      cno: row.cno,
    });
    const industry = classifyCemsIndustry(row.abbr, row.cno, matchedPlant?.id ?? null);
    const stackKey = `${row.cno || row.abbr}|${row.polNo}`;

    const stackBucket = countyStacks.get(row.county);
    if (stackBucket) {
      stackBucket[industry].add(stackKey);
    }

    const { status, ratio } = classifyCemsReadingStatus(
      row.rawValue,
      row.rawStd,
      row.code2,
      row.code2Desc,
      row.itemDesc
    );
    const countyEntry = byCounty[row.county];

    let anomalyItem: CemsAnomalyItem | null = null;
    if (status === 'exceeded' || status === 'near_limit') {
      anomalyItem = {
        cno: row.cno,
        abbr: row.abbr,
        county: row.county,
        polNo: row.polNo,
        itemDesc: row.itemDesc,
        value: row.value,
        std: row.std,
        unit: row.unit,
        ratio,
        status,
        statusDesc: row.code2Desc,
        industry,
        ...(matchedPlant ? { plantId: matchedPlant.id } : {}),
      };

      if (status === 'exceeded') {
        countyEntry.exceededCount += 1;
        countyEntry.exceededItems.push(anomalyItem);
      } else {
        countyEntry.nearLimitCount += 1;
        countyEntry.nearLimitItems.push(anomalyItem);
      }
    }

    if (matchedPlant) {
      if (!byPlant[matchedPlant.id]) {
        byPlant[matchedPlant.id] = {
          plantId: matchedPlant.id,
          ...(matchedPlant.powerFacilityId ? { powerFacilityId: matchedPlant.powerFacilityId } : {}),
          name: matchedPlant.name,
          shortName: matchedPlant.shortName,
          county: matchedPlant.county,
          operatingStacks: 0,
          status: 'normal',
          pollutants: {},
          exceededCount: 0,
          nearLimitCount: 0,
          anomalies: [],
        };
        plantStacks.set(matchedPlant.id, new Set<string>());
      }

      const plantEntry = byPlant[matchedPlant.id];
      plantStacks.get(matchedPlant.id)!.add(stackKey);

      const pollutantBucket = normalizePollutantBucket(row.itemDesc);
      if (pollutantBucket) {
        const currentPeak = plantEntry.pollutants[pollutantBucket];
        let shouldReplace = !currentPeak;
        if (!shouldReplace && currentPeak) {
          let cmp = (ratio !== null ? 1 : 0) - (currentPeak.ratio !== null ? 1 : 0);
          if (cmp === 0) cmp = compareNullableNum(ratio, currentPeak.ratio);
          if (cmp === 0) cmp = compareNullableNum(row.value, currentPeak.maxValue);
          if (cmp === 0) cmp = compareNullableNum(row.std, currentPeak.std);
          if (cmp === 0) cmp = compareCodeUnits(row.polNo, currentPeak.polNo);
          if (cmp === 0) cmp = compareCodeUnits(row.unit, currentPeak.unit);
          shouldReplace = cmp > 0;
        }
        if (shouldReplace) {
          plantEntry.pollutants[pollutantBucket] = {
            maxValue: row.value,
            std: row.std,
            unit: row.unit,
            ratio,
            polNo: row.polNo,
          };
        }
      }

      if (anomalyItem) {
        if (status === 'exceeded') {
          plantEntry.exceededCount += 1;
          plantEntry.status = 'exceeded';
        } else if (status === 'near_limit') {
          plantEntry.nearLimitCount += 1;
          if (plantEntry.status === 'normal') {
            plantEntry.status = 'near_limit';
          }
        }
        plantEntry.anomalies.push(anomalyItem);
      }
    }
  }

  // 解析廢氣燃燒塔（AQX_P_493）：先保留所有有效狀態（含停用），選出每座最新狀態後再篩選啟用／異常
  let flareMaxMs = Number.NEGATIVE_INFINITY;
  const parsedFlares: Array<{
    county: string;
    cno: string;
    abbr: string;
    polNo: string;
    status: 'active' | 'abnormal' | 'inactive';
    statusDesc: string;
    flowRate: number | null;
    temp: number | null;
    ms: number;
    iso: string;
  }> = [];

  for (const raw of rawFlares) {
    const rec = normalizeRecordKeys(raw);
    const county = normalizeTaiwanCounty(
      pickAliasedString(rec, ['epb', 'epb_county', 'county', 'epb_name'])
    );
    const polNo = pickAliasedString(rec, ['polno', 'pol_no', 'pipe_no', 'flareno', 'flare_no']);
    if (!county || !polNo) continue;

    const mTimeRaw = pickAliasedString(rec, ['m_time', 'mtime', 'datacreationdate', 'publishtime']);
    const mTimeIso = parseTaipeiTimeToIso(mTimeRaw);
    if (!mTimeIso) continue;
    const ms = Date.parse(mTimeIso);
    if (!Number.isFinite(ms)) continue;

    const cno = pickAliasedString(rec, ['cno', 'control_no']);
    const abbr = pickAliasedString(rec, ['abbr', 'fac_name', 'company']) || cno || '廢氣燃燒塔';
    const statusDesc = pickAliasedString(rec, ['code2desc', 'code2_desc', 'statusdesc', 'status']);
    const explicitFlow = parseMoenvNumber(pickAliasedField(rec, ['flow', 'gas_flow', 'flow_rate']));
    const explicitTemp = parseMoenvNumber(pickAliasedField(rec, ['temp', 'temperature', 'flare_temp']));
    const itemDesc = pickAliasedString(rec, ['itemdesc', 'item_desc', 'itemname', 'item_name']);
    const itemCode = pickAliasedString(rec, ['item', 'item_code']);
    const unit = pickAliasedString(rec, ['unit', 'itemunit', 'm_unit']);
    const genericVal = parseMoenvNumber(pickAliasedField(rec, ['m_val', 'm_value']));
    const metricKind = classifyFlareMetricKind(itemDesc, itemCode, unit);
    const flowRate =
      explicitFlow !== null
        ? explicitFlow
        : genericVal !== null && (metricKind === 'flow' || metricKind === 'legacy')
          ? genericVal
          : null;
    const temp =
      explicitTemp !== null
        ? explicitTemp
        : genericVal !== null && metricKind === 'temp'
          ? genericVal
          : null;

    const isAbnormal = isAbnormalFlareDesc(statusDesc);
    const isActive =
      isAbnormal ||
      isActiveFlareDesc(statusDesc) ||
      (flowRate !== null && flowRate > 0);

    const status: 'active' | 'abnormal' | 'inactive' = isAbnormal
      ? 'abnormal'
      : isActive
        ? 'active'
        : 'inactive';

    if (ms > flareMaxMs) {
      flareMaxMs = ms;
    }
    if (ms > maxTimeMs) {
      maxTimeMs = ms;
      maxTimeIso = mTimeIso;
    }

    parsedFlares.push({
      county,
      cno,
      abbr,
      polNo,
      status,
      statusDesc: statusDesc || (isAbnormal ? '異常' : isActive ? '啟用排放' : '停用'),
      flowRate: flowRate !== null ? roundTo(flowRate, 2) : null,
      temp: temp !== null ? roundTo(temp, 1) : null,
      ms,
      iso: mTimeIso,
    });
  }

  const latestFlares = Number.isFinite(flareMaxMs)
    ? parsedFlares.filter((f) => flareMaxMs - f.ms <= CEMS_LATEST_HOUR_TOLERANCE_MS)
    : [];

  const flareSeverity = (s: 'active' | 'abnormal' | 'inactive') =>
    s === 'abnormal' ? 2 : s === 'active' ? 1 : 0;

  type FlareItemParsed = (typeof latestFlares)[number];
  const dedupedFlareMap = new Map<
    string,
    { ms: number; best: FlareItemParsed; maxFlow: number | null; maxTemp: number | null }
  >();
  const mergeMaxNullable = (a: number | null, b: number | null): number | null => {
    if (a === null) return b;
    if (b === null) return a;
    return Math.max(a, b);
  };
  for (const flare of latestFlares) {
    const key = `${flare.county}|${flare.cno || flare.abbr}|${flare.polNo}`;
    const bucket = dedupedFlareMap.get(key);
    if (!bucket) {
      dedupedFlareMap.set(key, {
        ms: flare.ms,
        best: flare,
        maxFlow: flare.flowRate,
        maxTemp: flare.temp,
      });
      continue;
    }
    if (flare.ms > bucket.ms) {
      // 較新小時整組替換，絕不沿用舊小時指標
      dedupedFlareMap.set(key, {
        ms: flare.ms,
        best: flare,
        maxFlow: flare.flowRate,
        maxTemp: flare.temp,
      });
    } else if (flare.ms === bucket.ms) {
      bucket.maxFlow = mergeMaxNullable(bucket.maxFlow, flare.flowRate);
      bucket.maxTemp = mergeMaxNullable(bucket.maxTemp, flare.temp);
      const prev = bucket.best;
      const prevSev = flareSeverity(prev.status);
      const nextSev = flareSeverity(flare.status);
      if (nextSev > prevSev) {
        bucket.best = flare;
      } else if (nextSev === prevSev) {
        // 同時間、同嚴重度時採嚴格全序（可遞移、不受輸入順序影響）：
        // 流量 → 溫度 → 狀態文字 → abbr → cno → polNo
        let cmp = compareNullableNum(flare.flowRate, prev.flowRate);
        if (cmp === 0) cmp = compareNullableNum(flare.temp, prev.temp);
        if (cmp === 0) cmp = compareCodeUnits(flare.statusDesc, prev.statusDesc);
        if (cmp === 0) cmp = compareCodeUnits(flare.abbr, prev.abbr);
        if (cmp === 0) cmp = compareCodeUnits(flare.cno, prev.cno);
        if (cmp === 0) cmp = compareCodeUnits(flare.polNo, prev.polNo);
        if (cmp > 0) {
          bucket.best = flare;
        }
      }
    }
  }
  for (const bucket of dedupedFlareMap.values()) {
    const flare = bucket.best;
    if (flare.status === 'inactive') continue;
    const countyEntry = byCounty[flare.county];
    if (!countyEntry) continue;
    countyEntry.flareActiveCount += 1;
    if (flare.status === 'abnormal') {
      countyEntry.flareAbnormalCount += 1;
    }
    countyEntry.flareItems.push({
      cno: flare.cno,
      abbr: flare.abbr,
      county: flare.county,
      polNo: flare.polNo,
      status: flare.status,
      statusDesc: flare.statusDesc,
      ...(bucket.maxFlow !== null ? { flowRate: bucket.maxFlow } : {}),
      ...(bucket.maxTemp !== null ? { temp: bucket.maxTemp } : {}),
    });
  }

  const sortBySeverityAndRatio = (a: CemsAnomalyItem, b: CemsAnomalyItem) => {
    if (a.status !== b.status) return a.status === 'exceeded' ? -1 : 1;
    let cmp = (b.ratio !== null ? 1 : 0) - (a.ratio !== null ? 1 : 0);
    if (cmp === 0) cmp = compareNullableNum(b.ratio, a.ratio);
    if (cmp === 0) cmp = compareNullableNum(b.value, a.value);
    if (cmp === 0) cmp = compareNullableNum(b.std, a.std);
    if (cmp === 0) cmp = compareCodeUnits(a.cno, b.cno);
    if (cmp === 0) cmp = compareCodeUnits(a.abbr, b.abbr);
    if (cmp === 0) cmp = compareCodeUnits(a.polNo, b.polNo);
    if (cmp === 0) cmp = compareCodeUnits(a.itemDesc, b.itemDesc);
    if (cmp === 0) cmp = compareCodeUnits(a.statusDesc, b.statusDesc);
    if (cmp === 0) cmp = compareCodeUnits(a.unit, b.unit);
    if (cmp === 0) cmp = compareCodeUnits(a.industry, b.industry);
    if (cmp === 0) cmp = compareCodeUnits(a.plantId ?? '', b.plantId ?? '');
    return cmp;
  };

  let totalOperatingStacks = 0;
  let totalExceededCount = 0;
  let totalNearLimitCount = 0;

  for (const county of ALL_TAIWAN_COUNTIES) {
    const entry = byCounty[county];
    const stacks = countyStacks.get(county)!;
    entry.operatingStacks = {
      power: stacks.power.size,
      industry: stacks.industry.size,
      incinerator: stacks.incinerator.size,
      total: stacks.power.size + stacks.industry.size + stacks.incinerator.size,
    };
    entry.exceededItems.sort(sortBySeverityAndRatio);
    entry.exceededItems = entry.exceededItems.slice(0, 8);
    entry.nearLimitItems.sort(sortBySeverityAndRatio);
    entry.nearLimitItems = entry.nearLimitItems.slice(0, 5);
    entry.flareItems.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'abnormal' ? -1 : 1;
      let cmp = compareNullableNum(b.flowRate ?? null, a.flowRate ?? null);
      if (cmp === 0) cmp = compareNullableNum(b.temp ?? null, a.temp ?? null);
      if (cmp === 0) cmp = compareCodeUnits(a.cno, b.cno);
      if (cmp === 0) cmp = compareCodeUnits(a.abbr, b.abbr);
      if (cmp === 0) cmp = compareCodeUnits(a.polNo, b.polNo);
      if (cmp === 0) cmp = compareCodeUnits(a.statusDesc, b.statusDesc);
      return cmp;
    });
    entry.flareItems = entry.flareItems.slice(0, 4);

    totalOperatingStacks += entry.operatingStacks.total;
    totalExceededCount += entry.exceededCount;
    totalNearLimitCount += entry.nearLimitCount;
  }

  for (const [plantId, plantEntry] of Object.entries(byPlant)) {
    plantEntry.operatingStacks = plantStacks.get(plantId)?.size ?? 0;
    plantEntry.anomalies.sort(sortBySeverityAndRatio);
    plantEntry.anomalies = plantEntry.anomalies.slice(0, 6);
  }

  const sortedByPlant: Record<string, PlantCemsSummary> = {};
  for (const plantId of Object.keys(byPlant).sort()) {
    const plantEntry = byPlant[plantId];
    const sortedPollutants: PlantCemsSummary['pollutants'] = {};
    for (const pKey of Object.keys(plantEntry.pollutants).sort() as Array<
      keyof PlantCemsSummary['pollutants']
    >) {
      sortedPollutants[pKey] = plantEntry.pollutants[pKey];
    }
    plantEntry.pollutants = sortedPollutants;
    sortedByPlant[plantId] = plantEntry;
  }

  const latestHourText = maxTimeIso
    ? (() => {
        const dt = formatTaipeiDisplayTime(maxTimeIso, 'datetime');
        return dt ? `${dt.slice(0, 10).replace(/\//g, '-')} ${dt.slice(11, 13)}:00` : null;
      })()
    : null;

  return {
    schemaVersion: CEMS_SUMMARY_SCHEMA_VERSION,
    dataMode: params.dataMode ?? 'live',
    fetchedAt: parseTaipeiTimeToIso(params.fetchedAt) ?? params.fetchedAt,
    sourceUpdatedAt: maxTimeIso,
    latestDataHour: latestHourText,
    totalOperatingStacks,
    totalExceededCount,
    totalNearLimitCount,
    byCounty,
    byPlant: sortedByPlant,
    sourceAttribution: CEMS_SOURCE_ATTRIBUTION,
    disclaimer: CEMS_STANDARD_DISCLAIMER,
  };
}
