#!/usr/bin/env node
/**
 * 《島嶼電流》（VOL. 02）既有電力日檔離線回補腳本（Phase 2）
 *
 * 功能：
 * 1. 讀取本機 `--input-dir` 或遠端 `--base-url`（搭配 `--from`/`--to`）之 `power/daily/YYYY-MM-DD.json`
 * 2. 直接共用 `lib/power-history.ts` 之驗證器、彙整與合併邏輯（與 Cloudflare Worker 單一來源）
 * 3. 預設只收 `live`、嚴禁 `live`/`seed` 混源、保護既有同日單廠紀錄不被缺 `plants` 之舊日檔洗掉
 * 4. 明確保留既有 `fetchedAt` / `sourceUpdatedAt` 且 `lastUpdated` 不倒退
 * 5. 全批驗證通過後才以 `.tmp` + `rename` 原子置換寫出（先月彙整檔，最後才發布 `index.json`）
 *
 * 使用範例：
 *   npx tsx scripts/backfill-power-aggregates.ts --base-url https://air-data.chronicle.tw/data --from 2026-12-01 --to 2026-12-31 --output-dir dist-r2/power --dry-run
 *   npx tsx scripts/backfill-power-aggregates.ts --input-dir ./tmp/power-daily --output-dir dist-r2/power
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PowerDailyFile } from '../lib/power';
import {
  isValidCalendarDate,
  isValidPowerHistoryIndexFile,
  isValidPowerMonthlyAggregateFile,
  mergeDayAggregatePreservingPlants,
  mergePowerHistoryIndex,
  mergePowerMonthlyAggregate,
  pickLaterIsoTimestamp,
  summarizePowerDailyForAggregate,
  type PowerDailyPlantAggregate,
  type PowerHistoryIndexFile,
  type PowerMonthlyDailyAggregateFile,
} from '../lib/power-history';

const MAX_BACKFILL_SPAN_DAYS = 1096;
const DEFAULT_OUTPUT_DIR = 'dist-r2/power';
const DEFAULT_CONCURRENCY = 4;
const DEFAULT_TIMEOUT_MS = 10000;

export interface BackfillPowerOptions {
  inputDir?: string;
  baseUrl?: string;
  from?: string;
  to?: string;
  outputDir: string;
  allowSeed: boolean;
  overwriteExisting: boolean;
  ignoreFetchErrors: boolean;
  concurrency: number;
  timeoutMs: number;
  dryRun: boolean;
}

export interface BackfillPowerReport {
  dryRun: boolean;
  targetMode: 'live' | 'seed';
  outputDir: string;
  processedDates: string[];
  monthsWritten: string[];
  notFoundDates: string[];
  skippedInvalid: Array<{ date: string; reason: string }>;
  skippedModeMismatch: Array<{ date: string; actualMode: string }>;
  fetchErrors: Array<{ target: string; reason: string }>;
  lastUpdated: string;
  indexPath: string;
  monthlyPaths: string[];
}

function assertAllowedBaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`無效的 --base-url：${rawUrl}`);
  }
  const isHttps = parsed.protocol === 'https:';
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (!isHttps && !isLocalHttp) {
    throw new Error(`--base-url 僅允許 https:// 或 http://localhost / 127.0.0.1：${rawUrl}`);
  }
  return rawUrl.replace(/\/+$/, '');
}

export function parseBackfillPowerArgs(argv: readonly string[]): BackfillPowerOptions {
  let inputDir: string | undefined;
  let baseUrl: string | undefined;
  let from: string | undefined;
  let to: string | undefined;
  let outputDir = DEFAULT_OUTPUT_DIR;
  let allowSeed = false;
  let overwriteExisting = false;
  let ignoreFetchErrors = false;
  let concurrency = DEFAULT_CONCURRENCY;
  let timeoutMs = DEFAULT_TIMEOUT_MS;
  let dryRun = false;

  const takeValue = (idx: number, flag: string): string => {
    const val = argv[idx + 1];
    if (!val || val.startsWith('--')) {
      throw new Error(`${flag} 缺少參數值（不得將下一個旗標當成值）`);
    }
    return val;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--input-dir') {
      inputDir = takeValue(i, arg);
      i += 1;
    } else if (arg === '--base-url') {
      baseUrl = takeValue(i, arg);
      i += 1;
    } else if (arg === '--from') {
      from = takeValue(i, arg);
      i += 1;
    } else if (arg === '--to') {
      to = takeValue(i, arg);
      i += 1;
    } else if (arg === '--output-dir') {
      outputDir = takeValue(i, arg);
      i += 1;
    } else if (arg === '--allow-seed') {
      allowSeed = true;
    } else if (arg === '--overwrite-existing') {
      overwriteExisting = true;
    } else if (arg === '--ignore-fetch-errors') {
      ignoreFetchErrors = true;
    } else if (arg === '--concurrency') {
      const n = Number(takeValue(i, arg));
      i += 1;
      if (!Number.isFinite(n) || n < 1 || n > 12) {
        throw new Error('--concurrency 必須為 1 到 12 之間的整數');
      }
      concurrency = Math.floor(n);
    } else if (arg === '--timeout-ms') {
      const n = Number(takeValue(i, arg));
      i += 1;
      if (!Number.isFinite(n) || n < 500 || n > 60000) {
        throw new Error('--timeout-ms 必須為 500 到 60000 之間的整數');
      }
      timeoutMs = Math.floor(n);
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else {
      throw new Error(`不支援或缺少值的參數：${arg}`);
    }
  }

  if (Boolean(inputDir) === Boolean(baseUrl)) {
    throw new Error('請擇一提供 --input-dir 或 --base-url（不可同時缺漏或同時指定）');
  }
  if (baseUrl) {
    baseUrl = assertAllowedBaseUrl(baseUrl);
    if (!from || !to) {
      throw new Error('使用 --base-url 時必須同時指定 --from 與 --to（YYYY-MM-DD）');
    }
  }
  if (from && !isValidCalendarDate(from)) {
    throw new Error(`無效的 --from 日期：${from}`);
  }
  if (to && !isValidCalendarDate(to)) {
    throw new Error(`無效的 --to 日期：${to}`);
  }
  if (from && to && from > to) {
    throw new Error(`--from（${from}）不可晚於 --to（${to}）`);
  }

  return {
    inputDir,
    baseUrl,
    from,
    to,
    outputDir,
    allowSeed,
    overwriteExisting,
    ignoreFetchErrors,
    concurrency,
    timeoutMs,
    dryRun,
  };
}

function enumerateDates(from: string, to: string): string[] {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const startMs = Date.UTC(fy, fm - 1, fd);
  const endMs = Date.UTC(ty, tm - 1, td);
  const dayMs = 86_400_000;
  const spanDays = Math.floor((endMs - startMs) / dayMs) + 1;
  if (spanDays > MAX_BACKFILL_SPAN_DAYS) {
    throw new Error(`日期區間跨度為 ${spanDays} 天，超過單次上限 ${MAX_BACKFILL_SPAN_DAYS} 天`);
  }
  const dates: string[] = [];
  for (let ms = startMs; ms <= endMs; ms += dayMs) {
    dates.push(new Date(ms).toISOString().slice(0, 10));
  }
  return dates;
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function fetchRemoteJson(
  url: string,
  timeoutMs: number
): Promise<{ status: 'ok'; data: unknown } | { status: 'missing' } | { status: 'error'; reason: string }> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      // 禁止自動跟隨重新導向，避免從 HTTPS 來源跳轉到非允許協定或外部網域
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status >= 300 && res.status < 400) {
      return { status: 'error', reason: `HTTP ${res.status}（禁止未驗證重新導向）` };
    }
    if (res.status === 404) return { status: 'missing' };
    if (!res.ok) return { status: 'error', reason: `HTTP ${res.status}` };
    const text = (await res.text()).replace(/^\uFEFF/, '');
    return { status: 'ok', data: JSON.parse(text) as unknown };
  } catch (err) {
    return { status: 'error', reason: err instanceof Error ? err.message : String(err) };
  }
}

async function readLocalJsonStrict(
  filePath: string
): Promise<{ status: 'ok'; data: unknown } | { status: 'missing' } | { status: 'error'; reason: string }> {
  let raw: string;
  try {
    raw = await fs.readFile(filePath, 'utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') return { status: 'missing' };
    return { status: 'error', reason: err instanceof Error ? err.message : String(err) };
  }
  try {
    return { status: 'ok', data: JSON.parse(raw.replace(/^\uFEFF/, '')) as unknown };
  } catch (err) {
    return { status: 'error', reason: `JSON 解析失敗：${err instanceof Error ? err.message : String(err)}` };
  }
}

async function atomicWriteJson(filePath: string, payload: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  try {
    await fs.writeFile(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.rm(tmpPath, { force: true }).catch(() => undefined);
    throw err;
  }
}

function getCandidateLastUpdated(daily: PowerDailyFile): string {
  const validHours = daily.hours
    .map((h) => (typeof h?.hour === 'string' && /^(?:[01]\d|2[0-3])$/.test(h.hour) ? h.hour : null))
    .filter((h): h is string => h !== null)
    .sort();
  const lastHour = validHours.length > 0 ? validHours[validHours.length - 1] : '00';
  return `${daily.date}T${lastHour}:00:00+08:00`;
}

export async function runPowerBackfill(
  options: BackfillPowerOptions
): Promise<BackfillPowerReport> {
  const targetMode: 'live' | 'seed' = options.allowSeed ? 'seed' : 'live';
  const nowIso = new Date().toISOString();

  const notFoundDates: string[] = [];
  const skippedInvalid: Array<{ date: string; reason: string }> = [];
  const skippedModeMismatch: Array<{ date: string; actualMode: string }> = [];
  const fetchErrors: Array<{ target: string; reason: string }> = [];
  const validDailyEntries: Array<{
    date: string;
    daily: PowerDailyFile;
    dayAgg: Record<string, PowerDailyPlantAggregate>;
  }> = [];

  const inspectDaily = (expectedDate: string, raw: unknown) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      skippedInvalid.push({ date: expectedDate, reason: 'JSON 根節點不是物件' });
      return;
    }
    const daily = raw as Partial<PowerDailyFile>;
    if (daily.dataMode !== targetMode) {
      skippedModeMismatch.push({
        date: expectedDate,
        actualMode: String(daily.dataMode ?? 'unknown'),
      });
      return;
    }
    if (typeof daily.date !== 'string' || !isValidCalendarDate(daily.date) || daily.date !== expectedDate) {
      skippedInvalid.push({
        date: expectedDate,
        reason: `date 欄位無效或與檔名不符（${String(daily.date ?? '')}）`,
      });
      return;
    }
    if (!Array.isArray(daily.hours) || daily.hours.length === 0) {
      skippedInvalid.push({ date: expectedDate, reason: 'hours 為空或非陣列' });
      return;
    }
    const dayAgg = summarizePowerDailyForAggregate(daily as PowerDailyFile);
    if (Object.keys(dayAgg).length === 0) {
      skippedInvalid.push({ date: expectedDate, reason: '無任何有效逐時讀值' });
      return;
    }
    validDailyEntries.push({
      date: expectedDate,
      daily: daily as PowerDailyFile,
      dayAgg,
    });
  };

  // 1. 載入並嚴格驗證全部日檔
  if (options.inputDir) {
    const entries = await fs.readdir(options.inputDir);
    const matchingFiles: string[] = [];
    for (const name of entries.sort()) {
      if (name.startsWith('.')) continue;
      if (/^\d{4}-\d{2}-\d{2}\.json$/.test(name)) {
        matchingFiles.push(name);
      } else {
        skippedInvalid.push({ date: name, reason: '檔名格式不符合 YYYY-MM-DD.json' });
      }
    }
    for (const name of matchingFiles) {
      const dateStr = name.slice(0, 10);
      if (!isValidCalendarDate(dateStr)) {
        skippedInvalid.push({ date: dateStr, reason: '檔名不是合法日曆日期' });
        continue;
      }
      if (options.from && dateStr < options.from) continue;
      if (options.to && dateStr > options.to) continue;
      const filePath = path.join(options.inputDir, name);
      const res = await readLocalJsonStrict(filePath);
      if (res.status === 'missing') {
        notFoundDates.push(dateStr);
      } else if (res.status === 'error') {
        fetchErrors.push({ target: filePath, reason: res.reason });
        if (!options.ignoreFetchErrors) {
          throw new Error(`讀取本機日檔失敗（${filePath}）：${res.reason}`);
        }
      } else {
        inspectDaily(dateStr, res.data);
      }
    }
  } else if (options.baseUrl && options.from && options.to) {
    const dates = enumerateDates(options.from, options.to);
    const fetched = await mapWithConcurrency(dates, options.concurrency, async (dateStr) => {
      const url = `${options.baseUrl}/power/daily/${dateStr}.json`;
      return { dateStr, url, res: await fetchRemoteJson(url, options.timeoutMs) };
    });
    for (const item of fetched) {
      if (item.res.status === 'missing') {
        notFoundDates.push(item.dateStr);
      } else if (item.res.status === 'error') {
        fetchErrors.push({ target: item.url, reason: item.res.reason });
      } else {
        inspectDaily(item.dateStr, item.res.data);
      }
    }
    if (fetchErrors.length > 0 && !options.ignoreFetchErrors) {
      const sample = fetchErrors.slice(0, 3).map((e) => `${e.target} (${e.reason})`).join('; ');
      throw new Error(
        `遠端讀取發生 ${fetchErrors.length} 筆非 404 失敗，已中止避免覆寫不完整資料：${sample}`
      );
    }
  }

  // 零有效日檔防呆（例如網址錯誤導致全 404）
  if (validDailyEntries.length === 0) {
    throw new Error(
      `找不到任何符合條件（dataMode=${targetMode}）的有效電力日檔，已中止避免寫出空索引或空月檔。`
    );
  }

  validDailyEntries.sort((a, b) => a.date.localeCompare(b.date));

  // 2. 讀取既有索引（本機輸出目錄優先；遠端模式若本機不存在則嘗試讀遠端）
  const indexPath = path.join(options.outputDir, 'index.json');
  let existingIndex: PowerHistoryIndexFile | null = null;
  const localIdxRes = await readLocalJsonStrict(indexPath);
  if (localIdxRes.status === 'error') {
    throw new Error(`既有本機索引 ${indexPath} 損毀或無法讀取，已中止：${localIdxRes.reason}`);
  }
  if (localIdxRes.status === 'ok') {
    if (!isValidPowerHistoryIndexFile(localIdxRes.data)) {
      throw new Error(`既有本機索引 ${indexPath} 未通過 schema 驗證，已中止。`);
    }
    existingIndex = localIdxRes.data;
  } else if (options.baseUrl) {
    const remoteIdxUrl = `${options.baseUrl}/power/index.json`;
    const remoteIdxRes = await fetchRemoteJson(remoteIdxUrl, options.timeoutMs);
    if (remoteIdxRes.status === 'error') {
      fetchErrors.push({ target: remoteIdxUrl, reason: remoteIdxRes.reason });
      if (!options.ignoreFetchErrors) {
        throw new Error(`讀取遠端既有索引 ${remoteIdxUrl} 失敗，已中止：${remoteIdxRes.reason}`);
      }
    } else if (remoteIdxRes.status === 'ok') {
      if (!isValidPowerHistoryIndexFile(remoteIdxRes.data)) {
        throw new Error(`遠端既有索引 ${remoteIdxUrl} 未通過 schema 驗證，已中止。`);
      }
      existingIndex = remoteIdxRes.data;
    }
  }

  if (existingIndex && existingIndex.dataMode !== targetMode) {
    throw new Error(
      `嚴禁混源：既有索引 dataMode=${existingIndex.dataMode}，與本次目標模式 dataMode=${targetMode} 不符，請改用獨立 --output-dir。`
    );
  }

  // 3. 讀取並合併涉及之各月份彙整檔（全批在記憶體驗證完畢後才寫檔）
  const byMonth = new Map<string, typeof validDailyEntries>();
  for (const entry of validDailyEntries) {
    const month = entry.date.slice(0, 7);
    const list = byMonth.get(month) ?? [];
    list.push(entry);
    byMonth.set(month, list);
  }

  const monthsSorted = Array.from(byMonth.keys()).sort();
  const monthlyPayloads = new Map<string, { filePath: string; payload: PowerMonthlyDailyAggregateFile }>();

  const latestEntry = validDailyEntries[validDailyEntries.length - 1];
  const candidateLastUpdated = getCandidateLastUpdated(latestEntry.daily);
  const effectiveLastUpdated = pickLaterIsoTimestamp(
    existingIndex?.lastUpdated,
    candidateLastUpdated
  );
  // 明確保留既有 fetchedAt 與 sourceUpdatedAt（含明確為 null 的狀態），絕不製造假新鮮度
  const preservedFetchedAt: string | null | undefined = existingIndex
    ? 'fetchedAt' in existingIndex
      ? existingIndex.fetchedAt
      : undefined
    : nowIso;
  const preservedSourceUpdatedAt: string | null | undefined = existingIndex
    ? 'sourceUpdatedAt' in existingIndex
      ? existingIndex.sourceUpdatedAt
      : undefined
    : null;

  let nextIndex: PowerHistoryIndexFile | null = existingIndex;

  for (const month of monthsSorted) {
    const monthPath = path.join(options.outputDir, 'aggregates', 'daily', `${month}.json`);
    let existingMonth: PowerMonthlyDailyAggregateFile | null = null;
    const localMonthRes = await readLocalJsonStrict(monthPath);
    if (localMonthRes.status === 'error') {
      throw new Error(`既有本機月檔 ${monthPath} 損毀或無法讀取，已中止：${localMonthRes.reason}`);
    }
    if (localMonthRes.status === 'ok') {
      if (!isValidPowerMonthlyAggregateFile(localMonthRes.data, month)) {
        throw new Error(`既有本機月檔 ${monthPath} 未通過 schema 驗證，已中止。`);
      }
      existingMonth = localMonthRes.data;
    } else if (options.baseUrl) {
      const remoteMonthUrl = `${options.baseUrl}/power/aggregates/daily/${month}.json`;
      const remoteMonthRes = await fetchRemoteJson(remoteMonthUrl, options.timeoutMs);
      if (remoteMonthRes.status === 'error') {
        fetchErrors.push({ target: remoteMonthUrl, reason: remoteMonthRes.reason });
        if (!options.ignoreFetchErrors) {
          throw new Error(`讀取遠端既有月檔 ${remoteMonthUrl} 失敗，已中止：${remoteMonthRes.reason}`);
        }
      } else if (remoteMonthRes.status === 'ok') {
        if (!isValidPowerMonthlyAggregateFile(remoteMonthRes.data, month)) {
          throw new Error(`遠端既有月檔 ${remoteMonthUrl} 未通過 schema 驗證，已中止。`);
        }
        existingMonth = remoteMonthRes.data;
      }
    }

    if (existingMonth && existingMonth.dataMode !== targetMode) {
      throw new Error(
        `嚴禁混源：既有月檔 ${month} dataMode=${existingMonth.dataMode}，與本次目標模式 dataMode=${targetMode} 不符，請改用獨立 --output-dir。`
      );
    }

    let mergedMonth = existingMonth;
    const entriesInMonth = byMonth.get(month) ?? [];
    for (const entry of entriesInMonth) {
      const mergedDayAgg = mergeDayAggregatePreservingPlants(
        mergedMonth?.days?.[entry.date],
        entry.dayAgg,
        options.overwriteExisting
      );
      mergedMonth = mergePowerMonthlyAggregate(mergedMonth, {
        month,
        dateStr: entry.date,
        dayAgg: mergedDayAgg,
        updatedAt: nowIso,
        dataMode: targetMode,
      });
      nextIndex = mergePowerHistoryIndex(nextIndex, {
        dateStr: entry.date,
        month,
        lastUpdated: effectiveLastUpdated,
        fetchedAt: preservedFetchedAt,
        sourceUpdatedAt: preservedSourceUpdatedAt,
        dayAgg: mergedDayAgg,
        dataMode: targetMode,
      });
    }

    if (!mergedMonth || !isValidPowerMonthlyAggregateFile(mergedMonth, month)) {
      throw new Error(`組裝後之月檔 ${month} 未通過 schema 自檢，已中止寫入。`);
    }
    monthlyPayloads.set(month, { filePath: monthPath, payload: mergedMonth });
  }

  if (!nextIndex || !isValidPowerHistoryIndexFile(nextIndex)) {
    throw new Error('組裝後之 index.json 未通過 schema 自檢，已中止寫入。');
  }

  // 4. 原子寫入：先寫所有月彙整檔，最後才發布 index.json
  const monthlyPaths: string[] = [];
  for (const month of monthsSorted) {
    const item = monthlyPayloads.get(month)!;
    monthlyPaths.push(item.filePath);
    if (!options.dryRun) {
      await atomicWriteJson(item.filePath, item.payload);
    }
  }
  if (!options.dryRun) {
    await atomicWriteJson(indexPath, nextIndex);
  }

  return {
    dryRun: options.dryRun,
    targetMode,
    outputDir: options.outputDir,
    processedDates: validDailyEntries.map((e) => e.date),
    monthsWritten: monthsSorted,
    notFoundDates,
    skippedInvalid,
    skippedModeMismatch,
    fetchErrors,
    lastUpdated: effectiveLastUpdated,
    indexPath,
    monthlyPaths,
  };
}

async function main() {
  const options = parseBackfillPowerArgs(process.argv.slice(2));
  const report = await runPowerBackfill(options);
  console.log(
    `${report.dryRun ? '[dry-run] ' : ''}電力歷史回補完成（mode=${report.targetMode}）`
  );
  console.log(`- 有效日檔數：${report.processedDates.length}`);
  console.log(`- 輸出月份（${report.monthsWritten.length}）：${report.monthsWritten.join(', ')}`);
  console.log(`- 略過 404 日數：${report.notFoundDates.length}`);
  console.log(`- 略過模式不符：${report.skippedModeMismatch.length}`);
  console.log(`- 略過無效日檔：${report.skippedInvalid.length}`);
  console.log(`- 非 404 讀取錯誤：${report.fetchErrors.length}`);
  console.log(`- 索引 lastUpdated：${report.lastUpdated}`);
  console.log(`- 索引路徑：${report.indexPath}`);
  console.log('提醒：上傳 R2 前請避開每小時第 15 分排程，避免與 Worker 寫入衝突。');
}

const isEntrypoint =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  main().catch((err) => {
    console.error(`電力歷史回補失敗：${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
