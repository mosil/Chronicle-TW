'use client';

import React, { useMemo } from 'react';
import {
  formatPollutantValue,
  formatWindCompass,
  getLevelIndex,
  getPollutantColor,
  normalizeCountyName,
  POLLUTANT_CONFIGS,
  STATION_TYPE_META,
} from '@/lib/air-quality';
import { SOURCES_AND_PLANTS } from '@/lib/dataset';
import {
  getTaiwanMapGeometry,
  MAP_HEIGHT,
  MAP_WIDTH,
  type MiniatureLandmark,
  type ProjectedCounty,
} from '@/lib/map-geometry';
import type {
  AirQualityZoneId,
  HourSnapshot,
  MapLayerToggles,
  PaletteMode,
  PollutantKey,
  PollutantReading,
  WorldThemeId,
} from '@/lib/types';

export interface CustomCountyVisualResult {
  fill: string;
  valueText: string;
  levelIndex: number;
  ariaText: string;
}

export interface WatercolorMapProps {
  mapId: string; // Unique prefix for SVG <defs> IDs across split/swipe maps
  snapshot: HourSnapshot | null;
  metric: PollutantKey;
  palette: PaletteMode;
  layers: MapLayerToggles;
  zone: AirQualityZoneId;
  focusedCounty: string | null;
  highlightedCounty?: string | null;
  hoveredCounty: string | null;
  onHoverCounty?: (countyName: string | null) => void;
  onSelectCounty?: (countyName: string) => void;
  interactive?: boolean;
  compact?: boolean;
  labelOverlay?: string;
  perspective3d?: boolean;
  customCountyVisual?: (
    countyName: string,
    reading: PollutantReading | undefined
  ) => CustomCountyVisualResult;
  hintText?: string;
  mapAriaLabel?: string;
  worldTheme?: WorldThemeId;
}

const WIND_TRAIL_COUNTIES = new Set([
  '新北市',
  '桃園市',
  '新竹縣',
  '苗栗縣',
  '臺中市',
  '彰化縣',
  '雲林縣',
  '臺南市',
  '高雄市',
  '屏東縣',
  '宜蘭縣',
  '花蓮縣',
  '臺東縣',
]);

const PLANT_LABEL_OFFSET: Record<string, { dx: number; dy: number; anchor: 'start' | 'end' }> = {
  linkou: { dx: -15, dy: -6, anchor: 'end' },
  datan: { dx: -15, dy: 4, anchor: 'end' },
  tongxiao: { dx: -15, dy: 4, anchor: 'end' },
  taichung: { dx: -15, dy: 4, anchor: 'end' },
  mailiao: { dx: -15, dy: 4, anchor: 'end' },
  hsinta: { dx: -15, dy: 4, anchor: 'end' },
  talin: { dx: -15, dy: 6, anchor: 'end' },
};

// Delicate intaglio sea waves etched onto the warm cotton watercolor map sheet
const INTAGLIO_WAVES: { x: number; y: number; scale: number }[] = [
  { x: 186, y: 184, scale: 0.9 },
  { x: 146, y: 392, scale: 1.0 },
  { x: 162, y: 554, scale: 0.92 },
  { x: 498, y: 120, scale: 0.85 },
  { x: 540, y: 320, scale: 0.96 },
  { x: 478, y: 552, scale: 0.88 },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Build a gracefully curving golden wind streamline centered at (cx, cy) along flowDeg */
function buildGoldenWindCurve(
  cx: number,
  cy: number,
  flowDeg: number,
  ws: number,
  curveSign: number
): { path: string; tipX: number; tipY: number; durationSec: number } {
  const rad = ((flowDeg - 90) * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  // Perpendicular vector for subtle graceful aerodynamic curve
  const px = -dy;
  const py = dx;

  const halfLen = Math.min(28, Math.max(15, 13 + ws * 2.1));
  const bend = Math.min(9, Math.max(4, 3.5 + ws * 0.6)) * curveSign;

  const x0 = round2(cx - dx * halfLen);
  const y0 = round2(cy - dy * halfLen);
  const ctrlX = round2(cx + px * bend);
  const ctrlY = round2(cy + py * bend);
  const x1 = round2(cx + dx * halfLen);
  const y1 = round2(cy + dy * halfLen);

  // Faster wind speeds visibly accelerate golden particle stream
  const durationSec = round2(Math.max(1.5, Math.min(4.8, 5.2 - ws * 0.42)));

  return {
    path: `M ${x0} ${y0} Q ${ctrlX} ${ctrlY} ${x1} ${y1}`,
    tipX: x1,
    tipY: y1,
    durationSec,
  };
}

function renderMiniatureLandmark(
  lm: MiniatureLandmark,
  amberHaloId: string,
  dimmed: boolean,
  isCastle: boolean,
  soulHaloId: string,
  bloodHaloId: string
) {
  if (isCastle) {
    return (
      <g
        key={lm.id}
        transform={`translate(${lm.x}, ${lm.y})`}
        opacity={dimmed ? 0.22 : 1}
        className="pointer-events-none"
      >
        {lm.kind === 'taipei101' ? (
          /* Gothic Spire Belltower (哥德尖塔鐘樓) */
          <g>
            <circle cx="0" cy="-14" r="16" fill={`url(#${soulHaloId})`} opacity="0.65" />
            <path
              d="M -4.2 2 L -3 -18 L 0 -29 L 3 -18 L 4.2 2 Z"
              transform="translate(3.2, 2.4) skewX(16)"
              fill="#07050C"
              opacity="0.45"
            />
            <path
              d="M -4.5 2 L -3.8 -5 L -4.6 -5 L -3.1 -11 L -3.8 -11 L -2.2 -17.5 L -2.8 -17.5 L -1.2 -23 L 0 -30 L 1.2 -23 L 2.8 -17.5 L 2.2 -17.5 L 3.8 -11 L 3.1 -11 L 4.6 -5 L 3.8 -5 L 4.5 2 Z"
              fill="#29223B"
              stroke="#B89962"
              strokeWidth="0.65"
              strokeLinejoin="round"
            />
            <path
              d="M 0 -30 L 1.2 -23 L 2.8 -17.5 L 2.2 -17.5 L 3.8 -11 L 3.1 -11 L 4.6 -5 L 3.8 -5 L 4.5 2 L 0 2 Z"
              fill="#141020"
              opacity="0.72"
            />
            {/* Gothic glowing arched belltower windows & spire beacon */}
            <circle cx="0" cy="-8" r="1.4" fill="#F43F5E" opacity="0.95" />
            <line x1="-1.1" y1="-14.5" x2="1.1" y2="-14.5" stroke="#7DE8FF" strokeWidth="0.95" />
            <line x1="-2.2" y1="-26.5" x2="2.2" y2="-26.5" stroke="#D8B878" strokeWidth="0.7" />
            <circle cx="0" cy="-30.2" r="4.5" fill={`url(#${soulHaloId})`} />
            <circle cx="0" cy="-30.2" r="1.45" fill="#E0FCFF" />
          </g>
        ) : lm.kind === 'windmill' ? (
          /* Silver Arcane Wind Vanes (秘銀魔導風車) */
          <g>
            {[
              { ox: -5.5, oy: 1, s: 0.92 },
              { ox: 4.5, oy: -2.5, s: 1.05 },
            ].map((t, idx) => (
              <g key={idx} transform={`translate(${t.ox}, ${t.oy}) scale(${t.s})`}>
                <circle cx="0" cy="-13" r="6.5" fill={`url(#${soulHaloId})`} opacity="0.58" />
                <path
                  d="M -1.1 0 L -0.45 -13 L 0.45 -13 L 1.1 0 Z"
                  fill="#2C243F"
                  stroke="#C8C2DA"
                  strokeWidth="0.55"
                />
                <g transform="translate(0, -13)">
                  <path d="M 0 0 L -1.1 -7.4 L 0.8 -6.6 Z" fill="#D5D0E6" stroke="#7A6D99" strokeWidth="0.35" />
                  <path d="M 0 0 L 6.4 3.4 L 5.2 4.8 Z" fill="#9E93BD" stroke="#645784" strokeWidth="0.35" />
                  <path d="M 0 0 L -5.9 4.3 L -6.5 2.9 Z" fill="#D5D0E6" stroke="#7A6D99" strokeWidth="0.35" />
                  <circle cx="0" cy="0" r="1.25" fill="#7DE8FF" />
                </g>
              </g>
            ))}
          </g>
        ) : lm.kind === 'tower85' ? (
          /* Obsidian Twin Citadel (黑曜雙塔要塞) */
          <g>
            <circle cx="0" cy="-12" r="15" fill={`url(#${bloodHaloId})`} opacity="0.72" />
            <path
              d="M -5 2 L -5 -10 L -2.6 -10 L -2.2 -19.5 L 0 -25.5 L 2.2 -19.5 L 2.6 -10 L 5 -10 L 5 2 L 2.1 2 L 2.1 -4.2 L -2.1 -4.2 L -2.1 2 Z"
              fill="#261E38"
              stroke="#B89962"
              strokeWidth="0.65"
              strokeLinejoin="round"
            />
            <path
              d="M 0 -25.5 L 2.2 -19.5 L 2.2 -10 L 5 -10 L 5 2 L 2.1 2 L 2.1 -4.2 L 0 -4.2 Z"
              fill="#120E1D"
              opacity="0.78"
            />
            <rect x="-1.1" y="-16" width="2.2" height="5.5" fill="#FF5C77" opacity="0.92" />
            <circle cx="0" cy="-25.8" r="4.2" fill={`url(#${bloodHaloId})`} />
            <circle cx="0" cy="-25.8" r="1.4" fill="#FFD1DC" />
          </g>
        ) : (
          /* River Styx Spectral Ghost Skiff (冥河幽靈小舟) */
          <g>
            <ellipse cx="0" cy="0" rx="14.5" ry="8" fill={`url(#${soulHaloId})`} opacity="0.78" />
            {/* Spectral cyan-violet River Styx wake */}
            <path
              d="M -12 3.5 Q -5.5 5.6 0 3.9 Q 5.5 5.6 12 3.5"
              fill="none"
              stroke="#7DE8FF"
              strokeWidth="0.9"
              strokeLinecap="round"
              opacity="0.88"
            />
            {/* Curved gothic prow & phantom hull */}
            <path
              d="M -8.2 -0.6 Q -7.2 3.4 -4.5 3.6 L 4.8 3.6 Q 7.8 3.2 8.8 -1.4 L 5.6 0.8 L -5.6 0.8 Z"
              fill="#1E2C3E"
              stroke="#7DE8FF"
              strokeWidth="0.65"
              strokeLinejoin="round"
              opacity="0.92"
            />
            {/* Tattered spectral sail / lantern mast */}
            <path
              d="M -1.4 0.8 L -1.4 -6.8 L 3.8 -1.6 Z"
              fill="#A5F3FC"
              fillOpacity="0.45"
              stroke="#7DE8FF"
              strokeWidth="0.55"
            />
            {/* Prow soul lantern */}
            <circle cx="7.4" cy="-1.4" r="3.8" fill={`url(#${soulHaloId})`} />
            <circle cx="7.4" cy="-1.4" r="1.25" fill="#ECFEFF" />
          </g>
        )}
      </g>
    );
  }

  return (
    <g
      key={lm.id}
      transform={`translate(${lm.x}, ${lm.y})`}
      opacity={dimmed ? 0.22 : 1}
      className="pointer-events-none"
    >
      {lm.kind === 'taipei101' ? (
        <g>
          {/* Warm tungsten lantern aura around Taipei 101 */}
          <circle cx="0" cy="-12" r="16" fill={`url(#${amberHaloId})`} opacity="0.85" />
          {/* Cast paper shadow to bottom-right */}
          <path
            d="M -3.5 2 L -2.2 -19 L 0 -26 L 2.2 -19 L 3.5 2 Z"
            transform="translate(3.5, 2.5) skewX(18)"
            fill="#2B1C0E"
            opacity="0.22"
          />
          {/* Layered bamboo-pagoda papercut silhouette */}
          <path
            d="M -4 2 L -3.2 -4 L -3.9 -4 L -2.8 -10 L -3.4 -10 L -2.3 -16 L -2.8 -16 L -1.5 -21 L 0 -27 L 1.5 -21 L 2.8 -16 L 2.3 -16 L 3.4 -10 L 2.8 -10 L 3.9 -4 L 3.2 -4 L 4 2 Z"
            fill="#FFF8E8"
            stroke="#7A5D38"
            strokeWidth="0.65"
            strokeLinejoin="round"
          />
          {/* Shaded eastern half for 3D folded paper craft depth */}
          <path
            d="M 0 -27 L 1.5 -21 L 2.8 -16 L 2.3 -16 L 3.4 -10 L 2.8 -10 L 3.9 -4 L 3.2 -4 L 4 2 L 0 2 Z"
            fill="#E3D2B4"
            opacity="0.72"
          />
          {/* Glowing golden window slits & spire beacon */}
          <line x1="-1.2" y1="-6" x2="1.2" y2="-6" stroke="#F5B841" strokeWidth="1" />
          <line x1="-1" y1="-12" x2="1" y2="-12" stroke="#F5B841" strokeWidth="0.95" />
          <line x1="-0.8" y1="-17.5" x2="0.8" y2="-17.5" stroke="#FDE68A" strokeWidth="0.9" />
          <circle cx="0" cy="-27.2" r="4.6" fill={`url(#${amberHaloId})`} />
          <circle cx="0" cy="-27.2" r="1.7" fill="#FFFDF0" />
        </g>
      ) : lm.kind === 'windmill' ? (
        <g>
          {/* Twin miniature papercut coastal windmills (Gaomei / Central Taiwan) */}
          {[
            { ox: -5.5, oy: 1, s: 0.92 },
            { ox: 4.5, oy: -2.5, s: 1.05 },
          ].map((t, idx) => (
            <g key={idx} transform={`translate(${t.ox}, ${t.oy}) scale(${t.s})`}>
              {/* Soft cast shadow */}
              <path
                d="M -0.8 0 L 0 -13 L 0.8 0 Z"
                transform="translate(2.2, 1.5) skewX(20)"
                fill="#2B1C0E"
                opacity="0.18"
              />
              {/* Warm golden hub halo */}
              <circle cx="0" cy="-13" r="6" fill={`url(#${amberHaloId})`} opacity="0.55" />
              {/* Tapered ivory paper mast */}
              <path
                d="M -1.1 0 L -0.45 -13 L 0.45 -13 L 1.1 0 Z"
                fill="#FFFBF2"
                stroke="#7E6749"
                strokeWidth="0.5"
              />
              {/* 3 crisp folded paper blades */}
              <g transform="translate(0, -13)">
                <path d="M 0 0 L -0.9 -7.2 L 0.6 -6.8 Z" fill="#FFFDF8" stroke="#8A7252" strokeWidth="0.35" />
                <path d="M 0 0 L 6.3 3.6 L 5.4 4.7 Z" fill="#F2E7D3" stroke="#8A7252" strokeWidth="0.35" />
                <path d="M 0 0 L -5.8 4.2 L -6.4 3.0 Z" fill="#FFFBF2" stroke="#8A7252" strokeWidth="0.35" />
                <circle cx="0" cy="0" r="1.15" fill="#F5C45E" />
              </g>
            </g>
          ))}
        </g>
      ) : lm.kind === 'tower85' ? (
        <g>
          {/* Kaohsiung 85 Sky Tower miniature papercut silhouette with golden lantern crown */}
          <circle cx="0" cy="-11" r="15" fill={`url(#${amberHaloId})`} opacity="0.85" />
          <path
            d="M -5 2 L -5 -10 L -2.6 -10 L -2.2 -19 L 0 -24 L 2.2 -19 L 2.6 -10 L 5 -10 L 5 2 Z"
            transform="translate(3, 2.2) skewX(16)"
            fill="#2B1C0E"
            opacity="0.22"
          />
          {/* Iconic twin-leg base bridging to central tower */}
          <path
            d="M -4.8 2 L -4.8 -9.5 L -2.2 -9.5 L -2.2 -18.5 L 0 -23.5 L 2.2 -18.5 L 2.2 -9.5 L 4.8 -9.5 L 4.8 2 L 2.1 2 L 2.1 -4.2 L -2.1 -4.2 L -2.1 2 Z"
            fill="#FFF8E8"
            stroke="#7A5D38"
            strokeWidth="0.65"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -23.5 L 2.2 -18.5 L 2.2 -9.5 L 4.8 -9.5 L 4.8 2 L 2.1 2 L 2.1 -4.2 L 0 -4.2 Z"
            fill="#DECBA9"
            opacity="0.72"
          />
          <rect x="-1.1" y="-15.5" width="2.2" height="5.5" fill="#F6BE4F" opacity="0.92" />
          <circle cx="0" cy="-23.6" r="4.4" fill={`url(#${amberHaloId})`} />
          <circle cx="0" cy="-23.6" r="1.55" fill="#FFFDF0" />
        </g>
      ) : (
        /* Kaohsiung Harbor Glowing Miniature Paper Ferry */
        <g>
          <ellipse cx="0" cy="0" rx="13" ry="7.5" fill={`url(#${amberHaloId})`} opacity="0.72" />
          {/* Delicate golden water wake */}
          <path
            d="M -11 3.4 Q -5 5.2 0 3.8 Q 5 5.2 11 3.4"
            fill="none"
            stroke="#F4C768"
            strokeWidth="0.85"
            strokeLinecap="round"
            opacity="0.82"
          />
          {/* Paper shadow */}
          <path d="M -6.5 2 L 7 2 L 5 4.2 L -5 4.2 Z" fill="#2B1C0E" opacity="0.2" />
          {/* Paper hull */}
          <path
            d="M -7 0.8 L 7.4 0.8 L 5.2 3.2 L -5.2 3.2 Z"
            fill="#FFF9EC"
            stroke="#7B5E3A"
            strokeWidth="0.55"
            strokeLinejoin="round"
          />
          {/* Upper cabin with glowing warm amber windows */}
          <rect
            x="-4.2"
            y="-2.4"
            width="7.8"
            height="3.2"
            rx="0.6"
            fill="#FFFDF7"
            stroke="#7B5E3A"
            strokeWidth="0.5"
          />
          <rect x="-2.8" y="-1.5" width="2" height="1.4" rx="0.2" fill="#F8C24E" />
          <rect x="0.4" y="-1.5" width="2" height="1.4" rx="0.2" fill="#F8C24E" />
          <circle cx="6.4" cy="0.4" r="3.4" fill={`url(#${amberHaloId})`} />
          <circle cx="6.4" cy="0.4" r="1.15" fill="#FFFDF0" />
        </g>
      )}
    </g>
  );
}

export default function WatercolorMap({
  mapId,
  snapshot,
  metric,
  palette,
  layers,
  zone,
  focusedCounty,
  highlightedCounty = null,
  hoveredCounty,
  onHoverCounty,
  onSelectCounty,
  interactive = true,
  compact = false,
  labelOverlay,
  perspective3d = false,
  customCountyVisual,
  hintText,
  mapAriaLabel,
  worldTheme = 'papercraft',
}: WatercolorMapProps) {
  const isCastle = worldTheme === 'castlevania';
  const geometry = useMemo(() => getTaiwanMapGeometry(), []);

  const normalizedFocus = focusedCounty ? normalizeCountyName(focusedCounty) : null;
  const normalizedHighlight = highlightedCounty ? normalizeCountyName(highlightedCounty) : null;
  const normalizedHover = hoveredCounty ? normalizeCountyName(hoveredCounty) : null;

  const viewBoxObj = useMemo(
    () => geometry.getZoneViewBox(zone, normalizedFocus),
    [geometry, zone, normalizedFocus]
  );
  const viewBox = `${viewBoxObj.x} ${viewBoxObj.y} ${viewBoxObj.width} ${viewBoxObj.height}`;
  const isZoomed = zone !== 'all' || Boolean(normalizedFocus);

  const mainCounties = useMemo(
    () => geometry.counties.filter((c) => !c.isIslandStamp),
    [geometry]
  );

  // Compute elevated counties (hovered/focused/highlighted) rendered in a non-interactive top pop-up layer
  // while keeping base hit-targets in stable DOM order so hovering never detaches nodes under the cursor
  const elevatedMainCounties = useMemo(() => {
    const names = new Set<string>();
    if (normalizedFocus) names.add(normalizedFocus);
    if (normalizedHighlight) names.add(normalizedHighlight);
    if (normalizedHover) names.add(normalizedHover);
    if (names.size === 0) return [];
    const list: ProjectedCounty[] = [];
    for (const name of names) {
      const match = mainCounties.find((c) => c.name === name);
      if (match) list.push(match);
    }
    return list;
  }, [mainCounties, normalizedHover, normalizedFocus, normalizedHighlight]);

  const stampCountyMap = useMemo(() => {
    const out: Record<string, ProjectedCounty> = {};
    for (const c of geometry.counties) {
      if (c.isIslandStamp && c.stampCountyId) {
        out[c.stampCountyId] = c;
      }
    }
    return out;
  }, [geometry]);

  const projectedPlants = useMemo(() => {
    return SOURCES_AND_PLANTS.powerPlants
      .map((plant) => {
        const pt = geometry.projectPoint(plant.lon, plant.lat, plant.county);
        if (!pt) return null;
        return { ...plant, point: pt };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);
  }, [geometry]);

  const focusedStations = useMemo(() => {
    if (!normalizedFocus) return [];
    return SOURCES_AND_PLANTS.stations
      .filter((st) => normalizeCountyName(st.county) === normalizedFocus)
      .map((st) => {
        const pt = geometry.projectPoint(st.lon, st.lat, st.county);
        if (!pt) return null;
        return { ...st, point: pt };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);
  }, [geometry, normalizedFocus]);

  const isCountyDimmed = (county: ProjectedCounty): boolean => {
    if (normalizedFocus) return county.name !== normalizedFocus;
    if (zone !== 'all') return county.zone !== zone;
    return false;
  };

  const handleCountyKeyDown = (e: React.KeyboardEvent, countyName: string) => {
    if (!interactive) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectCounty?.(countyName);
    }
  };

  // Strictly mapId-scoped SVG <defs> IDs so Split & Swipe maps never collide
  const cottonPaperBgId = `${mapId}-cotton-paper-bg`;
  const castleBgId = `${mapId}-castle-bg`;
  const paperGrainId = `${mapId}-cotton-grain`;
  const stoneGrainId = `${mapId}-stone-grain`;
  const watercolorWashId = `${mapId}-watercolor-wash`;
  const castleWashId = `${mapId}-castle-wash`;
  const amberHaloId = `${mapId}-amber-halo`;
  const emberGlowId = `${mapId}-ember-glow`;
  const brassGoldId = `${mapId}-brass-gold`;
  const silverGoldId = `${mapId}-silver-gold`;
  const soulHaloId = `${mapId}-soul-halo`;
  const bloodHaloId = `${mapId}-blood-halo`;
  const miasmaFillId = `${mapId}-miasma-fill`;
  const islandMaskId = `${mapId}-island-clip`;

  // Layered origami Central Mountain Range (Papercraft) vs Obsidian Ridge (Castlevania)
  const mountainFillByLevel: Record<
    1 | 2 | 3,
    { fill: string; opacity: number; shadowDx: number; shadowDy: number }
  > = isCastle
    ? {
        1: { fill: '#261F38', opacity: 0.62, shadowDx: 3.4, shadowDy: 4.5 },
        2: { fill: '#332A4A', opacity: 0.78, shadowDx: 2.6, shadowDy: 3.6 },
        3: { fill: '#453A63', opacity: 0.9, shadowDx: 2.0, shadowDy: 2.8 },
      }
    : {
        1: { fill: '#EFE6D5', opacity: 0.44, shadowDx: 3.2, shadowDy: 4.4 },
        2: { fill: '#F7F0E2', opacity: 0.62, shadowDx: 2.5, shadowDy: 3.5 },
        3: { fill: '#FFFBF2', opacity: 0.82, shadowDx: 1.9, shadowDy: 2.7 },
      };

  // Precompute which main counties need creeping miasma fog clips in Castlevania mode
  const miasmaCounties = useMemo(() => {
    if (!isCastle) return [];
    return mainCounties.filter((county) => {
      const reading = snapshot?.counties[county.name];
      const customVis = customCountyVisual
        ? customCountyVisual(county.name, reading)
        : null;
      const val = reading ? reading[metric] : undefined;
      const levelIdx = customVis ? customVis.levelIndex : getLevelIndex(metric, val);
      return levelIdx >= 2;
    });
  }, [isCastle, mainCounties, snapshot, customCountyVisual, metric]);

  // Regional sweeping offshore wind ribbons (reflecting prevailing Taiwan Strait monsoon / leeward flow)
  const offshoreWindTrails = useMemo(() => {
    if (!snapshot) return [];
    const northWind = snapshot.counties['新北市'] ?? snapshot.counties['桃園市'];
    const centralWind = snapshot.counties['彰化縣'] ?? snapshot.counties['臺中市'];
    const southWind = snapshot.counties['高雄市'] ?? snapshot.counties['屏東縣'];
    const eastWind = snapshot.counties['花蓮縣'] ?? snapshot.counties['宜蘭縣'];

    const anchors = [
      { id: 'offshore-n', cx: 214, cy: 158, r: northWind, sign: -1.1 },
      { id: 'offshore-nw', cx: 184, cy: 274, r: centralWind, sign: -0.9 },
      { id: 'offshore-sw', cx: 188, cy: 486, r: southWind, sign: 1.2 },
      { id: 'offshore-e', cx: 484, cy: 266, r: eastWind, sign: 0.85 },
    ];

    return anchors
      .filter((a) => Boolean(a.r))
      .map((a) => {
        const flowDeg = ((a.r!.wd + 180) % 360);
        const curve = buildGoldenWindCurve(a.cx, a.cy, flowDeg, a.r!.ws * 1.15, a.sign);
        return { id: a.id, ...curve };
      });
  }, [snapshot]);

  return (
    <div className={perspective3d ? 'map-tabletop-stage py-2' : ''}>
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-[#D8C9AE] bg-[#F7F0E2] castle:border-[#8F7448] castle:bg-[#1B1626] desk-map-sheet ${
          perspective3d ? 'map-tabletop-plane map-tabletop-tilted' : 'map-tabletop-plane'
        }`}
        data-testid={`watercolor-map-${mapId}`}
      >
        {labelOverlay ? (
          <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-md border border-[#CEBC9D] bg-[#FBF6EA]/96 px-2.5 py-1 text-xs font-mono font-semibold text-[#3B2B1E] shadow-[0_2px_0_#CBB99B,0_4px_10px_rgba(24,14,6,0.22)] castle:border-[#9A7C4C] castle:bg-[#161221]/95 castle:text-[#F0E2C4] castle:shadow-[0_2px_0_#09070F,0_6px_14px_rgba(0,0,0,0.65)]">
            {labelOverlay}
          </div>
        ) : null}

        <svg
          viewBox={viewBox}
          className="block h-auto w-full select-none"
          style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}
          role="img"
          aria-label={
            mapAriaLabel ??
            (isCastle
              ? `臺灣空氣品質惡魔城魔導古卷地圖 (${POLLUTANT_CONFIGS[metric].label})`
              : `臺灣空氣品質立體書紙雕水彩地圖 (${POLLUTANT_CONFIGS[metric].label})`)
          }
        >
          <defs>
            {isCastle ? (
              <>
                {/* Dark Aged Grimoire Scroll Parchment illuminated by Cold Moonlight */}
                <radialGradient id={castleBgId} cx="26%" cy="18%" r="92%" fx="20%" fy="14%">
                  <stop offset="0%" stopColor="#2A223D" />
                  <stop offset="44%" stopColor="#1C1629" />
                  <stop offset="84%" stopColor="#140F1F" />
                  <stop offset="100%" stopColor="#0D0915" />
                </radialGradient>

                {/* Subtle Cold Moonlight Bevel + Deep Abyssal Wash */}
                <linearGradient id={castleWashId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#C8C2DA" stopOpacity="0.16" />
                  <stop offset="48%" stopColor="#9D6BFF" stopOpacity="0.03" />
                  <stop offset="100%" stopColor="#08060D" stopOpacity="0.34" />
                </linearGradient>

                {/* Tarnished Bronze-Gold & Antique Silver Metallic Gradient */}
                <linearGradient id={silverGoldId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F2DFB4" />
                  <stop offset="45%" stopColor="#B89962" />
                  <stop offset="100%" stopColor="#6E5734" />
                </linearGradient>

                {/* Spectral Soul Cyan-Violet Halo */}
                <radialGradient id={soulHaloId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#D6FAFF" stopOpacity="0.92" />
                  <stop offset="42%" stopColor="#7DE8FF" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
                </radialGradient>

                {/* Blood Moon & Necrotic Furnace Crimson-Violet Halo */}
                <radialGradient id={bloodHaloId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FF7A90" stopOpacity="0.88" />
                  <stop offset="44%" stopColor="#C82848" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="#6D1E8C" stopOpacity="0" />
                </radialGradient>

                {/* Creeping Miasma Mist Radial Fill (Pure Vector, Zero Blur Filters) */}
                <radialGradient id={miasmaFillId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#C084FC" stopOpacity="0.34" />
                  <stop offset="52%" stopColor="#8B2D6E" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#261036" stopOpacity="0" />
                </radialGradient>

                {/* Pure-Vector Dark Basalt Parchment Grain (Zero feTurbulence) */}
                <pattern id={stoneGrainId} width="48" height="48" patternUnits="userSpaceOnUse">
                  <circle cx="9" cy="11" r="0.65" fill="#C8C2DA" opacity="0.065" />
                  <circle cx="28" cy="7" r="0.55" fill="#06040A" opacity="0.24" />
                  <circle cx="41" cy="20" r="0.6" fill="#C8C2DA" opacity="0.055" />
                  <circle cx="15" cy="33" r="0.6" fill="#06040A" opacity="0.2" />
                  <circle cx="35" cy="41" r="0.7" fill="#C8C2DA" opacity="0.05" />
                  <path d="M 4 22 L 13 21" stroke="#C8C2DA" strokeWidth="0.45" opacity="0.06" />
                  <path d="M 24 16 L 34 17.2" stroke="#08060E" strokeWidth="0.45" opacity="0.18" />
                  <path d="M 10 42 L 21 41" stroke="#08060E" strokeWidth="0.45" opacity="0.16" />
                </pattern>

                {/* County-specific clips for Creeping Miasma Fog on high-pollution counties */}
                {miasmaCounties.map((c) => (
                  <clipPath key={`miasma-clip-${c.id}`} id={`${mapId}-miasma-clip-${c.id}`}>
                    <path d={c.fillPath} />
                  </clipPath>
                ))}
              </>
            ) : (
              <>
                {/* Heavyweight Vintage Cotton Watercolor Paper illuminated by Upper-Left Warm Desk Lamp */}
                <radialGradient id={cottonPaperBgId} cx="24%" cy="16%" r="92%" fx="18%" fy="12%">
                  <stop offset="0%" stopColor="#FFFBF2" />
                  <stop offset="48%" stopColor="#F7F0E2" />
                  <stop offset="86%" stopColor="#EDE2CE" />
                  <stop offset="100%" stopColor="#E4D6BE" />
                </radialGradient>

                {/* Subtle Diagonal Watercolor Pigment Wash Depth Overlay */}
                <linearGradient id={watercolorWashId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFDF6" stopOpacity="0.24" />
                  <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.02" />
                  <stop offset="100%" stopColor="#3B2310" stopOpacity="0.16" />
                </linearGradient>

                {/* Vintage Gilded Foil Gold Gradient for Compass Rose & Filigree */}
                <linearGradient id={brassGoldId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F9DF96" />
                  <stop offset="48%" stopColor="#C99640" />
                  <stop offset="100%" stopColor="#8A5F1D" />
                </linearGradient>

                {/* Warm Tungsten Amber Lantern Halo for Landmarks & High-Load Power Plants */}
                <radialGradient id={amberHaloId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFE89C" stopOpacity="0.92" />
                  <stop offset="42%" stopColor="#F4B23E" stopOpacity="0.46" />
                  <stop offset="100%" stopColor="#E07B24" stopOpacity="0" />
                </radialGradient>

                {/* Subtle Warm Red-Amber Paper-Lantern Inner Glow for High-Pollution Counties */}
                <radialGradient id={emberGlowId} cx="50%" cy="45%" r="60%">
                  <stop offset="0%" stopColor="#FFB06B" stopOpacity="0.28" />
                  <stop offset="65%" stopColor="#C74428" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#7A1F12" stopOpacity="0" />
                </radialGradient>

                {/* Tactile Heavy Cotton Paper Fiber Pattern (Pure Vector, Zero Raster Stalls) */}
                <pattern id={paperGrainId} width="48" height="48" patternUnits="userSpaceOnUse">
                  <circle cx="8" cy="10" r="0.65" fill="#5C442E" opacity="0.06" />
                  <circle cx="27" cy="6" r="0.55" fill="#FFFFFF" opacity="0.24" />
                  <circle cx="40" cy="19" r="0.6" fill="#5C442E" opacity="0.055" />
                  <circle cx="16" cy="31" r="0.65" fill="#FFFFFF" opacity="0.2" />
                  <circle cx="34" cy="40" r="0.7" fill="#5C442E" opacity="0.055" />
                  <path d="M 4 22 L 13 21" stroke="#FFFFFF" strokeWidth="0.48" opacity="0.18" />
                  <path d="M 24 16 L 34 17.2" stroke="#6E5238" strokeWidth="0.42" opacity="0.05" />
                  <path d="M 10 42 L 21 41" stroke="#6E5238" strokeWidth="0.42" opacity="0.05" />
                  <path d="M 35 6 L 44 7.5" stroke="#FFFFFF" strokeWidth="0.4" opacity="0.14" />
                </pattern>
              </>
            )}

            {/* Main Island Silhouette Clip for Interior Mountains */}
            <clipPath id={islandMaskId}>
              <path d={geometry.mainIslandSilhouette} />
            </clipPath>

            {/* Outlying Island Stamp / Heraldic Interior Clip Windows */}
            {geometry.stamps.map((stamp) => (
              <clipPath key={stamp.countyId} id={`${mapId}-stamp-clip-${stamp.countyId}`}>
                <rect
                  x={stamp.x + 9}
                  y={stamp.y + 24}
                  width={stamp.width - 18}
                  height={stamp.height - 33}
                  rx="2"
                />
              </clipPath>
            ))}
          </defs>

          {/* LAYER 0: Cotton Watercolor Paper Sheet (Papercraft) vs Dark Aged Grimoire Scroll (Castlevania) */}
          <rect
            x="0"
            y="0"
            width={MAP_WIDTH}
            height={MAP_HEIGHT}
            fill={isCastle ? `url(#${castleBgId})` : `url(#${cottonPaperBgId})`}
          />

          {/* Cartographic Double-Rule Border (+ Gothic Corner Filigree Scrollwork in Castlevania) */}
          <rect
            x="9"
            y="9"
            width={MAP_WIDTH - 18}
            height={MAP_HEIGHT - 18}
            rx="5"
            fill="none"
            stroke={isCastle ? `url(#${silverGoldId})` : '#C9B799'}
            strokeWidth={isCastle ? '1.15' : '0.9'}
            opacity={isCastle ? '0.82' : '0.72'}
            className="pointer-events-none"
          />
          <rect
            x="13"
            y="13"
            width={MAP_WIDTH - 26}
            height={MAP_HEIGHT - 26}
            rx="3"
            fill="none"
            stroke={isCastle ? '#7B6794' : '#D6C6AA'}
            strokeWidth={isCastle ? '0.65' : '0.5'}
            strokeDasharray="4 4"
            opacity={isCastle ? '0.68' : '0.65'}
            className="pointer-events-none"
          />

          {isCastle ? (
            /* 4 Ornate Gothic Corner Filigree Scrollwork Arches */
            <g className="pointer-events-none" opacity="0.88">
              {[
                { tx: 14, ty: 14, sx: 1, sy: 1 },
                { tx: MAP_WIDTH - 14, ty: 14, sx: -1, sy: 1 },
                { tx: 14, ty: MAP_HEIGHT - 14, sx: 1, sy: -1 },
                { tx: MAP_WIDTH - 14, ty: MAP_HEIGHT - 14, sx: -1, sy: -1 },
              ].map((corner, idx) => (
                <g
                  key={idx}
                  transform={`translate(${corner.tx}, ${corner.ty}) scale(${corner.sx}, ${corner.sy})`}
                >
                  <path
                    d="M 0 28 L 0 4 Q 0 0 4 0 L 28 0 M 0 18 Q 8 16 12 12 Q 16 8 18 0 M 4 10 Q 9 9 10 4"
                    fill="none"
                    stroke="#B89962"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                  <circle cx="5.5" cy="5.5" r="1.8" fill="#B8293D" stroke="#E5C889" strokeWidth="0.6" />
                </g>
              ))}
            </g>
          ) : null}

          {/* LAYER 1: Coastal Contours, Sea Waves & Compass Rose */}
          {layers.oceanDecor ? (
            <g className="pointer-events-none">
              {geometry.mainIslandSilhouette && !isZoomed ? (
                <g opacity={isCastle ? '0.72' : '0.85'}>
                  <path
                    d={geometry.mainIslandSilhouette}
                    fill="none"
                    stroke={isCastle ? '#2C2340' : '#E4D9C4'}
                    strokeWidth="62"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={isCastle ? '0.52' : '0.45'}
                  />
                  <path
                    d={geometry.mainIslandSilhouette}
                    fill="none"
                    stroke={isCastle ? '#3D3158' : '#DFD2BA'}
                    strokeWidth="28"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={isCastle ? '0.58' : '0.55'}
                  />
                </g>
              ) : null}

              {/* Tropic of Cancer 23.5°N */}
              <line
                x1="158"
                y1="406"
                x2="594"
                y2="406"
                stroke={isCastle ? '#7B6D96' : '#A89375'}
                strokeWidth="0.85"
                strokeDasharray="6 5"
                opacity={isCastle ? '0.58' : '0.6'}
              />
              <text
                x="588"
                y="399"
                textAnchor="end"
                fill={isCastle ? '#A799BE' : '#7D684E'}
                fontSize="9.5"
                fontWeight="600"
                className="font-serif"
              >
                北回歸線 23.5°N
              </text>

              {/* Sea Waves */}
              {INTAGLIO_WAVES.map((w, idx) => (
                <g key={idx} transform={`translate(${w.x}, ${w.y}) scale(${w.scale})`} opacity="0.58">
                  <path
                    d="M -20 2 Q -12 -3 -4 2 Q 4 -3 12 2 Q 18 -2 23 2"
                    fill="none"
                    stroke={isCastle ? '#655884' : '#B4A184'}
                    strokeWidth="1.05"
                    strokeLinecap="round"
                  />
                  <path
                    d="M -14 6.2 Q -7 2.8 0 6.2 Q 7 2.8 14 6.2"
                    fill="none"
                    stroke={isCastle ? '#483D63' : '#C9B89C'}
                    strokeWidth="0.8"
                    strokeLinecap="round"
                  />
                </g>
              ))}

              {/* Sea Typography */}
              <text
                x="96"
                y="505"
                fill={isCastle ? '#8F82AA' : '#8C775D'}
                fontSize="11.5"
                letterSpacing="5"
                className="font-serif"
                opacity="0.78"
              >
                臺灣海峽
              </text>
              <text
                x="546"
                y="462"
                fill={isCastle ? '#8F82AA' : '#8C775D'}
                fontSize="11.5"
                letterSpacing="5"
                className="font-serif"
                opacity="0.78"
                writingMode="vertical-rl"
              >
                太平洋
              </text>

              {isCastle ? (
                /* Alchemical Hexagram Compass Rose (煉金六芒星羅盤) */
                <g transform="translate(534, 666)">
                  <circle cx="2" cy="3" r="33" fill="#050308" opacity="0.52" />
                  <circle
                    cx="0"
                    cy="0"
                    r="31.5"
                    fill="#141021"
                    stroke={`url(#${silverGoldId})`}
                    strokeWidth="1.6"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="26.5"
                    fill="none"
                    stroke="#8C7352"
                    strokeWidth="0.7"
                    strokeDasharray="2.5 2.5"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="21"
                    fill="none"
                    stroke="#5C4E78"
                    strokeWidth="0.6"
                  />
                  {/* Interlocking Alchemical Hexagram Triangles */}
                  <polygon
                    points="0,-21 18.2,10.5 -18.2,10.5"
                    fill="none"
                    stroke="#B89962"
                    strokeWidth="1.05"
                    opacity="0.88"
                  />
                  <polygon
                    points="0,21 18.2,-10.5 -18.2,-10.5"
                    fill="none"
                    stroke="#8E7EA8"
                    strokeWidth="0.95"
                    opacity="0.82"
                  />
                  {/* Cardinal Silver & Blood-Gold Compass Needles */}
                  <path d="M 0 -25.5 L -3.8 0 L 0 -3 Z" fill="#E8E4F4" stroke="#6E5F8A" strokeWidth="0.35" />
                  <path d="M 0 -25.5 L 3.8 0 L 0 -3 Z" fill="#B89962" stroke="#6E5734" strokeWidth="0.35" />
                  <path d="M 0 23 L -3 0 L 0 2.6 Z" fill="#463B5E" />
                  <path d="M 0 23 L 3 0 L 0 2.6 Z" fill="#8C7352" />
                  <path d="M -23 0 L 0 -3 L -2.6 0 Z" fill="#C8C2DA" />
                  <path d="M -23 0 L 0 3 L -2.6 0 Z" fill="#6E5734" />
                  <path d="M 23 0 L 0 -3 L 2.6 0 Z" fill="#C8C2DA" />
                  <path d="M 23 0 L 0 3 L 2.6 0 Z" fill="#6E5734" />
                  {/* Blood-Moon Jewel Pin */}
                  <circle cx="0" cy="0" r="3.4" fill="#B8293D" stroke="#F0DFB6" strokeWidth="0.9" />
                  <text
                    x="0"
                    y="-35"
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill="#E6C687"
                    className="font-serif"
                  >
                    N
                  </text>
                  <text
                    x="0"
                    y="43"
                    textAnchor="middle"
                    fontSize="8.5"
                    fill="#B8AECB"
                    className="font-serif"
                  >
                    南
                  </text>
                </g>
              ) : (
                /* Vintage Gilded Foil Hand-Crafted Compass Rose (Bottom-Right) */
                <g transform="translate(534, 666)">
                  {/* Soft desk-lamp cast shadow */}
                  <circle cx="2.5" cy="3.5" r="32" fill="#2A1B0E" opacity="0.14" />
                  {/* Embossed ivory & gilded foil medallion */}
                  <circle
                    cx="0"
                    cy="0"
                    r="31"
                    fill="#FBF6EA"
                    stroke={`url(#${brassGoldId})`}
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="26"
                    fill="none"
                    stroke="#C9A258"
                    strokeWidth="0.65"
                    strokeDasharray="2 3"
                  />
                  {/* Minor 4 diagonal gilded star rays */}
                  <path
                    d="M 0 -17 L 3.8 -3.8 L 17 0 L 3.8 3.8 L 0 17 L -3.8 3.8 L -17 0 L -3.8 -3.8 Z"
                    transform="rotate(45)"
                    fill="#E4C786"
                    stroke="#9C7331"
                    strokeWidth="0.55"
                  />
                  {/* Major North Pointer (Sunlit Gold Left / Deep Bronze Right) */}
                  <path d="M 0 -24 L -4.5 0 L 0 -3.2 Z" fill="#FBE094" stroke="#8C6223" strokeWidth="0.4" />
                  <path d="M 0 -24 L 4.5 0 L 0 -3.2 Z" fill="#A67428" stroke="#7A5218" strokeWidth="0.4" />
                  {/* Major South / East / West Foil Points */}
                  <path d="M 0 22 L -3.8 0 L 0 2.8 Z" fill="#EFE4CC" stroke="#9C7942" strokeWidth="0.4" />
                  <path d="M 0 22 L 3.8 0 L 0 2.8 Z" fill="#C6A15A" stroke="#8C6223" strokeWidth="0.4" />
                  <path d="M -22 0 L 0 -3.8 L -2.8 0 Z" fill="#F7E5B4" stroke="#9C7942" strokeWidth="0.4" />
                  <path d="M -22 0 L 0 3.8 L -2.8 0 Z" fill="#C6A15A" stroke="#8C6223" strokeWidth="0.4" />
                  <path d="M 22 0 L 0 -3.8 L 2.8 0 Z" fill="#EFE4CC" stroke="#9C7942" strokeWidth="0.4" />
                  <path d="M 22 0 L 0 3.8 L 2.8 0 Z" fill="#B5893C" stroke="#8C6223" strokeWidth="0.4" />
                  {/* Center Gilded Pin */}
                  <circle cx="0" cy="0" r="3" fill={`url(#${brassGoldId})`} stroke="#FFFDF6" strokeWidth="0.8" />
                  <text
                    x="0"
                    y="-34"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#8C6223"
                    className="font-serif"
                  >
                    N
                  </text>
                  <text
                    x="0"
                    y="42"
                    textAnchor="middle"
                    fontSize="8.5"
                    fill="#8A7459"
                    className="font-serif"
                  >
                    南
                  </text>
                </g>
              )}
            </g>
          ) : null}

          {/* LAYER 2: Multi-Layer Relief Pedestal beneath Taiwan Main Island */}
          {geometry.mainIslandSilhouette ? (
            isCastle ? (
              /* Dark Basalt Obsidian Stone Relief Slabs */
              <g className="pointer-events-none">
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(12, 16)"
                  fill="#050308"
                  fillOpacity="0.48"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(7.5, 10.5)"
                  fill="#07050C"
                  fillOpacity="0.58"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(5.2, 7.0)"
                  fill="#151021"
                  stroke="#3E3259"
                  strokeWidth="0.65"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(3.1, 4.2)"
                  fill="#211A33"
                  stroke="#5B4D7A"
                  strokeWidth="0.65"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(1.3, 1.8)"
                  fill="#31274A"
                  stroke="#9C8EB8"
                  strokeWidth="0.7"
                />
              </g>
            ) : (
              /* Thick Ivory Cardstock Pop-Up Relief Slabs */
              <g className="pointer-events-none">
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(11.5, 15.5)"
                  fill="#291A0D"
                  fillOpacity="0.14"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(7.2, 10)"
                  fill="#291A0D"
                  fillOpacity="0.2"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(5.2, 7.0)"
                  fill="#D4C6AD"
                  stroke="#B8A689"
                  strokeWidth="0.6"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(3.1, 4.2)"
                  fill="#E6DBC6"
                  stroke="#C9B99D"
                  strokeWidth="0.6"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(1.3, 1.8)"
                  fill="#F7F0E1"
                  stroke="#FFFBF0"
                  strokeWidth="0.7"
                />
              </g>
            )
          ) : null}

          {/* LAYER 3: 19 Main-Island Counties — Stable Hit Targets + Top Pop-Up Elevation Sublayer */}
          <g>
            {mainCounties.map((county) => {
              const reading = snapshot?.counties[county.name];
              const customVis = customCountyVisual
                ? customCountyVisual(county.name, reading)
                : null;
              const val = reading ? reading[metric] : undefined;
              const fillColor = customVis
                ? customVis.fill
                : getPollutantColor(metric, val, palette, worldTheme);
              const levelIdx = customVis ? customVis.levelIndex : getLevelIndex(metric, val);
              const dimmed = isCountyDimmed(county);
              const isHighPollution = levelIdx >= 3;
              const hasMiasmaFog = isCastle && levelIdx >= 2 && !dimmed;
              const formatted = customVis
                ? customVis.valueText
                : formatPollutantValue(metric, val);
              const ariaLabel = customVis
                ? customVis.ariaText
                : `${county.name} ${POLLUTANT_CONFIGS[metric].shortLabel} ${formatted}`;
              const isFocused = normalizedFocus === county.name;
              const [cx, cy] = county.centroid;

              return (
                <g
                  key={`county-${county.id}`}
                  role={interactive ? 'button' : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-label={ariaLabel}
                  aria-pressed={interactive ? isFocused : undefined}
                  onMouseEnter={interactive ? () => onHoverCounty?.(county.name) : undefined}
                  onMouseLeave={interactive ? () => onHoverCounty?.(null) : undefined}
                  onFocus={interactive ? () => onHoverCounty?.(county.name) : undefined}
                  onBlur={interactive ? () => onHoverCounty?.(null) : undefined}
                  onClick={interactive ? () => onSelectCounty?.(county.name) : undefined}
                  onKeyDown={(e) => handleCountyKeyDown(e, county.name)}
                  className={
                    interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'
                  }
                >
                  {/* Base cast shadow */}
                  <path
                    d={county.fillPath}
                    transform="translate(1.8, 2.5)"
                    fill={isCastle ? '#06040A' : '#26180C'}
                    fillOpacity={dimmed ? 0.08 : isCastle ? 0.36 : 0.14}
                  />
                  {/* Thick Paper / Basalt Side-Wall */}
                  <path
                    d={county.fillPath}
                    transform="translate(1.15, 1.55)"
                    fill={isCastle ? '#151022' : '#5A4633'}
                    fillOpacity={dimmed ? 0.16 : isCastle ? 0.65 : 0.34}
                  />
                  {/* Base Pigment Fill */}
                  <path
                    d={county.fillPath}
                    fill={fillColor}
                    fillOpacity={dimmed ? 0.32 : isCastle ? 0.88 : 0.94}
                    stroke={isCastle ? '#2C233F' : '#FFFBF0'}
                    strokeWidth={0.95}
                    strokeOpacity={dimmed ? 0.25 : 0.72}
                    strokeLinejoin="round"
                  />
                  <path
                    d={county.fillPath}
                    fill={isCastle ? `url(#${castleWashId})` : `url(#${watercolorWashId})`}
                    fillOpacity={dimmed ? 0.3 : 0.9}
                  />
                  <path
                    d={county.fillPath}
                    fill={isCastle ? `url(#${stoneGrainId})` : `url(#${paperGrainId})`}
                    fillOpacity={dimmed ? 0.35 : 0.95}
                  />
                  {!isCastle && isHighPollution && !dimmed && palette === 'watercolor' ? (
                    <path d={county.fillPath} fill={`url(#${emberGlowId})`} opacity="0.88" />
                  ) : null}

                  {/* Castlevania Creeping Miasma Fog Overlay (Pure Vector, Zero Blur Filters) */}
                  {hasMiasmaFog ? (
                    <g
                      clipPath={`url(#${mapId}-miasma-clip-${county.id})`}
                      className="pointer-events-none"
                    >
                      <g className="miasma-fog-drift">
                        <ellipse
                          cx={cx - 8}
                          cy={cy - 4}
                          rx="34"
                          ry="22"
                          fill={`url(#${miasmaFillId})`}
                        />
                        <ellipse
                          cx={cx + 12}
                          cy={cy + 8}
                          rx="30"
                          ry="19"
                          fill={isHighPollution ? `url(#${bloodHaloId})` : `url(#${miasmaFillId})`}
                          opacity={isHighPollution ? '0.42' : '0.85'}
                        />
                        <path
                          d={`M ${cx - 28} ${cy + 2} Q ${cx - 8} ${cy - 10} ${cx + 10} ${cy} T ${cx + 34} ${cy - 4}`}
                          fill="none"
                          stroke={isHighPollution ? '#FF6B81' : '#D8B4FE'}
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          opacity="0.32"
                        />
                      </g>
                    </g>
                  ) : null}

                  {/* Deterministic Fixed-Seed Rough.js Hand-Drawn Outlines (Ink vs Tarnished Silver Runes) */}
                  <g opacity={dimmed ? 0.2 : isCastle ? 0.52 : 0.42}>
                    {county.roughStrokePaths.map((strokeItem, sIdx) => (
                      <path
                        key={sIdx}
                        d={strokeItem.d}
                        fill="none"
                        stroke={isCastle ? '#C8C2DA' : '#3B2C20'}
                        strokeWidth={strokeItem.strokeWidth * 0.72}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                  </g>
                </g>
              );
            })}

            {/* Top Non-Interactive Pop-Up Lift Layer for Hovered / Focused County */}
            {elevatedMainCounties.map((county) => {
              const reading = snapshot?.counties[county.name];
              const customVis = customCountyVisual
                ? customCountyVisual(county.name, reading)
                : null;
              const val = reading ? reading[metric] : undefined;
              const fillColor = customVis
                ? customVis.fill
                : getPollutantColor(metric, val, palette, worldTheme);
              const levelIdx = customVis ? customVis.levelIndex : getLevelIndex(metric, val);
              const isHighPollution = levelIdx >= 3;
              const isFocused = normalizedFocus === county.name;
              const [cx, cy] = county.centroid;

              const outerGlowStroke = isCastle
                ? isHighPollution
                  ? '#E0465A'
                  : '#9D6BFF'
                : '#E8A52E';
              const innerGlowStroke = isCastle
                ? isHighPollution
                  ? '#FF99A8'
                  : '#E6C687'
                : '#FCE08E';

              return (
                <g key={`elevated-${county.id}`} className="pointer-events-none">
                  {/* Deepened soft pop-up cast shadow */}
                  <path
                    d={county.fillPath}
                    transform="translate(6.5, 9.5)"
                    fill={isCastle ? '#050309' : '#26180C'}
                    fillOpacity={isCastle ? '0.62' : '0.34'}
                  />
                  <g
                    style={{
                      transformOrigin: `${cx}px ${cy}px`,
                      transform: 'translate(-2.8px, -4.8px) scale(1.016)',
                    }}
                  >
                    {/* Golden (Papercraft) vs Purple-Gold / Blood-Crimson (Castlevania) Rim Glow */}
                    <path
                      d={county.fillPath}
                      fill="none"
                      stroke={outerGlowStroke}
                      strokeWidth="6.4"
                      strokeLinejoin="round"
                      opacity={isCastle ? '0.46' : '0.36'}
                    />
                    <path
                      d={county.fillPath}
                      fill="none"
                      stroke={innerGlowStroke}
                      strokeWidth="2.8"
                      strokeLinejoin="round"
                      opacity="0.96"
                    />
                    <path
                      d={county.fillPath}
                      transform="translate(1.2, 1.6)"
                      fill={isCastle ? '#140F20' : '#5A4633'}
                      fillOpacity={isCastle ? '0.65' : '0.38'}
                    />
                    <path
                      d={county.fillPath}
                      fill={fillColor}
                      fillOpacity={isCastle ? '0.93' : '0.97'}
                      stroke={isCastle ? '#F0E2C4' : '#FFFBF0'}
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                    <path
                      d={county.fillPath}
                      fill={isCastle ? `url(#${castleWashId})` : `url(#${watercolorWashId})`}
                      opacity="0.9"
                    />
                    <path
                      d={county.fillPath}
                      fill={isCastle ? `url(#${stoneGrainId})` : `url(#${paperGrainId})`}
                      opacity="0.95"
                    />
                    {!isCastle && isHighPollution && palette === 'watercolor' ? (
                      <path d={county.fillPath} fill={`url(#${emberGlowId})`} opacity="0.88" />
                    ) : null}
                    <g opacity="0.82">
                      {county.roughStrokePaths.map((strokeItem, sIdx) => (
                        <path
                          key={sIdx}
                          d={strokeItem.d}
                          fill="none"
                          stroke={
                            isCastle
                              ? isFocused
                                ? '#F5D68E'
                                : '#E2DCF0'
                              : isFocused
                                ? '#8C2D19'
                                : '#3B2C20'
                          }
                          strokeWidth={
                            isFocused
                              ? strokeItem.strokeWidth * 1.15
                              : strokeItem.strokeWidth * 0.78
                          }
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                    </g>
                  </g>
                </g>
              );
            })}
          </g>

          {/* LAYER 4: Origami Mountains (Papercraft) vs Obsidian Mountain Ridge & Watchtowers (Castlevania) */}
          {layers.mountains ? (
            <g
              clipPath={`url(#${islandMaskId})`}
              className="pointer-events-none"
              opacity={normalizedFocus ? 0.34 : 0.94}
            >
              {geometry.mountainLayers.map((ml) => {
                const style = mountainFillByLevel[ml.level];
                return (
                  <g key={ml.level}>
                    <path
                      d={ml.path}
                      transform={`translate(${style.shadowDx}, ${style.shadowDy})`}
                      fill={isCastle ? '#050309' : '#2B1C0E'}
                      fillOpacity={isCastle ? '0.42' : '0.16'}
                    />
                    <path
                      d={ml.path}
                      transform="translate(0.9, 1.3)"
                      fill={isCastle ? '#140E21' : '#8B7963'}
                      fillOpacity={isCastle ? '0.62' : '0.34'}
                    />
                    <path
                      d={ml.path}
                      fill={style.fill}
                      fillOpacity={style.opacity}
                      stroke={isCastle ? '#9A8EB8' : '#FFFDF8'}
                      strokeWidth="0.9"
                      strokeOpacity={isCastle ? '0.58' : '0.78'}
                    />
                  </g>
                );
              })}

              {/* Alpine Peaks (Origami Ivory vs Jagged Obsidian Slate + Miniature Fortress Watchtowers) */}
              {geometry.mountainPeaks.map((peak, pIdx) => (
                <g
                  key={peak.id}
                  transform={`translate(${peak.x}, ${peak.y}) scale(${peak.scale})`}
                >
                  <path
                    d={isCastle ? 'M -11 7 L 0 -11.5 L 12 7 Z' : 'M -10 7 L 0 -9.5 L 11.5 7 Z'}
                    transform="translate(3.2, 3.6) skewX(12)"
                    fill={isCastle ? '#050308' : '#2B1C0E'}
                    opacity={isCastle ? '0.45' : '0.17'}
                  />
                  {/* Sunlit / Moonlit West Facet */}
                  <path
                    d={isCastle ? 'M -11.5 7 L 0 -11.5 L 1.4 7 Z' : 'M -11 7 L 0 -9.5 L 1.4 7 Z'}
                    fill={isCastle ? '#584D76' : '#FFFBF2'}
                    fillOpacity="0.95"
                  />
                  {/* Shaded East Facet */}
                  <path
                    d={isCastle ? 'M 0 -11.5 L 12 7 L 1.4 7 Z' : 'M 0 -9.5 L 11.8 7 L 1.4 7 Z'}
                    fill={isCastle ? '#151022' : '#C7B9A5'}
                    fillOpacity="0.95"
                  />
                  {/* Crisp Folded / Moonlit Ridge Crease */}
                  <line
                    x1="0"
                    y1={isCastle ? '-11.5' : '-9.5'}
                    x2="1.4"
                    y2="7"
                    stroke={isCastle ? '#CFC8E3' : '#FFFFFF'}
                    strokeWidth="0.65"
                    opacity="0.88"
                  />
                  {/* Gothic Fortress Watchtower perched on iconic central peaks in Castlevania */}
                  {isCastle && (pIdx === 1 || pIdx === 4) ? (
                    <g transform="translate(0, -11.5)">
                      <path
                        d="M -2.3 0 L -2.3 -5.5 L -3 -5.5 L -3 -7.2 L -1.4 -7.2 L -1.4 -6.1 L 0 -6.1 L 0 -7.2 L 1.4 -7.2 L 1.4 -6.1 L 3 -6.1 L 3 -7.2 L 2.3 -5.5 L 2.3 0 Z"
                        fill="#1B152A"
                        stroke="#B89962"
                        strokeWidth="0.55"
                      />
                      <path d="M -2.2 -7.2 L 0 -11.5 L 2.2 -7.2 Z" fill="#2E2542" stroke="#C8C2DA" strokeWidth="0.45" />
                      <rect x="-0.65" y="-4.4" width="1.3" height="2.2" fill="#FF4D6D" />
                    </g>
                  ) : null}
                </g>
              ))}

              {!compact && !normalizedFocus ? (
                <text
                  x="412"
                  y="436"
                  fill={isCastle ? '#C8C0DC' : '#5A4837'}
                  fontSize="9.5"
                  fontWeight="700"
                  letterSpacing="3.5"
                  className="font-serif"
                  writingMode="vertical-rl"
                  opacity="0.85"
                >
                  中央山脈
                </text>
              ) : null}
            </g>
          ) : null}

          {/* LAYER 5 (Animated Wind Trails) is isolated into the lightweight sibling FX SVG below for 60fps compositing */}

          {/* LAYER 6: Landmarks & 7 Thermal Power Plants (Papercraft vs Necrotic Alchemy Dark Tower Furnaces) */}
          {layers.powerPlants ? (
            <g>
              {geometry.landmarks.map((lm) =>
                renderMiniatureLandmark(
                  lm,
                  amberHaloId,
                  Boolean(normalizedFocus && lm.county !== normalizedFocus),
                  isCastle,
                  soulHaloId,
                  bloodHaloId
                )
              )}

              {/* 7 Miniature Papercut Thermal Power Plants with Amber Load Glow & Glowing Smoke Wisps */}
              {projectedPlants.map((plant) => {
                const [px, py] = plant.point;
                const loadPct = snapshot?.plantLoads?.[plant.id] ?? plant.defaultLoadPct;
                const isHighLoad = loadPct >= 75;
                const dimmed = Boolean(normalizedFocus && plant.county !== normalizedFocus);
                const labelCfg = PLANT_LABEL_OFFSET[plant.id] ?? {
                  dx: -15,
                  dy: 4,
                  anchor: 'end' as const,
                };
                const plumeScale = round2(0.75 + (loadPct / 100) * 0.48);

                return (
                  <g
                    key={plant.id}
                    transform={`translate(${px}, ${py})`}
                    opacity={dimmed ? 0.22 : 1}
                    className="pointer-events-none"
                  >
                    {/* Furnace Halo when Operating at High Capacity */}
                    {isHighLoad ? (
                      <circle
                        cx="1"
                        cy="-3"
                        r="16.5"
                        fill={isCastle ? `url(#${bloodHaloId})` : `url(#${amberHaloId})`}
                        opacity="0.9"
                      />
                    ) : null}

                    {/* Pedestal Disc: Ivory Paper vs Obsidian Stone */}
                    <circle
                      cx="2"
                      cy="2.8"
                      r="9.2"
                      fill={isCastle ? '#050308' : '#2A1B0E'}
                      opacity={isCastle ? '0.45' : '0.22'}
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r="9.2"
                      fill={isCastle ? '#181326' : '#FBF6EA'}
                      stroke={
                        isCastle
                          ? isHighLoad
                            ? '#E0465A'
                            : '#9E8254'
                          : isHighLoad
                            ? '#E5A843'
                            : '#C9B99D'
                      }
                      strokeWidth={isHighLoad ? 1.2 : 0.85}
                    />

                    {isCastle ? (
                      /* Necrotic Alchemy Dark Tower Furnace (死靈煉金黑塔魔導爐) */
                      <>
                        <path
                          d="M -5.2 4.6 L -5.2 -0.6 L -3.5 -2.2 L -1.6 -0.6 L -1.6 4.6 Z"
                          fill="#2D2342"
                          stroke="#B89962"
                          strokeWidth="0.45"
                        />
                        <path
                          d="M 1.1 4.6 L 1.7 -5.6 L 2.9 -7.2 L 4.1 -5.6 L 4.6 4.6 Z"
                          fill="#211834"
                          stroke="#C8C2DA"
                          strokeWidth="0.45"
                        />
                        <path
                          d="M -1.1 4.6 L -0.7 -3.6 L 0.2 -4.8 L 1.1 -3.6 L 1.4 4.6 Z"
                          fill="#281F3D"
                          stroke="#9E8FB8"
                          strokeWidth="0.4"
                        />
                        {/* Glowing Crimson-Violet Alchemical Furnace Portal */}
                        <path
                          d="M -4.2 3.2 L -4.2 1.2 Q -3.3 0.1 -2.4 1.2 L -2.4 3.2 Z"
                          fill={isHighLoad ? '#FF4D6D' : '#C084FC'}
                        />
                        {/* Dark Violet Plumes & Crimson Ember Sparks */}
                        <g transform={`translate(4.4, -7.4) scale(${plumeScale})`}>
                          <circle cx="0.6" cy="0.6" r="2.6" fill="#3B254F" opacity="0.88" />
                          <circle cx="4.3" cy="-0.8" r="3.1" fill="#4D295E" opacity="0.84" />
                          <circle cx="8.0" cy="-1.7" r="2.2" fill="#321B42" opacity="0.78" />
                          {isHighLoad ? (
                            <g>
                              <circle cx="2" cy="-2.8" r="3" fill={`url(#${bloodHaloId})`} />
                              <circle cx="2" cy="-2.8" r="1.05" fill="#FF7A90" />
                              <circle cx="6.2" cy="-4.3" r="0.95" fill="#D946EF" />
                              <circle cx="9.6" cy="-5.2" r="0.8" fill="#FDE047" />
                            </g>
                          ) : null}
                        </g>
                      </>
                    ) : (
                      /* Miniature Papercut Powerhouse & Twin Chimneys */
                      <>
                        <path
                          d="M -5 4.4 L -5 -0.8 L -1.4 -0.8 L -1.4 1.2 L 1.2 -1.2 L 1.2 4.4 Z"
                          fill="#5A4738"
                        />
                        <path d="M 1.4 4.4 L 2.0 -5.4 L 3.8 -5.4 L 4.4 4.4 Z" fill="#36271C" />
                        <path d="M -0.8 4.4 L -0.4 -3.8 L 1.0 -3.8 L 1.3 4.4 Z" fill="#473528" />
                        <rect
                          x="-3.9"
                          y="0.6"
                          width="2.2"
                          height="1.4"
                          rx="0.2"
                          fill={isHighLoad ? '#FCD34D' : '#E3C07B'}
                        />
                        <g transform={`translate(4.4, -7.2) scale(${plumeScale})`}>
                          <circle cx="1.2" cy="1.8" r="2.5" fill="#2A1B0E" opacity="0.14" />
                          <circle cx="0.6" cy="0.6" r="2.5" fill="#FFFDF8" opacity="0.94" />
                          <circle cx="4.3" cy="-0.8" r="3.0" fill="#F8EFE0" opacity="0.92" />
                          <circle cx="8.0" cy="-1.7" r="2.1" fill="#FFF8E8" opacity="0.85" />
                          {isHighLoad ? (
                            <g>
                              <circle cx="2" cy="-2.6" r="2.8" fill={`url(#${amberHaloId})`} />
                              <circle cx="2" cy="-2.6" r="1.0" fill="#FFF7D1" />
                              <circle cx="6.2" cy="-4.2" r="0.9" fill="#FDBA74" />
                              <circle cx="9.6" cy="-5.2" r="0.75" fill="#FEF3C7" />
                            </g>
                          ) : null}
                        </g>
                      </>
                    )}

                    {/* Label Tag */}
                    {!compact || normalizedFocus ? (
                      <g transform={`translate(${labelCfg.dx}, ${labelCfg.dy})`}>
                        <text
                          textAnchor={labelCfg.anchor}
                          fontSize="9.5"
                          fontWeight="600"
                          fill={isCastle ? '#F0E8D8' : '#35261A'}
                          stroke={isCastle ? '#120E1B' : '#F9F3E6'}
                          strokeWidth="3.2"
                          paintOrder="stroke"
                          className="font-sans"
                        >
                          {plant.shortName}{' '}
                          <tspan
                            className="font-mono"
                            fill={
                              isCastle
                                ? isHighLoad
                                  ? '#FF8095'
                                  : '#E6C687'
                                : isHighLoad
                                  ? '#B44318'
                                  : '#7C5427'
                            }
                          >
                            {loadPct}%
                          </tspan>
                        </text>
                      </g>
                    ) : null}
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* LAYER 7: Station Pins (Shown when Focused on a Single County) */}
          {normalizedFocus && focusedStations.length > 0 ? (
            <g>
              {focusedStations.map((st) => {
                const [sx, sy] = st.point;
                const reading = snapshot?.stations[st.name];
                const val = reading ? reading[metric] : undefined;
                const stColor = getPollutantColor(metric, val, palette, worldTheme);
                const meta = STATION_TYPE_META[st.type];
                const formatted = formatPollutantValue(metric, val);

                return (
                  <g key={st.id} transform={`translate(${sx}, ${sy})`}>
                    <circle
                      cx="2"
                      cy="2.8"
                      r="6"
                      fill={isCastle ? '#050308' : '#2A1B0E'}
                      opacity={isCastle ? '0.45' : '0.24'}
                    />
                    {meta.shape === 'circle' ? (
                      <circle
                        cx="0"
                        cy="0"
                        r="5.6"
                        fill={stColor}
                        stroke={isCastle ? '#F0E8D8' : '#FFFBF2'}
                        strokeWidth="1.8"
                      />
                    ) : meta.shape === 'triangle' ? (
                      <polygon
                        points="0,-6.8 6.4,5.2 -6.4,5.2"
                        fill={stColor}
                        stroke={isCastle ? '#F0E8D8' : '#FFFBF2'}
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />
                    ) : meta.shape === 'square' ? (
                      <rect
                        x="-5.2"
                        y="-5.2"
                        width="10.4"
                        height="10.4"
                        fill={stColor}
                        stroke={isCastle ? '#F0E8D8' : '#FFFBF2'}
                        strokeWidth="1.6"
                      />
                    ) : (
                      <polygon
                        points="0,-6.8 6.8,0 0,6.8 -6.8,0"
                        fill={stColor}
                        stroke={isCastle ? '#F0E8D8' : '#FFFBF2'}
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />
                    )}
                    <text
                      x="9"
                      y="3.2"
                      fontSize="8.8"
                      fontWeight="600"
                      fill={isCastle ? '#F0E8D8' : '#2C2017'}
                      stroke={isCastle ? '#120E1B' : '#FBF6EA'}
                      strokeWidth="3"
                      paintOrder="stroke"
                      className="font-sans"
                    >
                      {st.name}{' '}
                      <tspan className="font-mono" fontWeight="700">
                        {formatted}
                      </tspan>
                    </text>
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* LAYER 8: Outlying Islands — Perforated Postage Stamps (Papercraft) vs Gothic Heraldic Stone Frames (Castlevania) */}
          <g>
            {geometry.stamps.map((stamp) => {
              const county = stampCountyMap[stamp.countyId];
              if (!county) return null;
              const reading = snapshot?.counties[county.name];
              const customVis = customCountyVisual
                ? customCountyVisual(county.name, reading)
                : null;
              const val = reading ? reading[metric] : undefined;
              const fillColor = customVis
                ? customVis.fill
                : getPollutantColor(metric, val, palette, worldTheme);
              const levelIdx = customVis ? customVis.levelIndex : getLevelIndex(metric, val);
              const formatted = customVis
                ? customVis.valueText
                : formatPollutantValue(metric, val);
              const ariaLabel = customVis
                ? customVis.ariaText
                : `${county.name} ${POLLUTANT_CONFIGS[metric].shortLabel} ${formatted}`;
              const isHovered = normalizedHover === county.name;
              const isFocused = normalizedFocus === county.name;
              const elevated = isHovered || isFocused || normalizedHighlight === county.name;
              const dimmed = isCountyDimmed(county);

              const wx = stamp.x + 9;
              const wy = stamp.y + 24;
              const ww = stamp.width - 18;
              const wh = stamp.height - 33;

              const heraldicOuterPath = `M ${stamp.x + 6} ${stamp.y} L ${stamp.x + stamp.width * 0.38} ${stamp.y} L ${stamp.x + stamp.width * 0.5} ${stamp.y - 5.5} L ${stamp.x + stamp.width * 0.62} ${stamp.y} L ${stamp.x + stamp.width - 6} ${stamp.y} L ${stamp.x + stamp.width} ${stamp.y + 6} L ${stamp.x + stamp.width} ${stamp.y + stamp.height - 6} L ${stamp.x + stamp.width - 6} ${stamp.y + stamp.height} L ${stamp.x + 6} ${stamp.y + stamp.height} L ${stamp.x} ${stamp.y + stamp.height - 6} L ${stamp.x} ${stamp.y + 6} Z`;

              return (
                <g
                  key={stamp.countyId}
                  role={interactive ? 'button' : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-label={ariaLabel}
                  aria-pressed={interactive ? isFocused : undefined}
                  onMouseEnter={interactive ? () => onHoverCounty?.(county.name) : undefined}
                  onMouseLeave={interactive ? () => onHoverCounty?.(null) : undefined}
                  onFocus={interactive ? () => onHoverCounty?.(county.name) : undefined}
                  onBlur={interactive ? () => onHoverCounty?.(null) : undefined}
                  onClick={interactive ? () => onSelectCounty?.(county.name) : undefined}
                  onKeyDown={(e) => handleCountyKeyDown(e, county.name)}
                  className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                  opacity={dimmed ? 0.38 : 1}
                >
                  {/* Soft tilted pop-up shadow */}
                  <path
                    d={isCastle ? heraldicOuterPath : stamp.outerStampPath}
                    transform={elevated ? 'translate(5.8, 8.2)' : 'translate(3.4, 4.8)'}
                    fill={isCastle ? '#050308' : '#2A1A0C'}
                    opacity={elevated ? (isCastle ? 0.58 : 0.3) : isCastle ? 0.42 : 0.2}
                  />

                  <g
                    style={{
                      transform: elevated ? 'translate(-2px, -3.5px)' : 'translate(0px, 0px)',
                      transition: 'transform 190ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    {/* Rim glow on hover/select */}
                    {elevated && !dimmed ? (
                      <g>
                        <path
                          d={isCastle ? heraldicOuterPath : stamp.outerStampPath}
                          fill="none"
                          stroke={isCastle ? (levelIdx >= 3 ? '#E0465A' : '#9D6BFF') : '#E8A52E'}
                          strokeWidth="5.4"
                          opacity={isCastle ? '0.45' : '0.34'}
                        />
                        <path
                          d={isCastle ? heraldicOuterPath : stamp.outerStampPath}
                          fill="none"
                          stroke={isCastle ? '#E6C687' : '#FCE08E'}
                          strokeWidth="2.4"
                          opacity="0.92"
                        />
                      </g>
                    ) : null}

                    {isCastle ? (
                      /* Gothic Pointed-Arch Heraldic Stone Frame (哥德尖拱紋章石框) */
                      <>
                        <path
                          d={heraldicOuterPath}
                          transform="translate(1.4, 2)"
                          fill="#0D0916"
                        />
                        <path
                          d={heraldicOuterPath}
                          fill="#1B152A"
                          stroke={isFocused ? '#E6C687' : `url(#${silverGoldId})`}
                          strokeWidth={isFocused ? 1.65 : 1.1}
                        />
                        <path d={heraldicOuterPath} fill={`url(#${stoneGrainId})`} />
                        {/* 4 Tarnished Silver Corner Rivets */}
                        <circle cx={stamp.x + 5.5} cy={stamp.y + 5.5} r="1.35" fill="#C8C2DA" />
                        <circle cx={stamp.x + stamp.width - 5.5} cy={stamp.y + 5.5} r="1.35" fill="#C8C2DA" />
                        <circle cx={stamp.x + 5.5} cy={stamp.y + stamp.height - 5.5} r="1.35" fill="#C8C2DA" />
                        <circle cx={stamp.x + stamp.width - 5.5} cy={stamp.y + stamp.height - 5.5} r="1.35" fill="#C8C2DA" />
                        {/* Nocturnal Sea Interior */}
                        <rect x={wx} y={wy} width={ww} height={wh} rx="1.5" fill="#100C1A" />
                        <rect
                          x={wx + 4}
                          y={wy + 4}
                          width={ww - 8}
                          height={wh - 8}
                          rx="1"
                          fill="#171226"
                          opacity="0.85"
                        />
                      </>
                    ) : (
                      /* Thick Vintage Perforated Postage Stamp Card */
                      <>
                        <path
                          d={stamp.outerStampPath}
                          transform="translate(1.4, 1.9)"
                          fill="#C6B598"
                        />
                        <path
                          d={stamp.outerStampPath}
                          fill="#FCF7EB"
                          stroke={isFocused ? '#9A3412' : '#CEBD9F'}
                          strokeWidth={isFocused ? 1.5 : 0.85}
                        />
                        <path d={stamp.outerStampPath} fill={`url(#${paperGrainId})`} />
                        <rect x={wx} y={wy} width={ww} height={wh} rx="1.5" fill="#EFE6D3" />
                        <rect
                          x={wx + 5}
                          y={wy + 5}
                          width={ww - 10}
                          height={wh - 10}
                          rx="1"
                          fill="#F7F1E3"
                          opacity="0.7"
                        />
                      </>
                    )}

                    {/* Outlying Island Relief Piece + Rough.js Outline */}
                    <g clipPath={`url(#${mapId}-stamp-clip-${stamp.countyId})`}>
                      <path
                        d={county.fillPath}
                        transform="translate(2.2, 3)"
                        fill={isCastle ? '#050308' : '#2A1B0E'}
                        fillOpacity={isCastle ? '0.45' : '0.22'}
                      />
                      <path
                        d={county.fillPath}
                        transform="translate(0.9, 1.3)"
                        fill={isCastle ? '#151022' : '#5A4633'}
                        fillOpacity={isCastle ? '0.62' : '0.34'}
                      />
                      <path
                        d={county.fillPath}
                        fill={fillColor}
                        stroke={isCastle ? '#2C233F' : '#FFFBF2'}
                        strokeWidth="0.9"
                        strokeLinejoin="round"
                      />
                      <path
                        d={county.fillPath}
                        fill={isCastle ? `url(#${castleWashId})` : `url(#${watercolorWashId})`}
                        opacity="0.8"
                      />
                      {county.roughStrokePaths.map((sp, sIdx) => (
                        <path
                          key={sIdx}
                          d={sp.d}
                          fill="none"
                          stroke={isCastle ? '#C8C2DA' : '#3B2C20'}
                          strokeWidth={sp.strokeWidth * 0.65}
                          opacity={isCastle ? '0.58' : '0.48'}
                        />
                      ))}
                    </g>

                    {/* Recessed Inner Shadow & Hairline */}
                    <rect
                      x={wx}
                      y={wy}
                      width={ww}
                      height="3.2"
                      fill={isCastle ? '#050308' : '#2A1B0E'}
                      opacity={isCastle ? '0.32' : '0.1'}
                    />
                    <rect
                      x={wx}
                      y={wy}
                      width="3"
                      height={wh}
                      fill={isCastle ? '#050308' : '#2A1B0E'}
                      opacity={isCastle ? '0.24' : '0.08'}
                    />
                    <rect
                      x={wx}
                      y={wy}
                      width={ww}
                      height={wh}
                      rx="1.5"
                      fill="none"
                      stroke={isCastle ? '#7B6644' : '#B9A688'}
                      strokeWidth="0.8"
                    />

                    {/* Frame Header Typography */}
                    <text
                      x={stamp.x + 10}
                      y={stamp.y + 16.8}
                      fontSize="10.5"
                      fontWeight="700"
                      fill={isCastle ? '#F0E8D8' : '#35261A'}
                      className="font-serif"
                    >
                      {stamp.countyName}
                    </text>
                    <text
                      x={stamp.x + stamp.width - 10}
                      y={stamp.y + 16.8}
                      textAnchor="end"
                      fontSize="10"
                      fontWeight="600"
                      fill={isCastle ? '#E6C687' : '#8A4B1E'}
                      className="font-mono"
                    >
                      {formatted}
                    </text>

                    {/* Wind or island subtitle */}
                    <text
                      x={wx + 4.5}
                      y={wy + wh - 4.2}
                      fontSize="7.8"
                      fontWeight="500"
                      fill={isCastle ? '#C8BFD9' : '#5A4938'}
                      stroke={isCastle ? '#100C1A' : '#F6EFE1'}
                      strokeWidth="2.2"
                      paintOrder="stroke"
                      className="font-sans"
                    >
                      {reading && layers.wind
                        ? `${formatWindCompass(reading.wd)} ${reading.ws}m/s`
                        : stamp.subtitle}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>

          {/* LAYER 9: Global Fine Texture Overlay */}
          <rect
            x="0"
            y="0"
            width={MAP_WIDTH}
            height={MAP_HEIGHT}
            fill={isCastle ? `url(#${stoneGrainId})` : `url(#${paperGrainId})`}
            opacity={isCastle ? '0.52' : '0.58'}
            className="pointer-events-none"
          />
        </svg>

        {/* ISOLATED GPU-FAST FX OVERLAY SVG: Golden Wind Trails (Papercraft) vs Spectral Soul Wind Flow (Castlevania) */}
        {layers.wind && snapshot ? (
          <svg
            viewBox={viewBox}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 block h-auto w-full select-none"
            style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}
          >
            <defs>
              {isCastle ? (
                <radialGradient id={`${mapId}-fx-soul`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ECFEFF" stopOpacity="0.95" />
                  <stop offset="44%" stopColor="#7DE8FF" stopOpacity="0.54" />
                  <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
                </radialGradient>
              ) : (
                <radialGradient id={`${mapId}-fx-amber`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFE89C" stopOpacity="0.95" />
                  <stop offset="45%" stopColor="#F4B23E" stopOpacity="0.48" />
                  <stop offset="100%" stopColor="#E07B24" stopOpacity="0" />
                </radialGradient>
              )}
            </defs>

            {/* Sweeping Offshore Monsoon & Leeward Eddy Ribbons */}
            {!normalizedFocus
              ? offshoreWindTrails.map((trail) => (
                  <g key={trail.id} opacity="0.92">
                    <path
                      d={trail.path}
                      fill="none"
                      stroke={isCastle ? '#7C3AED' : '#D48B1E'}
                      strokeWidth="5.2"
                      strokeLinecap="round"
                      opacity={isCastle ? '0.26' : '0.18'}
                    />
                    <path
                      d={trail.path}
                      fill="none"
                      stroke={isCastle ? '#7DE8FF' : '#E9AC3A'}
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      opacity={isCastle ? '0.54' : '0.5'}
                    />
                    <path
                      d={trail.path}
                      fill="none"
                      stroke={isCastle ? '#E8FDFF' : '#FFF6D2'}
                      strokeWidth="1.45"
                      strokeLinecap="round"
                      strokeDasharray="10 6 2 6 1.5 7"
                      className="golden-wind-trail"
                      style={{ animationDuration: `${trail.durationSec}s` }}
                    />
                    <circle
                      cx={trail.tipX}
                      cy={trail.tipY}
                      r="5.5"
                      fill={`url(#${mapId}-${isCastle ? 'fx-soul' : 'fx-amber'})`}
                    />
                    <circle
                      cx={trail.tipX}
                      cy={trail.tipY}
                      r="1.8"
                      fill={isCastle ? '#ECFEFF' : '#FFFDF0'}
                    />
                  </g>
                ))
              : null}

            {/* County-Level Real Meteorological Wind Trails */}
            {mainCounties
              .filter(
                (c) =>
                  WIND_TRAIL_COUNTIES.has(c.name) &&
                  (!normalizedFocus || c.name === normalizedFocus)
              )
              .map((county, idx) => {
                const reading = snapshot.counties[county.name];
                if (!reading) return null;
                const flowDeg = (reading.wd + 180) % 360;
                const [cx, cy] = county.centroid;
                const curveSign = idx % 2 === 0 ? 1 : -1;
                const curve = buildGoldenWindCurve(cx, cy, flowDeg, reading.ws, curveSign);

                return (
                  <g key={`fx-wind-${county.id}`} opacity={isCountyDimmed(county) ? 0.16 : 0.96}>
                    <path
                      d={curve.path}
                      fill="none"
                      stroke={isCastle ? '#8B5CF6' : '#C97B12'}
                      strokeWidth="5.6"
                      strokeLinecap="round"
                      opacity={isCastle ? '0.3' : '0.24'}
                    />
                    <path
                      d={curve.path}
                      fill="none"
                      stroke={isCastle ? '#7DE8FF' : '#F4BC45'}
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      opacity="0.58"
                    />
                    <path
                      d={curve.path}
                      fill="none"
                      stroke={isCastle ? '#ECFEFF' : '#FFF9DE'}
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeDasharray="9 5 2 5 1.5 6"
                      className="golden-wind-trail"
                      style={{ animationDuration: `${curve.durationSec}s` }}
                    />
                    <circle
                      cx={curve.tipX}
                      cy={curve.tipY}
                      r="5.8"
                      fill={`url(#${mapId}-${isCastle ? 'fx-soul' : 'fx-amber'})`}
                    />
                    <circle
                      cx={curve.tipX}
                      cy={curve.tipY}
                      r="2.0"
                      fill={isCastle ? '#ECFEFF' : '#FFFDF2'}
                    />
                    <circle
                      cx={curve.tipX}
                      cy={curve.tipY}
                      r="0.9"
                      fill={isCastle ? '#7DE8FF' : '#F5B83D'}
                    />
                  </g>
                );
              })}
          </svg>
        ) : null}

        {!isZoomed && interactive && !compact ? (
          <div className="pointer-events-none absolute bottom-3 left-3 rounded border border-[#D4C4A8] bg-[#FBF6EA]/92 px-2.5 py-0.5 text-xs text-[#6B5742] castle:border-[#8C7046] castle:bg-[#161221]/92 castle:text-[#D5CBE4]">
            {hintText ??
              (isCastle
                ? '點擊任一縣市或離島哥德紋章框可放大檢視測站與成因'
                : '點擊任一縣市或離島立體郵票卡可放大檢視測站與成因')}
          </div>
        ) : null}
      </div>
    </div>
  );
}
