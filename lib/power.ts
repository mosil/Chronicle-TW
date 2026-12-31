import type { WorldThemeId } from './types';
import { normalizeCountyName } from './air-quality';
import type {
  PowerDailyPlantAggregate,
  PowerHistoryFuelKey,
  PowerHistoryIndexFile,
  PowerMonthlyDailyAggregateFile,
  PowerPlantHourReading,
} from './power-history';

export type {
  PowerDailyPlantAggregate,
  PowerHistoryFuelKey,
  PowerHistoryIndexFile,
  PowerMonthlyDailyAggregateFile,
  PowerPlantHourReading,
};

export type PowerEnergyCategory =
  | 'gas'
  | 'coal'
  | 'solar'
  | 'wind'
  | 'hydro_pumped'
  | 'nuclear'
  | 'cogen'
  | 'storage';

export type PowerSubTab = 'live' | 'transition' | 'chronicle' | 'history';
export type PowerReserveStatus = 'green' | 'yellow' | 'orange' | 'red';
/**
 * 備轉容量率的來源：
 * - forecast_peak：台電公布的「今日預估尖峰備轉容量率」，不是該時段的即時值
 * - current：台電公布的即時備轉容量率
 * - estimated：台電資料缺值，由裝置容量與負載推估
 * - unavailable：無法推估，數值不得顯示
 */
export type ReserveMarginSource = 'forecast_peak' | 'current' | 'estimated' | 'unavailable';
export type FacilityStatus = 'operating' | 'standby' | 'decommissioned' | 'ramping';
export type PumpedHydroMode = 'charging' | 'discharging' | 'standby';

export interface PowerEnergySlice {
  id: PowerEnergyCategory;
  label: string;
  mw: number;
  pct: number;
  note: string;
}

export interface PowerFacility {
  id: string;
  name: string;
  shortName: string;
  category: PowerEnergyCategory;
  county: string;
  status: FacilityStatus;
  capacityMW: number;
  currentMW: number;
  loadPct: number;
  lon: number;
  lat: number;
  note: string;
  airLinkCounty?: string;
}

export interface PowerLiveFile {
  schemaVersion: string;
  dataMode: 'seed' | 'live';
  lastUpdated: string;
  fetchedAt?: string | null;
  sourceUpdatedAt?: string | null;
  sourceAttribution: string;
  dataNotice: string;
  totalGenerationMW: number;
  totalLoadMW: number;
  reserveMarginPct: number;
  /** 舊資料沒有此欄位 */
  reserveMarginSource?: ReserveMarginSource;
  reserveStatus: PowerReserveStatus;
  /** 舊資料沒有此欄位 */
  pumpedMode?: PumpedHydroMode;
  energyMix: PowerEnergySlice[];
  facilities: PowerFacility[];
}

export interface PowerHourlyRecord {
  hour: string; // "00".."23"
  totalLoadMW: number;
  reserveMarginPct: number;
  /** 舊資料沒有此欄位 */
  reserveMarginSource?: ReserveMarginSource;
  gasMW: number;
  coalMW: number;
  solarMW: number;
  windMW: number;
  hydroPumpedMW: number;
  nuclearMW: number;
  cogenMW: number;
  storageMW: number;
  pumpedMode: PumpedHydroMode;
  /** 選填：當小時全臺裝置容量合計（MW），舊日檔沒有此欄位 */
  totalInstalledMW?: number;
  /** 選填：各直讀電廠當小時依燃料拆分之實測出力，舊日檔沒有此欄位 */
  plants?: Record<string, PowerPlantHourReading>;
}

export interface PowerDailyFile {
  schemaVersion: string;
  dataMode: 'seed' | 'live';
  date: string;
  scenarioTitle: string;
  scenarioNote: string;
  hours: PowerHourlyRecord[];
}

export interface PowerHistoryYearRecord {
  year: number;
  nuclearPct: number;
  coalPct: number;
  gasPct: number;
  renewablePct: number;
  otherPct: number;
  carbonFactorKgPerKwh: number;
  totalRenewableMW: number;
  isPartialYear?: boolean;
}

export interface CountyRenewableRecord {
  solarMW: number;
  windMW: number;
  hydroMW: number;
  totalMW: number;
  dominantSource: '太陽能' | '風力' | '水力';
}

export interface PowerUnitEvent {
  id: string;
  year: number;
  date: string;
  plantName: string;
  unitLabel: string;
  county: string;
  energyType: PowerEnergyCategory;
  eventType: 'commission' | 'decommission';
  capacityDeltaMW: number;
  title: string;
  detail: string;
  airCounty?: string;
}

export interface PowerHistoryMixFile {
  schemaVersion: string;
  dataMode: 'seed' | 'live';
  sourceAttribution: string;
  dataNotice: string;
  years: PowerHistoryYearRecord[];
  countyRenewables2014: Record<string, CountyRenewableRecord>;
  countyRenewables2026: Record<string, CountyRenewableRecord>;
  unitEvents: PowerUnitEvent[];
}

export interface EnergyStyleMeta {
  id: PowerEnergyCategory;
  label: string;
  castleLabel: string;
  storybookLabel: string;
  wuxiaLabel: string;
  xianxiaLabel: string;
  papercraftColor: string;
  castleColor: string;
  storybookColor: string;
  wuxiaColor: string;
  xianxiaColor: string;
  shortTag: string;
}

export const POWER_ENERGY_META: Record<PowerEnergyCategory, EnergyStyleMeta> = {
  gas: {
    id: 'gas',
    label: '燃氣',
    castleLabel: '幽藍魔力塔',
    storybookLabel: '霧藍蒸氣工坊',
    wuxiaLabel: '花青丹氣爐',
    xianxiaLabel: '青銅靈氣丹爐',
    papercraftColor: '#2B6E9E',
    castleColor: '#38BDF8',
    storybookColor: '#5B8EA8',
    wuxiaColor: '#5B7B8C',
    xianxiaColor: '#4FA8B8',
    shortTag: '燃氣',
  },
  coal: {
    id: 'coal',
    label: '燃煤',
    castleLabel: '赤晶熔爐',
    storybookLabel: '暖木煙囪工坊',
    wuxiaLabel: '江湖鑄劍打鐵坊',
    xianxiaLabel: '青銅煉丹八卦爐',
    papercraftColor: '#6E473B',
    castleColor: '#E07A5F',
    storybookColor: '#9C6D58',
    wuxiaColor: '#4A5357',
    xianxiaColor: '#C9825B',
    shortTag: '燃煤',
  },
  solar: {
    id: 'solar',
    label: '太陽能',
    castleLabel: '日輪光陣',
    storybookLabel: '向日葵小屋',
    wuxiaLabel: '曦光觀日臺',
    xianxiaLabel: '聚靈金陣',
    papercraftColor: '#D69E2E',
    castleColor: '#FACC15',
    storybookColor: '#E8B349',
    wuxiaColor: '#B58938',
    xianxiaColor: '#F2C96B',
    shortTag: '光電',
  },
  wind: {
    id: 'wind',
    label: '風力',
    castleLabel: '風靈魔導風車',
    storybookLabel: '草原小風車',
    wuxiaLabel: '古風風帆風車',
    xianxiaLabel: '碧玉風靈轉輪',
    papercraftColor: '#2E7D6B',
    castleColor: '#34D399',
    storybookColor: '#5B9880',
    wuxiaColor: '#4D7A6E',
    xianxiaColor: '#47B89B',
    shortTag: '風電',
  },
  hydro_pumped: {
    id: 'hydro_pumped',
    label: '水力與抽蓄',
    castleLabel: '深潭水靈壩',
    storybookLabel: '山溪水車小屋',
    wuxiaLabel: '山澗古風水車',
    xianxiaLabel: '靈泉瀑布仙塔',
    papercraftColor: '#4B86B4',
    castleColor: '#60A5FA',
    storybookColor: '#6B9FC0',
    wuxiaColor: '#486F82',
    xianxiaColor: '#5CB3C8',
    shortTag: '水力',
  },
  cogen: {
    id: 'cogen',
    label: '汽電共生',
    castleLabel: '工坊餘燼爐',
    storybookLabel: '暖爐小工坊',
    wuxiaLabel: '坊市鍛爐窯',
    xianxiaLabel: '宗門餘火爐',
    papercraftColor: '#9C6B3B',
    castleColor: '#F59E0B',
    storybookColor: '#C48A5A',
    wuxiaColor: '#8C6643',
    xianxiaColor: '#D8A158',
    shortTag: '汽電',
  },
  storage: {
    id: 'storage',
    label: '儲能系統',
    castleLabel: '深淵蓄能水晶',
    storybookLabel: '微光儲能燈塔',
    wuxiaLabel: '青綠蓄能寶塔',
    xianxiaLabel: '玄玉蓄靈仙塔',
    papercraftColor: '#4D8B68',
    castleColor: '#2DD4BF',
    storybookColor: '#6FA388',
    wuxiaColor: '#3E6B60',
    xianxiaColor: '#39C4A4',
    shortTag: '儲能',
  },
  nuclear: {
    id: 'nuclear',
    label: '核能',
    castleLabel: '封印核心塔',
    storybookLabel: '靜置鐘塔小屋',
    wuxiaLabel: '封印石閣塔',
    xianxiaLabel: '封印太極石塔',
    papercraftColor: '#7C4D7E',
    castleColor: '#C084FC',
    storybookColor: '#967B9B',
    wuxiaColor: '#6E5B69',
    xianxiaColor: '#9E7CD6',
    shortTag: '核能',
  },
};

export interface ReserveLightMeta {
  status: PowerReserveStatus;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  dotColor: string;
}

/**
 * 依據台電備轉容量率標準回傳供電燈號與白話說明
 * >= 10% 綠燈充裕 | 6%–9.9% 黃燈吃緊 | 3%–5.9% 橘燈警戒 | < 3% 紅燈限電警戒
 */
export function getReserveLightMeta(reserveMarginPct: number): ReserveLightMeta {
  if (reserveMarginPct >= 10) {
    return {
      status: 'green',
      label: '綠燈・供電充裕',
      shortLabel: '供電充裕',
      description: '備轉容量率達 10% 以上，全臺電力系統餘裕充足、運轉穩定。',
      badgeClass:
        'border-[#2E7D5A]/55 bg-[#E6F4EC] text-[#1D593D] castle:border-[#34D399]/60 castle:bg-[#123326] castle:text-[#84E6BD] storybook:border-[#6F8E78] storybook:bg-[#E7F1E9] storybook:text-[#2A4D38] wuxia:border-[#4D7A6E] wuxia:bg-[#E6EFEA] wuxia:text-[#1F473E] xianxia:border-[#47B89B]/70 xianxia:bg-[#10332D] xianxia:text-[#8CEAD0]',
      dotColor: '#22C55E',
    };
  }
  if (reserveMarginPct >= 6) {
    return {
      status: 'yellow',
      label: '黃燈・供電吃緊',
      shortLabel: '供電吃緊',
      description: '備轉容量率介於 6%–10%，傍晚或尖峰時段仰賴燃氣、抽蓄水力與儲能密切補位。',
      badgeClass:
        'border-[#C48C27]/60 bg-[#FEF5DF] text-[#7A510E] castle:border-[#FACC15]/60 castle:bg-[#332710] castle:text-[#FDE68A] storybook:border-[#D9A648] storybook:bg-[#FBF2DC] storybook:text-[#6B4812] wuxia:border-[#A98A47] wuxia:bg-[#F5EEDB] wuxia:text-[#614815] xianxia:border-[#D8B872]/70 xianxia:bg-[#352B14] xianxia:text-[#F7DC88]',
      dotColor: '#EAB308',
    };
  }
  if (reserveMarginPct >= 3) {
    return {
      status: 'orange',
      label: '橘燈・供電警戒',
      shortLabel: '供電警戒',
      description: '備轉容量率偏低（3%–6%），系統餘裕有限，需啟動需量反應與備用機組支援。',
      badgeClass:
        'border-[#C25E28]/60 bg-[#FDECE2] text-[#8C370E] castle:border-[#FB923C]/65 castle:bg-[#3B1E12] castle:text-[#FDBA74] storybook:border-[#E06B53] storybook:bg-[#FCEBE3] storybook:text-[#8C3020] wuxia:border-[#B83B2E] wuxia:bg-[#F9E8E2] wuxia:text-[#8E261C] xianxia:border-[#DF8A4A]/70 xianxia:bg-[#3A2214] xianxia:text-[#FFD0A6]',
      dotColor: '#F97316',
    };
  }
  return {
    status: 'red',
    label: '紅燈・限電警戒',
    shortLabel: '限電警戒',
    description: '備轉容量率低於 3%，電網處於高風險狀態，可能需要實施分區供電調度。',
    badgeClass:
      'border-[#B91C1C]/65 bg-[#FEE2E2] text-[#7F1D1D] castle:border-[#F87171]/70 castle:bg-[#3D1418] castle:text-[#FCA5A5] storybook:border-[#D45742] storybook:bg-[#FCE6E2] storybook:text-[#862319] wuxia:border-[#B83B2E] wuxia:bg-[#F9E5E3] wuxia:text-[#8E261C] xianxia:border-[#CC4B52]/75 xianxia:bg-[#3B1822] xianxia:text-[#FFA6AC]',
    dotColor: '#EF4444',
  };
}

export interface ReserveBadge {
  /** null 時不給燈號顏色（推估值或沒有資料） */
  light: ReserveLightMeta | null;
  label: string;
  valueText: string | null;
  /** 說明數值從何而來 */
  sourceNote: string;
}

/**
 * 供電燈號的顯示內容。只有台電公布的數值才給燈號；
 * 推估值只列數字，示範資料的燈號另加「示範」字樣。
 */
export function describeReserveBadge(
  hourRec: Pick<PowerHourlyRecord, 'reserveMarginPct' | 'reserveMarginSource'>,
  dataMode: 'seed' | 'live'
): ReserveBadge {
  const valueText = `${hourRec.reserveMarginPct.toFixed(1)}%`;
  const light = getReserveLightMeta(hourRec.reserveMarginPct);
  if (dataMode === 'seed') {
    return {
      light,
      label: `示範・${light.label}`,
      valueText,
      sourceNote: '示範資料，不是實際供電狀況。',
    };
  }
  switch (hourRec.reserveMarginSource) {
    case 'unavailable':
      return {
        light: null,
        label: '供電燈號暫無資料',
        valueText: null,
        sourceNote: '台電沒有提供備轉容量率，也無法推估。',
      };
    case 'estimated':
      return {
        light: null,
        label: '推估備轉',
        valueText: `約 ${valueText}`,
        sourceNote: '台電沒有提供備轉容量率，這是依裝置容量推估的數字，不給燈號。',
      };
    case 'current':
      return { light, label: light.label, valueText, sourceNote: '台電公布的即時備轉容量率。' };
    case 'forecast_peak':
      return {
        light,
        label: light.label,
        valueText,
        sourceNote: '台電預估的今日尖峰備轉容量率，不是這個時段的即時值。',
      };
    default:
      return {
        light,
        label: light.label,
        valueText,
        sourceNote: '備轉容量率；這個時段沒有記錄數值來源。',
      };
  }
}

/**
 * 逐時檔讀不到時，以最新一筆即時資料組成只有一個時段的日檔，不混用示範日。
 */
export function buildDailyFromLive(live: PowerLiveFile): PowerDailyFile {
  const mw = (id: PowerEnergyCategory) => live.energyMix.find((s) => s.id === id)?.mw ?? 0;
  return {
    schemaVersion: '1.0',
    dataMode: live.dataMode,
    date: live.lastUpdated.slice(0, 10),
    scenarioTitle: '今天的逐時資料暫時讀不到',
    scenarioNote: '目前只顯示最新一筆即時資料。',
    hours: [
      {
        hour: live.lastUpdated.slice(11, 13),
        totalLoadMW: live.totalLoadMW,
        reserveMarginPct: live.reserveMarginPct,
        ...(live.reserveMarginSource ? { reserveMarginSource: live.reserveMarginSource } : {}),
        gasMW: mw('gas'),
        coalMW: mw('coal'),
        solarMW: mw('solar'),
        windMW: mw('wind'),
        hydroPumpedMW: mw('hydro_pumped'),
        nuclearMW: mw('nuclear'),
        cogenMW: mw('cogen'),
        storageMW: mw('storage'),
        pumpedMode: live.pumpedMode ?? 'standby',
      },
    ],
  };
}

/**
 * 依據單小時電力快照計算各能源別即時占比與總發電量
 */
export function buildEnergySlicesFromHour(hourRec: PowerHourlyRecord): {
  totalGenerationMW: number;
  slices: PowerEnergySlice[];
} {
  const rawItems: Array<{ id: PowerEnergyCategory; mw: number; note: string }> = [
    { id: 'gas', mw: hourRec.gasMW, note: '複循環主力基載與快速升降載調節' },
    { id: 'coal', mw: hourRec.coalMW, note: '空污季彈性降載，占比逐年下修' },
    { id: 'solar', mw: hourRec.solarMW, note: '日照發電尖峰主力，有效削平午間淨負載' },
    { id: 'wind', mw: hourRec.windMW, note: '西部外海離岸風場與陸域風機併網' },
    {
      id: 'hydro_pumped',
      mw: hourRec.hydroPumpedMW,
      note:
        hourRec.pumpedMode === 'charging'
          ? '午間／離峰吸收多餘電力抽水蓄能'
          : hourRec.pumpedMode === 'discharging'
            ? '傍晚日落尖峰放水發電秒級補位'
            : '慣常水力與抽蓄機組待命調度',
    },
    { id: 'cogen', mw: hourRec.cogenMW, note: '工業園區餘熱發電併入系統' },
    { id: 'storage', mw: hourRec.storageMW, note: '電網級電池系統調頻與尖峰輔助' },
    { id: 'nuclear', mw: hourRec.nuclearMW, note: '既有核電機組均已依執照期滿進入除役' },
  ];

  const totalGenerationMW = rawItems.reduce((sum, item) => sum + item.mw, 0);
  const slices: PowerEnergySlice[] = rawItems.map((item) => ({
    id: item.id,
    label: POWER_ENERGY_META[item.id].label,
    mw: item.mw,
    pct: totalGenerationMW > 0 ? Math.round((item.mw / totalGenerationMW) * 1000) / 10 : 0,
    note: item.note,
  }));

  return { totalGenerationMW, slices };
}

/**
 * 產出一般民眾一眼看懂的一句話白話供電解讀
 */
export function generatePlainLanguageGridInsight(hourRec: PowerHourlyRecord): string {
  const h = Number(hourRec.hour);
  const { totalGenerationMW } = buildEnergySlicesFromHour(hourRec);
  const greenMW = hourRec.solarMW + hourRec.windMW + hourRec.hydroPumpedMW;
  const greenPct = totalGenerationMW > 0 ? Math.round((greenMW / totalGenerationMW) * 100) : 0;

  if (hourRec.solarMW >= 5000) {
    return `午間光電主力：${hourRec.hour}:00 太陽能發電 ${hourRec.solarMW.toLocaleString()} MW，綠電與水力共占 ${greenPct}%，抽蓄同步蓄能。`;
  }
  if (h >= 16 && h <= 19) {
    return `日落鴨子曲線爬坡：${hourRec.hour}:00 光電退場，燃氣拉升至 ${hourRec.gasMW.toLocaleString()} MW，抽蓄與儲能補位。`;
  }
  if (h >= 0 && h <= 5) {
    return `深夜用電低谷：${hourRec.hour}:00 負載約 ${(hourRec.totalLoadMW / 1000).toFixed(1)} GW，外海風電供應 ${hourRec.windMW.toLocaleString()} MW。`;
  }
  if (h >= 20) {
    return `夜間基載平穩：${hourRec.hour}:00 燃氣與燃煤主力供電，外海風電維持 ${hourRec.windMW.toLocaleString()} MW。`;
  }
  return `日間用電爬升：${hourRec.hour}:00 太陽能已出力 ${hourRec.solarMW.toLocaleString()} MW，與燃氣平順銜接。`;
}

export interface DuckCurveSummary {
  points: Array<{
    hour: string;
    totalLoadMW: number;
    netLoadMW: number;
    solarMW: number;
    windMW: number;
    gasMW: number;
    coalMW: number;
    hydroPumpedMW: number;
    storageMW: number;
    otherMW: number;
    pumpedMode: PumpedHydroMode;
  }>;
  peakLoadHour: string;
  peakLoadMW: number;
  peakSolarHour: string;
  peakSolarMW: number;
  eveningRampMW: number; // 淨負載從午間低谷爬升到傍晚尖峰之差額
  duckBellyHour: string;
  duckBellyNetLoadMW: number;
}

export function computeDuckCurveMetrics(hours: PowerHourlyRecord[]): DuckCurveSummary {
  const points = hours.map((h) => {
    const netLoadMW = Math.max(0, h.totalLoadMW - h.solarMW - h.windMW);
    return {
      hour: h.hour,
      totalLoadMW: h.totalLoadMW,
      netLoadMW,
      solarMW: h.solarMW,
      windMW: h.windMW,
      gasMW: h.gasMW,
      coalMW: h.coalMW,
      hydroPumpedMW: h.hydroPumpedMW,
      storageMW: h.storageMW,
      otherMW: h.nuclearMW + h.cogenMW,
      pumpedMode: h.pumpedMode,
    };
  });

  let peakLoad = points[0];
  let peakSolar = points[0];
  let duckBelly = points[0];
  let eveningPeakNet = points[0];

  for (const pt of points) {
    if (pt.totalLoadMW > peakLoad.totalLoadMW) peakLoad = pt;
    if (pt.solarMW > peakSolar.solarMW) peakSolar = pt;
    const hr = Number(pt.hour);
    if (hr >= 10 && hr <= 15) {
      if (duckBelly === points[0] || pt.netLoadMW < duckBelly.netLoadMW) {
        duckBelly = pt;
      }
    }
    if (hr >= 17 && hr <= 20) {
      if (eveningPeakNet === points[0] || pt.netLoadMW > eveningPeakNet.netLoadMW) {
        eveningPeakNet = pt;
      }
    }
  }

  return {
    points,
    peakLoadHour: peakLoad?.hour ?? '18',
    peakLoadMW: peakLoad?.totalLoadMW ?? 0,
    peakSolarHour: peakSolar?.hour ?? '12',
    peakSolarMW: peakSolar?.solarMW ?? 0,
    duckBellyHour: duckBelly?.hour ?? '12',
    duckBellyNetLoadMW: duckBelly?.netLoadMW ?? 0,
    eveningRampMW: Math.max(0, (eveningPeakNet?.netLoadMW ?? 0) - (duckBelly?.netLoadMW ?? 0)),
  };
}

/** 示範資料各能源別的基準出力（MW），對應 public/data/power/live.json 的 13:00 示範情境 */
const SEED_FACILITY_BASELINE_MW: Partial<Record<PowerEnergyCategory, number>> = {
  solar: 6380,
  wind: 2440,
  gas: 13980,
  coal: 9760,
  hydro_pumped: 870,
  storage: 450,
};

/**
 * 取得設施出力對應的各能源別基準。即時資料必須以同一份檔案的能源別出力為基準，
 * 沿用示範基準會把已經是即時值的設施出力再縮放一次。
 */
export function getFacilityBaselineMW(
  live: Pick<PowerLiveFile, 'dataMode' | 'energyMix'>
): Partial<Record<PowerEnergyCategory, number>> {
  if (live.dataMode !== 'live') return SEED_FACILITY_BASELINE_MW;
  return Object.fromEntries(live.energyMix.map((slice) => [slice.id, slice.mw]));
}

/**
 * 依據 24h 鴨子曲線選取之小時，動態換算單一設施的即時發電量、負載率與動畫參數
 */
export function getFacilityDynamicState(
  facility: PowerFacility,
  hourRec: PowerHourlyRecord | null,
  baselineMW: Partial<Record<PowerEnergyCategory, number>> = SEED_FACILITY_BASELINE_MW
): {
  currentMW: number;
  loadPct: number;
  windSpinSeconds: number;
  solarGlowIntensity: number;
  statusLabel: string;
} {
  if (facility.status === 'decommissioned') {
    return {
      currentMW: 0,
      loadPct: 0,
      windSpinSeconds: 0,
      solarGlowIntensity: 0,
      statusLabel: '執照期滿・除役中',
    };
  }

  if (!hourRec) {
    return {
      currentMW: facility.currentMW,
      loadPct: facility.loadPct,
      windSpinSeconds: 3.4,
      solarGlowIntensity: facility.category === 'solar' ? 0.75 : 0,
      statusLabel: '正常運轉中',
    };
  }

  // 基準為 0（例如夜間光電）時無從換算比例，保留檔案內的原始出力
  const scaleFrom = (hourMW: number) => {
    const base = baselineMW[facility.category] ?? 0;
    return base > 0 ? hourMW / base : 1;
  };
  let scale = 1;
  let statusLabel = '穩定運轉中';

  switch (facility.category) {
    case 'solar': {
      scale = scaleFrom(hourRec.solarMW);
      statusLabel =
        hourRec.solarMW <= 50
          ? '夜間無日照待命'
          : hourRec.solarMW >= 5000
            ? '午間光電尖峰發電'
            : '日間光電發電中';
      break;
    }
    case 'wind': {
      scale = scaleFrom(hourRec.windMW);
      statusLabel = hourRec.windMW >= 2500 ? '強風高效併網發電' : '海風穩定發電中';
      break;
    }
    case 'gas': {
      scale = scaleFrom(hourRec.gasMW);
      statusLabel = hourRec.gasMW >= 18500 ? '傍晚尖峰滿載衝刺' : '主力基載運轉中';
      break;
    }
    case 'coal': {
      scale = scaleFrom(hourRec.coalMW);
      statusLabel = hourRec.coalMW <= 9900 ? '日間減煤降載運轉' : '基載供電運轉中';
      break;
    }
    case 'hydro_pumped': {
      scale = scaleFrom(hourRec.hydroPumpedMW);
      statusLabel =
        hourRec.pumpedMode === 'charging'
          ? '午間／離峰抽水蓄能中'
          : hourRec.pumpedMode === 'discharging'
            ? '日落尖峰放水補位中'
            : '水力備載調節中';
      break;
    }
    case 'storage': {
      scale = scaleFrom(hourRec.storageMW);
      statusLabel = hourRec.storageMW >= 650 ? '尖峰放電穩頻支援' : '即時調頻輔助中';
      break;
    }
    default:
      scale = 1;
  }

  const currentMW = Math.min(facility.capacityMW, Math.max(0, Math.round(facility.currentMW * scale)));
  const loadPct =
    facility.capacityMW > 0
      ? Math.min(100, Math.max(0, Math.round((currentMW / facility.capacityMW) * 100)))
      : 0;

  // 風電出力越大，轉速越快（週期越短：1.6s ~ 5.2s）
  const windRatio = Math.min(1, Math.max(0.15, hourRec.windMW / 2800));
  const windSpinSeconds = Math.round((5.2 - windRatio * 3.4) * 10) / 10;

  // 太陽能光暈強度 0 ~ 1
  const solarGlowIntensity =
    facility.category === 'solar' ? Math.min(1, Math.max(0, hourRec.solarMW / 6880)) : 0;

  return { currentMW, loadPct, windSpinSeconds, solarGlowIntensity, statusLabel };
}

/**
 * 依據 2014 與 2026 基準與該年全臺總綠電進度，平滑內插任意年份（2014–2026）的 22 縣市再生能源分布
 */
export function getCountyRenewablesForYear(
  history: PowerHistoryMixFile,
  year: number
): Record<string, CountyRenewableRecord> {
  if (year <= 2014) return history.countyRenewables2014;
  if (year >= 2026) return history.countyRenewables2026;

  const y2014 = history.years.find((y) => y.year === 2014)?.totalRenewableMW ?? 4070;
  const y2026 = history.years.find((y) => y.year === 2026)?.totalRenewableMW ?? 27680;
  const yTarget = history.years.find((y) => y.year === year)?.totalRenewableMW ?? y2014;

  const t = Math.min(1, Math.max(0, (yTarget - y2014) / Math.max(1, y2026 - y2014)));
  const result: Record<string, CountyRenewableRecord> = {};

  for (const [county, endRec] of Object.entries(history.countyRenewables2026)) {
    const canonical = normalizeCountyName(county);
    const startRec = history.countyRenewables2014[canonical] ?? {
      solarMW: 0,
      windMW: 0,
      hydroMW: 0,
      totalMW: 0,
      dominantSource: '太陽能' as const,
    };
    const solarMW = Math.round(startRec.solarMW + (endRec.solarMW - startRec.solarMW) * t);
    // 離岸風電多集中於 2020 後併網，套用輕微非線性成長曲線更貼近實況
    const windT = Math.pow(t, 1.35);
    const windMW = Math.round(startRec.windMW + (endRec.windMW - startRec.windMW) * windT);
    const hydroMW = Math.round(startRec.hydroMW + (endRec.hydroMW - startRec.hydroMW) * t);
    const totalMW = solarMW + windMW + hydroMW;

    let dominantSource: '太陽能' | '風力' | '水力' = '太陽能';
    if (windMW >= solarMW && windMW >= hydroMW) dominantSource = '風力';
    else if (hydroMW >= solarMW && hydroMW >= windMW) dominantSource = '水力';

    result[canonical] = { solarMW, windMW, hydroMW, totalMW, dominantSource };
  }

  return result;
}

/**
 * 縣市再生能源裝置容量分級色彩（支援立體紙雕、惡靈古堡、童話繪本、水墨江湖與仙俠御劍五主題）
 */
export function getCountyRenewableColor(totalMW: number, worldTheme: WorldThemeId): string {
  if (worldTheme === 'castlevania') {
    if (totalMW >= 3500) return '#159876';
    if (totalMW >= 1800) return '#1F7A6A';
    if (totalMW >= 900) return '#2E6278';
    if (totalMW >= 300) return '#3E4C7A';
    if (totalMW >= 100) return '#36325C';
    return '#26213F';
  }
  if (worldTheme === 'storybook') {
    if (totalMW >= 3500) return '#4E6B58';
    if (totalMW >= 1800) return '#668771';
    if (totalMW >= 900) return '#84A38D';
    if (totalMW >= 300) return '#A9C2AE';
    if (totalMW >= 100) return '#CFE0CE';
    return '#EFE7D8';
  }
  if (worldTheme === 'wuxia') {
    if (totalMW >= 3500) return '#3A6358';
    if (totalMW >= 1800) return '#4D7A6E';
    if (totalMW >= 900) return '#6D9488';
    if (totalMW >= 300) return '#95B3A9';
    if (totalMW >= 100) return '#C4D4CC';
    return '#EAE2D2';
  }
  if (worldTheme === 'xianxia') {
    if (totalMW >= 3500) return '#3AA88D';
    if (totalMW >= 1800) return '#2D8576';
    if (totalMW >= 900) return '#25676B';
    if (totalMW >= 300) return '#21505D';
    if (totalMW >= 100) return '#1C3F4E';
    return '#193242';
  }
  if (totalMW >= 3500) return '#1F6F54';
  if (totalMW >= 1800) return '#3B8A68';
  if (totalMW >= 900) return '#65A479';
  if (totalMW >= 300) return '#A4C38F';
  if (totalMW >= 100) return '#D5DEC0';
  return '#ECE4D2';
}

export interface PowerYearComparison {
  yearA: PowerHistoryYearRecord;
  yearB: PowerHistoryYearRecord;
  nuclearDeltaPct: number;
  coalDeltaPct: number;
  gasDeltaPct: number;
  renewableDeltaPct: number;
  carbonDeltaKg: number;
  carbonDeltaPct: number;
  renewableGrowthRatio: number;
}

export function comparePowerYears(
  history: PowerHistoryMixFile,
  yearA: number,
  yearB: number
): PowerYearComparison | null {
  const recA = history.years.find((y) => y.year === yearA);
  const recB = history.years.find((y) => y.year === yearB);
  if (!recA || !recB) return null;

  const round1 = (v: number) => Math.round(v * 10) / 10;
  const round3 = (v: number) => Math.round(v * 1000) / 1000;
  const carbonDeltaKg = round3(recB.carbonFactorKgPerKwh - recA.carbonFactorKgPerKwh);
  const carbonDeltaPct =
    recA.carbonFactorKgPerKwh > 0
      ? round1((carbonDeltaKg / recA.carbonFactorKgPerKwh) * 100)
      : 0;

  return {
    yearA: recA,
    yearB: recB,
    nuclearDeltaPct: round1(recB.nuclearPct - recA.nuclearPct),
    coalDeltaPct: round1(recB.coalPct - recA.coalPct),
    gasDeltaPct: round1(recB.gasPct - recA.gasPct),
    renewableDeltaPct: round1(recB.renewablePct - recA.renewablePct),
    carbonDeltaKg,
    carbonDeltaPct,
    renewableGrowthRatio:
      recA.totalRenewableMW > 0 ? round1(recB.totalRenewableMW / recA.totalRenewableMW) : 0,
  };
}

export function getCountyRenewableRankings(
  history: PowerHistoryMixFile,
  year: number
): Array<{ county: string } & CountyRenewableRecord> {
  const map = getCountyRenewablesForYear(history, year);
  return Object.entries(map)
    .map(([county, rec]) => ({ county, ...rec }))
    .sort((a, b) => b.totalMW - a.totalMW);
}
