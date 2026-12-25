import type {
  ActivityKey,
  CitizenMetricMode,
  PaletteMode,
  PollutantReading,
  WorldThemeId,
} from './types';
import { readMetric } from './reading';
import { WORLD_THEMES } from './themes';

/** unknown：判斷所需的測項缺測，不給燈號 */
export type TrafficLight = 'green' | 'yellow' | 'red' | 'unknown';

export interface ActivityAdvice {
  key: ActivityKey;
  title: string;
  light: TrafficLight;
  statusLabel: '適合' | '留意' | '不建議' | '資料不足';
  reason: string;
}

/** 換算所需的測項缺測時，數值為 null、分級為「資料不足」，不以 0 代入 */
export interface CitizenHealthSummary {
  aqhiRaw: number | null;
  aqhi: number | null; // Rounded to 1 decimal place
  aqhiBand: '低風險' | '中風險' | '高風險' | '極高風險' | '資料不足';
  score: number | null; // 0-100 Good Air Score
  scoreBand: '森林清新' | '舒適宜人' | '尚可留意' | '空污警戒' | '資料不足';
  cigsPerDay: number | null; // Berkeley Earth equivalent cigarettes / 24h
  /** 缺測而無法換算分數與 AQHI 的測項，供畫面說明原因 */
  missingLabels: string[];
  activities: Record<ActivityKey, ActivityAdvice>;
  plainConclusion: string;
  plainAction: string;
  plainSummary: string;
}

export interface CitizenMapVisual {
  fill: string;
  valueText: string;
  shortStatus: string;
  levelIndex: number; // 0..5 (used for high-pollution lantern glow etc.)
  ariaText: string;
}

export const CITIZEN_MODE_OPTIONS: {
  id: CitizenMetricMode;
  label: string;
  shortLabel: string;
  subtitle: string;
}[] = [
  {
    id: 'score',
    label: '好空氣分數',
    shortLabel: '好空氣分數',
    subtitle: '0–100 分綜合分數，60 分及格、越高越清新。',
  },
  {
    id: 'aqhi',
    label: '健康風險 AQHI',
    shortLabel: '健康風險 AQHI',
    subtitle: '加拿大 1–10+ 多污染物健康風險模型。',
  },
  {
    id: 'cigs',
    label: '等效吸菸支數',
    shortLabel: '等效吸菸支數',
    subtitle: '每 22 µg/m³ PM2.5 約當每日吸 1 支菸。',
  },
  {
    id: 'activity',
    label: '生活行動地圖',
    shortLabel: '生活行動地圖',
    subtitle: '以綠、黃、紅三燈號標示戶外適宜度。',
  },
];

export const ACTIVITY_META: {
  key: ActivityKey;
  label: string;
  shortLabel: string;
  ruleHint: string;
}[] = [
  {
    key: 'jogging',
    label: '戶外慢跑',
    shortLabel: '慢跑',
    ruleHint: '綜合 AQHI 與臭氧',
  },
  {
    key: 'ventilation',
    label: '開窗通風',
    shortLabel: '開窗',
    ruleHint: '綜合 PM2.5 與 AQHI',
  },
  {
    key: 'sensitive',
    label: '孩童與過敏族',
    shortLabel: '孩童／過敏',
    ruleHint: '採嚴格 AQHI 門檻',
  },
  {
    key: 'laundry',
    label: '戶外曬衣',
    shortLabel: '曬衣',
    ruleHint: '綜合 PM2.5 與落塵',
  },
];

function round1(val: number): number {
  return Math.round((val + Number.EPSILON) * 10) / 10;
}

/**
 * Canadian Official Air Quality Health Index (AQHI) multi-pollutant risk formula:
 * AQHI = (1000 / 10.4) * [ (exp(0.000537 * O3) - 1) + (exp(0.000871 * NO2) - 1) + (exp(0.000487 * PM2.5) - 1) ]
 *
 * Units: O3 (ppb), NO2 (ppb), PM2.5 (µg/m³).
 */
export function calculateRawAQHI(reading: Pick<PollutantReading, 'pm25' | 'o3' | 'no2'>): number {
  const o3 = Math.max(0, reading.o3);
  const no2 = Math.max(0, reading.no2);
  const pm25 = Math.max(0, reading.pm25);

  const excessRisk =
    (Math.exp(0.000537 * o3) - 1) +
    (Math.exp(0.000871 * no2) - 1) +
    (Math.exp(0.000487 * pm25) - 1);

  return (1000 / 10.4) * excessRisk;
}

export function calculateAQHI(reading: Pick<PollutantReading, 'pm25' | 'o3' | 'no2'>): number {
  return round1(calculateRawAQHI(reading));
}

const AQHI_INPUTS = [
  ['pm25', 'PM2.5'],
  ['o3', '臭氧'],
  ['no2', '二氧化氮'],
] as const;

/** 由監測讀數計算 AQHI；三項測項任一缺測即為 null */
export function calculateReadingAQHI(reading: PollutantReading | null | undefined): number | null {
  const pm25 = readMetric(reading, 'pm25');
  const o3 = readMetric(reading, 'o3');
  const no2 = readMetric(reading, 'no2');
  return pm25 === null || o3 === null || no2 === null
    ? null
    : calculateAQHI({ pm25, o3, no2 });
}

export function getAqhiRiskBand(aqhi: number): '低風險' | '中風險' | '高風險' | '極高風險' {
  if (aqhi < 3.5) return '低風險';
  if (aqhi < 6.5) return '中風險';
  if (aqhi < 9.5) return '高風險';
  return '極高風險';
}

/**
 * Good Air Score (0–100, higher is fresher, 60 = passing mark):
 * Score = clamp(round(108 - AQHI * 8.2), 0, 100)
 */
export function calculateGoodAirScore(aqhi: number): number {
  const raw = Math.round(108 - aqhi * 8.2);
  return Math.max(0, Math.min(100, raw));
}

export function getGoodAirScoreBand(
  score: number
): '森林清新' | '舒適宜人' | '尚可留意' | '空污警戒' {
  if (score >= 90) return '森林清新';
  if (score >= 70) return '舒適宜人';
  if (score >= 60) return '尚可留意';
  return '空污警戒';
}

/**
 * Berkeley Earth epidemiological pop-science equivalent cigarettes per 24h exposure:
 * cigsPerDay = round(PM2.5 / 22, 1)
 */
export function calculateEquivalentCigarettes(pm25: number): number {
  return round1(Math.max(0, pm25) / 22);
}

/**
 * Cumulative annual equivalent cigarettes for multi-year term perspective.
 */
export function calculateAnnualCigarettes(pm25Avg: number): number {
  return Math.round((Math.max(0, pm25Avg) / 22) * 365);
}

/**
 * 依既有門檻判斷四項生活行動燈號。
 * 所需測項缺測時不給燈號；但現有測項已超過「不建議」門檻時，仍如實給紅燈。
 */
export function evaluateActivities(
  reading: Pick<PollutantReading, 'pm25' | 'pm10' | 'o3' | 'no2' | 'missing'>
): Record<ActivityKey, ActivityAdvice> {
  const full = reading as PollutantReading;
  const known = evaluateKnownActivities(reading);
  const pm25 = readMetric(full, 'pm25');
  const pm10 = readMetric(full, 'pm10');
  const o3 = readMetric(full, 'o3');
  const hasAqhi = calculateReadingAQHI(full) !== null;

  const resolve = (
    advice: ActivityAdvice,
    complete: boolean,
    alreadyRed: boolean
  ): ActivityAdvice =>
    complete || alreadyRed
      ? advice
      : { ...advice, light: 'unknown', statusLabel: '資料不足', reason: '測站缺測，暫不判斷' };

  return {
    jogging: resolve(known.jogging, hasAqhi, o3 !== null && o3 > 85),
    ventilation: resolve(known.ventilation, hasAqhi, pm25 !== null && pm25 > 35),
    sensitive: resolve(known.sensitive, hasAqhi, false),
    laundry: resolve(
      known.laundry,
      pm25 !== null && pm10 !== null,
      (pm25 !== null && pm25 > 45) || (pm10 !== null && pm10 > 110)
    ),
  };
}

/** 僅套用門檻，不檢查缺測；呼叫端須先排除缺測的判斷 */
function evaluateKnownActivities(
  reading: Pick<PollutantReading, 'pm25' | 'pm10' | 'o3' | 'no2'>
): Record<ActivityKey, ActivityAdvice> {
  const aqhi = calculateAQHI(reading);
  const { pm25, pm10, o3 } = reading;

  // 1. 戶外慢跑: AQHI <= 4 && O3 <= 65 -> green; AQHI <= 6.5 && O3 <= 85 -> yellow; else red
  let jogging: ActivityAdvice;
  if (aqhi <= 4 && o3 <= 65) {
    jogging = {
      key: 'jogging',
      title: '戶外慢跑',
      light: 'green',
      statusLabel: '適合',
      reason: '適合戶外有氧',
    };
  } else if (aqhi <= 6.5 && o3 <= 85) {
    jogging = {
      key: 'jogging',
      title: '戶外慢跑',
      light: 'yellow',
      statusLabel: '留意',
      reason: o3 > 65 ? '放慢配速或傍晚跑' : '縮短高強度運動',
    };
  } else {
    jogging = {
      key: 'jogging',
      title: '戶外慢跑',
      light: 'red',
      statusLabel: '不建議',
      reason: o3 > 85 ? '臭氧偏高改室內' : '改室內運動',
    };
  }

  // 2. 開窗通風: PM2.5 <= 20 && AQHI <= 4.5 -> green; PM2.5 <= 35 && AQHI <= 6.5 -> yellow; else red
  let ventilation: ActivityAdvice;
  if (pm25 <= 20 && aqhi <= 4.5) {
    ventilation = {
      key: 'ventilation',
      title: '開窗通風',
      light: 'green',
      statusLabel: '適合',
      reason: '適合開窗自然對流',
    };
  } else if (pm25 <= 35 && aqhi <= 6.5) {
    ventilation = {
      key: 'ventilation',
      title: '開窗通風',
      light: 'yellow',
      statusLabel: '留意',
      reason: '短時開窗換氣',
    };
  } else {
    ventilation = {
      key: 'ventilation',
      title: '開窗通風',
      light: 'red',
      statusLabel: '不建議',
      reason: '關窗開清淨機',
    };
  }

  // 3. 孩童與過敏族: AQHI <= 3.5 -> green; AQHI <= 5.5 -> yellow; else red
  let sensitive: ActivityAdvice;
  if (aqhi <= 3.5) {
    sensitive = {
      key: 'sensitive',
      title: '孩童與過敏族',
      light: 'green',
      statusLabel: '適合',
      reason: '安心戶外活動',
    };
  } else if (aqhi <= 5.5) {
    sensitive = {
      key: 'sensitive',
      title: '孩童與過敏族',
      light: 'yellow',
      statusLabel: '留意',
      reason: '外出備妥口罩',
    };
  } else {
    sensitive = {
      key: 'sensitive',
      title: '孩童與過敏族',
      light: 'red',
      statusLabel: '不建議',
      reason: '減少外出戴口罩',
    };
  }

  // 4. 戶外曬衣: PM2.5 <= 25 && PM10 <= 65 -> green; PM2.5 <= 45 && PM10 <= 110 -> yellow; else red
  let laundry: ActivityAdvice;
  if (pm25 <= 25 && pm10 <= 65) {
    laundry = {
      key: 'laundry',
      title: '戶外曬衣',
      light: 'green',
      statusLabel: '適合',
      reason: '清爽適合曬衣',
    };
  } else if (pm25 <= 45 && pm10 <= 110) {
    laundry = {
      key: 'laundry',
      title: '戶外曬衣',
      light: 'yellow',
      statusLabel: '留意',
      reason: '收衣輕拍落塵',
    };
  } else {
    laundry = {
      key: 'laundry',
      title: '戶外曬衣',
      light: 'red',
      statusLabel: '不建議',
      reason: '建議室內除濕',
    };
  }

  return { jogging, ventilation, sensitive, laundry };
}

function listMissingAqhiInputs(reading: PollutantReading): string[] {
  return AQHI_INPUTS.filter(([key]) => readMetric(reading, key) === null).map(
    ([, label]) => label
  );
}

/**
 * 依 ADHD／閱讀障礙友善原則產出「結論先行：15 字內行動建議」。
 */
export function buildPlainLanguageParts(
  reading: PollutantReading,
): { plainConclusion: string; plainAction: string } {
  const aqhi = calculateReadingAQHI(reading);
  if (aqhi === null) {
    return {
      plainConclusion: '資料不足',
      plainAction: `${listMissingAqhiInputs(reading).join('、')}缺測，暫不給建議。`,
    };
  }
  const score = calculateGoodAirScore(aqhi);
  const ws = readMetric(reading, 'ws');

  if (score >= 90) {
    return {
      plainConclusion: '森林清新',
      plainAction: '微風舒爽，把握好天氣外出散步。',
    };
  }
  if (score >= 70) {
    if (reading.o3 >= 60) {
      return {
        plainConclusion: '舒適宜人',
        plainAction: '午後臭氧略升，慢跑避開正午。',
      };
    }
    return {
      plainConclusion: '舒適宜人',
      plainAction: '空氣平穩，開窗通勤皆合適。',
    };
  }
  if (score >= 60) {
    if (reading.o3 >= 68) {
      return {
        plainConclusion: '尚可留意',
        plainAction: '午後臭氧偏高，劇烈運動放緩。',
      };
    }
    if (ws !== null && ws <= 2.2) {
      return {
        plainConclusion: '尚可留意',
        plainAction: '擴散偏慢，敏感族外出帶口罩。',
      };
    }
    return {
      plainConclusion: '尚可留意',
      plainAction: '日常無礙，過敏族請留意防護。',
    };
  }

  // Score <= 59 (空污警戒)
  if (reading.o3 >= 80 && reading.pm25 < 35) {
    return {
      plainConclusion: '空污警戒',
      plainAction: '臭氧偏高，暫停慢跑改傍晚出門。',
    };
  }
  if (ws !== null && ws <= 2.2) {
    return {
      plainConclusion: '空污警戒',
      plainAction: '污染累積，關窗開清淨機戴口罩。',
    };
  }
  return {
    plainConclusion: '空污警戒',
    plainAction: '微粒偏高，外出戴口罩少久留。',
  };
}

/**
 * 產出單句精簡白話摘要（供螢幕報讀、氣泡卡與既有測試共用）。
 */
export function generatePlainLanguageSummary(
  countyName: string,
  reading: PollutantReading
): string {
  const { plainConclusion, plainAction } = buildPlainLanguageParts(reading);
  return `${countyName}${plainConclusion}：${plainAction}`;
}

export function buildCitizenHealthSummary(
  countyName: string,
  reading: PollutantReading
): CitizenHealthSummary {
  const aqhi = calculateReadingAQHI(reading);
  const aqhiRaw = aqhi === null ? null : calculateRawAQHI(reading);
  const aqhiBand = aqhi === null ? '資料不足' : getAqhiRiskBand(aqhi);
  const score = aqhi === null ? null : calculateGoodAirScore(aqhi);
  const scoreBand = score === null ? '資料不足' : getGoodAirScoreBand(score);
  const pm25 = readMetric(reading, 'pm25');
  const cigsPerDay = pm25 === null ? null : calculateEquivalentCigarettes(pm25);
  const activities = evaluateActivities(reading);
  const { plainConclusion, plainAction } = buildPlainLanguageParts(reading);
  const plainSummary = `${countyName}${plainConclusion}：${plainAction}`;

  return {
    aqhiRaw,
    aqhi,
    aqhiBand,
    score,
    scoreBand,
    cigsPerDay,
    missingLabels: listMissingAqhiInputs(reading),
    activities,
    plainConclusion,
    plainAction,
    plainSummary,
  };
}

// Watercolor & Official palettes for 6-tier citizen scores & 3-tier activity traffic lights
const WATERCOLOR_6 = ['#5E9E6E', '#7FB685', '#E9C86B', '#E38B4F', '#C95A49', '#8E5A82'];
const OFFICIAL_6 = ['#00C853', '#00E800', '#FFFF00', '#FF7E00', '#FF0000', '#8F3F97'];

export const TRAFFIC_LIGHT_COLORS: Record<
  TrafficLight,
  { watercolor: string; official: string; badgeBg: string; badgeText: string; border: string }
> = {
  green: {
    watercolor: '#7FB685',
    official: '#00C853',
    badgeBg: '#E6F4E8',
    badgeText: '#1F5633',
    border: '#7FB685',
  },
  yellow: {
    watercolor: '#E9C86B',
    official: '#FFD600',
    badgeBg: '#FBF3D6',
    badgeText: '#714D08',
    border: '#D8B14C',
  },
  red: {
    watercolor: '#C95A49',
    official: '#EF4444',
    badgeBg: '#FBE8E4',
    badgeText: '#8C2518',
    border: '#C95A49',
  },
  unknown: {
    watercolor: '#A3988A',
    official: '#D9D9D9',
    badgeBg: '#ECE6DA',
    badgeText: '#4A3F35',
    border: '#B7AB99',
  },
};

export function getGoodAirScoreColor(
  score: number,
  palette: PaletteMode,
  worldTheme: WorldThemeId = 'papercraft'
): {
  fill: string;
  levelIndex: number;
} {
  const scale =
    palette === 'watercolor' ? WORLD_THEMES[worldTheme].citizenScoreScale : OFFICIAL_6;
  if (score >= 90) return { fill: scale[0], levelIndex: 0 };
  if (score >= 70) return { fill: scale[1], levelIndex: 0 };
  if (score >= 60) return { fill: scale[2], levelIndex: 1 };
  if (score >= 45) return { fill: scale[3], levelIndex: 2 };
  if (score >= 30) return { fill: scale[4], levelIndex: 3 };
  return { fill: scale[5], levelIndex: 4 };
}

/**
 * Resolves county fill color, short stamp value, and accessible description for WatercolorMap
 * when displaying any of the 4 Citizen Air Journal modes.
 */
export function getCitizenMapVisual(
  countyName: string,
  reading: PollutantReading | undefined,
  citizenMode: CitizenMetricMode,
  activityKey: ActivityKey,
  palette: PaletteMode,
  worldTheme: WorldThemeId = 'papercraft'
): CitizenMapVisual {
  const themeSpec = WORLD_THEMES[worldTheme];
  if (!reading) {
    return {
      fill: themeSpec.noDataFill,
      valueText: '—',
      shortStatus: '無資料',
      levelIndex: -1,
      ariaText: `${countyName} 暫無資料`,
    };
  }

  const { aqhi, score, cigsPerDay: cigs, activities } = buildCitizenHealthSummary(
    countyName,
    reading
  );
  const insufficient: CitizenMapVisual = {
    fill: themeSpec.noDataFill,
    valueText: '—',
    shortStatus: '資料不足',
    levelIndex: -1,
    ariaText: `${countyName} 測站缺測，資料不足`,
  };
  const scale = palette === 'watercolor' ? themeSpec.citizenScoreScale : OFFICIAL_6;

  if (citizenMode === 'score') {
    if (score === null) return insufficient;
    const { fill, levelIndex } = getGoodAirScoreColor(score, palette, worldTheme);
    const band = getGoodAirScoreBand(score);
    return {
      fill,
      valueText: `${score}分`,
      shortStatus: band,
      levelIndex,
      ariaText: `${countyName} 好空氣分數 ${score} 分 (${band})`,
    };
  }

  if (citizenMode === 'aqhi') {
    if (aqhi === null) return insufficient;
    const band = getAqhiRiskBand(aqhi);
    let idx = 0;
    if (aqhi <= 2.5) idx = 0;
    else if (aqhi < 3.5) idx = 1;
    else if (aqhi < 5.5) idx = 2;
    else if (aqhi < 6.5) idx = 3;
    else if (aqhi < 9.5) idx = 4;
    else idx = 5;

    return {
      fill: scale[idx],
      valueText: `${aqhi.toFixed(1)}`,
      shortStatus: band,
      levelIndex: idx >= 4 ? 3 : idx >= 2 ? 2 : 0,
      ariaText: `${countyName} 健康風險 AQHI ${aqhi.toFixed(1)} (${band})`,
    };
  }

  if (citizenMode === 'cigs') {
    if (cigs === null) return insufficient;
    let idx = 0;
    let status = '極低負擔';
    if (cigs <= 0.5) {
      idx = 0;
      status = '極低負擔';
    } else if (cigs <= 1.0) {
      idx = 1;
      status = '輕微暴露';
    } else if (cigs <= 1.8) {
      idx = 2;
      status = '中度暴露';
    } else if (cigs <= 2.6) {
      idx = 3;
      status = '偏高暴露';
    } else if (cigs <= 3.8) {
      idx = 4;
      status = '高暴露警戒';
    } else {
      idx = 5;
      status = '極高暴露';
    }
    return {
      fill: scale[idx],
      valueText: `${cigs.toFixed(1)}支`,
      shortStatus: status,
      levelIndex: idx >= 4 ? 3 : idx >= 2 ? 2 : 0,
      ariaText: `${countyName} 等效吸菸 ${cigs.toFixed(1)} 支/日 (${status})`,
    };
  }

  // Activity map (Green / Yellow / Red；缺測時沿用無資料底色)
  const advice = activities[activityKey];
  if (advice.light === 'unknown') return insufficient;
  const colorSet = TRAFFIC_LIGHT_COLORS[advice.light];
  return {
    fill:
      palette === 'watercolor'
        ? themeSpec.trafficLightFills[advice.light]
        : colorSet.official,
    valueText: advice.statusLabel,
    shortStatus: advice.statusLabel,
    levelIndex: advice.light === 'red' ? 3 : advice.light === 'yellow' ? 1 : 0,
    ariaText: `${countyName} ${advice.title}：${advice.statusLabel}`,
  };
}

/** 地圖底部摘要條的一行健康摘要；缺測時說明缺了哪些測項 */
export function formatHealthHudText(health: CitizenHealthSummary): string {
  if (health.score === null) {
    const cigs = health.cigsPerDay === null ? '' : `・≈ ${health.cigsPerDay.toFixed(1)} 支菸/日`;
    return `資料不足（${health.missingLabels.join('、')}缺測）${cigs}`;
  }
  return `好空氣 ${health.score} 分・AQHI ${formatOneDecimal(health.aqhi)}・≈ ${formatOneDecimal(health.cigsPerDay)} 支菸/日`;
}

export function formatOneDecimal(value: number | null): string {
  return value === null ? '—' : value.toFixed(1);
}
