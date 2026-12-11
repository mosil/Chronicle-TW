import { resolveWorldTheme } from './themes';
import type { WorldThemeId } from './types';

export type ThemeCoverSlot = 'chronicleHero' | 'airCover' | 'powerCover';

export interface ThemeCoverAsset {
  src: string;
  alt: string;
}

export interface ThemeCoverSet {
  chronicleHero: ThemeCoverAsset;
  airCover: ThemeCoverAsset;
  powerCover: ThemeCoverAsset;
}

/**
 * 全站五世界觀（立體紙雕／惡靈古堡／童話繪本／水墨江湖／仙俠御劍）集中式封面資源對應表。
 * 既有暖光紙雕預設封面（og-chronicle.png / og-cover.jpg / og-power.png）亦作為破圖與未知主題之安全降級基準。
 */
export const THEME_COVERS: Record<WorldThemeId, ThemeCoverSet> = {
  papercraft: {
    chronicleHero: {
      src: '/og-chronicle.png',
      alt: '島嶼編年史 — 暖光木桌上攤開的臺灣立體書紙雕封面大圖',
    },
    airCover: {
      src: '/og-cover.jpg',
      alt: 'VOL. 01 島嶼氣息 — 臺灣空品立體書紙雕地圖封面',
    },
    powerCover: {
      src: '/og-power.png',
      alt: 'VOL. 02 島嶼電流 — 臺灣能源電力結構與電網轉型立體紙雕地圖封面',
    },
  },
  castlevania: {
    chronicleHero: {
      src: '/og-chronicle-castlevania.png',
      alt: '島嶼編年史（惡靈古堡）— 暗黑石桌上攤開的臺灣浮雕魔導古書、羅盤與友善小幽靈封面大圖',
    },
    airCover: {
      src: '/og-air-castlevania.png',
      alt: 'VOL. 01 島嶼氣息（惡靈古堡）— 暗黑古堡尖塔、紫色瘴氣惡靈與清淨小幽靈之臺灣空品魔導地圖封面',
    },
    powerCover: {
      src: '/og-power-castlevania.png',
      alt: 'VOL. 02 島嶼電流（惡靈古堡）— 紫電魔紋電網、離岸暗影風車與能量結晶之臺灣電力魔導地圖封面',
    },
  },
  storybook: {
    chronicleHero: {
      src: '/og-chronicle-storybook.png',
      alt: '島嶼編年史（童話繪本）— 溫潤木桌上攤開的臺灣水粉繪本、葉帽小精靈與木造風車封面大圖',
    },
    airCover: {
      src: '/og-air-storybook.png',
      alt: 'VOL. 01 島嶼氣息（童話繪本）— 霧面水粉臺灣空品插畫、復古郵票與雲朵風車小精靈封面',
    },
    powerCover: {
      src: '/og-power-storybook.png',
      alt: 'VOL. 02 島嶼電流（童話繪本）— 離岸奶油風車、向日葵太陽能小屋與水車燈塔之臺灣電力繪本封面',
    },
  },
  wuxia: {
    chronicleHero: {
      src: '/og-chronicle-wuxia.png',
      alt: '島嶼編年史（水墨江湖）— 古木書案上展開的青綠山水臺灣宣紙畫卷、毛筆硯台與硃砂方印封面大圖',
    },
    airCover: {
      src: '/og-air-wuxia.png',
      alt: 'VOL. 01 島嶼氣息（水墨江湖）— 宣紙青綠潑墨臺灣山海、西岸濃墨煙嵐、東岸飛燕與硃砂方印封面',
    },
    powerCover: {
      src: '/og-power-wuxia.png',
      alt: 'VOL. 02 島嶼電流（水墨江湖）— 宣紙古風帆布風車、山溪木水車、青綠寶塔與赤金脈絡之臺灣電力畫卷封面',
    },
  },
  xianxia: {
    chronicleHero: {
      src: '/og-chronicle-xianxia.png',
      alt: '島嶼編年史（仙俠御劍）— 青黛碧玉案上展開的臺灣仙山雲海畫卷、金簷瓊樓、白鶴、碧玉羅盤與青銅香爐封面大圖',
    },
    airCover: {
      src: '/og-air-xianxia.png',
      alt: 'VOL. 01 島嶼氣息（仙俠御劍）— 龍紋青玉案上展開的海外三仙島八卦玉框、青銅煉丹爐、暗紫劫雲雷霧與御劍靈脈之臺灣空品封面',
    },
    powerCover: {
      src: '/og-power-xianxia.png',
      alt: 'VOL. 02 島嶼電流（仙俠御劍）— 碧玉風靈轉輪、南部聚靈金陣、靈泉瀑布仙塔與青金靈脈電網之臺灣仙山畫卷封面',
    },
  },
};

/**
 * 依主題識別碼取得該主題完整封面組合；若傳入未知或無效主題，安全降級回傳暖光紙雕（papercraft）預設封面。
 */
export function getThemeCovers(theme?: WorldThemeId | string | null): ThemeCoverSet {
  const safeTheme = resolveWorldTheme(theme);
  return THEME_COVERS[safeTheme] ?? THEME_COVERS.papercraft;
}

/**
 * 取得指定主題與版位（首頁大圖／島嶼氣息封面／島嶼電流封面）之封面資源與無障礙替代文字。
 */
export function getThemeCoverAsset(
  theme: WorldThemeId | string | null | undefined,
  slot: ThemeCoverSlot
): ThemeCoverAsset {
  return getThemeCovers(theme)[slot];
}

/**
 * 取得指定版位之安全降級封面（固定為暖光紙雕預設圖檔），供前端 onError 破圖防護使用。
 */
export function getFallbackCoverAsset(slot: ThemeCoverSlot): ThemeCoverAsset {
  return THEME_COVERS.papercraft[slot];
}

/**
 * 將專冊識別碼（'air' | 'power'）映射為封面資源槽位鍵值。
 */
export function getVolumeCoverSlot(volumeId: 'air' | 'power'): 'airCover' | 'powerCover' {
  return volumeId === 'power' ? 'powerCover' : 'airCover';
}

/**
 * 取得指定專冊於目前主題下的封面圖路徑、無障礙替代文字與破圖降級路徑（供首頁書卡與全域 3D 翻書轉場共用）。
 */
export function getVolumeCoverForTheme(
  volumeId: 'air' | 'power',
  theme?: WorldThemeId | string | null
): { src: string; alt: string; fallbackSrc: string; fallbackAlt: string } {
  const slot = getVolumeCoverSlot(volumeId);
  const current = getThemeCoverAsset(theme, slot);
  const fallback = getFallbackCoverAsset(slot);
  return {
    src: current.src,
    alt: current.alt,
    fallbackSrc: fallback.src,
    fallbackAlt: fallback.alt,
  };
}
