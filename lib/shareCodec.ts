import {
  AIR_QUALITY_ZONES,
  formatTimeSlotKey,
  normalizeCountyName,
  parseCountyName,
  parsePollutantKey,
  parseTimeSlotKey,
  POLLUTANT_CONFIGS,
  type AppUrlState,
} from './air-quality';
import { isValidIsoDate } from './index-tiering';
import type { PowerShareState } from './preferences';
import type { PowerSubTab } from './power';
import { isValidCalendarDate } from './power-history';
import {
  normalizeHistoryPlantSelection,
  VALID_POWER_HISTORY_DISPLAYS,
  VALID_POWER_HISTORY_RANGES,
  VALID_POWER_HISTORY_RESOLUTIONS,
  type PowerHistoryDisplayMode,
  type PowerHistoryRangePreset,
  type PowerHistoryResolution,
} from './power-history-view';
import type {
  ActivityKey,
  AirQualityZoneId,
  CitizenMetricMode,
  MainTab,
  PollutantKey,
  SeasonAlignMode,
  SelectableTermId,
  TermPerspective,
  TermsSubView,
  TimeSlot,
  ViewMode,
} from './types';

/** 純前端 Hash 分享參數前綴（不進伺服器、不干擾 SEO Canonical） */
export const SHARE_HASH_PREFIX = '#v=';

/** 單一壓縮分享碼長度上限，防止過長異常輸入影響效能 */
export const MAX_SHARE_TOKEN_LENGTH = 512;

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const BASE64URL_LOOKUP: Record<string, number> = Object.fromEntries(
  Array.from(BASE64URL_ALPHABET).map((ch, idx) => [ch, idx])
);
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

const VALID_TABS = new Set<MainTab>(['home', 'params', 'terms']);
const VALID_MODES = new Set<ViewMode>(['single', 'split', 'swipe', 'terms']);
const VALID_CITIZEN_MODES = new Set<CitizenMetricMode>(['score', 'aqhi', 'cigs', 'activity']);
const VALID_ACTIVITIES = new Set<ActivityKey>(['jogging', 'ventilation', 'sensitive', 'laundry']);
const VALID_TERM_VIEWS = new Set<TermPerspective>(['citizen', 'pro']);
const VALID_TERM_SUBS = new Set<TermsSubView>(['duel', 'trends', 'chronicle']);
const VALID_TERMS = new Set<SelectableTermId>([
  '2014-2018',
  '2018-2022',
  '2022-2026',
  '2026-2030',
]);
const VALID_SEASONS = new Set<SeasonAlignMode>(['full', 'winter', 'months']);
const VALID_ZONES = new Set<AirQualityZoneId>(AIR_QUALITY_ZONES.map((z) => z.id));
const VALID_POWER_TABS = new Set<PowerSubTab>(['live', 'transition', 'chronicle', 'history']);

/**
 * 將任意 UTF-8 字串（完整支援正體中文如「臺中市」「澎湖縣」）編碼為無填充字元的 URL-safe Base64。
 * 僅包含 [A-Za-z0-9-_]，絕不產生 +、/、= 或 %E8%87%BA 亂碼。
 */
export function encodeUtf8ToBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64URL_ALPHABET[(triple >> 18) & 0x3f];
    output += BASE64URL_ALPHABET[(triple >> 12) & 0x3f];
    if (hasB1) output += BASE64URL_ALPHABET[(triple >> 6) & 0x3f];
    if (hasB2) output += BASE64URL_ALPHABET[triple & 0x3f];
  }
  return output;
}

/**
 * 安全解碼 URL-safe Base64 回 UTF-8 字串；遇到超長、非法字元、截斷或非合法 UTF-8 位元組時回傳 null。
 */
export function decodeBase64UrlToUtf8(encoded: string): string | null {
  if (
    typeof encoded !== 'string' ||
    encoded.length === 0 ||
    encoded.length > MAX_SHARE_TOKEN_LENGTH ||
    !BASE64URL_PATTERN.test(encoded)
  ) {
    return null;
  }

  // Base64 餘數為 1 必屬截斷損毀
  const mod = encoded.length % 4;
  if (mod === 1) return null;

  const byteLen = Math.floor((encoded.length * 3) / 4);
  const bytes = new Uint8Array(byteLen);
  let byteIdx = 0;

  for (let i = 0; i < encoded.length; i += 4) {
    const c0 = BASE64URL_LOOKUP[encoded[i]];
    const c1 = BASE64URL_LOOKUP[encoded[i + 1]];
    const c2 = i + 2 < encoded.length ? BASE64URL_LOOKUP[encoded[i + 2]] : 0;
    const c3 = i + 3 < encoded.length ? BASE64URL_LOOKUP[encoded[i + 3]] : 0;
    if (c0 === undefined || c1 === undefined || c2 === undefined || c3 === undefined) {
      return null;
    }

    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (byteIdx < byteLen) bytes[byteIdx++] = (triple >> 16) & 0xff;
    if (byteIdx < byteLen) bytes[byteIdx++] = (triple >> 8) & 0xff;
    if (byteIdx < byteLen) bytes[byteIdx++] = triple & 0xff;
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * 從瀏覽器 `window.location.hash` 提取 `#v=<token>` 壓縮碼。
 */
export function extractShareTokenFromHash(hash: string | null | undefined): string | null {
  if (!hash || typeof hash !== 'string') return null;
  const trimmed = hash.trim();
  if (!trimmed.startsWith('#')) return null;

  const body = trimmed.slice(1);
  if (!body) return null;

  let rawToken: string | null = null;
  if (body.startsWith('v=')) {
    rawToken = body.slice(2).split('&')[0] ?? null;
  } else {
    const parts = body.split('&');
    for (const part of parts) {
      if (part.startsWith('v=')) {
        rawToken = part.slice(2);
        break;
      }
    }
  }

  if (!rawToken || rawToken.length > MAX_SHARE_TOKEN_LENGTH || !BASE64URL_PATTERN.test(rawToken)) {
    return null;
  }
  return rawToken;
}

interface AirCompactPayload {
  /** tab: home | params | terms */
  t: MainTab;
  /** mode: single | split | swipe | terms */
  m?: ViewMode;
  /** metric: aqi | pm25 | pm10 | o3 | no2 | so2 | co */
  k?: PollutantKey;
  /** county (正規化臺字，如 臺中市) */
  c?: string;
  /** region / air-quality zone */
  r?: AirQualityZoneId;
  /** timeA (YYYY-MM-DD_HH) 或 terms 模式下之 termA */
  a?: string;
  /** timeB (YYYY-MM-DD_HH) 或 terms 模式下之 termB */
  b?: string;
  /** terms: season */
  s?: SeasonAlignMode;
  /** terms: termView (citizen | pro) */
  v?: TermPerspective;
  /** terms: sub view (duel | trends | chronicle) */
  u?: TermsSubView;
  /** home: citizenMode (score | aqhi | cigs | activity) */
  z?: CitizenMetricMode;
  /** home: activity (jogging | ventilation | sensitive | laundry) */
  x?: ActivityKey;
}

/**
 * 將《島嶼氣息》比對狀態編碼為極短 URL-safe Base64 字串。
 * 只帶內容狀態，嚴格排除主題、色階、字級與圖層開關，不改變收件者的個人偏好。
 */
export function encodeAirShareState(state: AppUrlState): string {
  const tab: MainTab =
    state.tab && VALID_TABS.has(state.tab)
      ? state.tab
      : state.mode === 'terms'
        ? 'terms'
        : state.mode === 'split' || state.mode === 'swipe'
          ? 'params'
          : 'home';

  const payload: AirCompactPayload = { t: tab };

  if (tab === 'params') {
    if (state.mode === 'split' || state.mode === 'swipe' || state.mode === 'single') {
      payload.m = state.mode;
    }
    if (state.metric in POLLUTANT_CONFIGS) {
      payload.k = state.metric;
    }
    payload.a = formatTimeSlotKey(state.timeA);
    if (state.mode === 'split' || state.mode === 'swipe') {
      payload.b = formatTimeSlotKey(state.timeB);
    }
  } else if (tab === 'home') {
    payload.a = formatTimeSlotKey(state.timeA);
    if (state.mode === 'swipe') {
      payload.m = 'swipe';
      payload.b = formatTimeSlotKey(state.timeB);
    }
    if (state.citizenMode && state.citizenMode !== 'score' && VALID_CITIZEN_MODES.has(state.citizenMode)) {
      payload.z = state.citizenMode;
    }
    if (state.citizenMode === 'activity' && state.activity && VALID_ACTIVITIES.has(state.activity)) {
      payload.x = state.activity;
    }
  } else {
    // tab === 'terms'
    if (state.metric in POLLUTANT_CONFIGS) {
      payload.k = state.metric;
    }
    if (state.termA && VALID_TERMS.has(state.termA)) payload.a = state.termA;
    if (state.termB && VALID_TERMS.has(state.termB)) payload.b = state.termB;
    if (state.season && state.season !== 'full' && VALID_SEASONS.has(state.season)) {
      payload.s = state.season;
    }
    if (state.termView && state.termView !== 'pro' && VALID_TERM_VIEWS.has(state.termView)) {
      payload.v = state.termView;
    }
    if (state.termSub && state.termSub !== 'duel' && VALID_TERM_SUBS.has(state.termSub)) {
      payload.u = state.termSub;
    }
  }

  if (state.zone && state.zone !== 'all' && VALID_ZONES.has(state.zone)) {
    payload.r = state.zone;
  }
  if (state.county && state.county.trim().length > 0 && state.county.trim().length <= 16) {
    payload.c = normalizeCountyName(state.county);
  }

  return encodeUtf8ToBase64Url(JSON.stringify(payload));
}

/**
 * 分享連結指定的觀測時段。
 *
 * 內建索引只有示範日期，正式站的日期要等遠端索引載入後才查得到，
 * 因此先保留連結的原始時段，不能一查不到就換成預設日期。
 */
export interface SharedSlots {
  timeA: TimeSlot | null;
  timeB: TimeSlot | null;
}

/** 只檢查格式，不檢查是否有資料 */
export function parseSharedSlot(raw: unknown): TimeSlot | null {
  if (typeof raw !== 'string') return null;
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})_([01]\d|2[0-3])$/);
  return match && isValidIsoDate(match[1]) ? { date: match[1], hour: match[2] } : null;
}

export function readSharedSlotsFromQuery(params: URLSearchParams): SharedSlots {
  return {
    timeA: parseSharedSlot(params.get('timeA') ?? params.get('tA')),
    timeB: parseSharedSlot(params.get('timeB') ?? params.get('tB')),
  };
}

function parseShareTokenObject(token: string): Record<string, unknown> | null {
  const jsonStr = decodeBase64UrlToUtf8(token);
  if (!jsonStr) return null;
  try {
    const parsed: unknown = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** 讀出分享碼指定的時段（只檢查格式），待遠端索引載入後再確認有沒有資料 */
export function readSharedSlotsFromToken(token: string): SharedSlots {
  const raw = parseShareTokenObject(token);
  if (!raw || raw.t === 'terms') return { timeA: null, timeB: null };
  return { timeA: parseSharedSlot(raw.a), timeB: parseSharedSlot(raw.b) };
}

/**
 * 解碼《島嶼氣息》`#v=` 精簡壓縮碼，並以白名單與有效時段表嚴格防呆。
 * 若字串損毀、超長或非法格式，安全回傳 null。
 */
export function decodeAirShareToken(
  token: string,
  availableDates: Record<string, string[]>,
  defaults: AppUrlState
): AppUrlState | null {
  const raw = parseShareTokenObject(token);
  if (!raw) return null;

  const rawTab = typeof raw.t === 'string' && VALID_TABS.has(raw.t as MainTab) ? (raw.t as MainTab) : null;
  if (!rawTab) return null;

  const rawMode =
    typeof raw.m === 'string' && VALID_MODES.has(raw.m as ViewMode) ? (raw.m as ViewMode) : null;
  const mode: ViewMode =
    rawTab === 'terms'
      ? 'terms'
      : rawMode ?? defaults.mode;

  const metric: PollutantKey = parsePollutantKey(raw.k) ?? defaults.metric;

  const zone: AirQualityZoneId =
    typeof raw.r === 'string' && VALID_ZONES.has(raw.r as AirQualityZoneId)
      ? (raw.r as AirQualityZoneId)
      : defaults.zone;

  const county = parseCountyName(raw.c) ?? defaults.county;

  const timeA =
    rawTab !== 'terms' && typeof raw.a === 'string'
      ? (parseTimeSlotKey(raw.a, availableDates) ?? defaults.timeA)
      : defaults.timeA;

  const timeB =
    rawTab !== 'terms' && typeof raw.b === 'string'
      ? (parseTimeSlotKey(raw.b, availableDates) ?? defaults.timeB)
      : defaults.timeB;

  const termA: SelectableTermId | undefined =
    rawTab === 'terms' && typeof raw.a === 'string' && VALID_TERMS.has(raw.a as SelectableTermId)
      ? (raw.a as SelectableTermId)
      : defaults.termA;

  const termB: SelectableTermId | undefined =
    rawTab === 'terms' && typeof raw.b === 'string' && VALID_TERMS.has(raw.b as SelectableTermId)
      ? (raw.b as SelectableTermId)
      : defaults.termB;

  const season: SeasonAlignMode | undefined =
    rawTab === 'terms' && typeof raw.s === 'string' && VALID_SEASONS.has(raw.s as SeasonAlignMode)
      ? (raw.s as SeasonAlignMode)
      : defaults.season;

  const termView: TermPerspective | undefined =
    rawTab === 'terms' && typeof raw.v === 'string' && VALID_TERM_VIEWS.has(raw.v as TermPerspective)
      ? (raw.v as TermPerspective)
      : defaults.termView;

  const termSub: TermsSubView | undefined =
    rawTab === 'terms' && typeof raw.u === 'string' && VALID_TERM_SUBS.has(raw.u as TermsSubView)
      ? (raw.u as TermsSubView)
      : defaults.termSub;

  const citizenMode: CitizenMetricMode | undefined =
    rawTab === 'home' && typeof raw.z === 'string' && VALID_CITIZEN_MODES.has(raw.z as CitizenMetricMode)
      ? (raw.z as CitizenMetricMode)
      : defaults.citizenMode;

  const activity: ActivityKey | undefined =
    rawTab === 'home' && typeof raw.x === 'string' && VALID_ACTIVITIES.has(raw.x as ActivityKey)
      ? (raw.x as ActivityKey)
      : defaults.activity;

  return {
    // 主題與色階屬個人偏好，分享碼不帶；舊連結若含主題欄位（w）一律略過
    theme: defaults.theme,
    palette: defaults.palette,
    tab: rawTab,
    mode,
    metric,
    timeA,
    timeB,
    zone,
    county,
    citizenMode,
    activity,
    termA,
    termB,
    season,
    termView,
    termSub,
  };
}

interface PowerCompactPayload {
  /** 分頁：live | transition | chronicle | history */
  t: PowerSubTab;
  /** 即時電力：小時（00..23） */
  h?: string;
  /** 即時電力：縣市 */
  c?: string;
  /** 能源轉型：起始年（2014..2026） */
  a?: number;
  /** 能源轉型：結束年（2014..2026） */
  b?: number;
  /** 歷史出力：電廠清單（__all__ 或最多 8 座直讀電廠 ID） */
  p?: string[];
  /** 歷史出力：區間快選 */
  r?: PowerHistoryRangePreset;
  /** 歷史出力：自訂起始日（YYYY-MM-DD） */
  s?: string;
  /** 歷史出力：自訂結束日（YYYY-MM-DD） */
  e?: string;
  /** 歷史出力：顯示模式 */
  d?: PowerHistoryDisplayMode;
  /** 歷史出力：解析度 */
  g?: PowerHistoryResolution;
}

/**
 * 將《島嶼電流》比對狀態編碼為極短 URL-safe Base64 字串（只帶內容狀態，排除主題與其他個人偏好）。
 */
export function encodePowerShareState(state: PowerShareState): string {
  const tab: PowerSubTab = VALID_POWER_TABS.has(state.tab) ? state.tab : 'live';
  const payload: PowerCompactPayload = { t: tab };

  if (tab === 'live') {
    const hrNum = Number(state.hour);
    if (Number.isInteger(hrNum) && hrNum >= 0 && hrNum <= 23) {
      payload.h = String(hrNum).padStart(2, '0');
    }
    if (state.county && state.county.trim().length > 0 && state.county.trim().length <= 16) {
      payload.c = normalizeCountyName(state.county);
    }
  } else if (tab === 'transition') {
    if (Number.isInteger(state.yearA) && state.yearA >= 2014 && state.yearA <= 2026) {
      payload.a = state.yearA;
    }
    if (Number.isInteger(state.yearB) && state.yearB >= 2014 && state.yearB <= 2026) {
      payload.b = state.yearB;
    }
  } else if (tab === 'history') {
    payload.p = normalizeHistoryPlantSelection(state.historyPlants);
    if (state.historyRange && VALID_POWER_HISTORY_RANGES.has(state.historyRange)) {
      payload.r = state.historyRange;
    }
    if (
      state.historyRange === 'custom' &&
      state.historyStart &&
      state.historyEnd &&
      isValidCalendarDate(state.historyStart) &&
      isValidCalendarDate(state.historyEnd)
    ) {
      payload.s = state.historyStart <= state.historyEnd ? state.historyStart : state.historyEnd;
      payload.e = state.historyStart <= state.historyEnd ? state.historyEnd : state.historyStart;
    }
    if (state.historyDisplay && VALID_POWER_HISTORY_DISPLAYS.has(state.historyDisplay)) {
      payload.d = state.historyDisplay;
    }
    if (state.historyResolution && VALID_POWER_HISTORY_RESOLUTIONS.has(state.historyResolution)) {
      payload.g = state.historyResolution;
    }
  }

  return encodeUtf8ToBase64Url(JSON.stringify(payload));
}

/**
 * 解碼《島嶼電流》`#v=` 精簡壓縮碼，遇到超長或損毀輸入安全回傳 null。
 */
export function decodePowerShareToken(
  token: string,
  defaults: PowerShareState
): (PowerShareState & { hasHourParam: boolean }) | null {
  const jsonStr = decodeBase64UrlToUtf8(token);
  if (!jsonStr) return null;

  let raw: Record<string, unknown>;
  try {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    raw = parsed as Record<string, unknown>;
  } catch {
    return null;
  }

  const tab =
    typeof raw.t === 'string' && VALID_POWER_TABS.has(raw.t as PowerSubTab)
      ? (raw.t as PowerSubTab)
      : null;
  if (!tab) return null;

  let hour = defaults.hour;
  let hasHourParam = false;
  if (typeof raw.h === 'string' || typeof raw.h === 'number') {
    const hrNum = Number(raw.h);
    if (Number.isInteger(hrNum) && hrNum >= 0 && hrNum <= 23) {
      hour = String(hrNum).padStart(2, '0');
      hasHourParam = true;
    }
  }

  const parseYear = (val: unknown, fallback: number): number => {
    const num = typeof val === 'number' || typeof val === 'string' ? Number(val) : Number.NaN;
    return Number.isInteger(num) && num >= 2014 && num <= 2026 ? num : fallback;
  };

  const yearA = parseYear(raw.a, defaults.yearA);
  const yearB = parseYear(raw.b, defaults.yearB);

  const county = parseCountyName(raw.c) ?? defaults.county ?? null;

  const historyPlants =
    tab === 'history' && Array.isArray(raw.p)
      ? normalizeHistoryPlantSelection(raw.p.filter((v): v is string => typeof v === 'string'))
      : defaults.historyPlants;

  const historyRange: PowerHistoryRangePreset | undefined =
    tab === 'history' &&
    typeof raw.r === 'string' &&
    VALID_POWER_HISTORY_RANGES.has(raw.r as PowerHistoryRangePreset)
      ? (raw.r as PowerHistoryRangePreset)
      : defaults.historyRange;

  let historyStart = defaults.historyStart;
  let historyEnd = defaults.historyEnd;
  if (
    tab === 'history' &&
    typeof raw.s === 'string' &&
    typeof raw.e === 'string' &&
    isValidCalendarDate(raw.s) &&
    isValidCalendarDate(raw.e)
  ) {
    historyStart = raw.s <= raw.e ? raw.s : raw.e;
    historyEnd = raw.s <= raw.e ? raw.e : raw.s;
  }

  const historyDisplay: PowerHistoryDisplayMode | undefined =
    tab === 'history' &&
    typeof raw.d === 'string' &&
    VALID_POWER_HISTORY_DISPLAYS.has(raw.d as PowerHistoryDisplayMode)
      ? (raw.d as PowerHistoryDisplayMode)
      : defaults.historyDisplay;

  const historyResolution: PowerHistoryResolution | undefined =
    tab === 'history' &&
    typeof raw.g === 'string' &&
    VALID_POWER_HISTORY_RESOLUTIONS.has(raw.g as PowerHistoryResolution)
      ? (raw.g as PowerHistoryResolution)
      : defaults.historyResolution;

  return {
    tab,
    hour,
    yearA,
    yearB,
    county,
    hasHourParam,
    ...(historyPlants ? { historyPlants } : {}),
    ...(historyRange ? { historyRange } : {}),
    ...(historyStart ? { historyStart } : {}),
    ...(historyEnd ? { historyEnd } : {}),
    ...(historyDisplay ? { historyDisplay } : {}),
    ...(historyResolution ? { historyResolution } : {}),
  };
}

function stripQueryAndHash(baseUrl: string): string {
  return baseUrl.split('#')[0]?.split('?')[0] ?? baseUrl;
}

export function buildAirShareHash(state: AppUrlState): string {
  return `${SHARE_HASH_PREFIX}${encodeAirShareState(state)}`;
}

export function buildAirShareUrl(baseUrl: string, state: AppUrlState): string {
  return `${stripQueryAndHash(baseUrl)}${buildAirShareHash(state)}`;
}

export function buildPowerShareHash(state: PowerShareState): string {
  return `${SHARE_HASH_PREFIX}${encodePowerShareState(state)}`;
}

export function buildPowerShareUrl(baseUrl: string, state: PowerShareState): string {
  return `${stripQueryAndHash(baseUrl)}${buildPowerShareHash(state)}`;
}

/**
 * 站內跨頁導流專用：從《島嶼電流》一鍵跳轉至《島嶼氣息》特定縣市歷年空品趨勢（採純前端 #v=，零 querystring）。
 */
export function buildAirCountyTrendHref(county: string): string {
  const token = encodeAirShareState({
    tab: 'terms',
    termSub: 'trends',
    mode: 'terms',
    metric: 'pm25',
    palette: 'watercolor',
    timeA: { date: '2025-12-10', hour: '18' },
    timeB: { date: '2025-12-10', hour: '06' },
    zone: 'all',
    county: normalizeCountyName(county),
  });
  return `/air${SHARE_HASH_PREFIX}${token}`;
}
