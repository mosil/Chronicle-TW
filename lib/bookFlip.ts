import { getVolumeCoverForTheme } from './themeCovers';
import type { WorldThemeId } from './types';

export type BookVolumeId = 'air' | 'power';

export interface BookVolumeSpec {
  id: BookVolumeId;
  volumeTag: string;
  title: string;
  titlePageHeading: string;
  subtitle: string;
  href: '/air' | '/power';
  coverSrc: string;
  coverAlt: string;
  fallbackCoverSrc: string;
  ctaLabel: typeof BOOK_CARD_CTA_LABEL;
  spineCode: string;
  editionNote: string;
}

export interface BookOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export type BookFlipPhase = 'idle' | 'lifting' | 'opening' | 'curtain' | 'revealing';

export const BOOK_CARD_CTA_LABEL = '翻開' as const;

/** 步驟 1：原位起飛並滑移居中時長（毫秒） */
export const BOOK_LIFT_DURATION_MS = 260;

/** 步驟 2：居中 3D 翻開封面並展開滿版扉頁簾幕時長（毫秒，260 + 460 = 720ms） */
export const BOOK_OPEN_TO_CURTAIN_MS = 460;

/** 進入滿版扉頁並觸發 router.push 的累計時間點（毫秒） */
export const BOOK_FLIP_NAVIGATE_DELAY_MS = BOOK_LIFT_DURATION_MS + BOOK_OPEN_TO_CURTAIN_MS;

/** 步驟 3：偵測目標路由就緒後，等待新頁面首幀繪製完成再淡出的緩衝時長（毫秒） */
export const BOOK_REVEAL_SETTLE_MS = 85;

/** 步驟 3：滿版扉頁柔和淡出揭曉目標頁時長（毫秒） */
export const BOOK_REVEAL_FADE_MS = 320;

/** 防卡死安全保底超時（毫秒）：無論發生任何網路或路由異常皆強制解除遮罩 */
export const BOOK_FLIP_SAFETY_TIMEOUT_MS = 4000;

export const CHRONICLE_BOOK_VOLUMES: readonly BookVolumeSpec[] = [
  {
    id: 'air',
    volumeTag: 'VOL. 01',
    title: '《島嶼氣息》臺灣空品立體紙雕圖誌',
    titlePageHeading: 'VOL. 01｜島嶼氣息',
    subtitle: '臺灣 22 縣市空氣品質、健康體感與時空對比立體圖誌',
    href: '/air',
    coverSrc: '/og-cover.jpg',
    coverAlt: 'VOL. 01 島嶼氣息 — 臺灣空品立體書紙雕地圖封面',
    fallbackCoverSrc: '/og-cover.jpg',
    ctaLabel: BOOK_CARD_CTA_LABEL,
    spineCode: 'CH-TW · 01',
    editionNote: 'POP-UP AIR QUALITY ATLAS',
  },
  {
    id: 'power',
    volumeTag: 'VOL. 02',
    title: '《島嶼電流》臺灣電力結構與能源轉型圖誌',
    titlePageHeading: 'VOL. 02｜島嶼電流',
    subtitle: '全臺即時發電結構、日夜鴨子曲線與能源轉型立體圖譜',
    href: '/power',
    coverSrc: '/og-power.png',
    coverAlt: 'VOL. 02 島嶼電流 — 臺灣能源電力結構與電網轉型立體紙雕地圖封面',
    fallbackCoverSrc: '/og-power.png',
    ctaLabel: BOOK_CARD_CTA_LABEL,
    spineCode: 'CH-TW · 02',
    editionNote: 'POP-UP POWER GRID ATLAS',
  },
] as const;

/**
 * 解析 3D 翻書轉場應使用的目前主題封面與安全降級圖檔，確保翻開當下與書冊卡片 100% 一致。
 */
export function resolveBookFlipCover(
  id: BookVolumeId,
  worldTheme?: WorldThemeId | string | null
): { src: string; alt: string; fallbackSrc: string } {
  const cover = getVolumeCoverForTheme(id, worldTheme);
  return {
    src: cover.src,
    alt: cover.alt,
    fallbackSrc: cover.fallbackSrc,
  };
}

export function getBookVolumeSpec(
  id: BookVolumeId,
  worldTheme: WorldThemeId = 'papercraft'
): BookVolumeSpec {
  const base = CHRONICLE_BOOK_VOLUMES.find((v) => v.id === id) ?? CHRONICLE_BOOK_VOLUMES[0];
  const cover = resolveBookFlipCover(base.id, worldTheme);
  return {
    ...base,
    coverSrc: cover.src,
    coverAlt: cover.alt,
    fallbackCoverSrc: cover.fallbackSrc,
  };
}

export interface BookFlipStageGeometry {
  targetWidth: number;
  targetHeight: number;
  initialX: number;
  initialY: number;
  initialScaleX: number;
  initialScaleY: number;
}

/**
 * 計算 FLIP 原位起飛至視窗正中央的精準位移與縮放比例：
 * 讓 3D 書本在啟動當下 100% 重疊於被點擊書卡的螢幕位置，再平滑浮移居中。
 */
export function computeBookFlipStageGeometry(
  originRect: BookOriginRect | null,
  viewport: ViewportSize
): BookFlipStageGeometry {
  const vw = Math.max(320, viewport.width);
  const vh = Math.max(480, viewport.height);

  const targetWidth = Math.round(Math.min(380, Math.max(256, vw * 0.3)));
  const targetHeight = Math.round(Math.min(430, Math.max(300, targetWidth * 1.12, vh * 0.44)));

  if (!originRect || originRect.width <= 0 || originRect.height <= 0) {
    return {
      targetWidth,
      targetHeight,
      initialX: 0,
      initialY: 16,
      initialScaleX: 0.92,
      initialScaleY: 0.92,
    };
  }

  const originCenterX = originRect.left + originRect.width / 2;
  const originCenterY = originRect.top + originRect.height / 2;
  const viewportCenterX = vw / 2;
  const viewportCenterY = vh / 2;

  const initialX = Math.round((originCenterX - viewportCenterX) * 10) / 10;
  const initialY = Math.round((originCenterY - viewportCenterY) * 10) / 10;
  const initialScaleX = Math.max(0.45, Math.min(2.1, originRect.width / targetWidth));
  const initialScaleY = Math.max(0.45, Math.min(2.1, originRect.height / targetHeight));

  return {
    targetWidth,
    targetHeight,
    initialX,
    initialY,
    initialScaleX: Math.round(initialScaleX * 1000) / 1000,
    initialScaleY: Math.round(initialScaleY * 1000) / 1000,
  };
}

/**
 * 正規化路由路徑（移除尾端斜線以相容靜態匯出 /air/ 與 /air），用於精準比對目標頁就緒。
 */
export function normalizeRoutePath(pathname: string | null | undefined): string {
  if (!pathname) return '/';
  const cleaned = pathname.split('?')[0].split('#')[0].trim();
  if (!cleaned || cleaned === '/') return '/';
  return cleaned.replace(/\/+$/, '') || '/';
}

/**
 * 判斷全域翻書遮罩是否已滿足「目標路由就緒」條件，可以進入柔和揭曉階段：
 * 嚴格要求處於滿版扉頁（curtain）狀態，且實際 pathname 已抵達目標路由。
 */
export function canReleaseBookCurtain(params: {
  phase: BookFlipPhase;
  currentPathname: string | null | undefined;
  targetHref: string | null | undefined;
}): boolean {
  if (params.phase !== 'curtain') return false;
  if (!params.targetHref) return false;
  return normalizeRoutePath(params.currentPathname) === normalizeRoutePath(params.targetHref);
}

export interface ClickModifierLike {
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  defaultPrevented?: boolean;
}

/**
 * 判斷是否應攔截點擊以播放 3D 翻書轉場：
 * 僅攔截「未搭配修飾鍵的滑鼠主鍵（左鍵）點擊」，完整保留 Cmd/Ctrl+點擊、中鍵或右鍵另開新分頁等瀏覽器原生行為。
 */
export function shouldInterceptBookClick(event: ClickModifierLike): boolean {
  if (event.defaultPrevented) return false;
  if (typeof event.button === 'number' && event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  return true;
}

export interface MediaQueryWindowLike {
  matchMedia?: (query: string) => { matches: boolean };
}

/**
 * 偵測作業系統或瀏覽器是否啟用「減少動態效果（prefers-reduced-motion: reduce）」
 */
export function prefersReducedMotion(win?: MediaQueryWindowLike | null): boolean {
  const target =
    win !== undefined ? win : typeof window !== 'undefined' ? window : null;
  if (!target || typeof target.matchMedia !== 'function') return false;
  try {
    return Boolean(target.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

export type BookNavigationAction = 'native' | 'ignore' | 'instant' | 'animate';

/**
 * 決定點擊精裝書冊卡片或「翻開」按鈕後的導覽策略：
 * - 'native'  : 修飾鍵或非左鍵點擊，交由瀏覽器原生 <a> 行為處理（如另開新分頁）
 * - 'ignore'  : 正在播放翻書動畫中，防呆忽略重複點擊
 * - 'instant' : 使用者啟用 prefers-reduced-motion，跳過 3D 動畫直接切換路由
 * - 'animate' : 播放全域 FLIP 浮移居中 3D 精裝翻書轉場並於目標頁就緒後揭開
 */
export function resolveBookNavigationAction(params: {
  event: ClickModifierLike;
  isFlipping: boolean;
  reducedMotion: boolean;
}): BookNavigationAction {
  if (!shouldInterceptBookClick(params.event)) {
    return 'native';
  }
  if (params.isFlipping) {
    return 'ignore';
  }
  if (params.reducedMotion) {
    return 'instant';
  }
  return 'animate';
}
