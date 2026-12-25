#!/usr/bin/env node
/**
 * 環境部歷年空氣品質逐時資料 → 任期、年度與逐月統計
 *
 * 1. 到環境部空氣品質監測網「歷年監測資料」下載各年「全部」壓縮檔，解開後放進 raw_data/
 *    https://airtw.moenv.gov.tw/CHT/Query/His_Data.aspx
 * 2. node scripts/import-moenv-history.mjs --input raw_data --output public/data
 *
 * 輸出 aggregates/terms_monthly.json 與 aggregates/yearly_trends.json。
 * 2016 年起逐年和官方年報核對，差距超過容許值就停止，不寫任何檔案。
 * 加上 --live <資料夾> 會併入 Worker 每月存的測站日統計（R2 的 aggregates/station_days/），
 * 只採用官方檔案最後一天之後的日期。
 * 加上 --daily 會另外輸出 daily/YYYY-MM-DD.json 逐時快照（檔案很多，網站統計用不到）。
 * 不輸出 index.json：該檔由 Worker 維護，覆蓋會弄丟即時資料的日期清單。
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import {
  buildTermsFile,
  buildYearlyTrendsFile,
  compareWithOfficial,
  groupBy,
  HISTORY_STATIONS,
  IGNORED_STATIONS,
  normalizeStationName,
  summarizeStationDay,
} from './air-history-stats.mjs';
import { parseCsvRows, READABLE_EXTENSIONS, readTableFile } from './air-history-tables.mjs';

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

const DAILY_METRICS = ['pm25', 'pm10', 'o3', 'no2', 'so2', 'co'];
const STATION_COUNTY_MAP = new Map([...HISTORY_STATIONS].map(([name, { county }]) => [name, county]));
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
  // 2008 年試算表為「月-日-年」
  const isoLike = cleaned.replace(/^(\d{1,2})-(\d{1,2})-(\d{4})/, '$3-$1-$2');
  const fullMatch = isoLike.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}))?/);
  if (!fullMatch) return null;
  const [, y, m, d, embeddedH] = fullMatch;
  const hourVal = rawHour !== undefined && rawHour !== null ? Number(rawHour) : Number(embeddedH ?? 0);
  if (!Number.isInteger(hourVal) || hourVal < 0 || hourVal > 23) return null;
  return {
    date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
    hour: String(hourVal).padStart(2, '0'),
  };
}

/** 測站查不到縣市時直接報錯，避免整站資料被悄悄略過 */
function resolveStationCounty(station, rawCounty, stationCountyMap) {
  const county = normalizeCounty(rawCounty || stationCountyMap.get(station));
  if (!(county in COUNTY_TO_ZONE)) {
    throw new Error(`測站「${station}」查不到縣市，請補進 scripts/air-history-stats.mjs 的 COUNTY_STATIONS`);
  }
  return county;
}

export function ingestCsvText(csvText, dailyBucket, stationCountyMap) {
  return ingestRows(parseCsvRows(csvText), dailyBucket, stationCountyMap);
}

/**
 * 將表格列累加寫入 dailyBucket（結構：date -> hour -> stationName -> readingDraft）
 */
export function ingestRows(rows, dailyBucket, stationCountyMap) {
  if (rows.length < 2) return 0;

  const headers = rows[0].map((h) => h.trim());
  const lowerHeaders = headers.map((h) => h.toLowerCase());

  // 偵測是否為「環境部寬表格式」（含 00, 01, ... 23 欄位與「測項」欄位）
  const itemIdx = headers.findIndex((h) => /^(測項|itemname|item|pollutant)$/i.test(h));
  const hourColIndices = [];
  // 2017 年以前的小時欄為 1–24，「1」代表 00:00–00:59
  const hourOffset = headers.includes('24') ? 1 : 0;
  for (let h = 0; h < 24; h += 1) {
    const hPad = String(h).padStart(2, '0');
    const label = String(h + hourOffset);
    const idx = headers.findIndex(
      (col) => col === label || col === label.padStart(2, '0') || col.toLowerCase() === `hr${hPad}`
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
    for (let i = 1; i < rows.length; i += 1) {
      const cols = rows[i];
      const metric = normalizeItemName(cols[itemIdx]);
      if (!metric) continue;

      const station = normalizeStationName(cols[stationIdx]);
      if (IGNORED_STATIONS.has(station)) continue;
      const county = resolveStationCounty(station, cols[countyIdx], stationCountyMap);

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

  for (let i = 1; i < rows.length; i += 1) {
    const cols = rows[i];
    const station = normalizeStationName(cols[stationIdx]);
    if (IGNORED_STATIONS.has(station)) continue;
    const county = resolveStationCounty(station, cols[countyIdx], stationCountyMap);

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

/** 將累加的 dailyBucket 轉換為符合 data-schema.md 的每日逐時檔案 */
export function buildDailyFiles(dailyBucket) {
  const dailyFiles = new Map();

  const sortedDates = [...dailyBucket.keys()].sort();

  for (const date of sortedDates) {
    const hoursMap = dailyBucket.get(date);
    const sortedHours = [...hoursMap.keys()].sort();
    const hoursPayload = {};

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

      }

      if (Object.keys(countiesOut).length > 0) {
        hoursPayload[hour] = {
          counties: countiesOut,
          stations: stationsOut,
        };
      }
    }

    if (Object.keys(hoursPayload).length > 0) {
      dailyFiles.set(date, {
        date,
        scenarioTitle: `${date.replace(/-/g, '/')} 環境部逐時監測紀錄`,
        scenarioNote: '由環境部歷年開放資料 CSV 清洗轉檔產生之實測資料。',
        hours: hoursPayload,
      });
    }
  }

  return dailyFiles;
}

/** 將單一檔案的逐時資料換算成測站日統計 */
export function collectStationDays(dailyBucket) {
  const stationDays = [];
  for (const [date, hoursMap] of dailyBucket) {
    const hoursByStation = new Map();
    for (const [hour, stationsMap] of hoursMap) {
      for (const [station, reading] of stationsMap) {
        if (!hoursByStation.has(station)) {
          hoursByStation.set(
            station,
            Object.fromEntries(DAILY_METRICS.map((metric) => [metric, Array(24).fill(null)]))
          );
        }
        const hours = hoursByStation.get(station);
        for (const metric of DAILY_METRICS) hours[metric][Number(hour)] = reading[metric];
      }
    }
    for (const [station, hours] of hoursByStation) {
      stationDays.push({ station, date, ...summarizeStationDay(hours) });
    }
  }
  return stationDays;
}

function collectTableFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && READABLE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name))
    .sort();
}

/** 每個檔案為單一測站一整年，可各自換算後再合併 */
function summarizeFile(filePath) {
  const bucket = new Map();
  ingestRows(readTableFile(filePath), bucket, STATION_COUNTY_MAP);
  return collectStationDays(bucket);
}

function summarizeFilesInParallel(files) {
  const workerCount = Math.min(files.length, Math.max(1, os.availableParallelism() - 2));
  const chunks = Array.from({ length: workerCount }, (_, i) => files.filter((_, n) => n % workerCount === i));
  return Promise.all(
    chunks.map(
      (chunk) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(__filename, { workerData: { files: chunk } });
          worker.once('message', resolve);
          worker.once('error', reject);
        })
    )
  ).then((results) => results.flat());
}

function safeWriteJson(baseOutDir, relativeFilePath, payload) {
  const resolvedBase = path.resolve(baseOutDir);
  const target = path.resolve(resolvedBase, relativeFilePath);
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    throw new Error(`禁止寫入輸出目錄以外之路徑：${relativeFilePath}`);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // 數字陣列收成一行，避免逐月資料把檔案撐成上萬行
  const text = JSON.stringify(payload, null, 2).replace(/\[[\d\s.,null-]+\]/g, (list) =>
    list.replace(/\s+/g, '').replaceAll(',', ', ')
  );
  fs.writeFileSync(target, `${text}\n`, 'utf8');
}

function parseCliArgs(argv) {
  let inputDir = path.join(ROOT_DIR, 'raw_data');
  let outputDir = path.join(ROOT_DIR, 'dist-r2', 'data');
  let liveDir = null;
  const includeDaily = argv.includes('--daily');
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--input' && argv[i + 1]) {
      inputDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--output' && argv[i + 1]) {
      outputDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--live' && argv[i + 1]) {
      liveDir = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return { inputDir, outputDir, liveDir, includeDaily };
}

function readLiveStationDays(liveDir, officialDays) {
  if (!liveDir) return [];
  const officialEnd = officialDays.reduce((last, d) => (d.date > last ? d.date : last), '');
  return fs
    .readdirSync(liveDir)
    .filter((name) => /^\d{4}-\d{2}\.json$/.test(name))
    .flatMap((name) => JSON.parse(fs.readFileSync(path.join(liveDir, name), 'utf8')).stationDays)
    .filter((d) => d.date > officialEnd);
}

async function main() {
  const { inputDir, outputDir, liveDir, includeDaily } = parseCliArgs(process.argv.slice(2));
  const files = collectTableFiles(inputDir);
  if (files.length === 0) {
    throw new Error(`在 ${inputDir} 找不到任何 .csv 或 .ods 檔，請先下載並解開環境部歷年資料`);
  }

  console.log(`[import-moenv-history] 讀取 ${files.length} 個檔案…`);
  const officialDays = await summarizeFilesInParallel(files);
  const stationDays = [...officialDays, ...readLiveStationDays(liveDir, officialDays)];

  const checks = compareWithOfficial(stationDays);
  for (const { year, label, official, actual, isOk } of checks) {
    if (!isOk) console.error(`  ✗ ${year} ${label}：官方 ${official}，計算 ${actual}`);
  }
  if (checks.some((check) => !check.isOk)) {
    throw new Error('和官方年報差距過大，沒有寫入任何檔案');
  }
  console.log(`[import-moenv-history] 和官方年報核對 ${checks.length} 項，全部在容許範圍內`);

  const termsFile = buildTermsFile(stationDays, COUNTY_TO_ZONE);
  const trendsFile = buildYearlyTrendsFile(stationDays, COUNTY_TO_ZONE);
  safeWriteJson(outputDir, 'aggregates/terms_monthly.json', termsFile);
  safeWriteJson(outputDir, 'aggregates/yearly_trends.json', trendsFile);

  if (includeDaily) {
    // 逐日檔需要同一年所有測站，須以年份資料夾為單位讀取
    const byYear = groupBy(files, (file) => path.relative(inputDir, file).split(path.sep)[0]);
    for (const group of byYear.values()) {
      const bucket = new Map();
      for (const file of group) ingestRows(readTableFile(file), bucket, STATION_COUNTY_MAP);
      for (const [date, payload] of buildDailyFiles(bucket)) {
        safeWriteJson(outputDir, `daily/${date}.json`, payload);
      }
    }
  }

  console.log(`[import-moenv-history] 完成，共 ${stationDays.length} 個測站日，輸出至 ${outputDir}`);
}

if (!isMainThread && workerData?.files) {
  parentPort.postMessage(workerData.files.flatMap(summarizeFile));
} else if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('[import-moenv-history] 執行失敗：', err.message);
    process.exitCode = 1;
  });
}
