import type {
  AirQualityZoneId,
  PaletteMode,
  PollutantKey,
  PollutantReading,
  SelectableTermId,
  StationType,
  TimeSlot,
  ViewMode,
  WorldThemeId,
} from './types';
import { isCalmWind, readMetric, readWindDirection } from './reading';
import { getThemePollutantFill, resolveWorldTheme } from './themes';

export interface PollutantConfig {
  key: PollutantKey;
  label: string;
  shortLabel: string;
  unit: string;
  decimals: number;
  description: string;
  /** Upper thresholds for 6 levels: Good, Moderate, USG, Unhealthy, Very Unhealthy, Hazardous */
  thresholds: [number, number, number, number, number];
}

export const POLLUTANT_CONFIGS: Record<PollutantKey, PollutantConfig> = {
  aqi: {
    key: 'aqi',
    label: 'AQI 綜合指標',
    shortLabel: 'AQI',
    unit: '指標值',
    decimals: 0,
    description: '空氣品質綜合健康指標（0–500）',
    thresholds: [50, 100, 150, 200, 300],
  },
  pm25: {
    key: 'pm25',
    label: 'PM2.5 細懸浮微粒',
    shortLabel: 'PM2.5',
    unit: 'µg/m³',
    decimals: 1,
    description: '粒徑 ≤ 2.5 微米細懸浮微粒',
    thresholds: [15.4, 35.4, 54.4, 150.4, 250.4],
  },
  pm10: {
    key: 'pm10',
    label: 'PM10 懸浮微粒',
    shortLabel: 'PM10',
    unit: 'µg/m³',
    decimals: 0,
    description: '粒徑 ≤ 10 微米懸浮微粒與揚塵',
    thresholds: [50, 100, 254, 354, 424],
  },
  o3: {
    key: 'o3',
    label: 'O3 臭氧',
    shortLabel: 'O3',
    unit: 'ppb',
    decimals: 0,
    description: '午後光化反應生成之臭氧濃度',
    thresholds: [54, 70, 85, 105, 200],
  },
  no2: {
    key: 'no2',
    label: 'NO2 二氧化氮',
    shortLabel: 'NO2',
    unit: 'ppb',
    decimals: 1,
    description: '汽機車通勤排放特徵氣體',
    thresholds: [20, 35, 53, 100, 200],
  },
  so2: {
    key: 'so2',
    label: 'SO2 二氧化硫',
    shortLabel: 'SO2',
    unit: 'ppb',
    decimals: 1,
    description: '燃煤電廠與重工業固定燃燒特徵',
    thresholds: [3, 6, 15, 35, 75],
  },
  co: {
    key: 'co',
    label: 'CO 一氧化碳',
    shortLabel: 'CO',
    unit: 'ppm',
    decimals: 2,
    description: '不完全燃燒與都會交通壅塞特徵',
    thresholds: [0.4, 0.8, 1.5, 4.4, 9.4],
  },
};

export const POLLUTANT_LIST: PollutantConfig[] = [
  POLLUTANT_CONFIGS.aqi,
  POLLUTANT_CONFIGS.pm25,
  POLLUTANT_CONFIGS.pm10,
  POLLUTANT_CONFIGS.o3,
  POLLUTANT_CONFIGS.no2,
  POLLUTANT_CONFIGS.so2,
  POLLUTANT_CONFIGS.co,
];

export interface ColorLevel {
  index: number;
  name: string;
  shortName: string;
  watercolorHex: string;
  officialHex: string;
  textOnColor: string;
}

export const AQI_LEVELS: ColorLevel[] = [
  {
    index: 0,
    name: '良好',
    shortName: '良好',
    watercolorHex: '#7FB685', // Warm sage watercolor green
    officialHex: '#00E800',
    textOnColor: '#1F3A26',
  },
  {
    index: 1,
    name: '普通',
    shortName: '普通',
    watercolorHex: '#E9C86B', // Warm ochre butter yellow
    officialHex: '#FFFF00',
    textOnColor: '#4A3908',
  },
  {
    index: 2,
    name: '對敏感族群不健康',
    shortName: '橘色提醒',
    watercolorHex: '#E38B4F', // Warm amber tangerine
    officialHex: '#FF7E00',
    textOnColor: '#4B2206',
  },
  {
    index: 3,
    name: '對所有族群不健康',
    shortName: '紅色警示',
    watercolorHex: '#C95A49', // Terracotta brick red
    officialHex: '#FF0000',
    textOnColor: '#FFF8F4',
  },
  {
    index: 4,
    name: '非常不健康',
    shortName: '紫色警報',
    watercolorHex: '#8E5A82', // Muted plum watercolor purple
    officialHex: '#8F3F97',
    textOnColor: '#FAF4F9',
  },
  {
    index: 5,
    name: '危害',
    shortName: '褐紅危害',
    watercolorHex: '#6E3B3B', // Deep mahogany brown
    officialHex: '#7E0023',
    textOnColor: '#FAF4F4',
  },
];

export const AIR_QUALITY_ZONES: {
  id: AirQualityZoneId;
  label: string;
  counties: string[];
}[] = [
  { id: 'all', label: '全臺總覽', counties: [] },
  { id: 'north', label: '北部', counties: ['基隆市', '臺北市', '新北市', '桃園市', '宜蘭縣'] },
  { id: 'chumiao', label: '竹苗', counties: ['新竹市', '新竹縣', '苗栗縣'] },
  { id: 'central', label: '中部', counties: ['臺中市', '彰化縣', '南投縣'] },
  { id: 'yunchianan', label: '雲嘉南', counties: ['雲林縣', '嘉義市', '嘉義縣', '臺南市'] },
  { id: 'kaoping', label: '高屏', counties: ['高雄市', '屏東縣'] },
  { id: 'huadong', label: '花東', counties: ['花蓮縣', '臺東縣'] },
  { id: 'islands', label: '離島', counties: ['澎湖縣', '金門縣', '連江縣'] },
];

export const STATION_TYPE_META: Record<
  StationType,
  { label: string; shortLabel: string; color: string; shape: 'circle' | 'triangle' | 'square' | 'diamond' }
> = {
  general: { label: '一般測站', shortLabel: '一般', color: '#3E6B5C', shape: 'circle' },
  traffic: { label: '交通測站', shortLabel: '交通', color: '#B4533C', shape: 'triangle' },
  industrial: { label: '工業測站', shortLabel: '工業', color: '#6E4F7D', shape: 'square' },
  background: { label: '背景測站', shortLabel: '背景', color: '#3C6E91', shape: 'diamond' },
};

/**
 * Normalizes Taiwan county names between 台 and 臺 to canonical MOENV format (臺).
 */
export function normalizeCountyName(name: string): string {
  const trimmed = name.trim();
  return trimmed.replace(/^台/, '臺');
}

const KNOWN_COUNTIES = new Set(AIR_QUALITY_ZONES.flatMap((zone) => zone.counties));

/**
 * 解析網址或分享碼帶入的縣市名稱，僅接受 22 縣市；其他值（含 constructor 等物件內建屬性名）回傳 null，
 * 避免以外部字串查表時取到內建屬性而讓頁面當掉。
 */
export function parseCountyName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = normalizeCountyName(raw);
  return KNOWN_COUNTIES.has(name) ? name : null;
}

/** 解析網址或分享碼帶入的污染物鍵名；不使用 in 運算子，因其會誤認物件內建屬性名。 */
export function parsePollutantKey(raw: unknown): PollutantKey | null {
  return typeof raw === 'string' && Object.hasOwn(POLLUTANT_CONFIGS, raw)
    ? (raw as PollutantKey)
    : null;
}

export function getZoneForCounty(countyName: string): AirQualityZoneId {
  const normalized = normalizeCountyName(countyName);
  for (const zone of AIR_QUALITY_ZONES) {
    if (zone.id !== 'all' && zone.counties.includes(normalized)) {
      return zone.id;
    }
  }
  return 'all';
}

export function getLevelIndex(metric: PollutantKey, value: number | undefined | null): number {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return -1;
  }
  const thresholds = POLLUTANT_CONFIGS[metric].thresholds;
  for (let i = 0; i < thresholds.length; i += 1) {
    if (value <= thresholds[i]) {
      return i;
    }
  }
  return 5;
}

export function getPollutantColor(
  metric: PollutantKey,
  value: number | undefined | null,
  palette: PaletteMode,
  worldTheme: WorldThemeId = 'papercraft'
): string {
  const idx = getLevelIndex(metric, value);
  return getThemePollutantFill(idx, palette, worldTheme);
}

export function getPollutantLevel(
  metric: PollutantKey,
  value: number | undefined | null
): ColorLevel | null {
  const idx = getLevelIndex(metric, value);
  if (idx < 0) return null;
  return AQI_LEVELS[idx];
}

export function formatPollutantValue(metric: PollutantKey, value: number | undefined | null): string {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return '—';
  }
  const { decimals } = POLLUTANT_CONFIGS[metric];
  if (decimals === 0) {
    return Math.round(value).toString();
  }
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return rounded.toFixed(decimals);
}

export interface ComparisonDelta {
  valueA: number;
  valueB: number;
  delta: number;
  percentChange: number | null;
  direction: 'improved' | 'worsened' | 'unchanged';
  summaryLabel: string;
}

export function computeComparisonDelta(
  metric: PollutantKey,
  readingA: PollutantReading | undefined,
  readingB: PollutantReading | undefined
): ComparisonDelta | null {
  const valueA = readMetric(readingA, metric);
  const valueB = readMetric(readingB, metric);
  if (valueA === null || valueB === null) return null;
  const rawDelta = valueB - valueA;
  const decimals = POLLUTANT_CONFIGS[metric].decimals;
  const factor = Math.pow(10, decimals);
  const delta = Math.round(rawDelta * factor) / factor;
  const percentChange = valueA > 0 ? Math.round((rawDelta / valueA) * 100) : null;

  let direction: ComparisonDelta['direction'] = 'unchanged';
  if (delta < 0) direction = 'improved';
  else if (delta > 0) direction = 'worsened';

  const signedDelta = delta > 0 ? `+${delta.toFixed(decimals)}` : delta.toFixed(decimals);
  const pctStr =
    percentChange === null
      ? ''
      : ` (${percentChange > 0 ? `+${percentChange}` : percentChange}%)`;

  const prefix =
    direction === 'improved' ? '改善' : direction === 'worsened' ? '升高' : '持平';

  return {
    valueA,
    valueB,
    delta,
    percentChange,
    direction,
    summaryLabel: `${prefix} ${signedDelta}${pctStr}`,
  };
}

export function formatTimeSlotKey(slot: TimeSlot): string {
  return `${slot.date}_${slot.hour}`;
}

export function parseTimeSlotKey(
  raw: string | null | undefined,
  availableDates: Record<string, string[]>
): TimeSlot | null {
  if (!raw) return null;
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})_(\d{2})$/);
  if (!match) return null;
  const [, date, hour] = match;
  const hours = availableDates[date];
  if (!hours || !hours.includes(hour)) return null;
  return { date, hour };
}

export function getFallbackTimeSlot(
  availableDates: Record<string, string[]>,
  preferEnd = false
): TimeSlot {
  const dates = Object.keys(availableDates).sort();
  if (dates.length === 0) {
    return { date: '2026-11-30', hour: '08' };
  }
  const date = preferEnd ? dates[dates.length - 1] : dates[0];
  const hours = availableDates[date] ?? ['08'];
  const hour = preferEnd ? hours[hours.length - 1] : hours[0];
  return { date, hour };
}

export function stepAvailableHour(
  current: TimeSlot,
  availableDates: Record<string, string[]>,
  direction: 1 | -1
): TimeSlot {
  const hours = availableDates[current.date] ?? [];
  if (hours.length === 0) return current;
  const idx = hours.indexOf(current.hour);
  if (idx === -1) {
    return { date: current.date, hour: hours[0] };
  }
  const nextIdx = (idx + direction + hours.length) % hours.length;
  return { date: current.date, hour: hours[nextIdx] };
}

export function formatWindCompass(wd: number): string {
  const normalized = ((wd % 360) + 360) % 360;
  const labels = ['北風', '東北風', '東風', '東南風', '南風', '西南風', '西風', '西北風'];
  const idx = Math.round(normalized / 45) % 8;
  return labels[idx];
}

/** 風向文字；缺測與靜風時不顯示方位，避免把填補的 0 度寫成北風 */
export function formatWindDirection(reading: PollutantReading | null | undefined): string {
  if (isCalmWind(reading)) return '靜風';
  const wd = readWindDirection(reading);
  return wd === null ? '風向缺測' : formatWindCompass(wd);
}

/** 風速文字（含單位） */
export function formatWindSpeed(reading: PollutantReading | null | undefined): string {
  const ws = readMetric(reading, 'ws');
  return ws === null ? '風速缺測' : `${ws} m/s`;
}

export interface AppUrlState {
  theme?: WorldThemeId;
  tab?: 'home' | 'params' | 'terms';
  citizenMode?: 'score' | 'aqhi' | 'cigs' | 'activity';
  activity?: 'jogging' | 'ventilation' | 'sensitive' | 'laundry';
  termView?: 'citizen' | 'pro';
  termSub?: 'duel' | 'trends' | 'chronicle';
  mode: ViewMode;
  metric: PollutantKey;
  palette: PaletteMode;
  timeA: TimeSlot;
  timeB: TimeSlot;
  zone: AirQualityZoneId;
  county: string | null;
  termA?: SelectableTermId;
  termB?: SelectableTermId;
  season?: 'full' | 'winter' | 'months';
}

const VALID_THEMES = new Set(['papercraft', 'castlevania', 'ghost', 'storybook', 'fairytale', 'wuxia', 'ink', 'xianxia', 'immortal']);
const VALID_TABS = new Set(['home', 'params', 'terms']);
const VALID_CITIZEN_MODES = new Set(['score', 'aqhi', 'cigs', 'activity']);
const VALID_ACTIVITIES = new Set(['jogging', 'ventilation', 'sensitive', 'laundry']);
const VALID_TERM_VIEWS = new Set(['citizen', 'pro']);
const VALID_TERM_SUBS = new Set(['duel', 'trends', 'chronicle']);
const VALID_TERM_IDS = new Set(['2014-2018', '2018-2022', '2022-2026', '2026-2030']);
const VALID_SEASONS = new Set(['full', 'winter', 'months']);

const AIR_SHARE_PARAM_KEYS = [
  'tab',
  'mode',
  'metric',
  'tA',
  'tB',
  'timeA',
  'timeB',
  'zone',
  'region',
  'county',
  'termA',
  'termB',
  'season',
  'termView',
  'sub',
  'citizen',
  'activity',
  'theme',
  'palette',
];

export function hasAirShareParams(searchParams: URLSearchParams): boolean {
  return AIR_SHARE_PARAM_KEYS.some((key) => searchParams.has(key));
}

/**
 * 僅於使用者主動點擊「複製分享連結」時組裝該次探索／比對狀態查詢參數。
 * 嚴格排除個人視覺偏好（theme、palette、圖層開關、RPG 副標）。
 */
export function serializeUrlState(state: AppUrlState): string {
  const params = new URLSearchParams();
  if (state.tab) {
    params.set('tab', state.tab);
  } else if (state.mode === 'terms') {
    params.set('tab', 'terms');
  }
  if (state.tab === 'params' || state.mode === 'split' || state.mode === 'swipe') {
    params.set('mode', state.mode);
  }
  if (state.tab !== 'home') {
    params.set('metric', state.metric);
  }
  if (state.tab !== 'terms' && state.mode !== 'terms') {
    params.set('timeA', formatTimeSlotKey(state.timeA));
    if (state.mode === 'split' || state.mode === 'swipe') {
      params.set('timeB', formatTimeSlotKey(state.timeB));
    }
  }
  if (state.tab === 'home') {
    if (state.citizenMode && state.citizenMode !== 'score') {
      params.set('citizen', state.citizenMode);
    }
    if (state.citizenMode === 'activity' && state.activity) {
      params.set('activity', state.activity);
    }
  }
  if (state.mode === 'terms' || state.tab === 'terms') {
    if (state.termA) params.set('termA', state.termA);
    if (state.termB) params.set('termB', state.termB);
    if (state.season && state.season !== 'full') params.set('season', state.season);
    if (state.termView && state.termView !== 'pro') params.set('termView', state.termView);
    if (state.termSub && state.termSub !== 'duel') params.set('sub', state.termSub);
  }
  if (state.zone !== 'all') {
    params.set('region', state.zone);
  }
  if (state.county) {
    params.set('county', normalizeCountyName(state.county));
  }
  return params.toString();
}

export function parseUrlState(
  searchParams: URLSearchParams,
  availableDates: Record<string, string[]>,
  defaults: AppUrlState
): AppUrlState {
  // 向下相容舊版分享連結附帶之 ?theme= 參數
  const themeRaw = searchParams.get('theme');
  const theme =
    themeRaw && VALID_THEMES.has(themeRaw)
      ? resolveWorldTheme(themeRaw)
      : defaults.theme;

  const tabRaw = searchParams.get('tab');
  const modeRaw = searchParams.get('mode');
  let tab: AppUrlState['tab'] = defaults.tab;
  if (tabRaw && VALID_TABS.has(tabRaw)) {
    tab = tabRaw as AppUrlState['tab'];
  } else if (modeRaw === 'terms') {
    tab = 'terms';
  } else if (modeRaw === 'split' || modeRaw === 'swipe') {
    tab = 'params';
  }

  const mode: ViewMode =
    modeRaw === 'single' || modeRaw === 'split' || modeRaw === 'swipe' || modeRaw === 'terms'
      ? modeRaw
      : tab === 'terms'
        ? 'terms'
        : defaults.mode;

  const citizenRaw = searchParams.get('citizen');
  const citizenMode =
    citizenRaw && VALID_CITIZEN_MODES.has(citizenRaw)
      ? (citizenRaw as AppUrlState['citizenMode'])
      : defaults.citizenMode;

  const activityRaw = searchParams.get('activity');
  const activity =
    activityRaw && VALID_ACTIVITIES.has(activityRaw)
      ? (activityRaw as AppUrlState['activity'])
      : defaults.activity;

  const termViewRaw = searchParams.get('termView');
  const termView =
    termViewRaw && VALID_TERM_VIEWS.has(termViewRaw)
      ? (termViewRaw as AppUrlState['termView'])
      : defaults.termView;

  const termSubRaw = searchParams.get('sub');
  const termSub =
    termSubRaw && VALID_TERM_SUBS.has(termSubRaw)
      ? (termSubRaw as AppUrlState['termSub'])
      : defaults.termSub;

  const metricRaw = searchParams.get('metric');
  const metric: PollutantKey = parsePollutantKey(metricRaw) ?? defaults.metric;

  // 向下相容舊版分享連結附帶之 ?palette= 參數
  const paletteRaw = searchParams.get('palette');
  const palette: PaletteMode =
    paletteRaw === 'watercolor' || paletteRaw === 'official' ? paletteRaw : defaults.palette;

  const timeA =
    parseTimeSlotKey(searchParams.get('timeA') ?? searchParams.get('tA'), availableDates) ??
    defaults.timeA;
  const timeB =
    parseTimeSlotKey(searchParams.get('timeB') ?? searchParams.get('tB'), availableDates) ??
    defaults.timeB;

  const zoneRaw = searchParams.get('region') ?? searchParams.get('zone');
  const validZones = new Set(AIR_QUALITY_ZONES.map((z) => z.id));
  const zone: AirQualityZoneId =
    zoneRaw && validZones.has(zoneRaw as AirQualityZoneId)
      ? (zoneRaw as AirQualityZoneId)
      : defaults.zone;

  const countyRaw = searchParams.get('county');
  const county = parseCountyName(countyRaw) ?? defaults.county;

  const termARaw = searchParams.get('termA');
  const termA =
    termARaw && VALID_TERM_IDS.has(termARaw)
      ? (termARaw as AppUrlState['termA'])
      : defaults.termA;

  const termBRaw = searchParams.get('termB');
  const termB =
    termBRaw && VALID_TERM_IDS.has(termBRaw)
      ? (termBRaw as AppUrlState['termB'])
      : defaults.termB;

  const seasonRaw = searchParams.get('season');
  const season =
    seasonRaw && VALID_SEASONS.has(seasonRaw)
      ? (seasonRaw as AppUrlState['season'])
      : defaults.season;

  return {
    ...(theme !== undefined ? { theme } : {}),
    ...(tab !== undefined ? { tab } : {}),
    ...(citizenMode !== undefined ? { citizenMode } : {}),
    ...(activity !== undefined ? { activity } : {}),
    ...(termView !== undefined ? { termView } : {}),
    ...(termSub !== undefined ? { termSub } : {}),
    mode,
    metric,
    palette,
    timeA,
    timeB,
    zone,
    county,
    ...(termA !== undefined ? { termA } : {}),
    ...(termB !== undefined ? { termB } : {}),
    ...(season !== undefined ? { season } : {}),
  };
}
