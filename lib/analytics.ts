import { buildCountyAirAttribution, type CountyAirAttributionResult } from './air-attribution';
import { AIR_QUALITY_ZONES, normalizeCountyName } from './air-quality';
import {
  calculateAnnualCigarettes,
  calculateAQHI,
  calculateGoodAirScore,
} from './healthMetrics';
import {
  getCountyHourlySeries,
  getHourSnapshot,
  getStationsForCounty,
  SOURCES_AND_PLANTS,
  TERMS_AGGREGATE,
  type CountyHourlyPoint,
} from './dataset';
import type { AirForecastFile } from './moenv-normalizer';
import { readMetric, readWindDirection } from './reading';
import type {
  AirQualityZoneId,
  CountyEmissionShare,
  CountySubPeriodStats,
  HourSnapshot,
  PollutantReading,
  PowerPlantMeta,
  ReadingMetricKey,
  SeasonAlignMode,
  StationType,
  TermBaselineMetrics,
  TermId,
  TermMetricKey,
  TimeSlot,
} from './types';

export const WINTER_MONTHS = [10, 11, 12, 1, 2, 3]; // 1-indexed months (Oct - Mar)
export const ALL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function round1(val: number): number {
  return Math.round((val + Number.EPSILON) * 10) / 10;
}

function round0(val: number): number {
  return Math.round(val);
}

function getMonthlyArray(stats: TermBaselineMetrics, metric: TermMetricKey): number[] {
  if (metric === 'pm25') return stats.monthlyPm25;
  if (metric === 'aqi') return stats.monthlyAqi;
  return stats.monthlyO3;
}

/**
 * Resolves the aligned mean concentration for a given term & seasonal alignment mode.
 */
export function getAlignedTermMetricValue(
  stats: TermBaselineMetrics,
  metric: TermMetricKey,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[] = WINTER_MONTHS
): number {
  if (seasonMode === 'full') {
    if (metric === 'pm25') return stats.pm25Avg;
    if (metric === 'aqi') return stats.aqiAvg;
    return stats.o3Avg;
  }
  if (seasonMode === 'winter') {
    if (metric === 'pm25') return stats.pm25WinterAvg;
    if (metric === 'aqi') return stats.aqiWinterAvg;
    return stats.o3WinterAvg;
  }

  // Custom same-month alignment
  return averageMonths(
    getMonthlyArray(stats, metric),
    resolveAlignedMonths(seasonMode, selectedMonths)
  );
}

/** 所選對齊方式涵蓋的月份 */
function resolveAlignedMonths(seasonMode: SeasonAlignMode, selectedMonths: number[]): number[] {
  if (seasonMode === 'full') return ALL_MONTHS;
  if (seasonMode === 'winter') return WINTER_MONTHS;
  const valid = ALL_MONTHS.filter((m) => selectedMonths.includes(m));
  return valid.length > 0 ? valid : ALL_MONTHS;
}

function averageMonths(monthly: number[], months: number[]): number {
  return round1(months.reduce((sum, m) => sum + monthly[m - 1], 0) / months.length);
}

export function getAlignedTermNo2(
  stats: TermBaselineMetrics,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[] = WINTER_MONTHS
): number {
  if (seasonMode === 'full') return stats.no2Avg;
  if (seasonMode === 'winter') return stats.no2WinterAvg;
  return averageMonths(stats.monthlyNo2, resolveAlignedMonths(seasonMode, selectedMonths));
}

/** AQHI 換算用的 O3 全日平均；畫面上的 O3 是每日最大 8 小時平均，兩者不可混用 */
function getAlignedHourlyO3(
  stats: TermBaselineMetrics,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[]
): number {
  if (seasonMode === 'full') return stats.o3HourlyAvg;
  if (seasonMode === 'winter') return stats.o3HourlyWinterAvg;
  return averageMonths(stats.monthlyO3Hourly, resolveAlignedMonths(seasonMode, selectedMonths));
}

function computeMonthlyScores(stats: TermBaselineMetrics): number[] {
  return stats.monthlyPm25.map((pm25, i) =>
    calculateGoodAirScore(
      calculateAQHI({ pm25, o3: stats.monthlyO3Hourly[i], no2: stats.monthlyNo2[i] })
    )
  );
}

function computeAlignedCitizenTermStats(
  stats: TermBaselineMetrics,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[]
): { score: number; aqhi: number; annualCigs: number; pm25: number } {
  const pm25 = getAlignedTermMetricValue(stats, 'pm25', seasonMode, selectedMonths);
  const o3 = getAlignedHourlyO3(stats, seasonMode, selectedMonths);
  const no2 = getAlignedTermNo2(stats, seasonMode, selectedMonths);
  const aqhi = calculateAQHI({ pm25, o3, no2 });
  const score = calculateGoodAirScore(aqhi);
  const annualCigs = calculateAnnualCigarettes(pm25);
  return { score, aqhi, annualCigs, pm25 };
}

/**
 * 所選月份內平均每年的超標天數（AQI > 100、AQI > 150）。
 * 以每年天數比較，未滿四年的任期才不會因為天數少而看起來像改善。
 */
export function getAlignedExceedanceDays(
  stats: TermBaselineMetrics,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[] = WINTER_MONTHS
): { over100: number; over150: number } {
  const months = resolveAlignedMonths(seasonMode, selectedMonths);
  const total = (monthly: number[]) => round1(months.reduce((sum, m) => sum + monthly[m - 1], 0));
  return { over100: total(stats.monthlyOver100Days), over150: total(stats.monthlyOver150Days) };
}

/**
 * Calculates improvement percentage where positive = concentration dropped (improved),
 * negative = concentration increased (worsened).
 */
export function computeImprovementPct(valueA: number, valueB: number): number {
  if (valueA <= 0) return 0;
  return round1(((valueA - valueB) / valueA) * 100);
}

export interface TermComparisonResult {
  countyName: string;
  zoneId: Exclude<AirQualityZoneId, 'all'>;
  zoneLabel: string;
  termA: TermId;
  termB: TermId;
  metric: TermMetricKey;
  seasonMode: SeasonAlignMode;
  selectedMonths: number[];
  mayorA: string;
  mayorB: string;
  periodA: string;
  periodB: string;
  valueA: number;
  valueB: number;
  delta: number; // B - A (negative means improved)
  improvementPct: number; // Positive means improved
  over100A: number;
  over100B: number;
  over100Delta: number;
  over150A: number;
  over150B: number;
  over150Delta: number;
  nationalA: number;
  nationalB: number;
  nationalImprovementPct: number;
  zoneA: number;
  zoneB: number;
  zoneImprovementPct: number;
  excessVsNationalPts: number; // County improvement % - National improvement % (positive = outperformed national trend)
  excessVsZonePts: number; // County improvement % - Same-Zone improvement %
  monthlyA: number[];
  monthlyB: number[];
  // Citizen-perspective term metrics (v1.3 Section 4.3 dual view)
  scoreA: number;
  scoreB: number;
  scoreDelta: number; // Positive = improved (higher Good Air Score)
  nationalScoreA: number;
  nationalScoreB: number;
  nationalScoreDelta: number;
  zoneScoreA: number;
  zoneScoreB: number;
  zoneScoreDelta: number;
  annualCigsA: number;
  annualCigsB: number;
  annualCigsDelta: number; // Negative = fewer cigarettes (improved)
  monthlyScoreA: number[];
  monthlyScoreB: number[];
  subPeriods: CountySubPeriodStats[];
}

export function computeTermComparison(
  countyName: string,
  termA: TermId,
  termB: TermId,
  metric: TermMetricKey,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[] = WINTER_MONTHS
): TermComparisonResult | null {
  const canonical = normalizeCountyName(countyName);
  const record = TERMS_AGGREGATE.counties[canonical];
  if (!record) return null;

  const statsA = record.terms[termA];
  const statsB = record.terms[termB];
  const natA = TERMS_AGGREGATE.nationalBaseline[termA];
  const natB = TERMS_AGGREGATE.nationalBaseline[termB];
  const zoneBaseA = TERMS_AGGREGATE.zoneBaselines[record.zone][termA];
  const zoneBaseB = TERMS_AGGREGATE.zoneBaselines[record.zone][termB];
  if (!statsA || !statsB || !natA || !natB || !zoneBaseA || !zoneBaseB) return null;

  const valueA = getAlignedTermMetricValue(statsA, metric, seasonMode, selectedMonths);
  const valueB = getAlignedTermMetricValue(statsB, metric, seasonMode, selectedMonths);
  const delta = round1(valueB - valueA);
  const improvementPct = computeImprovementPct(valueA, valueB);

  const nationalA = getAlignedTermMetricValue(natA, metric, seasonMode, selectedMonths);
  const nationalB = getAlignedTermMetricValue(natB, metric, seasonMode, selectedMonths);
  const nationalImprovementPct = computeImprovementPct(nationalA, nationalB);

  const zoneA = getAlignedTermMetricValue(zoneBaseA, metric, seasonMode, selectedMonths);
  const zoneB = getAlignedTermMetricValue(zoneBaseB, metric, seasonMode, selectedMonths);
  const zoneImprovementPct = computeImprovementPct(zoneA, zoneB);

  const exA = getAlignedExceedanceDays(statsA, seasonMode, selectedMonths);
  const exB = getAlignedExceedanceDays(statsB, seasonMode, selectedMonths);

  const citizenA = computeAlignedCitizenTermStats(statsA, seasonMode, selectedMonths);
  const citizenB = computeAlignedCitizenTermStats(statsB, seasonMode, selectedMonths);
  const natCitizenA = computeAlignedCitizenTermStats(natA, seasonMode, selectedMonths);
  const natCitizenB = computeAlignedCitizenTermStats(natB, seasonMode, selectedMonths);
  const zoneCitizenA = computeAlignedCitizenTermStats(zoneBaseA, seasonMode, selectedMonths);
  const zoneCitizenB = computeAlignedCitizenTermStats(zoneBaseB, seasonMode, selectedMonths);

  const zoneLabel = AIR_QUALITY_ZONES.find((z) => z.id === record.zone)?.label ?? '臺灣';

  return {
    countyName: canonical,
    zoneId: record.zone,
    zoneLabel,
    termA,
    termB,
    metric,
    seasonMode,
    selectedMonths,
    mayorA: statsA.mayor,
    mayorB: statsB.mayor,
    periodA: `${statsA.start} ~ ${statsA.end}`,
    periodB: `${statsB.start} ~ ${statsB.end}`,
    valueA,
    valueB,
    delta,
    improvementPct,
    over100A: exA.over100,
    over100B: exB.over100,
    over100Delta: round1(exB.over100 - exA.over100),
    over150A: exA.over150,
    over150B: exB.over150,
    over150Delta: round1(exB.over150 - exA.over150),
    nationalA,
    nationalB,
    nationalImprovementPct,
    zoneA,
    zoneB,
    zoneImprovementPct,
    excessVsNationalPts: round1(improvementPct - nationalImprovementPct),
    excessVsZonePts: round1(improvementPct - zoneImprovementPct),
    monthlyA: getMonthlyArray(statsA, metric),
    monthlyB: getMonthlyArray(statsB, metric),
    scoreA: citizenA.score,
    scoreB: citizenB.score,
    scoreDelta: citizenB.score - citizenA.score,
    nationalScoreA: natCitizenA.score,
    nationalScoreB: natCitizenB.score,
    nationalScoreDelta: natCitizenB.score - natCitizenA.score,
    zoneScoreA: zoneCitizenA.score,
    zoneScoreB: zoneCitizenB.score,
    zoneScoreDelta: zoneCitizenB.score - zoneCitizenA.score,
    annualCigsA: citizenA.annualCigs,
    annualCigsB: citizenB.annualCigs,
    annualCigsDelta: citizenB.annualCigs - citizenA.annualCigs,
    monthlyScoreA: computeMonthlyScores(statsA),
    monthlyScoreB: computeMonthlyScores(statsB),
    subPeriods: record.subPeriods ?? [],
  };
}

export interface SubPeriodComparisonResult {
  subA: CountySubPeriodStats;
  subB: CountySubPeriodStats;
  valueA: number;
  valueB: number;
  delta: number;
  improvementPct: number;
  annualizedOver100A: number;
  annualizedOver100B: number;
  annualizedOver150A: number;
  annualizedOver150B: number;
  /** 沒有涵蓋所選月份的子期間；非空時不可比較，以免把季節差異當成改善 */
  uncoveredSubs: CountySubPeriodStats[];
}

export function computeSubPeriodComparison(
  countyName: string,
  subAId: string,
  subBId: string,
  metric: TermMetricKey,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[] = WINTER_MONTHS
): SubPeriodComparisonResult | null {
  const canonical = normalizeCountyName(countyName);
  const subPeriods = TERMS_AGGREGATE.counties[canonical]?.subPeriods ?? [];
  const subA = subPeriods.find((s) => s.id === subAId);
  const subB = subPeriods.find((s) => s.id === subBId);
  if (!subA || !subB) return null;

  const valueA = getAlignedTermMetricValue(subA, metric, seasonMode, selectedMonths);
  const valueB = getAlignedTermMetricValue(subB, metric, seasonMode, selectedMonths);
  const exA = getAlignedExceedanceDays(subA, seasonMode, selectedMonths);
  const exB = getAlignedExceedanceDays(subB, seasonMode, selectedMonths);

  const months = resolveAlignedMonths(seasonMode, selectedMonths);

  return {
    subA,
    subB,
    valueA,
    valueB,
    delta: round1(valueB - valueA),
    improvementPct: computeImprovementPct(valueA, valueB),
    annualizedOver100A: exA.over100,
    annualizedOver100B: exB.over100,
    annualizedOver150A: exA.over150,
    annualizedOver150B: exB.over150,
    uncoveredSubs: [subA, subB].filter((sub) => !months.every((m) => sub.observedMonths.includes(m))),
  };
}

/**
 * Converts a mayoral term aggregate into a WatercolorMap-compatible HourSnapshot
 * so the pop-up paper-craft map renders all 22 counties smoothly.
 *
 * o3Basis：畫 O3 地圖用每日最大 8 小時平均；換算好空氣分數（AQHI）須用全日平均。
 */
export function buildTermSnapshotForMap(
  termId: TermId,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[] = WINTER_MONTHS,
  o3Basis: 'max8h' | 'hourly' = 'max8h'
): HourSnapshot {
  const counties: Record<string, PollutantReading> = {};

  for (const [countyName, record] of Object.entries(TERMS_AGGREGATE.counties)) {
    const stats = record.terms[termId];
    if (!stats) continue;
    const pm25 = getAlignedTermMetricValue(stats, 'pm25', seasonMode, selectedMonths);
    const aqi = getAlignedTermMetricValue(stats, 'aqi', seasonMode, selectedMonths);
    const o3 =
      o3Basis === 'hourly'
        ? getAlignedHourlyO3(stats, seasonMode, selectedMonths)
        : getAlignedTermMetricValue(stats, 'o3', seasonMode, selectedMonths);
    const no2 = getAlignedTermNo2(stats, seasonMode, selectedMonths);

    counties[countyName] = {
      aqi,
      pm25,
      pm10: 0,
      o3,
      no2,
      so2: 0,
      co: 0,
      wd: 0,
      ws: 0,
      missing: ['pm10', 'so2', 'co', 'wd', 'ws'],
    };
  }

  return { counties, stations: {} };
}

export interface CountyExcessRankRow {
  countyName: string;
  zoneLabel: string;
  valueA: number;
  valueB: number;
  improvementPct: number;
  excessVsNationalPts: number;
  over100Delta: number;
  scoreA: number;
  scoreB: number;
  scoreDelta: number;
  annualCigsA: number;
  annualCigsB: number;
  annualCigsDelta: number;
}

export function rankCountiesByExcessImprovement(
  termA: TermId,
  termB: TermId,
  metric: TermMetricKey,
  seasonMode: SeasonAlignMode,
  selectedMonths: number[] = WINTER_MONTHS
): CountyExcessRankRow[] {
  const rows: CountyExcessRankRow[] = [];
  for (const countyName of Object.keys(TERMS_AGGREGATE.counties)) {
    const res = computeTermComparison(
      countyName,
      termA,
      termB,
      metric,
      seasonMode,
      selectedMonths
    );
    if (!res) continue;
    rows.push({
      countyName: res.countyName,
      zoneLabel: res.zoneLabel,
      valueA: res.valueA,
      valueB: res.valueB,
      improvementPct: res.improvementPct,
      excessVsNationalPts: res.excessVsNationalPts,
      over100Delta: res.over100Delta,
      scoreA: res.scoreA,
      scoreB: res.scoreB,
      scoreDelta: res.scoreDelta,
      annualCigsA: res.annualCigsA,
      annualCigsB: res.annualCigsB,
      annualCigsDelta: res.annualCigsDelta,
    });
  }
  rows.sort((a, b) => b.excessVsNationalPts - a.excessVsNationalPts);
  return rows;
}

/* ============================================================================
 * MODULE B: POLLUTION SOURCE DETECTIVE (污染成因偵探分析)
 * ========================================================================== */

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineDistanceKm(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number
): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Geographic forward bearing (0° = N, 90° = E, 180° = S, 270° = W) from point 1 to point 2.
 */
export function computeBearingDeg(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number
): number {
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

function angularDiffDeg(a: number, b: number): number {
  const d = Math.abs(((a - b + 540) % 360) - 180);
  return d;
}

export interface StationTypeGroupAvg {
  type: StationType;
  count: number;
  /** 該類測站全部缺值的測項；數值以 0 填補，僅為相容既有介面，不得顯示或比較 */
  missing?: Array<'pm25' | 'no2' | 'so2' | 'aqi'>;
  pm25: number;
  no2: number;
  so2: number;
  aqi: number;
}

export interface UpwindPlantCorrelation {
  plant: PowerPlantMeta;
  loadPct: number;
  statusLabel: '滿載運轉' | '中載運轉' | '降載減排';
  distanceKm: number;
  bearingFromPlantToCounty: number;
  isUpwind: boolean;
  sameCounty: boolean;
}

export interface PollutionSourceAnalysis {
  countyName: string;
  zoneLabel: string;
  date: string;
  hour: string;
  currentReading: PollutantReading;
  teds: CountyEmissionShare;
  hourlySeries: CountyHourlyPoint[];
  trafficPeakInsight: {
    hasDoublePeak: boolean;
    /** 當日全部缺測時為 null */
    peakHour: string | null;
    peakNo2: number | null;
    peakCo: number | null;
    summary: string;
  };
  industrialSo2Insight: {
    /** 當日全部缺測時為 null */
    peakHour: string | null;
    peakSo2: number | null;
    elevated: boolean;
    summary: string;
  };
  stationGroupAverages: StationTypeGroupAvg[];
  trafficIncrementPm25: number | null;
  trafficIncrementNo2: number | null;
  industrialIncrementPm25: number | null;
  industrialIncrementSo2: number | null;
  /** 背景測站 PM2.5，僅供參考，不得據此推論其他縣市受境外影響；缺值為 null */
  backgroundReference: {
    fugueiPm25: number | null;
    matsuPm25: number | null;
  };
  powerPlantCorrelations: UpwindPlantCorrelation[];
}

interface HourlyPeak {
  hour: string;
  value: number;
}

function mean(values: readonly number[]): number {
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function buildTrafficPeakInsight(
  peakNo2: HourlyPeak | null,
  peakCo: number | null,
  hasDoublePeak: boolean
): PollutionSourceAnalysis['trafficPeakInsight'] {
  if (peakNo2 === null) {
    return {
      hasDoublePeak: false,
      peakHour: null,
      peakNo2: null,
      peakCo,
      summary: '當日 NO2 缺測，無法判斷通勤影響。',
    };
  }
  const no2 = round1(peakNo2.value);
  const coText = peakCo === null ? '' : `、CO 最高 ${Math.round(peakCo * 100) / 100} ppm`;
  return {
    hasDoublePeak,
    peakHour: peakNo2.hour,
    peakNo2: no2,
    peakCo: peakCo === null ? null : Math.round(peakCo * 100) / 100,
    summary: hasDoublePeak
      ? `尖峰時段（07–09、17–19 時）NO2 均值高於離峰，呈現明顯通勤交通雙峰指紋（最高 ${no2} ppb）。`
      : `全天 NO2 變化較平緩（最高 ${no2} ppb${coText}），交通尖峰疊加效應相對溫和。`,
  };
}

function buildSo2Insight(
  peakSo2: HourlyPeak | null
): PollutionSourceAnalysis['industrialSo2Insight'] {
  if (peakSo2 === null) {
    return {
      peakHour: null,
      peakSo2: null,
      elevated: false,
      summary: '當日 SO2 缺測，無法判斷燃煤與工業影響。',
    };
  }
  const so2 = round1(peakSo2.value);
  const elevated = so2 >= 3.2;
  return {
    peakHour: peakSo2.hour,
    peakSo2: so2,
    elevated,
    summary: elevated
      ? `SO2 最高達 ${so2} ppb（${peakSo2.hour}:00），具固定燃燒源／重工業排放特徵。`
      : `SO2 全天維持低檔（最高 ${so2} ppb），燃煤與重工業固定煙氣影響有限。`,
  };
}

export function analyzePollutionSources(
  countyName: string,
  date: string,
  hour: string
): PollutionSourceAnalysis | null {
  const canonical = normalizeCountyName(countyName);
  const snapshot = getHourSnapshot({ date, hour });
  const currentReading = snapshot?.counties[canonical];
  if (!snapshot || !currentReading) return null;

  const teds = SOURCES_AND_PLANTS.tedsShares[canonical] ?? { point: 25, line: 40, area: 35 };
  const hourlySeries = getCountyHourlySeries(date, canonical);
  const stations = getStationsForCounty(canonical);

  // 1. Traffic 24h NO2 & CO rush-hour analysis (07-09 and 17-19)
  let peakNo2: HourlyPeak | null = null;
  let peakCo: number | null = null;
  let peakSo2: HourlyPeak | null = null;
  const rushNo2Values: number[] = [];
  const offPeakNo2Values: number[] = [];

  for (const pt of hourlySeries) {
    const no2 = readMetric(pt.reading, 'no2');
    const co = readMetric(pt.reading, 'co');
    const so2 = readMetric(pt.reading, 'so2');
    if (co !== null && (peakCo === null || co > peakCo)) peakCo = co;
    if (so2 !== null && (peakSo2 === null || so2 > peakSo2.value)) {
      peakSo2 = { hour: pt.hour, value: so2 };
    }
    if (no2 === null) continue;
    if (peakNo2 === null || no2 > peakNo2.value) peakNo2 = { hour: pt.hour, value: no2 };
    const h = Number(pt.hour);
    if ((h >= 7 && h <= 9) || (h >= 17 && h <= 19)) {
      rushNo2Values.push(no2);
    } else {
      offPeakNo2Values.push(no2);
    }
  }

  // 尖峰與離峰都要有實測值才比較，不以缺測填補的 0 推論
  const hasDoublePeak =
    rushNo2Values.length > 0 &&
    offPeakNo2Values.length > 0 &&
    mean(rushNo2Values) > 0 &&
    mean(rushNo2Values) >= mean(offPeakNo2Values) * 1.12;

  // 2. Station-type comparison within county
  const grouped: Record<StationType, PollutantReading[]> = {
    general: [],
    traffic: [],
    industrial: [],
    background: [],
  };
  for (const st of stations) {
    const r = snapshot.stations[st.name];
    if (r) grouped[st.type].push(r);
  }

  // 缺值測項以 0 填補，平均時須排除；某類全缺時為 null，不進入比較
  const groupAvg = (type: StationType, key: ReadingMetricKey): number | null => {
    const valid = grouped[type].filter((r) => !r.missing?.includes(key));
    return valid.length > 0
      ? round1(valid.reduce((s, r) => s + r[key], 0) / valid.length)
      : null;
  };
  const stationGroupAverages: StationTypeGroupAvg[] = (
    ['general', 'traffic', 'industrial', 'background'] as StationType[]
  )
    // 介面以 PM2.5 長條比較各類測站，PM2.5 全缺的類別不列入
    .filter((type) => groupAvg(type, 'pm25') !== null)
    .map((type) => {
      const keys = ['pm25', 'no2', 'so2', 'aqi'] as const;
      const missing = keys.filter((k) => groupAvg(type, k) === null);
      return {
        type,
        count: grouped[type].length,
        ...(missing.length > 0 ? { missing } : {}),
        pm25: groupAvg(type, 'pm25') ?? 0,
        no2: groupAvg(type, 'no2') ?? 0,
        so2: groupAvg(type, 'so2') ?? 0,
        aqi: round0(groupAvg(type, 'aqi') ?? 0),
      };
    });

  const increment = (type: StationType, key: ReadingMetricKey): number | null => {
    const target = groupAvg(type, key);
    const general = groupAvg('general', key);
    return target !== null && general !== null ? round1(target - general) : null;
  };
  const trafficIncrementPm25 = increment('traffic', 'pm25');
  const trafficIncrementNo2 = increment('traffic', 'no2');
  const industrialIncrementPm25 = increment('industrial', 'pm25');
  const industrialIncrementSo2 = increment('industrial', 'so2');

  // 3. 背景測站參考（富貴角、馬祖）
  const stationPm25 = (name: string): number | null => {
    const reading = snapshot.stations[name];
    return reading && !reading.missing?.includes('pm25') ? reading.pm25 : null;
  };

  // 4. Thermal power plant upwind/downwind correlation
  // Representative county coordinates = average of its monitoring stations
  const countyLon =
    stations.length > 0
      ? stations.reduce((s, st) => s + st.lon, 0) / stations.length
      : 120.7;
  const countyLat =
    stations.length > 0
      ? stations.reduce((s, st) => s + st.lat, 0) / stations.length
      : 23.8;

  // Meteorological wind direction `wd` is where wind blows FROM.
  // So wind blows TOWARD `(wd + 180) % 360`.
  // 風向缺測或靜風時無從判斷上下風，不列任何上風電廠
  const windFrom = readWindDirection(currentReading);
  const windFlowToward = windFrom === null ? null : (windFrom + 180) % 360;

  const powerPlantCorrelations: UpwindPlantCorrelation[] = SOURCES_AND_PLANTS.powerPlants
    .map((plant) => {
      const loadPct = snapshot.plantLoads?.[plant.id] ?? plant.defaultLoadPct;
      const statusLabel: UpwindPlantCorrelation['statusLabel'] =
        loadPct >= 80 ? '滿載運轉' : loadPct >= 60 ? '中載運轉' : '降載減排';
      const distanceKm = round1(haversineDistanceKm(plant.lon, plant.lat, countyLon, countyLat));
      const bearingFromPlantToCounty = round0(
        computeBearingDeg(plant.lon, plant.lat, countyLon, countyLat)
      );
      const sameCounty = plant.county === canonical;
      // Upwind if plume travels within ±44° toward the county within 115 km (or same county & <= 40 km)
      const isUpwind =
        windFlowToward !== null &&
        ((distanceKm <= 115 &&
          angularDiffDeg(bearingFromPlantToCounty, windFlowToward) <= 44) ||
          (sameCounty && distanceKm <= 38));

      return {
        plant,
        loadPct,
        statusLabel,
        distanceKm,
        bearingFromPlantToCounty,
        isUpwind,
        sameCounty,
      };
    })
    .sort((a, b) => {
      if (a.isUpwind !== b.isUpwind) return a.isUpwind ? -1 : 1;
      return a.distanceKm - b.distanceKm;
    });

  const zoneId = TERMS_AGGREGATE.counties[canonical]?.zone ?? 'north';
  const zoneLabel = AIR_QUALITY_ZONES.find((z) => z.id === zoneId)?.label ?? '臺灣';

  return {
    countyName: canonical,
    zoneLabel,
    date,
    hour,
    currentReading,
    teds,
    hourlySeries,
    trafficPeakInsight: buildTrafficPeakInsight(peakNo2, peakCo, hasDoublePeak),
    industrialSo2Insight: buildSo2Insight(peakSo2),
    stationGroupAverages,
    trafficIncrementPm25,
    trafficIncrementNo2,
    industrialIncrementPm25,
    industrialIncrementSo2,
    backgroundReference: {
      fugueiPm25: stationPm25('富貴角'),
      matsuPm25: stationPm25('馬祖'),
    },
    powerPlantCorrelations,
  };
}

/**
 * 以單一時段快照整理縣市的天氣歸因，供兩個分頁共用同一份結果。
 * 觀測日不是今天時不套用預報；沒有該縣市讀值時回傳 null。
 */
export function analyzeCountyWeather(params: {
  countyName: string;
  snapshot: HourSnapshot | null;
  timeSlot: TimeSlot;
  forecast: AirForecastFile | null;
  /** 觀測日是否為今天（臺北時區） */
  isToday: boolean;
}): CountyAirAttributionResult | null {
  const { snapshot, timeSlot } = params;
  const countyName = normalizeCountyName(params.countyName);
  const reading = snapshot?.counties[countyName];
  if (!snapshot || !reading) return null;
  return buildCountyAirAttribution({
    countyName,
    reading,
    stations: getStationsForCounty(countyName).flatMap(({ name, type }) => {
      const stationReading = snapshot.stations[name];
      return stationReading ? [{ name, type, reading: stationReading }] : [];
    }),
    stationsByName: snapshot.stations,
    counties: snapshot.counties,
    date: timeSlot.date,
    hour: timeSlot.hour,
    isPast: !params.isToday,
    forecast: params.forecast,
  });
}
