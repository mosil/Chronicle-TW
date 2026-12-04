import { geoMercator, geoPath } from 'd3-geo';
import * as topojson from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import rough from 'roughjs';
import countiesTopoRaw from 'taiwan-atlas/counties-10t.json';
import { getZoneForCounty, normalizeCountyName } from './air-quality';
import type { AirQualityZoneId } from './types';

export const MAP_WIDTH = 620;
export const MAP_HEIGHT = 760;

export interface CountyProperties {
  COUNTYID: string;
  COUNTYCODE: string;
  COUNTYNAME: string;
  COUNTYENG: string;
}

export interface RoughStrokePath {
  d: string;
  strokeWidth: number;
}

export interface StampBox {
  countyId: 'Z' | 'W' | 'X';
  countyName: string;
  subtitle: string;
  x: number;
  y: number;
  width: number;
  height: number;
  outerStampPath: string;
  roughInnerPaths: RoughStrokePath[];
}

export interface MapViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProjectedCounty {
  id: string; // COUNTYID (e.g. 'A', 'B', 'X', 'W', 'Z')
  name: string; // Canonical name with 臺 (e.g. '臺北市')
  englishName: string;
  zone: AirQualityZoneId;
  isIslandStamp: boolean;
  stampCountyId?: 'Z' | 'W' | 'X';
  fillPath: string;
  roughStrokePaths: RoughStrokePath[];
  centroid: [number, number];
  bounds: [[number, number], [number, number]];
  /** 主體聚焦外框（自動排除如東沙／南沙等遠海小島，供點擊放大居中計算） */
  focusBounds: [[number, number], [number, number]];
}

export interface MountainPeakPoint {
  id: string;
  name: string;
  x: number;
  y: number;
  scale: number;
}

export interface MountainRidgeLayer {
  level: 1 | 2 | 3;
  path: string;
}

export interface MiniatureLandmark {
  id: string;
  kind: 'taipei101' | 'windmill' | 'tower85' | 'ferry';
  name: string;
  county: string;
  x: number;
  y: number;
}

export interface TaiwanMapGeometry {
  width: number;
  height: number;
  counties: ProjectedCounty[];
  countyByName: Record<string, ProjectedCounty>;
  stamps: StampBox[];
  mountainPeaks: MountainPeakPoint[];
  mountainLayers: MountainRidgeLayer[];
  landmarks: MiniatureLandmark[];
  mainIslandSilhouette: string;
  projectPoint: (lon: number, lat: number, countyName?: string) => [number, number] | null;
  getZoneViewBox: (zone: AirQualityZoneId, focusedCounty: string | null) => MapViewBox;
}

/**
 * 計算點擊縣市聚焦之 SVG viewBox：
 * 1. 讓目標縣市主體（無論花蓮／高雄等大縣市、臺北／基隆／嘉義市等小市區，或離島郵票框）
 *    佔地圖畫布約 55%–65%（預設 60%）黃金視覺比例。
 * 2. 以主體中心 (cx, cy) 精準置中於畫面正中央，不做 [0, MAP_WIDTH] 貼邊截斷，
 *    搭配底層延伸畫布背景，確保邊界縣市與離島郵票框都能完美居中零破圖。
 */
export function computeCountySpotlightViewBox(
  bounds: [[number, number], [number, number]],
  canvasWidth = MAP_WIDTH,
  canvasHeight = MAP_HEIGHT,
  targetOccupancy = 0.6
): MapViewBox {
  const defaultBox: MapViewBox = { x: 0, y: 0, width: canvasWidth, height: canvasHeight };
  const safeOcc = Math.max(0.55, Math.min(0.65, targetOccupancy));
  const rawW = Math.max(12, bounds[1][0] - bounds[0][0]);
  const rawH = Math.max(12, bounds[1][1] - bounds[0][1]);
  const aspect = canvasWidth / canvasHeight;

  let bw = rawW / safeOcc;
  let bh = rawH / safeOcc;

  if (bw / bh > aspect) {
    bh = bw / aspect;
  } else {
    bw = bh * aspect;
  }

  if (bw >= canvasWidth || bh >= canvasHeight) {
    return defaultBox;
  }

  const cx = (bounds[0][0] + bounds[1][0]) / 2;
  const cy = (bounds[0][1] + bounds[1][1]) / 2;

  return {
    x: Math.round((cx - bw / 2) * 100) / 100,
    y: Math.round((cy - bh / 2) * 100) / 100,
    width: Math.round(bw * 100) / 100,
    height: Math.round(bh * 100) / 100,
  };
}

/**
 * 在兩個 SVG viewBox 之間線性內插（保留供純函式工具與既有測試相容）。
 */
export function interpolateViewBox(from: MapViewBox, to: MapViewBox, t: number): MapViewBox {
  const k = Math.max(0, Math.min(1, t));
  const lerp = (a: number, b: number) => Math.round((a + (b - a) * k) * 100) / 100;
  return {
    x: lerp(from.x, to.x),
    y: lerp(from.y, to.y),
    width: lerp(from.width, to.width),
    height: lerp(from.height, to.height),
  };
}

export interface SpotlightCssTransform {
  scale: number;
  translateXPct: number;
  translateYPct: number;
  cssTransform: string;
}

/**
 * 將縣市聚焦 viewBox 換算為「固定 SVG viewBox ＋ 外層 GPU 硬體加速 CSS transform」參數：
 * 配合 transformOrigin: '0 0' 與 transform: translate3d(tx%, ty%, 0) scale(s)，
 * 讓地圖縮放完全由瀏覽器合成執行緒（Compositor）處理，杜絕手機版逐幀改寫 viewBox 導致的閃爍、填色消失與畫面撕裂。
 */
export function computeSpotlightCssTransform(
  targetViewBox: MapViewBox,
  canvasWidth = MAP_WIDTH,
  canvasHeight = MAP_HEIGHT
): SpotlightCssTransform {
  const safeW = Math.max(1, targetViewBox.width);
  const safeH = Math.max(1, targetViewBox.height);
  const scale = Math.round(Math.min(canvasWidth / safeW, canvasHeight / safeH) * 10000) / 10000;

  if (
    Math.abs(scale - 1) < 0.0005 &&
    Math.abs(targetViewBox.x) < 0.05 &&
    Math.abs(targetViewBox.y) < 0.05
  ) {
    return {
      scale: 1,
      translateXPct: 0,
      translateYPct: 0,
      cssTransform: 'translate3d(0%, 0%, 0) scale(1)',
    };
  }

  // 以目標 viewBox 中心點精準對齊視窗中心 (50%, 50%)
  const targetCenterX = targetViewBox.x + targetViewBox.width / 2;
  const targetCenterY = targetViewBox.y + targetViewBox.height / 2;
  const translateXPct = Math.round((50 - (targetCenterX / canvasWidth) * scale * 100) * 1000) / 1000;
  const translateYPct = Math.round((50 - (targetCenterY / canvasHeight) * scale * 100) * 1000) / 1000;

  return {
    scale,
    translateXPct,
    translateYPct,
    cssTransform: `translate3d(${translateXPct}%, ${translateYPct}%, 0) scale(${scale})`,
  };
}

/**
 * 將 MapViewBox 格式化為 SVG viewBox 字串。
 */
export function formatViewBox(box: MapViewBox): string {
  return `${box.x} ${box.y} ${box.width} ${box.height}`;
}

/**
 * 比較兩個 MapViewBox 是否在視覺精度（0.05px）內等同。
 */
export function areViewBoxesEqual(a: MapViewBox, b: MapViewBox, eps = 0.05): boolean {
  return (
    Math.abs(a.x - b.x) <= eps &&
    Math.abs(a.y - b.y) <= eps &&
    Math.abs(a.width - b.width) <= eps &&
    Math.abs(a.height - b.height) <= eps
  );
}

/**
 * 計算從任意目前 viewBox（fromBox）平順過渡到目標 viewBox（toBox）的相對 GPU CSS transform，
 * 供動靜分離縮放（動畫中 GPU 硬體加速、靜止後寫入真實 SVG viewBox 並歸零 transform）驗證與計算使用。
 */
export function computeRelativeViewBoxTransform(
  fromBox: MapViewBox,
  toBox: MapViewBox
): SpotlightCssTransform {
  const safeFromW = Math.max(1, fromBox.width);
  const safeFromH = Math.max(1, fromBox.height);
  const safeToW = Math.max(1, toBox.width);
  const safeToH = Math.max(1, toBox.height);

  if (areViewBoxesEqual(fromBox, toBox)) {
    return {
      scale: 1,
      translateXPct: 0,
      translateYPct: 0,
      cssTransform: 'translate3d(0%, 0%, 0) scale(1)',
    };
  }

  const scale = Math.round(Math.min(safeFromW / safeToW, safeFromH / safeToH) * 10000) / 10000;
  const toCenterX = toBox.x + toBox.width / 2;
  const toCenterY = toBox.y + toBox.height / 2;
  const relCx = (toCenterX - fromBox.x) / safeFromW;
  const relCy = (toCenterY - fromBox.y) / safeFromH;
  const translateXPct = Math.round((50 - relCx * scale * 100) * 1000) / 1000;
  const translateYPct = Math.round((50 - relCy * scale * 100) * 1000) / 1000;

  return {
    scale,
    translateXPct,
    translateYPct,
    cssTransform: `translate3d(${translateXPct}%, ${translateYPct}%, 0) scale(${scale})`,
  };
}

const STAMP_CONFIGS: {
  countyId: 'Z' | 'W' | 'X';
  countyName: string;
  subtitle: string;
  x: number;
  y: number;
  width: number;
  height: number;
  center: [number, number];
  scale: number;
}[] = [
  {
    countyId: 'Z',
    countyName: '連江縣',
    subtitle: '馬祖列嶼',
    x: 22,
    y: 26,
    width: 122,
    height: 100,
    center: [120.02, 26.18],
    scale: 13800,
  },
  {
    countyId: 'W',
    countyName: '金門縣',
    subtitle: '金門本島',
    x: 22,
    y: 142,
    width: 122,
    height: 100,
    center: [118.37, 24.445],
    scale: 20500,
  },
  {
    countyId: 'X',
    countyName: '澎湖縣',
    subtitle: '澎湖群島',
    x: 22,
    y: 258,
    width: 122,
    height: 100,
    center: [119.57, 23.565],
    scale: 13500,
  },
];

// Real approximate spine coordinates of Taiwan's Central & Snow Mountain ranges
const MOUNTAIN_PEAK_COORDS: { id: string; name: string; lon: number; lat: number; scale: number }[] = [
  { id: 'xueshan', name: '雪山', lon: 121.23, lat: 24.38, scale: 0.92 },
  { id: 'nanhu', name: '南湖大山', lon: 121.44, lat: 24.36, scale: 0.85 },
  { id: 'hehuan', name: '合歡山', lon: 121.28, lat: 24.14, scale: 0.88 },
  { id: 'nenggao', name: '能高山', lon: 121.26, lat: 23.95, scale: 0.95 },
  { id: 'danda', name: '丹大山', lon: 121.18, lat: 23.68, scale: 0.9 },
  { id: 'yushan', name: '玉山主峰', lon: 120.96, lat: 23.47, scale: 1.15 },
  { id: 'xiuguluan', name: '秀姑巒山', lon: 121.06, lat: 23.49, scale: 0.96 },
  { id: 'guanshan', name: '關山', lon: 120.91, lat: 23.22, scale: 0.92 },
  { id: 'beidawu', name: '北大武山', lon: 120.76, lat: 22.63, scale: 0.88 },
  { id: 'southern-spine', name: '南大武稜線', lon: 120.75, lat: 22.35, scale: 0.72 },
];

// Subtle centroid nudges for geographically tight or crescent-shaped counties so labels stay readable
const CENTROID_NUDGE: Record<string, [number, number]> = {
  臺北市: [0, -3],
  新北市: [12, 16],
  基隆市: [6, -6],
  新竹市: [-10, -2],
  新竹縣: [10, 4],
  嘉義市: [-3, -2],
  嘉義縣: [14, 4],
  彰化縣: [-6, 2],
  臺中市: [-4, 2],
  高雄市: [-10, 12],
};

/**
 * Generates an SVG postage-stamp perforated border path around a rectangle.
 */
function buildPostageStampPath(x: number, y: number, w: number, h: number): string {
  const step = 10;
  const r = 2.6;
  const parts: string[] = [`M ${x} ${y}`];

  // Top edge left -> right
  const hSteps = Math.max(4, Math.floor(w / step));
  const hStep = w / hSteps;
  for (let i = 0; i < hSteps; i += 1) {
    const x1 = x + i * hStep + hStep * 0.25;
    const x2 = x + i * hStep + hStep * 0.75;
    parts.push(`L ${x1.toFixed(1)} ${y}`);
    parts.push(`A ${r} ${r} 0 0 0 ${x2.toFixed(1)} ${y}`);
  }
  parts.push(`L ${x + w} ${y}`);

  // Right edge top -> bottom
  const vSteps = Math.max(4, Math.floor(h / step));
  const vStep = h / vSteps;
  for (let i = 0; i < vSteps; i += 1) {
    const y1 = y + i * vStep + vStep * 0.25;
    const y2 = y + i * vStep + vStep * 0.75;
    parts.push(`L ${x + w} ${y1.toFixed(1)}`);
    parts.push(`A ${r} ${r} 0 0 0 ${x + w} ${y2.toFixed(1)}`);
  }
  parts.push(`L ${x + w} ${y + h}`);

  // Bottom edge right -> left
  for (let i = hSteps - 1; i >= 0; i -= 1) {
    const x2 = x + i * hStep + hStep * 0.75;
    const x1 = x + i * hStep + hStep * 0.25;
    parts.push(`L ${x2.toFixed(1)} ${y + h}`);
    parts.push(`A ${r} ${r} 0 0 0 ${x1.toFixed(1)} ${y + h}`);
  }
  parts.push(`L ${x} ${y + h}`);

  // Left edge bottom -> top
  for (let i = vSteps - 1; i >= 0; i -= 1) {
    const y2 = y + i * vStep + vStep * 0.75;
    const y1 = y + i * vStep + vStep * 0.25;
    parts.push(`L ${x} ${y2.toFixed(1)}`);
    parts.push(`A ${r} ${r} 0 0 0 ${x} ${y1.toFixed(1)}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

let cachedGeometry: TaiwanMapGeometry | null = null;

export function getTaiwanMapGeometry(): TaiwanMapGeometry {
  if (cachedGeometry) return cachedGeometry;

  const topology = countiesTopoRaw as unknown as Topology<{
    counties: GeometryCollection<CountyProperties>;
  }>;

  const featureCollection = topojson.feature(
    topology,
    topology.objects.counties
  ) as unknown as FeatureCollection<Geometry, CountyProperties>;

  const islandIds = new Set(['Z', 'W', 'X']);
  const mainFeatures = featureCollection.features.filter(
    (f) => !islandIds.has(f.properties.COUNTYID)
  );

  const round2 = (n: number) => Math.round(n * 100) / 100;

  // 2D Douglas-Peucker simplification on projected SVG pixel coordinates
  const sqDistToSeg = (p: [number, number], a: [number, number], b: [number, number]) => {
    let x = a[0];
    let y = a[1];
    let dx = b[0] - x;
    let dy = b[1] - y;
    if (dx !== 0 || dy !== 0) {
      const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = b[0];
        y = b[1];
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }
    dx = p[0] - x;
    dy = p[1] - y;
    return dx * dx + dy * dy;
  };

  const simplifyPoints = (pts: [number, number][], sqTol: number): [number, number][] => {
    if (pts.length <= 3) return pts;
    const keep = new Uint8Array(pts.length);
    keep[0] = 1;
    keep[pts.length - 1] = 1;
    const stack: [number, number][] = [[0, pts.length - 1]];

    while (stack.length > 0) {
      const [first, last] = stack.pop()!;
      let maxSq = 0;
      let index = -1;
      for (let i = first + 1; i < last; i += 1) {
        const sq = sqDistToSeg(pts[i], pts[first], pts[last]);
        if (sq > maxSq) {
          index = i;
          maxSq = sq;
        }
      }
      if (maxSq > sqTol && index !== -1) {
        keep[index] = 1;
        stack.push([first, index], [index, last]);
      }
    }

    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i += 1) {
      if (keep[i]) out.push(pts[i]);
    }
    return out;
  };

  const featureToSimplifiedSvgPath = (
    feature: Feature<Geometry, CountyProperties>,
    projection: ReturnType<typeof geoMercator>,
    tolerancePx: number,
    minSpanPx: number,
    clipBounds?: { minX: number; minY: number; maxX: number; maxY: number }
  ): string => {
    const geom = feature.geometry;
    const polygons: number[][][][] =
      geom.type === 'Polygon'
        ? [geom.coordinates]
        : geom.type === 'MultiPolygon'
          ? geom.coordinates
          : [];

    const sqTol = tolerancePx * tolerancePx;
    const dParts: string[] = [];

    for (const poly of polygons) {
      for (let rIdx = 0; rIdx < poly.length; rIdx += 1) {
        const ring = poly[rIdx];
        const projected: [number, number][] = [];
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const coord of ring) {
          const pt = projection([coord[0], coord[1]]);
          if (!pt) continue;
          const rx = round2(pt[0]);
          const ry = round2(pt[1]);
          if (rx < minX) minX = rx;
          if (ry < minY) minY = ry;
          if (rx > maxX) maxX = rx;
          if (ry > maxY) maxY = ry;
          projected.push([rx, ry]);
        }

        // Skip microscopic coastal rocks smaller than minSpanPx to keep hand-inked contours clean
        if (maxX - minX < minSpanPx && maxY - minY < minSpanPx) continue;
        // Skip far-away outlier islets outside the stamp frame (e.g. Wuqiu for Kinmen) so SVG <g> hit-box stays flush
        if (
          clipBounds &&
          (maxX < clipBounds.minX ||
            minX > clipBounds.maxX ||
            maxY < clipBounds.minY ||
            minY > clipBounds.maxY)
        ) {
          continue;
        }
        if (projected.length < 3) continue;

        const simplified = simplifyPoints(projected, sqTol);
        if (simplified.length < 3) continue;

        const segs = simplified.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p[0]} ${p[1]}`);
        dParts.push(`${segs.join('')}Z`);
      }
    }

    return dParts.join(' ');
  };

  // Fit Taiwan main island generously on the right-center canvas, leaving upper-left for 3 island stamps
  const mainProjection = geoMercator().fitExtent(
    [
      [172, 30],
      [584, 724],
    ],
    {
      type: 'FeatureCollection',
      features: mainFeatures,
    }
  );
  const mainPathGen = geoPath(mainProjection).digits(2);

  const stampProjectionById = new Map<string, ReturnType<typeof geoMercator>>();
  const stampPathGenById = new Map<string, ReturnType<typeof geoPath>>();
  const generator = rough.generator();

  const stamps: StampBox[] = STAMP_CONFIGS.map((cfg, idx) => {
    const innerCenterX = cfg.x + cfg.width / 2;
    const innerCenterY = cfg.y + cfg.height / 2 + 4;
    const proj = geoMercator()
      .center(cfg.center)
      .scale(cfg.scale)
      .translate([innerCenterX, innerCenterY]);

    stampProjectionById.set(cfg.countyId, proj);
    stampPathGenById.set(cfg.countyId, geoPath(proj).digits(2));

    const innerDrawable = generator.rectangle(cfg.x + 6, cfg.y + 6, cfg.width - 12, cfg.height - 12, {
      roughness: 1.15,
      bowing: 0.9,
      stroke: '#3A342E',
      strokeWidth: 1.1,
      seed: 910 + idx * 37,
    });

    const roughInnerPaths = generator.toPaths(innerDrawable).map((p) => ({
      d: p.d,
      strokeWidth: p.strokeWidth ?? 1.1,
    }));

    return {
      countyId: cfg.countyId,
      countyName: cfg.countyName,
      subtitle: cfg.subtitle,
      x: cfg.x,
      y: cfg.y,
      width: cfg.width,
      height: cfg.height,
      outerStampPath: buildPostageStampPath(cfg.x, cfg.y, cfg.width, cfg.height),
      roughInnerPaths,
    };
  });

  const counties: ProjectedCounty[] = featureCollection.features.map((feature: Feature<Geometry, CountyProperties>) => {
    const id = feature.properties.COUNTYID;
    const name = normalizeCountyName(feature.properties.COUNTYNAME);
    const isIslandStamp = islandIds.has(id);
    const projection = isIslandStamp ? stampProjectionById.get(id)! : mainProjection;
    const pathGen = isIslandStamp ? stampPathGenById.get(id)! : mainPathGen;

    // Smooth simplified path for crisp watercolor fill & authentic hand-sketched Rough.js ink borders
    const stampCfg = isIslandStamp ? STAMP_CONFIGS.find((s) => s.countyId === id) : undefined;
    const stampClipBounds = stampCfg
      ? {
          minX: stampCfg.x - 6,
          minY: stampCfg.y - 6,
          maxX: stampCfg.x + stampCfg.width + 6,
          maxY: stampCfg.y + stampCfg.height + 6,
        }
      : undefined;
    const fillPath =
      featureToSimplifiedSvgPath(
        feature,
        projection,
        isIslandStamp ? 1.1 : 1.8,
        isIslandStamp ? 2.2 : 3.5,
        stampClipBounds
      ) ||
      pathGen(feature) ||
      '';

    const roughInputPath =
      featureToSimplifiedSvgPath(
        feature,
        projection,
        isIslandStamp ? 1.8 : 3.2,
        isIslandStamp ? 2.5 : 4.5
      ) || fillPath;

    const seed = id.charCodeAt(0) * 137 + 41;
    const roughDrawable = generator.path(roughInputPath, {
      roughness: isIslandStamp ? 0.95 : 1.15,
      bowing: 0.9,
      curveStepCount: 4,
      disableMultiStroke: true,
      stroke: '#2C2825',
      strokeWidth: isIslandStamp ? 1.1 : 1.3,
      seed,
    });

    const roughStrokePaths: RoughStrokePath[] = generator.toPaths(roughDrawable).map((p) => ({
      d: p.d,
      strokeWidth: p.strokeWidth ?? 1.35,
    }));

    let centroid: [number, number];
    let bounds: [[number, number], [number, number]];
    let focusBounds: [[number, number], [number, number]];

    if (isIslandStamp) {
      const stampCfg = STAMP_CONFIGS.find((s) => s.countyId === id)!;
      centroid = [
        round2(stampCfg.x + stampCfg.width / 2),
        round2(stampCfg.y + stampCfg.height / 2 + 4),
      ];
      bounds = [
        [stampCfg.x, stampCfg.y],
        [stampCfg.x + stampCfg.width, stampCfg.y + stampCfg.height],
      ];
      focusBounds = bounds;
    } else {
      const rawCentroid = pathGen.centroid(feature);
      const nudge = CENTROID_NUDGE[name] ?? [0, 0];
      centroid = [round2(rawCentroid[0] + nudge[0]), round2(rawCentroid[1] + nudge[1])];
      const rawBounds = pathGen.bounds(feature);
      bounds = [
        [round2(rawBounds[0][0]), round2(rawBounds[0][1])],
        [round2(rawBounds[1][0]), round2(rawBounds[1][1])],
      ];

      // 計算主體聚焦外框：以最大本島多邊形為核心，僅合併緊鄰本島的次多邊形，排除遠海小島（如高雄市東沙／南沙、屏東小琉球、臺東蘭嶼綠島等）
      const geom = feature.geometry;
      const polygons: number[][][][] =
        geom.type === 'Polygon'
          ? [geom.coordinates]
          : geom.type === 'MultiPolygon'
            ? geom.coordinates
            : [];

      interface PolyBox {
        minX: number;
        minY: number;
        maxX: number;
        maxY: number;
        area: number;
        span: number;
      }

      const polyBoxes: PolyBox[] = [];
      for (const poly of polygons) {
        const outerRing = poly[0];
        if (!outerRing || outerRing.length < 3) continue;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const coord of outerRing) {
          const pt = projection([coord[0], coord[1]]);
          if (!pt) continue;
          if (pt[0] < minX) minX = pt[0];
          if (pt[1] < minY) minY = pt[1];
          if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] > maxY) maxY = pt[1];
        }
        if (Number.isFinite(minX) && Number.isFinite(maxX)) {
          const w = Math.max(0, maxX - minX);
          const h = Math.max(0, maxY - minY);
          polyBoxes.push({
            minX,
            minY,
            maxX,
            maxY,
            area: w * h,
            span: Math.max(w, h),
          });
        }
      }

      if (polyBoxes.length > 0) {
        polyBoxes.sort((a, b) => b.area - a.area);
        const primary = polyBoxes[0];
        const maxGap = Math.max(18, primary.span * 0.28);
        let fMinX = primary.minX;
        let fMinY = primary.minY;
        let fMaxX = primary.maxX;
        let fMaxY = primary.maxY;

        for (let i = 1; i < polyBoxes.length; i += 1) {
          const pb = polyBoxes[i];
          if (pb.span < 4) continue;
          const dx =
            pb.maxX < primary.minX
              ? primary.minX - pb.maxX
              : pb.minX > primary.maxX
                ? pb.minX - primary.maxX
                : 0;
          const dy =
            pb.maxY < primary.minY
              ? primary.minY - pb.maxY
              : pb.minY > primary.maxY
                ? pb.minY - primary.maxY
                : 0;
          if (Math.hypot(dx, dy) <= maxGap) {
            fMinX = Math.min(fMinX, pb.minX);
            fMinY = Math.min(fMinY, pb.minY);
            fMaxX = Math.max(fMaxX, pb.maxX);
            fMaxY = Math.max(fMaxY, pb.maxY);
          }
        }

        focusBounds = [
          [round2(fMinX), round2(fMinY)],
          [round2(fMaxX), round2(fMaxY)],
        ];
      } else {
        focusBounds = bounds;
      }
    }

    return {
      id,
      name,
      englishName: feature.properties.COUNTYENG,
      zone: getZoneForCounty(name),
      isIslandStamp,
      stampCountyId: isIslandStamp ? (id as 'Z' | 'W' | 'X') : undefined,
      fillPath,
      roughStrokePaths,
      centroid,
      bounds,
      focusBounds,
    };
  });

  const countyByName: Record<string, ProjectedCounty> = {};
  for (const c of counties) {
    countyByName[c.name] = c;
  }

  const mountainPeaks: MountainPeakPoint[] = MOUNTAIN_PEAK_COORDS.map((peak) => {
    const pt = mainProjection([peak.lon, peak.lat]) ?? [380, 380];
    return {
      id: peak.id,
      name: peak.name,
      x: round2(pt[0]),
      y: round2(pt[1]),
      scale: peak.scale,
    };
  });

  // Compute seamless merged main-island outer silhouette for concentric papercut ocean bathymetry shelves
  const mainCountyGeometries = topology.objects.counties.geometries.filter(
    (g): g is Extract<typeof g, { type: 'Polygon' | 'MultiPolygon' }> => {
      if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') return false;
      const props = g.properties as Partial<CountyProperties> | undefined;
      return !islandIds.has(props?.COUNTYID ?? '');
    }
  );
  const mergedMainGeom = topojson.merge(topology, mainCountyGeometries) as unknown as Geometry;
  const mergedFeature: Feature<Geometry, CountyProperties> = {
    type: 'Feature',
    properties: {
      COUNTYID: 'TW',
      COUNTYCODE: '00000',
      COUNTYNAME: '臺灣本島',
      COUNTYENG: 'Taiwan',
    },
    geometry: mergedMainGeom,
  };
  const mainIslandSilhouette =
    featureToSimplifiedSvgPath(mergedFeature, mainProjection, 2.8, 45) ||
    mainPathGen(mergedFeature) ||
    '';

  // Sculpt 3 stacked topographic papercut ridge bands along Taiwan's Central Mountain Range spine
  const buildMountainBand = (lonLatRing: [number, number][]): string => {
    const pts = lonLatRing
      .map(([lon, lat]) => mainProjection([lon, lat]))
      .filter((p): p is [number, number] => Boolean(p))
      .map(([x, y]) => [round2(x), round2(y)] as [number, number]);
    if (pts.length < 3) return '';
    // Smooth quadratic midpoint loop for organic hand-cut cardstock contour curves
    const parts: string[] = [];
    const n = pts.length;
    const startMidX = round2((pts[n - 1][0] + pts[0][0]) / 2);
    const startMidY = round2((pts[n - 1][1] + pts[0][1]) / 2);
    parts.push(`M ${startMidX} ${startMidY}`);
    for (let i = 0; i < n; i += 1) {
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const midX = round2((curr[0] + next[0]) / 2);
      const midY = round2((curr[1] + next[1]) / 2);
      parts.push(`Q ${curr[0]} ${curr[1]} ${midX} ${midY}`);
    }
    parts.push('Z');
    return parts.join(' ');
  };

  const mountainLayers: MountainRidgeLayer[] = [
    {
      // Level 1: Slender organic foothill spine (~1500m contour) with realistic valley saddles
      level: 1,
      path: buildMountainBand([
        [121.48, 24.58],
        [121.52, 24.34],
        [121.44, 24.16],
        [121.45, 23.94],
        [121.34, 23.70],
        [121.30, 23.48],
        [121.18, 23.24],
        [121.12, 22.98],
        [120.98, 22.74],
        [120.90, 22.46],
        [120.79, 22.28],
        [120.73, 22.42],
        [120.79, 22.72],
        [120.86, 22.98],
        [120.85, 23.22],
        [120.93, 23.46],
        [120.95, 23.68],
        [121.05, 23.92],
        [121.08, 24.16],
        [121.22, 24.38],
        [121.34, 24.54],
      ]),
    },
    {
      // Level 2: Mid-alpine ridgeline (~2300m contour) carving Xueshan, Hehuan, Yushan, and Dawu massifs
      level: 2,
      path: buildMountainBand([
        [121.42, 24.47],
        [121.44, 24.22],
        [121.35, 24.02],
        [121.36, 23.82],
        [121.25, 23.60],
        [121.22, 23.38],
        [121.10, 23.16],
        [121.02, 22.90],
        [120.90, 22.64],
        [120.81, 22.52],
        [120.83, 22.76],
        [120.92, 23.02],
        [120.95, 23.26],
        [121.02, 23.50],
        [121.08, 23.74],
        [121.15, 23.98],
        [121.20, 24.22],
        [121.31, 24.42],
      ]),
    },
    {
      // Level 3: High summit crest (~3000m contour) along Taiwan's tallest alpine peaks
      level: 3,
      path: buildMountainBand([
        [121.34, 24.34],
        [121.34, 24.10],
        [121.26, 23.88],
        [121.21, 23.64],
        [121.12, 23.40],
        [121.03, 23.16],
        [120.92, 22.88],
        [120.88, 22.96],
        [120.95, 23.22],
        [121.02, 23.46],
        [121.11, 23.70],
        [121.18, 23.96],
        [121.25, 24.20],
      ]),
    },
  ];

  const projectPoint = (
    lon: number,
    lat: number,
    countyName?: string
  ): [number, number] | null => {
    const canonical = countyName ? normalizeCountyName(countyName) : undefined;
    if (canonical === '連江縣') {
      const pt = stampProjectionById.get('Z')?.([lon, lat]);
      return pt ? [round2(pt[0]), round2(pt[1])] : null;
    }
    if (canonical === '金門縣') {
      const pt = stampProjectionById.get('W')?.([lon, lat]);
      return pt ? [round2(pt[0]), round2(pt[1])] : null;
    }
    if (canonical === '澎湖縣') {
      const pt = stampProjectionById.get('X')?.([lon, lat]);
      return pt ? [round2(pt[0]), round2(pt[1])] : null;
    }
    const pt = mainProjection([lon, lat]);
    return pt ? [round2(pt[0]), round2(pt[1])] : null;
  };

  const getZoneViewBox = (zone: AirQualityZoneId, focusedCounty: string | null): MapViewBox => {
    const defaultBox: MapViewBox = { x: 0, y: 0, width: MAP_WIDTH, height: MAP_HEIGHT };

    if (focusedCounty) {
      const targetCounty = countyByName[normalizeCountyName(focusedCounty)];
      if (!targetCounty) return defaultBox;
      return computeCountySpotlightViewBox(targetCounty.focusBounds, MAP_WIDTH, MAP_HEIGHT, 0.6);
    }

    if (zone === 'all') return defaultBox;

    const targets = counties.filter((c) => c.zone === zone);
    if (targets.length === 0) return defaultBox;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const t of targets) {
      minX = Math.min(minX, t.focusBounds[0][0]);
      minY = Math.min(minY, t.focusBounds[0][1]);
      maxX = Math.max(maxX, t.focusBounds[1][0]);
      maxY = Math.max(maxY, t.focusBounds[1][1]);
    }

    const aspect = MAP_WIDTH / MAP_HEIGHT;
    const pad = 54;
    let bw = Math.max(maxX - minX + pad * 2, 260);
    let bh = Math.max(maxY - minY + pad * 2, 320);

    if (bw / bh > aspect) {
      bh = bw / aspect;
    } else {
      bw = bh * aspect;
    }

    if (bw >= MAP_WIDTH || bh >= MAP_HEIGHT) {
      return defaultBox;
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const x = Math.max(0, Math.min(MAP_WIDTH - bw, cx - bw / 2));
    const y = Math.max(0, Math.min(MAP_HEIGHT - bh, cy - bh / 2));

    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      width: Math.round(bw * 10) / 10,
      height: Math.round(bh * 10) / 10,
    };
  };

  // Project iconic Taiwanese miniature papercut landmarks at real geographic coordinates
  const rawLandmarks: {
    id: string;
    kind: MiniatureLandmark['kind'];
    name: string;
    county: string;
    lon: number;
    lat: number;
  }[] = [
    {
      id: 'lm-taipei101',
      kind: 'taipei101',
      name: '臺北 101',
      county: '臺北市',
      lon: 121.5645,
      lat: 25.0339,
    },
    {
      id: 'lm-gaomei-windmills',
      kind: 'windmill',
      name: '中臺灣風車',
      county: '臺中市',
      lon: 120.548,
      lat: 24.308,
    },
    {
      id: 'lm-kaohsiung-85',
      kind: 'tower85',
      name: '高雄 85 大樓',
      county: '高雄市',
      lon: 120.3003,
      lat: 22.6115,
    },
    {
      id: 'lm-kaohsiung-ferry',
      kind: 'ferry',
      name: '高雄港渡輪',
      county: '高雄市',
      lon: 120.205,
      lat: 22.565,
    },
  ];

  const landmarks: MiniatureLandmark[] = rawLandmarks
    .map((lm) => {
      const pt = mainProjection([lm.lon, lm.lat]);
      if (!pt) return null;
      return {
        id: lm.id,
        kind: lm.kind,
        name: lm.name,
        county: lm.county,
        x: round2(pt[0]),
        y: round2(pt[1]),
      };
    })
    .filter((item): item is MiniatureLandmark => item !== null);

  cachedGeometry = {
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    counties,
    countyByName,
    stamps,
    mountainPeaks,
    mountainLayers,
    landmarks,
    mainIslandSilhouette,
    projectPoint,
    getZoneViewBox,
  };

  return cachedGeometry;
}
