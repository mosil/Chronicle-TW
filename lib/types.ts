export type MainTab = 'home' | 'params' | 'terms';

export type CitizenMetricMode = 'score' | 'aqhi' | 'cigs' | 'activity';

export type ActivityKey = 'jogging' | 'ventilation' | 'sensitive' | 'laundry';

export type TermPerspective = 'citizen' | 'pro';

export type ViewMode = 'single' | 'split' | 'swipe' | 'terms';

export type PaletteMode = 'watercolor' | 'official';

export type WorldThemeId = 'papercraft' | 'castlevania';

export type PollutantKey = 'aqi' | 'pm25' | 'pm10' | 'o3' | 'no2' | 'so2' | 'co';

export type TermId = '2014-2018' | '2018-2022' | '2022-2026';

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
}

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
  o3Avg: number;
  o3WinterAvg: number;
  no2Avg: number;
  no2WinterAvg: number;
  aqiOver100Days: number;
  aqiOver150Days: number;
  aqiOver100WinterDays: number;
  aqiOver150WinterDays: number;
  monthlyPm25: number[]; // Length 12 (Jan..Dec)
  monthlyAqi: number[];
  monthlyO3: number[];
  monthlyNo2: number[];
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
  }[];
  nationalBaseline: Record<TermId, TermBaselineMetrics>;
  zoneBaselines: Record<Exclude<AirQualityZoneId, 'all'>, Record<TermId, TermBaselineMetrics>>;
  counties: Record<string, CountyTermsRecord>;
}
