#!/usr/bin/env node
/**
 * 環境部歷年空氣品質逐時 CSV 批次清洗與靜態 JSON 轉檔程式
 *
 * 使用方式：
 *   node scripts/import-moenv-history.mjs
 *   node scripts/import-moenv-history.mjs --input raw_data --output dist-r2/data
 *
 * 功能特色：
 * 1. 動態掃描 raw_data/ 內所有 CSV（不寫死年份，支援 2006–2026+ 或更早歷史年度）。
 * 2. 相容環境部常見兩種格式：
 *    - 寬表格式（測站、日期、測項、00~23 小時欄位）
 *    - 長表格式（sitename/測站、county/縣市、monitordate/日期時間、AQI、PM2.5、PM10、O3、NO2、SO2、CO、風向、風速）
 * 3. 自動過濾儀器檢修與無效符號（#、*、x、A、-、NR、ND、-999、空白與負值），並統一將「台」正規化為「臺」。
 * 4. 嚴格依據 docs/spec/data-schema.md 產出可直接上傳至 Cloudflare R2 的精簡靜態檔：
 *    - daily/YYYY-MM-DD.json
 *    - aggregates/terms_monthly.json
 *    - aggregates/yearly_trends.json（早期無 PM2.5 年度安全輸出 null）
 *    - index.json（自動彙整有效日期與時段，設 dataMode: "live"）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * 縣市代表風向（與 lib/wind.ts 的 resolveCountyWindDirection 同一套規則；
 * 本腳本以純 Node.js 執行，無法直接引用 TypeScript，修改時須同步）。
 * - 風向為環狀角度，採單位向量合成；只採風向、風速皆有效且風速 ≥ 0.5 m/s 的測站。
 * - 一致度低於 0.3 時改用風速最大測站的實測風向。
 * - 全縣靜風回傳 0；上游沒有任何一站同時提供風向與風速時才回傳 null（缺值）。
 */
export function resolveCountyWindDirection(samples) {
  const paired = samples.filter((s) => s.wd !== null && s.ws !== null);
  if (paired.length === 0) return null;
  const usable = paired.filter((s) => s.ws >= 0.5);
  if (usable.length === 0) return 0;
  const x = usable.reduce((sum, s) => sum + Math.cos((s.wd * Math.PI) / 180), 0);
  const y = usable.reduce((sum, s) => sum + Math.sin((s.wd * Math.PI) / 180), 0);
  if (Math.hypot(x, y) / usable.length < 0.3) {
    const strongest = usable.reduce((best, s) => (s.ws > best.ws ? s : best));
    return Math.round(strongest.wd) % 360;
  }
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return Math.round(Math.round(deg * 1e6) / 1e6) % 360;
}

/** 列出缺值測項；數值仍填 0 以相容既有前端，判讀時以此清單排除。 */
function missingMetrics(values) {
  const missing = Object.keys(values).filter((k) => values[k] === null);
  return missing.length > 0 ? { missing } : {};
}

/** 全臺 22 縣市空品區對照（正規化「臺」字） */
export const COUNTY_TO_ZONE = {
  基隆市: 'north',
  臺北市: 'north',
  新北市: 'north',
  桃園市: 'north',
  宜蘭縣: 'north',
  新竹市: 'chumiao',
  新竹縣: 'chumiao',
  苗栗縣: 'chumiao',
  臺中市: 'central',
  彰化縣: 'central',
  南投縣: 'central',
  雲林縣: 'yunchianan',
  嘉義市: 'yunchianan',
  嘉義縣: 'yunchianan',
  臺南市: 'yunchianan',
  高雄市: 'kaoping',
  屏東縣: 'kaoping',
  花蓮縣: 'huadong',
  臺東縣: 'huadong',
  澎湖縣: 'islands',
  金門縣: 'islands',
  連江縣: 'islands',
};

/** 2014/12/25 起跨三屆法定首長任期定義 */
export const STATUTORY_TERMS = [
  {
    termId: '2014-2018',
    label: '2014–2018 執政任期',
    shortLabel: '2014–2018',
    start: '2014-12-25',
    end: '2018-12-24',
  },
  {
    termId: '2018-2022',
    label: '2018–2022 執政任期',
    shortLabel: '2018–2022',
    start: '2018-12-25',
    end: '2022-12-24',
  },
  {
    termId: '2022-2026',
    label: '2022–2026 執政任期',
    shortLabel: '2022–2026',
    start: '2022-12-25',
    end: '2026-12-24',
  },
];

const WINTER_MONTH_NUMS = new Set([1, 2, 3, 10, 11, 12]);
const INVALID_TOKEN_RE = /^(?:#|\*|x|X|A|-|NR|ND|N\/A|null|NaN|--|-999|-99)$/i;

/**
 * 將縣市名稱正規化為環境部標準「臺」字（臺北市、臺中市、臺南市、臺東縣）
 */
export function normalizeCounty(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/^台/, '臺');
  if (cleaned in COUNTY_TO_ZONE) return cleaned;
  // 相容舊縣市合併前名稱（如臺北縣、臺中縣、臺南縣、高雄縣、桃園縣）
  const legacyMap = {
    臺北縣: '新北市',
    桃園縣: '桃園市',
    臺中縣: '臺中市',
    臺南縣: '臺南市',
    高雄縣: '高雄市',
  };
  return legacyMap[cleaned] ?? cleaned;
}

/**
 * 清洗環境部數值欄位：
 * - 自動剔除 #、*、x、A、-、NR、ND、-999、空白與非有限數值
 * - 允許帶註記後綴之無效值（例如 "12#"、"34*"、"56x"、"78A"）一律視為無效回傳 null
 * - 除風向角度外，負值一律剔除回傳 null
 */
export function cleanMoenvValue(raw, { allowZero = true, maxValue = 2000 } = {}) {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text || INVALID_TOKEN_RE.test(text)) return null;
  // 環境部註記符號（# 無效值、* 程式檢核無效、x 人工檢核無效、A 系統異常）
  if (/[#*xXA]/.test(text)) return null;
  const num = Number(text);
  if (!Number.isFinite(num)) return null;
  if (num < 0 || (!allowZero && num === 0) || num > maxValue) return null;
  return num;
}

/**
 * 解析單行 RFC 4180 CSV（相容引號包覆與內部逗號）
 */
export function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function roundTo(val, decimals = 1) {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function avgOrNull(values, decimals = 1) {
  const valid = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return roundTo(sum / valid.length, decimals);
}

/**
 * 依據環境部副指標分段線性內插估算 AQI（當原始 CSV 缺少 AQI 欄位時作為客觀補算）
 */
export function computeHourlyAqi({ pm25, pm10, o3, no2, so2, co }) {
  const linearSubIndex = (val, bps) => {
    if (val === null || val === undefined || !Number.isFinite(val)) return null;
    for (const [cLo, cHi, iLo, iHi] of bps) {
      if (val <= cHi) {
        return Math.round(((iHi - iLo) / Math.max(0.0001, cHi - cLo)) * (val - cLo) + iLo);
      }
    }
    return 500;
  };

  const subs = [
    linearSubIndex(pm25, [
      [0, 15.4, 0, 50],
      [15.5, 35.4, 51, 100],
      [35.5, 54.4, 101, 150],
      [54.5, 150.4, 151, 200],
      [150.5, 250.4, 201, 300],
      [250.5, 500.4, 301, 500],
    ]),
    linearSubIndex(pm10, [
      [0, 50, 0, 50],
      [51, 100, 51, 100],
      [101, 254, 101, 150],
      [255, 354, 151, 200],
      [355, 424, 201, 300],
      [425, 604, 301, 500],
    ]),
    linearSubIndex(o3, [
      [0, 54, 0, 50],
      [55, 70, 51, 100],
      [71, 85, 101, 150],
      [86, 105, 151, 200],
      [106, 200, 201, 300],
    ]),
    linearSubIndex(no2, [
      [0, 30, 0, 50],
      [31, 100, 51, 100],
      [101, 360, 101, 150],
      [361, 649, 151, 200],
    ]),
    linearSubIndex(so2, [
      [0, 20, 0, 50],
      [21, 75, 51, 100],
      [76, 185, 101, 150],
      [186, 304, 151, 200],
    ]),
    linearSubIndex(co, [
      [0, 4.4, 0, 50],
      [4.5, 9.4, 51, 100],
      [9.5, 12.4, 101, 150],
      [12.5, 15.4, 151, 200],
    ]),
  ].filter((v) => v !== null);

  return subs.length > 0 ? Math.max(...subs) : null;
}

function normalizeItemName(raw) {
  const key = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (key === 'PM2.5' || key === 'PM25' || key === '細懸浮微粒') return 'pm25';
  if (key === 'PM10' || key === '懸浮微粒') return 'pm10';
  if (key === 'O3' || key === '臭氧') return 'o3';
  if (key === 'NO2' || key === '二氧化氮') return 'no2';
  if (key === 'SO2' || key === '二氧化硫') return 'so2';
  if (key === 'CO' || key === '一氧化碳') return 'co';
  if (key === 'AQI') return 'aqi';
  if (key === 'WIND_DIREC' || key === 'WD' || key === 'WD_HR' || key === '風向') return 'wd';
  if (key === 'WIND_SPEED' || key === 'WS' || key === 'WS_HR' || key === '風速') return 'ws';
  return null;
}

function parseDateAndHour(rawDate, rawHour) {
  const cleaned = String(rawDate || '')
    .trim()
    .replace(/\//g, '-');
  const fullMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}))?/);
  if (!fullMatch) return null;
  const [, y, m, d, embeddedH] = fullMatch;
  const hourVal = rawHour !== undefined && rawHour !== null ? Number(rawHour) : Number(embeddedH ?? 0);
  if (!Number.isInteger(hourVal) || hourVal < 0 || hourVal > 23) return null;
  return {
    date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
    hour: String(hourVal).padStart(2, '0'),
  };
}

/**
 * 讀取既有的測站→縣市對照表（來自 public/data/factors/sources_and_plants.json）
 */
function loadStationCountyLookup() {
  const lookup = new Map();
  try {
    const factorsPath = path.join(ROOT_DIR, 'public/data/factors/sources_and_plants.json');
    const factors = JSON.parse(fs.readFileSync(factorsPath, 'utf8'));
    for (const st of factors.stations ?? []) {
      lookup.set(st.name, normalizeCounty(st.county));
    }
  } catch {
    // 若無既有測站表，仍可透過 CSV 內縣市欄位運作
  }
  return lookup;
}

/**
 * 解析單一 CSV 文字內容並累加寫入 dailyBucket（結構：date -> hour -> stationName -> readingDraft）
 */
export function ingestCsvText(csvText, dailyBucket, stationCountyMap) {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return 0;

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const lowerHeaders = headers.map((h) => h.toLowerCase());

  // 偵測是否為「環境部寬表格式」（含 00, 01, ... 23 欄位與「測項」欄位）
  const itemIdx = headers.findIndex((h) => /^(測項|itemname|item|pollutant)$/i.test(h));
  const hourColIndices = [];
  for (let h = 0; h < 24; h += 1) {
    const hPad = String(h).padStart(2, '0');
    const idx = headers.findIndex(
      (col) => col === hPad || col === String(h) || col.toLowerCase() === `hr${hPad}`
    );
    if (idx !== -1) hourColIndices.push({ hour: hPad, idx });
  }
  const isWideFormat = itemIdx !== -1 && hourColIndices.length >= 12;

  const stationIdx = headers.findIndex((h) => /^(測站|站名|sitename|station)$/i.test(h));
  const countyIdx = headers.findIndex((h) => /^(縣市|county|city)$/i.test(h));
  const dateIdx = headers.findIndex((h) =>
    /^(日期|監測日期|monitordate|publishtime|datetime|date)$/i.test(h)
  );

  if (dateIdx === -1) return 0;

  const ensureSlot = (date, hour, station, county) => {
    if (!dailyBucket.has(date)) dailyBucket.set(date, new Map());
    const hoursMap = dailyBucket.get(date);
    if (!hoursMap.has(hour)) hoursMap.set(hour, new Map());
    const stationsMap = hoursMap.get(hour);
    const key = station || county;
    if (!stationsMap.has(key)) {
      stationsMap.set(key, {
        station: key,
        county,
        aqi: null,
        pm25: null,
        pm10: null,
        o3: null,
        no2: null,
        so2: null,
        co: null,
        wd: null,
        ws: null,
      });
    }
    return stationsMap.get(key);
  };

  let ingestedRows = 0;

  if (isWideFormat) {
    for (let i = 1; i < lines.length; i += 1) {
      const cols = parseCsvLine(lines[i]);
      const metric = normalizeItemName(cols[itemIdx]);
      if (!metric) continue;

      const station = stationIdx !== -1 ? cols[stationIdx]?.trim() : '';
      const rawCounty = countyIdx !== -1 ? cols[countyIdx] : stationCountyMap.get(station) ?? '';
      const county = normalizeCounty(rawCounty);
      if (!county || !(county in COUNTY_TO_ZONE)) continue;

      for (const { hour, idx } of hourColIndices) {
        const parsedTime = parseDateAndHour(cols[dateIdx], Number(hour));
        if (!parsedTime) continue;
        const val = cleanMoenvValue(cols[idx], { maxValue: metric === 'wd' ? 360 : 2000 });
        if (val === null) continue;
        const slot = ensureSlot(parsedTime.date, parsedTime.hour, station, county);
        slot[metric] = val;
        ingestedRows += 1;
      }
    }
    return ingestedRows;
  }

  // 長表格式（每列為一測站單一小時之多項污染物）
  const metricColMap = new Map();
  lowerHeaders.forEach((h, idx) => {
    const mapped = normalizeItemName(h);
    if (mapped) metricColMap.set(mapped, idx);
  });

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const station = stationIdx !== -1 ? cols[stationIdx]?.trim() : '';
    const rawCounty = countyIdx !== -1 ? cols[countyIdx] : stationCountyMap.get(station) ?? '';
    const county = normalizeCounty(rawCounty);
    if (!county || !(county in COUNTY_TO_ZONE)) continue;

    const parsedTime = parseDateAndHour(cols[dateIdx]);
    if (!parsedTime) continue;

    const slot = ensureSlot(parsedTime.date, parsedTime.hour, station, county);
    let anyValid = false;
    for (const [metric, colIdx] of metricColMap.entries()) {
      const val = cleanMoenvValue(cols[colIdx], { maxValue: metric === 'wd' ? 360 : 2000 });
      if (val !== null) {
        slot[metric] = val;
        anyValid = true;
      }
    }
    if (anyValid) ingestedRows += 1;
  }

  return ingestedRows;
}

/**
 * 將累加的 dailyBucket 轉換為符合 data-schema.md 的每日檔案、跨任期月報、歷年動態年度趨勢與 index.json
 */
export function buildAggregatesFromDaily(dailyBucket, existingTermsMeta = null) {
  const dailyFiles = new Map();
  const availableDates = {};

  const sortedDates = [...dailyBucket.keys()].sort();

  // 年統計累加器：county -> year -> arrays
  const yearlyAcc = new Map();
  // 任期統計累加器：county -> termId -> month(1..12) -> arrays
  const termAcc = new Map();

  const ensureCountyYear = (county, year) => {
    if (!yearlyAcc.has(county)) yearlyAcc.set(county, new Map());
    const yMap = yearlyAcc.get(county);
    if (!yMap.has(year)) {
      yMap.set(year, {
        pm25: [],
        o3: [],
        no2: [],
        dailyMaxAqiByDate: new Map(),
      });
    }
    return yMap.get(year);
  };

  const findTermId = (dateStr) => {
    for (const t of STATUTORY_TERMS) {
      if (dateStr >= t.start && dateStr <= t.end) return t.termId;
    }
    return null;
  };

  const ensureCountyTerm = (county, termId) => {
    if (!termAcc.has(county)) termAcc.set(county, new Map());
    const tMap = termAcc.get(county);
    if (!tMap.has(termId)) {
      tMap.set(termId, {
        months: Array.from({ length: 12 }, () => ({ pm25: [], aqi: [], o3: [], no2: [] })),
        dailyMaxAqiByDate: new Map(),
      });
    }
    return tMap.get(termId);
  };

  for (const date of sortedDates) {
    const hoursMap = dailyBucket.get(date);
    const sortedHours = [...hoursMap.keys()].sort();
    const hoursPayload = {};
    const yearNum = Number(date.slice(0, 4));
    const monthIdx = Number(date.slice(5, 7)) - 1;
    const termId = findTermId(date);

    for (const hour of sortedHours) {
      const stationsMap = hoursMap.get(hour);
      const stationsOut = {};
      const byCounty = new Map();

      for (const [stName, raw] of stationsMap.entries()) {
        const computedAqi = raw.aqi ?? computeHourlyAqi(raw);
        if (computedAqi === null && raw.pm25 === null && raw.pm10 === null && raw.o3 === null) {
          continue;
        }
        const reading = {
          aqi: Math.round(computedAqi ?? 0),
          pm25: raw.pm25 !== null ? roundTo(raw.pm25, 1) : 0,
          pm10: raw.pm10 !== null ? Math.round(raw.pm10) : 0,
          o3: raw.o3 !== null ? Math.round(raw.o3) : 0,
          no2: raw.no2 !== null ? roundTo(raw.no2, 1) : 0,
          so2: raw.so2 !== null ? roundTo(raw.so2, 1) : 0,
          co: raw.co !== null ? roundTo(raw.co, 2) : 0,
          wd: raw.wd !== null ? Math.round(raw.wd) : 0,
          ws: raw.ws !== null ? roundTo(raw.ws, 1) : 0,
          ...missingMetrics({
            aqi: computedAqi,
            pm25: raw.pm25,
            pm10: raw.pm10,
            o3: raw.o3,
            no2: raw.no2,
            so2: raw.so2,
            co: raw.co,
            wd: raw.wd,
            ws: raw.ws,
          }),
        };
        stationsOut[stName] = reading;

        if (!byCounty.has(raw.county)) {
          byCounty.set(raw.county, {
            aqi: [],
            pm25: [],
            pm10: [],
            o3: [],
            no2: [],
            so2: [],
            co: [],
            wind: [],
            ws: [],
          });
        }
        const bucket = byCounty.get(raw.county);
        if (computedAqi !== null) bucket.aqi.push(computedAqi);
        if (raw.pm25 !== null) bucket.pm25.push(raw.pm25);
        if (raw.pm10 !== null) bucket.pm10.push(raw.pm10);
        if (raw.o3 !== null) bucket.o3.push(raw.o3);
        if (raw.no2 !== null) bucket.no2.push(raw.no2);
        if (raw.so2 !== null) bucket.so2.push(raw.so2);
        if (raw.co !== null) bucket.co.push(raw.co);
        bucket.wind.push({ wd: raw.wd, ws: raw.ws });
        if (raw.ws !== null) bucket.ws.push(raw.ws);
      }

      const countiesOut = {};
      for (const [county, b] of byCounty.entries()) {
        const cAqi = avgOrNull(b.aqi, 0);
        const cPm25 = avgOrNull(b.pm25, 1);
        const cPm10 = avgOrNull(b.pm10, 0);
        const cO3 = avgOrNull(b.o3, 0);
        const cNo2 = avgOrNull(b.no2, 1);
        const cSo2 = avgOrNull(b.so2, 1);
        const cCo = avgOrNull(b.co, 2);
        const cWd = resolveCountyWindDirection(b.wind);
        const cWs = avgOrNull(b.ws, 1);

        countiesOut[county] = {
          aqi: cAqi ?? 0,
          pm25: cPm25 ?? 0,
          pm10: cPm10 ?? 0,
          o3: cO3 ?? 0,
          no2: cNo2 ?? 0,
          so2: cSo2 ?? 0,
          co: cCo ?? 0,
          wd: cWd ?? 0,
          ws: cWs ?? 0,
          ...missingMetrics({
            aqi: cAqi,
            pm25: cPm25,
            pm10: cPm10,
            o3: cO3,
            no2: cNo2,
            so2: cSo2,
            co: cCo,
            wd: cWd,
            ws: cWs,
          }),
        };

        // 累加年度統計（注意：若早期年份該縣市無 PM2.5 有效讀值，不寫入 0，保留真實空陣列以輸出 null）
        const yBucket = ensureCountyYear(county, yearNum);
        if (cPm25 !== null) yBucket.pm25.push(cPm25);
        if (cO3 !== null) yBucket.o3.push(cO3);
        if (cNo2 !== null) yBucket.no2.push(cNo2);
        if (cAqi !== null) {
          const prevMax = yBucket.dailyMaxAqiByDate.get(date) ?? 0;
          if (cAqi > prevMax) yBucket.dailyMaxAqiByDate.set(date, cAqi);
        }

        // 累加法定任期統計
        if (termId) {
          const tBucket = ensureCountyTerm(county, termId);
          const mSlot = tBucket.months[monthIdx];
          if (cPm25 !== null) mSlot.pm25.push(cPm25);
          if (cAqi !== null) mSlot.aqi.push(cAqi);
          if (cO3 !== null) mSlot.o3.push(cO3);
          if (cNo2 !== null) mSlot.no2.push(cNo2);
          if (cAqi !== null) {
            const prevMax = tBucket.dailyMaxAqiByDate.get(date) ?? 0;
            if (cAqi > prevMax) tBucket.dailyMaxAqiByDate.set(date, cAqi);
          }
        }
      }

      if (Object.keys(countiesOut).length > 0) {
        hoursPayload[hour] = {
          counties: countiesOut,
          stations: stationsOut,
        };
      }
    }

    const validHours = Object.keys(hoursPayload).sort();
    if (validHours.length > 0) {
      availableDates[date] = validHours;
      dailyFiles.set(date, {
        date,
        scenarioTitle: `${date.replace(/-/g, '/')} 環境部逐時監測紀錄`,
        scenarioNote: '由環境部歷年開放資料 CSV 清洗轉檔產生之實測資料。',
        hours: hoursPayload,
      });
    }
  }

  // 彙整動態年份清單（完全依據實際資料，不寫死 2014–2026）
  const yearSet = new Set();
  for (const yMap of yearlyAcc.values()) {
    for (const y of yMap.keys()) yearSet.add(y);
  }
  const allYears = [...yearSet].sort((a, b) => a - b);
  const currentYear = new Date().getFullYear();

  const yearlyCounties = {};
  for (const [county, zone] of Object.entries(COUNTY_TO_ZONE)) {
    const yMap = yearlyAcc.get(county);
    if (!yMap) continue;
    yearlyCounties[county] = {
      zone,
      years: allYears.map((year) => {
        const b = yMap.get(year);
        if (!b) {
          return {
            year,
            pm25Avg: null,
            o3Avg: null,
            no2Avg: null,
            aqiOver100Days: null,
            ...(year >= currentYear ? { isPartialYear: true } : {}),
          };
        }
        let over100 = 0;
        for (const maxAqi of b.dailyMaxAqiByDate.values()) {
          if (maxAqi > 100) over100 += 1;
        }
        return {
          year,
          pm25Avg: avgOrNull(b.pm25, 1),
          o3Avg: avgOrNull(b.o3, 1),
          no2Avg: avgOrNull(b.no2, 1),
          aqiOver100Days: b.dailyMaxAqiByDate.size > 0 ? over100 : null,
          ...(year >= currentYear ? { isPartialYear: true } : {}),
        };
      }),
    };
  }

  // 全臺算術平均年度基準線
  const yearlyNational = allYears.map((year) => {
    const rows = Object.values(yearlyCounties)
      .map((c) => c.years.find((r) => r.year === year))
      .filter(Boolean);
    return {
      year,
      pm25Avg: avgOrNull(
        rows.map((r) => r.pm25Avg),
        1
      ),
      o3Avg: avgOrNull(
        rows.map((r) => r.o3Avg),
        1
      ),
      no2Avg: avgOrNull(
        rows.map((r) => r.no2Avg),
        1
      ),
      aqiOver100Days: avgOrNull(
        rows.map((r) => r.aqiOver100Days),
        0
      ),
      ...(year >= currentYear ? { isPartialYear: true } : {}),
    };
  });

  const yearlyTrendsFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    dataNotice:
      '本資料由環境部歷年空氣品質監測開放資料清洗彙整；若早期年度尚未建置 PM2.5 測站，該欄安全保留 null 缺值。',
    generatedFrom: 'scripts/import-moenv-history.mjs',
    defaultRangeStart: allYears.includes(2014) ? 2014 : allYears[0] ?? 2014,
    national: yearlyNational,
    counties: yearlyCounties,
  };

  // 建立跨屆任期月報（terms_monthly.json）
  const summarizeTermBucket = (tBucket) => {
    const monthlyPm25 = tBucket.months.map((m) => avgOrNull(m.pm25, 1) ?? 0);
    const monthlyAqi = tBucket.months.map((m) => avgOrNull(m.aqi, 0) ?? 0);
    const monthlyO3 = tBucket.months.map((m) => avgOrNull(m.o3, 1) ?? 0);
    const monthlyNo2 = tBucket.months.map((m) => avgOrNull(m.no2, 1) ?? 0);

    const winterMonths = [0, 1, 2, 9, 10, 11];
    let over100 = 0;
    let over150 = 0;
    let over100Winter = 0;
    let over150Winter = 0;
    for (const [dateStr, maxAqi] of tBucket.dailyMaxAqiByDate.entries()) {
      const mNum = Number(dateStr.slice(5, 7));
      const isWin = WINTER_MONTH_NUMS.has(mNum);
      if (maxAqi > 100) {
        over100 += 1;
        if (isWin) over100Winter += 1;
      }
      if (maxAqi > 150) {
        over150 += 1;
        if (isWin) over150Winter += 1;
      }
    }

    return {
      pm25Avg: avgOrNull(tBucket.months.flatMap((m) => m.pm25), 1) ?? 0,
      pm25WinterAvg: avgOrNull(winterMonths.flatMap((i) => tBucket.months[i].pm25), 1) ?? 0,
      aqiAvg: avgOrNull(tBucket.months.flatMap((m) => m.aqi), 0) ?? 0,
      aqiWinterAvg: avgOrNull(winterMonths.flatMap((i) => tBucket.months[i].aqi), 0) ?? 0,
      o3Avg: avgOrNull(tBucket.months.flatMap((m) => m.o3), 1) ?? 0,
      o3WinterAvg: avgOrNull(winterMonths.flatMap((i) => tBucket.months[i].o3), 1) ?? 0,
      no2Avg: avgOrNull(tBucket.months.flatMap((m) => m.no2), 1) ?? 0,
      no2WinterAvg: avgOrNull(winterMonths.flatMap((i) => tBucket.months[i].no2), 1) ?? 0,
      aqiOver100Days: over100,
      aqiOver150Days: over150,
      aqiOver100WinterDays: over100Winter,
      aqiOver150WinterDays: over150Winter,
      monthlyPm25,
      monthlyAqi,
      monthlyO3,
      monthlyNo2,
    };
  };

  const termsCounties = {};
  for (const [county, zone] of Object.entries(COUNTY_TO_ZONE)) {
    const tMap = termAcc.get(county);
    if (!tMap) continue;
    const termsOut = {};
    for (const term of STATUTORY_TERMS) {
      const tBucket = tMap.get(term.termId);
      if (!tBucket) continue;
      const existingMayor = existingTermsMeta?.counties?.[county]?.terms?.[term.termId]?.mayor;
      termsOut[term.termId] = {
        mayor: existingMayor ?? `${term.shortLabel} 執政團隊`,
        start: term.start,
        end: term.end,
        ...summarizeTermBucket(tBucket),
      };
    }
    if (Object.keys(termsOut).length > 0) {
      termsCounties[county] = { zone, terms: termsOut };
    }
  }

  const averageMetricsList = (list) => {
    if (list.length === 0) {
      return {
        pm25Avg: 0,
        pm25WinterAvg: 0,
        aqiAvg: 0,
        aqiWinterAvg: 0,
        o3Avg: 0,
        o3WinterAvg: 0,
        no2Avg: 0,
        no2WinterAvg: 0,
        aqiOver100Days: 0,
        aqiOver150Days: 0,
        aqiOver100WinterDays: 0,
        aqiOver150WinterDays: 0,
        monthlyPm25: Array(12).fill(0),
        monthlyAqi: Array(12).fill(0),
        monthlyO3: Array(12).fill(0),
        monthlyNo2: Array(12).fill(0),
      };
    }
    const meanField = (field, dec = 1) =>
      avgOrNull(
        list.map((x) => x[field]),
        dec
      ) ?? 0;
    const meanMonthly = (field, dec = 1) =>
      Array.from({ length: 12 }, (_, idx) =>
        avgOrNull(
          list.map((x) => x[field][idx]),
          dec
        ) ?? 0
      );
    return {
      pm25Avg: meanField('pm25Avg', 1),
      pm25WinterAvg: meanField('pm25WinterAvg', 1),
      aqiAvg: meanField('aqiAvg', 0),
      aqiWinterAvg: meanField('aqiWinterAvg', 0),
      o3Avg: meanField('o3Avg', 1),
      o3WinterAvg: meanField('o3WinterAvg', 1),
      no2Avg: meanField('no2Avg', 1),
      no2WinterAvg: meanField('no2WinterAvg', 1),
      aqiOver100Days: meanField('aqiOver100Days', 0),
      aqiOver150Days: meanField('aqiOver150Days', 0),
      aqiOver100WinterDays: meanField('aqiOver100WinterDays', 0),
      aqiOver150WinterDays: meanField('aqiOver150WinterDays', 0),
      monthlyPm25: meanMonthly('monthlyPm25', 1),
      monthlyAqi: meanMonthly('monthlyAqi', 0),
      monthlyO3: meanMonthly('monthlyO3', 1),
      monthlyNo2: meanMonthly('monthlyNo2', 1),
    };
  };

  const nationalBaseline = {};
  const zoneBaselines = {};
  const zones = [...new Set(Object.values(COUNTY_TO_ZONE))];
  for (const z of zones) zoneBaselines[z] = {};

  for (const term of STATUTORY_TERMS) {
    const allStats = Object.values(termsCounties)
      .map((c) => c.terms[term.termId])
      .filter(Boolean);
    nationalBaseline[term.termId] = averageMetricsList(allStats);
    for (const z of zones) {
      const zStats = Object.values(termsCounties)
        .filter((c) => c.zone === z)
        .map((c) => c.terms[term.termId])
        .filter(Boolean);
      zoneBaselines[z][term.termId] = averageMetricsList(zStats);
    }
  }

  const termsMonthlyFile = {
    generatedFrom: 'scripts/import-moenv-history.mjs',
    referenceStart: '2014-12-25',
    termsMeta: STATUTORY_TERMS,
    nationalBaseline,
    zoneBaselines,
    counties: termsCounties,
  };

  const latestDate = sortedDates[sortedDates.length - 1];
  const latestHour = latestDate ? availableDates[latestDate]?.slice(-1)[0] ?? '00' : '00';
  const indexFile = {
    dataMode: 'live',
    lastUpdated: latestDate
      ? `${latestDate}T${latestHour}:00:00+08:00`
      : new Date().toISOString(),
    availableDates,
    bookmarks: [],
    mayorTerms: STATUTORY_TERMS.map(({ termId, label, start, end }) => ({
      termId,
      label,
      start,
      end,
    })),
  };

  return { dailyFiles, termsMonthlyFile, yearlyTrendsFile, indexFile };
}

function collectCsvFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectCsvFiles(fullPath));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.csv')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function safeWriteJson(baseOutDir, relativeFilePath, payload) {
  const resolvedBase = path.resolve(baseOutDir);
  const target = path.resolve(resolvedBase, relativeFilePath);
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    throw new Error(`禁止寫入輸出目錄以外之路徑：${relativeFilePath}`);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

function parseCliArgs(argv) {
  let inputDir = path.join(ROOT_DIR, 'raw_data');
  let outputDir = path.join(ROOT_DIR, 'dist-r2', 'data');
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--input' && argv[i + 1]) {
      inputDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--output' && argv[i + 1]) {
      outputDir = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return { inputDir, outputDir };
}

async function main() {
  const { inputDir, outputDir } = parseCliArgs(process.argv.slice(2));
  const csvFiles = collectCsvFiles(inputDir);

  if (csvFiles.length === 0) {
    console.log(
      `[import-moenv-history] 在 ${inputDir} 找不到任何 .csv 檔案。請先將環境部歷年逐時 CSV 放置於 raw_data/ 後重新執行。`
    );
    return;
  }

  const stationCountyMap = loadStationCountyLookup();
  const dailyBucket = new Map();
  let totalIngested = 0;

  for (const filePath of csvFiles) {
    const text = fs.readFileSync(filePath, 'utf8');
    const count = ingestCsvText(text, dailyBucket, stationCountyMap);
    totalIngested += count;
    console.log(`已讀取 ${path.relative(ROOT_DIR, filePath)}（清洗匯入 ${count} 筆有效觀測）`);
  }

  let existingTermsMeta = null;
  try {
    existingTermsMeta = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'public/data/aggregates/terms_monthly.json'), 'utf8')
    );
  } catch {
    // 忽略找不到既有人名對照表之情形
  }

  const { dailyFiles, termsMonthlyFile, yearlyTrendsFile, indexFile } =
    buildAggregatesFromDaily(dailyBucket, existingTermsMeta);

  for (const [date, dailyPayload] of dailyFiles.entries()) {
    safeWriteJson(outputDir, `daily/${date}.json`, dailyPayload);
  }
  safeWriteJson(outputDir, 'aggregates/terms_monthly.json', termsMonthlyFile);
  safeWriteJson(outputDir, 'aggregates/yearly_trends.json', yearlyTrendsFile);
  safeWriteJson(outputDir, 'index.json', indexFile);

  console.log(
    `[import-moenv-history] 轉檔完成！共匯入 ${totalIngested} 筆有效觀測、輸出 ${dailyFiles.size} 個每日快照，目標目錄：${outputDir}`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('[import-moenv-history] 執行失敗：', err);
    process.exitCode = 1;
  });
}
