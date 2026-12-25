/**
 * 歷年空品統計：日 AQI、任期、年度與逐月彙整。
 *
 * 定義依環境部《114 年空氣品質監測年報》：
 * - 日平均、日最大值：當日至少 16 小時有效
 * - 8 小時平均：連續 8 小時中超過 5 小時有效
 * - 年平均：每季有效日數達 75%
 * - 縣市與全國平均只採一般測站，不混入交通、工業、公園、背景測站
 */

export const PM25_CALIBRATED_SINCE = 2014;
export const MIN_VALID_HOURS = 16;
const MIN_VALID_DAYS_PER_MONTH = 20;
const MIN_QUARTER_COVERAGE = 0.75;

/** general：納入縣市與全國平均的一般測站；other：只用於和官方全測站統計核對 */
const COUNTY_STATIONS = {
  基隆市: { general: ['基隆'] },
  臺北市: { general: ['士林', '中山', '古亭', '松山', '萬華'], other: ['大同', '陽明'] },
  // 萬里 2025 年 5 月撤站，納入會讓新北市前後組成不同，故不採計
  新北市: {
    general: ['土城', '汐止', '板橋', '林口', '淡水', '菜寮', '新店', '新莊'],
    other: ['三重', '永和', '萬里', '富貴角'],
  },
  桃園市: { general: ['大園', '平鎮', '桃園', '龍潭'], other: ['中壢', '觀音'] },
  宜蘭縣: { general: ['冬山', '宜蘭'] },
  新竹市: { general: ['新竹'] },
  新竹縣: { general: ['竹東', '湖口'] },
  苗栗縣: { general: ['三義', '苗栗'], other: ['頭份'] },
  臺中市: { general: ['大里', '西屯', '沙鹿', '忠明', '豐原'] },
  彰化縣: { general: ['二林', '彰化'], other: ['線西'] },
  南投縣: { general: ['竹山', '南投'], other: ['埔里'] },
  雲林縣: { general: ['斗六', '崙背'], other: ['麥寮', '臺西'] },
  嘉義市: { general: ['嘉義'] },
  嘉義縣: { general: ['朴子', '新港'] },
  臺南市: { general: ['安南', '善化', '新營', '臺南'] },
  高雄市: {
    general: ['大寮', '小港', '仁武', '左營', '林園', '前金', '美濃', '楠梓'],
    other: ['前鎮', '復興', '鳳山', '橋頭'],
  },
  屏東縣: { general: ['屏東', '恆春', '潮州'] },
  花蓮縣: { general: ['花蓮'] },
  臺東縣: { general: ['臺東'], other: ['關山'] },
  澎湖縣: { general: ['馬公'] },
  金門縣: { general: ['金門'] },
  連江縣: { general: ['馬祖'] },
};

/** 已知但不採計：崇倫為 2008–2011 年的臨時測站；泰山 2010 年遷回大同 */
export const IGNORED_STATIONS = new Set(['崇倫', '泰山']);

/** @type {Map<string, { county: string, isGeneral: boolean }>} */
export const HISTORY_STATIONS = new Map(
  Object.entries(COUNTY_STATIONS).flatMap(([county, { general, other = [] }]) => [
    ...general.map((name) => [name, { county, isGeneral: true }]),
    ...other.map((name) => [name, { county, isGeneral: false }]),
  ])
);

export function normalizeStationName(raw) {
  return String(raw ?? '').trim().replace(/^台/, '臺');
}

const AQI_RANGES = [[0, 50], [51, 100], [101, 150], [151, 200], [201, 300], [301, 400], [401, 500]];
const breakpoints = (firstRange, ...bounds) =>
  bounds.map(([low, high], i) => [low, high, ...AQI_RANGES[firstRange + i]]);

const O3_8H = breakpoints(0, [0, 54], [55, 70], [71, 85], [86, 105], [106, 200]);
const CO_8H = breakpoints(0, [0, 4.4], [4.5, 9.4], [9.5, 12.4], [12.5, 15.4], [15.5, 30.4], [30.5, 40.4], [40.5, 50.4]);

/** 2025 年起的分段：網站所有年份一律用這一版，前後才能比較 */
export const AQI_STANDARD_2025 = {
  o3Max: breakpoints(2, [101, 134], [135, 204], [205, 404], [405, 504], [505, 604]),
  pm25: breakpoints(0, [0, 12.4], [12.5, 30.4], [30.5, 50.4], [50.5, 125.4], [125.5, 225.4], [225.5, 325.4], [325.5, 500.4]),
  pm10: breakpoints(0, [0, 30], [31, 75], [76, 190], [191, 354], [355, 424], [425, 504], [505, 604]),
  so2Max: breakpoints(0, [0, 8], [9, 65], [66, 160], [161, 304], [305, 604]),
  no2Max: breakpoints(0, [0, 21], [22, 100], [101, 360], [361, 649], [650, 1249]),
};

/** 2024 年以前的分段：只用來和官方歷年統計核對 */
export const AQI_STANDARD_LEGACY = {
  o3Max: breakpoints(2, [125, 164], [165, 204], [205, 404], [405, 504], [505, 604]),
  pm25: breakpoints(0, [0, 15.4], [15.5, 35.4], [35.5, 54.4], [54.5, 150.4], [150.5, 250.4], [250.5, 350.4], [350.5, 500.4]),
  pm10: breakpoints(0, [0, 50], [51, 100], [101, 254], [255, 354], [355, 424], [425, 504], [505, 604]),
  so2Max: breakpoints(0, [0, 20], [21, 75], [76, 185], [186, 304], [305, 604]),
  no2Max: breakpoints(0, [0, 30], [31, 100], [101, 360], [361, 649], [650, 1249]),
};

const truncate = (value, decimals) => Math.floor(value * 10 ** decimals + 1e-6) / 10 ** decimals;

function subIndex(value, table) {
  if (value < table[0][0]) return null;
  for (const [low, high, aqiLow, aqiHigh] of table) {
    if (value <= high) return ((aqiHigh - aqiLow) / (high - low)) * (value - low) + aqiLow;
  }
  return 500;
}

/** 日 AQI：各污染物副指標取最大值 */
export function computeDailyAqi(day, standard = AQI_STANDARD_2025) {
  const inputs = [
    [day.pm25, 1, standard.pm25],
    [day.pm10, 0, standard.pm10],
    [day.o3Max8h, 0, O3_8H],
    [day.o3Max, 0, standard.o3Max],
    [day.coMax8h, 1, CO_8H],
    [day.so2Max, 0, standard.so2Max],
    [day.no2Max, 0, standard.no2Max],
  ];
  const indexes = inputs
    .filter(([value]) => value !== null)
    .map(([value, decimals, table]) => subIndex(truncate(value, decimals), table))
    .filter((value) => value !== null);
  return indexes.length > 0 ? Math.round(Math.max(...indexes)) : null;
}

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
const validOf = (hours) => (hours ?? []).filter((v) => v !== null && v !== undefined);

function max8Hour(hours) {
  let best = null;
  for (let start = 0; start + 8 <= 24; start += 1) {
    const valid = validOf(hours.slice(start, start + 8));
    if (valid.length > 5) best = Math.max(best ?? -Infinity, mean(valid));
  }
  return best;
}

/** 單一測站一天：輸入各測項 24 小時陣列（缺值為 null） */
export function summarizeStationDay(hoursByMetric) {
  const pick = (metric, fn) => {
    const valid = validOf(hoursByMetric[metric]);
    return valid.length >= MIN_VALID_HOURS ? fn(valid, hoursByMetric[metric]) : null;
  };
  const max = (valid) => Math.max(...valid);
  const day = {
    pm25: pick('pm25', mean),
    pm10: pick('pm10', mean),
    o3: pick('o3', mean),
    o3Max: pick('o3', max),
    o3Max8h: pick('o3', (_, hours) => max8Hour(hours)),
    no2: pick('no2', mean),
    no2Max: pick('no2', max),
    so2Max: pick('so2', max),
    coMax8h: pick('co', (_, hours) => max8Hour(hours)),
  };
  return {
    pm25: day.pm25,
    o3: day.o3,
    o3Max8h: day.o3Max8h,
    no2: day.no2,
    aqi: computeDailyAqi(day),
    aqiLegacy: computeDailyAqi(day, AQI_STANDARD_LEGACY),
  };
}

const TERMS = [
  { termId: '2014-2018', label: '2014–2018 任期', shortLabel: '2014–18', start: '2014-12-25', end: '2018-12-24' },
  { termId: '2018-2022', label: '2018–2022 任期', shortLabel: '2018–22', start: '2018-12-25', end: '2022-12-24' },
  { termId: '2022-2026', label: '2022–2026 任期', shortLabel: '2022–26', start: '2022-12-25', end: '2026-12-24' },
];

const TERM_REMARKS = {
  '2014-2018': { 宜蘭縣: '含代理', 臺南市: '含代理', 高雄市: '含代理' },
  '2018-2022': { 高雄市: '含補選' },
  '2022-2026': { 新竹市: '含代理' },
};

const SUB_PERIODS = {
  宜蘭縣: [
    { id: 'yl-2014-p1', parentTermId: '2014-2018', label: '2014–2017 前期執政', mayor: '前期首長任期', start: '2014-12-25', end: '2017-02-07', durationMonths: 25, note: '橫跨兩個完整年度。' },
    { id: 'yl-2017-acting', parentTermId: '2014-2018', label: '2017–2018 代理執政', mayor: '代理期間', start: '2017-02-08', end: '2018-12-24', durationMonths: 23, note: '接近兩個完整年度。' },
  ],
  新竹市: [
    { id: 'hc-2022-p1', parentTermId: '2022-2026', label: '2022–2024 前期執政', mayor: '前期首長任期', start: '2022-12-25', end: '2024-07-26', durationMonths: 19, note: '涵蓋兩次秋冬空污季與單一完整夏季。' },
    { id: 'hc-2024-acting', parentTermId: '2022-2026', label: '2024–2026 代理／接續期', mayor: '代理與後續期間', start: '2024-07-27', end: '2026-12-24', durationMonths: 29, note: '建議使用「秋冬空污季」或「同月份對齊」以消除未滿四年任期之季節誤差。' },
  ],
  臺南市: [
    { id: 'tn-2014-p1', parentTermId: '2014-2018', label: '2014–2017 前期執政', mayor: '前期首長任期', start: '2014-12-25', end: '2017-09-07', durationMonths: 32, note: '涵蓋 2015–2017 兩年半以上週期。' },
    { id: 'tn-2017-acting', parentTermId: '2014-2018', label: '2017–2018 代理執政', mayor: '代理期間', start: '2017-09-08', end: '2018-12-24', durationMonths: 16, note: '橫跨一次完整秋冬與一次夏季。' },
  ],
  高雄市: [
    { id: 'kh-2018-p1', parentTermId: '2018-2022', label: '2018–2020 前期執政', mayor: '前期首長任期', start: '2018-12-25', end: '2020-06-11', durationMonths: 18, note: '跨完整兩季秋冬與單一夏季，建議開啟季節對齊比較。' },
    { id: 'kh-2020-acting', parentTermId: '2018-2022', label: '2020 代理過渡期', mayor: '代理期間', start: '2020-06-12', end: '2020-08-23', durationMonths: 2, note: '僅涵蓋西南氣流盛行之盛夏月份，直接比較全年均值易有季節偏差。' },
    { id: 'kh-2020-p2', parentTermId: '2018-2022', label: '2020–2022 補選任期', mayor: '補選後首長任期', start: '2020-08-24', end: '2022-12-24', durationMonths: 28, note: '完整涵蓋兩季以上秋冬空污季。' },
  ],
};

const GENERATED_FROM = 'scripts/import-moenv-history.mjs';
const WINTER_MONTHS = new Set([10, 11, 12, 1, 2, 3]);
const METRICS = ['pm25', 'o3', 'o3Max8h', 'no2', 'aqi'];
const DAY_MS = 86_400_000;
const DAYS_IN_MONTH = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const toMs = (iso) => Date.parse(`${iso}T00:00:00Z`);
const daysBetween = (start, end) => Math.round((toMs(end) - toMs(start)) / DAY_MS) + 1;
const yearOf = (day) => Number(day.date.slice(0, 4));
const monthOf = (date) => Number(date.slice(5, 7));
const round = (value, decimals) =>
  value === null ? null : Math.round((value + Number.EPSILON) * 10 ** decimals) / 10 ** decimals;

/** 將多個測站日合併：各測項取全部有效測站日的平均，超標以站日數計 */
class Tally {
  constructor() {
    this.sum = {};
    this.count = {};
    for (const metric of METRICS) {
      this.sum[metric] = 0;
      this.count[metric] = 0;
    }
    this.over100 = 0;
    this.over150 = 0;
  }

  add(day) {
    for (const metric of METRICS) {
      if (day[metric] === null) continue;
      this.sum[metric] += day[metric];
      this.count[metric] += 1;
    }
    if (day.aqi > 100) this.over100 += 1;
    if (day.aqi > 150) this.over150 += 1;
  }

  average(metric, decimals = 1) {
    return this.count[metric] > 0 ? round(this.sum[metric] / this.count[metric], decimals) : null;
  }

  /** 超標站日比率換算成一段期間內的天數 */
  exceedanceDays(field, periodDays, decimals = 0) {
    return this.count.aqi > 0 ? round((this[field] / this.count.aqi) * periodDays, decimals) : null;
  }
}

/** Node 20 尚無 Map.groupBy */
export function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

function tallyBy(days, keyOf) {
  const groups = new Map();
  for (const day of days) {
    const key = keyOf(day);
    if (!groups.has(key)) groups.set(key, new Tally());
    groups.get(key).add(day);
  }
  return groups;
}

/**
 * 從起日往後找到第一個缺資料的整月，回傳連續有資料的最後一天。
 * 避免只補到零星月份時，季節組成失衡卻被當成整屆平均。
 */
export function findContiguousEnd(observedDates, start, end) {
  let last = null;
  for (let cursor = toMs(start); cursor <= toMs(end); ) {
    const date = new Date(cursor);
    const monthEnd = Math.min(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0), toMs(end));
    let observed = 0;
    let total = 0;
    for (let ms = cursor; ms <= monthEnd; ms += DAY_MS) {
      total += 1;
      if (observedDates.has(new Date(ms).toISOString().slice(0, 10))) observed += 1;
    }
    if (observed / total < MIN_QUARTER_COVERAGE) break;
    last = new Date(monthEnd).toISOString().slice(0, 10);
    cursor = monthEnd + DAY_MS;
  }
  return last;
}

function summarizePeriod(days, start, dataEnd) {
  const inPeriod = days.filter((d) => d.date >= start && d.date <= dataEnd);
  const all = tallyBy(inPeriod, () => 'all').get('all');
  const winter = tallyBy(inPeriod, (d) => WINTER_MONTHS.has(monthOf(d.date))).get(true);
  if (!all) throw new Error(`${start}～${dataEnd} 沒有任何有效資料`);
  const months = tallyBy(inPeriod, (d) => monthOf(d.date));
  const monthly = (metric) =>
    Array.from({ length: 12 }, (_, i) => months.get(i + 1)?.average(metric) ?? all.average(metric));

  // 各月以「這個月平均有幾天超標」表示；加總就是每年天數，不受任期長短與季節組成影響
  const monthlyExceedance = (field) =>
    DAYS_IN_MONTH.map((days, i) => (months.get(i + 1) ?? all).exceedanceDays(field, days, 2));
  // 期間未涵蓋秋冬（如 2020 年夏季代理期）時，以全期平均代入
  const winterAverage = (metric) => winter?.average(metric) ?? all.average(metric);

  return {
    pm25Avg: all.average('pm25'),
    pm25WinterAvg: winterAverage('pm25'),
    aqiAvg: all.average('aqi'),
    aqiWinterAvg: winterAverage('aqi'),
    o3Avg: all.average('o3Max8h'),
    o3WinterAvg: winterAverage('o3Max8h'),
    o3HourlyAvg: all.average('o3'),
    o3HourlyWinterAvg: winterAverage('o3'),
    no2Avg: all.average('no2'),
    no2WinterAvg: winterAverage('no2'),
    aqiOver100Days: all.exceedanceDays('over100', daysBetween(start, dataEnd)),
    monthlyOver100Days: monthlyExceedance('over100'),
    monthlyOver150Days: monthlyExceedance('over150'),
    monthlyPm25: monthly('pm25'),
    monthlyAqi: monthly('aqi'),
    monthlyO3: monthly('o3Max8h'),
    monthlyO3Hourly: monthly('o3'),
    monthlyNo2: monthly('no2'),
  };
}

function groupByCounty(stationDays) {
  const byCounty = new Map();
  for (const day of stationDays) {
    const station = HISTORY_STATIONS.get(day.station);
    if (!station) throw new Error(`測站「${day.station}」沒有縣市與類型設定，請補進 COUNTY_STATIONS`);
    if (!station.isGeneral) continue;
    if (!byCounty.has(station.county)) byCounty.set(station.county, []);
    byCounty.get(station.county).push(day);
  }
  return byCounty;
}

/**
 * @param {Array<{ station: string, date: string } & ReturnType<typeof summarizeStationDay>>} stationDays
 * @param {Record<string, string>} countyToZone
 */
export function buildTermsFile(stationDays, countyToZone) {
  const byCounty = groupByCounty(stationDays);
  const national = [...byCounty.values()].flat();
  const observedDates = new Set(national.map((d) => d.date));

  const terms = TERMS.map((term) => ({
    ...term,
    dataEnd: findContiguousEnd(observedDates, term.start, term.end),
  }));
  const missing = terms.find((term) => !term.dataEnd);
  if (missing) throw new Error(`${missing.label}沒有從起始日開始的完整資料，請補齊原始檔`);

  const byTerm = (days) =>
    Object.fromEntries(terms.map((t) => [t.termId, summarizePeriod(days, t.start, t.dataEnd)]));

  const zones = [...new Set(Object.values(countyToZone))];
  const zoneDays = (zone) =>
    [...byCounty].filter(([county]) => countyToZone[county] === zone).flatMap(([, days]) => days);

  const counties = {};
  for (const [county, zone] of Object.entries(countyToZone)) {
    const days = byCounty.get(county);
    if (!days) throw new Error(`${county}沒有任何一般測站資料`);
    const stats = byTerm(days);
    counties[county] = {
      zone,
      terms: Object.fromEntries(
        terms.map(({ termId, start, end }) => {
          const remark = TERM_REMARKS[termId][county];
          const mayor = `${termId.replace('-', '–')} 執政任期${remark ? `（${remark}）` : ''}`;
          return [termId, { mayor, start, end, ...stats[termId] }];
        })
      ),
    };
    if (SUB_PERIODS[county]) {
      counties[county].subPeriods = SUB_PERIODS[county].map((period) => {
        const { dataEnd } = terms.find((t) => t.termId === period.parentTermId);
        const periodEnd = period.end < dataEnd ? period.end : dataEnd;
        const observed = new Set(
          days.filter((d) => d.date >= period.start && d.date <= periodEnd).map((d) => monthOf(d.date))
        );
        return {
          ...period,
          observedMonths: [...observed].sort((a, b) => a - b),
          ...summarizePeriod(days, period.start, periodEnd),
        };
      });
    }
  }

  return {
    generatedFrom: GENERATED_FROM,
    referenceStart: TERMS[0].start,
    termsMeta: terms,
    nationalBaseline: byTerm(national),
    zoneBaselines: Object.fromEntries(zones.map((zone) => [zone, byTerm(zoneDays(zone))])),
    counties,
    monthlySeries: buildMonthlySeries(byCounty, national, TERMS[0].start.slice(0, 7), terms.at(-1).dataEnd),
  };
}

function buildMonthlySeries(byCounty, national, firstMonth, lastDate) {
  const months = [];
  for (let [y, m] = firstMonth.split('-').map(Number); ; m += 1) {
    if (m > 12) {
      y += 1;
      m = 1;
    }
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key > lastDate.slice(0, 7)) break;
    months.push(key);
  }
  const seriesOf = (days) => {
    const tallies = tallyBy(days, (d) => d.date.slice(0, 7));
    const datesByMonth = new Map(months.map((key) => [key, new Set()]));
    for (const d of days) if (d.pm25 !== null) datesByMonth.get(d.date.slice(0, 7))?.add(d.date);
    const valueOf = (read) =>
      months.map((key) =>
        datesByMonth.get(key).size >= MIN_VALID_DAYS_PER_MONTH ? read(tallies.get(key), key) : null
      );
    return {
      pm25: valueOf((tally) => tally.average('pm25')),
      over100Days: valueOf((tally, key) => {
        const [y, m] = key.split('-').map(Number);
        return tally.exceedanceDays('over100', new Date(Date.UTC(y, m, 0)).getUTCDate(), 1);
      }),
    };
  };
  return {
    months,
    national: seriesOf(national),
    counties: Object.fromEntries([...byCounty].map(([county, days]) => [county, seriesOf(days)])),
  };
}

/** 官方年平均的有效條件：四季的有效日數都達 75% */
function createYearValidator(days, year) {
  const stationCount = new Set(days.map((d) => d.station)).size;
  const quarters = tallyBy(days, (d) => Math.ceil(monthOf(d.date) / 3));
  return (metric) =>
    [1, 2, 3, 4].every((quarter) => {
      const start = `${year}-${String(quarter * 3 - 2).padStart(2, '0')}-01`;
      const end = new Date(Date.UTC(year, quarter * 3, 0)).toISOString().slice(0, 10);
      const expected = daysBetween(start, end) * stationCount;
      return (quarters.get(quarter)?.count[metric] ?? 0) / expected >= MIN_QUARTER_COVERAGE;
    });
}

function summarizeYear(days, year) {
  const all = tallyBy(days, () => 'all').get('all');
  const isValid = createYearValidator(days, year);
  const value = (metric) => (all && isValid(metric) ? all.average(metric) : null);
  return {
    year,
    pm25Avg: value('pm25'),
    o3Avg: value('o3'),
    no2Avg: value('no2'),
    aqiOver100Days:
      all && isValid('aqi') ? all.exceedanceDays('over100', daysBetween(`${year}-01-01`, `${year}-12-31`)) : null,
  };
}

export function buildYearlyTrendsFile(stationDays, countyToZone) {
  const byCounty = groupByCounty(stationDays);
  const yearsOf = (days) => groupBy(days, yearOf);
  const national = yearsOf([...byCounty.values()].flat());
  // 有效日數不足以計算全國年平均的年份（例如進行中的今年）不列入
  const years = [...national.keys()]
    .filter((year) => summarizeYear(national.get(year), year).pm25Avg !== null)
    .sort((a, b) => a - b);
  const records = (byYear) => years.map((year) => summarizeYear(byYear.get(year) ?? [], year));

  return {
    schemaVersion: '1.1',
    dataMode: 'live',
    dataNotice:
      '由環境部歷年監測資料計算，只採一般測站。超標天數一律用 2025 年新標準，和當年公布的數字不同。2013 年以前的 PM2.5 未經校正，不和之後比較。',
    generatedFrom: GENERATED_FROM,
    defaultRangeStart: PM25_CALIBRATED_SINCE,
    pm25CalibratedSince: PM25_CALIBRATED_SINCE,
    national: records(national),
    counties: Object.fromEntries(
      Object.entries(countyToZone).map(([county, zone]) => [
        county,
        { zone, years: records(yearsOf(byCounty.get(county) ?? [])) },
      ])
    ),
  };
}

/**
 * 官方全測站歷年統計，出自《114 年空氣品質監測年報》表 3-3、表 3-18。
 * 欄位：PM2.5（自動）、NO2、O3 平均、O3 日最大 8 小時平均、AQI>100 站日比率（%）
 */
export const OFFICIAL_ANNUAL = {
  2016: [20.9, 14.11, 27.92, 43.03, 18.45],
  2017: [20.7, 13.48, 30.49, 45.8, 17.75],
  2018: [19.0, 12.7, 30.95, 45.64, 15.22],
  2019: [17.2, 12.06, 31.4, 45.7, 11.92],
  2020: [15.1, 11.16, 30.9, 45.41, 9.03],
  2021: [15.9, 10.88, 29.73, 43.37, 9.16],
  2022: [13.1, 10.04, 29.09, 42.4, 5.84],
  2023: [14.7, 9.83, 30.48, 44.14, 6.21],
  2024: [14.1, 9.57, 30.07, 43.44, 5.58],
  2025: [13.4, 9.16, 30.3, 43.38, 8.02],
};
const TOLERANCE = [0.2, 0.2, 0.3, 0.5, 1];
const OFFICIAL_LABELS = ['PM2.5', 'NO2', 'O3 平均', 'O3 8 小時', 'AQI>100 站日%'];

/** 以全部測站計算，和官方年報逐年比對；回傳每一項差距與是否合格 */
export function compareWithOfficial(stationDays) {
  const byYear = groupBy(
    stationDays.filter((d) => yearOf(d) in OFFICIAL_ANNUAL),
    yearOf
  );
  const results = [];
  for (const [year, days] of [...byYear].sort((a, b) => a[0] - b[0])) {
    const stations = [...groupBy(days, (d) => d.station).values()].map((own) => ({
      tally: tallyBy(own, () => 'all').get('all'),
      isValid: createYearValidator(own, year),
    }));
    // 年中才開始量測的測站（如 2021 年三重、大同的 O3）官方不採計，核對時一併排除
    const stationMean = (metric) =>
      mean(
        stations
          .filter(({ isValid }) => isValid(metric))
          .map(({ tally }) => tally.sum[metric] / tally.count[metric])
      );
    const aqiField = year >= 2025 ? 'aqi' : 'aqiLegacy';
    const aqiDays = days.filter((d) => d[aqiField] !== null);
    const actual = [
      stationMean('pm25'),
      stationMean('no2'),
      stationMean('o3'),
      stationMean('o3Max8h'),
      (100 * aqiDays.filter((d) => d[aqiField] > 100).length) / aqiDays.length,
    ];
    actual.forEach((value, i) => {
      const official = OFFICIAL_ANNUAL[year][i];
      results.push({
        year,
        label: OFFICIAL_LABELS[i],
        official,
        actual: round(value, 2),
        isOk: Math.abs(value - official) <= TOLERANCE[i],
      });
    });
  }
  return results;
}
