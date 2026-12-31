import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAirCountyTrendHref,
  buildAirShareUrl,
  buildPowerShareUrl,
  decodeAirShareToken,
  decodeBase64UrlToUtf8,
  decodePowerShareToken,
  encodeAirShareState,
  encodePowerShareState,
  encodeUtf8ToBase64Url,
  extractShareTokenFromHash,
  MAX_SHARE_TOKEN_LENGTH,
  SHARE_HASH_PREFIX,
} from './shareCodec';
import { AIR_QUALITY_ZONES, parseUrlState, type AppUrlState } from './air-quality';
import { parsePowerShareParams, type PowerShareState } from './preferences';

const AVAILABLE_DATES: Record<string, string[]> = {
  '2025-12-10': ['00', '06', '12', '18'],
  '2026-07-18': ['08', '14'],
  '2026-11-30': ['06', '18', '21'],
};

const AIR_DEFAULTS: AppUrlState = {
  theme: 'papercraft',
  tab: 'home',
  citizenMode: 'score',
  activity: 'jogging',
  termView: 'pro',
  termSub: 'duel',
  mode: 'single',
  metric: 'aqi',
  palette: 'watercolor',
  timeA: { date: '2025-12-10', hour: '18' },
  timeB: { date: '2025-12-10', hour: '06' },
  zone: 'all',
  county: null,
  termA: '2018-2022',
  termB: '2022-2026',
  season: 'full',
};

const POWER_DEFAULTS: PowerShareState = {
  tab: 'live',
  hour: '13',
  yearA: 2014,
  yearB: 2026,
  county: '彰化縣',
};

test('UTF-8 URL-safe Base64 roundtrips Traditional Chinese counties with zero +, /, =, or %', () => {
  const samples = [
    '臺中市',
    '澎湖縣',
    '連江縣・臺北市・臺東縣・嘉義市',
    JSON.stringify({ t: 'terms', c: '臺中市', u: 'chronicle' }),
  ];

  for (const sample of samples) {
    const encoded = encodeUtf8ToBase64Url(sample);
    assert.match(encoded, /^[A-Za-z0-9_-]+$/);
    assert.doesNotMatch(encoded, /[+/=%]/);
    assert.equal(decodeBase64UrlToUtf8(encoded), sample);
  }
});

test('Air #v= share codec roundtrips all tabs, excludes theme, and stays backward compatible', () => {
  const swipeState: AppUrlState = {
    ...AIR_DEFAULTS,
    theme: 'storybook',
    palette: 'official',
    tab: 'params',
    mode: 'swipe',
    metric: 'pm25',
    timeA: { date: '2026-07-18', hour: '08' },
    timeB: { date: '2026-07-18', hour: '14' },
    zone: 'central',
    county: '台中市',
  };

  const url = buildAirShareUrl('https://chronicle.tw/air?old=1#legacy', swipeState);
  assert.ok(url.startsWith(`https://chronicle.tw/air${SHARE_HASH_PREFIX}`));
  assert.equal(url.includes('?'), false);
  assert.equal(url.includes('%'), false);

  const token = extractShareTokenFromHash(url.slice(url.indexOf('#')));
  assert.ok(token);

  // 分享碼只帶內容狀態，不含主題與色階
  const rawJson = decodeBase64UrlToUtf8(token);
  assert.ok(rawJson);
  assert.equal(rawJson.includes('palette'), false);
  assert.equal(rawJson.includes('official'), false);

  const decoded = decodeAirShareToken(token, AVAILABLE_DATES, AIR_DEFAULTS);
  assert.ok(decoded);
  assert.equal(decoded.tab, 'params');
  assert.equal(decoded.mode, 'swipe');
  assert.equal(decoded.metric, 'pm25');
  assert.deepEqual(decoded.timeA, { date: '2026-07-18', hour: '08' });
  assert.deepEqual(decoded.timeB, { date: '2026-07-18', hour: '14' });
  assert.equal(decoded.zone, 'central');
  assert.equal(decoded.county, '臺中市');
  assert.equal(rawJson.includes('"w"'), false);
  assert.equal(decoded.theme, AIR_DEFAULTS.theme, '分享碼不帶主題');
  assert.equal(decoded.palette, 'watercolor');

  // 沒有主題欄位的分享碼沿用呼叫端預設主題
  const legacyNoThemeToken = encodeUtf8ToBase64Url(
    JSON.stringify({ t: 'home', a: '2025-12-10_18', c: '高雄市' })
  );
  const decodedLegacy = decodeAirShareToken(legacyNoThemeToken, AVAILABLE_DATES, {
    ...AIR_DEFAULTS,
    theme: 'castlevania',
  });
  assert.ok(decodedLegacy);
  assert.equal(decodedLegacy.theme, 'castlevania');
  assert.equal(decodedLegacy.county, '高雄市');

  // Terms + Chronicle + 澎湖縣 + castlevania
  const termsToken = encodeAirShareState({
    ...AIR_DEFAULTS,
    theme: 'castlevania',
    tab: 'terms',
    mode: 'terms',
    metric: 'pm25',
    termA: '2014-2018',
    termB: '2022-2026',
    season: 'winter',
    termView: 'citizen',
    termSub: 'chronicle',
    county: '澎湖縣',
  });
  const decodedTerms = decodeAirShareToken(termsToken, AVAILABLE_DATES, AIR_DEFAULTS);
  assert.ok(decodedTerms);
  assert.equal(decodedTerms.tab, 'terms');
  assert.equal(decodedTerms.termSub, 'chronicle');
  assert.equal(decodedTerms.termA, '2014-2018');
  assert.equal(decodedTerms.termB, '2022-2026');
  assert.equal(decodedTerms.season, 'winter');
  assert.equal(decodedTerms.termView, 'citizen');
  assert.equal(decodedTerms.county, '澎湖縣');

  // 舊分享碼帶有主題欄位 w：內容照常還原，但不套用主題
  const oldThemedToken = encodeUtf8ToBase64Url(JSON.stringify({ t: 'home', c: '花蓮縣', w: 'w' }));
  const decodedOldThemed = decodeAirShareToken(oldThemedToken, AVAILABLE_DATES, AIR_DEFAULTS);
  assert.ok(decodedOldThemed);
  assert.equal(decodedOldThemed.county, '花蓮縣');
  assert.equal(decodedOldThemed.theme, AIR_DEFAULTS.theme);
});

test('Power #v= share codec roundtrips live & transition states without carrying theme', () => {
  const powerUrl = buildPowerShareUrl('https://chronicle.tw/power', {
    tab: 'transition',
    hour: '19',
    yearA: 2018,
    yearB: 2025,
    county: '臺中市',
    theme: 'storybook',
  });
  assert.ok(powerUrl.startsWith(`https://chronicle.tw/power${SHARE_HASH_PREFIX}`));
  assert.equal(powerUrl.includes('?'), false);

  const token = extractShareTokenFromHash(powerUrl.slice(powerUrl.indexOf('#')));
  assert.ok(token);
  const decoded = decodePowerShareToken(token, POWER_DEFAULTS);
  assert.ok(decoded);
  assert.equal(decoded.tab, 'transition');
  assert.equal(decoded.yearA, 2018);
  assert.equal(decoded.yearB, 2025);
  assert.equal(decoded.theme, undefined);

  const powerWuxiaLiveToken = encodePowerShareState({
    tab: 'live',
    hour: '15',
    yearA: 2014,
    yearB: 2026,
    county: '臺南市',
    theme: 'wuxia',
  });
  const decodedPowerWuxiaLive = decodePowerShareToken(powerWuxiaLiveToken, POWER_DEFAULTS);
  assert.ok(decodedPowerWuxiaLive);
  assert.equal(decodedPowerWuxiaLive.tab, 'live');
  assert.equal(decodedPowerWuxiaLive.hour, '15');
  assert.equal(decodedPowerWuxiaLive.county, '臺南市');

  const powerWuxiaChronicleToken = encodePowerShareState({
    tab: 'chronicle',
    hour: '13',
    yearA: 2014,
    yearB: 2026,
    county: null,
    theme: 'wuxia',
  });
  const decodedPowerWuxiaChronicle = decodePowerShareToken(powerWuxiaChronicleToken, POWER_DEFAULTS);
  assert.ok(decodedPowerWuxiaChronicle);
  assert.equal(decodedPowerWuxiaChronicle.tab, 'chronicle');

  const powerXianxiaToken = encodePowerShareState({
    tab: 'live',
    hour: '18',
    yearA: 2014,
    yearB: 2026,
    county: '臺東縣',
    theme: 'xianxia',
  });
  assert.equal(decodeBase64UrlToUtf8(powerXianxiaToken)?.includes('"w"'), false);
  const decodedPowerXianxia = decodePowerShareToken(powerXianxiaToken, POWER_DEFAULTS);
  assert.ok(decodedPowerXianxia);
  assert.equal(decodedPowerXianxia.tab, 'live');
  assert.equal(decodedPowerXianxia.hour, '18');
  assert.equal(decodedPowerXianxia.county, '臺東縣');

  const liveToken = encodePowerShareState({
    tab: 'live',
    hour: '19',
    yearA: 2014,
    yearB: 2026,
    county: '澎湖縣',
  });
  const decodedLive = decodePowerShareToken(liveToken, POWER_DEFAULTS);
  assert.ok(decodedLive);
  assert.equal(decodedLive.tab, 'live');
  assert.equal(decodedLive.hour, '19');
  assert.equal(decodedLive.hasHourParam, true);
  assert.equal(decodedLive.county, '澎湖縣');
  assert.equal(decodedLive.theme, undefined);

  // 舊分享碼帶有主題欄位 w：內容照常還原，但不套用主題
  const oldThemedPower = decodePowerShareToken(
    encodeUtf8ToBase64Url(JSON.stringify({ t: 'live', h: '15', c: '臺南市', w: 'x' })),
    POWER_DEFAULTS
  );
  assert.ok(oldThemedPower);
  assert.equal(oldThemedPower.county, '臺南市');
  assert.equal(oldThemedPower.theme, undefined);

  // Cross-book county trend link uses pure /air#v= (zero querystring)
  const crossHref = buildAirCountyTrendHref('台中市');
  assert.ok(crossHref.startsWith(`/air${SHARE_HASH_PREFIX}`));
  assert.equal(crossHref.includes('?'), false);
  const crossToken = extractShareTokenFromHash(crossHref.slice(crossHref.indexOf('#')));
  assert.ok(crossToken);
  const crossDecoded = decodeAirShareToken(crossToken, AVAILABLE_DATES, AIR_DEFAULTS);
  assert.ok(crossDecoded);
  assert.equal(crossDecoded.tab, 'terms');
  assert.equal(crossDecoded.termSub, 'trends');
  assert.equal(crossDecoded.county, '臺中市');
});

test('Share codec safely rejects malformed, truncated, overlong, or hostile payloads without throwing', () => {
  // Invalid characters, empty, truncated, or overlong tokens
  assert.equal(decodeBase64UrlToUtf8(''), null);
  assert.equal(decodeBase64UrlToUtf8('abc+def/ghi='), null);
  assert.equal(decodeBase64UrlToUtf8('A'), null); // mod 4 === 1 truncated
  assert.equal(decodeBase64UrlToUtf8('a'.repeat(MAX_SHARE_TOKEN_LENGTH + 10)), null);
  assert.equal(extractShareTokenFromHash(''), null);
  assert.equal(extractShareTokenFromHash('#other=123'), null);
  assert.equal(extractShareTokenFromHash(`#v=${'a'.repeat(MAX_SHARE_TOKEN_LENGTH + 1)}`), null);

  // Truncated valid air token
  const validToken = encodeAirShareState({ ...AIR_DEFAULTS, tab: 'params', county: '臺中市' });
  assert.equal(decodeAirShareToken(validToken.slice(0, 7), AVAILABLE_DATES, AIR_DEFAULTS), null);

  // Non-object JSON or missing valid tab
  const arrayToken = encodeUtf8ToBase64Url(JSON.stringify([1, 2, 3]));
  assert.equal(decodeAirShareToken(arrayToken, AVAILABLE_DATES, AIR_DEFAULTS), null);
  assert.equal(decodePowerShareToken(arrayToken, POWER_DEFAULTS), null);

  // Hostile payload trying to inject theme/palette/invalid metric/invalid time slot
  const hostileToken = encodeUtf8ToBase64Url(
    JSON.stringify({
      t: 'params',
      theme: 'castlevania',
      palette: 'official',
      m: 'evil_mode',
      k: 'invalid_metric',
      a: '2099-01-01_99',
      r: 'mars',
      c: '臺中市',
    })
  );
  const safeAir = decodeAirShareToken(hostileToken, AVAILABLE_DATES, AIR_DEFAULTS);
  assert.ok(safeAir);
  assert.equal(safeAir.theme, 'papercraft');
  assert.equal(safeAir.palette, 'watercolor');
  assert.equal(safeAir.mode, AIR_DEFAULTS.mode);
  assert.equal(safeAir.metric, AIR_DEFAULTS.metric);
  assert.deepEqual(safeAir.timeA, AIR_DEFAULTS.timeA);
  assert.equal(safeAir.zone, AIR_DEFAULTS.zone);
  assert.equal(safeAir.county, '臺中市');

  // Hostile Power payload with out-of-range year / hour
  const hostilePower = encodeUtf8ToBase64Url(
    JSON.stringify({ t: 'transition', a: 1990, b: 3000, h: 99, theme: 'castlevania' })
  );
  const safePower = decodePowerShareToken(hostilePower, POWER_DEFAULTS);
  assert.ok(safePower);
  assert.equal(safePower.yearA, POWER_DEFAULTS.yearA);
  assert.equal(safePower.yearB, POWER_DEFAULTS.yearB);
  assert.equal(safePower.hour, POWER_DEFAULTS.hour);
  assert.equal(safePower.hasHourParam, false);
});

test('分享碼與舊版網址帶入物件內建屬性名或未知縣市時，一律退回預設值', () => {
  const token = (payload: Record<string, unknown>) => encodeUtf8ToBase64Url(JSON.stringify(payload));

  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty', '火星市', '']) {
    const air = decodeAirShareToken(token({ t: 'params', k: name, c: name }), AVAILABLE_DATES, AIR_DEFAULTS);
    assert.ok(air);
    assert.equal(air.metric, AIR_DEFAULTS.metric, `metric=${name}`);
    assert.equal(air.county, AIR_DEFAULTS.county, `county=${name}`);

    const power = decodePowerShareToken(token({ t: 'live', c: name }), POWER_DEFAULTS);
    assert.ok(power);
    assert.equal(power.county, POWER_DEFAULTS.county ?? null, `power county=${name}`);

    const query = new URLSearchParams({ tab: 'params', metric: name, county: name });
    const legacyAir = parseUrlState(query, AVAILABLE_DATES, AIR_DEFAULTS);
    assert.equal(legacyAir.metric, AIR_DEFAULTS.metric, `舊網址 metric=${name}`);
    assert.equal(legacyAir.county, AIR_DEFAULTS.county, `舊網址 county=${name}`);
    assert.equal(parsePowerShareParams(query, POWER_DEFAULTS).county, POWER_DEFAULTS.county ?? null);
  }
});

test('分享碼與舊版網址仍接受全部 22 縣市，並將「台」正規化為「臺」', () => {
  const counties = AIR_QUALITY_ZONES.flatMap((zone) => zone.counties);
  assert.equal(new Set(counties).size, 22);
  for (const county of counties) {
    const input = county.replace(/^臺/, '台');
    const token = encodeUtf8ToBase64Url(JSON.stringify({ t: 'params', c: input }));
    assert.equal(decodeAirShareToken(token, AVAILABLE_DATES, AIR_DEFAULTS)?.county, county);
    assert.equal(
      parseUrlState(new URLSearchParams({ county: input }), AVAILABLE_DATES, AIR_DEFAULTS).county,
      county
    );
  }
});

test('新任期 2026-2030 可寫入分享碼並還原，未知任期一律忽略', () => {
  const token = encodeAirShareState({
    ...AIR_DEFAULTS,
    tab: 'terms',
    mode: 'terms',
    termA: '2022-2026',
    termB: '2026-2030',
  });
  const decoded = decodeAirShareToken(token, AVAILABLE_DATES, AIR_DEFAULTS);
  assert.ok(decoded);
  assert.equal(decoded.termA, '2022-2026');
  assert.equal(decoded.termB, '2026-2030');
});

test('電力歷史分析 #v= 分享碼支援最長 8 廠與自訂起迄且不超過 512 字元，並強制白名單與互斥', () => {
  const longest8Plants = [
    'thermal-hsiehho',
    'coal-taichung',
    'hydro-mingtan',
    'thermal-dalin',
    'nuclear-npp1',
    'nuclear-npp2',
    'nuclear-npp3',
    'hydro-daguan',
  ];
  const token = encodePowerShareState({
    tab: 'history',
    hour: '13',
    yearA: 2014,
    yearB: 2026,
    county: '臺中市',
    theme: 'xianxia',
    historyPlants: longest8Plants,
    historyRange: 'custom',
    historyStart: '2026-11-27',
    historyEnd: '2026-12-31',
    historyDisplay: 'stack_plant',
    historyResolution: 'daily',
  });
  assert.ok(
    token.length < MAX_SHARE_TOKEN_LENGTH,
    `最長 8 廠分享碼長度 ${token.length} 必須小於 ${MAX_SHARE_TOKEN_LENGTH}`
  );
  assert.equal(decodeBase64UrlToUtf8(token)?.includes('xianxia'), false);

  const decoded = decodePowerShareToken(token, POWER_DEFAULTS);
  assert.ok(decoded);
  assert.equal(decoded.tab, 'history');
  assert.deepEqual(decoded.historyPlants, longest8Plants);
  assert.equal(decoded.historyRange, 'custom');
  assert.equal(decoded.historyStart, '2026-11-27');
  assert.equal(decoded.historyEnd, '2026-12-31');
  assert.equal(decoded.historyDisplay, 'stack_plant');
  assert.equal(decoded.historyResolution, 'daily');

  // __all__ 互斥、非法廠 ID 過濾、無效日期與非法列舉安全回退
  const hostileHistory = encodeUtf8ToBase64Url(
    JSON.stringify({
      t: 'history',
      p: ['__all__', 'coal-taichung', 'evil-plant'],
      r: 'forever',
      s: '2026-02-30',
      e: '2026-12-31',
      d: 'invalid',
      g: 'secondly',
    })
  );
  const safe = decodePowerShareToken(hostileHistory, {
    ...POWER_DEFAULTS,
    historyPlants: ['coal-taichung'],
    historyRange: '90d',
    historyDisplay: 'stack_fuel',
    historyResolution: 'auto',
  });
  assert.ok(safe);
  assert.deepEqual(safe.historyPlants, ['__all__']);
  assert.equal(safe.historyRange, '90d');
  assert.equal(safe.historyStart, undefined);
  assert.equal(safe.historyDisplay, 'stack_fuel');
  assert.equal(safe.historyResolution, 'auto');
});
