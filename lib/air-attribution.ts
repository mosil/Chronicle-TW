/**
 * 共用三層式空品成因歸因引擎（零瀏覽器相依、純函式）
 *
 * 嚴格遵守科學誠實原則：
 * - 第一層（即時大氣推手）：環境部 AQF_P_01 官方成因預報 ＋ SANDST_P_01 沙塵公告
 * - 第二層（此刻即時觀測）：縣市測站化學指紋 ＋ CEMS 煙囪／燃燒塔 ＋ 鄰近火力電廠即時負載
 * - 第三層（TEDS 13.0 結構基準）：年度點源／線源／面源排放背景（絕不宣稱單小時精確排放佔比）
 */

import {
  getMoenvAreaForCounty,
  normalizeTaiwanCounty,
  type MoenvAirAreaName,
} from './air-area-map';
import { parseTaipeiTimeToIso } from './freshness';
import {
  FORECAST_SOURCE_ATTRIBUTION,
  normalizeAqfForecast,
  normalizeSandstormForecast,
  type AirForecastDayEntry,
  type AirForecastFile,
  type AtmosphericDriverId,
  type AtmosphericDriverTag,
  type CemsSummaryFile,
  type CountyCemsSummary,
  type PlantCemsSummary,
  type SandstormNotice,
} from './moenv-normalizer';
import { resolvePlantIdAlias } from './power-plant-cems-map';
import type { CountyEmissionShare, PollutantReading, StationType } from './types';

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
  avgWindSpeed: number;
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
  aqi: number;
  isCleanAir: boolean;
  /** 最多 3 個優先推手徽章（避免資訊過載） */
  badges: AttributionBadge[];
  /** 高齡與一般民眾友善的一句話白話結論 */
  headline: string;
  /** 給地圖小視窗第 3 頁使用的 3 行精簡證據摘要 */
  compactSummary: [string, string, string];
  /** 給主頁詳細區塊使用的三層結構化資料 */
  layers: {
    atmosphere: {
      areaName: MoenvAirAreaName | null;
      todayForecast: AirForecastDayEntry | null;
      driverTags: AtmosphericDriverTag[];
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

const DRIVER_RULES: ReadonlyArray<{
  id: AtmosphericDriverId;
  label: string;
  shortLabel: string;
  severity: 'info' | 'warn' | 'alert';
  patterns: ReadonlyArray<{ label: string; re: RegExp }>;
}> = [
  {
    id: 'transboundary_dust',
    label: '境外移入／沙塵',
    shortLabel: '境外／沙塵',
    severity: 'alert',
    patterns: [
      { label: '境外移入', re: /境外(?:污染|移入|傳輸|影響)/ },
      { label: '沙塵', re: /沙塵|霾害/ },
      { label: '東北季風挾帶', re: /(?:東北季風|大陸冷氣團|冷高壓)[^。；，]{0,12}(?:挾帶|移入|南下)/ },
    ],
  },
  {
    id: 'leeward_stagnation',
    label: '偏東風背風側擴散差',
    shortLabel: '背風擴散差',
    severity: 'warn',
    patterns: [
      { label: '背風側', re: /背風側|背風面|下風處/ },
      { label: '擴散條件差', re: /擴散條件(?:較)?(?:差|不佳|偏弱)|易累積污染物|污染物易累積/ },
      { label: '偏東風／高壓迴流', re: /偏東風|高壓迴流|微弱風場|風速(?:偏)?弱/ },
    ],
  },
  {
    id: 'photochemical_ozone',
    label: '午後光化臭氧',
    shortLabel: '午後臭氧',
    severity: 'warn',
    patterns: [
      { label: '光化作用', re: /光化(?:作用|反應)/ },
      { label: '臭氧易上升', re: /臭氧(?:濃度)?(?:易|偏)?(?:上升|升高|偏高)|O3/ },
    ],
  },
  {
    id: 'fog_inversion',
    label: '濃霧逆溫累積',
    shortLabel: '濃霧逆溫',
    severity: 'warn',
    patterns: [
      { label: '濃霧／低雲', re: /濃霧|低雲|清晨[^。；]{0,6}霧/ },
      { label: '逆溫／輻射冷卻', re: /逆溫|輻射冷卻|垂直擴散受限/ },
    ],
  },
  {
    id: 'river_dust',
    label: '河川揚塵',
    shortLabel: '河川揚塵',
    severity: 'warn',
    patterns: [
      { label: '河川揚塵', re: /河川揚塵|揚塵現象|地表風速增強[^。；]{0,10}揚塵/ },
      { label: '特定溪流揚塵', re: /(?:濁水溪|卑南溪|高屏溪|大安溪|大甲溪)[^。；]{0,8}揚塵/ },
    ],
  },
  {
    id: 'northeast_monsoon',
    label: '東北季風影響',
    shortLabel: '東北季風',
    severity: 'info',
    patterns: [{ label: '東北季風', re: /東北季風|東北風/ }],
  },
];

function round1(v: number): number {
  return Math.round((v + Number.EPSILON) * 10) / 10;
}

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/**
 * 規則式大氣推手擷取：從環境部 AQF_P_01 Content 與 SANDST_P_01 抽出結構化推手標籤。
 */
export function extractForecastDriverTags(
  content: string,
  sandstorm?: Pick<SandstormNotice, 'active' | 'title' | 'content'> | null
): AtmosphericDriverTag[] {
  const combined = `${content || ''} ${sandstorm?.active ? `${sandstorm.title} ${sandstorm.content}` : ''}`.trim();
  const tags: AtmosphericDriverTag[] = [];

  for (const rule of DRIVER_RULES) {
    const matchedKeywords: string[] = [];
    if (rule.id === 'transboundary_dust' && sandstorm?.active) {
      matchedKeywords.push('環境部48小時內沙塵公告');
    }
    for (const pat of rule.patterns) {
      if (pat.re.test(combined)) {
        matchedKeywords.push(pat.label);
      }
    }
    if (matchedKeywords.length > 0) {
      tags.push({
        id: rule.id,
        label: rule.label,
        shortLabel: rule.shortLabel,
        severity: rule.severity,
        matchedKeywords,
      });
    }
  }

  return tags;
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
  const aqf = normalizeAqfForecast(params.aqfPayload ?? []);
  const sandstorm = normalizeSandstormForecast(
    params.sandstormPayload ?? [],
    params.nowMs ?? Date.now()
  );

  const driverTags = extractForecastDriverTags(aqf.content, sandstorm);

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
    fetchedAt: parseTaipeiTimeToIso(params.fetchedAt) ?? params.fetchedAt,
    sourceUpdatedAt,
    content: aqf.content,
    driverTags,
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
 * 3. 午後光化臭氧訊號（指標污染物為 O3，或午後 O3 偏高）
 * 4. 工業硫氧化物訊號（工業站 SO2 顯著高於一般站或整體 SO2 偏高）
 */
export function analyzeStationFingerprint(input: {
  countyReading: PollutantReading;
  stations?: readonly StationReadingInput[];
  hour?: number | string | null;
  majorPollutant?: string | null;
}): StationFingerprintResult {
  const stations = input.stations ?? [];
  const hourNum = parseHourNumber(input.hour);

  const windValues =
    stations.length > 0
      ? stations.map((s) => s.reading.ws).filter((v) => Number.isFinite(v))
      : [input.countyReading.ws];
  const avgWindSpeed =
    windValues.length > 0
      ? round1(windValues.reduce((s, v) => s + v, 0) / windValues.length)
      : round1(input.countyReading.ws);
  const weakWindStagnation = avgWindSpeed < 2.0;

  const byType: Record<StationType, PollutantReading[]> = {
    general: [],
    traffic: [],
    industrial: [],
    background: [],
  };
  for (const st of stations) {
    byType[st.type].push(st.reading);
  }

  const avgMetric = (list: PollutantReading[], key: keyof PollutantReading): number | null => {
    if (list.length === 0) return null;
    return list.reduce((s, r) => s + r[key], 0) / list.length;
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
  const majorIsOzone = Boolean(input.majorPollutant && /臭氧|O3/i.test(input.majorPollutant));
  const photochemicalOzone =
    majorIsOzone ||
    (isAfternoon && input.countyReading.o3 >= 55) ||
    input.countyReading.o3 >= 65;

  const industrialSulfur =
    (industrialSo2Delta !== null && industrialSo2Delta >= 1.5 && (indSo2 ?? 0) >= 3.5) ||
    input.countyReading.so2 >= 4.5;

  const dominantSignals: string[] = [];
  if (weakWindStagnation) dominantSignals.push(`微風滯留（風速 ${avgWindSpeed} m/s）`);
  if (trafficDominance) {
    dominantSignals.push(
      trafficNo2Delta !== null && trafficNo2Delta >= 4
        ? `交通測站 NO2 較一般站高 +${trafficNo2Delta} ppb`
        : `通勤尖峰交通排放訊號（NO2 ${round1(input.countyReading.no2)} ppb）`
    );
  }
  if (photochemicalOzone) {
    dominantSignals.push(`午後光化臭氧偏高（O3 ${Math.round(input.countyReading.o3)} ppb）`);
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
 * 三層空品成因整合歸因主函式：
 * 同時輸出精簡 3 行摘要（地圖小視窗第 3 頁）與完整三層詳細物件（主頁分析面板）。
 */
export function buildCountyAirAttribution(params: {
  countyName: string;
  reading: PollutantReading;
  stations?: readonly StationReadingInput[];
  hour?: number | string | null;
  forecast?: AirForecastFile | null;
  cems?: CemsSummaryFile | null;
  nearbyPlants?: readonly NearbyPowerPlantInput[];
  tedsShare?: CountyEmissionShare | null;
}): CountyAirAttributionResult {
  const countyName = normalizeTaiwanCounty(params.countyName) ?? params.countyName.trim();
  const areaName = getMoenvAreaForCounty(countyName);
  const aqi = Math.round(params.reading.aqi);
  const isCleanAir = aqi <= 50;

  const areaEntries = areaName && params.forecast?.areas ? (params.forecast.areas[areaName] ?? []) : [];
  const todayForecast = areaEntries[0] ?? null;
  const driverTags =
    params.forecast?.driverTags && params.forecast.driverTags.length > 0
      ? params.forecast.driverTags
      : params.forecast
        ? extractForecastDriverTags(params.forecast.content, params.forecast.sandstorm)
        : [];
  const sandstormActive = Boolean(params.forecast?.sandstorm?.active);

  const fingerprint = analyzeStationFingerprint({
    countyReading: params.reading,
    stations: params.stations,
    hour: params.hour,
    majorPollutant: todayForecast?.majorPollutant ?? null,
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

  // 組裝優先推手徽章（嚴格最多 3 個，避免資訊過載）
  const badges: AttributionBadge[] = [];
  const pushBadge = (badge: AttributionBadge) => {
    if (badges.length >= 3) return;
    if (badges.some((b) => b.id === badge.id)) return;
    badges.push(badge);
  };

  if (isCleanAir) {
    pushBadge({
      id: 'clean_dispersion',
      label: '擴散良好・空品清新',
      category: 'atmosphere',
      tone: 'good',
    });
    if (driverTags.some((t) => t.id === 'northeast_monsoon')) {
      pushBadge({
        id: 'northeast_monsoon',
        label: '東北季風吹拂',
        category: 'atmosphere',
        tone: 'info',
      });
    }
    if (cemsCounty && cemsCounty.exceededCount > 0) {
      pushBadge({
        id: 'cems_exceeded',
        label: `煙囪超標 ${cemsCounty.exceededCount} 筆`,
        category: 'realtime',
        tone: 'alert',
      });
    } else if (cemsCounty && cemsCounty.operatingStacks.total > 0) {
      pushBadge({
        id: 'cems_normal',
        label: `CEMS ${cemsCounty.operatingStacks.total} 支正常`,
        category: 'realtime',
        tone: 'good',
      });
    }
  } else {
    // 空氣普通／偏高時：依風險優先順序挑選最多 3 個實際命中證據
    if (sandstormActive || driverTags.some((t) => t.id === 'transboundary_dust')) {
      pushBadge({
        id: 'transboundary_dust',
        label: sandstormActive ? '境外沙塵公告生效' : '境外移入影響',
        category: 'atmosphere',
        tone: 'alert',
      });
    }
    if (cemsCounty && cemsCounty.exceededCount > 0) {
      pushBadge({
        id: 'cems_exceeded',
        label: `煙囪超標 ${cemsCounty.exceededCount} 筆`,
        category: 'realtime',
        tone: 'alert',
      });
    } else if (cemsCounty && cemsCounty.flareAbnormalCount > 0) {
      pushBadge({
        id: 'flare_abnormal',
        label: `燃燒塔異常 ${cemsCounty.flareAbnormalCount} 座`,
        category: 'realtime',
        tone: 'alert',
      });
    } else if (cemsCounty && cemsCounty.nearLimitCount > 0) {
      pushBadge({
        id: 'cems_near_limit',
        label: `煙囪接近上限 ${cemsCounty.nearLimitCount} 筆`,
        category: 'realtime',
        tone: 'warn',
      });
    }

    if (fingerprint.weakWindStagnation) {
      pushBadge({
        id: 'weak_wind',
        label: `微風滯留 ${fingerprint.avgWindSpeed} m/s`,
        category: 'realtime',
        tone: 'warn',
      });
    }
    if (driverTags.some((t) => t.id === 'leeward_stagnation')) {
      pushBadge({
        id: 'leeward_stagnation',
        label: '背風側擴散差',
        category: 'atmosphere',
        tone: 'warn',
      });
    }
    if (fingerprint.photochemicalOzone || driverTags.some((t) => t.id === 'photochemical_ozone')) {
      pushBadge({
        id: 'photochemical_ozone',
        label: '午後光化臭氧',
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
        id: 'moderate_local',
        label: '境內一般累積',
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

  // 一句話白話結論（區分空氣良好 vs 偏高，嚴禁捏造即時比例）
  let headline: string;
  if (isCleanAir) {
    headline =
      cemsCounty && cemsCounty.exceededCount > 0
        ? `${countyName}目前大氣擴散條件良好（AQI ${aqi}），整體空氣清新；惟境內 CEMS 仍有 ${cemsCounty.exceededCount} 筆煙囪連線超標可持續關注。`
        : `${countyName}目前大氣擴散條件良好（AQI ${aqi}），整體空氣清新，無明顯污染累積現象。`;
  } else {
    const reasons: string[] = [];
    if (sandstormActive) {
      reasons.push('受環境部公告之境外沙塵影響');
    } else if (driverTags.length > 0) {
      reasons.push(`預報顯示受${driverTags.slice(0, 2).map((t) => t.label).join('與')}影響`);
    }
    if (fingerprint.weakWindStagnation) {
      reasons.push(`當地微風滯留（${fingerprint.avgWindSpeed} m/s）`);
    }
    if (fingerprint.photochemicalOzone) {
      reasons.push('午後光化臭氧生成顯著');
    } else if (fingerprint.trafficDominance) {
      reasons.push('交通測站通勤排放訊號偏高');
    }
    if (cemsCounty && cemsCounty.exceededCount > 0) {
      reasons.push(`境內 CEMS 另有 ${cemsCounty.exceededCount} 筆煙囪連線超標`);
    } else if (upwindHighLoadPlants.length > 0) {
      reasons.push(`上風處${upwindHighLoadPlants[0].name}高載運轉（${upwindHighLoadPlants[0].loadPct}%）`);
    }

    headline =
      reasons.length > 0
        ? `${countyName}目前 AQI ${aqi}，即時觀測指向${reasons.slice(0, 3).join('，並伴隨')}。`
        : `${countyName}目前 AQI ${aqi}，屬境內常態排放與大氣擴散變化所致，建議留意後續風場轉變。`;
  }

  const tedsShare = params.tedsShare ?? null;
  const { dominantSource, dominantLabel } = getDominantTeds(tedsShare);
  const tedsNote = tedsShare
    ? `依環境部 TEDS 13.0 年度清冊，${countyName}長期排放結構以${dominantLabel}為主（點源 ${tedsShare.point}%・線源 ${tedsShare.line}%・面源 ${tedsShare.area}%）；此為年度背景，非此刻單小時比例。`
    : '尚無該縣市 TEDS 13.0 年度結構基準資料。';

  // 簡易版 3 行證據摘要（供地圖小視窗第 3 頁直接使用）
  const line1Atm = isCleanAir
    ? `大氣推手：${areaName ?? countyName}擴散條件佳${driverTags.length > 0 ? `（${driverTags[0].shortLabel}）` : ''}，無明顯累積。`
    : `大氣推手：${
        sandstormActive
          ? '境外沙塵公告生效'
          : driverTags.length > 0
            ? driverTags
                .slice(0, 2)
                .map((t) => t.label)
                .join('、')
            : `${areaName ?? countyName}大氣擴散條件平緩`
      }${todayForecast?.aqi ? `（預報 AQI ${todayForecast.aqi}）` : ''}。`;

  const line2Obs =
    summaryBullets.length > 0
      ? `此刻觀測：${summaryBullets.slice(0, 2).join('；')}。`
      : `此刻觀測：風速 ${fingerprint.avgWindSpeed} m/s，測站與固定源暫無明顯異常訊號。`;

  const line3Teds = tedsShare
    ? `結構基準（TEDS 13.0 年度）：點源 ${tedsShare.point}%・線源 ${tedsShare.line}%・面源 ${tedsShare.area}%。`
    : '結構基準（TEDS 13.0 年度）：暫無資料。';

  return {
    countyName,
    areaName,
    aqi,
    isCleanAir,
    badges,
    headline,
    compactSummary: [line1Atm, line2Obs, line3Teds],
    layers: {
      atmosphere: {
        areaName,
        todayForecast,
        driverTags,
        sandstormActive,
        sandstormTitle: params.forecast?.sandstorm?.title ?? '',
        officialContentExcerpt: summarizeOfficialExcerpt(params.forecast?.content ?? ''),
        sourceUpdatedAt: params.forecast?.sourceUpdatedAt ?? null,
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
