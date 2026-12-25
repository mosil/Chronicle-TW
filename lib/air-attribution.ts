/**
 * 共用三層式空品成因歸因引擎（零瀏覽器相依、純函式）
 *
 * 嚴格遵守科學誠實原則：
 * - 第一層（即時大氣推手）：環境部 AQF_P_01 官方成因預報 ＋ SANDST_P_01 沙塵公告，
 *   由 regional-attribution.ts 綁定空品區並與實測核對
 * - 第二層（此刻即時觀測）：縣市測站化學指紋 ＋ CEMS 煙囪／燃燒塔 ＋ 鄰近火力電廠即時負載
 * - 第三層（TEDS 13.0 結構基準）：年度點源／線源／面源排放背景（絕不宣稱單小時精確排放佔比）
 */

import {
  getMoenvAreaForCounty,
  normalizeTaiwanCounty,
  type MoenvAirAreaName,
} from './air-area-map';
import { splitForecastContentByDate, toTaipeiDate } from './forecast-dates';
import { parseTaipeiTimeToIso } from './freshness';
import {
  FORECAST_SOURCE_ATTRIBUTION,
  normalizeAqfForecast,
  normalizeSandstormForecast,
  parseSandstormImpactAreas,
  type AirForecastDayEntry,
  type AirForecastFile,
  type CemsSummaryFile,
  type CountyCemsSummary,
  type PlantCemsSummary,
} from './moenv-normalizer';
import { resolvePlantIdAlias } from './power-plant-cems-map';
import {
  attributeCountyWeather,
  average,
  ATTRIBUTION_THRESHOLDS,
  resolveLocalWind,
  selectLocalWindStations,
  summarizeSynopticWind,
  type RegionalAttribution,
  type SynopticWindSummary,
  type WeatherSignal,
  type WeatherSignalKind,
} from './regional-attribution';
import type {
  CountyEmissionShare,
  PollutantReading,
  ReadingMetricKey,
  StationType,
} from './types';

export interface StationReadingInput {
  name: string;
  type: StationType;
  reading: PollutantReading;
}

export interface NearbyPowerPlantInput {
  id: string;
  name: string;
  shortName?: string;
  fuel?: string;
  loadPct: number;
  isUpwind?: boolean;
  sameCounty?: boolean;
  distanceKm?: number;
}

export interface StationFingerprintResult {
  /** 平均風速（m/s）；全部測站缺值時為 null，不得當成靜風 */
  avgWindSpeed: number | null;
  weakWindStagnation: boolean;
  trafficDominance: boolean;
  trafficNo2Delta: number | null;
  trafficCoDelta: number | null;
  photochemicalOzone: boolean;
  industrialSulfur: boolean;
  industrialSo2Delta: number | null;
  dominantSignals: string[];
}

export interface AttributionBadge {
  id: string;
  label: string;
  category: 'atmosphere' | 'realtime' | 'structure';
  tone: 'good' | 'info' | 'warn' | 'alert';
}

export interface NearbyPlantObservation {
  id: string;
  name: string;
  shortName: string;
  fuel?: string;
  loadPct: number;
  isUpwind: boolean;
  sameCounty: boolean;
  cemsStatus?: PlantCemsSummary['status'];
  cemsOperatingStacks?: number;
}

export interface CountyAirAttributionResult {
  countyName: string;
  areaName: MoenvAirAreaName | null;
  /** 沒有 AQI 觀測時為 null，此時不判斷空氣好壞也不給成因 */
  aqi: number | null;
  isCleanAir: boolean;
  /** 最多 3 個優先推手徽章（避免資訊過載） */
  badges: AttributionBadge[];
  /** 分頁一單卡用的天氣類徽章：最多 2 枚，不含標題已說過的內容與 CEMS、電廠類 */
  weatherBadges: AttributionBadge[];
  /** 高齡與一般民眾友善的一句話白話結論 */
  headline: string;
  /** 給地圖小視窗第 3 頁使用的 3 行精簡證據摘要 */
  compactSummary: [string, string, string];
  /** 給主頁詳細區塊使用的三層結構化資料 */
  layers: {
    atmosphere: {
      areaName: MoenvAirAreaName | null;
      todayForecast: AirForecastDayEntry | null;
      /** 分區天氣歸因：該縣市適用的訊號、全臺概況與預報核對結果 */
      regional: RegionalAttribution;
      synopticWind: SynopticWindSummary;
      /** 沙塵公告生效且涵蓋該縣市所屬空品區 */
      sandstormActive: boolean;
      sandstormTitle: string;
      officialContentExcerpt: string;
      sourceUpdatedAt: string | null;
    };
    realtimeObservation: {
      fingerprint: StationFingerprintResult;
      cemsCounty: CountyCemsSummary | null;
      nearbyPowerPlants: NearbyPlantObservation[];
      hasCemsAnomaly: boolean;
      summaryBullets: string[];
    };
    tedsBaseline: {
      share: CountyEmissionShare | null;
      dominantSource: 'point' | 'line' | 'area' | null;
      dominantLabel: string;
      note: string;
    };
  };
  scientificNotice: string;
}

export const ATTRIBUTION_SCIENTIFIC_NOTICE =
  '單一時段空品受氣象擴散、跨境傳輸與多源化學反應共同影響；本系統區分「官方預報大氣推手」、「此刻即時觀測（測站／CEMS／機組負載）」與「TEDS 13.0 年度結構基準」，不推估單小時精確排放佔比。';

function round1(v: number): number {
  return Math.round((v + Number.EPSILON) * 10) / 10;
}

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/**
 * 整合 AQF_P_01 與 SANDST_P_01 原始回應，建立標準 R2 `data/air/forecast.json` 酬載。
 */
export function buildAirForecastPayload(params: {
  aqfPayload?: unknown;
  sandstormPayload?: unknown;
  fetchedAt: string;
  nowMs?: number;
  dataMode?: 'seed' | 'live';
}): AirForecastFile & { hasAnyData: boolean } {
  const fetchedAt = parseTaipeiTimeToIso(params.fetchedAt) ?? params.fetchedAt;
  const fetchedMs = Date.parse(fetchedAt);
  const nowMs = params.nowMs ?? (Number.isFinite(fetchedMs) ? fetchedMs : Date.now());
  const aqf = normalizeAqfForecast(params.aqfPayload ?? [], nowMs);
  const sandstorm = normalizeSandstormForecast(params.sandstormPayload ?? [], nowMs);

  // 取兩支官方來源中較新之發布時間
  const timeCandidates = [aqf.sourceUpdatedAt, sandstorm.publishTime].filter(
    (v): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v))
  );
  let sourceUpdatedAt: string | null = null;
  let maxMs = Number.NEGATIVE_INFINITY;
  for (const iso of timeCandidates) {
    const ms = Date.parse(iso);
    if (ms > maxMs) {
      maxMs = ms;
      sourceUpdatedAt = iso;
    }
  }

  return {
    hasAnyData: aqf.valid || Boolean(sandstorm.publishTime),
    schemaVersion: '1.0',
    dataMode: params.dataMode ?? 'live',
    fetchedAt,
    sourceUpdatedAt,
    content: aqf.content,
    contentByDate: aqf.contentByDate,
    areas: aqf.areas,
    sandstorm,
    sourceAttribution: FORECAST_SOURCE_ATTRIBUTION,
  };
}

function parseHourNumber(hour?: number | string | null): number | null {
  if (typeof hour === 'number' && Number.isFinite(hour)) {
    return Math.max(0, Math.min(23, Math.floor(hour)));
  }
  if (typeof hour === 'string') {
    const match = /^\s*(\d{1,2})/.exec(hour);
    if (match) {
      const n = Number(match[1]);
      if (Number.isInteger(n) && n >= 0 && n <= 23) return n;
    }
  }
  return null;
}

/**
 * 測站化學指紋判定：
 * 1. 微風滯留訊號（平均風速 < 2.0 m/s）
 * 2. 交通測站主導訊號（交通站 NO2/CO 顯著高於一般站，或通勤尖峰偏高）
 * 3. 臭氧訊號（只看實測 O3；預報的主污染物不是實測，不得列入）
 * 4. 工業硫氧化物訊號（工業站 SO2 顯著高於一般站或整體 SO2 偏高）
 */
export function analyzeStationFingerprint(input: {
  countyReading: PollutantReading;
  stations?: readonly StationReadingInput[];
  hour?: number | string | null;
}): StationFingerprintResult {
  const stations = input.stations ?? [];
  const hourNum = parseHourNumber(input.hour);

  const windValues =
    stations.length > 0
      ? stations
          .filter((s) => !s.reading.missing?.includes('ws'))
          .map((s) => s.reading.ws)
          .filter((v) => Number.isFinite(v))
      : input.countyReading.missing?.includes('ws')
        ? []
        : [input.countyReading.ws];
  // 門檻比較用未四捨五入的平均值，顯示時才取一位小數
  const meanWindSpeed = average(windValues);
  const avgWindSpeed = meanWindSpeed === null ? null : round1(meanWindSpeed);
  const weakWindStagnation =
    meanWindSpeed !== null && meanWindSpeed < ATTRIBUTION_THRESHOLDS.weakWindSpeed;

  const byType: Record<StationType, PollutantReading[]> = {
    general: [],
    traffic: [],
    industrial: [],
    background: [],
  };
  for (const st of stations) {
    byType[st.type].push(st.reading);
  }

  const avgMetric = (list: PollutantReading[], key: ReadingMetricKey): number | null => {
    const valid = list.filter((r) => !r.missing?.includes(key));
    if (valid.length === 0) return null;
    return valid.reduce((s, r) => s + r[key], 0) / valid.length;
  };

  const genNo2 = avgMetric(byType.general, 'no2');
  const genCo = avgMetric(byType.general, 'co');
  const genSo2 = avgMetric(byType.general, 'so2');
  const trafNo2 = avgMetric(byType.traffic, 'no2');
  const trafCo = avgMetric(byType.traffic, 'co');
  const indSo2 = avgMetric(byType.industrial, 'so2');

  const trafficNo2Delta =
    trafNo2 !== null && genNo2 !== null ? round1(trafNo2 - genNo2) : null;
  const trafficCoDelta =
    trafCo !== null && genCo !== null ? round2(trafCo - genCo) : null;
  const industrialSo2Delta =
    indSo2 !== null && genSo2 !== null ? round1(indSo2 - genSo2) : null;

  const isRushHour =
    hourNum !== null && ((hourNum >= 7 && hourNum <= 9) || (hourNum >= 17 && hourNum <= 19));
  const trafficVsGeneralHigh =
    (trafficNo2Delta !== null &&
      genNo2 !== null &&
      trafficNo2Delta >= 4 &&
      (genNo2 <= 0 || trafNo2! / genNo2 >= 1.25)) ||
    (trafficCoDelta !== null &&
      genCo !== null &&
      trafficCoDelta >= 0.15 &&
      (genCo <= 0 || trafCo! / genCo >= 1.3));
  const rushHourElevated =
    isRushHour && (input.countyReading.no2 >= 22 || input.countyReading.co >= 0.6);
  const trafficDominance = trafficVsGeneralHigh || rushHourElevated;

  const isAfternoon = hourNum !== null && hourNum >= 11 && hourNum <= 18;
  const photochemicalOzone =
    !input.countyReading.missing?.includes('o3') &&
    ((isAfternoon && input.countyReading.o3 >= 55) || input.countyReading.o3 >= 65);

  const industrialSulfur =
    (industrialSo2Delta !== null && industrialSo2Delta >= 1.5 && (indSo2 ?? 0) >= 3.5) ||
    input.countyReading.so2 >= 4.5;

  const dominantSignals: string[] = [];
  if (weakWindStagnation) dominantSignals.push(`風速偏弱（${avgWindSpeed} m/s）`);
  if (trafficDominance) {
    dominantSignals.push(
      trafficNo2Delta !== null && trafficNo2Delta >= 4
        ? `交通測站 NO2 較一般站高 +${trafficNo2Delta} ppb`
        : `通勤尖峰交通排放訊號（NO2 ${round1(input.countyReading.no2)} ppb）`
    );
  }
  if (photochemicalOzone) {
    dominantSignals.push(`實測臭氧偏高（O3 ${Math.round(input.countyReading.o3)} ppb）`);
  }
  if (industrialSulfur) {
    dominantSignals.push(
      industrialSo2Delta !== null && industrialSo2Delta >= 1.5
        ? `工業測站 SO2 較一般站高 +${industrialSo2Delta} ppb`
        : `固定燃燒硫氧化物偏高（SO2 ${round1(input.countyReading.so2)} ppb）`
    );
  }

  return {
    avgWindSpeed,
    weakWindStagnation,
    trafficDominance,
    trafficNo2Delta,
    trafficCoDelta,
    photochemicalOzone,
    industrialSulfur,
    industrialSo2Delta,
    dominantSignals,
  };
}

function summarizeOfficialExcerpt(content: string): string {
  const cleaned = (content || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.length <= 92) return cleaned;
  const firstSentence = cleaned.split(/[。；]/)[0]?.trim() ?? '';
  if (firstSentence.length >= 16 && firstSentence.length <= 92) {
    return `${firstSentence}。`;
  }
  return `${cleaned.slice(0, 88)}…`;
}

function getDominantTeds(share: CountyEmissionShare | null): {
  dominantSource: 'point' | 'line' | 'area' | null;
  dominantLabel: string;
} {
  if (!share) return { dominantSource: null, dominantLabel: '暫無結構基準資料' };
  const ranked: Array<{ key: 'point' | 'line' | 'area'; label: string; pct: number }> = [
    { key: 'point', label: `點源（電廠與工廠 ${share.point}%）`, pct: share.point },
    { key: 'line', label: `線源（汽機車交通 ${share.line}%）`, pct: share.line },
    { key: 'area', label: `面源（營建餐飲揚塵 ${share.area}%）`, pct: share.area },
  ];
  ranked.sort((a, b) => b.pct - a.pct);
  return {
    dominantSource: ranked[0].key,
    dominantLabel: ranked[0].label,
  };
}

/**
 * 依觀測小時選當日預報：中午前用「上午」、12 時起用「下午」，沒有對應時段才用「全日」。
 * 只有另一個時段的預報時回傳 null，不拿來代替。
 */
function selectDayForecast(
  entries: readonly AirForecastDayEntry[],
  date: string,
  hour: number | null
): AirForecastDayEntry | null {
  const sameDay = entries.filter((e) => e.forecastDate === date);
  const period = hour === null ? null : hour < 12 ? '上午' : '下午';
  return (
    sameDay.find((e) => e.timePeriod === period) ??
    sameDay.find((e) => e.timePeriod === '全日') ??
    null
  );
}

/** 天氣類徽章：保留語氣（hedged）一律不使用 alert */
const SIGNAL_BADGES: Record<
  Exclude<WeatherSignalKind, 'dispersed'>,
  { label: string; hedgedLabel: string; tone: AttributionBadge['tone'] }
> = {
  external: { label: '境外污染移入', hedgedLabel: '可能有境外污染', tone: 'alert' },
  accumulation: { label: '在地排放不易散開', hedgedLabel: '在地排放可能不易散', tone: 'warn' },
  surface_dust: { label: '地表揚塵', hedgedLabel: '可能有地表揚塵', tone: 'warn' },
  ozone: { label: '預報臭氧偏高', hedgedLabel: '預報臭氧可能偏高', tone: 'warn' },
  fog: { label: '有霧或低雲', hedgedLabel: '可能有霧或低雲', tone: 'info' },
};
const SIGNAL_PRIORITY = ['external', 'accumulation', 'surface_dust', 'ozone', 'fog'] as const;

/** 單一天氣訊號的短標籤，保留「可能」語氣 */
export function describeWeatherSignal(signal: Pick<WeatherSignal, 'kind' | 'hedged'>): string {
  if (signal.kind === 'dispersed') return signal.hedged ? '擴散條件可能良好' : '擴散條件良好';
  const { label, hedgedLabel } = SIGNAL_BADGES[signal.kind];
  return signal.hedged ? hedgedLabel : label;
}

const MAX_BADGES = 3;
const MAX_WEATHER_BADGES = 2;

/** 同類訊號合併：任一來源語氣肯定（含實測）即視為肯定；沒有該訊號時為 null。 */
function mergeSignal(
  regional: RegionalAttribution,
  kind: WeatherSignalKind
): { hedged: boolean } | null {
  const matched = regional.signals.filter((s) => s.kind === kind);
  return matched.length > 0 ? { hedged: matched.every((s) => s.hedged) } : null;
}

interface WeatherHeadline {
  text: string;
  /** 主句已說明的天氣訊號，單卡徽章不再重複 */
  covered: readonly WeatherSignalKind[];
}

/** 沒有天氣訊號不等於沒有天氣因素，只說明預報有沒有提到。 */
function describeNoSignal(hasForecast: boolean): string {
  return hasForecast ? '預報沒有特別提到這裡的原因' : '目前沒有預報可以說明原因';
}

/**
 * 天氣主句（結論先行）；AQI 數字由介面另外顯示。
 * 預報與實測矛盾時只記在 `regional.basis`，不佔標題。
 */
function buildWeatherHeadline(params: {
  aqi: number | null;
  windSpeed: number | null;
  regional: RegionalAttribution;
  hasForecast: boolean;
  isPast: boolean;
}): WeatherHeadline {
  const { aqi, windSpeed, regional, isPast } = params;
  const say = (text: string, ...covered: WeatherSignalKind[]): WeatherHeadline => ({
    text,
    covered,
  });
  if (aqi === null) {
    return say(`${isPast ? '這天' : '目前'}沒有 AQI 觀測資料，先不判斷空氣好壞和原因。`);
  }
  const day = isPast ? '這天' : '今天';
  if (aqi <= ATTRIBUTION_THRESHOLDS.elevatedAqi) {
    const reason =
      windSpeed !== null && windSpeed >= ATTRIBUTION_THRESHOLDS.dispersingWindSpeed
        ? '風幫忙吹散了髒空氣'
        : '髒空氣沒有積在這裡';
    return say(`${day}空氣不錯，${reason}${isPast ? '' : '，適合出門走走'}。`);
  }

  const opening = `${day}空氣${aqi <= ATTRIBUTION_THRESHOLDS.unhealthyAqi ? '普通' : '較差'}`;
  const external = mergeSignal(regional, 'external');
  const accumulation = mergeSignal(regional, 'accumulation');
  const dust = mergeSignal(regional, 'surface_dust');
  const ozone = mergeSignal(regional, 'ozone');
  if (external && accumulation) {
    return say(
      '兩件事疊在一起：可能有境外污染移入，在地排放也不容易散開。',
      'external',
      'accumulation'
    );
  }
  if (accumulation) {
    return say(
      `${opening}，在地排放的髒空氣${accumulation.hedged ? '可能' : ''}不容易散開。`,
      'accumulation'
    );
  }
  if (external) {
    return say(`${opening}，預報提到${external.hedged ? '可能' : ''}有境外污染移入。`, 'external');
  }
  if (dust) {
    return say(`${opening}，預報提到${dust.hedged ? '可能' : ''}有地表揚塵。`, 'surface_dust');
  }
  if (ozone) return say(`${opening}，預報提到臭氧${ozone.hedged ? '可能' : ''}偏高。`, 'ozone');
  if (mergeSignal(regional, 'dispersed')) {
    return say(`${opening}，但預報說擴散條件不錯，原因還不明確。`, 'dispersed');
  }
  if (mergeSignal(regional, 'fog')) {
    return say(`${opening}，預報提到有霧或低雲，污染原因還不明確。`, 'fog');
  }
  return say(`${opening}，${describeNoSignal(params.hasForecast)}，先看實測數值。`);
}

/**
 * 三層空品成因整合歸因主函式：
 * 同時輸出精簡 3 行摘要（地圖小視窗第 3 頁）與完整三層詳細物件（主頁分析面板）。
 */
export function buildCountyAirAttribution(params: {
  countyName: string;
  reading: PollutantReading;
  /** 該縣市測站 */
  stations?: readonly StationReadingInput[];
  /** 全臺測站當小時讀值（以測站名稱為鍵），供判定綜觀風型 */
  stationsByName?: Record<string, PollutantReading>;
  /** 全臺縣市當小時讀值，供上風區對照 */
  counties?: Record<string, PollutantReading>;
  /** 觀測日期 YYYY-MM-DD；省略時視為預報抓取當日。查看歷史日期時務必傳入。 */
  date?: string | null;
  /** 觀測日不是今天（臺北時區）時傳 true：文案改用「這天」，且一律不套用預報 */
  isPast?: boolean;
  hour?: number | string | null;
  forecast?: AirForecastFile | null;
  cems?: CemsSummaryFile | null;
  nearbyPlants?: readonly NearbyPowerPlantInput[];
  tedsShare?: CountyEmissionShare | null;
}): CountyAirAttributionResult {
  const countyName = normalizeTaiwanCounty(params.countyName) ?? params.countyName.trim();
  const areaName = getMoenvAreaForCounty(countyName);
  // 缺值時 aqi 欄位以 0 填補，不得當成空氣良好
  const aqi =
    params.reading.missing?.includes('aqi') || !Number.isFinite(params.reading.aqi)
      ? null
      : Math.round(params.reading.aqi);
  const isCleanAir = aqi !== null && aqi <= ATTRIBUTION_THRESHOLDS.elevatedAqi;

  // 預報檔只有最新一份：觀測日不是預報抓取當日（臺北日期）時，不輸出任何預報成因、原文或沙塵標籤
  const isPast = params.isPast ?? false;
  const forecastDate = toTaipeiDate(params.forecast?.fetchedAt);
  const forecast =
    !isPast &&
    params.forecast &&
    forecastDate &&
    (params.date ?? forecastDate) === forecastDate
      ? params.forecast
      : null;
  const todayForecast =
    forecast && forecastDate && areaName
      ? selectDayForecast(
          forecast.areas?.[areaName] ?? [],
          forecastDate,
          parseHourNumber(params.hour)
        )
      : null;
  const contentByDate =
    forecast?.contentByDate ??
    splitForecastContentByDate(forecast?.content ?? '', forecast?.sourceUpdatedAt);
  const observedContent = (forecastDate && contentByDate[forecastDate]) || '';
  // 重新判讀公告文字，避免沿用舊檔中被誤判為生效的「無顯著影響」公告
  const sandstorm = forecast?.sandstorm;
  const sandstormActive = Boolean(
    areaName &&
      sandstorm?.active &&
      parseSandstormImpactAreas(
        `${sandstorm.title}。${sandstorm.content}`,
        sandstorm.areas ?? []
      ).includes(areaName)
  );

  const synopticWind = summarizeSynopticWind(params.stationsByName ?? {});
  const regional = attributeCountyWeather({
    countyName,
    reading: params.reading,
    stations: params.stations,
    forecastText: observedContent,
    synopticWind,
    counties: params.counties,
    isPast,
  });
  const localWind = resolveLocalWind(countyName, params.reading, params.stations);

  const localStations = selectLocalWindStations(countyName, params.stations ?? []);
  const fingerprint = analyzeStationFingerprint({
    countyReading: params.reading,
    stations: localStations.length > 0 ? localStations : params.stations,
    hour: params.hour,
  });

  const cemsCounty = params.cems?.byCounty?.[countyName] ?? null;
  const hasCemsAnomaly = Boolean(
    cemsCounty &&
      (cemsCounty.exceededCount > 0 ||
        cemsCounty.nearLimitCount > 0 ||
        cemsCounty.flareAbnormalCount > 0)
  );

  const nearbyPowerPlants: NearbyPlantObservation[] = (params.nearbyPlants ?? [])
    .slice(0, 4)
    .map((p) => {
      const canonicalPlantId = resolvePlantIdAlias(p.id) ?? p.id;
      const plantCems = params.cems?.byPlant?.[canonicalPlantId];
      return {
        id: canonicalPlantId,
        name: p.name,
        shortName: p.shortName ?? p.name.replace(/電廠$/, ''),
        fuel: p.fuel,
        loadPct: Math.round(p.loadPct),
        isUpwind: Boolean(p.isUpwind),
        sameCounty: Boolean(p.sameCounty),
        ...(plantCems
          ? {
              cemsStatus: plantCems.status,
              cemsOperatingStacks: plantCems.operatingStacks,
            }
          : {}),
      };
    });

  const upwindHighLoadPlants = nearbyPowerPlants.filter(
    (p) => (p.isUpwind || p.sameCounty) && p.loadPct >= 75
  );

  // 組裝優先推手徽章（整體最多 3 個、天氣類最多 2 個，避免資訊過載）
  const badges: AttributionBadge[] = [];
  const pushBadge = (badge: AttributionBadge) => {
    if (badges.length >= MAX_BADGES) return;
    if (badges.some((b) => b.id === badge.id)) return;
    badges.push(badge);
  };

  const weatherBadges: AttributionBadge[] = [];
  if (isCleanAir) {
    weatherBadges.push({
      id: 'clean_dispersion',
      label:
        localWind.speed !== null && localWind.speed >= ATTRIBUTION_THRESHOLDS.dispersingWindSpeed
          ? '有風幫忙・空品清新'
          : '空品清新',
      category: 'atmosphere',
      tone: 'good',
    });
  }
  if (aqi !== null) {
    if (sandstormActive) {
      weatherBadges.push({
        id: 'sandstorm',
        label: '沙塵公告生效',
        category: 'atmosphere',
        tone: 'alert',
      });
    }
    // 與實測矛盾的預報訊號已由 attributeCountyWeather() 剔除，只留在 basis
    if (!isCleanAir) {
      for (const kind of SIGNAL_PRIORITY) {
        const merged = mergeSignal(regional, kind);
        // 實測臭氧已偏高時改用下方的即時徽章，不重複
        if (!merged || (kind === 'ozone' && fingerprint.photochemicalOzone)) continue;
        const { label, hedgedLabel, tone } = SIGNAL_BADGES[kind];
        weatherBadges.push({
          id: kind,
          label: merged.hedged ? hedgedLabel : label,
          category: 'atmosphere',
          tone: merged.hedged && tone === 'alert' ? 'warn' : tone,
        });
      }
    }
    if (
      !isCleanAir &&
      fingerprint.weakWindStagnation &&
      !weatherBadges.some((b) => b.id === 'accumulation')
    ) {
      weatherBadges.push({
        id: 'weak_wind',
        label: `風速偏弱 ${fingerprint.avgWindSpeed} m/s`,
        category: 'realtime',
        tone: 'info',
      });
    }
  }
  const [firstWeather, secondWeather] = weatherBadges.slice(0, MAX_WEATHER_BADGES);

  if (firstWeather) pushBadge(firstWeather);
  if (aqi !== null && cemsCounty) {
    if (cemsCounty.exceededCount > 0) {
      pushBadge({
        id: 'cems_exceeded',
        label: `煙囪超標 ${cemsCounty.exceededCount} 筆`,
        category: 'realtime',
        tone: 'alert',
      });
    } else if (!isCleanAir && cemsCounty.flareAbnormalCount > 0) {
      pushBadge({
        id: 'flare_abnormal',
        label: `燃燒塔異常 ${cemsCounty.flareAbnormalCount} 座`,
        category: 'realtime',
        tone: 'alert',
      });
    } else if (!isCleanAir && cemsCounty.nearLimitCount > 0) {
      pushBadge({
        id: 'cems_near_limit',
        label: `煙囪接近上限 ${cemsCounty.nearLimitCount} 筆`,
        category: 'realtime',
        tone: 'warn',
      });
    }
  }
  if (secondWeather) pushBadge(secondWeather);

  if (isCleanAir) {
    if (cemsCounty && cemsCounty.exceededCount === 0 && cemsCounty.operatingStacks.total > 0) {
      pushBadge({
        id: 'cems_normal',
        label: `CEMS ${cemsCounty.operatingStacks.total} 支正常`,
        category: 'realtime',
        tone: 'good',
      });
    }
  } else if (aqi !== null) {
    if (fingerprint.photochemicalOzone) {
      pushBadge({
        id: 'photochemical_ozone',
        label: '實測臭氧偏高',
        category: 'realtime',
        tone: 'warn',
      });
    }
    if (fingerprint.trafficDominance) {
      pushBadge({
        id: 'traffic_dominance',
        label: '交通測站偏高',
        category: 'realtime',
        tone: 'warn',
      });
    }
    if (upwindHighLoadPlants.length > 0) {
      const topPlant = upwindHighLoadPlants[0];
      pushBadge({
        id: `upwind_plant_${topPlant.id}`,
        label: `${topPlant.shortName}上風高載 ${topPlant.loadPct}%`,
        category: 'realtime',
        tone: 'info',
      });
    }
    if (badges.length === 0) {
      pushBadge({
        id: 'cause_unclear',
        label: '原因尚不明確',
        category: 'realtime',
        tone: 'info',
      });
    }
  }

  // 即時觀測要點清單
  const summaryBullets: string[] = [];
  for (const sig of fingerprint.dominantSignals) {
    summaryBullets.push(sig);
  }
  if (cemsCounty) {
    if (cemsCounty.exceededCount > 0) {
      const top = cemsCounty.exceededItems[0];
      summaryBullets.push(
        `本縣市 CEMS 偵測 ${cemsCounty.exceededCount} 筆超標（如 ${top.abbr} ${top.polNo} ${top.itemDesc}）`
      );
    } else if (cemsCounty.nearLimitCount > 0) {
      summaryBullets.push(
        `本縣市 CEMS 運轉 ${cemsCounty.operatingStacks.total} 支煙囪，無超標但有 ${cemsCounty.nearLimitCount} 筆接近標準上限`
      );
    } else if (cemsCounty.operatingStacks.total > 0) {
      summaryBullets.push(
        `本縣市 CEMS 運轉 ${cemsCounty.operatingStacks.total} 支煙囪（發電 ${cemsCounty.operatingStacks.power}／工業 ${cemsCounty.operatingStacks.industry}／焚化 ${cemsCounty.operatingStacks.incinerator}），目前均在標準內`
      );
    }
    if (cemsCounty.flareAbnormalCount > 0) {
      summaryBullets.push(`廢氣燃燒塔異常 ${cemsCounty.flareAbnormalCount} 座`);
    }
  }
  if (upwindHighLoadPlants.length > 0) {
    const p = upwindHighLoadPlants[0];
    summaryBullets.push(
      `鄰近上風／同縣市${p.name}即時負載 ${p.loadPct}%${p.cemsStatus === 'exceeded' ? '（CEMS 異常）' : p.cemsStatus === 'near_limit' ? '（CEMS 接近上限）' : ''}`
    );
  }

  // 白話結論：天氣主句 ＋ 最多兩項即時訊號另成第二句
  const extras: string[] = [];
  if (aqi !== null && sandstormActive) extras.push('環境部公告境外沙塵影響這一帶');
  if (aqi !== null && cemsCounty && cemsCounty.exceededCount > 0) {
    extras.push(`境內有 ${cemsCounty.exceededCount} 筆煙囪監測超標`);
  }
  if (aqi !== null && !isCleanAir) {
    if (fingerprint.photochemicalOzone) extras.push('現場測到臭氧偏高');
    if (fingerprint.trafficDominance) extras.push('交通排放訊號偏高');
  }
  const hasForecast = observedContent !== '';
  const weatherHeadline = buildWeatherHeadline({
    aqi,
    windSpeed: localWind.speed,
    regional,
    hasForecast,
    isPast,
  });
  const headline =
    weatherHeadline.text + (extras.length > 0 ? `另外，${extras.slice(0, 2).join('，')}。` : '');
  // 空氣良好與沙塵公告必定已寫進標題
  const saidInHeadline = new Set<string>([
    'clean_dispersion',
    'sandstorm',
    ...weatherHeadline.covered,
  ]);

  const tedsShare = params.tedsShare ?? null;
  const { dominantSource, dominantLabel } = getDominantTeds(tedsShare);
  const tedsNote = tedsShare
    ? `依環境部 TEDS 13.0 年度清冊，${countyName}長期排放結構以${dominantLabel}為主（點源 ${tedsShare.point}%・線源 ${tedsShare.line}%・面源 ${tedsShare.area}%）；此為年度背景，非此刻單小時比例。`
    : '尚無該縣市 TEDS 13.0 年度結構基準資料。';

  // 簡易版 3 行證據摘要（供地圖小視窗第 3 頁直接使用）
  const weatherLabels = weatherBadges
    .filter((b) => b.id !== 'clean_dispersion')
    .slice(0, MAX_WEATHER_BADGES)
    .map((b) => b.label)
    .join('、');
  let atmosphereText: string;
  if (aqi === null) {
    atmosphereText = '目前沒有 AQI 觀測，不判讀天氣成因';
  } else if (isCleanAir) {
    atmosphereText = `目前沒有明顯污染累積${weatherLabels ? `（${weatherLabels}）` : ''}`;
  } else {
    atmosphereText = weatherLabels || describeNoSignal(hasForecast);
  }
  const line1Atm = `大氣推手：${atmosphereText}${
    aqi !== null && todayForecast?.aqi != null ? `（預報 AQI ${todayForecast.aqi}）` : ''
  }。`;

  const line2Obs =
    summaryBullets.length > 0
      ? `此刻觀測：${summaryBullets.slice(0, 2).join('；')}。`
      : `此刻觀測：${fingerprint.avgWindSpeed !== null ? `風速 ${fingerprint.avgWindSpeed} m/s，` : ''}測站與固定源暫無明顯異常訊號。`;

  const line3Teds = tedsShare
    ? `結構基準（TEDS 13.0 年度）：點源 ${tedsShare.point}%・線源 ${tedsShare.line}%・面源 ${tedsShare.area}%。`
    : '結構基準（TEDS 13.0 年度）：暫無資料。';

  return {
    countyName,
    areaName,
    aqi,
    isCleanAir,
    badges,
    weatherBadges: weatherBadges
      .filter((b) => !saidInHeadline.has(b.id))
      .slice(0, MAX_WEATHER_BADGES),
    headline,
    compactSummary: [line1Atm, line2Obs, line3Teds],
    layers: {
      atmosphere: {
        areaName,
        todayForecast,
        regional,
        synopticWind,
        sandstormActive,
        sandstormTitle: sandstorm?.title ?? '',
        officialContentExcerpt: summarizeOfficialExcerpt(observedContent),
        sourceUpdatedAt: forecast?.sourceUpdatedAt ?? null,
      },
      realtimeObservation: {
        fingerprint,
        cemsCounty,
        nearbyPowerPlants,
        hasCemsAnomaly,
        summaryBullets,
      },
      tedsBaseline: {
        share: tedsShare,
        dominantSource,
        dominantLabel,
        note: tedsNote,
      },
    },
    scientificNotice: ATTRIBUTION_SCIENTIFIC_NOTICE,
  };
}
