export type FreshnessSource = 'air' | 'power';

export type FreshnessStatus = 'fresh' | 'delayed' | 'stale' | 'fallback';

export type FreshnessCause =
  | 'none'
  | 'official_source'
  | 'worker_pipeline'
  | 'network_fallback';

export interface FreshnessThresholds {
  /** 超過此分鐘數視為延遲（預設 120 分鐘 = 2 小時） */
  delayedMinutes?: number;
  /** 超過此分鐘數視為過舊／逾時（預設 360 分鐘 = 6 小時） */
  staleMinutes?: number;
}

export interface FreshnessInput {
  source: FreshnessSource;
  /** Workers 實際成功抓取並寫入 R2 的 UTC ISO 時間 */
  fetchedAt?: string | null;
  /** 官方資料源本身公告之觀測時間（UTC ISO 或臺北時間字串） */
  sourceUpdatedAt?: string | null;
  /** 舊版單一 lastUpdated 欄位，作為雙時間戳記缺席時之向下相容備援 */
  legacyUpdatedAt?: string | null;
  /** 目前時間毫秒數（預設 Date.now()，供測試與無狀態運算注入） */
  nowMs?: number;
  /** 是否因遠端 R2 無法連線而降級回內建示範基準資料 */
  isFallback?: boolean;
  /** 是否為本機示範模式（dataMode === 'seed'） */
  isSeedMode?: boolean;
  thresholds?: FreshnessThresholds;
}

export interface FreshnessEvaluation {
  source: FreshnessSource;
  sourceAgencyName: string;
  status: FreshnessStatus;
  cause: FreshnessCause;
  /** 供使用者參考之有效觀測時間（UTC ISO） */
  effectiveTimestamp: string | null;
  fetchedAt: string | null;
  sourceUpdatedAt: string | null;
  /** 有效資料距今分鐘數（已防護系統時鐘倒退，最低為 0） */
  ageMinutes: number | null;
  /** Workers 抓取距今分鐘數 */
  fetchedAgeMinutes: number | null;
  /** 官方觀測時間距今分鐘數 */
  sourceAgeMinutes: number | null;
  /** 臺北時區 HH:mm（例如 07:00） */
  displayTime: string | null;
  /** 臺北時區 MM/DD HH:mm（例如 12/06 07:00） */
  displayDateTime: string | null;
  /** 高齡與低負擔友善的一句話結論 */
  badgeText: string;
  /** 補充說明（可選顯示於提示或診斷報告） */
  detailText: string;
}

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DEFAULT_DELAYED_MINUTES = 120;
const DEFAULT_STALE_MINUTES = 360;

const EXPLICIT_TZ_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/i;
const NAIVE_DATETIME_PATTERN =
  /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?(?:\.\d+)?)?$/;
const ISO_DATE_PREFIX_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || year < 1970 || year > 2100) return false;
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  if (!Number.isInteger(day) || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * 將環境部、台電或標準 ISO 時間字串安全解析為 UTC ISO 8601（YYYY-MM-DDTHH:mm:ss.sssZ）。
 * - 含明確時區（如 Z 或 +08:00）時直接依原時區換算為 UTC。
 * - 不含時區之字串（如 "2026/12/06 10:00:00"、"2026-12-06 10:00"）一律嚴格視為臺北時間（UTC+8），
 *   完全不依賴執行環境（瀏覽器、Workers、GitHub Actions）之本機時區。
 */
export function parseTaipeiTimeToIso(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (EXPLICIT_TZ_PATTERN.test(trimmed)) {
    const normalized = trimmed.includes(' ') ? trimmed.replace(' ', 'T') : trimmed;
    const prefix = ISO_DATE_PREFIX_PATTERN.exec(normalized);
    if (prefix) {
      const y = Number(prefix[1]);
      const m = Number(prefix[2]);
      const d = Number(prefix[3]);
      if (!isValidCalendarDate(y, m, d)) return null;
    }
    const ms = Date.parse(normalized);
    if (!Number.isFinite(ms)) return null;
    return new Date(ms).toISOString();
  }

  const match = NAIVE_DATETIME_PATTERN.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 0;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  const second = match[6] !== undefined ? Number(match[6]) : 0;

  if (!isValidCalendarDate(year, month, day)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }

  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - TAIPEI_OFFSET_MS;
  if (!Number.isFinite(utcMs)) return null;
  return new Date(utcMs).toISOString();
}

/**
 * 將 UTC ISO 時間格式化為臺北時區（UTC+8）顯示文字，不依賴環境時區。
 */
export function formatTaipeiDisplayTime(
  iso: string | null | undefined,
  style: 'time' | 'mdhm' | 'datetime' = 'time'
): string | null {
  const parsed = parseTaipeiTimeToIso(iso);
  if (!parsed) return null;
  const ms = Date.parse(parsed);
  if (!Number.isFinite(ms)) return null;

  const d = new Date(ms + TAIPEI_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');

  if (style === 'time') return `${hh}:${mm}`;
  if (style === 'mdhm') return `${m}/${day} ${hh}:${mm}`;
  return `${y}/${m}/${day} ${hh}:${mm}`;
}

/**
 * 將分鐘數轉換為高齡友善、口語精簡的經過時間字串（臺灣正體中文）。
 */
export function formatDurationZh(minutes: number): string {
  const safeMinutes = Math.max(0, Math.floor(minutes));
  if (safeMinutes < 60) {
    return `${safeMinutes} 分鐘`;
  }
  if (safeMinutes < 24 * 60) {
    const hours = Math.floor(safeMinutes / 60);
    return `${hours} 小時`;
  }
  const days = Math.floor(safeMinutes / (24 * 60));
  return `${days} 天`;
}

/** 預報發布超過此時數仍沒有新版本，視為暫停更新 */
export const STALE_FORECAST_HOURS = 24;

/**
 * 預報停更提醒；沒有發布時間、未滿 24 小時或時間無法解析時為 null。
 * 以發布時間判斷，不看排程抓取時間：排程每小時都會重抓同一份舊預報。
 */
export function describeStaleForecast(
  sourceUpdatedAt: string | null | undefined,
  nowMs: number = Date.now()
): string | null {
  const ageMinutes = calcAgeMinutes(parseTaipeiTimeToIso(sourceUpdatedAt), nowMs);
  if (ageMinutes === null || ageMinutes <= STALE_FORECAST_HOURS * 60) return null;
  const publishedAt = formatTaipeiDisplayTime(sourceUpdatedAt, 'mdhm');
  return `環境部預報超過 ${STALE_FORECAST_HOURS} 小時沒有更新，目前用的是 ${publishedAt} 發布的舊預報。`;
}

export function getAgencyName(source: FreshnessSource): string {
  return source === 'air' ? '環境部' : '台電';
}

function calcAgeMinutes(iso: string | null, nowMs: number): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  return Math.floor(Math.max(0, nowMs - ts) / 60000);
}

/**
 * 評估空品或電力資料之新鮮度等級與根因歸屬（前端 UI 與自動化巡檢共用唯一邏輯）。
 */
export function evaluateFreshness(input: FreshnessInput): FreshnessEvaluation {
  const sourceAgencyName = getAgencyName(input.source);
  const nowMs = typeof input.nowMs === 'number' && Number.isFinite(input.nowMs)
    ? input.nowMs
    : Date.now();
  const delayedMinutes = Math.max(
    1,
    input.thresholds?.delayedMinutes ?? DEFAULT_DELAYED_MINUTES
  );
  const staleMinutes = Math.max(
    delayedMinutes,
    input.thresholds?.staleMinutes ?? DEFAULT_STALE_MINUTES
  );

  const fetchedAt = parseTaipeiTimeToIso(input.fetchedAt);
  const sourceUpdatedAt = parseTaipeiTimeToIso(input.sourceUpdatedAt);
  const legacyUpdatedAt = parseTaipeiTimeToIso(input.legacyUpdatedAt);

  const fetchedAgeMinutes = calcAgeMinutes(fetchedAt, nowMs);
  const sourceAgeMinutes = calcAgeMinutes(sourceUpdatedAt, nowMs);

  const effectiveTimestamp = sourceUpdatedAt ?? fetchedAt ?? legacyUpdatedAt;
  const displayTime = formatTaipeiDisplayTime(effectiveTimestamp, 'time');
  const displayDateTime = formatTaipeiDisplayTime(effectiveTimestamp, 'mdhm');

  const baseEffectiveAge = calcAgeMinutes(effectiveTimestamp, nowMs);
  const ageMinutes =
    sourceAgeMinutes !== null && fetchedAgeMinutes !== null
      ? Math.max(sourceAgeMinutes, fetchedAgeMinutes)
      : baseEffectiveAge;

  if (input.isFallback) {
    return {
      source: input.source,
      sourceAgencyName,
      status: 'fallback',
      cause: 'network_fallback',
      effectiveTimestamp,
      fetchedAt,
      sourceUpdatedAt,
      ageMinutes,
      fetchedAgeMinutes,
      sourceAgeMinutes,
      displayTime,
      displayDateTime,
      badgeText: displayTime
        ? `暫時改用離線基準・顯示 ${displayTime} 紀錄`
        : '暫時改用離線基準資料',
      detailText: `目前無法連上即時資料伺服器，已自動切換為內建基準資料。`,
    };
  }

  if (ageMinutes === null) {
    return {
      source: input.source,
      sourceAgencyName,
      status: 'stale',
      cause: 'worker_pipeline',
      effectiveTimestamp: null,
      fetchedAt,
      sourceUpdatedAt,
      ageMinutes: null,
      fetchedAgeMinutes,
      sourceAgeMinutes,
      displayTime: null,
      displayDateTime: null,
      badgeText: '尚無有效更新時間紀錄',
      detailText: '未能讀到合法的同步時間戳記，請檢查排程寫入狀態。',
    };
  }

  if (ageMinutes <= delayedMinutes) {
    return {
      source: input.source,
      sourceAgencyName,
      status: 'fresh',
      cause: 'none',
      effectiveTimestamp,
      fetchedAt,
      sourceUpdatedAt,
      ageMinutes,
      fetchedAgeMinutes,
      sourceAgeMinutes,
      displayTime,
      displayDateTime,
      badgeText: displayTime ? `資料最新・${displayTime} 更新` : '資料最新',
      detailText: `${sourceAgencyName}資料與雲端排程皆於正常時窗內更新。`,
    };
  }

  const status: FreshnessStatus = ageMinutes <= staleMinutes ? 'delayed' : 'stale';

  // 根因歸屬：若 Workers 近期有正常抓取（fetchedAgeMinutes <= delayedMinutes），
  // 但官方 sourceUpdatedAt 停留在舊時間，即可確認是官方來源尚未釋出新資料。
  const isOfficialSourceStalled =
    fetchedAgeMinutes !== null &&
    fetchedAgeMinutes <= delayedMinutes &&
    (sourceAgeMinutes === null || sourceAgeMinutes > delayedMinutes);

  const cause: FreshnessCause = isOfficialSourceStalled
    ? 'official_source'
    : 'worker_pipeline';

  const durationLabel = formatDurationZh(ageMinutes);
  const timeSuffix = displayTime ? `・顯示 ${displayTime} 紀錄` : '';

  if (cause === 'official_source') {
    return {
      source: input.source,
      sourceAgencyName,
      status,
      cause,
      effectiveTimestamp,
      fetchedAt,
      sourceUpdatedAt,
      ageMinutes,
      fetchedAgeMinutes,
      sourceAgeMinutes,
      displayTime,
      displayDateTime,
      badgeText: `${sourceAgencyName}已 ${durationLabel}未更新${timeSuffix}`,
      detailText: `雲端排程仍持續正常抓取，但${sourceAgencyName}公開介面尚未釋出更新時段。`,
    };
  }

  return {
    source: input.source,
    sourceAgencyName,
    status,
    cause,
    effectiveTimestamp,
    fetchedAt,
    sourceUpdatedAt,
    ageMinutes,
    fetchedAgeMinutes,
    sourceAgeMinutes,
    displayTime,
    displayDateTime,
    badgeText: `資料同步延遲 ${durationLabel}${timeSuffix}`,
    detailText: `雲端同步排程已超過預期時間未寫入最新檔案，目前顯示最後一次成功紀錄。`,
  };
}
