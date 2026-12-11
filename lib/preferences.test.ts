import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanBrowserUrlQuery,
  DEFAULT_USER_PREFERENCES,
  getNextFontScale,
  hasPowerShareParams,
  parsePowerShareParams,
  readSessionState,
  readUserPreferences,
  resolveFontScale,
  serializePowerShareParams,
  USER_PREFERENCES_STORAGE_KEY,
  writeSessionState,
  writeUserPreferences,
  type BrowserLocationLike,
  type PowerShareState,
} from './preferences';
import { hasAirShareParams, serializeUrlState } from './air-quality';
import { buildAirShareUrl, buildPowerShareUrl } from './shareCodec';
import { WORLD_THEME_STORAGE_KEY } from './themes';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function createThrowingStorage(): Storage {
  const err = () => {
    throw new Error('SecurityError: storage disabled in private mode');
  };
  return {
    length: 0,
    clear: err,
    getItem: err,
    key: err,
    removeItem: err,
    setItem: err,
  };
}

test('readUserPreferences & writeUserPreferences persist all visual preferences safely and mirror legacy theme key', () => {
  const storage = createMemoryStorage();

  // Initial defaults
  const initial = readUserPreferences(storage);
  assert.deepEqual(initial, DEFAULT_USER_PREFERENCES);

  // Partial update preserves untouched preferences
  const updated = writeUserPreferences(
    {
      theme: 'castlevania',
      palette: 'official',
      rpgSubtitle: true,
      layers: { wind: false, spirits: false },
    },
    storage
  );

  assert.equal(updated.theme, 'castlevania');
  assert.equal(updated.palette, 'official');
  assert.equal(updated.rpgSubtitle, true);
  assert.deepEqual(updated.layers, {
    mountains: true,
    wind: false,
    powerPlants: true,
    oceanDecor: true,
    spirits: false,
  });

  // Both unified key and legacy theme key are written
  assert.ok(storage.getItem(USER_PREFERENCES_STORAGE_KEY));
  assert.equal(storage.getItem(WORLD_THEME_STORAGE_KEY), 'castlevania');

  // Re-reading returns exact persisted values
  const reread = readUserPreferences(storage);
  assert.deepEqual(reread, updated);
});

test('readUserPreferences migrates legacy island-breath-world-theme and handles SSR / incognito exceptions', () => {
  const legacyStorage = createMemoryStorage({
    [WORLD_THEME_STORAGE_KEY]: 'ghost',
  });
  const migrated = readUserPreferences(legacyStorage);
  assert.equal(migrated.theme, 'castlevania');
  assert.equal(migrated.palette, 'watercolor');

  // Corrupt JSON safely falls back to defaults while preserving valid legacy theme
  const corruptStorage = createMemoryStorage({
    [WORLD_THEME_STORAGE_KEY]: 'castlevania',
    [USER_PREFERENCES_STORAGE_KEY]: '{broken-json',
  });
  assert.equal(readUserPreferences(corruptStorage).theme, 'castlevania');

  // Null storage (SSR) and throwing storage (incognito / sandboxed iframe) never throw
  assert.deepEqual(readUserPreferences(null), DEFAULT_USER_PREFERENCES);
  assert.deepEqual(readUserPreferences(createThrowingStorage()), DEFAULT_USER_PREFERENCES);
  const memoryFallback = writeUserPreferences({ theme: 'castlevania' }, createThrowingStorage());
  assert.equal(memoryFallback.theme, 'castlevania');

  // Storybook & Wuxia world themes persist & unknown strings safely fall back to papercraft
  const storybookStore = createMemoryStorage();
  const savedStorybook = writeUserPreferences({ theme: 'storybook' }, storybookStore);
  assert.equal(savedStorybook.theme, 'storybook');
  assert.equal(readUserPreferences(storybookStore).theme, 'storybook');
  assert.equal(storybookStore.getItem(WORLD_THEME_STORAGE_KEY), 'storybook');

  const wuxiaStore = createMemoryStorage();
  const savedWuxia = writeUserPreferences({ theme: 'wuxia' }, wuxiaStore);
  assert.equal(savedWuxia.theme, 'wuxia');
  assert.equal(readUserPreferences(wuxiaStore).theme, 'wuxia');
  assert.equal(wuxiaStore.getItem(WORLD_THEME_STORAGE_KEY), 'wuxia');

  const legacyInkStore = createMemoryStorage({ [WORLD_THEME_STORAGE_KEY]: 'ink' });
  assert.equal(readUserPreferences(legacyInkStore).theme, 'wuxia');

  const xianxiaStore = createMemoryStorage();
  const savedXianxia = writeUserPreferences({ theme: 'xianxia' }, xianxiaStore);
  assert.equal(savedXianxia.theme, 'xianxia');
  assert.equal(readUserPreferences(xianxiaStore).theme, 'xianxia');
  assert.equal(xianxiaStore.getItem(WORLD_THEME_STORAGE_KEY), 'xianxia');

  const legacyImmortalStore = createMemoryStorage({ [WORLD_THEME_STORAGE_KEY]: 'immortal' });
  assert.equal(readUserPreferences(legacyImmortalStore).theme, 'xianxia');

  const invalidThemeStore = createMemoryStorage({
    [USER_PREFERENCES_STORAGE_KEY]: JSON.stringify({ theme: 'neon_invalid' }),
  });
  assert.equal(readUserPreferences(invalidThemeStore).theme, 'papercraft');
});

test('readSessionState & writeSessionState handle roundtrip, corrupt JSON, and throwing storage safely', () => {
  const session = createMemoryStorage();
  writeSessionState('test-session', { tab: 'terms', county: '臺中市' }, session);
  assert.deepEqual(readSessionState<{ tab: string; county: string }>('test-session', session), {
    tab: 'terms',
    county: '臺中市',
  });

  const broken = createMemoryStorage({ 'test-session': 'not-json' });
  assert.equal(readSessionState('test-session', broken), null);

  assert.equal(readSessionState('test-session', null), null);
  assert.equal(readSessionState('test-session', createThrowingStorage()), null);
  assert.doesNotThrow(() => writeSessionState('test-session', { ok: true }, createThrowingStorage()));
});

test('cleanBrowserUrlQuery strips querystring and #v= hash via history.replaceState without adding history entries', () => {
  const calls: Array<{ data: unknown; unused: string; url?: string | URL | null }> = [];
  const winWithQuery: BrowserLocationLike = {
    location: {
      pathname: '/air',
      search: '?tab=terms&sub=trends&county=%E8%87%BA%E4%B8%AD%E5%B8%82&theme=castlevania',
      hash: '',
    },
    history: {
      replaceState(data, unused, url) {
        calls.push({ data, unused, url });
      },
    },
  };

  assert.equal(cleanBrowserUrlQuery(winWithQuery), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/air');

  const winWithHash: BrowserLocationLike = {
    location: {
      pathname: '/power',
      search: '',
      hash: '#v=eyJ0IjoidHJhbnNpdGlvbiJ9',
    },
    history: {
      replaceState(data, unused, url) {
        calls.push({ data, unused, url });
      },
    },
  };
  assert.equal(cleanBrowserUrlQuery(winWithHash), true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, '/power');

  // Already clean URL is a no-op
  const cleanWin: BrowserLocationLike = {
    location: { pathname: '/power', search: '', hash: '' },
    history: {
      replaceState() {
        throw new Error('should not be called when search and hash are empty');
      },
    },
  };
  assert.equal(cleanBrowserUrlQuery(cleanWin), false);
});

test('Power share URL serializer excludes theme/palette and roundtrips live, transition, and legacy params', () => {
  const defaults: PowerShareState = {
    tab: 'live',
    hour: '12',
    yearA: 2016,
    yearB: 2025,
    county: null,
  };

  const liveQs = serializePowerShareParams({
    tab: 'live',
    hour: '19',
    yearA: 2016,
    yearB: 2025,
    county: '台中市',
  });
  assert.doesNotMatch(liveQs, /theme=/);
  assert.doesNotMatch(liveQs, /palette=/);
  assert.match(liveQs, /tab=live/);
  assert.match(liveQs, /hour=19/);
  assert.equal(hasPowerShareParams(new URLSearchParams(liveQs)), true);

  const parsedLive = parsePowerShareParams(new URLSearchParams(liveQs), defaults);
  assert.equal(parsedLive.tab, 'live');
  assert.equal(parsedLive.hour, '19');
  assert.equal(parsedLive.county, '臺中市');

  const transQs = serializePowerShareParams({
    tab: 'transition',
    hour: '12',
    yearA: 2018,
    yearB: 2025,
    county: null,
  });
  assert.equal(transQs, 'tab=transition&yearA=2018&yearB=2025');
  const parsedTrans = parsePowerShareParams(new URLSearchParams(transQs), defaults);
  assert.equal(parsedTrans.tab, 'transition');
  assert.equal(parsedTrans.yearA, 2018);
  assert.equal(parsedTrans.yearB, 2025);

  // Legacy yA / yB & ?theme=ghost remain backward-compatible
  const parsedLegacy = parsePowerShareParams(
    new URLSearchParams('tab=transition&yA=2015&yB=2024&theme=ghost'),
    defaults
  );
  assert.equal(parsedLegacy.yearA, 2015);
  assert.equal(parsedLegacy.yearB, 2024);
  assert.equal(parsedLegacy.legacyTheme, 'castlevania');
  assert.equal(hasPowerShareParams(new URLSearchParams('')), false);
});

test('Air share URL serializer strictly omits personal visual preferences across all tabs', () => {
  const base = {
    theme: 'castlevania' as const,
    palette: 'official' as const,
    mode: 'swipe' as const,
    metric: 'pm25' as const,
    timeA: { date: '2025-12-10', hour: '06' },
    timeB: { date: '2025-12-10', hour: '18' },
    zone: 'kaoping' as const,
    county: '高雄市',
    citizenMetric: 'aqhi' as const,
    activity: 'jogging' as const,
    termA: '2014-2018' as const,
    termB: '2022-2026' as const,
    season: 'winter' as const,
    termView: 'pro' as const,
    termsSubTab: 'trends' as const,
  };

  for (const tab of ['home', 'params', 'terms'] as const) {
    const qs = serializeUrlState({ ...base, tab });
    assert.doesNotMatch(qs, /theme=/);
    assert.doesNotMatch(qs, /palette=/);
    assert.doesNotMatch(qs, /view3d=/);
    assert.doesNotMatch(qs, /rpgSubtitle=/);
    assert.equal(hasAirShareParams(new URLSearchParams(qs)), true);
  }

  assert.equal(hasAirShareParams(new URLSearchParams('')), false);
});

test('fontScale persists in localStorage, cycles cleanly, falls back safely, and never enters share URLs', () => {
  const storage = createMemoryStorage();
  assert.equal(readUserPreferences(storage).fontScale, 'normal');
  assert.equal(getNextFontScale('normal'), 'large');
  assert.equal(getNextFontScale('large'), 'xlarge');
  assert.equal(getNextFontScale('xlarge'), 'normal');
  assert.equal(resolveFontScale('unknown'), 'normal');
  assert.equal(resolveFontScale('xlarge'), 'xlarge');

  const updated = writeUserPreferences({ fontScale: 'xlarge' }, storage);
  assert.equal(updated.fontScale, 'xlarge');
  assert.equal(readUserPreferences(storage).fontScale, 'xlarge');

  const airShare = buildAirShareUrl('https://chronicle.tw/air', {
    tab: 'home',
    citizenMode: 'score',
    activity: 'jogging',
    termView: 'citizen',
    mode: 'single',
    metric: 'pm25',
    palette: 'watercolor',
    timeA: { date: '2025-12-10', hour: '18' },
    timeB: { date: '2025-12-10', hour: '06' },
    zone: 'all',
    county: '臺中市',
    termA: '2018-2022',
    termB: '2022-2026',
    season: 'full',
  });
  const powerShare = buildPowerShareUrl('https://chronicle.tw/power', {
    tab: 'live',
    hour: '13',
    yearA: 2014,
    yearB: 2026,
    county: '彰化縣',
  });
  assert.doesNotMatch(airShare, /fontScale|xlarge/i);
  assert.doesNotMatch(powerShare, /fontScale|xlarge/i);
});
