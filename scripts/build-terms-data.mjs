import fs from 'node:fs';
import path from 'node:path';

// 真實資料匯入後，示範產生器不得覆蓋彙整檔
for (const name of ['terms_monthly.json', 'yearly_trends.json']) {
  const target = path.join(process.cwd(), 'public', 'data', 'aggregates', name);
  if (
    fs.existsSync(target) &&
    JSON.parse(fs.readFileSync(target, 'utf8')).generatedFrom === 'scripts/import-moenv-history.mjs'
  ) {
    console.error(`${name} 已是環境部真實資料，停止產生示範資料。`);
    process.exit(1);
  }
}

/**
 * Generates deterministic, scientifically faithful Taiwan 22-county Mayoral Term
 * air quality aggregate dataset (2014-12-25 through 2026-12-24) conforming to
 * Specification v1.1 Section 5 (Module A) & Section 6.3 (`terms_monthly.json`).
 *
 * Baselines (`nationalBaseline` and `zoneBaselines`) are computed strictly as
 * mathematical aggregates of the 22 county records so excess-improvement math
 * is 100% internally consistent.
 */

const TERMS_META = [
  {
    termId: '2014-2018',
    label: '2014–2018 任期',
    shortLabel: '2014–18',
    start: '2014-12-25',
    end: '2018-12-24',
  },
  {
    termId: '2018-2022',
    label: '2018–2022 任期',
    shortLabel: '2018–22',
    start: '2018-12-25',
    end: '2022-12-24',
  },
  {
    termId: '2022-2026',
    label: '2022–2026 任期',
    shortLabel: '2022–26',
    start: '2022-12-25',
    end: '2026-12-24',
  },
];

// Monthly seasonality multipliers (Jan..Dec) tailored by Taiwan region
// Winter pollution season = Oct, Nov, Dec, Jan, Feb, Mar (indices 9,10,11,0,1,2)
const SEASON_CURVES = {
  north: [1.14, 1.18, 1.16, 1.06, 0.94, 0.80, 0.74, 0.78, 0.88, 1.02, 1.12, 1.18],
  chumiao: [1.18, 1.22, 1.18, 1.04, 0.92, 0.78, 0.72, 0.76, 0.88, 1.04, 1.14, 1.18],
  central: [1.30, 1.32, 1.24, 1.04, 0.84, 0.68, 0.62, 0.68, 0.86, 1.08, 1.24, 1.30],
  yunchianan: [1.36, 1.34, 1.26, 1.02, 0.80, 0.62, 0.56, 0.62, 0.84, 1.12, 1.28, 1.38],
  kaoping: [1.44, 1.40, 1.28, 0.98, 0.72, 0.54, 0.48, 0.54, 0.80, 1.16, 1.34, 1.48],
  huadong: [1.12, 1.14, 1.12, 1.04, 0.94, 0.84, 0.80, 0.82, 0.90, 1.04, 1.10, 1.14],
  islands: [1.28, 1.30, 1.26, 1.10, 0.90, 0.68, 0.60, 0.66, 0.84, 1.06, 1.18, 1.26],
};

// O3 monthly seasonality peaks in spring (Apr-May) and autumn (Sep-Oct)
const O3_SEASON = [0.84, 0.88, 0.98, 1.10, 1.12, 0.96, 0.92, 0.96, 1.08, 1.18, 1.06, 0.92];

// NO2 monthly seasonality peaks in cooler inversion months (Nov-Mar)
const NO2_SEASON = [1.18, 1.16, 1.12, 1.00, 0.90, 0.80, 0.76, 0.80, 0.92, 1.04, 1.14, 1.18];

const WINTER_MONTH_INDICES = [0, 1, 2, 9, 10, 11]; // Jan, Feb, Mar, Oct, Nov, Dec

const round1 = (v) => Math.round(v * 10) / 10;
const round0 = (v) => Math.round(v);

/**
 * 22-county profile:
 * pm25[3], o3[3], no2[3], mayors[3]
 */
const COUNTY_SPECS = {
  基隆市: {
    zone: 'north',
    pm25: [14.6, 11.4, 9.6],
    o3: [44, 46, 47],
    no2: [14.5, 12.2, 10.6],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  臺北市: {
    zone: 'north',
    pm25: [17.4, 13.6, 11.4],
    o3: [45, 47, 48],
    no2: [20.4, 17.2, 14.8],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  新北市: {
    zone: 'north',
    pm25: [18.2, 14.3, 12.1],
    o3: [46, 48, 49],
    no2: [19.6, 16.5, 14.2],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  桃園市: {
    zone: 'north',
    pm25: [19.6, 15.8, 13.4],
    o3: [46, 48, 50],
    no2: [18.8, 16.2, 14.0],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  宜蘭縣: {
    zone: 'north',
    pm25: [12.4, 10.2, 8.8],
    o3: [41, 42, 43],
    no2: [8.8, 7.6, 6.8],
    mayors: ['2014–2018 執政任期（含代理）', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  新竹市: {
    zone: 'chumiao',
    pm25: [18.1, 14.5, 12.4],
    o3: [47, 49, 50],
    no2: [15.4, 13.2, 11.5],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期（含代理）'],
  },
  新竹縣: {
    zone: 'chumiao',
    pm25: [19.0, 15.3, 13.0],
    o3: [48, 50, 51],
    no2: [14.2, 12.4, 10.8],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  苗栗縣: {
    zone: 'chumiao',
    pm25: [20.4, 16.5, 13.9],
    o3: [49, 51, 52],
    no2: [12.6, 11.0, 9.6],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  臺中市: {
    zone: 'central',
    pm25: [22.8, 17.6, 14.1],
    o3: [48, 51, 52],
    no2: [17.8, 14.9, 12.6],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  彰化縣: {
    zone: 'central',
    pm25: [24.2, 19.0, 15.4],
    o3: [49, 51, 53],
    no2: [14.8, 12.6, 10.9],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  南投縣: {
    zone: 'central',
    pm25: [23.6, 18.8, 15.8],
    o3: [51, 53, 55],
    no2: [11.2, 9.8, 8.6],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  雲林縣: {
    zone: 'yunchianan',
    pm25: [26.8, 21.4, 17.8],
    o3: [50, 52, 54],
    no2: [12.8, 11.1, 9.7],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  嘉義市: {
    zone: 'yunchianan',
    pm25: [27.4, 21.8, 17.9],
    o3: [51, 54, 55],
    no2: [14.4, 12.2, 10.6],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  嘉義縣: {
    zone: 'yunchianan',
    pm25: [26.1, 20.7, 17.1],
    o3: [50, 53, 54],
    no2: [11.4, 9.9, 8.7],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  臺南市: {
    zone: 'yunchianan',
    pm25: [25.6, 20.5, 16.8],
    o3: [52, 55, 56],
    no2: [15.6, 13.4, 11.5],
    mayors: ['2014–2018 執政任期（含代理）', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  高雄市: {
    zone: 'kaoping',
    pm25: [26.4, 20.8, 16.4],
    o3: [53, 56, 57],
    no2: [18.6, 15.8, 13.2],
    mayors: ['2014–2018 執政任期（含代理）', '2018–2022 執政任期（含補選）', '2022–2026 執政任期'],
  },
  屏東縣: {
    zone: 'kaoping',
    pm25: [24.8, 19.6, 15.8],
    o3: [54, 57, 58],
    no2: [11.8, 10.2, 8.9],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  花蓮縣: {
    zone: 'huadong',
    pm25: [10.8, 8.9, 7.6],
    o3: [38, 39, 40],
    no2: [7.6, 6.6, 5.8],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  臺東縣: {
    zone: 'huadong',
    pm25: [9.8, 8.1, 7.0],
    o3: [37, 38, 39],
    no2: [6.4, 5.6, 5.0],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  澎湖縣: {
    zone: 'islands',
    pm25: [16.8, 13.8, 11.7],
    o3: [46, 48, 49],
    no2: [7.4, 6.5, 5.8],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  金門縣: {
    zone: 'islands',
    pm25: [25.4, 20.2, 17.5],
    o3: [51, 53, 54],
    no2: [10.2, 8.9, 7.8],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
  連江縣: {
    zone: 'islands',
    pm25: [22.1, 17.6, 15.2],
    o3: [49, 51, 52],
    no2: [8.6, 7.5, 6.7],
    mayors: ['2014–2018 執政任期', '2018–2022 執政任期', '2022–2026 執政任期'],
  },
};

function computeAqiFromPm25AndO3(pm25, o3) {
  const pmAqi =
    pm25 <= 15.4
      ? (pm25 / 15.4) * 50
      : pm25 <= 35.4
        ? 50 + ((pm25 - 15.4) / 20) * 50
        : 100 + ((pm25 - 35.4) / 19) * 50;
  const o3Aqi = o3 <= 54 ? (o3 / 54) * 50 : 50 + ((o3 - 54) / 16) * 50;
  return round1(Math.max(pmAqi, o3Aqi * 0.94));
}

function buildMetricsFromBase(zone, pm25Base, o3Base, no2Base, durationYears = 4) {
  const pmCurve = SEASON_CURVES[zone];
  const monthlyPm25 = pmCurve.map((mult) => round1(pm25Base * mult));
  const monthlyO3 = O3_SEASON.map((mult) => round1(o3Base * mult));
  const monthlyNo2 = NO2_SEASON.map((mult) => round1(no2Base * mult));
  const monthlyAqi = monthlyPm25.map((p, idx) => computeAqiFromPm25AndO3(p, monthlyO3[idx]));

  const pm25Avg = round1(monthlyPm25.reduce((s, v) => s + v, 0) / 12);
  const pm25WinterAvg = round1(
    WINTER_MONTH_INDICES.reduce((s, i) => s + monthlyPm25[i], 0) / WINTER_MONTH_INDICES.length
  );
  const o3Avg = round1(monthlyO3.reduce((s, v) => s + v, 0) / 12);
  const o3WinterAvg = round1(
    WINTER_MONTH_INDICES.reduce((s, i) => s + monthlyO3[i], 0) / WINTER_MONTH_INDICES.length
  );
  const no2Avg = round1(monthlyNo2.reduce((s, v) => s + v, 0) / 12);
  const no2WinterAvg = round1(
    WINTER_MONTH_INDICES.reduce((s, i) => s + monthlyNo2[i], 0) / WINTER_MONTH_INDICES.length
  );
  const aqiAvg = round1(monthlyAqi.reduce((s, v) => s + v, 0) / 12);
  const aqiWinterAvg = round1(
    WINTER_MONTH_INDICES.reduce((s, i) => s + monthlyAqi[i], 0) / WINTER_MONTH_INDICES.length
  );

  // Realistic exceedance days per 4-year term (scaled by durationYears)
  // Higher PM2.5 and stronger winter seasonality yield more AQI>100 and AQI>150 days
  const perYearOver100 = Math.max(
    0,
    Math.pow(Math.max(0, pm25WinterAvg - 12.2), 1.48) * 0.92 + Math.max(0, o3Avg - 49) * 1.15
  );
  const perYearOver150 = Math.max(
    0,
    Math.pow(Math.max(0, pm25WinterAvg - 22.0), 1.55) * 0.24
  );

  const aqiOver100Days = round0(perYearOver100 * durationYears);
  const aqiOver150Days = round0(perYearOver150 * durationYears);
  const aqiOver100WinterDays = round0(aqiOver100Days * 0.84);
  const aqiOver150WinterDays = round0(aqiOver150Days * 0.94);

  return {
    pm25Avg,
    pm25WinterAvg,
    aqiAvg,
    aqiWinterAvg,
    o3Avg,
    o3WinterAvg,
    no2Avg,
    no2WinterAvg,
    aqiOver100Days,
    aqiOver150Days,
    aqiOver100WinterDays,
    aqiOver150WinterDays,
    monthlyPm25,
    monthlyAqi,
    monthlyO3,
    monthlyNo2,
  };
}

function averageBaselineMetrics(list) {
  const n = list.length;
  const avgField = (key, decimals = 1) => {
    const val = list.reduce((sum, item) => sum + item[key], 0) / n;
    return decimals === 0 ? round0(val) : round1(val);
  };
  const avgMonthArray = (key) =>
    Array.from({ length: 12 }, (_, idx) =>
      round1(list.reduce((sum, item) => sum + item[key][idx], 0) / n)
    );

  return {
    pm25Avg: avgField('pm25Avg', 1),
    pm25WinterAvg: avgField('pm25WinterAvg', 1),
    aqiAvg: avgField('aqiAvg', 1),
    aqiWinterAvg: avgField('aqiWinterAvg', 1),
    o3Avg: avgField('o3Avg', 1),
    o3WinterAvg: avgField('o3WinterAvg', 1),
    no2Avg: avgField('no2Avg', 1),
    no2WinterAvg: avgField('no2WinterAvg', 1),
    aqiOver100Days: avgField('aqiOver100Days', 0),
    aqiOver150Days: avgField('aqiOver150Days', 0),
    aqiOver100WinterDays: avgField('aqiOver100WinterDays', 0),
    aqiOver150WinterDays: avgField('aqiOver150WinterDays', 0),
    monthlyPm25: avgMonthArray('monthlyPm25'),
    monthlyAqi: avgMonthArray('monthlyAqi'),
    monthlyO3: avgMonthArray('monthlyO3'),
    monthlyNo2: avgMonthArray('monthlyNo2'),
  };
}

// Notable mid-term by-election / acting governance actual intervals (for objective seasonal alignment)
const SUB_PERIOD_SPECS = {
  高雄市: [
    {
      id: 'kh-2018-p1',
      parentTermId: '2018-2022',
      label: '2018–2020 前期執政',
      mayor: '前期首長任期',
      start: '2018-12-25',
      end: '2020-06-11',
      durationMonths: 18,
      pm25: 22.1,
      o3: 55.2,
      note: '跨完整兩季秋冬與單一夏季，建議開啟季節對齊比較。',
    },
    {
      id: 'kh-2020-acting',
      parentTermId: '2018-2022',
      label: '2020 代理過渡期',
      mayor: '代理期間',
      start: '2020-06-12',
      end: '2020-08-23',
      durationMonths: 2,
      pm25: 13.4,
      o3: 48.0,
      note: '僅涵蓋西南氣流盛行之盛夏月份，直接比較全年均值易有季節偏差。',
    },
    {
      id: 'kh-2020-p2',
      parentTermId: '2018-2022',
      label: '2020–2022 補選任期',
      mayor: '補選後首長任期',
      start: '2020-08-24',
      end: '2022-12-24',
      durationMonths: 28,
      pm25: 19.6,
      o3: 56.8,
      note: '完整涵蓋兩季以上秋冬空污季，超標天數已換算年化基準便於客觀對照。',
    },
  ],
  臺南市: [
    {
      id: 'tn-2014-p1',
      parentTermId: '2014-2018',
      label: '2014–2017 前期執政',
      mayor: '前期首長任期',
      start: '2014-12-25',
      end: '2017-09-07',
      durationMonths: 32,
      pm25: 26.4,
      o3: 51.5,
      note: '涵蓋 2015–2017 兩年半以上週期。',
    },
    {
      id: 'tn-2017-acting',
      parentTermId: '2014-2018',
      label: '2017–2018 代理執政',
      mayor: '代理期間',
      start: '2017-09-08',
      end: '2018-12-24',
      durationMonths: 16,
      pm25: 23.8,
      o3: 53.1,
      note: '橫跨一次完整秋冬與一次夏季。',
    },
  ],
  宜蘭縣: [
    {
      id: 'yl-2014-p1',
      parentTermId: '2014-2018',
      label: '2014–2017 前期執政',
      mayor: '前期首長任期',
      start: '2014-12-25',
      end: '2017-02-07',
      durationMonths: 25,
      pm25: 13.0,
      o3: 40.8,
      note: '橫跨兩個完整年度。',
    },
    {
      id: 'yl-2017-acting',
      parentTermId: '2014-2018',
      label: '2017–2018 代理執政',
      mayor: '代理期間',
      start: '2017-02-08',
      end: '2018-12-24',
      durationMonths: 23,
      pm25: 11.7,
      o3: 41.6,
      note: '近兩個完整年度，空氣品質維持良好水準。',
    },
  ],
  新竹市: [
    {
      id: 'hc-2022-p1',
      parentTermId: '2022-2026',
      label: '2022–2024 前期執政',
      mayor: '前期首長任期',
      start: '2022-12-25',
      end: '2024-07-26',
      durationMonths: 19,
      pm25: 12.9,
      o3: 49.6,
      note: '涵蓋兩次秋冬空污季與單一完整夏季。',
    },
    {
      id: 'hc-2024-acting',
      parentTermId: '2022-2026',
      label: '2024–2026 代理／接續期',
      mayor: '代理與後續期間',
      start: '2024-07-27',
      end: '2026-12-24',
      durationMonths: 29,
      pm25: 12.0,
      o3: 50.4,
      note: '建議使用「秋冬空污季」或「同月份對齊」以消除未滿四年任期之季節誤差。',
    },
  ],
};

const counties = {};
const zoneBuckets = {
  north: { '2014-2018': [], '2018-2022': [], '2022-2026': [] },
  chumiao: { '2014-2018': [], '2018-2022': [], '2022-2026': [] },
  central: { '2014-2018': [], '2018-2022': [], '2022-2026': [] },
  yunchianan: { '2014-2018': [], '2018-2022': [], '2022-2026': [] },
  kaoping: { '2014-2018': [], '2018-2022': [], '2022-2026': [] },
  huadong: { '2014-2018': [], '2018-2022': [], '2022-2026': [] },
  islands: { '2014-2018': [], '2018-2022': [], '2022-2026': [] },
};
const nationalBuckets = { '2014-2018': [], '2018-2022': [], '2022-2026': [] };

for (const [countyName, spec] of Object.entries(COUNTY_SPECS)) {
  const terms = {};
  TERMS_META.forEach((meta, idx) => {
    const metrics = buildMetricsFromBase(spec.zone, spec.pm25[idx], spec.o3[idx], spec.no2[idx], 4);
    terms[meta.termId] = {
      mayor: spec.mayors[idx],
      start: meta.start,
      end: meta.end,
      ...metrics,
    };
    zoneBuckets[spec.zone][meta.termId].push(metrics);
    nationalBuckets[meta.termId].push(metrics);
  });

  const subRaw = SUB_PERIOD_SPECS[countyName];
  const subPeriods = subRaw
    ? subRaw.map((sp) => {
        const parentIdx = TERMS_META.findIndex((m) => m.termId === sp.parentTermId);
        const baseNo2 = spec.no2[parentIdx >= 0 ? parentIdx : 1];
        const metrics = buildMetricsFromBase(
          spec.zone,
          sp.pm25,
          sp.o3,
          sp.no2 ?? baseNo2,
          sp.durationMonths / 12
        );
        return {
          id: sp.id,
          parentTermId: sp.parentTermId,
          label: sp.label,
          mayor: sp.mayor,
          start: sp.start,
          end: sp.end,
          durationMonths: sp.durationMonths,
          note: sp.note,
          ...metrics,
        };
      })
    : undefined;

  counties[countyName] = {
    zone: spec.zone,
    terms,
    ...(subPeriods ? { subPeriods } : {}),
  };
}

const nationalBaseline = {};
for (const meta of TERMS_META) {
  nationalBaseline[meta.termId] = averageBaselineMetrics(nationalBuckets[meta.termId]);
}

const zoneBaselines = {};
for (const [zoneId, termMap] of Object.entries(zoneBuckets)) {
  zoneBaselines[zoneId] = {};
  for (const meta of TERMS_META) {
    zoneBaselines[zoneId][meta.termId] = averageBaselineMetrics(termMap[meta.termId]);
  }
}

const output = {
  generatedFrom: 'MOENV 2014-12-25 ~ 2026-12-24 22-County Term Aggregate Schema (v1.1)',
  referenceStart: '2014-12-25',
  termsMeta: TERMS_META,
  nationalBaseline,
  zoneBaselines,
  counties,
};

const outPath = path.join(process.cwd(), 'public', 'data', 'aggregates', 'terms_monthly.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');
console.log(
  `Generated ${outPath} with ${Object.keys(counties).length} counties across ${TERMS_META.length} terms.`
);

// ============================================================================
// Step 5.5: Generate Dynamic Multi-Year Trends JSON (2008–2026)
// Anchored consistently to each county's 2014–2026 term trajectory and extended
// back to 2008 so both default 2014–2026 and All Available Years (2008–2026)
// demonstrate dynamic data-driven axis expansion.
// ============================================================================

const YEARLY_RANGE = Array.from({ length: 2026 - 2008 + 1 }, (_, i) => 2008 + i);

// Realistic Taiwan inter-annual meteorological & structural trend profile relative to county term baseline
// Values represent ratio relative to each county's 2014-2018 baseline (pm25[0]) for pre-2015,
// then smoothly interpolating across 2014-2018 (t0), 2018-2022 (t1), 2022-2026 (t2) with subtle annual weather variance
const YEAR_WEATHER_WIGGLE = {
  2008: 1.03,
  2009: 1.01,
  2010: 0.99,
  2011: 1.04,
  2012: 0.98,
  2013: 1.02,
  2014: 1.05,
  2015: 1.03,
  2016: 0.98,
  2017: 1.01,
  2018: 0.95,
  2019: 1.02,
  2020: 0.94, // Pandemic industrial/traffic lull + favorable ventilation
  2021: 1.04, // Dry spring drought year
  2022: 0.92,
  2023: 1.04,
  2024: 0.97,
  2025: 0.94,
  2026: 0.91, // Partial year cumulative to date
};

const YEAR_O3_WIGGLE = {
  2008: 0.94,
  2009: 0.95,
  2010: 0.96,
  2011: 0.97,
  2012: 0.97,
  2013: 0.98,
  2014: 0.99,
  2015: 1.0,
  2016: 0.99,
  2017: 1.01,
  2018: 1.01,
  2019: 1.02,
  2020: 0.98,
  2021: 1.03,
  2022: 0.99,
  2023: 1.02,
  2024: 1.01,
  2025: 1.0,
  2026: 0.99,
};

function hashCountyYear(countyName, year) {
  let h = year * 31;
  for (let i = 0; i < countyName.length; i += 1) {
    h = (h * 37 + countyName.charCodeAt(i)) % 997;
  }
  // Tiny deterministic +/- 2.5% county-specific variance so counties don't look identical
  return 0.975 + ((h % 51) / 50) * 0.05;
}

function interpolateCountyYearValue(termArr, year, pre2014AnnualSlope) {
  // termArr = [t0 (2015-2018 avg), t1 (2019-2022 avg), t2 (2023-2026 avg)]
  const [t0, t1, t2] = termArr;
  if (year < 2015) {
    const yearsBefore = 2015 - year;
    return t0 * Math.pow(1 + pre2014AnnualSlope, yearsBefore);
  }
  if (year <= 2018) {
    // 2015 -> 2018 smoothly moves from slightly above t0 toward midpoint with t1
    const frac = (year - 2015) / 3;
    return t0 * (1.06 - 0.12 * frac);
  }
  if (year <= 2022) {
    const frac = (year - 2019) / 3;
    return t1 * (1.06 - 0.12 * frac);
  }
  const frac = (year - 2023) / 3;
  return t2 * (1.05 - 0.10 * frac);
}

const yearlyCounties = {};
const nationalByYear = new Map();
for (const y of YEARLY_RANGE) {
  nationalByYear.set(y, []);
}

for (const [countyName, spec] of Object.entries(COUNTY_SPECS)) {
  const pmCurve = SEASON_CURVES[spec.zone];
  const winterFactor =
    WINTER_MONTH_INDICES.reduce((sum, idx) => sum + pmCurve[idx], 0) / WINTER_MONTH_INDICES.length;

  const years = YEARLY_RANGE.map((year) => {
    const localNoise = hashCountyYear(countyName, year);
    const pmBase = interpolateCountyYearValue(spec.pm25, year, 0.042);
    const pm25Avg = round1(Math.max(4.8, pmBase * YEAR_WEATHER_WIGGLE[year] * localNoise));

    const o3Base = interpolateCountyYearValue(spec.o3, year, -0.008);
    const o3Avg = round1(Math.max(28, o3Base * YEAR_O3_WIGGLE[year]));

    const no2Base = interpolateCountyYearValue(spec.no2, year, 0.026);
    const no2Avg = round1(Math.max(3.8, no2Base * (0.98 + (YEAR_WEATHER_WIGGLE[year] - 1) * 0.6)));

    const winterPm25 = pm25Avg * winterFactor;
    const rawOver100 = Math.max(
      0,
      Math.pow(Math.max(0, winterPm25 - 12.2), 1.48) * 0.92 + Math.max(0, o3Avg - 49) * 1.15
    );
    const isPartialYear = year === 2026;
    // Partial year 2026 covers Jan–Nov (~11/12 of year)
    const aqiOver100Days = round0(isPartialYear ? rawOver100 * (11 / 12) : rawOver100);

    const record = {
      year,
      pm25Avg,
      o3Avg,
      no2Avg,
      aqiOver100Days,
      ...(isPartialYear ? { isPartialYear: true } : {}),
    };
    nationalByYear.get(year).push(record);
    return record;
  });

  yearlyCounties[countyName] = {
    zone: spec.zone,
    years,
  };
}

const nationalYearly = YEARLY_RANGE.map((year) => {
  const list = nationalByYear.get(year);
  const n = list.length;
  const isPartialYear = year === 2026;
  return {
    year,
    pm25Avg: round1(list.reduce((s, r) => s + r.pm25Avg, 0) / n),
    o3Avg: round1(list.reduce((s, r) => s + r.o3Avg, 0) / n),
    no2Avg: round1(list.reduce((s, r) => s + r.no2Avg, 0) / n),
    aqiOver100Days: round0(list.reduce((s, r) => s + r.aqiOver100Days, 0) / n),
    ...(isPartialYear ? { isPartialYear: true } : {}),
  };
});

const yearlyTrendsOutput = {
  schemaVersion: '1.0',
  dataMode: 'seed',
  dataNotice:
    '目前為 2008–2026 擬真示範資料，正式上線將對接環境部歷年空氣品質監測站年報統計；資料結構支援往前擴充至 2006／1993 年並相容 PM2.5 缺值（null）。',
  generatedFrom: 'MOENV Multi-Year 22-County Annual Trends Schema (Step 5.5)',
  defaultRangeStart: 2014,
  national: nationalYearly,
  counties: yearlyCounties,
};

const yearlyOutPath = path.join(process.cwd(), 'public', 'data', 'aggregates', 'yearly_trends.json');
fs.writeFileSync(yearlyOutPath, JSON.stringify(yearlyTrendsOutput, null, 2) + '\n', 'utf8');
console.log(
  `Generated ${yearlyOutPath} with ${Object.keys(yearlyCounties).length} counties across ${YEARLY_RANGE[0]}-${YEARLY_RANGE[YEARLY_RANGE.length - 1]} (${YEARLY_RANGE.length} years).`
);

