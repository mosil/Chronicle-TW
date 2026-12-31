import { normalizeCountyName, parseCountyName } from './air-quality';
import { isValidWorldThemeToken, resolveWorldTheme, WORLD_THEME_STORAGE_KEY } from './themes';
import type { PowerSubTab } from './power';
import type {
  PowerHistoryDisplayMode,
  PowerHistoryRangePreset,
  PowerHistoryResolution,
} from './power-history-view';
import type { MapLayerToggles, PaletteMode, WorldThemeId } from './types';

export const USER_PREFERENCES_STORAGE_KEY = 'chronicle-tw-user-prefs-v1';
export const AIR_SESSION_STATE_KEY = 'chronicle-tw-air-session-v1';
export const POWER_SESSION_STATE_KEY = 'chronicle-tw-power-session-v1';
export const FONT_SCALE_CHANGE_EVENT = 'chronicle-tw:font-scale-change';
export const WORLD_THEME_CHANGE_EVENT = 'chronicle-tw:world-theme-change';

export type FontScaleId = 'normal' | 'large' | 'xlarge';

export interface FontScaleOption {
  id: FontScaleId;
  label: string;
  pct: number;
}

export const FONT_SCALE_OPTIONS: FontScaleOption[] = [
  { id: 'normal', label: '標準', pct: 100 },
  { id: 'large', label: '大字', pct: 112.5 },
  { id: 'xlarge', label: '特大', pct: 125 },
];

export function resolveFontScale(raw: unknown): FontScaleId {
  if (raw === 'large' || raw === 'xlarge' || raw === 'normal') return raw;
  return 'normal';
}

export function getNextFontScale(current: FontScaleId): FontScaleId {
  if (current === 'normal') return 'large';
  if (current === 'large') return 'xlarge';
  return 'normal';
}

export function applyFontScaleToDocument(scale: FontScaleId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.fontScale = resolveFontScale(scale);
}

export interface UserVisualPreferences {
  theme: WorldThemeId;
  palette: PaletteMode;
  layers: MapLayerToggles;
  rpgSubtitle: boolean;
  fontScale: FontScaleId;
}

export const DEFAULT_USER_PREFERENCES: UserVisualPreferences = {
  theme: 'papercraft',
  palette: 'watercolor',
  layers: {
    mountains: true,
    wind: true,
    powerPlants: true,
    oceanDecor: true,
    spirits: true,
  },
  rpgSubtitle: false,
  fontScale: 'normal',
};

function getSafeStorage(kind: 'local' | 'session'): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * 安全讀取個人視覺偏好（相容 SSR、無痕視窗與 iframe 儲存限制）。
 * 同時向下相容早期僅儲存在 WORLD_THEME_STORAGE_KEY 的主題設定。
 */
export function readUserPreferences(storage?: Storage | null): UserVisualPreferences {
  const store = storage === undefined ? getSafeStorage('local') : storage;
  if (!store) {
    return {
      ...DEFAULT_USER_PREFERENCES,
      layers: { ...DEFAULT_USER_PREFERENCES.layers },
    };
  }

  let legacyTheme: WorldThemeId | null = null;
  try {
    const rawLegacy = store.getItem(WORLD_THEME_STORAGE_KEY);
    if (isValidWorldThemeToken(rawLegacy)) {
      legacyTheme = resolveWorldTheme(rawLegacy);
    }
  } catch {
    // 忽略儲存空間讀取異常
  }

  try {
    const raw = store.getItem(USER_PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_USER_PREFERENCES,
        theme: legacyTheme ?? DEFAULT_USER_PREFERENCES.theme,
        layers: { ...DEFAULT_USER_PREFERENCES.layers },
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserVisualPreferences> | null;
    const rawLayers = parsed?.layers;
    const layers: MapLayerToggles = {
      mountains:
        typeof rawLayers?.mountains === 'boolean'
          ? rawLayers.mountains
          : DEFAULT_USER_PREFERENCES.layers.mountains,
      wind:
        typeof rawLayers?.wind === 'boolean' ? rawLayers.wind : DEFAULT_USER_PREFERENCES.layers.wind,
      powerPlants:
        typeof rawLayers?.powerPlants === 'boolean'
          ? rawLayers.powerPlants
          : DEFAULT_USER_PREFERENCES.layers.powerPlants,
      oceanDecor:
        typeof rawLayers?.oceanDecor === 'boolean'
          ? rawLayers.oceanDecor
          : DEFAULT_USER_PREFERENCES.layers.oceanDecor,
      spirits:
        typeof rawLayers?.spirits === 'boolean'
          ? rawLayers.spirits
          : DEFAULT_USER_PREFERENCES.layers.spirits,
    };

    const resolvedTheme = isValidWorldThemeToken(parsed?.theme)
      ? resolveWorldTheme(parsed?.theme)
      : (legacyTheme ?? DEFAULT_USER_PREFERENCES.theme);

    const resolvedPalette: PaletteMode =
      parsed?.palette === 'official' || parsed?.palette === 'watercolor'
        ? parsed.palette
        : DEFAULT_USER_PREFERENCES.palette;

    return {
      theme: resolvedTheme,
      palette: resolvedPalette,
      layers,
      rpgSubtitle:
        typeof parsed?.rpgSubtitle === 'boolean'
          ? parsed.rpgSubtitle
          : DEFAULT_USER_PREFERENCES.rpgSubtitle,
      fontScale: resolveFontScale(parsed?.fontScale),
    };
  } catch {
    return {
      ...DEFAULT_USER_PREFERENCES,
      theme: legacyTheme ?? DEFAULT_USER_PREFERENCES.theme,
      layers: { ...DEFAULT_USER_PREFERENCES.layers },
    };
  }
}

/**
 * 安全合併並持久化個人視覺偏好至 localStorage（絕不寫入網址列）。
 */
export function writeUserPreferences(
  patch: Partial<Omit<UserVisualPreferences, 'layers'>> & {
    layers?: Partial<MapLayerToggles>;
  },
  storage?: Storage | null
): UserVisualPreferences {
  const current = readUserPreferences(storage);
  const next: UserVisualPreferences = {
    theme: patch.theme !== undefined ? resolveWorldTheme(patch.theme) : current.theme,
    palette: patch.palette ?? current.palette,
    layers: {
      ...current.layers,
      ...(patch.layers ?? {}),
    },
    rpgSubtitle: patch.rpgSubtitle ?? current.rpgSubtitle,
    fontScale: patch.fontScale !== undefined ? resolveFontScale(patch.fontScale) : current.fontScale,
  };

  const store = storage === undefined ? getSafeStorage('local') : storage;
  if (store) {
    try {
      store.setItem(USER_PREFERENCES_STORAGE_KEY, JSON.stringify(next));
      store.setItem(WORLD_THEME_STORAGE_KEY, next.theme);
    } catch {
      // 無痕視窗或儲存空間滿載時安全降級為記憶體狀態
    }
  }

  if (patch.theme !== undefined && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WORLD_THEME_CHANGE_EVENT, { detail: next.theme }));
  }

  if (patch.fontScale !== undefined && typeof window !== 'undefined') {
    applyFontScaleToDocument(next.fontScale);
    window.dispatchEvent(new CustomEvent(FONT_SCALE_CHANGE_EVENT, { detail: next.fontScale }));
  }

  return next;
}

/**
 * 安全讀取 sessionStorage 暫存探索狀態（保留分頁與選取縣市進度但不污染網址列）。
 */
export function readSessionState<T>(key: string, storage?: Storage | null): Partial<T> | null {
  const store = storage === undefined ? getSafeStorage('session') : storage;
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Partial<T>) : null;
  } catch {
    return null;
  }
}

/**
 * 安全寫入 sessionStorage 暫存探索狀態。
 */
export function writeSessionState<T>(key: string, value: T, storage?: Storage | null): void {
  const store = storage === undefined ? getSafeStorage('session') : storage;
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // 忽略私密瀏覽或儲存配額例外
  }
}

export interface BrowserLocationLike {
  location: {
    pathname: string;
    search: string;
    hash?: string;
  };
  history: {
    replaceState: (data: unknown, unused: string, url?: string | URL | null) => void;
  };
}

/**
 * 若目前網址列帶有查詢參數（?）或分享 Hash（#），透過 history.replaceState 整理回純淨路徑（不新增瀏覽器返回紀錄）。
 */
export function cleanBrowserUrlQuery(win?: BrowserLocationLike | null): boolean {
  const target = win === undefined ? (typeof window !== 'undefined' ? window : null) : win;
  if (!target || (!target.location?.search && !target.location?.hash)) return false;
  try {
    target.history.replaceState(null, '', target.location.pathname || '/');
    return true;
  } catch {
    return false;
  }
}

export interface PowerShareState {
  tab: PowerSubTab;
  hour: string;
  yearA: number;
  yearB: number;
  county?: string | null;
  theme?: WorldThemeId;
  historyPlants?: string[];
  historyRange?: PowerHistoryRangePreset;
  historyStart?: string;
  historyEnd?: string;
  historyDisplay?: PowerHistoryDisplayMode;
  historyResolution?: PowerHistoryResolution;
}

const POWER_SHARE_PARAM_KEYS = ['tab', 'hour', 'yA', 'yB', 'yearA', 'yearB', 'county', 'theme'];

export function hasPowerShareParams(searchParams: URLSearchParams): boolean {
  return POWER_SHARE_PARAM_KEYS.some((key) => searchParams.has(key));
}

/**
 * 按需組裝《島嶼電流》分享連結查詢參數（僅含該次比對狀態，絕不包含個人偏好 theme / palette）。
 */
export function serializePowerShareParams(state: PowerShareState): string {
  const params = new URLSearchParams();
  params.set('tab', state.tab);
  if (state.tab === 'live') {
    params.set('hour', state.hour);
    if (state.county) {
      params.set('county', normalizeCountyName(state.county));
    }
  } else if (state.tab === 'transition') {
    params.set('yearA', String(state.yearA));
    params.set('yearB', String(state.yearB));
  }
  return params.toString();
}

/**
 * 解析進入《島嶼電流》的分享連結參數（相容 yearA/yearB 與舊版 yA/yB，並安全讀取舊連結 theme）。
 */
export function parsePowerShareParams(
  searchParams: URLSearchParams,
  defaults: PowerShareState
): PowerShareState & { legacyTheme?: WorldThemeId } {
  const rawTab = searchParams.get('tab');
  const tab: PowerSubTab =
    rawTab === 'transition' || rawTab === 'chronicle' || rawTab === 'live' || rawTab === 'history'
      ? rawTab
      : defaults.tab;

  const rawHour = searchParams.get('hour');
  const hourNum = rawHour !== null ? Number(rawHour) : Number.NaN;
  const hour =
    Number.isInteger(hourNum) && hourNum >= 0 && hourNum <= 23
      ? String(hourNum).padStart(2, '0')
      : defaults.hour;

  const parseYear = (raw: string | null, fallback: number): number => {
    if (!raw) return fallback;
    const num = Number(raw);
    return Number.isInteger(num) && num >= 2014 && num <= 2026 ? num : fallback;
  };

  const yearA = parseYear(searchParams.get('yearA') ?? searchParams.get('yA'), defaults.yearA);
  const yearB = parseYear(searchParams.get('yearB') ?? searchParams.get('yB'), defaults.yearB);

  const rawCounty = searchParams.get('county');
  const county = parseCountyName(rawCounty) ?? defaults.county ?? null;

  const rawTheme = searchParams.get('theme');
  const legacyTheme = isValidWorldThemeToken(rawTheme)
    ? resolveWorldTheme(rawTheme)
    : undefined;

  return {
    tab,
    hour,
    yearA,
    yearB,
    county,
    ...(legacyTheme ? { legacyTheme } : {}),
  };
}
