import type { PaletteMode, WorldThemeId } from './types';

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
 * Castlevania · Necrotic Fantasy Castle 6-tier high-contrast miasma scale on dark parchment:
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
    shortLabel: '暖光紙雕',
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
    label: '惡魔城古堡',
    shortLabel: '惡魔城古堡',
    tagline: '暗黑石桌魔導古卷 × 死靈奇幻古堡',
    surfaceClass: 'castle-stone-surface',
    cardClass: 'desk-cardstock',
    mapSheetClass: 'desk-map-sheet',
    paletteLabel: '死靈魔霧專屬色',
    layerLabels: {
      mountains: '黑曜魔山脊',
      wind: '幽冥靈魂風',
      powerPlants: '煉金黑塔爐',
      oceanDecor: '六芒星海紋',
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
};

export const WORLD_THEME_LIST: WorldThemeSpec[] = [
  WORLD_THEMES.papercraft,
  WORLD_THEMES.castlevania,
];

/**
 * Strictly resolves incoming theme query/storage values with safe fallback to papercraft.
 */
export function resolveWorldTheme(raw: string | null | undefined): WorldThemeId {
  return raw === 'castlevania' ? 'castlevania' : 'papercraft';
}

/**
 * Resolves 6-tier pollutant color honoring official MOENV override regardless of active world theme.
 */
export function getThemePollutantFill(
  levelIndex: number,
  palette: PaletteMode,
  worldTheme: WorldThemeId = 'papercraft'
): string {
  const spec = WORLD_THEMES[worldTheme];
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
