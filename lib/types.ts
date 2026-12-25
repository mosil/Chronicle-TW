export type MainTab = 'home' | 'params' | 'terms';

export type CitizenMetricMode = 'score' | 'aqhi' | 'cigs' | 'activity';

export type ActivityKey = 'jogging' | 'ventilation' | 'sensitive' | 'laundry';

export type TermPerspective = 'citizen' | 'pro';

export type ViewMode = 'single' | 'split' | 'swipe' | 'terms';

export type PaletteMode = 'watercolor' | 'official';

export type WorldThemeId = 'papercraft' | 'castlevania' | 'storybook' | 'wuxia' | 'xianxia';

export type PollutantKey = 'aqi' | 'pm25' | 'pm10' | 'o3' | 'no2' | 'so2' | 'co';

/** 已有完整統計的任期 */
export type TermId = '2014-2018' | '2018-2022' | '2022-2026';

/** 介面可選擇的任期；2026-2030 仍在累積觀測，沒有統計數值（見 lib/currentTerm.ts） */
export type SelectableTermId = TermId | '2026-2030';

export type TermMetricKey = 'pm25' | 'aqi' | 'o3';

export type SeasonAlignMode = 'full' | 'winter' | 'months';

export type StationType = 'general' | 'traffic' | 'industrial' | 'background';

export type AirQualityZoneId =
  | 'all'
  | 'north'
  | 'chumiao'
  | 'central'
  | 'yunchianan'
  | 'kaoping'
  | 'huadong'
  | 'islands';

export interface PollutantReading {
  aqi: number;
  pm25: number;
  pm10: number;
  o3: number;
  no2: number;
  so2: number;
  co: number;
  wd: number; // Wind direction in meteorological degrees (from where wind blows: 0=N, 90=E)
  ws: number; // Wind speed in m/s
  /**
   * 上游缺值的測項（選填）。為相容既有前端，缺值測項的數值仍填 0，
   * 判讀時須以此清單排除，不得把 0 當成實測值。舊資料沒有此欄位。
   */
  missing?: ReadingMetricKey[];
}

/** 空品與風場數值測項鍵名 */
export type ReadingMetricKey =
  | 'aqi'
  | 'pm25'
  | 'pm10'
  | 'o3'
  | 'no2'
  | 'so2'
  | 'co'
  | 'wd'
  | 'ws';

export interface HourSnapshot {
  counties: Record<string, PollutantReading>;
  stations: Record<string, PollutantReading>;
  plantLoads?: Record<string, number>; // Optional hourly power plant capacity factor override (%)
}

export interface DailyAirQualityFile {
  date: string; // YYYY-MM-DD
  scenarioTitle: string;
  scenarioNote: string;
  hours: Record<string, HourSnapshot>;
}

export interface BookmarkPreset {
  id: string;
  title: string;
  subtitle: string;
  timeA: string; // YYYY-MM-DD_HH
  timeB: string; // YYYY-MM-DD_HH
  recommendedMetric: PollutantKey;
  recommendedMode: ViewMode;
}

export interface MayorTermMeta {
  termId: string;
  label: string;
  start: string;
  end: string;
}

export interface DataIndexFile {
  schemaVersion?: number;
  hotWindowDays?: number;
  availableYears?: number[];
  fetchedAt?: string | null;
  sourceUpdatedAt?: string | null;
  dataMode?: 'seed' | 'live';
  lastUpdated: string;
  availableDates: Record<string, string[]>;
  bookmarks: BookmarkPreset[];
  mayorTerms: MayorTermMeta[];
}

export interface StationMeta {
  id: string;
  name: string;
  county: string; // Canonical name using 臺
  type: StationType;
  lon: number;
  lat: number;
}

export interface PowerPlantMeta {
  id: string;
  name: string;
  shortName: string;
  county: string;
  fuel: '燃煤' | '燃氣' | '煤氣混燒';
  capacityMW: number;
  defaultLoadPct: number;
  lon: number;
  lat: number;
}

export interface CountyEmissionShare {
  point: number; // 點源（電廠/大型工廠）%
  line: number; // 線源（汽機車/柴油車）%
  area: number; // 面源（餐飲/營建/揚塵）%
}

export interface SourcesAndPlantsFile {
  stations: StationMeta[];
  powerPlants: PowerPlantMeta[];
  tedsShares: Record<string, CountyEmissionShare>;
}

export interface MapLayerToggles {
  mountains: boolean;
  wind: boolean;
  powerPlants: boolean;
  oceanDecor: boolean;
  spirits?: boolean;
}

export interface TimeSlot {
  date: string;
  hour: string;
}

export interface TermBaselineMetrics {
  pm25Avg: number;
  pm25WinterAvg: number;
  aqiAvg: number;
  aqiWinterAvg: number;
  /** 每日最大 8 小時平均，和環境部年報、空氣品質標準一致 */
  o3Avg: number;
  o3WinterAvg: number;
  /** 全日平均，只用於 AQHI 換算 */
  o3HourlyAvg: number;
  o3HourlyWinterAvg: number;
  no2Avg: number;
  no2WinterAvg: number;
  /** 期間總天數（平均每站）；跨任期比較請用每月平均天數，避免任期長短不同 */
  aqiOver100Days: number;
  monthlyPm25: number[]; // Length 12 (Jan..Dec)
  monthlyAqi: number[];
  monthlyO3: number[];
  monthlyO3Hourly: number[];
  monthlyNo2: number[];
  /** 該月份平均每站超標天數，12 個月加總為每年天數 */
  monthlyOver100Days: number[];
  monthlyOver150Days: number[];
}

export interface CountyTermStats extends TermBaselineMetrics {
  mayor: string;
  start: string;
  end: string;
  note?: string;
}

export interface CountySubPeriodStats extends TermBaselineMetrics {
  id: string;
  parentTermId: TermId;
  label: string;
  mayor: string;
  start: string;
  end: string;
  durationMonths: number;
  /** 期間內實際有資料的月份；其他月份的數值是以期間平均代入，不可拿來比較 */
  observedMonths: number[];
  note: string;
}

export interface CountyTermsRecord {
  zone: Exclude<AirQualityZoneId, 'all'>;
  terms: Record<TermId, CountyTermStats>;
  subPeriods?: CountySubPeriodStats[];
}

export interface TermsAggregateFile {
  generatedFrom: string;
  referenceStart: string;
  termsMeta: {
    termId: TermId;
    label: string;
    shortLabel: string;
    start: string;
    end: string;
    /** 統計實際涵蓋到的最後一天；早於 end 時畫面須標示 */
    dataEnd: string;
  }[];
  nationalBaseline: Record<TermId, TermBaselineMetrics>;
  zoneBaselines: Record<Exclude<AirQualityZoneId, 'all'>, Record<TermId, TermBaselineMetrics>>;
  counties: Record<string, CountyTermsRecord>;
  monthlySeries: {
    months: string[]; // YYYY-MM
    national: AirMonthlySeries;
    counties: Record<string, AirMonthlySeries>;
  };
}

/** 逐月實測值，順序對應 monthlySeries.months；有效日數不足的月份為 null */
export interface AirMonthlySeries {
  pm25: (number | null)[];
  over100Days: (number | null)[];
}

export type TermsSubView = 'duel' | 'trends' | 'chronicle';

export type YearlyMetricKey = 'pm25' | 'score' | 'over100' | 'cigs';

export type YearlyRangeMode = 'recent_terms' | 'all';

export interface YearlyAirRecord {
  year: number;
  pm25Avg: number | null;
  o3Avg: number | null;
  no2Avg: number | null;
  aqiOver100Days: number | null;
  isPartialYear?: boolean;
}

export interface CountyYearlyTrendsRecord {
  zone: Exclude<AirQualityZoneId, 'all'>;
  years: YearlyAirRecord[];
}

export interface YearlyTrendsFile {
  schemaVersion: string;
  dataMode?: 'seed' | 'live';
  dataNotice: string;
  generatedFrom: string;
  defaultRangeStart: number;
  /** 這一年起 PM2.5 才經標準方法校正，與之前年份不可直接比較 */
  pm25CalibratedSince?: number;
  national: YearlyAirRecord[];
  counties: Record<string, CountyYearlyTrendsRecord>;
}

export type AdvocacyEventType = 'protest' | 'press' | 'hearing';

export type AdvocacyTarget = 'local_gov' | 'central_gov' | 'facility' | 'candidates';

export type PreElectionFilterMode = 'all' | 'exclude' | 'only';

export type ChronicleMetricMode = 'pm25' | 'over100';

export type GoverningPartyCode = 'kmt' | 'dpp' | 'tpp' | 'ind';

export interface AdvocacyEventRecord {
  id: string;
  date: string; // YYYY-MM-DD
  county: string; // Canonical name using 臺
  title: string;
  eventType: AdvocacyEventType;
  groups: string[];
  targets: AdvocacyTarget[];
  isPreElection: boolean;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  /** true = 已經實測驗證 HTTP 200 與標題吻合之單篇直連網址；false = 採精準媒體站內檢索連結 */
  linkVerified: boolean;
  /** 原文已確定打不開（由 scripts/check-link-health.mjs 標記） */
  linkDead?: boolean;
  /** 原文的網頁備份（Wayback Machine）；原文失效時改連這裡 */
  archiveUrl?: string;
  /** 供自動化連結查核程式比對新聞標題之關鍵詞 */
  verifyKeywords?: string[];
}

export interface AdvocacyEventsFile {
  schemaVersion: string;
  dataMode?: string;
  dataNotice: string;
  lastReviewed: string;
  events: AdvocacyEventRecord[];
}

export type PowerPlantMilestoneCategory =
  | 'coal_cut'
  | 'coal_quality'
  | 'equipment'
  | 'gas_shift';

export interface PowerPlantMilestone {
  year: number;
  category: PowerPlantMilestoneCategory;
  title: string;
  detail: string;
}

export interface PowerPlantAnnualRecord {
  year: number;
  annualCoalMt: number | null; // 萬公噸
  annualEmissionKt: number | null; // 千公噸
  isEstimate?: boolean;
}

export interface PowerPlantHistoryRecord {
  id: string;
  name: string;
  shortName: string;
  county: string; // Canonical name using 臺
  affectedCounties: string[];
  fuelSummary: string;
  capacityMW: number;
  years: PowerPlantAnnualRecord[];
  milestones: PowerPlantMilestone[];
}

export interface PowerPlantHistoryFile {
  schemaVersion: string;
  dataMode: 'seed' | 'live';
  dataNotice: string;
  sources: { name: string; url: string }[];
  plants: PowerPlantHistoryRecord[];
}


