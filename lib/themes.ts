import type { PaletteMode, WorldThemeId } from './types';

export const WORLD_THEME_STORAGE_KEY = 'island-breath-world-theme';

export interface WorldThemeSpec {
  id: WorldThemeId;
  label: string;
  shortLabel: string;
  tagline: string;
  surfaceClass: string;
  cardClass: string;
  mapSheetClass: string;
  paletteLabel: string;
  layerLabels: {
    mountains: string;
    wind: string;
    powerPlants: string;
    oceanDecor: string;
    spirits: string;
  };
  /** 6-tier artistic air-quality color scale (indices 0..5) */
  artisticScale: [string, string, string, string, string, string];
  /** 6-tier citizen good-air-score artistic color scale (90+, 70-89, 60-69, 45-59, 30-44, 0-29) */
  citizenScoreScale: [string, string, string, string, string, string];
  /** 3-tier activity traffic light fills */
  trafficLightFills: {
    green: string;
    yellow: string;
    red: string;
  };
  noDataFill: string;
}

/**
 * 惡靈風（內部識別碼 castlevania）暗黑羊皮紙高對比 6 級魔瘴色階：
 * 0: 聖域月光綠 #3C9D78
 * 1: 幽冥硫黃   #C9B14C
 * 2: 煉獄餘燼橘 #D96B38
 * 3: 血月赤紅   #B8293D
 * 4: 死靈魔紫   #8B42D6
 * 5: 深淵黑紫   #46185C
 */
export const CASTLEVANIA_MIASMA_SCALE: [string, string, string, string, string, string] = [
  '#3C9D78',
  '#C9B14C',
  '#D96B38',
  '#B8293D',
  '#8B42D6',
  '#46185C',
];

export const CASTLEVANIA_SCORE_SCALE: [string, string, string, string, string, string] = [
  '#3C9D78', // 90-100 聖域月光綠
  '#4AA982', // 70-89  月光澄綠
  '#C9B14C', // 60-69  幽冥硫黃
  '#D96B38', // 45-59  煉獄餘燼橘
  '#B8293D', // 30-44  血月赤紅
  '#8B42D6', // 0-29   死靈魔紫
];

export const PAPERCRAFT_WATERCOLOR_SCALE: [string, string, string, string, string, string] = [
  '#7FB685',
  '#E9C86B',
  '#E38B4F',
  '#C95A49',
  '#8E5A82',
  '#6E3B3B',
];

export const PAPERCRAFT_SCORE_SCALE: [string, string, string, string, string, string] = [
  '#5E9E6E',
  '#7FB685',
  '#E9C86B',
  '#E38B4F',
  '#C95A49',
  '#8E5A82',
];

/**
 * 童話繪本（內部識別碼 storybook）2D 礦物水粉 6 級空品色階：
 * 0: 晨露嫩芽綠 #84B38E
 * 1: 蜂蜜奶油黃 #E8C973
 * 2: 暖杏蜜橘   #E5965C
 * 3: 珊瑚朱紅   #DF6D56
 * 4: 薰衣草紫粉 #9A6B8F
 * 5: 桑椹可可褐 #76484B
 */
export const STORYBOOK_GOUACHE_SCALE: [string, string, string, string, string, string] = [
  '#84B38E',
  '#E8C973',
  '#E5965C',
  '#DF6D56',
  '#9A6B8F',
  '#76484B',
];

export const STORYBOOK_SCORE_SCALE: [string, string, string, string, string, string] = [
  '#6D9B79', // 90-100 森林嫩葉綠
  '#84B38E', // 70-89  晨露鼠尾草
  '#E8C973', // 60-69  蜂蜜奶油黃
  '#E5965C', // 45-59  暖杏蜜橘
  '#DF6D56', // 30-44  珊瑚朱紅
  '#9A6B8F', // 0-29   薰衣草紫粉
];

export const OFFICIAL_AQI_SCALE: [string, string, string, string, string, string] = [
  '#00E800',
  '#FFFF00',
  '#FF7E00',
  '#FF0000',
  '#8F3F97',
  '#7E0023',
];

export const WORLD_THEMES: Record<WorldThemeId, WorldThemeSpec> = {
  papercraft: {
    id: 'papercraft',
    label: '暖光紙雕',
    shortLabel: '立體紙雕',
    tagline: '復古木桌立體書紙雕 × 暖光桌燈',
    surfaceClass: 'walnut-desk-surface',
    cardClass: 'desk-cardstock',
    mapSheetClass: 'desk-map-sheet',
    paletteLabel: '紙雕水彩溫潤色',
    layerLabels: {
      mountains: '折紙山脈',
      wind: '金色風軌',
      powerPlants: '地標電廠',
      oceanDecor: '海紋燙金針',
      spirits: '紙雕生態特效',
    },
    artisticScale: PAPERCRAFT_WATERCOLOR_SCALE,
    citizenScoreScale: PAPERCRAFT_SCORE_SCALE,
    trafficLightFills: {
      green: '#7FB685',
      yellow: '#E9C86B',
      red: '#C95A49',
    },
    noDataFill: '#E8E2D6',
  },
  castlevania: {
    id: 'castlevania',
    label: '惡靈風',
    shortLabel: '惡靈古堡',
    tagline: '暗黑古堡古墓 × 惡靈風靈體異象',
    surfaceClass: 'castle-stone-surface',
    cardClass: 'desk-cardstock',
    mapSheetClass: 'desk-map-sheet',
    paletteLabel: '死靈魔霧專屬色',
    layerLabels: {
      mountains: '古堡墓山脊',
      wind: '幽冥靈魂風',
      powerPlants: '煉獄石魔爐',
      oceanDecor: '六芒星海紋',
      spirits: '靈體特效',
    },
    artisticScale: CASTLEVANIA_MIASMA_SCALE,
    citizenScoreScale: CASTLEVANIA_SCORE_SCALE,
    trafficLightFills: {
      green: '#3C9D78',
      yellow: '#C9B14C',
      red: '#B8293D',
    },
    noDataFill: '#282138',
  },
  storybook: {
    id: 'storybook',
    label: '童話繪本',
    shortLabel: '童話繪本',
    tagline: '2D 霧面水粉插畫 × 奶油白描邊與繪本小精靈',
    surfaceClass: 'storybook-meadow-surface',
    cardClass: 'desk-cardstock',
    mapSheetClass: 'desk-map-sheet',
    paletteLabel: '礦物水粉柔和色',
    layerLabels: {
      mountains: '層疊山嵐丘陵',
      wind: '柔霧暖風線',
      powerPlants: '童話小屋工坊',
      oceanDecor: '淡藍海波雲影',
      spirits: '繪本小精靈',
    },
    artisticScale: STORYBOOK_GOUACHE_SCALE,
    citizenScoreScale: STORYBOOK_SCORE_SCALE,
    trafficLightFills: {
      green: '#84B38E',
      yellow: '#E8C973',
      red: '#E06B53',
    },
    noDataFill: '#E9E4D8',
  },
};

export const WORLD_THEME_LIST: WorldThemeSpec[] = [
  WORLD_THEMES.papercraft,
  WORLD_THEMES.castlevania,
  WORLD_THEMES.storybook,
];

/**
 * Strictly resolves incoming theme query/storage values with safe fallback to papercraft.
 * Accepts papercraft, castlevania (and ghost alias), and storybook (and fairytale alias).
 */
export function resolveWorldTheme(raw: string | null | undefined): WorldThemeId {
  if (raw === 'castlevania' || raw === 'ghost') return 'castlevania';
  if (raw === 'storybook' || raw === 'fairytale') return 'storybook';
  return 'papercraft';
}

export function isValidWorldThemeToken(raw: string | null | undefined): boolean {
  return (
    raw === 'papercraft' ||
    raw === 'castlevania' ||
    raw === 'ghost' ||
    raw === 'storybook' ||
    raw === 'fairytale'
  );
}

/**
 * Resolves 6-tier pollutant color honoring official MOENV override regardless of active world theme.
 */
export function getThemePollutantFill(
  levelIndex: number,
  palette: PaletteMode,
  worldTheme: WorldThemeId = 'papercraft'
): string {
  const spec = WORLD_THEMES[worldTheme] ?? WORLD_THEMES.papercraft;
  if (levelIndex < 0) return spec.noDataFill;
  const clamped = Math.max(0, Math.min(5, levelIndex));
  if (palette === 'official') {
    return OFFICIAL_AQI_SCALE[clamped];
  }
  return spec.artisticScale[clamped];
}

/**
 * Optional Gothic Grimoire RPG flavor subtitles (pure Taiwan Traditional Chinese).
 * Scientific values remain 100% unchanged; these serve as atmospheric secondary subtitles.
 */
export const RPG_LEVEL_SUBTITLES: [string, string, string, string, string, string] = [
  '聖域清明',
  '薄霧微起',
  '魔瘴警訊',
  '血月紅害',
  '死靈紫爆',
  '深淵黑瘴',
];

export const STORYBOOK_LEVEL_SUBTITLES: [string, string, string, string, string, string] = [
  '晨露晴朗',
  '微風散步',
  '蜂蜜薄霧',
  '紅燈提醒',
  '濃霧警戒',
  '深霧守護',
];

export function getRpgLevelSubtitle(levelIndex: number): string {
  if (levelIndex < 0) return '迷霧未明';
  const clamped = Math.max(0, Math.min(5, levelIndex));
  return RPG_LEVEL_SUBTITLES[clamped];
}

export function getRpgScoreSubtitle(score: number): string {
  if (score >= 90) return '聖域清明';
  if (score >= 70) return '月光澄澈';
  if (score >= 60) return '薄霧微起';
  if (score >= 45) return '魔瘴警訊';
  if (score >= 30) return '血月紅害';
  return '死靈紫爆';
}

export function getRpgAqhiSubtitle(aqhi: number): string {
  if (aqhi < 3.5) return '聖域清明';
  if (aqhi < 6.5) return '薄霧微起';
  if (aqhi < 9.5) return '血月紅害';
  return '死靈紫爆';
}

export function getStorybookLevelSubtitle(levelIndex: number): string {
  if (levelIndex < 0) return '雲霧未明';
  const clamped = Math.max(0, Math.min(5, levelIndex));
  return STORYBOOK_LEVEL_SUBTITLES[clamped];
}

export const CASTLEVANIA_TRAFFIC_BADGES = {
  green: {
    badgeBg: '#163329',
    badgeText: '#84E6BD',
    border: '#3C9D78',
    dot: '#3C9D78',
  },
  yellow: {
    badgeBg: '#362D14',
    badgeText: '#F4DF7E',
    border: '#C9B14C',
    dot: '#C9B14C',
  },
  red: {
    badgeBg: '#3E1420',
    badgeText: '#FF9EAA',
    border: '#B8293D',
    dot: '#B8293D',
  },
} as const;

export const STORYBOOK_TRAFFIC_BADGES = {
  green: {
    badgeBg: '#E7F1E9',
    badgeText: '#2A4D38',
    border: '#6F8E78',
    dot: '#4E6B58',
  },
  yellow: {
    badgeBg: '#FBF2DC',
    badgeText: '#6B4812',
    border: '#D9A648',
    dot: '#D9962B',
  },
  red: {
    badgeBg: '#FCE9E4',
    badgeText: '#8C3020',
    border: '#E06B53',
    dot: '#E06B53',
  },
} as const;

export type StorybookAirSpriteTier = 'good' | 'moderate' | 'sensitive' | 'unhealthy';

/**
 * 依據即時空品狀態對應童話繪本 4 種小精靈造型：
 * - good（良好）：雲朵／蒲公英小精靈（嫩綠葉帽＋暖金微光點）
 * - moderate（普通）：捧淡天藍小風車的散步小精靈（奶油米小披風）
 * - sensitive（敏感提醒／橘警）：戴蜂蜜黃圍巾的薄霧小精靈＋柔霧小雲團
 * - unhealthy（紅害／紫爆警戒）：舉珊瑚橘紅發光小提燈的蓬鬆濃霧小怪
 */
export function getStorybookAirSpriteTier(input: {
  goodAirScore?: number | null;
  aqhi?: number | null;
  aqi?: number | null;
  levelIndex?: number | null;
}): StorybookAirSpriteTier {
  const { goodAirScore, aqhi, aqi, levelIndex } = input;
  if (
    (levelIndex != null && levelIndex >= 3) ||
    (aqi != null && aqi > 150) ||
    (goodAirScore != null && goodAirScore < 45) ||
    (aqhi != null && aqhi >= 7.5)
  ) {
    return 'unhealthy';
  }
  if (
    (levelIndex != null && levelIndex === 2) ||
    (aqi != null && aqi > 100) ||
    (goodAirScore != null && goodAirScore < 60) ||
    (aqhi != null && aqhi >= 6.0)
  ) {
    return 'sensitive';
  }
  if (
    (levelIndex != null && levelIndex === 0) ||
    (aqi != null && aqi <= 50) ||
    (goodAirScore != null && goodAirScore >= 75) ||
    (aqhi != null && aqhi <= 3.8)
  ) {
    return 'good';
  }
  return 'moderate';
}

export function getStorybookAirSpriteLabel(tier: StorybookAirSpriteTier): string {
  if (tier === 'good') return '雲朵小精靈・空氣清新';
  if (tier === 'moderate') return '風車小精靈・微風漫步';
  if (tier === 'sensitive') return '薄霧小精靈・敏感留意';
  return '提燈小霧怪・空污警戒';
}

export type SpiritKind = 'cute-ghost' | 'fierce-wraith';

export interface AirSpiritStatus {
  kind: SpiritKind;
  severity: 1 | 2 | 3;
  label: string;
}

export interface SpiritCandidate {
  countyName: string;
  zone: string;
  x: number;
  y: number;
  status: AirSpiritStatus;
  /** Higher value means stronger visual priority within a zone */
  priorityScore: number;
}

/**
 * Classifies whether a county in 惡靈風 mode should manifest a friendly cute ghost
 * (clean air) or a fierce ominous wraith (degraded/polluted air).
 * Returns null for moderate middle-ground air so the map stays crisp and legible.
 */
export function classifyAirSpirit(input: {
  goodAirScore?: number | null;
  aqhi?: number | null;
  aqi?: number | null;
  levelIndex?: number | null;
  /** 聚焦放大單一縣市時設為 true，確保主角縣市在普通帶亦必定呈現對應主題動畫 */
  forceForFocus?: boolean;
}): AirSpiritStatus | null {
  const { goodAirScore, aqhi, aqi, levelIndex, forceForFocus = false } = input;

  // Polluted / degraded air takes priority when triggered
  const isPollutedByScore = goodAirScore != null && goodAirScore < 60;
  const isPollutedByLevel = levelIndex != null && levelIndex >= 2;
  const isPollutedByAqi = aqi != null && aqi > 100;
  const isPollutedByAqhi = aqhi != null && aqhi >= 6.5;

  if (isPollutedByScore || isPollutedByLevel || isPollutedByAqi || isPollutedByAqhi) {
    let severity: 1 | 2 | 3 = 1;
    if (
      (levelIndex != null && levelIndex >= 4) ||
      (aqi != null && aqi > 200) ||
      (goodAirScore != null && goodAirScore < 30) ||
      (aqhi != null && aqhi >= 9.5)
    ) {
      severity = 3;
    } else if (
      (levelIndex != null && levelIndex >= 3) ||
      (aqi != null && aqi > 150) ||
      (goodAirScore != null && goodAirScore < 45) ||
      (aqhi != null && aqhi >= 7.5)
    ) {
      severity = 2;
    }
    const label =
      severity === 3 ? '深淵惡靈盤踞' : severity === 2 ? '血月怨靈警戒' : '魔瘴惡靈出沒';
    return { kind: 'fierce-wraith', severity, label };
  }

  // Clean air -> friendly smiling little ghost / gliding paper crane
  const isCleanByScore = goodAirScore != null && goodAirScore >= 70;
  const isCleanByAqhi = aqhi != null && aqhi <= 4;
  const isCleanByAqi = aqi != null && aqi <= 50;
  const isCleanByLevel = levelIndex != null && levelIndex === 0;

  if (isCleanByScore || isCleanByAqhi || isCleanByAqi || isCleanByLevel) {
    return { kind: 'cute-ghost', severity: 1, label: '可愛幽靈棲息' };
  }

  if (forceForFocus) {
    // 聚焦主角縣市處於普通帶（如 AQI 51–100、分數 60–69）時，依接近清新或警戒側保底呈現對應動態
    const leaningPolluted =
      (aqi != null && aqi >= 85) ||
      (goodAirScore != null && goodAirScore < 64) ||
      (aqhi != null && aqhi >= 5.8);
    if (leaningPolluted) {
      return { kind: 'fierce-wraith', severity: 1, label: '魔瘴惡靈出沒' };
    }
    return { kind: 'cute-ghost', severity: 1, label: '可愛幽靈棲息' };
  }

  return null;
}

/**
 * Selects spaced representative spirits across Taiwan air quality zones so 22 counties
 * never crowd the map, while ALWAYS preserving the hovered or focused county if it qualifies.
 */
export function selectRepresentativeSpirits(
  candidates: SpiritCandidate[],
  hoveredCounty: string | null,
  focusedCounty: string | null,
  maxCount = 7,
  minDistancePx = 56
): SpiritCandidate[] {
  if (candidates.length === 0) return [];

  const selected: SpiritCandidate[] = [];
  const selectedNames = new Set<string>();

  const isFarEnough = (cand: SpiritCandidate): boolean => {
    for (const existing of selected) {
      const dx = cand.x - existing.x;
      const dy = cand.y - existing.y;
      if (dx * dx + dy * dy < minDistancePx * minDistancePx) {
        return false;
      }
    }
    return true;
  };

  // 1. Always keep hovered / focused county first so direct interaction feels immediate
  for (const pinnedName of [hoveredCounty, focusedCounty]) {
    if (!pinnedName || selectedNames.has(pinnedName)) continue;
    const found = candidates.find((c) => c.countyName === pinnedName);
    if (found) {
      selected.push(found);
      selectedNames.add(found.countyName);
    }
  }

  // 2. Pick top representative per air-quality zone (strongest clean or worst polluted signal)
  const zoneBest = new Map<string, SpiritCandidate>();
  for (const cand of candidates) {
    if (selectedNames.has(cand.countyName)) continue;
    const prev = zoneBest.get(cand.zone);
    if (!prev || cand.priorityScore > prev.priorityScore) {
      zoneBest.set(cand.zone, cand);
    }
  }

  const orderedZoneReps = Array.from(zoneBest.values()).sort(
    (a, b) => b.priorityScore - a.priorityScore
  );

  for (const rep of orderedZoneReps) {
    if (selected.length >= maxCount) break;
    if (isFarEnough(rep)) {
      selected.push(rep);
      selectedNames.add(rep.countyName);
    }
  }

  // 3. Fill any remaining slots with well-spaced secondary counties, prioritizing variety
  const remaining = candidates
    .filter((c) => !selectedNames.has(c.countyName))
    .sort((a, b) => b.priorityScore - a.priorityScore);

  for (const cand of remaining) {
    if (selected.length >= maxCount) break;
    if (isFarEnough(cand)) {
      selected.push(cand);
      selectedNames.add(cand.countyName);
    }
  }

  return selected;
}

/**
 * 暖光紙雕主題對應之生態動態標籤（臺灣正體中文）：
 * 空氣清新（紙鶴滑翔）vs 空污警戒（霧霾紙雲）。
 */
export function getPapercraftEcologyLabel(status: AirSpiritStatus): string {
  if (status.kind === 'cute-ghost') {
    return '紙鶴滑翔・空氣清新';
  }
  if (status.severity === 3) return '濃重霾雲・紫爆警戒';
  if (status.severity === 2) return '厚重霧霾・紅害警戒';
  return '霧霾紙雲・空污提醒';
}

/**
 * 依當下測站真實風速（ws, m/s）計算中臺灣紙雕風車旋轉一圈秒數：
 * - 東北季風強勁（>= 7 m/s）：約 1.6–2.0 秒輕快旋轉
 * - 一般和風（~3 m/s）：約 4.8 秒平穩轉動
 * - 微風滯留（<= 0.6 m/s）：約 14–16 秒緩慢幾近停滯
 */
export function computeWindmillDurationSec(ws: number | null | undefined): number {
  const safeWs = typeof ws === 'number' && Number.isFinite(ws) ? Math.max(0, ws) : 2.5;
  if (safeWs <= 0.4) return 16;
  const raw = 14.8 / (0.8 + safeWs * 1.15);
  const clamped = Math.max(1.6, Math.min(16, raw));
  return Math.round(clamped * 100) / 100;
}

export interface PlantSmokeDynamics {
  plumeScale: number;
  durationSec: number;
  emberCount: 1 | 2 | 3;
  smokeOpacity: number;
}

/**
 * 依 7 座火力發電廠即時發電運轉率（0–100%）計算紙雕煙縷尺寸、上升速度與琥珀微粒數。
 */
export function computePlantSmokeDynamics(loadPct: number | null | undefined): PlantSmokeDynamics {
  const safeLoad =
    typeof loadPct === 'number' && Number.isFinite(loadPct)
      ? Math.max(0, Math.min(100, loadPct))
      : 65;
  const ratio = safeLoad / 100;
  const plumeScale = Math.round((0.72 + ratio * 0.56) * 100) / 100;
  const durationSec = Math.round((4.6 - ratio * 2.1) * 100) / 100;
  const emberCount: 1 | 2 | 3 = safeLoad >= 78 ? 3 : safeLoad >= 50 ? 2 : 1;
  const smokeOpacity = Math.round((0.52 + ratio * 0.44) * 100) / 100;
  return { plumeScale, durationSec, emberCount, smokeOpacity };
}

