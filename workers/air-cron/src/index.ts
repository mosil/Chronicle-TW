/**
 * 島嶼氣息（Chronicle-TW）純 Cloudflare Workers 定期資料排程
 *
 * 排程分工：
 * - `15 * * * *`（每小時第 15 分）：
 *   1. 攜帶 `env.MOENV_API_KEY` 擷取環境部 `aqx_p_432` 即時空品（內建最多 3 次重試）
 *   2. 擷取台電即時發電量開放資料（免金鑰），計算 7 座主要火力電廠運轉負載率
 *   3. 清洗無效符號、正規化「臺」字，合併寫入 R2：
 *      - `data/daily/YYYY-MM-DD.json`（Cache-Control: public, max-age=300）
 *      - `data/index.json`（dataMode: "live", Cache-Control: public, max-age=300）
 *      - `data/factors/sources_and_plants.json`（同步更新電廠負載率）
 *   4. 防呆機制：外部 API 維護或回傳空資料時安全跳過，絕不覆寫壞檔，亦不將空時段加入 index.json。
 *
 * - `30 1 1 * *`（每月 1 日 UTC 01:30 ＝ 臺灣時間 09:30）：
 *   1. 掃描上個月所有 `data/daily/YYYY-MM-*.json`
 *   2. 逐月累加更新 `data/aggregates/terms_monthly.json` 與 `data/aggregates/yearly_trends.json`
 *   3. 將已定案之上月歷史日檔升級為長快取（Cache-Control: public, max-age=604800）
 */

export interface Env {
  AIR_DATA: R2Bucket;
  MOENV_API_KEY: string;
  MOENV_DATASET_ID?: string;
  MOENV_API_BASE?: string;
  TAIPOWER_GENARY_URL?: string;
  DATA_PREFIX?: string;
}

interface PollutantReading {
  aqi: number;
  pm25: number;
  pm10: number;
  o3: number;
  no2: number;
  so2: number;
  co: number;
  wd: number;
  ws: number;
}

interface HourSnapshot {
  counties: Record<string, PollutantReading>;
  stations: Record<string, PollutantReading>;
  plantLoads?: Record<string, number>;
}

interface DailyAirQualityFile {
  date: string;
  scenarioTitle: string;
  scenarioNote: string;
  hours: Record<string, HourSnapshot>;
}

interface DataIndexFile {
  dataMode: 'seed' | 'live';
  lastUpdated: string;
  availableDates: Record<string, string[]>;
  bookmarks: unknown[];
  mayorTerms: { termId: string; label: string; start: string; end: string }[];
}

interface PowerPlantMeta {
  id: string;
  name: string;
  shortName: string;
  county: string;
  fuel: string;
  capacityMW: number;
  defaultLoadPct: number;
  lon: number;
  lat: number;
}

interface SourcesAndPlantsFile {
  stations: unknown[];
  powerPlants: PowerPlantMeta[];
  tedsShares: Record<string, { point: number; line: number; area: number }>;
}

interface YearlyAirRecord {
  year: number;
  pm25Avg: number | null;
  o3Avg: number | null;
  no2Avg: number | null;
  aqiOver100Days: number | null;
  isPartialYear?: boolean;
}

interface YearlyTrendsFile {
  schemaVersion: string;
  dataMode?: 'seed' | 'live';
  dataNotice: string;
  generatedFrom: string;
  defaultRangeStart: number;
  national: YearlyAirRecord[];
  counties: Record<string, { zone: string; years: YearlyAirRecord[] }>;
}

interface TermBaselineMetrics {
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
  monthlyPm25: number[];
  monthlyAqi: number[];
  monthlyO3: number[];
  monthlyNo2: number[];
}

interface TermsAggregateFile {
  generatedFrom: string;
  referenceStart: string;
  termsMeta: { termId: string; label: string; shortLabel: string; start: string; end: string }[];
  nationalBaseline: Record<string, TermBaselineMetrics>;
  zoneBaselines: Record<string, Record<string, TermBaselineMetrics>>;
  counties: Record<
    string,
    {
      zone: string;
      terms: Record<string, TermBaselineMetrics & { mayor: string; start: string; end: string }>;
    }
  >;
}

const SHORT_CACHE = 'public, max-age=300';
const AGGREGATE_CACHE = 'public, max-age=3600';
const ARCHIVE_CACHE = 'public, max-age=604800';

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'data.moenv.gov.tw',
  'service.taipower.com.tw',
  'www.taipower.com.tw',
]);

const INVALID_SYMBOL_RE = /^(?:#|\*|x|X|A|-|NR|ND|N\/A|null|NaN|--|-999|-99)$/i;

const PLANT_MATCHERS: { id: string; keywords: string[] }[] = [
  { id: 'linkou', keywords: ['林口'] },
  { id: 'datan', keywords: ['大潭'] },
  { id: 'tongxiao', keywords: ['通霄'] },
  { id: 'taichung', keywords: ['台中', '臺中'] },
  { id: 'mailiao', keywords: ['麥寮'] },
  { id: 'hsinta', keywords: ['興達'] },
  { id: 'dalin', keywords: ['大林'] },
];

function roundTo(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function normalizeCountyName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^台/, '臺');
}

function parseCleanNumber(raw: unknown, maxValue = 2000): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text || INVALID_SYMBOL_RE.test(text) || /[#*xXA]/.test(text)) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num < 0 || num > maxValue) return null;
  return num;
}

function avgOrZero(values: number[], decimals = 1): number {
  if (values.length === 0) return 0;
  return roundTo(values.reduce((s, v) => s + v, 0) / values.length, decimals);
}

function avgOrNull(values: Array<number | null | undefined>, decimals = 1): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  return roundTo(valid.reduce((s, v) => s + v, 0) / valid.length, decimals);
}

function assertAllowedHttpsUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname)) {
    throw new Error(`不允許存取未列入白名單之外部主機：${parsed.hostname}`);
  }
  return parsed;
}

async function fetchJsonWithRetry<T>(
  rawUrl: string,
  maxRetries = 3,
  timeoutMs = 15000
): Promise<T> {
  assertAllowedHttpsUrl(rawUrl);
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(rawUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Chronicle-TW-AirCron/1.0 (+https://air.chronicle.tw)',
        },
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < maxRetries) {
        const delayMs = 600 * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('外部 API 擷取失敗');
}

function getTaipeiDateParts(date: Date): {
  dateStr: string;
  hourStr: string;
  year: number;
  month: number;
} {
  // 以 UTC+8 換算臺灣標準時間（無日光節約時間）
  const tw = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const year = tw.getUTCFullYear();
  const month = tw.getUTCMonth() + 1;
  const day = tw.getUTCDate();
  const hour = tw.getUTCHours();
  return {
    dateStr: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    hourStr: String(hour).padStart(2, '0'),
    year,
    month,
  };
}

async function readR2Json<T>(bucket: R2Bucket, key: string): Promise<T | null> {
  const obj = await bucket.get(key);
  if (!obj) return null;
  try {
    return (await obj.json()) as T;
  } catch {
    return null;
  }
}

async function writeR2Json(
  bucket: R2Bucket,
  key: string,
  payload: unknown,
  cacheControl: string
): Promise<void> {
  await bucket.put(key, `${JSON.stringify(payload)}\n`, {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      cacheControl,
    },
  });
}

/**
 * 解析台電即時各機組發電量開放資料，彙整 7 座主要火力發電廠運轉負載率（%）
 */
async function fetchTaipowerPlantLoads(url: string): Promise<Record<string, number>> {
  const loads: Record<string, number> = {};
  try {
    const raw = await fetchJsonWithRetry<{ aaData?: unknown[][] }>(url, 2, 12000);
    const rows = Array.isArray(raw?.aaData) ? raw.aaData : [];
    const acc = new Map<string, { net: number; cap: number }>();

    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 5) continue;
      const unitName = String(row[2] ?? '').replace(/<[^>]*>/g, '').trim();
      const capVal = parseCleanNumber(String(row[3] ?? '').replace(/,/g, ''), 20000);
      const netVal = parseCleanNumber(String(row[4] ?? '').replace(/,/g, ''), 20000);
      if (!unitName || capVal === null || capVal <= 0 || netVal === null) continue;

      for (const matcher of PLANT_MATCHERS) {
        if (matcher.keywords.some((kw) => unitName.includes(kw))) {
          const prev = acc.get(matcher.id) ?? { net: 0, cap: 0 };
          prev.net += netVal;
          prev.cap += capVal;
          acc.set(matcher.id, prev);
          break;
        }
      }
    }

    for (const [id, { net, cap }] of acc.entries()) {
      if (cap > 0) {
        loads[id] = Math.max(0, Math.min(100, Math.round((net / cap) * 100)));
      }
    }
  } catch (err) {
    // 台電資料短暫逾時時不中斷空品排程，保留空物件由既有預設負載補齊
    console.warn('[air-cron] 台電即時發電量暫時無法讀取，將略過此次電廠負載更新：', String(err));
  }
  return loads;
}

/**
 * 每小時排程（15 * * * *）：擷取環境部 aqx_p_432 與台電發電量並安全寫入 R2
 */
async function runHourlySync(env: Env, scheduledTime: number): Promise<void> {
  const prefix = (env.DATA_PREFIX || 'data').replace(/\/+$/, '');
  const datasetId = env.MOENV_DATASET_ID || 'aqx_p_432';
  const apiBase = (env.MOENV_API_BASE || 'https://data.moenv.gov.tw/api/v2').replace(/\/+$/, '');
  const taipowerUrl =
    env.TAIPOWER_GENARY_URL ||
    'https://service.taipower.com.tw/data/opendata/apply/file/d006001/001.json';

  if (!env.MOENV_API_KEY) {
    console.error('[air-cron] 尚未設定 MOENV_API_KEY Secret，已安全中止此次排程。');
    return;
  }

  const moenvUrl = new URL(`${apiBase}/${datasetId}`);
  moenvUrl.searchParams.set('format', 'json');
  moenvUrl.searchParams.set('limit', '1000');
  moenvUrl.searchParams.set('api_key', env.MOENV_API_KEY);

  let records: Record<string, unknown>[] = [];
  try {
    const payload = await fetchJsonWithRetry<{ records?: Record<string, unknown>[] }>(
      moenvUrl.toString(),
      3,
      15000
    );
    records = Array.isArray(payload?.records) ? payload.records : [];
  } catch (err) {
    console.error('[air-cron] 環境部 API 重試 3 次仍失敗，安全跳過不覆寫任何檔案：', String(err));
    return;
  }

  if (records.length === 0) {
    console.warn('[air-cron] 環境部 API 回傳空資料，安全跳過不寫入空時段。');
    return;
  }

  // 解析發佈時間（以第一筆有效 publishtime 為準，無則退回排程臺灣時間）
  const fallbackTw = getTaipeiDateParts(new Date(scheduledTime));
  let dateStr = fallbackTw.dateStr;
  let hourStr = fallbackTw.hourStr;

  for (const r of records) {
    const pub = String(r.publishtime ?? '').trim().replace(/\//g, '-');
    const match = pub.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2})/);
    if (match) {
      dateStr = `${match[1]}-${match[2]}-${match[3]}`;
      hourStr = match[4];
      break;
    }
  }

  const stations: Record<string, PollutantReading> = {};
  const countyBuckets = new Map<
    string,
    {
      aqi: number[];
      pm25: number[];
      pm10: number[];
      o3: number[];
      no2: number[];
      so2: number[];
      co: number[];
      wd: number[];
      ws: number[];
    }
  >();

  for (const r of records) {
    const county = normalizeCountyName(r.county);
    const siteName = String(r.sitename ?? '').trim();
    if (!county || !siteName) continue;

    const aqi = parseCleanNumber(r.aqi, 600);
    const pm25 = parseCleanNumber(r['pm2.5'], 1000);
    const pm10 = parseCleanNumber(r.pm10, 2000);
    const o3 = parseCleanNumber(r.o3, 500);
    const no2 = parseCleanNumber(r.no2, 500);
    const so2 = parseCleanNumber(r.so2, 500);
    const co = parseCleanNumber(r.co, 100);
    const wd = parseCleanNumber(r.wind_direc, 360);
    const ws = parseCleanNumber(r.wind_speed, 80);

    // 若主要指標全數無效，安全略過該測站
    if (aqi === null && pm25 === null && pm10 === null && o3 === null) continue;

    stations[siteName] = {
      aqi: Math.round(aqi ?? 0),
      pm25: roundTo(pm25 ?? 0, 1),
      pm10: Math.round(pm10 ?? 0),
      o3: Math.round(o3 ?? 0),
      no2: roundTo(no2 ?? 0, 1),
      so2: roundTo(so2 ?? 0, 1),
      co: roundTo(co ?? 0, 2),
      wd: Math.round(wd ?? 0),
      ws: roundTo(ws ?? 0, 1),
    };

    if (!countyBuckets.has(county)) {
      countyBuckets.set(county, {
        aqi: [],
        pm25: [],
        pm10: [],
        o3: [],
        no2: [],
        so2: [],
        co: [],
        wd: [],
        ws: [],
      });
    }
    const b = countyBuckets.get(county)!;
    if (aqi !== null) b.aqi.push(aqi);
    if (pm25 !== null) b.pm25.push(pm25);
    if (pm10 !== null) b.pm10.push(pm10);
    if (o3 !== null) b.o3.push(o3);
    if (no2 !== null) b.no2.push(no2);
    if (so2 !== null) b.so2.push(so2);
    if (co !== null) b.co.push(co);
    if (wd !== null) b.wd.push(wd);
    if (ws !== null) b.ws.push(ws);
  }

  const counties: Record<string, PollutantReading> = {};
  for (const [county, b] of countyBuckets.entries()) {
    counties[county] = {
      aqi: avgOrZero(b.aqi, 0),
      pm25: avgOrZero(b.pm25, 1),
      pm10: avgOrZero(b.pm10, 0),
      o3: avgOrZero(b.o3, 0),
      no2: avgOrZero(b.no2, 1),
      so2: avgOrZero(b.so2, 1),
      co: avgOrZero(b.co, 2),
      wd: avgOrZero(b.wd, 0),
      ws: avgOrZero(b.ws, 1),
    };
  }

  // 防呆檢查：必須至少涵蓋 10 個有效縣市才允許寫入，避免異常維護回傳殘缺資料
  if (Object.keys(counties).length < 10) {
    console.warn(
      `[air-cron] 有效縣市數僅 ${Object.keys(counties).length}（低於安全門檻 10），略過寫入保護既有資料。`
    );
    return;
  }

  const plantLoads = await fetchTaipowerPlantLoads(taipowerUrl);

  // 1. 讀取並合併當日 daily/YYYY-MM-DD.json
  const dailyKey = `${prefix}/daily/${dateStr}.json`;
  const existingDaily = await readR2Json<DailyAirQualityFile>(env.AIR_DATA, dailyKey);
  const updatedDaily: DailyAirQualityFile = existingDaily
    ? {
        ...existingDaily,
        hours: {
          ...existingDaily.hours,
          [hourStr]: {
            counties,
            stations,
            ...(Object.keys(plantLoads).length > 0 ? { plantLoads } : {}),
          },
        },
      }
    : {
        date: dateStr,
        scenarioTitle: `${dateStr.replace(/-/g, '/')} 即時空品同步紀錄`,
        scenarioNote: '由 Cloudflare Workers 每小時自動同步環境部與台灣電力公司開放資料。',
        hours: {
          [hourStr]: {
            counties,
            stations,
            ...(Object.keys(plantLoads).length > 0 ? { plantLoads } : {}),
          },
        },
      };

  await writeR2Json(env.AIR_DATA, dailyKey, updatedDaily, SHORT_CACHE);

  // 2. 更新 index.json（僅在日檔寫入成功後才登記該時段）
  const indexKey = `${prefix}/index.json`;
  const existingIndex = await readR2Json<DataIndexFile>(env.AIR_DATA, indexKey);
  const availableDates: Record<string, string[]> = { ...(existingIndex?.availableDates ?? {}) };
  const hoursSet = new Set(availableDates[dateStr] ?? []);
  hoursSet.add(hourStr);
  availableDates[dateStr] = [...hoursSet].sort();

  const updatedIndex: DataIndexFile = {
    dataMode: 'live',
    lastUpdated: `${dateStr}T${hourStr}:00:00+08:00`,
    availableDates,
    bookmarks: existingIndex?.bookmarks ?? [],
    mayorTerms: existingIndex?.mayorTerms ?? [
      { termId: '2014-2018', label: '2014–2018 任期', start: '2014-12-25', end: '2018-12-24' },
      { termId: '2018-2022', label: '2018–2022 任期', start: '2018-12-25', end: '2022-12-24' },
      { termId: '2022-2026', label: '2022–2026 任期', start: '2022-12-25', end: '2026-12-24' },
    ],
  };

  await writeR2Json(env.AIR_DATA, indexKey, updatedIndex, SHORT_CACHE);

  // 3. 若有最新台電電廠負載率，同步更新 factors/sources_and_plants.json
  if (Object.keys(plantLoads).length > 0) {
    const factorsKey = `${prefix}/factors/sources_and_plants.json`;
    const existingFactors = await readR2Json<SourcesAndPlantsFile>(env.AIR_DATA, factorsKey);
    if (existingFactors && Array.isArray(existingFactors.powerPlants)) {
      const refreshed: SourcesAndPlantsFile = {
        ...existingFactors,
        powerPlants: existingFactors.powerPlants.map((plant) => ({
          ...plant,
          defaultLoadPct: plantLoads[plant.id] ?? plant.defaultLoadPct,
        })),
      };
      await writeR2Json(env.AIR_DATA, factorsKey, refreshed, SHORT_CACHE);
    }
  }

  console.log(`[air-cron] 已成功同步 ${dateStr} ${hourStr}:00（${Object.keys(counties).length} 縣市）。`);
}

/**
 * 每月 1 日排程（30 1 1 * *，臺灣時間 09:30）：
 * 讀取上個月所有 daily/*.json，更新 terms_monthly.json 與 yearly_trends.json，
 * 並將已定案歷史日檔套用長快取（max-age=604800）。
 */
async function runMonthlyRollup(env: Env, scheduledTime: number): Promise<void> {
  const prefix = (env.DATA_PREFIX || 'data').replace(/\/+$/, '');
  const nowTw = getTaipeiDateParts(new Date(scheduledTime));

  // 計算上個月年份與月份
  const prevYear = nowTw.month === 1 ? nowTw.year - 1 : nowTw.year;
  const prevMonth = nowTw.month === 1 ? 12 : nowTw.month - 1;
  const prevMonthPrefix = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
  const listPrefix = `${prefix}/daily/${prevMonthPrefix}-`;

  const listed = await env.AIR_DATA.list({ prefix: listPrefix, limit: 100 });
  if (listed.objects.length === 0) {
    console.log(`[air-cron] 上月（${prevMonthPrefix}）尚無 daily 資料，略過月度彙整。`);
    return;
  }

  const countyMonthAcc = new Map<
    string,
    {
      pm25: number[];
      aqi: number[];
      o3: number[];
      no2: number[];
      over100Days: number;
      over150Days: number;
    }
  >();

  for (const obj of listed.objects) {
    const daily = await readR2Json<DailyAirQualityFile>(env.AIR_DATA, obj.key);
    if (!daily || !daily.hours) continue;

    // 1. 將上月定案日檔升級為 7 天長快取（max-age=604800）
    await writeR2Json(env.AIR_DATA, obj.key, daily, ARCHIVE_CACHE);

    // 2. 計算單日各縣市均值與單日最高 AQI
    const dayMaxAqi = new Map<string, number>();
    for (const snapshot of Object.values(daily.hours)) {
      for (const [county, reading] of Object.entries(snapshot.counties ?? {})) {
        if (!countyMonthAcc.has(county)) {
          countyMonthAcc.set(county, {
            pm25: [],
            aqi: [],
            o3: [],
            no2: [],
            over100Days: 0,
            over150Days: 0,
          });
        }
        const acc = countyMonthAcc.get(county)!;
        if (reading.pm25 > 0) acc.pm25.push(reading.pm25);
        if (reading.aqi > 0) acc.aqi.push(reading.aqi);
        if (reading.o3 > 0) acc.o3.push(reading.o3);
        if (reading.no2 > 0) acc.no2.push(reading.no2);
        const prevMax = dayMaxAqi.get(county) ?? 0;
        if (reading.aqi > prevMax) dayMaxAqi.set(county, reading.aqi);
      }
    }

    for (const [county, maxAqi] of dayMaxAqi.entries()) {
      const acc = countyMonthAcc.get(county)!;
      if (maxAqi > 100) acc.over100Days += 1;
      if (maxAqi > 150) acc.over150Days += 1;
    }
  }

  // 3. 更新 aggregates/terms_monthly.json 對應月份曲線與當屆統計
  const termsKey = `${prefix}/aggregates/terms_monthly.json`;
  const existingTerms = await readR2Json<TermsAggregateFile>(env.AIR_DATA, termsKey);
  if (existingTerms) {
    const activeTermId = prevYear >= 2023 ? '2022-2026' : prevYear >= 2019 ? '2018-2022' : '2014-2018';
    const monthIndex = prevMonth - 1;
    for (const [county, acc] of countyMonthAcc.entries()) {
      const termStats = existingTerms.counties?.[county]?.terms?.[activeTermId];
      if (!termStats) continue;
      if (acc.pm25.length > 0) termStats.monthlyPm25[monthIndex] = avgOrZero(acc.pm25, 1);
      if (acc.aqi.length > 0) termStats.monthlyAqi[monthIndex] = avgOrZero(acc.aqi, 0);
      if (acc.o3.length > 0) termStats.monthlyO3[monthIndex] = avgOrZero(acc.o3, 1);
      if (acc.no2.length > 0) termStats.monthlyNo2[monthIndex] = avgOrZero(acc.no2, 1);
      termStats.pm25Avg = avgOrZero(termStats.monthlyPm25.filter((v) => v > 0), 1);
      termStats.aqiAvg = avgOrZero(termStats.monthlyAqi.filter((v) => v > 0), 0);
      termStats.o3Avg = avgOrZero(termStats.monthlyO3.filter((v) => v > 0), 1);
      termStats.no2Avg = avgOrZero(termStats.monthlyNo2.filter((v) => v > 0), 1);
    }
    await writeR2Json(env.AIR_DATA, termsKey, existingTerms, AGGREGATE_CACHE);
  }

  // 4. 更新 aggregates/yearly_trends.json 對應年度數據與全臺平均
  const trendsKey = `${prefix}/aggregates/yearly_trends.json`;
  const existingTrends = await readR2Json<YearlyTrendsFile>(env.AIR_DATA, trendsKey);
  if (existingTrends) {
    existingTrends.dataMode = 'live';
    const isFullYearFinished = prevMonth === 12;

    for (const [county, acc] of countyMonthAcc.entries()) {
      const rec = existingTrends.counties?.[county];
      if (!rec) continue;
      const monthPm25 = avgOrNull(acc.pm25, 1);
      const monthO3 = avgOrNull(acc.o3, 1);
      const monthNo2 = avgOrNull(acc.no2, 1);

      let yearEntry = rec.years.find((y) => y.year === prevYear);
      if (!yearEntry) {
        yearEntry = {
          year: prevYear,
          pm25Avg: monthPm25,
          o3Avg: monthO3,
          no2Avg: monthNo2,
          aqiOver100Days: acc.over100Days,
          isPartialYear: !isFullYearFinished,
        };
        rec.years.push(yearEntry);
        rec.years.sort((a, b) => a.year - b.year);
      } else {
        // 採月次漸進權重平滑更新年度累積均值
        const weight = 1 / Math.max(1, prevMonth);
        if (monthPm25 !== null) {
          yearEntry.pm25Avg =
            yearEntry.pm25Avg !== null
              ? roundTo(yearEntry.pm25Avg * (1 - weight) + monthPm25 * weight, 1)
              : monthPm25;
        }
        if (monthO3 !== null) {
          yearEntry.o3Avg =
            yearEntry.o3Avg !== null
              ? roundTo(yearEntry.o3Avg * (1 - weight) + monthO3 * weight, 1)
              : monthO3;
        }
        if (monthNo2 !== null) {
          yearEntry.no2Avg =
            yearEntry.no2Avg !== null
              ? roundTo(yearEntry.no2Avg * (1 - weight) + monthNo2 * weight, 1)
              : monthNo2;
        }
        yearEntry.aqiOver100Days = (yearEntry.aqiOver100Days ?? 0) + acc.over100Days;
        yearEntry.isPartialYear = !isFullYearFinished;
      }
    }

    // 重算該年度全臺 22 縣市算術平均
    const countyYearRows = Object.values(existingTrends.counties)
      .map((c) => c.years.find((y) => y.year === prevYear))
      .filter((r): r is YearlyAirRecord => Boolean(r));

    const natRow: YearlyAirRecord = {
      year: prevYear,
      pm25Avg: avgOrNull(countyYearRows.map((r) => r.pm25Avg), 1),
      o3Avg: avgOrNull(countyYearRows.map((r) => r.o3Avg), 1),
      no2Avg: avgOrNull(countyYearRows.map((r) => r.no2Avg), 1),
      aqiOver100Days: avgOrNull(countyYearRows.map((r) => r.aqiOver100Days), 0),
      isPartialYear: !isFullYearFinished,
    };

    const existingNatIdx = existingTrends.national.findIndex((y) => y.year === prevYear);
    if (existingNatIdx >= 0) {
      existingTrends.national[existingNatIdx] = natRow;
    } else {
      existingTrends.national.push(natRow);
      existingTrends.national.sort((a, b) => a.year - b.year);
    }

    await writeR2Json(env.AIR_DATA, trendsKey, existingTrends, AGGREGATE_CACHE);
  }

  console.log(
    `[air-cron] 已完成 ${prevMonthPrefix} 月度彙整（${listed.objects.length} 個日檔升級長快取）。`
  );
}

const workerHandler: ExportedHandler<Env> = {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (controller.cron === '30 1 1 * *') {
      ctx.waitUntil(runMonthlyRollup(env, controller.scheduledTime));
      return;
    }
    ctx.waitUntil(runHourlySync(env, controller.scheduledTime));
  },

  async fetch(): Promise<Response> {
    return new Response(
      JSON.stringify({
        service: 'chronicle-tw-air-cron',
        status: 'ok',
        schedules: ['15 * * * *', '30 1 1 * *'],
      }),
      {
        headers: { 'content-type': 'application/json; charset=utf-8' },
      }
    );
  },
};

export default workerHandler;
