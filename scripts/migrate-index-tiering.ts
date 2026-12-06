#!/usr/bin/env node
/**
 * 冪等熱／冷索引分層遷移腳本（scripts/migrate-index-tiering.ts）
 *
 * 功能：
 * 1. 讀取既有的 index.json（支援本機檔案路徑或遠端 https:// 網址）與既有 index/YYYY.json（確保重複執行不遺失歷史年份）
 * 2. 依年份切分寫出按年冷索引 `index/YYYY.json`（schemaVersion: 2）
 * 3. 將主索引 `index.json` 裁剪為近 90 天滾動熱索引，並補齊 schemaVersion / hotWindowDays / availableYears / fetchedAt / sourceUpdatedAt
 * 4. 印出各檔日期數與位元組大小，並驗證熱索引體積 < 10KB
 *
 * 使用範例：
 *   npx tsx scripts/migrate-index-tiering.ts --dry-run
 *   npx tsx scripts/migrate-index-tiering.ts --input https://air-data.chronicle.tw/data/index.json --output-dir ./tmp-r2-migration --dry-run
 *   npx tsx scripts/migrate-index-tiering.ts --input public/data/index.json --output-dir public/data
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseTaipeiTimeToIso } from '../lib/freshness';
import {
  buildTieredIndexBundle,
  HOT_WINDOW_DAYS_DEFAULT,
  INDEX_SCHEMA_VERSION,
  mergeAvailableDates,
  type YearlyIndexFile,
} from '../lib/index-tiering';

export interface MigrationOptions {
  input: string;
  outputDir: string;
  dryRun: boolean;
  windowDays: number;
  referenceDate?: string;
}

interface RawDataIndex {
  schemaVersion?: number;
  hotWindowDays?: number;
  availableYears?: number[];
  fetchedAt?: string | null;
  sourceUpdatedAt?: string | null;
  dataMode: 'seed' | 'live';
  lastUpdated: string;
  availableDates: Record<string, string[]>;
  bookmarks?: unknown[];
  mayorTerms?: unknown[];
}

export interface MigrationReport {
  dryRun: boolean;
  input: string;
  outputDir: string;
  hotIndexBytes: number;
  hotDateCount: number;
  hotUnder10Kb: boolean;
  availableYears: number[];
  yearlyReports: Array<{
    year: number;
    filePath: string;
    dateCount: number;
    bytes: number;
  }>;
}

export function parseMigrationArgs(argv: readonly string[]): MigrationOptions {
  let input = 'public/data/index.json';
  let outputDir = 'public/data';
  let dryRun = false;
  let windowDays = HOT_WINDOW_DAYS_DEFAULT;
  let referenceDate: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--input' && argv[i + 1]) {
      input = argv[++i];
    } else if (arg === '--output-dir' && argv[i + 1]) {
      outputDir = argv[++i];
    } else if (arg === '--window-days' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 1) windowDays = Math.floor(n);
    } else if (arg === '--reference-date' && argv[i + 1]) {
      referenceDate = argv[++i];
    }
  }

  return { input, outputDir, dryRun, windowDays, referenceDate };
}

async function readSourceIndex(input: string): Promise<RawDataIndex> {
  if (/^https?:\/\//i.test(input)) {
    const res = await fetch(input, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`無法讀取遠端索引 ${input}（HTTP ${res.status}）`);
    }
    return (await res.json()) as RawDataIndex;
  }
  const content = await fs.readFile(input, 'utf8');
  return JSON.parse(content) as RawDataIndex;
}

async function readExistingYearlyFiles(
  indexDir: string
): Promise<Array<Record<string, string[]>>> {
  try {
    const entries = await fs.readdir(indexDir);
    const maps: Array<Record<string, string[]>> = [];
    for (const file of entries) {
      if (!/^\d{4}\.json$/.test(file)) continue;
      const content = await fs.readFile(path.join(indexDir, file), 'utf8');
      const parsed = JSON.parse(content) as Partial<YearlyIndexFile>;
      if (parsed?.availableDates && typeof parsed.availableDates === 'object') {
        maps.push(parsed.availableDates);
      }
    }
    return maps;
  } catch {
    return [];
  }
}

export async function runIndexTieringMigration(
  options: MigrationOptions
): Promise<MigrationReport> {
  const source = await readSourceIndex(options.input);
  if (!source || !source.availableDates || typeof source.availableDates !== 'object') {
    throw new Error('來源 index.json 缺少合法的 availableDates 欄位');
  }

  const indexDir = path.join(options.outputDir, 'index');
  const existingYearlyMaps = await readExistingYearlyFiles(indexDir);

  // 冪等關鍵：將來源 index.json 與輸出目錄既有 index/YYYY.json 合併，重跑絕不遺失歷史年份
  const fullAvailableDates = mergeAvailableDates(...existingYearlyMaps, source.availableDates);
  const updatedAt =
    source.fetchedAt ??
    parseTaipeiTimeToIso(source.lastUpdated) ??
    new Date().toISOString();

  const bundle = buildTieredIndexBundle(fullAvailableDates, {
    updatedAt,
    referenceDate: options.referenceDate,
    windowDays: options.windowDays,
    extraYears: source.availableYears ?? [],
  });

  const hotPayload: RawDataIndex = {
    schemaVersion: INDEX_SCHEMA_VERSION,
    hotWindowDays: bundle.hotWindowDays,
    availableYears: bundle.availableYears,
    fetchedAt: source.fetchedAt ?? updatedAt,
    sourceUpdatedAt:
      source.sourceUpdatedAt ?? parseTaipeiTimeToIso(source.lastUpdated),
    dataMode: source.dataMode ?? 'seed',
    lastUpdated: source.lastUpdated,
    availableDates: bundle.hotAvailableDates,
    bookmarks: source.bookmarks ?? [],
    mayorTerms: source.mayorTerms ?? [],
  };

  const hotJsonString = `${JSON.stringify(hotPayload, null, 2)}\n`;
  const hotIndexBytes = Buffer.byteLength(hotJsonString, 'utf8');
  const hotDateCount = Object.keys(bundle.hotAvailableDates).length;
  const hotUnder10Kb = hotIndexBytes < 10 * 1024;

  const yearlyReports: MigrationReport['yearlyReports'] = [];
  const sortedYears = Object.keys(bundle.yearlyFiles)
    .map(Number)
    .sort((a, b) => a - b);

  if (!options.dryRun) {
    await fs.mkdir(indexDir, { recursive: true });
  }

  for (const year of sortedYears) {
    const yearlyFile = bundle.yearlyFiles[year];
    const targetPath = path.join(indexDir, `${year}.json`);
    const body = `${JSON.stringify(yearlyFile, null, 2)}\n`;
    const bytes = Buffer.byteLength(body, 'utf8');
    const dateCount = Object.keys(yearlyFile.availableDates).length;

    if (!options.dryRun) {
      await fs.writeFile(targetPath, body, 'utf8');
    }
    yearlyReports.push({ year, filePath: targetPath, dateCount, bytes });
  }

  if (!options.dryRun) {
    await fs.writeFile(path.join(options.outputDir, 'index.json'), hotJsonString, 'utf8');
  }

  return {
    dryRun: options.dryRun,
    input: options.input,
    outputDir: options.outputDir,
    hotIndexBytes,
    hotDateCount,
    hotUnder10Kb,
    availableYears: bundle.availableYears,
    yearlyReports,
  };
}

async function main() {
  const options = parseMigrationArgs(process.argv.slice(2));
  const report = await runIndexTieringMigration(options);

  console.log(
    `\n[migrate-index-tiering] 模式=${report.dryRun ? 'DRY-RUN（僅試算不寫檔）' : 'WRITE（已寫入）'}`
  );
  console.log(`  來源：${report.input}`);
  console.log(`  輸出目錄：${report.outputDir}`);
  console.log(
    `  熱索引 index.json：${report.hotDateCount} 天，${report.hotIndexBytes} bytes（< 10KB：${report.hotUnder10Kb ? '通過' : '超過上限！'}）`
  );
  console.log(`  可用年份：${report.availableYears.join(', ')}`);
  for (const yr of report.yearlyReports) {
    console.log(`  冷索引 ${yr.filePath}：${yr.dateCount} 天，${yr.bytes} bytes`);
  }

  if (!report.hotUnder10Kb) {
    console.error('[migrate-index-tiering] 錯誤：熱索引超過 10KB 上限，請縮小 hotWindowDays！');
    process.exitCode = 1;
  }
}

const isEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntry) {
  main().catch((err) => {
    console.error('[migrate-index-tiering] 執行失敗：', err);
    process.exit(1);
  });
}
