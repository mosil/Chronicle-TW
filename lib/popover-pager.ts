export type CharacterPopoverPage = 0 | 1;

export interface PopoverPageMeta {
  index: CharacterPopoverPage;
  id: 'activities' | 'metrics';
  tabLabel: string;
  subtitle: string;
  ariaLabel: string;
}

export const CHARACTER_POPOVER_PAGES: readonly [PopoverPageMeta, PopoverPageMeta] = [
  {
    index: 0,
    id: 'activities',
    tabLabel: '生活建議',
    subtitle: '生活行動建議',
    ariaLabel: '切換至第 1 頁：生活行動建議',
  },
  {
    index: 1,
    id: 'metrics',
    tabLabel: '體感指標',
    subtitle: '即時空氣體感',
    ariaLabel: '切換至第 2 頁：即時空氣體感',
  },
] as const;

export const DEFAULT_CHARACTER_POPOVER_PAGE: CharacterPopoverPage = 0;

/** 水平觸控滑動觸發換頁之最小位移（px） */
export const POPOVER_SWIPE_THRESHOLD_PX = 40;

/**
 * 依據觸控起訖位移判斷是否觸發左右滑動換頁：
 * - 必須同時滿足水平位移絕對值 > threshold（預設 40px）且水平位移顯著大於垂直位移（|dx| > |dy|），
 *   避免誤截使用者垂直捲動手勢。
 * - 向左滑（dx < -threshold）切換至第 2 頁（1）；向右滑（dx > threshold）切回第 1 頁（0）。
 */
export function resolvePopoverSwipe(
  dx: number,
  dy: number,
  currentPage: CharacterPopoverPage,
  threshold: number = POPOVER_SWIPE_THRESHOLD_PX
): CharacterPopoverPage {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return currentPage;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX <= threshold || absX <= absY) {
    return currentPage;
  }
  if (dx < 0) {
    return 1;
  }
  return 0;
}

/**
 * 依方向鍵或左右按鈕步進頁碼（安全夾限於 0 與 1）。
 */
export function stepPopoverPage(
  currentPage: CharacterPopoverPage,
  delta: -1 | 1
): CharacterPopoverPage {
  const next = currentPage + delta;
  if (next <= 0) return 0;
  return 1;
}

/**
 * 依鍵盤按鍵解析目標頁碼；非翻頁按鍵回傳 null。
 */
export function resolvePopoverPageForKey(
  key: string,
  currentPage: CharacterPopoverPage
): CharacterPopoverPage | null {
  switch (key) {
    case 'ArrowRight':
      return stepPopoverPage(currentPage, 1);
    case 'ArrowLeft':
      return stepPopoverPage(currentPage, -1);
    case 'Home':
      return 0;
    case 'End':
      return 1;
    default:
      return null;
  }
}

export function getPopoverPageMeta(page: CharacterPopoverPage): PopoverPageMeta {
  return CHARACTER_POPOVER_PAGES[page];
}
