import type { PowerEnergyCategory } from './power';

/**
 * 電力歷史單廠分析支援之燃料別鍵名。
 * 相較全臺 8 大能源別，額外獨立出 `oil`（燃油／輕油／柴油／燃料油），
 * 以忠實呈現臺中、協和等混合燃料電廠的真實組成，並避免核二／核三備用燃油氣渦輪誤歸核能。
 */
export type PowerHistoryFuelKey =
  | 'coal'
  | 'gas'
  | 'oil'
  | 'nuclear'
  | 'hydro_pumped'
  | 'solar'
  | 'wind'
  | 'storage'
  | 'cogen';

export interface PowerPlantHourReading {
  /** 當小時該電廠配對機組之裝置容量合計（MW）；未公告容量之機組不以出力充當容量 */
  capMW: number;
  /** 當小時尚未公告裝置容量但有發電量之機組數；為 0 時省略 */
  unratedUnits?: number;
  /** 各燃料別當小時淨發電量（MW）；成功觀測且未發電者記錄 0 */
  byFuel: Partial<Record<PowerHistoryFuelKey, number>>;
}

export interface PowerHistoryPlantMeta {
  id: string;
  name: string;
  shortName: string;
  county: string;
  category: PowerEnergyCategory;
  directMeasured: true;
  airLinkCounty?: string;
  matchKeywords: string[];
}

export interface PowerDailyPlantAggregate {
  /** 當日最後一筆有效觀測之裝置容量合計（MW） */
  capacityMW: number;
  /** 當日各有效小時中最大之未公告容量機組數；為 0 時省略 */
  unratedUnits?: number;
  /** 當日有效觀測時數（0–24）；缺測小時不計入 */
  validHours: number;
  /** 當日最高逐時總出力（MW） */
  maxHourlyMW: number;
  /** 當日有效觀測中總出力為 0 的時數；缺測小時不計入 */
  zeroOutputHours: number;
  /** 當日各燃料別累積發電量（MWh，逐時 MW 加總） */
  sumMWhByFuel: Partial<Record<PowerHistoryFuelKey, number>>;
  /** 當日各燃料別平均出力（MW，= sumMWhByFuel / validHours） */
  avgMWByFuel: Partial<Record<PowerHistoryFuelKey, number>>;
}

export interface PowerMonthlyDailyAggregateFile {
  schemaVersion: '1.0';
  dataMode: 'seed' | 'live';
  month: string; // YYYY-MM
  updatedAt: string; // UTC ISO
  days: Record<string, Record<string, PowerDailyPlantAggregate>>;
}

export interface PowerHistoryIndexPlantEntry {
  id: string;
  name: string;
  shortName: string;
  county: string;
  fuels: PowerHistoryFuelKey[];
  directMeasured: true;
  firstMeasuredDate?: string;
  airLinkCounty?: string;
}

export interface PowerHistoryIndexFile {
  schemaVersion: '1.0';
  dataMode: 'seed' | 'live';
  lastUpdated: string;
  fetchedAt?: string | null;
  sourceUpdatedAt?: string | null;
  firstDate: string | null;
  lastDate: string | null;
  recentDates: string[];
  months: string[];
  plants: PowerHistoryIndexPlantEntry[];
}

export const POWER_HISTORY_ALL_KEY = '__all__';
export const POWER_HISTORY_RECENT_DAYS = 90;

/**
 * 16 座台電 d006001/001.json 可直讀機組實測值之代表電廠。
 * 不含按全臺比例推估之區域風力／太陽能／儲能案場，嚴守科學誠實。
 * 既有直讀電廠保留與 Worker POWER_FACILITY_TEMPLATES 完全一致之 id。
 */
export const POWER_HISTORY_PLANTS: readonly PowerHistoryPlantMeta[] = [
  // 主要火力電廠（10 座：既有 6 座＋補齊大林／協和／南部／和平）
  {
    id: 'coal-taichung',
    name: '臺中電廠',
    shortName: '臺中電廠',
    county: '臺中市',
    category: 'coal',
    directMeasured: true,
    airLinkCounty: '臺中市',
    matchKeywords: ['台中', '臺中'],
  },
  {
    id: 'coal-linkou',
    name: '林口電廠',
    shortName: '林口電廠',
    county: '新北市',
    category: 'coal',
    directMeasured: true,
    airLinkCounty: '新北市',
    matchKeywords: ['林口'],
  },
  {
    id: 'coal-mailiao',
    name: '麥寮電廠',
    shortName: '麥寮電廠',
    county: '雲林縣',
    category: 'coal',
    directMeasured: true,
    airLinkCounty: '雲林縣',
    matchKeywords: ['麥寮'],
  },
  {
    id: 'gas-datan',
    name: '大潭電廠',
    shortName: '大潭電廠',
    county: '桃園市',
    category: 'gas',
    directMeasured: true,
    airLinkCounty: '桃園市',
    matchKeywords: ['大潭'],
  },
  {
    id: 'gas-tongxiao',
    name: '通霄電廠',
    shortName: '通霄電廠',
    county: '苗栗縣',
    category: 'gas',
    directMeasured: true,
    airLinkCounty: '苗栗縣',
    matchKeywords: ['通霄'],
  },
  {
    id: 'gas-hsinta',
    name: '興達電廠',
    shortName: '興達電廠',
    county: '高雄市',
    category: 'gas',
    directMeasured: true,
    airLinkCounty: '高雄市',
    matchKeywords: ['興達'],
  },
  {
    id: 'thermal-dalin',
    name: '大林電廠',
    shortName: '大林電廠',
    county: '高雄市',
    category: 'coal',
    directMeasured: true,
    airLinkCounty: '高雄市',
    matchKeywords: ['大林'],
  },
  {
    id: 'thermal-hsiehho',
    name: '協和電廠',
    shortName: '協和電廠',
    county: '基隆市',
    category: 'cogen',
    directMeasured: true,
    airLinkCounty: '基隆市',
    matchKeywords: ['協和'],
  },
  {
    id: 'gas-nanpu',
    name: '南部電廠',
    shortName: '南部電廠',
    county: '高雄市',
    category: 'gas',
    directMeasured: true,
    airLinkCounty: '高雄市',
    matchKeywords: ['南部'],
  },
  {
    id: 'coal-hoping',
    name: '和平電廠',
    shortName: '和平電廠',
    county: '花蓮縣',
    category: 'coal',
    directMeasured: true,
    airLinkCounty: '花蓮縣',
    matchKeywords: ['和平'],
  },
  // 水力與抽蓄（3 座）
  {
    id: 'hydro-mingtan',
    name: '明潭抽蓄水力電廠',
    shortName: '明潭抽蓄',
    county: '南投縣',
    category: 'hydro_pumped',
    directMeasured: true,
    matchKeywords: ['明潭'],
  },
  {
    id: 'hydro-daguan',
    name: '大觀二抽蓄水力電廠',
    shortName: '大觀二',
    county: '南投縣',
    category: 'hydro_pumped',
    directMeasured: true,
    matchKeywords: ['大觀二'],
  },
  {
    id: 'hydro-deji',
    name: '德基水力電廠',
    shortName: '德基水力',
    county: '臺中市',
    category: 'hydro_pumped',
    directMeasured: true,
    matchKeywords: ['德基'],
  },
  // 核能（3 座：已除役仍忠實記錄 0 出力與零出力時數）
  {
    id: 'nuclear-npp1',
    name: '核一廠',
    shortName: '核一廠',
    county: '新北市',
    category: 'nuclear',
    directMeasured: true,
    matchKeywords: ['核一'],
  },
  {
    id: 'nuclear-npp2',
    name: '核二廠',
    shortName: '核二廠',
    county: '新北市',
    category: 'nuclear',
    directMeasured: true,
    matchKeywords: ['核二'],
  },
  {
    id: 'nuclear-npp3',
    name: '核三廠',
    shortName: '核三廠',
    county: '屏東縣',
    category: 'nuclear',
    directMeasured: true,
    matchKeywords: ['核三'],
  },
];

const THERMAL_PLANT_CATEGORIES: ReadonlySet<PowerEnergyCategory> = new Set([
  'coal',
  'gas',
  'cogen',
]);

const THERMAL_UNIT_FUELS: ReadonlySet<PowerHistoryFuelKey> = new Set([
  'coal',
  'gas',
  'oil',
  'cogen',
]);

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/**
 * 解析台電單一機組列之燃料別（供電廠 × 燃料別歷史紀錄使用）。
 * 規則順序：
 * 1. 先判抽蓄／儲能負載（用電而非發電）
 * 2. 再判燃油／輕油／柴油／燃料油（獨立為 `oil`，且先於核能避免核二／核三備用燃油氣渦輪誤歸核能）
 * 3. 台電列在「儲能」下的明潭／大觀二抽蓄歸回 `hydro_pumped`
 * 4. 核能 → 燃煤 → 燃氣 → 太陽能 → 風力 → 水力／抽蓄發電 → 儲能 → 汽電共生／其他再生
 */
export function classifyTaipowerPlantFuel(
  fuelText: string,
  unitText: string
): { fuel: PowerHistoryFuelKey; isLoad: boolean } | null {
  const combined = `${fuelText} ${unitText}`;

  if (/抽蓄負載|儲能負載|(?:pumping|storage\s*system)\s*load/i.test(combined)) {
    return {
      fuel: /電池|battery/i.test(unitText) ? 'storage' : 'hydro_pumped',
      isLoad: true,
    };
  }
  if (
    /燃油|燃料油|輕油|柴油|重油|\boil\b|diesel/i.test(fuelText) ||
    /輕油|氣渦輪.*油/i.test(unitText)
  ) {
    return { fuel: 'oil', isLoad: false };
  }
  if (/儲能/.test(fuelText) && /明潭|大觀二|抽蓄/.test(unitText)) {
    return { fuel: 'hydro_pumped', isLoad: false };
  }
  if (/核能|nuclear|核一|核二|核三/i.test(combined)) {
    return { fuel: 'nuclear', isLoad: false };
  }
  if (/燃煤|coal|民營電廠-燃煤/i.test(fuelText)) {
    return { fuel: 'coal', isLoad: false };
  }
  if (/燃氣|lng|gas|民營電廠-燃氣/i.test(fuelText)) {
    return { fuel: 'gas', isLoad: false };
  }
  if (/太陽能|太陽光電|solar/i.test(combined)) {
    return { fuel: 'solar', isLoad: false };
  }
  if (/風力|離岸風|wind/i.test(combined)) {
    return { fuel: 'wind', isLoad: false };
  }
  if (/抽蓄發電|pumping\s*gen|水力|hydro/i.test(combined)) {
    return { fuel: 'hydro_pumped', isLoad: false };
  }
  if (/儲能|電池|energy\s*storage|storage/i.test(combined)) {
    return { fuel: 'storage', isLoad: false };
  }
  if (/汽電共生|co-?gen|地熱|生質能|其[他它]再生/i.test(combined)) {
    return { fuel: 'cogen', isLoad: false };
  }
  return null;
}

/**
 * 檢查機組燃料是否與目標電廠類型相容，避免同名不同能源誤配
 * （例如「台中港」風機或太陽能不可配入臺中火力電廠，核二備用燃油氣渦輪不可混入核二核能）。
 */
export function isPlantFuelCompatible(
  plantCategory: PowerEnergyCategory,
  unitFuel: PowerHistoryFuelKey
): boolean {
  if (THERMAL_PLANT_CATEGORIES.has(plantCategory)) {
    return THERMAL_UNIT_FUELS.has(unitFuel);
  }
  if (plantCategory === 'nuclear') {
    return unitFuel === 'nuclear';
  }
  if (plantCategory === 'hydro_pumped') {
    return unitFuel === 'hydro_pumped';
  }
  return plantCategory === unitFuel;
}

export function matchPowerHistoryPlant(
  unitText: string,
  unitFuel: PowerHistoryFuelKey
): PowerHistoryPlantMeta | undefined {
  return POWER_HISTORY_PLANTS.find(
    (plant) =>
      isPlantFuelCompatible(plant.category, unitFuel) &&
      plant.matchKeywords.some((kw) => unitText.includes(kw))
  );
}

export interface PowerDailyAggregateInput {
  date: string;
  hours: Array<{
    gasMW: number;
    coalMW: number;
    solarMW: number;
    windMW: number;
    hydroPumpedMW: number;
    nuclearMW: number;
    cogenMW: number;
    storageMW: number;
    totalInstalledMW?: number;
    plants?: Record<string, PowerPlantHourReading>;
  }>;
}

/**
 * 將單日逐時電力資料彙整為全臺總計（`__all__`）與各直讀電廠之日統計。
 * 嚴格區分「零出力」與「缺測」：
 * - `validHours` 僅計實際出現該電廠讀數的小時數
 * - `zeroOutputHours` 僅計有效觀測且總出力 `=== 0` 的小時數
 */
export function summarizePowerDailyForAggregate(
  daily: PowerDailyAggregateInput,
  fallbackTotalInstalledMW?: number
): Record<string, PowerDailyPlantAggregate> {
  const result: Record<string, PowerDailyPlantAggregate> = {};
  const hours = Array.isArray(daily.hours) ? daily.hours : [];
  if (hours.length === 0) return result;

  // 1. 全臺總計（__all__）
  let allCapMW = 0;
  let allValidHours = 0;
  let allMaxHourlyMW = 0;
  let allZeroOutputHours = 0;
  const allSums: Partial<Record<PowerHistoryFuelKey, number>> = {};

  // 2. 各直讀電廠累加器
  const plantAcc = new Map<
    string,
    {
      capMW: number;
      unratedUnits: number;
      validHours: number;
      maxHourlyMW: number;
      zeroOutputHours: number;
      sums: Partial<Record<PowerHistoryFuelKey, number>>;
    }
  >();

  for (const h of hours) {
    if (typeof h.totalInstalledMW === 'number' && Number.isFinite(h.totalInstalledMW) && h.totalInstalledMW > 0) {
      allCapMW = h.totalInstalledMW;
    }

    const rawHourFuels: Array<[PowerHistoryFuelKey, unknown]> = [
      ['gas', h.gasMW],
      ['coal', h.coalMW],
      ['solar', h.solarMW],
      ['wind', h.windMW],
      ['hydro_pumped', h.hydroPumpedMW],
      ['nuclear', h.nuclearMW],
      ['cogen', h.cogenMW],
      ['storage', h.storageMW],
    ];
    const hourFuels: Array<[PowerHistoryFuelKey, number]> = [];
    for (const [fuel, rawVal] of rawHourFuels) {
      if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
        hourFuels.push([fuel, Math.max(0, rawVal)]);
      }
    }

    // 若全臺 8 類皆為無效讀值，略過累計以免誤記為有效零出力
    if (hourFuels.length > 0) {
      let hourTotalMW = 0;
      for (const [fuel, mw] of hourFuels) {
        hourTotalMW += mw;
        allSums[fuel] = (allSums[fuel] ?? 0) + mw;
      }
      allValidHours += 1;
      if (allValidHours === 1 || hourTotalMW > allMaxHourlyMW) {
        allMaxHourlyMW = hourTotalMW;
      }
      if (hourTotalMW === 0) {
        allZeroOutputHours += 1;
      }
    }

    if (h.plants && typeof h.plants === 'object') {
      for (const [plantId, reading] of Object.entries(h.plants)) {
        if (!reading || !reading.byFuel || typeof reading.byFuel !== 'object') continue;
        const validFuels: Array<[PowerHistoryFuelKey, number]> = [];
        for (const [fuelKey, rawVal] of Object.entries(reading.byFuel)) {
          if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
            validFuels.push([fuelKey as PowerHistoryFuelKey, Math.max(0, rawVal)]);
          }
        }
        // 空燃料物件或全為無效讀值時視為缺測，絕不計入 validHours 或 zeroOutputHours
        if (validFuels.length === 0) continue;

        const acc = plantAcc.get(plantId) ?? {
          capMW: 0,
          unratedUnits: 0,
          validHours: 0,
          maxHourlyMW: 0,
          zeroOutputHours: 0,
          sums: {},
        };
        if (typeof reading.capMW === 'number' && Number.isFinite(reading.capMW) && reading.capMW >= 0) {
          acc.capMW = reading.capMW;
        }
        if (
          typeof reading.unratedUnits === 'number' &&
          Number.isFinite(reading.unratedUnits) &&
          reading.unratedUnits > acc.unratedUnits
        ) {
          acc.unratedUnits = Math.round(reading.unratedUnits);
        }

        let plantHourTotal = 0;
        for (const [fuel, mw] of validFuels) {
          plantHourTotal += mw;
          acc.sums[fuel] = (acc.sums[fuel] ?? 0) + mw;
        }

        acc.validHours += 1;
        if (acc.validHours === 1 || plantHourTotal > acc.maxHourlyMW) {
          acc.maxHourlyMW = plantHourTotal;
        }
        if (plantHourTotal === 0) {
          acc.zeroOutputHours += 1;
        }
        plantAcc.set(plantId, acc);
      }
    }
  }

  const finalAllCap =
    allCapMW > 0
      ? round1(allCapMW)
      : typeof fallbackTotalInstalledMW === 'number' &&
          Number.isFinite(fallbackTotalInstalledMW) &&
          fallbackTotalInstalledMW > 0
        ? round1(fallbackTotalInstalledMW)
        : 0;

  if (allValidHours > 0) {
    const allSumMWh: Partial<Record<PowerHistoryFuelKey, number>> = {};
    const allAvgMW: Partial<Record<PowerHistoryFuelKey, number>> = {};
    for (const [fuelKey, total] of Object.entries(allSums)) {
      const fuel = fuelKey as PowerHistoryFuelKey;
      const sumVal = total ?? 0;
      allSumMWh[fuel] = round1(sumVal);
      allAvgMW[fuel] = round1(sumVal / allValidHours);
    }

    result[POWER_HISTORY_ALL_KEY] = {
      capacityMW: finalAllCap,
      validHours: allValidHours,
      maxHourlyMW: round1(allMaxHourlyMW),
      zeroOutputHours: allZeroOutputHours,
      sumMWhByFuel: allSumMWh,
      avgMWByFuel: allAvgMW,
    };
  }

  for (const [plantId, acc] of plantAcc.entries()) {
    if (acc.validHours === 0) continue;
    const sumMWhByFuel: Partial<Record<PowerHistoryFuelKey, number>> = {};
    const avgMWByFuel: Partial<Record<PowerHistoryFuelKey, number>> = {};
    for (const [fuelKey, total] of Object.entries(acc.sums)) {
      const fuel = fuelKey as PowerHistoryFuelKey;
      const sumVal = total ?? 0;
      sumMWhByFuel[fuel] = round1(sumVal);
      avgMWByFuel[fuel] = round1(sumVal / acc.validHours);
    }
    result[plantId] = {
      capacityMW: round1(acc.capMW),
      ...(acc.unratedUnits > 0 ? { unratedUnits: acc.unratedUnits } : {}),
      validHours: acc.validHours,
      maxHourlyMW: round1(acc.maxHourlyMW),
      zeroOutputHours: acc.zeroOutputHours,
      sumMWhByFuel,
      avgMWByFuel,
    };
  }

  return result;
}

/**
 * 合併並覆寫單日彙整至電力月彙整檔（冪等、按日期排序）。
 * 僅保留屬於目標 `month` 前綴的日期鍵，避免跨月資料誤混。
 */
export function mergePowerMonthlyAggregate(
  existing: PowerMonthlyDailyAggregateFile | null,
  params: {
    month: string;
    dateStr: string;
    dayAgg: Record<string, PowerDailyPlantAggregate>;
    updatedAt: string;
    dataMode?: 'seed' | 'live';
  }
): PowerMonthlyDailyAggregateFile {
  const dayMap = new Map<string, Record<string, PowerDailyPlantAggregate>>();
  if (existing?.days && typeof existing.days === 'object') {
    for (const [dateKey, value] of Object.entries(existing.days)) {
      if (dateKey.startsWith(`${params.month}-`) && value && typeof value === 'object') {
        dayMap.set(dateKey, value);
      }
    }
  }
  if (params.dateStr.startsWith(`${params.month}-`)) {
    dayMap.set(params.dateStr, params.dayAgg);
  }

  const sortedDays: Record<string, Record<string, PowerDailyPlantAggregate>> = {};
  for (const dateKey of Array.from(dayMap.keys()).sort()) {
    const val = dayMap.get(dateKey);
    if (val) sortedDays[dateKey] = val;
  }

  return {
    schemaVersion: '1.0',
    dataMode: params.dataMode ?? 'live',
    month: params.month,
    updatedAt: params.updatedAt,
    days: sortedDays,
  };
}

/**
 * 合併更新電力歷史索引 `data/power/index.json`。
 * - `recentDates` 排序去重後保留最近 `recentWindowDays` 天（預設 90）
 * - `months` 排序去重
 * - `firstDate` / `lastDate` 與各廠 `firstMeasuredDate` 取極值
 * - `plants[]` 保留既有燃料鍵並聯集本次出現之燃料，固定依 `POWER_HISTORY_PLANTS` 順序輸出
 */
export function mergePowerHistoryIndex(
  existing: PowerHistoryIndexFile | null,
  params: {
    dateStr: string;
    month: string;
    lastUpdated: string;
    fetchedAt?: string | null;
    sourceUpdatedAt?: string | null;
    dayAgg: Record<string, PowerDailyPlantAggregate>;
    dataMode?: 'seed' | 'live';
    recentWindowDays?: number;
  }
): PowerHistoryIndexFile {
  const windowDays = params.recentWindowDays ?? POWER_HISTORY_RECENT_DAYS;

  const recentSet = new Set<string>(Array.isArray(existing?.recentDates) ? existing.recentDates : []);
  if (/^\d{4}-\d{2}-\d{2}$/.test(params.dateStr)) {
    recentSet.add(params.dateStr);
  }
  const sortedRecent = Array.from(recentSet).sort();
  const recentDates =
    sortedRecent.length > windowDays ? sortedRecent.slice(sortedRecent.length - windowDays) : sortedRecent;

  const monthSet = new Set<string>(Array.isArray(existing?.months) ? existing.months : []);
  if (/^\d{4}-\d{2}$/.test(params.month)) {
    monthSet.add(params.month);
  }
  const months = Array.from(monthSet).sort();

  const candidateDates: string[] = [];
  if (existing?.firstDate) candidateDates.push(existing.firstDate);
  if (existing?.lastDate) candidateDates.push(existing.lastDate);
  if (/^\d{4}-\d{2}-\d{2}$/.test(params.dateStr)) candidateDates.push(params.dateStr);
  const sortedBounds = candidateDates.sort();
  const firstDate = sortedBounds.length > 0 ? sortedBounds[0] : null;
  const lastDate = sortedBounds.length > 0 ? sortedBounds[sortedBounds.length - 1] : null;

  const existingPlantMap = new Map<string, PowerHistoryIndexPlantEntry>();
  if (Array.isArray(existing?.plants)) {
    for (const entry of existing.plants) {
      if (entry?.id) existingPlantMap.set(entry.id, entry);
    }
  }

  const plants: PowerHistoryIndexPlantEntry[] = POWER_HISTORY_PLANTS.map((meta) => {
    const prev = existingPlantMap.get(meta.id);
    const agg = params.dayAgg[meta.id];
    const fuelSet = new Set<PowerHistoryFuelKey>(Array.isArray(prev?.fuels) ? prev.fuels : []);
    if (agg?.sumMWhByFuel) {
      for (const fuelKey of Object.keys(agg.sumMWhByFuel)) {
        fuelSet.add(fuelKey as PowerHistoryFuelKey);
      }
    }

    let firstMeasuredDate = prev?.firstMeasuredDate;
    if (agg && agg.validHours > 0 && /^\d{4}-\d{2}-\d{2}$/.test(params.dateStr)) {
      if (!firstMeasuredDate || params.dateStr < firstMeasuredDate) {
        firstMeasuredDate = params.dateStr;
      }
    }

    return {
      id: meta.id,
      name: meta.name,
      shortName: meta.shortName,
      county: meta.county,
      fuels: Array.from(fuelSet).sort(),
      directMeasured: true,
      ...(firstMeasuredDate ? { firstMeasuredDate } : {}),
      ...(meta.airLinkCounty ? { airLinkCounty: meta.airLinkCounty } : {}),
    };
  });

  return {
    schemaVersion: '1.0',
    dataMode: params.dataMode ?? 'live',
    lastUpdated: params.lastUpdated,
    ...(params.fetchedAt !== undefined ? { fetchedAt: params.fetchedAt } : {}),
    ...(params.sourceUpdatedAt !== undefined ? { sourceUpdatedAt: params.sourceUpdatedAt } : {}),
    firstDate,
    lastDate,
    recentDates,
    months,
    plants,
  };
}

const VALID_POWER_HISTORY_FUELS: ReadonlySet<string> = new Set<PowerHistoryFuelKey>([
  'coal',
  'gas',
  'oil',
  'nuclear',
  'hydro_pumped',
  'solar',
  'wind',
  'storage',
  'cogen',
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const STRICT_ISO_TIMESTAMP_RE =
  /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

/** 嚴格驗證 YYYY-MM 是否為合法月份（01–12，擋掉 2026-00 / 2026-13） */
export function isValidYearMonth(monthStr: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(monthStr);
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = STRICT_ISO_TIMESTAMP_RE.exec(value);
  if (!match) return false;
  if (!isValidCalendarDate(match[1])) return false;
  return Number.isFinite(Date.parse(value));
}

function isValidFuelNumberMap(value: unknown): value is Partial<Record<PowerHistoryFuelKey, number>> {
  if (!isPlainRecord(value)) return false;
  return Object.entries(value).every(
    ([fuelKey, rawVal]) =>
      VALID_POWER_HISTORY_FUELS.has(fuelKey) &&
      typeof rawVal === 'number' &&
      Number.isFinite(rawVal) &&
      rawVal >= 0
  );
}

function isValidDailyPlantAggregate(value: unknown): value is PowerDailyPlantAggregate {
  if (!isPlainRecord(value)) return false;
  if (typeof value.capacityMW !== 'number' || !Number.isFinite(value.capacityMW) || value.capacityMW < 0) {
    return false;
  }
  if (typeof value.maxHourlyMW !== 'number' || !Number.isFinite(value.maxHourlyMW) || value.maxHourlyMW < 0) {
    return false;
  }
  if (
    typeof value.validHours !== 'number' ||
    !Number.isInteger(value.validHours) ||
    value.validHours < 0 ||
    value.validHours > 24
  ) {
    return false;
  }
  if (
    typeof value.zeroOutputHours !== 'number' ||
    !Number.isInteger(value.zeroOutputHours) ||
    value.zeroOutputHours < 0 ||
    value.zeroOutputHours > value.validHours
  ) {
    return false;
  }
  if (
    value.unratedUnits !== undefined &&
    (typeof value.unratedUnits !== 'number' ||
      !Number.isInteger(value.unratedUnits) ||
      value.unratedUnits < 0)
  ) {
    return false;
  }
  return isValidFuelNumberMap(value.sumMWhByFuel) && isValidFuelNumberMap(value.avgMWByFuel);
}

/** 嚴格驗證 YYYY-MM-DD 是否為真實存在的日曆日期（例如擋掉 2026-02-30） */
export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === m - 1 && utc.getUTCDate() === d;
}

/** 深度驗證電力月彙整檔必填欄位、月份一致性、日期與各電廠數值結構 */
export function isValidPowerMonthlyAggregateFile(
  value: unknown,
  expectedMonth?: string
): value is PowerMonthlyDailyAggregateFile {
  if (!isPlainRecord(value)) return false;
  if (value.schemaVersion !== '1.0') return false;
  if (value.dataMode !== 'live' && value.dataMode !== 'seed') return false;
  if (!isValidIsoTimestamp(value.updatedAt)) return false;
  if (typeof value.month !== 'string' || !isValidYearMonth(value.month)) return false;
  if (expectedMonth && value.month !== expectedMonth) return false;
  if (!isPlainRecord(value.days)) return false;
  return Object.entries(value.days).every(([dateKey, dayEntry]) => {
    if (!isValidCalendarDate(dateKey) || !dateKey.startsWith(`${value.month}-`)) return false;
    if (!isPlainRecord(dayEntry)) return false;
    return Object.values(dayEntry).every((plantAgg) => isValidDailyPlantAggregate(plantAgg));
  });
}

function isValidIndexPlantEntry(value: unknown): value is PowerHistoryIndexPlantEntry {
  if (!isPlainRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.name !== 'string' || value.name.length === 0) return false;
  if (typeof value.county !== 'string' || value.county.length === 0) return false;
  if (value.directMeasured !== true) return false;
  if (!Array.isArray(value.fuels)) return false;
  if (!value.fuels.every((f) => typeof f === 'string' && VALID_POWER_HISTORY_FUELS.has(f))) {
    return false;
  }
  if (
    value.firstMeasuredDate !== undefined &&
    (typeof value.firstMeasuredDate !== 'string' || !isValidCalendarDate(value.firstMeasuredDate))
  ) {
    return false;
  }
  return true;
}

/** 深度驗證電力歷史分層索引必填欄位、時間戳記與陣列元素內容 */
export function isValidPowerHistoryIndexFile(value: unknown): value is PowerHistoryIndexFile {
  if (!isPlainRecord(value)) return false;
  if (value.schemaVersion !== '1.0') return false;
  if (value.dataMode !== 'live' && value.dataMode !== 'seed') return false;
  if (!isValidIsoTimestamp(value.lastUpdated)) return false;
  if (value.fetchedAt !== undefined && value.fetchedAt !== null && !isValidIsoTimestamp(value.fetchedAt)) {
    return false;
  }
  if (
    value.sourceUpdatedAt !== undefined &&
    value.sourceUpdatedAt !== null &&
    !isValidIsoTimestamp(value.sourceUpdatedAt)
  ) {
    return false;
  }
  const firstOk =
    value.firstDate === null ||
    (typeof value.firstDate === 'string' && isValidCalendarDate(value.firstDate));
  const lastOk =
    value.lastDate === null ||
    (typeof value.lastDate === 'string' && isValidCalendarDate(value.lastDate));
  if (!firstOk || !lastOk) return false;
  if (
    typeof value.firstDate === 'string' &&
    typeof value.lastDate === 'string' &&
    value.firstDate > value.lastDate
  ) {
    return false;
  }
  if (
    !Array.isArray(value.recentDates) ||
    !value.recentDates.every((d) => typeof d === 'string' && isValidCalendarDate(d))
  ) {
    return false;
  }
  if (
    !Array.isArray(value.months) ||
    !value.months.every((m) => typeof m === 'string' && isValidYearMonth(m))
  ) {
    return false;
  }
  if (!Array.isArray(value.plants) || !value.plants.every((p) => isValidIndexPlantEntry(p))) {
    return false;
  }
  return true;
}

/** 取兩個時間字串中較晚者（嚴格驗證 ISO-8601，不退回字串比較；皆無效則拋錯） */
export function pickLaterIsoTimestamp(a: string | undefined, b: string): string {
  const validA = isValidIsoTimestamp(a);
  const validB = isValidIsoTimestamp(b);

  if (validA && validB) {
    return Date.parse(a) > Date.parse(b) ? a : b;
  }
  if (validA) return a;
  if (validB) return b;
  throw new Error(`無效的 ISO 時間戳記：${String(a ?? '')} / ${b}`);
}

/**
 * 合併單日彙整物件。預設（overwriteExisting=false）：
 * - 保留既有中本次未涵蓋之單廠實測紀錄（防止缺少 `plants` 的舊日檔洗掉單廠資料）
 * - 同鍵時若本次 `validHours` 少於既有紀錄，保留較完整的既有紀錄
 */
export function mergeDayAggregatePreservingPlants(
  existing: Record<string, PowerDailyPlantAggregate> | undefined,
  incoming: Record<string, PowerDailyPlantAggregate>,
  overwriteExisting = false
): Record<string, PowerDailyPlantAggregate> {
  if (overwriteExisting || !existing) return { ...incoming };
  const merged: Record<string, PowerDailyPlantAggregate> = { ...existing };
  for (const [key, incAgg] of Object.entries(incoming)) {
    const prevAgg = existing[key];
    if (!prevAgg || incAgg.validHours >= prevAgg.validHours) {
      merged[key] = incAgg;
    }
  }
  return merged;
}
