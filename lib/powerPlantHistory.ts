import { normalizeCountyName } from './air-quality';
import type {
  PowerPlantHistoryFile,
  PowerPlantHistoryRecord,
  PowerPlantMilestone,
  PowerPlantMilestoneCategory,
} from './types';

export interface MilestoneCategoryMeta {
  category: PowerPlantMilestoneCategory;
  label: string;
  shortLabel: string;
  papercraftColor: string;
  castleColor: string;
  storybookColor: string;
  wuxiaColor: string;
  xianxiaColor: string;
}

export const MILESTONE_CATEGORY_META: Record<
  PowerPlantMilestoneCategory,
  MilestoneCategoryMeta
> = {
  coal_cut: {
    category: 'coal_cut',
    label: '擴大減煤／除役',
    shortLabel: '減煤',
    papercraftColor: '#B45309',
    castleColor: '#F59E0B',
    storybookColor: '#D47B47',
    wuxiaColor: '#B83B2E',
    xianxiaColor: '#F2C96B',
  },
  coal_quality: {
    category: 'coal_quality',
    label: '低硫低灰煤質升級',
    shortLabel: '換煤',
    papercraftColor: '#2E6B52',
    castleColor: '#34D399',
    storybookColor: '#4E6B58',
    wuxiaColor: '#4D7A6E',
    xianxiaColor: '#47B89B',
  },
  equipment: {
    category: 'equipment',
    label: '環保防制與室內煤倉',
    shortLabel: '防制',
    papercraftColor: '#3C6E91',
    castleColor: '#60A5FA',
    storybookColor: '#5B8EA8',
    wuxiaColor: '#5B7B8C',
    xianxiaColor: '#64B6C9',
  },
  gas_shift: {
    category: 'gas_shift',
    label: '以氣換煤（燃氣接棒）',
    shortLabel: '改燃氣',
    papercraftColor: '#7A4972',
    castleColor: '#C084FC',
    storybookColor: '#9A6B8F',
    wuxiaColor: '#4A5357',
    xianxiaColor: '#B58CE2',
  },
};

export interface PlantCoalReductionSummary {
  plantId: string;
  plantName: string;
  county: string;
  peakYear: number;
  peakCoalMt: number;
  latestYear: number;
  latestCoalMt: number;
  coalDeltaMt: number; // latest - peak (negative means reduction)
  coalReductionPct: number; // positive percentage cut from peak
  emissionReductionPct: number | null; // positive percentage cut from earliest/peak emission
  latestMilestones: PowerPlantMilestone[];
}

export interface CoalOverlayPoint {
  year: number;
  coalMt: number | null;
  emissionKt: number | null;
  isEstimate: boolean;
  milestones: PowerPlantMilestone[];
}

export interface CountyCoalOverlaySeries {
  plant: PowerPlantHistoryRecord;
  points: CoalOverlayPoint[];
  coalYMax: number;
  coalYTicks: number[];
  summary: PlantCoalReductionSummary;
}

/**
 * 查詢位於該縣市境內之主要火力燃煤發電廠（供年度趨勢疊加）
 */
export function getHostPlantsForCounty(
  data: PowerPlantHistoryFile,
  countyName: string
): PowerPlantHistoryRecord[] {
  const canonical = normalizeCountyName(countyName);
  return data.plants.filter((p) => normalizeCountyName(p.county) === canonical);
}

/**
 * 查詢境內或鄰近影響圈之代表性大型火力燃煤電廠（供污染成因偵探手札卡）
 */
export function getNearbyHistoryPlantForCounty(
  data: PowerPlantHistoryFile,
  countyName: string,
  preferredPlantId?: string
): { plant: PowerPlantHistoryRecord; isLocalHost: boolean } | null {
  const canonical = normalizeCountyName(countyName);

  if (preferredPlantId) {
    const exact = data.plants.find((p) => p.id === preferredPlantId);
    if (exact) {
      return {
        plant: exact,
        isLocalHost: normalizeCountyName(exact.county) === canonical,
      };
    }
  }

  const host = data.plants.find((p) => normalizeCountyName(p.county) === canonical);
  if (host) {
    return { plant: host, isLocalHost: true };
  }

  const affected = data.plants.find((p) =>
    p.affectedCounties.some((c) => normalizeCountyName(c) === canonical)
  );
  if (affected) {
    return { plant: affected, isLocalHost: false };
  }

  return null;
}

/**
 * 計算單座電廠自用煤高峰至最新年度之累積減煤量、減煤幅度與空污排放減量百分比
 */
export function summarizePlantCoalReduction(
  plant: PowerPlantHistoryRecord
): PlantCoalReductionSummary {
  const validCoal = plant.years
    .filter((y): y is typeof y & { annualCoalMt: number } => y.annualCoalMt !== null)
    .sort((a, b) => a.year - b.year);

  const peak = validCoal.reduce(
    (best, row) => (row.annualCoalMt > best.annualCoalMt ? row : best),
    validCoal[0] ?? { year: 2014, annualCoalMt: 0 }
  );
  const latest = validCoal[validCoal.length - 1] ?? peak;

  const coalDeltaMt = Math.round(latest.annualCoalMt - peak.annualCoalMt);
  const coalReductionPct =
    peak.annualCoalMt > 0
      ? Math.round(((peak.annualCoalMt - latest.annualCoalMt) / peak.annualCoalMt) * 1000) / 10
      : 0;

  const validEm = plant.years
    .filter((y): y is typeof y & { annualEmissionKt: number } => y.annualEmissionKt !== null)
    .sort((a, b) => a.year - b.year);

  let emissionReductionPct: number | null = null;
  if (validEm.length >= 2) {
    const peakEm = validEm.reduce(
      (best, row) => (row.annualEmissionKt > best.annualEmissionKt ? row : best),
      validEm[0]
    );
    const latestEm = validEm[validEm.length - 1];
    if (peakEm.annualEmissionKt > 0) {
      emissionReductionPct =
        Math.round(
          ((peakEm.annualEmissionKt - latestEm.annualEmissionKt) / peakEm.annualEmissionKt) * 1000
        ) / 10;
    }
  }

  const latestMilestones = [...plant.milestones].sort((a, b) => b.year - a.year).slice(0, 3);

  return {
    plantId: plant.id,
    plantName: plant.name,
    county: plant.county,
    peakYear: peak.year,
    peakCoalMt: peak.annualCoalMt,
    latestYear: latest.year,
    latestCoalMt: latest.annualCoalMt,
    coalDeltaMt,
    coalReductionPct,
    emissionReductionPct,
    latestMilestones,
  };
}

/**
 * 將電廠歷年用煤量與改善里程碑對齊至歷年趨勢圖可見年份軸
 */
export function buildCountyCoalOverlaySeries(
  data: PowerPlantHistoryFile,
  countyName: string,
  visibleYears: number[],
  selectedPlantId?: string
): CountyCoalOverlaySeries | null {
  const hostPlants = getHostPlantsForCounty(data, countyName);
  if (hostPlants.length === 0) return null;

  const plant =
    (selectedPlantId ? hostPlants.find((p) => p.id === selectedPlantId) : undefined) ??
    hostPlants[0];

  const yearMap = new Map(plant.years.map((r) => [r.year, r]));
  const milestoneMap = new Map<number, PowerPlantMilestone[]>();
  for (const ms of plant.milestones) {
    const list = milestoneMap.get(ms.year) ?? [];
    list.push(ms);
    milestoneMap.set(ms.year, list);
  }

  const points: CoalOverlayPoint[] = visibleYears.map((year) => {
    const row = yearMap.get(year);
    return {
      year,
      coalMt: row?.annualCoalMt ?? null,
      emissionKt: row?.annualEmissionKt ?? null,
      isEstimate: Boolean(row?.isEstimate),
      milestones: milestoneMap.get(year) ?? [],
    };
  });

  const maxCoal = Math.max(
    200,
    ...points.map((p) => (p.coalMt !== null ? p.coalMt : 0))
  );
  const step = maxCoal > 1200 ? 500 : maxCoal > 600 ? 200 : 150;
  const coalYMax = Math.ceil((maxCoal * 1.12) / step) * step;
  const coalYTicks: number[] = [];
  for (let v = 0; v <= coalYMax; v += step) {
    coalYTicks.push(v);
  }

  return {
    plant,
    points,
    coalYMax,
    coalYTicks,
    summary: summarizePlantCoalReduction(plant),
  };
}
