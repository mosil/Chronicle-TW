import type { PaletteMode, WorldThemeId } from './types';

export const WORLD_THEME_STORAGE_KEY = 'island-breath-world-theme';

export interface WorldThemeSpec {
  id: WorldThemeId;
  label: string;
  shortLabel: string;
  /** 世界觀下拉畫廊選單專用 8 字內短語 */
  galleryTagline: string;
  /** 世界觀下拉畫廊選單 3 顆代表色票圓點 */
  swatches: [string, string, string];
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

/**
 * 水墨江湖（內部識別碼 wuxia）宋明宣紙礦物青綠與硃砂 6 級空品色階：
 * 0: 石綠清嵐 #6F9A8B
 * 1: 宣黃淡楮 #D5BD7E
 * 2: 赭石暮煙 #CE8C57
 * 3: 硃砂紅警 #B83B2E
 * 4: 烏梅墨紫 #6F4E62
 * 5: 焦墨重瘴 #3E3336
 */
export const WUXIA_INK_SCALE: [string, string, string, string, string, string] = [
  '#6F9A8B',
  '#D5BD7E',
  '#CE8C57',
  '#B83B2E',
  '#6F4E62',
  '#3E3336',
];

export const WUXIA_SCORE_SCALE: [string, string, string, string, string, string] = [
  '#4D7A6E', // 90-100 石綠清風
  '#6F9A8B', // 70-89  青綠山嵐
  '#D5BD7E', // 60-69  宣黃微雲
  '#CE8C57', // 45-59  赭石薄煙
  '#B83B2E', // 30-44  硃砂紅警
  '#6F4E62', // 0-29   烏梅重瘴
];

/**
 * 仙俠風（內部識別碼 xianxia）青黛玄天・碧玉仙山・流金靈光 6 級空品色階：
 * 0: 碧玉靈韻 #47B89B
 * 1: 祥雲淡金 #D8BA68
 * 2: 丹霞赤橘 #DF8A4A
 * 3: 劫火赤紅 #CC4B52
 * 4: 劫雲玄紫 #8E5CC4
 * 5: 九天雷劫 #522B78
 */
export const XIANXIA_CELESTIAL_SCALE: [string, string, string, string, string, string] = [
  '#47B89B',
  '#D8BA68',
  '#DF8A4A',
  '#CC4B52',
  '#8E5CC4',
  '#522B78',
];

export const XIANXIA_SCORE_SCALE: [string, string, string, string, string, string] = [
  '#3AA88D', // 90-100 碧玉清靈
  '#47B89B', // 70-89  仙山祥雲
  '#D8BA68', // 60-69  淡金微靄
  '#DF8A4A', // 45-59  丹霞薄霧
  '#CC4B52', // 30-44  劫火紅警
  '#8E5CC4', // 0-29   玄紫雷劫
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
    galleryTagline: '木桌暖燈・立體紙雕',
    swatches: ['#3A2A1E', '#FBF5E8', '#C89643'],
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
    galleryTagline: '暗黑古堡・靈體異象',
    swatches: ['#151020', '#8B42D6', '#C9A66B'],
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
    galleryTagline: '霧面水粉・繪本精靈',
    swatches: ['#DCE8EE', '#6F8E78', '#E06B53'],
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
  wuxia: {
    id: 'wuxia',
    label: '水墨江湖',
    shortLabel: '水墨江湖',
    galleryTagline: '宣紙青綠・枯筆硃砂',
    swatches: ['#F3EEE3', '#4D7A6E', '#B83B2E'],
    tagline: '宋明宣紙水墨畫卷 × 青綠疊嶂與硃砂落印',
    surfaceClass: 'wuxia-scroll-surface',
    cardClass: 'desk-cardstock',
    mapSheetClass: 'desk-map-sheet',
    paletteLabel: '青綠水墨硃砂色',
    layerLabels: {
      mountains: '青綠潑墨疊嶂',
      wind: '枯筆飛白氣流',
      powerPlants: '江湖鑄劍打鐵坊',
      oceanDecor: '宣紙波紋方印',
      spirits: '俠影飛燕墨霧',
    },
    artisticScale: WUXIA_INK_SCALE,
    citizenScoreScale: WUXIA_SCORE_SCALE,
    trafficLightFills: {
      green: '#6F9A8B',
      yellow: '#D5BD7E',
      red: '#B83B2E',
    },
    noDataFill: '#E9E1D2',
  },
  xianxia: {
    id: 'xianxia',
    label: '仙俠風',
    shortLabel: '仙俠御劍',
    galleryTagline: '青黛玄天・碧玉流金',
    swatches: ['#0F1D28', '#47B89B', '#F2C96B'],
    tagline: '青黛玄天雲海 × 碧玉浮空仙山、八卦玉框與御劍靈脈',
    surfaceClass: 'xianxia-celestial-surface',
    cardClass: 'desk-cardstock',
    mapSheetClass: 'desk-map-sheet',
    paletteLabel: '碧玉玄天流金色',
    layerLabels: {
      mountains: '碧玉仙山瓊樓',
      wind: '御劍靈脈飛光',
      powerPlants: '青銅煉丹八卦爐',
      oceanDecor: '玄天星軌雲海',
      spirits: '仙鶴道童靈符',
    },
    artisticScale: XIANXIA_CELESTIAL_SCALE,
    citizenScoreScale: XIANXIA_SCORE_SCALE,
    trafficLightFills: {
      green: '#47B89B',
      yellow: '#D8BA68',
      red: '#CC4B52',
    },
    noDataFill: '#1B3444',
  },
};

export const WORLD_THEME_LIST: WorldThemeSpec[] = [
  WORLD_THEMES.papercraft,
  WORLD_THEMES.castlevania,
  WORLD_THEMES.storybook,
  WORLD_THEMES.wuxia,
  WORLD_THEMES.xianxia,
];

/**
 * Strictly resolves incoming theme query/storage values with safe fallback to papercraft.
 * Accepts papercraft, castlevania (and ghost alias), storybook (and fairytale alias),
 * wuxia (and ink alias), and xianxia (and immortal alias).
 */
export function resolveWorldTheme(raw: string | null | undefined): WorldThemeId {
  if (raw === 'castlevania' || raw === 'ghost') return 'castlevania';
  if (raw === 'storybook' || raw === 'fairytale') return 'storybook';
  if (raw === 'wuxia' || raw === 'ink') return 'wuxia';
  if (raw === 'xianxia' || raw === 'immortal') return 'xianxia';
  return 'papercraft';
}

export function isValidWorldThemeToken(raw: string | null | undefined): boolean {
  return (
    raw === 'papercraft' ||
    raw === 'castlevania' ||
    raw === 'ghost' ||
    raw === 'storybook' ||
    raw === 'fairytale' ||
    raw === 'wuxia' ||
    raw === 'ink' ||
    raw === 'xianxia' ||
    raw === 'immortal'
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

export const WUXIA_LEVEL_SUBTITLES: [string, string, string, string, string, string] = [
  '清風拂林',
  '雲淡風輕',
  '薄煙留意',
  '墨霧毒瘴',
  '烏雲蔽天',
  '重瘴戒備',
];

export const XIANXIA_LEVEL_SUBTITLES: [string, string, string, string, string, string] = [
  '靈氣充盈',
  '清雲舒朗',
  '薄雲留意',
  '丹火劫霧',
  '玄紫雷劫',
  '九天重劫',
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

export function getWuxiaLevelSubtitle(levelIndex: number): string {
  if (levelIndex < 0) return '雲煙未明';
  const clamped = Math.max(0, Math.min(5, levelIndex));
  return WUXIA_LEVEL_SUBTITLES[clamped];
}

export function getXianxiaLevelSubtitle(levelIndex: number): string {
  if (levelIndex < 0) return '雲海未明';
  const clamped = Math.max(0, Math.min(5, levelIndex));
  return XIANXIA_LEVEL_SUBTITLES[clamped];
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
  unknown: {
    badgeBg: '#282138',
    badgeText: '#D5CBE4',
    border: '#6D5B8A',
    dot: '#8E7FA8',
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
  unknown: {
    badgeBg: '#EFE9DD',
    badgeText: '#4A3B31',
    border: '#A3917F',
    dot: '#8B7A6A',
  },
} as const;

export const WUXIA_TRAFFIC_BADGES = {
  green: {
    badgeBg: '#E6EFEA',
    badgeText: '#1F473E',
    border: '#4D7A6E',
    dot: '#4D7A6E',
  },
  yellow: {
    badgeBg: '#F5EEDB',
    badgeText: '#614815',
    border: '#A98A47',
    dot: '#A98A47',
  },
  red: {
    badgeBg: '#F9E5E3',
    badgeText: '#8E261C',
    border: '#B83B2E',
    dot: '#B83B2E',
  },
  unknown: {
    badgeBg: '#ECE6DA',
    badgeText: '#3A4347',
    border: '#8D989C',
    dot: '#7C878B',
  },
} as const;

export const XIANXIA_TRAFFIC_BADGES = {
  green: {
    badgeBg: '#10332D',
    badgeText: '#8CEAD0',
    border: '#47B89B',
    dot: '#47B89B',
  },
  yellow: {
    badgeBg: '#352B14',
    badgeText: '#F7DC88',
    border: '#D8B872',
    dot: '#F2C96B',
  },
  red: {
    badgeBg: '#3B1822',
    badgeText: '#FFA6AC',
    border: '#CC4B52',
    dot: '#CC4B52',
  },
  unknown: {
    badgeBg: '#1B3444',
    badgeText: '#D8EAEB',
    border: '#5A8596',
    dot: '#8FB3BC',
  },
} as const;

export type StorybookAirSpriteTier = 'good' | 'moderate' | 'sensitive' | 'unhealthy';
export type WuxiaAirSpriteTier = 'good' | 'moderate' | 'sensitive' | 'unhealthy';
export type XianxiaAirSpriteTier = 'good' | 'moderate' | 'sensitive' | 'unhealthy';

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

/**
 * 依據即時空品狀態對應水墨江湖 4 級角色與墨霧意象：
 * - good（清新）：竹笠飛燕／竹林獨行俠
 * - moderate（普通）：紙扇過客
 * - sensitive（留意）：掩袖旅人
 * - unhealthy（警示）：烏雲墨霧＋硃砂「毒瘴」小印
 */
export function getWuxiaAirSpriteTier(input: {
  goodAirScore?: number | null;
  aqhi?: number | null;
  aqi?: number | null;
  levelIndex?: number | null;
}): WuxiaAirSpriteTier {
  return getStorybookAirSpriteTier(input);
}

export function getWuxiaAirSpriteLabel(tier: WuxiaAirSpriteTier): string {
  if (tier === 'good') return '竹笠飛燕・清風拂林';
  if (tier === 'moderate') return '紙扇過客・雲淡風輕';
  if (tier === 'sensitive') return '掩袖旅人・薄煙留意';
  return '墨霧毒瘴・高污警示';
}

/**
 * 依據即時空品狀態對應仙俠御劍 4 級角色與靈氣意象：
 * - good（清新）：御劍白鶴／靈氣吐納小仙童
 * - moderate（普通）：乘祥雲小道童
 * - sensitive（留意）：薄雲掩面丹師
 * - unhealthy（警示）：暗紫劫雲雷霧＋赤金靈符警戒
 */
export function getXianxiaAirSpriteTier(input: {
  goodAirScore?: number | null;
  aqhi?: number | null;
  aqi?: number | null;
  levelIndex?: number | null;
}): XianxiaAirSpriteTier {
  return getStorybookAirSpriteTier(input);
}

export function getXianxiaAirSpriteLabel(tier: XianxiaAirSpriteTier): string {
  if (tier === 'good') return '御劍白鶴・靈氣充盈';
  if (tier === 'moderate') return '祥雲道童・清雲舒朗';
  if (tier === 'sensitive') return '掩面丹師・薄雲留意';
  return '雷霧劫雲・赤金靈符';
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

