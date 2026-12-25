import { normalizeCountyName } from './air-quality';
import { calculateAQHI, calculateGoodAirScore } from './healthMetrics';
import type {
  WorldThemeId,
  YearlyAirRecord,
  YearlyMetricKey,
  YearlyRangeMode,
  YearlyTrendsFile,
} from './types';

/** 現行國家 PM2.5 年平均標準（2024 年 9 月環境部修訂） */
export const PM25_STD_CURRENT = 12.0;

/** 舊制國家 PM2.5 年平均標準（2024 年修訂前） */
export const PM25_STD_LEGACY = 15.0;

/** 超過此根長條數量時，圖表自動啟用水平捲動以避免年份與數值小卡重疊 */
export const HORIZONTAL_SCROLL_THRESHOLD = 15;

export interface YearlyMetricMeta {
  key: YearlyMetricKey;
  label: string;
  shortLabel: string;
  unit: string;
  miniCardUnit: string;
  decimals: number;
  betterDirection: 'lower' | 'higher';
  bestBadgeLabel: string;
  missingNote: string;
  description: string;
}

export const YEARLY_METRIC_META: Record<YearlyMetricKey, YearlyMetricMeta> = {
  pm25: {
    key: 'pm25',
    label: 'PM2.5 年均濃度',
    shortLabel: 'PM2.5 年均',
    unit: 'μg/m³',
    miniCardUnit: 'μg/m³',
    decimals: 1,
    betterDirection: 'lower',
    bestBadgeLabel: '★ 區間最低點',
    missingNote: '該年有效資料不足',
    description: '細懸浮微粒年度算術平均濃度（數值越低代表空氣越清新）',
  },
  score: {
    key: 'score',
    label: '好空氣年均分數',
    shortLabel: '好空氣分數',
    unit: '分',
    miniCardUnit: '分',
    decimals: 0,
    betterDirection: 'higher',
    bestBadgeLabel: '★ 區間最高分',
    missingNote: '該年有效資料不足，無法換算好空氣分數',
    description: '以加拿大官方 AQHI 多污染物模型換算之 0–100 年均體感分（分數越高越清新）',
  },
  over100: {
    key: 'over100',
    label: '不良空品天數（AQI > 100）',
    shortLabel: '不良空品天數',
    unit: '天',
    miniCardUnit: '天',
    decimals: 0,
    betterDirection: 'lower',
    bestBadgeLabel: '★ 區間最低點',
    missingNote: '該年無完整 AQI > 100 天數統計',
    description: '全年空氣品質達橘色提醒以上（AQI > 100）的平均天數，各年都用 2025 年新標準（天數越少越好）',
  },
  cigs: {
    key: 'cigs',
    label: '每日平均等效吸菸支數',
    shortLabel: '等效吸菸支數',
    unit: '支/日',
    miniCardUnit: '支',
    decimals: 2,
    betterDirection: 'lower',
    bestBadgeLabel: '★ 區間最低點',
    missingNote: '該年有效資料不足，無法換算等效吸菸支數',
    description: '依 Berkeley Earth 流行病學模型（PM2.5 ÷ 22）換算之每日平均暴露支數',
  },
};

export const YEARLY_METRIC_LIST: YearlyMetricMeta[] = [
  YEARLY_METRIC_META.pm25,
  YEARLY_METRIC_META.score,
  YEARLY_METRIC_META.over100,
  YEARLY_METRIC_META.cigs,
];

export interface NeutralTermInterval {
  id: string;
  startYear: number;
  endYear: number;
  label: string;
}

/**
 * 嚴格中立之四年屆次年份區間（僅標示年份區間，絕不顯示任何政治人物姓名或頭像）。
 * 依地方公職人員就職週期（每四年一屆，如 2014/12/25 就職後之完整首年為 2015–2018）對齊。
 */
export const NEUTRAL_TERM_INTERVALS: NeutralTermInterval[] = [
  { id: '2007-2010', startYear: 2007, endYear: 2010, label: '2007–2010' },
  { id: '2011-2014', startYear: 2011, endYear: 2014, label: '2011–2014' },
  { id: '2015-2018', startYear: 2015, endYear: 2018, label: '2015–2018' },
  { id: '2019-2022', startYear: 2019, endYear: 2022, label: '2019–2022' },
  { id: '2023-2026', startYear: 2023, endYear: 2026, label: '2023–2026' },
];

export interface YearlyTrendPoint {
  year: number;
  value: number | null;
  nationalValue: number | null;
  isPartialYear: boolean;
  isMissingPm25: boolean;
  missingReason: string | null;
  isBestPoint: boolean;
  yoyDelta: number | null;
  yoyPercent: number | null;
  /** 前一年的 PM2.5 量測方式不同，不計算年增減 */
  isCalibrationStart: boolean;
  vsNationalDelta: number | null;
  rawRecord: YearlyAirRecord;
}

export interface VisibleNeutralBand {
  id: string;
  label: string;
  startIndex: number;
  endIndex: number;
}

export interface YearlyTrendSeries {
  county: string;
  metric: YearlyMetricKey;
  meta: YearlyMetricMeta;
  rangeMode: YearlyRangeMode;
  allYears: number[];
  allStartYear: number;
  allEndYear: number;
  defaultRangeStart: number;
  visibleStartYear: number;
  visibleEndYear: number;
  points: YearlyTrendPoint[];
  bestPoint: YearlyTrendPoint | null;
  /** 分界線右側第一個點的索引；畫面未跨越分界時為 null */
  calibrationIndex: number | null;
  firstValidPoint: YearlyTrendPoint | null;
  latestValidPoint: YearlyTrendPoint | null;
  rangeDelta: number | null;
  rangeDeltaPercent: number | null;
  yMin: number;
  yMax: number;
  yTicks: number[];
  needsHorizontalScroll: boolean;
  hasMissingValues: boolean;
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

/**
 * 依據單筆年度資料安全計算指定指標；若關鍵欄位為 null（如 2006 年以前無 PM2.5 測站）則回傳 null。
 */
export function computeYearlyMetricValue(
  record: YearlyAirRecord | undefined | null,
  metric: YearlyMetricKey
): number | null {
  if (!record) return null;

  if (metric === 'pm25') {
    if (record.pm25Avg === null || record.pm25Avg === undefined || Number.isNaN(record.pm25Avg)) {
      return null;
    }
    return roundTo(Math.max(0, record.pm25Avg), 1);
  }

  if (metric === 'over100') {
    if (
      record.aqiOver100Days === null ||
      record.aqiOver100Days === undefined ||
      Number.isNaN(record.aqiOver100Days)
    ) {
      return null;
    }
    return Math.max(0, Math.round(record.aqiOver100Days));
  }

  if (metric === 'cigs') {
    if (record.pm25Avg === null || record.pm25Avg === undefined || Number.isNaN(record.pm25Avg)) {
      return null;
    }
    return roundTo(Math.max(0, record.pm25Avg) / 22, 2);
  }

  // metric === 'score' (Good Air Score 0-100 via Canadian AQHI)
  if (
    record.pm25Avg === null ||
    record.pm25Avg === undefined ||
    record.o3Avg === null ||
    record.o3Avg === undefined ||
    record.no2Avg === null ||
    record.no2Avg === undefined
  ) {
    return null;
  }
  const aqhi = calculateAQHI({
    pm25: record.pm25Avg,
    o3: record.o3Avg,
    no2: record.no2Avg,
  });
  return calculateGoodAirScore(aqhi);
}

export function formatYearlyMetricValue(
  value: number | null | undefined,
  metric: YearlyMetricKey
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  const decimals = YEARLY_METRIC_META[metric].decimals;
  if (decimals === 0) return Math.round(value).toString();
  return roundTo(value, decimals).toFixed(decimals);
}

export function formatSignedDelta(
  delta: number | null | undefined,
  metric: YearlyMetricKey
): string {
  if (delta === null || delta === undefined || Number.isNaN(delta)) {
    return '—';
  }
  const decimals = YEARLY_METRIC_META[metric].decimals;
  const rounded = roundTo(delta, decimals);
  const absFormatted = decimals === 0 ? Math.abs(Math.round(rounded)).toString() : Math.abs(rounded).toFixed(decimals);
  if (rounded > 0) return `+${absFormatted}`;
  if (rounded < 0) return `-${absFormatted}`;
  return decimals === 0 ? '0' : (0).toFixed(decimals);
}

/**
 * 判斷某差值是否代表「改善」：
 * - pm25 / over100 / cigs：數值下降（delta < 0）為改善
 * - score（好空氣分數）：數值上升（delta > 0）為改善
 */
export function isDeltaImproved(delta: number | null | undefined, metric: YearlyMetricKey): boolean | null {
  if (delta === null || delta === undefined || Number.isNaN(delta) || delta === 0) {
    return null;
  }
  const betterDirection = YEARLY_METRIC_META[metric].betterDirection;
  return betterDirection === 'lower' ? delta < 0 : delta > 0;
}

/**
 * 計算適當的 Y 軸上限與等距刻度，預留頂部數值小卡空間不裁切。
 */
function computeNiceAxis(
  metric: YearlyMetricKey,
  values: number[]
): { yMin: number; yMax: number; yTicks: number[] } {
  if (metric === 'score') {
    return {
      yMin: 0,
      yMax: 100,
      yTicks: [0, 25, 50, 75, 100],
    };
  }

  const maxData = values.length > 0 ? Math.max(...values) : 10;
  const baselineMinCeiling = metric === 'pm25' ? 18 : metric === 'cigs' ? 1.0 : 20;
  const rawMax = Math.max(maxData * 1.24, baselineMinCeiling);

  let step: number;
  if (metric === 'cigs') {
    step = rawMax <= 1.2 ? 0.3 : rawMax <= 2.0 ? 0.5 : 1.0;
  } else if (metric === 'pm25') {
    step = rawMax <= 24 ? 6 : rawMax <= 40 ? 10 : 12;
  } else {
    // over100 days
    step = rawMax <= 40 ? 10 : rawMax <= 100 ? 25 : rawMax <= 200 ? 50 : 60;
  }

  const yMax = roundTo(Math.ceil(rawMax / step) * step, metric === 'cigs' ? 2 : 0);
  const tickCount = Math.max(2, Math.round(yMax / step));
  const yTicks: number[] = [];
  for (let i = 0; i <= tickCount; i += 1) {
    yTicks.push(roundTo(i * step, metric === 'cigs' ? 2 : 0));
  }
  return { yMin: 0, yMax, yTicks };
}

/**
 * 完全由資料驅動建立單一縣市之歷年趨勢序列（絕不寫死年份範圍）。
 */
export function buildYearlyTrendSeries(
  data: YearlyTrendsFile,
  countyName: string,
  metric: YearlyMetricKey,
  rangeMode: YearlyRangeMode
): YearlyTrendSeries {
  const canonical = normalizeCountyName(countyName);
  const availableCounties = Object.keys(data.counties);
  const resolvedCounty = data.counties[canonical] ? canonical : availableCounties[0] ?? canonical;
  const countyRecord = data.counties[resolvedCounty];
  const meta = YEARLY_METRIC_META[metric];

  const sortedCountyYears = [...(countyRecord?.years ?? [])].sort((a, b) => a.year - b.year);
  const nationalByYear = new Map<number, YearlyAirRecord>();
  for (const nat of data.national ?? []) {
    nationalByYear.set(nat.year, nat);
  }

  const allYears = sortedCountyYears.map((r) => r.year);
  const allStartYear = allYears[0] ?? data.defaultRangeStart ?? 2014;
  const allEndYear = allYears[allYears.length - 1] ?? allStartYear;
  const defaultRangeStart = Math.max(allStartYear, data.defaultRangeStart ?? 2014);

  // Build value lookup across ALL years so YoY delta for the first visible year (e.g. 2014 vs 2013) is accurate
  const fullValueByYear = new Map<number, number | null>();
  for (const rec of sortedCountyYears) {
    fullValueByYear.set(rec.year, computeYearlyMetricValue(rec, metric));
  }

  const filteredRecords =
    rangeMode === 'recent_terms'
      ? sortedCountyYears.filter((r) => r.year >= defaultRangeStart)
      : sortedCountyYears;

  const visibleRecords = filteredRecords.length > 0 ? filteredRecords : sortedCountyYears;

  // Determine best value inside visible window
  // 分界前的 PM2.5 未經校正，不參與最佳值與區間變化
  const comparableSince = data.pm25CalibratedSince ?? allStartYear;
  let bestVal: number | null = null;
  let bestYear: number | null = null;
  for (const rec of visibleRecords) {
    const val = fullValueByYear.get(rec.year) ?? null;
    if (val === null || rec.year < comparableSince) continue;
    if (
      bestVal === null ||
      (meta.betterDirection === 'lower' ? val <= bestVal : val >= bestVal)
    ) {
      bestVal = val;
      bestYear = rec.year;
    }
  }

  const numericValuesForScale: number[] = [];
  let hasMissingValues = false;

  const points: YearlyTrendPoint[] = visibleRecords.map((rec) => {
    const val = fullValueByYear.get(rec.year) ?? null;
    const natRec = nationalByYear.get(rec.year);
    const natVal = computeYearlyMetricValue(natRec, metric);

    if (val !== null) numericValuesForScale.push(val);
    if (natVal !== null) numericValuesForScale.push(natVal);
    if (val === null) hasMissingValues = true;

    const isCalibrationStart =
      rec.year === comparableSince && fullValueByYear.has(rec.year - 1);
    const prevVal = isCalibrationStart ? null : (fullValueByYear.get(rec.year - 1) ?? null);
    const yoyDelta =
      val !== null && prevVal !== null ? roundTo(val - prevVal, meta.decimals) : null;
    const yoyPercent =
      val !== null && prevVal !== null && prevVal > 0
        ? roundTo(((val - prevVal) / prevVal) * 100, 1)
        : null;

    const vsNationalDelta =
      val !== null && natVal !== null ? roundTo(val - natVal, meta.decimals) : null;

    const isMissingPm25 = rec.pm25Avg === null || rec.pm25Avg === undefined;

    return {
      year: rec.year,
      value: val,
      nationalValue: natVal,
      isPartialYear: Boolean(rec.isPartialYear),
      isMissingPm25,
      missingReason: val === null ? meta.missingNote : null,
      isBestPoint: bestYear !== null && rec.year === bestYear && val !== null,
      yoyDelta,
      yoyPercent,
      isCalibrationStart,
      vsNationalDelta,
      rawRecord: rec,
    };
  });

  if (metric === 'pm25') {
    numericValuesForScale.push(PM25_STD_LEGACY);
  }

  const { yMin, yMax, yTicks } = computeNiceAxis(metric, numericValuesForScale);
  const validPoints = points.filter((p) => p.value !== null && p.year >= comparableSince);
  const calibrationIndex = points.findIndex((p) => p.isCalibrationStart);
  const firstValidPoint = validPoints[0] ?? null;
  const latestValidPoint = validPoints[validPoints.length - 1] ?? null;
  const bestPoint = points.find((p) => p.isBestPoint) ?? null;

  const rangeDelta =
    firstValidPoint?.value !== null &&
    firstValidPoint?.value !== undefined &&
    latestValidPoint?.value !== null &&
    latestValidPoint?.value !== undefined
      ? roundTo(latestValidPoint.value - firstValidPoint.value, meta.decimals)
      : null;

  const rangeDeltaPercent =
    rangeDelta !== null &&
    firstValidPoint?.value !== null &&
    firstValidPoint?.value !== undefined &&
    firstValidPoint.value > 0
      ? roundTo((rangeDelta / firstValidPoint.value) * 100, 1)
      : null;

  return {
    county: resolvedCounty,
    metric,
    meta,
    rangeMode,
    allYears,
    allStartYear,
    allEndYear,
    defaultRangeStart,
    visibleStartYear: points[0]?.year ?? allStartYear,
    visibleEndYear: points[points.length - 1]?.year ?? allEndYear,
    points,
    bestPoint,
    calibrationIndex: calibrationIndex > 0 ? calibrationIndex : null,
    firstValidPoint,
    latestValidPoint,
    rangeDelta,
    rangeDeltaPercent,
    yMin,
    yMax,
    yTicks,
    needsHorizontalScroll: points.length > HORIZONTAL_SCROLL_THRESHOLD,
    hasMissingValues,
  };
}

/**
 * 依據目前顯示年份動態對應四年屆次區間條（僅標示中立年份區間，絕不含人物姓名）。
 */
export function getVisibleNeutralTermBands(years: number[]): VisibleNeutralBand[] {
  if (years.length === 0) return [];
  const bands: VisibleNeutralBand[] = [];

  for (const interval of NEUTRAL_TERM_INTERVALS) {
    let startIndex = -1;
    let endIndex = -1;
    for (let i = 0; i < years.length; i += 1) {
      if (years[i] >= interval.startYear && years[i] <= interval.endYear) {
        if (startIndex === -1) startIndex = i;
        endIndex = i;
      }
    }
    if (startIndex !== -1 && endIndex !== -1) {
      bands.push({
        id: interval.id,
        label: interval.label,
        startIndex,
        endIndex,
      });
    }
  }
  return bands;
}

/**
 * 將座標陣列切分為多個連續非缺值片段，各自產生平滑貝茲曲線 SVG path；
 * 遇到 null（缺值年度）自動斷開且絕不輸出 NaN。
 */
export function buildSegmentedSmoothPaths(
  coords: Array<{ x: number; y: number } | null>
): string[] {
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];

  for (const pt of coords) {
    if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
      current.push(pt);
    } else {
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [];
    }
  }
  if (current.length >= 2) {
    segments.push(current);
  }

  return segments.map((pts) => {
    if (pts.length === 2) {
      return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
    }
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];

      // Smooth Catmull-Rom to cubic Bezier with gentle tension (0.18) to avoid overshoot
      const cp1x = p1.x + (p2.x - p0.x) * 0.16;
      const cp1y = p1.y + (p2.y - p0.y) * 0.16;
      const cp2x = p2.x - (p3.x - p1.x) * 0.16;
      const cp2y = p2.y - (p3.y - p1.y) * 0.16;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  });
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface ExportSvgOptions {
  series: YearlyTrendSeries;
  worldTheme: WorldThemeId;
  showNationalAvg: boolean;
  showPm25Standards: boolean;
  showNeutralTermBands: boolean;
  dataNotice: string;
  /** 為 true 時於標題下方標明示範資料，避免匯出圖卡被當成官方數字轉傳 */
  isSeedData?: boolean;
}

/**
 * 產生可獨立繪製至 Canvas 並匯出為高解析 PNG 之完整 SVG 字串
 * （含標題、副標、圖表本體、參考線、資料來源註記與 air.chronicle.tw 浮水印）。
 */
export const CALIBRATION_LABEL = '← 量測方式不同，不比較';

/** 分界兩側各自成線，避免把量測方式改變畫成連續下降 */
export function buildTrendPaths(
  coords: ({ x: number; y: number } | null)[],
  calibrationIndex: number | null
): string[] {
  if (calibrationIndex === null) return buildSegmentedSmoothPaths(coords);
  return [
    ...buildSegmentedSmoothPaths(coords.map((c, i) => (i < calibrationIndex ? c : null))),
    ...buildSegmentedSmoothPaths(coords.map((c, i) => (i >= calibrationIndex ? c : null))),
  ];
}

export function buildExportableTrendSvg(options: ExportSvgOptions): string {
  const {
    series,
    worldTheme,
    showNationalAvg,
    showPm25Standards,
    showNeutralTermBands,
    dataNotice,
    isSeedData = false,
  } = options;

  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const count = Math.max(1, series.points.length);
  const slotWidth = Math.max(66, Math.min(82, Math.floor(960 / count)));
  const marginLeft = 66;
  const marginRight = 132;
  const chartWidth = Math.max(920, marginLeft + marginRight + count * slotWidth);
  const headerHeight = 96;
  const plotTop = headerHeight + 38;
  const plotHeight = 310;
  const plotBottom = plotTop + plotHeight;
  const termBandExtra = showNeutralTermBands ? 34 : 0;
  const footerHeight = 72;
  const totalHeight = plotBottom + 56 + termBandExtra + footerHeight;

  const bg = isCastle ? '#151020' : isXianxia ? '#0F1D28' : isStorybook ? '#EEF4F6' : isWuxia ? '#E9E1D2' : '#FAF3E4';
  const cardBg = isCastle ? '#1D172B' : isXianxia ? '#152936' : isStorybook ? '#FAF5EB' : isWuxia ? '#F3EEE3' : '#FFFBF2';
  const borderColor = isCastle ? '#473860' : isXianxia ? '#3B5C68' : isStorybook ? '#C9B9A6' : isWuxia ? '#C7BEAE' : '#D9C8AB';
  const inkPrimary = isCastle ? '#F5EFE2' : isXianxia ? '#EFF6F6' : isStorybook ? '#3D2E25' : isWuxia ? '#1F2426' : '#2E2016';
  const inkSecondary = isCastle ? '#BEB2D1' : isXianxia ? '#B9D3D6' : isStorybook ? '#635044' : isWuxia ? '#4A5357' : '#6D5C4B';
  const gridColor = isCastle
    ? 'rgba(139, 114, 179, 0.24)'
    : isXianxia
      ? 'rgba(185, 211, 214, 0.20)'
      : isStorybook
        ? 'rgba(122, 92, 72, 0.20)'
        : isWuxia
          ? 'rgba(74, 83, 87, 0.22)'
          : 'rgba(138, 116, 92, 0.22)';
  const barTopColor = isCastle ? '#8B5CF6' : isXianxia ? '#47B89B' : isStorybook ? '#E06B53' : isWuxia ? '#5B7B8C' : '#C97B4B';
  const barBottomColor = isCastle ? '#31214F' : isXianxia ? '#193C46' : isStorybook ? '#F5D8C7' : isWuxia ? '#DCE3E2' : '#F0D9B5';
  const bestBarTop = isCastle ? '#34D399' : isXianxia ? '#F2C96B' : isStorybook ? '#6F8E78' : isWuxia ? '#4D7A6E' : '#4E8D66';
  const bestBarBottom = isCastle ? '#15443A' : isXianxia ? '#353118' : isStorybook ? '#D8E7DC' : isWuxia ? '#D4E3DC' : '#CFE6D4';
  const trendStroke = isCastle ? '#F2D591' : isXianxia ? '#F2C96B' : isStorybook ? '#7A5C48' : isWuxia ? '#1F2426' : '#8A3B1E';
  const dotFill = isCastle ? '#151020' : isXianxia ? '#0F1D28' : isStorybook ? '#FDF9F0' : isWuxia ? '#F3EEE3' : '#FFFBF2';
  const natStroke = isCastle ? '#93C5FD' : isXianxia ? '#7FD4C6' : isStorybook ? '#5B8EA8' : isWuxia ? '#5B7B8C' : '#3C6E91';
  const miniBg = isCastle ? '#261D38' : isXianxia ? '#1B3444' : isStorybook ? '#FDF9F0' : isWuxia ? '#F8F4EB' : '#FFFDF7';
  const miniBorder = isCastle ? '#634E87' : isXianxia ? '#D8B872' : isStorybook ? '#C9B9A6' : isWuxia ? '#C7BEAE' : '#CBB694';
  const bestBadgeBg = isCastle ? '#123D31' : isXianxia ? '#10332D' : isStorybook ? '#E7F1E9' : isWuxia ? '#E6EFEA' : '#E3F2E7';
  const bestBadgeBorder = isCastle ? '#34D399' : isXianxia ? '#47B89B' : isStorybook ? '#6F8E78' : isWuxia ? '#4D7A6E' : '#4E8D66';
  const bestBadgeText = isCastle ? '#86EFAC' : isXianxia ? '#8CEAD0' : isStorybook ? '#2A4D38' : isWuxia ? '#1F473E' : '#1E5B3A';
  const stdCurrColor = isCastle ? '#FB7185' : isXianxia ? '#FFA6AC' : isStorybook ? '#D45742' : isWuxia ? '#B83B2E' : '#C23B2B';
  const stdLegColor = isCastle ? '#F59E0B' : isXianxia ? '#F2C96B' : isStorybook ? '#C28229' : isWuxia ? '#96723B' : '#B4691E';

  const plotRight = chartWidth - marginRight;
  const innerPlotW = plotRight - marginLeft;
  const stepX = innerPlotW / count;
  const barW = Math.min(44, Math.max(24, stepX * 0.56));

  const yOf = (val: number) =>
    plotBottom - (Math.max(0, Math.min(series.yMax, val)) / Math.max(0.001, series.yMax)) * plotHeight;
  const xOf = (idx: number) => marginLeft + stepX * (idx + 0.5);

  const mainCoords = series.points.map((p, idx) =>
    p.value !== null ? { x: xOf(idx), y: yOf(p.value) } : null
  );
  const natCoords = series.points.map((p, idx) =>
    p.nationalValue !== null ? { x: xOf(idx), y: yOf(p.nationalValue) } : null
  );

  const mainPaths = buildTrendPaths(mainCoords, series.calibrationIndex);
  const natPaths = showNationalAvg ? buildTrendPaths(natCoords, series.calibrationIndex) : [];
  const bands = showNeutralTermBands
    ? getVisibleNeutralTermBands(series.points.map((p) => p.year))
    : [];

  const titleText = `島嶼氣息｜${series.county} ${series.meta.label} 歷年年度趨勢（${series.visibleStartYear}–${series.visibleEndYear}）`;
  const rangeSummaryText =
    series.firstValidPoint && series.latestValidPoint && series.rangeDelta !== null
      ? `區間變化（${series.firstValidPoint.year} → ${series.latestValidPoint.year}）：${formatYearlyMetricValue(series.firstValidPoint.value, series.metric)} → ${formatYearlyMetricValue(series.latestValidPoint.value, series.metric)} ${series.meta.unit}（${formatSignedDelta(series.rangeDelta, series.metric)}${series.rangeDeltaPercent !== null ? ` / ${series.rangeDeltaPercent > 0 ? '+' : ''}${series.rangeDeltaPercent}%` : ''}）`
      : series.meta.description;

  const gridLines = series.yTicks
    .map((tick) => {
      const y = yOf(tick);
      return `
        <line x1="${marginLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="${tick === 0 ? '' : '3 4'}" />
        <text x="${marginLeft - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="${inkSecondary}" font-family="ui-monospace, monospace">${tick}</text>
      `;
    })
    .join('');

  const barsAndLabels = series.points
    .map((pt, idx) => {
      const cx = xOf(idx);
      const bx = cx - barW / 2;
      const yearY = plotBottom + 22;
      const partialBadge = pt.isPartialYear
        ? `<rect x="${(cx - 26).toFixed(1)}" y="${(yearY + 6).toFixed(1)}" width="52" height="16" rx="8" fill="${isCastle ? '#3A2857' : '#EFE2C8'}" stroke="${isCastle ? '#C9A66B' : '#B98C46'}" stroke-width="0.9" />
           <text x="${cx.toFixed(1)}" y="${(yearY + 17).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${isCastle ? '#F6E2B3' : '#7C4A15'}">累計至今</text>`
        : '';

      if (pt.value === null) {
        return `
          <rect x="${bx.toFixed(1)}" y="${(plotBottom - 18).toFixed(1)}" width="${barW.toFixed(1)}" height="18" rx="4" fill="none" stroke="${gridColor}" stroke-width="1.2" stroke-dasharray="3 2" />
          <text x="${cx.toFixed(1)}" y="${(plotBottom - 5).toFixed(1)}" text-anchor="middle" font-size="10" fill="${inkSecondary}">無資料</text>
          <text x="${cx.toFixed(1)}" y="${yearY}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${inkPrimary}" font-family="ui-monospace, monospace">${pt.year}</text>
          ${partialBadge}
        `;
      }

      const topY = yOf(pt.value);
      const barH = Math.max(4, plotBottom - topY);
      const fillUrl = pt.isBestPoint ? 'url(#bestBarGrad)' : 'url(#mainBarGrad)';
      const valStr = formatYearlyMetricValue(pt.value, series.metric);
      const cardW = Math.max(44, valStr.length * 7.8 + 14);
      const cardH = 22;
      const cardY = Math.max(headerHeight + 8, topY - 34);
      const bestTag = pt.isBestPoint
        ? `<rect x="${(cx - 42).toFixed(1)}" y="${Math.max(headerHeight + 2, cardY - 21).toFixed(1)}" width="84" height="17" rx="8.5" fill="${bestBadgeBg}" stroke="${bestBadgeBorder}" stroke-width="1" />
           <text x="${cx.toFixed(1)}" y="${(Math.max(headerHeight + 2, cardY - 21) + 12).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${bestBadgeText}">${escapeXml(series.meta.bestBadgeLabel)}</text>`
        : '';

      return `
        <rect x="${bx.toFixed(1)}" y="${topY.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="6" fill="${fillUrl}" ${pt.isPartialYear ? 'fill-opacity="0.82" stroke-dasharray="4 3"' : ''} stroke="${pt.isBestPoint ? bestBadgeBorder : isCastle ? '#A78BFA' : '#A95D31'}" stroke-opacity="0.45" stroke-width="1" />
        <rect x="${(cx - cardW / 2).toFixed(1)}" y="${cardY.toFixed(1)}" width="${cardW.toFixed(1)}" height="${cardH}" rx="6" fill="${pt.isBestPoint ? bestBadgeBg : miniBg}" stroke="${pt.isBestPoint ? bestBadgeBorder : miniBorder}" stroke-width="1.1" />
        <text x="${cx.toFixed(1)}" y="${(cardY + 14.5).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="${pt.isBestPoint ? bestBadgeText : inkPrimary}" font-family="ui-monospace, monospace">${escapeXml(valStr)}</text>
        ${bestTag}
        <text x="${cx.toFixed(1)}" y="${yearY}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${inkPrimary}" font-family="ui-monospace, monospace">${pt.year}</text>
        ${partialBadge}
      `;
    })
    .join('');

  const pm25Lines =
    series.metric === 'pm25' && showPm25Standards
      ? `
        <line x1="${marginLeft}" y1="${yOf(PM25_STD_LEGACY).toFixed(1)}" x2="${plotRight}" y2="${yOf(PM25_STD_LEGACY).toFixed(1)}" stroke="${stdLegColor}" stroke-width="1.4" stroke-dasharray="6 4" stroke-opacity="0.8" />
        <text x="${plotRight + 8}" y="${(yOf(PM25_STD_LEGACY) + 4).toFixed(1)}" font-size="10.5" font-weight="700" fill="${stdLegColor}">舊制標準 15.0</text>
        <line x1="${marginLeft}" y1="${yOf(PM25_STD_CURRENT).toFixed(1)}" x2="${plotRight}" y2="${yOf(PM25_STD_CURRENT).toFixed(1)}" stroke="${stdCurrColor}" stroke-width="1.9" stroke-dasharray="7 4" />
        <text x="${plotRight + 8}" y="${(yOf(PM25_STD_CURRENT) + 4).toFixed(1)}" font-size="10.5" font-weight="700" fill="${stdCurrColor}">現行標準 12.0</text>
      `
      : '';

  const natPathMarkup = natPaths
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${natStroke}" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" opacity="0.9" />`
    )
    .join('');

  const mainPathMarkup = mainPaths
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${trendStroke}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`
    )
    .join('');

  const mainDots = mainCoords
    .map((pt, idx) => {
      if (!pt) return '';
      const isBest = series.points[idx].isBestPoint;
      return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${isBest ? 4.8 : 3.6}" fill="${isBest ? bestBadgeBorder : dotFill}" stroke="${isBest ? dotFill : trendStroke}" stroke-width="2.2" />`;
    })
    .join('');

  const bandMarkup = bands
    .map((band, i) => {
      const x1 = xOf(band.startIndex) - stepX * 0.44;
      const x2 = xOf(band.endIndex) + stepX * 0.44;
      const y = plotBottom + 46;
      const bandFill =
        i % 2 === 0
          ? isCastle
            ? 'rgba(139, 92, 246, 0.16)'
            : 'rgba(180, 140, 92, 0.16)'
          : isCastle
            ? 'rgba(56, 189, 248, 0.12)'
            : 'rgba(116, 152, 128, 0.16)';
      return `
        <rect x="${x1.toFixed(1)}" y="${y}" width="${Math.max(24, x2 - x1).toFixed(1)}" height="22" rx="6" fill="${bandFill}" stroke="${borderColor}" stroke-width="0.9" />
        <text x="${((x1 + x2) / 2).toFixed(1)}" y="${y + 14.5}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${inkSecondary}" font-family="ui-monospace, monospace">${escapeXml(band.label)}</text>
      `;
    })
    .join('');

  const calibrationMarkup =
    series.calibrationIndex !== null
      ? (() => {
          const x = (xOf(series.calibrationIndex) - stepX / 2).toFixed(1);
          return `<line x1="${x}" y1="${plotTop}" x2="${x}" y2="${plotBottom}" stroke="${inkSecondary}" stroke-width="1.4" stroke-dasharray="2 4" />
        <text x="${x}" y="${plotTop - 2}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${inkSecondary}">${CALIBRATION_LABEL}</text>`;
        })()
      : '';

  const footerY = totalHeight - footerHeight + 18;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${chartWidth}" height="${totalHeight}" viewBox="0 0 ${chartWidth} ${totalHeight}">
  <defs>
    <linearGradient id="mainBarGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${barTopColor}" stop-opacity="0.92" />
      <stop offset="100%" stop-color="${barBottomColor}" stop-opacity="0.58" />
    </linearGradient>
    <linearGradient id="bestBarGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bestBarTop}" stop-opacity="0.95" />
      <stop offset="100%" stop-color="${bestBarBottom}" stop-opacity="0.65" />
    </linearGradient>
  </defs>
  <rect width="${chartWidth}" height="${totalHeight}" fill="${bg}" />
  <rect x="16" y="16" width="${chartWidth - 32}" height="${totalHeight - 32}" rx="18" fill="${cardBg}" stroke="${borderColor}" stroke-width="1.5" />

  <text x="40" y="50" font-size="20" font-weight="700" fill="${inkPrimary}" font-family="'Noto Serif TC', Georgia, serif">${escapeXml(titleText)}</text>
  <text x="40" y="74" font-size="12.5" fill="${inkSecondary}" font-family="'Noto Sans TC', system-ui, sans-serif">${isSeedData ? '【示範資料，非環境部統計】' : ''}${escapeXml(rangeSummaryText)}</text>

  <text x="${marginLeft}" y="${plotTop - 16}" font-size="11" font-weight="600" fill="${inkSecondary}" font-family="'Noto Sans TC', system-ui, sans-serif">單位：${escapeXml(series.meta.unit)}</text>
  ${
    showNationalAvg
      ? `<line x1="${plotRight - 146}" y1="${plotTop - 20}" x2="${plotRight - 122}" y2="${plotTop - 20}" stroke="${natStroke}" stroke-width="2" stroke-dasharray="5 4" />
         <text x="${plotRight - 116}" y="${plotTop - 16}" font-size="11" font-weight="600" fill="${natStroke}" font-family="'Noto Sans TC', system-ui, sans-serif">全臺平均基準線</text>`
      : ''
  }

  ${gridLines}
  ${calibrationMarkup}
  ${pm25Lines}
  ${barsAndLabels}
  ${natPathMarkup}
  ${mainPathMarkup}
  ${mainDots}
  ${bandMarkup}

  <line x1="36" y1="${footerY - 10}" x2="${chartWidth - 36}" y2="${footerY - 10}" stroke="${borderColor}" stroke-width="1" />
  <text x="40" y="${footerY + 12}" font-size="10.5" fill="${inkSecondary}" font-family="'Noto Sans TC', system-ui, sans-serif">資料說明：${escapeXml(dataNotice)}</text>
  <text x="40" y="${footerY + 30}" font-size="10.5" fill="${inkSecondary}" font-family="'Noto Sans TC', system-ui, sans-serif">公式與標準：PM2.5 國家年均標準（2024 修訂 12.0 / 舊制 15.0 μg/m³）；僅呈現客觀年份與監測統計。</text>
  <text x="${chartWidth - 40}" y="${footerY + 26}" text-anchor="end" font-size="12.5" font-weight="700" fill="${isCastle ? '#F2D591' : '#8A3B1E'}" font-family="ui-monospace, monospace">air.chronicle.tw</text>
</svg>`;
}
