import type { FontScaleId } from './preferences';

export const FONT_SCALE_MULTIPLIERS: Record<FontScaleId, number> = {
  normal: 1,
  large: 1.22,
  xlarge: 1.45,
};

export const SVG_FONT_SCALE_MULTIPLIERS = FONT_SCALE_MULTIPLIERS;

export function getFontScaleMultiplier(scale: FontScaleId): number {
  return FONT_SCALE_MULTIPLIERS[scale] ?? 1;
}

/**
 * 計算 SVG 內部標籤之有效字級：
 * - 依據使用者的三段字級設定（標準 1.0 / 大字 1.22 / 特大 1.45）同步放大，
 *   補償手機窄螢幕 SVG viewBox 縮放後的肉眼縮小效果
 * - 若有提供地圖細節縮放係數（detailScale），亦一併乘入並套用安全上下限
 */
export function computeEffectiveSvgFontSize(
  baseSize: number,
  fontScale: FontScaleId,
  options?: {
    detailScale?: number;
    minSize?: number;
    maxSize?: number;
  }
): number {
  const multiplier = getFontScaleMultiplier(fontScale);
  const detailScale = options?.detailScale ?? 1;
  const raw = baseSize * multiplier * detailScale;
  const minSize = options?.minSize ?? 0;
  const maxSize = options?.maxSize ?? Number.POSITIVE_INFINITY;
  const clamped = Math.max(minSize, Math.min(maxSize, raw));
  return Number(clamped.toFixed(2));
}

const CJK_FULLWIDTH_PATTERN = /[\u2E80-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/;
const NARROW_PUNCT_PATTERN = /[\s·・:.,|/\-()[\]]/;

/**
 * 精確估算中英混排字串之字寬單位數（全形中文約 1.0em、半形英數約 0.62em、窄標點約 0.42em）。
 */
export function estimateTextUnits(text: string): number {
  let units = 0;
  for (const ch of text) {
    if (CJK_FULLWIDTH_PATTERN.test(ch)) {
      units += 1.0;
    } else if (NARROW_PUNCT_PATTERN.test(ch)) {
      units += 0.44;
    } else {
      units += 0.64;
    }
  }
  return Number(units.toFixed(2));
}

export interface SvgPillMetrics {
  width: number;
  height: number;
  padX: number;
  padY: number;
  textWidth: number;
}

/**
 * 依據文字內容與有效字級動態計算 SVG 膠囊框寬高與內距，避免大字級文字截斷或爆框。
 */
export function estimateSvgPillMetrics(
  text: string,
  fontSize: number,
  options?: {
    padX?: number;
    padY?: number;
    minWidth?: number;
    minHeight?: number;
    leadingIconWidth?: number;
  }
): SvgPillMetrics {
  const safeFontSize = Math.max(4, fontSize);
  const padX = options?.padX ?? safeFontSize * 0.65;
  const padY = options?.padY ?? safeFontSize * 0.34;
  const leadingIconWidth = options?.leadingIconWidth ?? 0;
  const textWidth = estimateTextUnits(text) * safeFontSize;
  const width = Math.max(
    options?.minWidth ?? 0,
    textWidth + leadingIconWidth + padX * 2
  );
  const height = Math.max(
    options?.minHeight ?? 0,
    safeFontSize * 1.24 + padY * 2
  );

  return {
    width: Number(width.toFixed(1)),
    height: Number(height.toFixed(1)),
    padX: Number(padX.toFixed(1)),
    padY: Number(padY.toFixed(1)),
    textWidth: Number(textWidth.toFixed(1)),
  };
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type LabelDirection =
  | 'top'
  | 'bottom'
  | 'right'
  | 'left'
  | 'top-right'
  | 'bottom-right'
  | 'top-left'
  | 'bottom-left';

export interface MapLabelItem {
  id: string;
  anchorX: number;
  anchorY: number;
  text: string;
  fontSize: number;
  /** 優先級越高者越先占位（例如 AQI 越高或重點測站優先保留完整膠囊） */
  priority: number;
  padX?: number;
  padY?: number;
  minWidth?: number;
  minHeight?: number;
  leadingIconWidth?: number;
  preferredDirection?: LabelDirection;
}

export interface MapLabelLayoutOptions {
  /** 標籤框與錨點之間的基礎間距 */
  anchorGap?: number;
  /** 兩個標籤框之間最少保留的安全邊距 */
  collisionPadding?: number;
  /** 可選的避讓範圍邊界（避免標籤超出視窗） */
  bounds?: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
  /** 既有障礙物邊界框（例如發電廠徽章或標題框） */
  obstacles?: BoundingBox[];
  /** 無法找到不重疊位置時，是否將次要標籤折疊為精簡點狀模式（仍可點擊檢視詳情） */
  allowCompactFallback?: boolean;
}

export interface PlacedMapLabel {
  id: string;
  anchorX: number;
  anchorY: number;
  text: string;
  fontSize: number;
  priority: number;
  boxX: number;
  boxY: number;
  width: number;
  height: number;
  textX: number;
  textY: number;
  direction: LabelDirection;
  /** 若為 true，代表空間過度密集，畫面應改以精簡標記呈現且保留點擊詳情互動 */
  compact: boolean;
  /** 若為 true，代表標籤因防重疊已自動偏移至替代方位 */
  displaced: boolean;
}

const DEFAULT_DIRECTIONS: LabelDirection[] = [
  'top',
  'bottom',
  'right',
  'left',
  'top-right',
  'bottom-right',
  'top-left',
  'bottom-left',
];

function boxesOverlap(a: BoundingBox, b: BoundingBox, pad: number): boolean {
  return !(
    a.x + a.width + pad <= b.x ||
    b.x + b.width + pad <= a.x ||
    a.y + a.height + pad <= b.y ||
    b.y + b.height + pad <= a.y
  );
}

function isWithinBounds(
  box: BoundingBox,
  bounds?: MapLabelLayoutOptions['bounds']
): boolean {
  if (!bounds) return true;
  return (
    box.x >= bounds.minX &&
    box.y >= bounds.minY &&
    box.x + box.width <= bounds.maxX &&
    box.y + box.height <= bounds.maxY
  );
}

function computeCandidateBox(
  anchorX: number,
  anchorY: number,
  width: number,
  height: number,
  gap: number,
  direction: LabelDirection
): BoundingBox {
  switch (direction) {
    case 'top':
      return { x: anchorX - width / 2, y: anchorY - gap - height, width, height };
    case 'bottom':
      return { x: anchorX - width / 2, y: anchorY + gap, width, height };
    case 'right':
      return { x: anchorX + gap, y: anchorY - height / 2, width, height };
    case 'left':
      return { x: anchorX - gap - width, y: anchorY - height / 2, width, height };
    case 'top-right':
      return { x: anchorX + gap * 0.72, y: anchorY - gap * 0.72 - height, width, height };
    case 'bottom-right':
      return { x: anchorX + gap * 0.72, y: anchorY + gap * 0.72, width, height };
    case 'top-left':
      return { x: anchorX - gap * 0.72 - width, y: anchorY - gap * 0.72 - height, width, height };
    case 'bottom-left':
      return { x: anchorX - gap * 0.72 - width, y: anchorY + gap * 0.72, width, height };
  }
}

/**
 * 確定性 2D 標籤防重疊演算法：
 * 1. 依優先級由高到低排序（同分以 id 字典序穩定排序）
 * 2. 依序嘗試主方位與多方位偏移（近距與次距兩圈）
 * 3. 若大字／特大字級在密集區（如臺中、雙北）仍無非重疊空位，則將次要測站標記為 compact: true，
 *    確保畫面清爽不疊字且測站點位仍可點擊開啟詳情氣泡卡。
 */
export function layoutMapLabels(
  items: readonly MapLabelItem[],
  options: MapLabelLayoutOptions = {}
): PlacedMapLabel[] {
  const sorted = [...items].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.id.localeCompare(b.id);
  });

  const collisionPadding = options.collisionPadding ?? 2;
  const allowCompactFallback = options.allowCompactFallback ?? true;
  const occupied: BoundingBox[] = [...(options.obstacles ?? [])];
  const results: PlacedMapLabel[] = [];

  for (const item of sorted) {
    const metrics = estimateSvgPillMetrics(item.text, item.fontSize, {
      padX: item.padX,
      padY: item.padY,
      minWidth: item.minWidth,
      minHeight: item.minHeight,
      leadingIconWidth: item.leadingIconWidth,
    });

    const baseGap = options.anchorGap ?? Math.max(4, item.fontSize * 0.65);
    const primaryDir: LabelDirection = item.preferredDirection ?? 'top';
    const orderedDirs: LabelDirection[] = [
      primaryDir,
      ...DEFAULT_DIRECTIONS.filter((d) => d !== primaryDir),
    ];

    let placedBox: BoundingBox | null = null;
    let placedDir: LabelDirection = primaryDir;
    let displaced = false;

    const gapMultipliers = [1, 1.55];
    outer: for (let ringIdx = 0; ringIdx < gapMultipliers.length; ringIdx++) {
      const gap = baseGap * gapMultipliers[ringIdx];
      for (let dirIdx = 0; dirIdx < orderedDirs.length; dirIdx++) {
        const dir = orderedDirs[dirIdx];
        const candidate = computeCandidateBox(
          item.anchorX,
          item.anchorY,
          metrics.width,
          metrics.height,
          gap,
          dir
        );

        if (!isWithinBounds(candidate, options.bounds)) continue;
        const hasCollision = occupied.some((box) =>
          boxesOverlap(candidate, box, collisionPadding)
        );
        if (!hasCollision) {
          placedBox = candidate;
          placedDir = dir;
          displaced = ringIdx > 0 || dirIdx > 0;
          break outer;
        }
      }
    }

    if (placedBox) {
      occupied.push(placedBox);
      results.push({
        id: item.id,
        anchorX: item.anchorX,
        anchorY: item.anchorY,
        text: item.text,
        fontSize: item.fontSize,
        priority: item.priority,
        boxX: Number(placedBox.x.toFixed(1)),
        boxY: Number(placedBox.y.toFixed(1)),
        width: metrics.width,
        height: metrics.height,
        textX: Number((placedBox.x + metrics.width / 2).toFixed(1)),
        textY: Number((placedBox.y + metrics.height / 2).toFixed(1)),
        direction: placedDir,
        compact: false,
        displaced,
      });
    } else if (allowCompactFallback) {
      const compactSize = Number(Math.max(6, item.fontSize * 0.8).toFixed(1));
      results.push({
        id: item.id,
        anchorX: item.anchorX,
        anchorY: item.anchorY,
        text: item.text,
        fontSize: item.fontSize,
        priority: item.priority,
        boxX: Number((item.anchorX - compactSize / 2).toFixed(1)),
        boxY: Number((item.anchorY - compactSize / 2).toFixed(1)),
        width: compactSize,
        height: compactSize,
        textX: item.anchorX,
        textY: item.anchorY,
        direction: primaryDir,
        compact: true,
        displaced: false,
      });
    } else {
      const fallbackBox = computeCandidateBox(
        item.anchorX,
        item.anchorY,
        metrics.width,
        metrics.height,
        baseGap,
        primaryDir
      );
      occupied.push(fallbackBox);
      results.push({
        id: item.id,
        anchorX: item.anchorX,
        anchorY: item.anchorY,
        text: item.text,
        fontSize: item.fontSize,
        priority: item.priority,
        boxX: Number(fallbackBox.x.toFixed(1)),
        boxY: Number(fallbackBox.y.toFixed(1)),
        width: metrics.width,
        height: metrics.height,
        textX: Number((fallbackBox.x + metrics.width / 2).toFixed(1)),
        textY: Number((fallbackBox.y + metrics.height / 2).toFixed(1)),
        direction: primaryDir,
        compact: false,
        displaced: false,
      });
    }
  }

  return results;
}
