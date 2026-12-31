#!/usr/bin/env node
/**
 * 《島嶼電流》（VOL. 02）經濟部能源署歷年電力統計離線轉檔程式（Step 8）
 *
 * 功能說明：
 * - 讀取本機 `raw_data/power/` 目錄內之經濟部能源署公開 CSV 檔案（該目錄已由 .gitignore 排除）：
 *   1. `generation_mix.csv`（必備）：歷年發電結構占比（核能、燃煤、燃氣、再生能源、其他）、電力排碳係數（kg CO2e/kWh）與全臺再生能源總裝置容量（MW）。
 *   2. `county_renewables.csv`（選配）：各縣市太陽能、風力、水力裝置容量（MW），支援任意雙基準年對照（如 2014 與最新年度）。
 *   3. `unit_events.json`（選配）：機組除役與新商轉編年史清單；若未提供則自動沿用既有基準檔案。
 * - 自動正規化縣市名稱（「台」➔「臺」）、過濾無效數值、支援任意動態年份區間（不寫死年份）。
 * - 輸出完全相容 `lib/power.ts` `PowerHistoryMixFile` Schema 之 JSON（可直接上傳至 Cloudflare R2 `data/power/history_mix.json`）。
 *
 * 使用方式：
 *   node scripts/import-power-history.mjs --input raw_data/power --output public/data/power/history_mix.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ALL_TW_COUNTIES = [
  '臺北市',
  '新北市',
  '基隆市',
  '桃園市',
  '新竹市',
  '新竹縣',
  '苗栗縣',
  '臺中市',
  '彰化縣',
  '南投縣',
  '雲林縣',
  '嘉義市',
  '嘉義縣',
  '臺南市',
  '高雄市',
  '屏東縣',
  '宜蘭縣',
  '花蓮縣',
  '臺東縣',
  '澎湖縣',
  '金門縣',
  '連江縣',
];

export function normalizeCountyName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^台/, '臺');
}

function roundTo(value, decimals = 1) {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function parseNumeric(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw)
    .trim()
    .replace(/,/g, '')
    .replace(/%$/, '');
  if (!cleaned || /^(?:-|N\/A|null|NaN|--)$/i.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * 輕量 RFC 4180 CSV 解析器（支援 UTF-8 BOM、雙引號包覆與逗號千分位）
 */
export function parseCsvText(csvText) {
  const text = String(csvText ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());

  return rows.slice(1).map((cols) => {
    const record = {};
    headers.forEach((h, idx) => {
      record[h] = cols[idx] ?? '';
    });
    return record;
  });
}

function pickField(record, candidates) {
  for (const key of candidates) {
    if (key in record && record[key] !== '') return record[key];
  }
  const lowerCandidates = new Set(candidates.map((c) => c.toLowerCase()));
  for (const [k, v] of Object.entries(record)) {
    if (lowerCandidates.has(k.toLowerCase()) && v !== '') return v;
  }
  return '';
}

function resolveDominantSource(solarMW, windMW, hydroMW) {
  if (windMW >= solarMW && windMW >= hydroMW && windMW > 0) return '風力';
  if (hydroMW >= solarMW && hydroMW >= windMW && hydroMW > 0) return '水力';
  return '太陽能';
}

/**
 * 將能源署歷年發電結構 CSV 與各縣市再生能源 CSV 轉換為 PowerHistoryMixFile 結構
 * @param {object} params
 * @param {string} params.generationMixCsv
 * @param {string} [params.countyRenewablesCsv]
 * @param {Record<string, any> | null} [params.fallbackBaseline]
 * @param {any[] | null} [params.unitEvents]
 */
export function buildPowerHistoryMixFromCsvs({
  generationMixCsv,
  countyRenewablesCsv = '',
  fallbackBaseline = null,
  unitEvents = null,
}) {
  const mixRows = parseCsvText(generationMixCsv);
  const yearMap = new Map();

  for (const row of mixRows) {
    const yearRaw = parseNumeric(pickField(row, ['year', '年份', '年度', 'Year']));
    if (yearRaw === null || !Number.isInteger(yearRaw) || yearRaw < 1990 || yearRaw > 2100) {
      continue;
    }

    const nuclearPct = roundTo(
      Math.max(0, parseNumeric(pickField(row, ['nuclearPct', 'nuclear_pct', '核能占比', '核能'])) ?? 0),
      1
    );
    const coalPct = roundTo(
      Math.max(0, parseNumeric(pickField(row, ['coalPct', 'coal_pct', '燃煤占比', '燃煤'])) ?? 0),
      1
    );
    const gasPct = roundTo(
      Math.max(0, parseNumeric(pickField(row, ['gasPct', 'gas_pct', '燃氣占比', '燃氣'])) ?? 0),
      1
    );
    const renewablePct = roundTo(
      Math.max(
        0,
        parseNumeric(pickField(row, ['renewablePct', 'renewable_pct', '再生能源占比', '再生能源'])) ??
          0
      ),
      1
    );
    const explicitOther = parseNumeric(pickField(row, ['otherPct', 'other_pct', '其他占比', '其他']));
    const otherPct =
      explicitOther !== null
        ? roundTo(Math.max(0, explicitOther), 1)
        : roundTo(Math.max(0, 100 - (nuclearPct + coalPct + gasPct + renewablePct)), 1);

    const carbonFactorKgPerKwh = roundTo(
      Math.max(
        0,
        parseNumeric(
          pickField(row, ['carbonFactorKgPerKwh', 'carbon_factor', '電力排碳係數', '排碳係數'])
        ) ?? 0.49
      ),
      3
    );

    const totalRenewableMW = Math.round(
      Math.max(
        0,
        parseNumeric(
          pickField(row, ['totalRenewableMW', 'total_renewable_mw', '再生能源總裝置容量', '再生能源MW'])
        ) ?? 0
      )
    );

    const rawPartial = String(
      pickField(row, ['isPartialYear', 'is_partial_year', '部分年度', '累計推估'])
    )
      .trim()
      .toLowerCase();
    const isPartialYear = rawPartial === 'true' || rawPartial === '1' || rawPartial === 'yes' || rawPartial === '是';

    yearMap.set(yearRaw, {
      year: yearRaw,
      nuclearPct,
      coalPct,
      gasPct,
      renewablePct,
      otherPct,
      carbonFactorKgPerKwh,
      totalRenewableMW,
      ...(isPartialYear ? { isPartialYear: true } : {}),
    });
  }

  const years = [...yearMap.values()].sort((a, b) => a.year - b.year);
  if (years.length === 0) {
    throw new Error('generation_mix.csv 未包含任何有效年度紀錄，請確認欄位名稱與數值格式。');
  }

  // 解析縣市再生能源裝置容量（依最早與最新出現年份分組對應至 2014 / 2026 欄位結構）
  const baselineIsSeed = Boolean(fallbackBaseline) && fallbackBaseline.dataMode !== 'live';
  const hasEntries = (obj) => Boolean(obj && typeof obj === 'object' && Object.keys(obj).length > 0);
  let usedSeedCounties = false;
  let usedSeedUnitEvents = false;

  let countyRenewables2014 = fallbackBaseline?.countyRenewables2014 ?? {};
  let countyRenewables2026 = fallbackBaseline?.countyRenewables2026 ?? {};

  let parsedAnyCountyRows = false;
  if (countyRenewablesCsv && countyRenewablesCsv.trim().length > 0) {
    const countyRows = parseCsvText(countyRenewablesCsv);
    const byYear = new Map();

    for (const row of countyRows) {
      const yr = parseNumeric(pickField(row, ['year', '年份', '年度', 'Year']));
      const county = normalizeCountyName(pickField(row, ['county', '縣市', '縣市別', 'County']));
      if (yr === null || !Number.isInteger(yr) || !county) continue;

      const solarRaw = parseNumeric(pickField(row, ['solarMW', 'solar_mw', '太陽能', '太陽光電']));
      const windRaw = parseNumeric(pickField(row, ['windMW', 'wind_mw', '風力', '風力發電']));
      const hydroRaw = parseNumeric(pickField(row, ['hydroMW', 'hydro_mw', '水力', '慣常水力']));
      // 三類容量皆為空值或無效字串時略過，避免把無效列轉為 0 並誤判為有效覆蓋
      if (solarRaw === null && windRaw === null && hydroRaw === null) continue;

      const solarMW = Math.round(Math.max(0, solarRaw ?? 0));
      const windMW = Math.round(Math.max(0, windRaw ?? 0));
      const hydroMW = Math.round(Math.max(0, hydroRaw ?? 0));
      const totalMW = solarMW + windMW + hydroMW;

      if (!byYear.has(yr)) byYear.set(yr, {});
      byYear.get(yr)[county] = {
        solarMW,
        windMW,
        hydroMW,
        totalMW,
        dominantSource: resolveDominantSource(solarMW, windMW, hydroMW),
      };
    }

    const availableCountyYears = [...byYear.keys()].sort((a, b) => a - b);
    if (availableCountyYears.length > 0) {
      parsedAnyCountyRows = true;
      const startYear = availableCountyYears[0];
      const endYear = availableCountyYears[availableCountyYears.length - 1];
      const isSingleCountyYear = availableCountyYears.length === 1;

      const fillAllCounties = (sourceMap, fallbackMap) => {
        const result = {};
        for (const county of ALL_TW_COUNTIES) {
          if (sourceMap[county]) {
            result[county] = sourceMap[county];
          } else if (fallbackMap?.[county]) {
            if (baselineIsSeed) usedSeedCounties = true;
            result[county] = fallbackMap[county];
          } else {
            result[county] = {
              solarMW: 0,
              windMW: 0,
              hydroMW: 0,
              totalMW: 0,
              dominantSource: '太陽能',
            };
          }
        }
        return result;
      };

      // 單一年度時兩端逐縣市合併採用相同基準後援，避免在同一年虛構差異或遺失單邊既有資料
      if (isSingleCountyYear) {
        const sharedFallback = {};
        for (const county of ALL_TW_COUNTIES) {
          const entry =
            fallbackBaseline?.countyRenewables2026?.[county] ??
            fallbackBaseline?.countyRenewables2014?.[county];
          if (entry) sharedFallback[county] = entry;
        }
        const singleFilled = fillAllCounties(byYear.get(startYear), sharedFallback);
        countyRenewables2014 = singleFilled;
        countyRenewables2026 = singleFilled;
      } else {
        countyRenewables2014 = fillAllCounties(
          byYear.get(startYear),
          fallbackBaseline?.countyRenewables2014
        );
        countyRenewables2026 = fillAllCounties(
          byYear.get(endYear),
          fallbackBaseline?.countyRenewables2026
        );
      }
    }
  }

  if (
    !parsedAnyCountyRows &&
    baselineIsSeed &&
    (hasEntries(fallbackBaseline?.countyRenewables2014) ||
      hasEntries(fallbackBaseline?.countyRenewables2026))
  ) {
    usedSeedCounties = true;
  }

  const resolvedUnitEvents = Array.isArray(unitEvents)
    ? unitEvents
    : Array.isArray(fallbackBaseline?.unitEvents)
      ? fallbackBaseline.unitEvents
      : [];
  if (!Array.isArray(unitEvents) && baselineIsSeed && resolvedUnitEvents.length > 0) {
    usedSeedUnitEvents = true;
  }

  const seedParts = [];
  if (usedSeedCounties) seedParts.push('縣市再生能源裝置容量');
  if (usedSeedUnitEvents) seedParts.push('機組事件');
  const dataMode = seedParts.length > 0 ? 'seed' : 'live';

  const minYear = years[0].year;
  const maxYear = years[years.length - 1].year;

  return {
    schemaVersion: '1.0',
    dataMode,
    sourceAttribution: `經濟部能源署「能源統計年報」、「電力排碳係數公告」與台灣電力公司公開統計（${minYear}–${maxYear}，OGDL 1.0）`,
    dataNotice:
      dataMode === 'seed'
        ? `本檔案由 scripts/import-power-history.mjs 轉檔產製；其中「${seedParts.join('與')}」沿用既有示範基準，故誠實維持 seed 模式。`
        : '本檔案由 scripts/import-power-history.mjs 依據經濟部能源署與台電公開統計轉檔產製，僅供公共能源轉型科普與視覺化對照參考。',
    years,
    countyRenewables2014,
    countyRenewables2026,
    unitEvents: resolvedUnitEvents,
  };
}

function parseCliArgs(argv) {
  const args = {
    inputDir: 'raw_data/power',
    outputPath: 'public/data/power/history_mix.json',
    baselinePath: 'public/data/power/history_mix.json',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--input' && argv[i + 1]) {
      args.inputDir = argv[i + 1];
      i += 1;
    } else if (token === '--output' && argv[i + 1]) {
      args.outputPath = argv[i + 1];
      i += 1;
    } else if (token === '--baseline' && argv[i + 1]) {
      args.baselinePath = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function main() {
  const { inputDir, outputPath, baselinePath } = parseCliArgs(process.argv.slice(2));
  const resolvedInput = path.resolve(process.cwd(), inputDir);
  const resolvedOutput = path.resolve(process.cwd(), outputPath);
  const resolvedBaseline = path.resolve(process.cwd(), baselinePath);

  const mixCsvPath = path.join(resolvedInput, 'generation_mix.csv');
  if (!fs.existsSync(mixCsvPath)) {
    console.error(`[import-power-history] 找不到必備輸入檔案：${mixCsvPath}`);
    console.error(
      '請先將經濟部能源署「歷年發電結構與排碳係數」CSV 置於 raw_data/power/generation_mix.csv 後再執行。'
    );
    process.exit(1);
  }

  const generationMixCsv = fs.readFileSync(mixCsvPath, 'utf8');
  const countyCsvPath = path.join(resolvedInput, 'county_renewables.csv');
  const countyRenewablesCsv = fs.existsSync(countyCsvPath)
    ? fs.readFileSync(countyCsvPath, 'utf8')
    : '';

  const customEventsPath = path.join(resolvedInput, 'unit_events.json');
  const unitEvents = fs.existsSync(customEventsPath)
    ? JSON.parse(fs.readFileSync(customEventsPath, 'utf8'))
    : null;

  const fallbackBaseline = fs.existsSync(resolvedBaseline)
    ? JSON.parse(fs.readFileSync(resolvedBaseline, 'utf8'))
    : null;

  const result = buildPowerHistoryMixFromCsvs({
    generationMixCsv,
    countyRenewablesCsv,
    fallbackBaseline,
    unitEvents,
  });

  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
  fs.writeFileSync(resolvedOutput, `${JSON.stringify(result, null, 2)}\n`, 'utf8');

  console.log(
    `[import-power-history] 轉檔完成：年份區間 ${result.years[0].year}–${result.years[result.years.length - 1].year}（共 ${result.years.length} 年，dataMode=${result.dataMode}），已寫入 ${resolvedOutput}`
  );
  if (result.dataMode === 'seed') {
    console.log(`[import-power-history] 提醒：${result.dataNotice}`);
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  main();
}
