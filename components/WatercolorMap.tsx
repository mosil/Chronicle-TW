'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Compass,
  Factory,
  Radio,
  X,
} from 'lucide-react';
import {
  formatPollutantValue,
  formatWindCompass,
  formatWindDirection,
  formatWindSpeed,
  getLevelIndex,
  getPollutantColor,
  normalizeCountyName,
  POLLUTANT_CONFIGS,
  POLLUTANT_LIST,
  STATION_TYPE_META,
} from '@/lib/air-quality';
import { SOURCES_AND_PLANTS } from '@/lib/dataset';
import {
  buildCitizenHealthSummary,
  calculateGoodAirScore,
  calculateReadingAQHI,
  formatHealthHudText,
} from '@/lib/healthMetrics';
import { readMetric, readWindDirection } from '@/lib/reading';
import CharacterSensoryPopover from './CharacterSensoryPopover';
import {
  StorybookAirSprite,
  StorybookCornerFoliage,
  StorybookDistantClouds,
  StorybookMapDefs,
  StorybookMiniatureLandmark,
  StorybookThermalWorkshop,
} from './StorybookIllustrations';
import {
  WuxiaAirSprite,
  WuxiaCornerSeal,
  WuxiaForgeWorkshop,
  WuxiaInkMistClouds,
  WuxiaMapDefs,
  WuxiaMiniatureLandmark,
  WuxiaMountainMistBands,
  WuxiaScrollCornerFretwork,
} from './WuxiaIllustrations';
import {
  XianxiaAirSprite,
  XianxiaAlchemyFurnace,
  XianxiaBaguaStampFrame,
  XianxiaCelestialClouds,
  XianxiaCornerEmblem,
  XianxiaImmortalPeaks,
  XianxiaMapDefs,
  XianxiaMiniatureLandmark,
} from './XianxiaIllustrations';
import {
  classifyAirSpirit,
  computePlantSmokeDynamics,
  computeWindmillDurationSec,
  getPapercraftEcologyLabel,
  getStorybookAirSpriteLabel,
  getStorybookAirSpriteTier,
  getWuxiaAirSpriteLabel,
  getWuxiaAirSpriteTier,
  getXianxiaAirSpriteLabel,
  getXianxiaAirSpriteTier,
  selectRepresentativeSpirits,
  type SpiritCandidate,
} from '@/lib/themes';
import {
  areViewBoxesEqual,
  computeSpotlightCssTransform,
  formatViewBox,
  getTaiwanMapGeometry,
  MAP_HEIGHT,
  MAP_WIDTH,
  type MapViewBox,
  type MiniatureLandmark,
  type ProjectedCounty,
} from '@/lib/map-geometry';
import {
  computeEffectiveSvgFontSize,
  estimateSvgPillMetrics,
  layoutMapLabels,
  type MapLabelItem,
  type PlacedMapLabel,
} from '@/lib/map-label-layout';
import { useFontScale } from '@/hooks/useFontScale';
import type {
  ActivityKey,
  AirQualityZoneId,
  HourSnapshot,
  MapLayerToggles,
  PaletteMode,
  PollutantKey,
  PollutantReading,
  StationType,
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
  onResetFocus?: () => void;
  onScrollToDetails?: () => void;
  hideResetButton?: boolean;
  hideBottomHud?: boolean;
  interactive?: boolean;
  compact?: boolean;
  labelOverlay?: string;
  customCountyVisual?: (
    countyName: string,
    reading: PollutantReading | undefined
  ) => CustomCountyVisualResult;
  hintText?: string;
  mapAriaLabel?: string;
  worldTheme?: WorldThemeId;
  activeActivityKey?: ActivityKey | null;
  onSelectActivity?: (key: ActivityKey) => void;
}

type MapDetailSelection =
  | {
      kind: 'character';
      countyName: string;
      isClean: boolean;
      label: string;
    }
  | {
      kind: 'station';
      stationId: string;
      stationName: string;
      countyName: string;
      stationType: StationType;
    }
  | {
      kind: 'plant';
      plantId: string;
      plantName: string;
      shortName: string;
      countyName: string;
      fuel: '燃煤' | '燃氣' | '煤氣混燒';
      capacityMW: number;
      defaultLoadPct: number;
    };

const FULL_VIEWBOX: MapViewBox = { x: 0, y: 0, width: MAP_WIDTH, height: MAP_HEIGHT };
const ZOOM_TRANSITION_CSS = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';

interface HybridZoomState {
  committedViewBox: MapViewBox;
  transform: string;
  transition: string;
  phase: 'settled' | 'animating';
}

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {};
      }
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onStoreChange);
      return () => mql.removeEventListener('change', onStoreChange);
    },
    () =>
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia(query).matches
        : false,
    () => false
  );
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

// Cover-art inspired warm miniature city tungsten light pinpoints (Papercraft theme)
const PAPERCRAFT_CITY_LIGHTS: {
  id: string;
  county: string;
  lon: number;
  lat: number;
  radius: number;
  delay: string;
}[] = [
  { id: 'city-taipei', county: '臺北市', lon: 121.52, lat: 25.04, radius: 7.5, delay: '0s' },
  { id: 'city-taoyuan', county: '桃園市', lon: 121.3, lat: 24.99, radius: 5.5, delay: '-0.8s' },
  { id: 'city-hsinchu', county: '新竹市', lon: 120.97, lat: 24.8, radius: 5.4, delay: '-1.5s' },
  { id: 'city-taichung', county: '臺中市', lon: 120.68, lat: 24.15, radius: 7.0, delay: '-2.1s' },
  { id: 'city-tainan', county: '臺南市', lon: 120.21, lat: 22.99, radius: 6.0, delay: '-0.5s' },
  { id: 'city-kaohsiung', county: '高雄市', lon: 120.31, lat: 22.62, radius: 7.2, delay: '-1.9s' },
  { id: 'city-hualien', county: '花蓮縣', lon: 121.61, lat: 23.98, radius: 5.4, delay: '-2.6s' },
  { id: 'city-taitung', county: '臺東縣', lon: 121.15, lat: 22.76, radius: 5.0, delay: '-1.2s' },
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
  curveSign: number,
  lengthScale = 1
): { path: string; tipX: number; tipY: number; tipAngleDeg: number; durationSec: number } {
  const rad = ((flowDeg - 90) * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  // Perpendicular vector for subtle graceful aerodynamic curve
  const px = -dy;
  const py = dx;

  const halfLen = Math.min(28, Math.max(15, 13 + ws * 2.1)) * lengthScale;
  const bend = Math.min(9, Math.max(4, 3.5 + ws * 0.6)) * curveSign * lengthScale;

  const x0 = round2(cx - dx * halfLen);
  const y0 = round2(cy - dy * halfLen);
  const ctrlX = round2(cx + px * bend);
  const ctrlY = round2(cy + py * bend);
  const x1 = round2(cx + dx * halfLen);
  const y1 = round2(cy + dy * halfLen);
  const tipAngleDeg = round2((Math.atan2(y1 - ctrlY, x1 - ctrlX) * 180) / Math.PI);

  // Faster wind speeds visibly accelerate golden particle stream
  const durationSec = round2(Math.max(1.5, Math.min(4.8, 5.2 - ws * 0.42)));

  return {
    path: `M ${x0} ${y0} Q ${ctrlX} ${ctrlY} ${x1} ${y1}`,
    tipX: x1,
    tipY: y1,
    tipAngleDeg,
    durationSec,
  };
}

function renderMiniatureLandmark(
  lm: MiniatureLandmark,
  amberHaloId: string,
  dimmed: boolean,
  isCastle: boolean,
  isStorybook: boolean,
  isWuxia: boolean,
  isXianxia: boolean,
  soulHaloId: string,
  bloodHaloId: string,
  windmillDurationSec: number,
  windmillWs: number,
  scaleFactor = 1
) {
  const transformAttr =
    scaleFactor === 1
      ? `translate(${lm.x}, ${lm.y})`
      : `translate(${lm.x}, ${lm.y}) scale(${scaleFactor})`;
  if (isXianxia) {
    const xxKind =
      lm.kind === 'taipei101'
        ? 'taipei101'
        : lm.kind === 'windmill'
          ? 'windmill'
          : 'harbor';
    return (
      <g
        key={lm.id}
        transform={transformAttr}
        opacity={dimmed ? 0.24 : 1}
        className="pointer-events-none"
      >
        <XianxiaMiniatureLandmark
          kind={xxKind}
          windmillDurationSec={Math.max(2.6, 8.6 - Math.min(windmillWs, 12) * 0.45)}
        />
      </g>
    );
  }
  if (isWuxia) {
    const wxKind =
      lm.kind === 'taipei101'
        ? 'taipei101'
        : lm.kind === 'windmill'
          ? 'windmill'
          : 'harbor';
    return (
      <g
        key={lm.id}
        transform={transformAttr}
        opacity={dimmed ? 0.24 : 1}
        className="pointer-events-none"
      >
        <WuxiaMiniatureLandmark
          kind={wxKind}
          windmillDurationSec={Math.max(2.6, 8.6 - Math.min(windmillWs, 12) * 0.45)}
        />
      </g>
    );
  }
  if (isStorybook) {
    const sbKind =
      lm.kind === 'taipei101'
        ? 'taipei101'
        : lm.kind === 'windmill'
          ? 'windmill'
          : 'harbor';
    return (
      <g
        key={lm.id}
        transform={transformAttr}
        opacity={dimmed ? 0.24 : 1}
        className="pointer-events-none"
      >
        <StorybookMiniatureLandmark
          kind={sbKind}
          windmillDurationSec={Math.max(2.2, 8.2 - Math.min(windmillWs, 12) * 0.48)}
        />
      </g>
    );
  }
  if (isCastle) {
    return (
      <g
        key={lm.id}
        transform={transformAttr}
        opacity={dimmed ? 0.22 : 1}
        className="pointer-events-none"
      >
        {lm.kind === 'taipei101' ? (
          /* 惡靈風：尖塔吸血鬼古堡主塔（發光哥德尖窗 ＋ 盤旋小蝙蝠剪影） */
          <g data-testid="castle-vampire-keep">
            <circle cx="0" cy="-16" r="19" fill={`url(#${bloodHaloId})`} opacity="0.58" />
            <circle cx="0" cy="-24" r="14" fill={`url(#${soulHaloId})`} opacity="0.45" />
            {/* Cast nocturnal shadow */}
            <path
              d="M -9 2 L -6 -20 L 0 -33 L 6 -20 L 9 2 Z"
              transform="translate(3.8, 2.8) skewX(15)"
              fill="#05030A"
              opacity="0.52"
            />
            {/* Left & Right Gothic Flank Turrets */}
            <path
              d="M -8.6 2 L -8.6 -10.5 L -6.5 -16.8 L -4.4 -10.5 L -4.4 2 Z"
              fill="#241B36"
              stroke="#B89962"
              strokeWidth="0.55"
              strokeLinejoin="round"
            />
            <path
              d="M 4.4 2 L 4.4 -11.5 L 6.6 -18.2 L 8.8 -11.5 L 8.8 2 Z"
              fill="#191328"
              stroke="#B89962"
              strokeWidth="0.55"
              strokeLinejoin="round"
            />
            {/* Battlemented Curtain Wall connecting turrets */}
            <path
              d="M -5.4 2 L -5.4 -6.8 L -3.6 -6.8 L -3.6 -5.4 L -1.8 -5.4 L -1.8 -6.8 L 1.8 -6.8 L 1.8 -5.4 L 3.6 -5.4 L 3.6 -6.8 L 5.4 -6.8 L 5.4 2 Z"
              fill="#211833"
              stroke="#9D855A"
              strokeWidth="0.45"
            />
            {/* Central Vampire Castle Main Keep & Tall Needle Spire */}
            <path
              d="M -4.2 2 L -3.8 -15.5 L -4.8 -15.5 L -2.6 -22 L 0 -33.5 L 2.6 -22 L 4.8 -15.5 L 3.8 -15.5 L 4.2 2 Z"
              fill="#2B2140"
              stroke="#D8B878"
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
            <path
              d="M 0 -33.5 L 2.6 -22 L 4.8 -15.5 L 3.8 -15.5 L 4.2 2 L 0 2 Z"
              fill="#120D1E"
              opacity="0.75"
            />
            {/* Spire Cross Finial */}
            <line x1="0" y1="-37.2" x2="0" y2="-33.2" stroke="#E8C984" strokeWidth="0.85" />
            <line x1="-2.1" y1="-35.4" x2="2.1" y2="-35.4" stroke="#E8C984" strokeWidth="0.75" />
            {/* Glowing Pointed-Arch Gothic Windows & Crimson Keep Portal */}
            <path d="M -1.3 -10.5 L -1.3 -14.5 Q 0 -16.6 1.3 -14.5 L 1.3 -10.5 Z" fill="#FF4D6D" opacity="0.96" />
            <path d="M -1 -18.2 L -1 -20.8 Q 0 -22.2 1 -20.8 L 1 -18.2 Z" fill="#FDE68A" opacity="0.95" />
            <path d="M -7.3 -5.8 L -7.3 -8.2 Q -6.5 -9.2 -5.7 -8.2 L -5.7 -5.8 Z" fill="#F59E0B" opacity="0.88" />
            <path d="M 5.8 -6.4 L 5.8 -8.8 Q 6.6 -9.8 7.4 -8.8 L 7.4 -6.4 Z" fill="#FF4D6D" opacity="0.88" />
            <path d="M -2.1 2 L -2.1 -2.4 Q 0 -4.8 2.1 -2.4 L 2.1 2 Z" fill="#B8293D" stroke="#D8B878" strokeWidth="0.45" />
            {/* 3 Slowly Orbiting Mini Bat Silhouettes around Vampire Keep Spire */}
            <g className="castle-bat-orbit" style={{ animationDelay: '0s' }}>
              <path
                d="M -11.5 -25 Q -9.8 -27.2 -8.4 -25.4 Q -7 -27.2 -5.3 -25 Q -7.2 -24.6 -8.4 -23.7 Q -9.6 -24.6 -11.5 -25 Z"
                fill="#0D0916"
                stroke="#C8BFD9"
                strokeWidth="0.3"
              />
            </g>
            <g className="castle-bat-orbit" style={{ animationDelay: '-2.1s' }}>
              <path
                d="M 6.2 -29.5 Q 7.6 -31.3 8.8 -29.8 Q 10 -31.3 11.4 -29.5 Q 9.8 -29.2 8.8 -28.4 Q 7.8 -29.2 6.2 -29.5 Z"
                fill="#0D0916"
                stroke="#D8B878"
                strokeWidth="0.3"
              />
            </g>
            <g className="castle-bat-orbit" style={{ animationDelay: '-3.8s' }}>
              <path
                d="M -3.5 -35.8 Q -2.3 -37.2 -1.3 -36 Q -0.3 -37.2 0.9 -35.8 Q -0.5 -35.6 -1.3 -34.9 Q -2.1 -35.6 -3.5 -35.8 Z"
                fill="#140F22"
                stroke="#C8BFD9"
                strokeWidth="0.25"
              />
            </g>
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
      transform={transformAttr}
      opacity={dimmed ? 0.22 : 1}
      className="pointer-events-none"
    >
      {lm.kind === 'taipei101' ? (
        <g data-testid="papercraft-taipei101">
          {/* Warm tungsten lantern aura around Taipei 101 (breathing like cover art) */}
          <g transform="translate(0, -14)">
            <circle
              cx="0"
              cy="0"
              r="18"
              fill={`url(#${amberHaloId})`}
              className="paper-city-twinkle"
              opacity="0.88"
            />
          </g>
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
          {/* Glowing golden window slits & breathing spire beacon */}
          <line x1="-1.2" y1="-6" x2="1.2" y2="-6" stroke="#F5B841" strokeWidth="1" />
          <line x1="-1" y1="-12" x2="1" y2="-12" stroke="#F5B841" strokeWidth="0.95" />
          <line x1="-0.8" y1="-17.5" x2="0.8" y2="-17.5" stroke="#FDE68A" strokeWidth="0.9" />
          <g transform="translate(0, -27.2)">
            <g className="paper-city-twinkle" style={{ animationDelay: '-0.9s' }}>
              <circle cx="0" cy="0" r="6.2" fill={`url(#${amberHaloId})`} />
              <circle cx="0" cy="0" r="1.9" fill="#FFFDF0" />
            </g>
          </g>
        </g>
      ) : lm.kind === 'windmill' ? (
        <g
          data-testid="papercraft-windmill"
          data-windmill-ws={round2(windmillWs)}
          data-windmill-duration={windmillDurationSec}
        >
          {/* Twin miniature papercut coastal windmills driven by live wind speed (ws) */}
          {[
            { ox: -5.5, oy: 1, s: 0.92, delayFactor: 0 },
            { ox: 4.5, oy: -2.5, s: 1.05, delayFactor: 0.37 },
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
              {/* 3 crisp folded paper blades rotating at live wind speed */}
              <g transform="translate(0, -13)">
                <g
                  className="paper-windmill-spin"
                  style={{
                    animationDuration: `${windmillDurationSec}s`,
                    animationDelay:
                      t.delayFactor > 0
                        ? `-${round2(windmillDurationSec * t.delayFactor)}s`
                        : '0s',
                  }}
                >
                  <path d="M 0 0 L -0.9 -7.2 L 0.6 -6.8 Z" fill="#FFFDF8" stroke="#8A7252" strokeWidth="0.35" />
                  <path d="M 0 0 L 6.3 3.6 L 5.4 4.7 Z" fill="#F2E7D3" stroke="#8A7252" strokeWidth="0.35" />
                  <path d="M 0 0 L -5.8 4.2 L -6.4 3.0 Z" fill="#FFFBF2" stroke="#8A7252" strokeWidth="0.35" />
                </g>
                <circle cx="0" cy="0" r="1.2" fill="#F5C45E" stroke="#7E6749" strokeWidth="0.25" />
              </g>
            </g>
          ))}
        </g>
      ) : lm.kind === 'tower85' ? (
        <g>
          {/* Kaohsiung 85 Sky Tower miniature papercut silhouette with golden lantern crown */}
          <g transform="translate(0, -11)">
            <circle
              cx="0"
              cy="0"
              r="15"
              fill={`url(#${amberHaloId})`}
              className="paper-city-twinkle"
              style={{ animationDelay: '-1.4s' }}
              opacity="0.85"
            />
          </g>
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
          <g transform="translate(0, -23.6)">
            <g className="paper-city-twinkle" style={{ animationDelay: '-2.1s' }}>
              <circle cx="0" cy="0" r="5" fill={`url(#${amberHaloId})`} />
              <circle cx="0" cy="0" r="1.6" fill="#FFFDF0" />
            </g>
          </g>
        </g>
      ) : (
        /* Kaohsiung Harbor Glowing Miniature Paper Ferry swaying gently with golden stern ripples */
        <g data-testid="papercraft-ferry">
          <ellipse cx="0" cy="0" rx="13.5" ry="7.8" fill={`url(#${amberHaloId})`} opacity="0.72" />
          {/* Delicate shimmering golden water wake behind stern */}
          <g className="paper-wake-ripple">
            <path
              d="M -12.5 3.4 Q -5.5 5.4 0 3.8 Q 5.5 5.4 11.5 3.4"
              fill="none"
              stroke="#F4C768"
              strokeWidth="0.9"
              strokeLinecap="round"
              opacity="0.86"
            />
            <path
              d="M -15.2 4.8 Q -10.5 6.2 -5.8 4.8"
              fill="none"
              stroke="#FFE4A0"
              strokeWidth="0.65"
              strokeLinecap="round"
              opacity="0.65"
            />
          </g>
          {/* Paper shadow */}
          <path d="M -6.5 2 L 7 2 L 5 4.2 L -5 4.2 Z" fill="#2B1C0E" opacity="0.18" />
          {/* Gently swaying paper ferry hull & glowing cabin */}
          <g className="paper-ferry-bob">
            <path
              d="M -7 0.8 L 7.4 0.8 L 5.2 3.2 L -5.2 3.2 Z"
              fill="#FFF9EC"
              stroke="#7B5E3A"
              strokeWidth="0.55"
              strokeLinejoin="round"
            />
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
            <circle cx="6.4" cy="0.4" r="3.6" fill={`url(#${amberHaloId})`} />
            <circle cx="6.4" cy="0.4" r="1.2" fill="#FFFDF0" />
          </g>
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
  onResetFocus,
  onScrollToDetails,
  hideResetButton = false,
  hideBottomHud = false,
  interactive = true,
  compact = false,
  labelOverlay,
  customCountyVisual,
  hintText,
  mapAriaLabel,
  worldTheme = 'papercraft',
  activeActivityKey = null,
  onSelectActivity,
}: WatercolorMapProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const { fontScale } = useFontScale();
  const geometry = useMemo(() => getTaiwanMapGeometry(), []);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const isLightweightMobile = useMediaQuery('(max-width: 768px), (pointer: coarse)');

  const normalizedFocus = useMemo(
    () => (focusedCounty ? normalizeCountyName(focusedCounty) : null),
    [focusedCounty]
  );
  const normalizedHighlight = useMemo(
    () => (highlightedCounty ? normalizeCountyName(highlightedCounty) : null),
    [highlightedCounty]
  );
  const normalizedHover = useMemo(
    () => (hoveredCounty ? normalizeCountyName(hoveredCounty) : null),
    [hoveredCounty]
  );
  const focusScopeKey = focusedCounty ?? '';

  const [detailState, setDetailState] = useState<{
    scopeKey: string;
    detail: MapDetailSelection;
  } | null>(null);

  const activeDetail =
    detailState && detailState.scopeKey === focusScopeKey ? detailState.detail : null;

  const openDetailPopover = (detail: MapDetailSelection) => {
    if (!interactive) return;
    setDetailState({ scopeKey: focusScopeKey, detail });
  };

  const targetViewBox = useMemo(
    () => geometry.getZoneViewBox(zone, normalizedFocus),
    [geometry, zone, normalizedFocus]
  );

  // 動靜分離縮放：動畫期間由 GPU CSS transform 負責 60fps 滑順過渡，靜止後一次寫入真實 SVG viewBox 並歸零 transform，確保桌機與手機皆呈現 100% 銳利原生向量
  const spotlightTransform = useMemo(
    () => computeSpotlightCssTransform(targetViewBox, MAP_WIDTH, MAP_HEIGHT),
    [targetViewBox]
  );

  const [zoomState, setZoomState] = useState<HybridZoomState>(() => ({
    committedViewBox: targetViewBox,
    transform: 'none',
    transition: 'none',
    phase: 'settled',
  }));
  const targetViewBoxRef = useRef<MapViewBox>(targetViewBox);
  useEffect(() => {
    targetViewBoxRef.current = targetViewBox;
  });

  const committedViewBoxRef = useRef<MapViewBox>(targetViewBox);
  const pendingSettleBoxRef = useRef<MapViewBox | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  const targetViewBoxStr = formatViewBox(targetViewBox);

  useEffect(() => {
    const nextTarget = targetViewBoxRef.current;
    const currentFrom = pendingSettleBoxRef.current ?? committedViewBoxRef.current;
    if (areViewBoxesEqual(currentFrom, nextTarget)) {
      return;
    }

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const commitSettled = (box: MapViewBox) => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      pendingSettleBoxRef.current = null;
      committedViewBoxRef.current = box;
      setZoomState({
        committedViewBox: box,
        transform: 'none',
        transition: 'none',
        phase: 'settled',
      });
    };

    if (reducedMotion) {
      const raf = window.requestAnimationFrame(() => commitSettled(nextTarget));
      return () => window.cancelAnimationFrame(raf);
    }

    const fromTx = computeSpotlightCssTransform(currentFrom, MAP_WIDTH, MAP_HEIGHT).cssTransform;
    const toTx = computeSpotlightCssTransform(nextTarget, MAP_WIDTH, MAP_HEIGHT).cssTransform;
    pendingSettleBoxRef.current = nextTarget;

    // 步驟 1（FLIP 對齊）：先將底圖切回全臺 viewBox 並以 GPU 矩陣對齊目前畫面，確保放大、退回全臺與跨縣市切換零跳動
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      setZoomState({
        committedViewBox: FULL_VIEWBOX,
        transform: fromTx,
        transition: 'none',
        phase: 'animating',
      });

      raf2 = window.requestAnimationFrame(() => {
        // 步驟 2（GPU 合成 60fps 轉場）：啟動硬體加速 CSS transform 平順飛向目標縣市或全臺
        setZoomState({
          committedViewBox: FULL_VIEWBOX,
          transform: toTx,
          transition: ZOOM_TRANSITION_CSS,
          phase: 'animating',
        });

        // 步驟 3（保底靜止結算）：若瀏覽器未觸發 transitionend，於 460ms 後安全寫入真實 viewBox 並解除 GPU 點陣圖層
        if (settleTimerRef.current !== null) {
          window.clearTimeout(settleTimerRef.current);
        }
        settleTimerRef.current = window.setTimeout(() => {
          if (pendingSettleBoxRef.current) {
            commitSettled(pendingSettleBoxRef.current);
          }
        }, 460);
      });
    });

    // 全程防卡死保底：即便 rAF 在背景分頁被節流，最遲 650ms 內也保證安全結算為銳利原生向量
    settleTimerRef.current = window.setTimeout(() => {
      if (pendingSettleBoxRef.current) {
        commitSettled(pendingSettleBoxRef.current);
      }
    }, 650);

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      // 若 StrictMode 或快速切換導致 effect 中斷，保留真實起點供下次啟動，絕不遺失目標結算
      pendingSettleBoxRef.current = null;
    };
  }, [targetViewBoxStr, reducedMotion]);

  const handleStageTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'transform') return;
    if (!pendingSettleBoxRef.current) return;
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    const settledBox = pendingSettleBoxRef.current;
    pendingSettleBoxRef.current = null;
    committedViewBoxRef.current = settledBox;
    setZoomState({
      committedViewBox: settledBox,
      transform: 'none',
      transition: 'none',
      phase: 'settled',
    });
  };

  const activeViewBox = reducedMotion ? targetViewBox : zoomState.committedViewBox;
  const activeViewBoxStr = formatViewBox(activeViewBox);
  const activeTransform = reducedMotion ? 'none' : zoomState.transform;
  const activeTransition = reducedMotion ? 'none' : zoomState.transition;
  const activeZoomPhase = reducedMotion ? 'settled' : zoomState.phase;

  // 按下 Escape：若有詳情氣泡卡先關閉氣泡卡，否則退回全臺總覽
  useEffect(() => {
    if (!interactive) return;
    if (!activeDetail && (!normalizedFocus || !onResetFocus)) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (activeDetail) {
        event.preventDefault();
        setDetailState(null);
      } else if (normalizedFocus && onResetFocus) {
        onResetFocus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [interactive, activeDetail, normalizedFocus, onResetFocus]);

  const isZoomed = zone !== 'all' || Boolean(normalizedFocus);
  // 縮放比例（供小市區放大聚焦時等比微調圖標、風軌與測站標示尺寸，保持清晰不擁擠）
  const zoomRatio = Math.max(0.06, Math.min(1, targetViewBox.width / MAP_WIDTH));
  const detailScale = normalizedFocus
    ? Math.max(0.24, Math.min(0.95, Math.pow(zoomRatio, 0.72)))
    : 1;
  const strokeZoomScale = normalizedFocus
    ? Math.max(0.22, Math.min(1, Math.pow(zoomRatio, 0.65)))
    : 1;

  // 所有地圖 SVG 裝飾與離島郵票文字同步綁定三段字級倍率（1.0 / 1.22 / 1.45）
  const tropicFontSize = computeEffectiveSvgFontSize(9.5, fontScale, { maxSize: 16 });
  const seaLabelFontSize = computeEffectiveSvgFontSize(11.5, fontScale, { maxSize: 18 });
  const compassNorthFontSize = computeEffectiveSvgFontSize(10.5, fontScale, { maxSize: 16 });
  const compassSouthFontSize = computeEffectiveSvgFontSize(8.5, fontScale, { maxSize: 14 });
  const mountainLabelFontSize = computeEffectiveSvgFontSize(9.5, fontScale, { maxSize: 16 });
  const stampCountyFontSize = computeEffectiveSvgFontSize(10.5, fontScale, { maxSize: 15.5 });
  const stampValueFontSize = computeEffectiveSvgFontSize(10, fontScale, { maxSize: 14.8 });
  const stampSubtitleFontSize = computeEffectiveSvgFontSize(8.2, fontScale, { maxSize: 12.6 });

  // 地圖內 HTML 氣泡卡（測站／電廠）與底部 HUD 隨字級顯著放大之純 rem 字級
  const popoverBadgeTextClass =
    fontScale === 'xlarge'
      ? 'text-[0.9375rem]'
      : fontScale === 'large'
        ? 'text-sm'
        : 'text-[0.8125rem]';
  const popoverTitleTextClass =
    fontScale === 'xlarge'
      ? 'text-[1.1875rem]'
      : fontScale === 'large'
        ? 'text-[1.125rem]'
        : 'text-[1.0625rem]';
  const popoverLabelTextClass =
    fontScale === 'xlarge'
      ? 'text-[0.9375rem]'
      : fontScale === 'large'
        ? 'text-sm'
        : 'text-[0.8125rem]';
  const popoverValueTextClass =
    fontScale === 'xlarge'
      ? 'text-[1.125rem]'
      : fontScale === 'large'
        ? 'text-base'
        : 'text-[0.9375rem]';
  const popoverUnitTextClass =
    fontScale === 'xlarge'
      ? 'text-sm'
      : fontScale === 'large'
        ? 'text-[0.8125rem]'
        : 'text-[0.75rem]';
  const popoverGridColsClass =
    fontScale === 'xlarge' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2';

  // 放大聚焦單一縣市時之底部 HUD 精簡健康摘要
  const focusedHudSummary = useMemo(() => {
    if (!normalizedFocus || !snapshot) return null;
    const reading = snapshot.counties[normalizedFocus];
    if (!reading) return null;
    return buildCitizenHealthSummary(normalizedFocus, reading);
  }, [normalizedFocus, snapshot]);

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

  const projectedCityLights = useMemo(() => {
    return PAPERCRAFT_CITY_LIGHTS.map((city) => {
      const pt = geometry.projectPoint(city.lon, city.lat, city.county);
      if (!pt) return null;
      return { ...city, point: pt };
    }).filter((c): c is NonNullable<typeof c> => c !== null);
  }, [geometry]);

  // Live Central Taiwan wind speed driving the miniature papercut windmills
  const centralWindSpeed =
    snapshot?.counties['彰化縣']?.ws ?? snapshot?.counties['臺中市']?.ws ?? 2.8;
  const windmillDurationSec = computeWindmillDurationSec(centralWindSpeed);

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
  const cuteGhostGlowId = `${mapId}-cute-ghost-glow`;
  const wraithAuraMidId = `${mapId}-wraith-aura-mid`;
  const wraithAuraHighId = `${mapId}-wraith-aura-high`;
  const craneGlowId = `${mapId}-crane-glow`;
  const smogShadowMidId = `${mapId}-smog-shadow-mid`;
  const smogShadowHeavyId = `${mapId}-smog-shadow-heavy`;
  const cloudSeaGradId = `${mapId}-cloud-sea-grad`;
  const cityLampGlowId = `${mapId}-city-lamp-glow`;
  const islandMaskId = `${mapId}-island-clip`;

  // Layered origami Central Mountain Range (Papercraft) vs Obsidian Ridge (Castlevania) vs Sage Hills (Storybook) vs Blue-Green Ink Wash (Wuxia) vs Jade Floating Peaks (Xianxia)
  const mountainFillByLevel: Record<
    1 | 2 | 3,
    { fill: string; opacity: number; shadowDx: number; shadowDy: number }
  > = isCastle
    ? {
        1: { fill: '#261F38', opacity: 0.62, shadowDx: 3.4, shadowDy: 4.5 },
        2: { fill: '#332A4A', opacity: 0.78, shadowDx: 2.6, shadowDy: 3.6 },
        3: { fill: '#453A63', opacity: 0.9, shadowDx: 2.0, shadowDy: 2.8 },
      }
    : isStorybook
      ? {
          1: { fill: '#B5CCB9', opacity: 0.52, shadowDx: 1.8, shadowDy: 2.4 },
          2: { fill: '#8FA996', opacity: 0.68, shadowDx: 1.4, shadowDy: 2.0 },
          3: { fill: '#6F8E78', opacity: 0.82, shadowDx: 1.0, shadowDy: 1.5 },
        }
      : isWuxia
        ? {
            1: { fill: `url(#${mapId}-wx-ridge)`, opacity: 0.66, shadowDx: 1.2, shadowDy: 1.6 },
            2: { fill: `url(#${mapId}-wx-ridge-deep)`, opacity: 0.78, shadowDx: 1.0, shadowDy: 1.4 },
            3: { fill: '#2D5950', opacity: 0.88, shadowDx: 0.8, shadowDy: 1.1 },
          }
        : isXianxia
          ? {
              1: { fill: '#1C444D', opacity: 0.54, shadowDx: 1.4, shadowDy: 1.8 },
              2: { fill: '#286666', opacity: 0.72, shadowDx: 1.1, shadowDy: 1.4 },
              3: { fill: '#47B89B', opacity: 0.82, shadowDx: 0.8, shadowDy: 1.1 },
            }
          : {
              1: { fill: '#EFE6D5', opacity: 0.44, shadowDx: 3.2, shadowDy: 4.4 },
              2: { fill: '#F7F0E2', opacity: 0.62, shadowDx: 2.5, shadowDy: 3.5 },
              3: { fill: '#FFFBF2', opacity: 0.82, shadowDx: 1.9, shadowDy: 2.7 },
            };

  // Precompute which main counties need creeping miasma fog clips in 惡靈風 mode
  const miasmaCounties = useMemo(() => {
    if (!isCastle) return [];
    return mainCounties.filter((county) => {
      const reading = snapshot?.counties[county.name];
      const customVis = customCountyVisual
        ? customCountyVisual(county.name, reading)
        : null;
      const val = readMetric(reading, metric);
      const levelIdx = customVis ? customVis.levelIndex : getLevelIndex(metric, val);
      return levelIdx >= 2;
    });
  }, [isCastle, mainCounties, snapshot, customCountyVisual, metric]);

  // Dynamic Air-Quality Ecology / Spirit Layer (shared selection for both 暖光紙雕 & 惡靈風)
  // 聚焦單一縣市時（包含 3 座離島郵票框），強制保底呈現主角專屬動態，絕不因全臺抽樣或普通帶被略過
  const spiritsEnabled = layers.spirits ?? true;
  const activeSpirits = useMemo(() => {
    if (!spiritsEnabled || !snapshot) return [];
    const candidates: SpiritCandidate[] = [];
    const sourceCounties = normalizedFocus ? geometry.counties : mainCounties;

    for (const county of sourceCounties) {
      if (normalizedFocus && county.name !== normalizedFocus) continue;
      if (!normalizedFocus && zone !== 'all' && county.zone !== zone) continue;

      const reading = snapshot.counties[county.name];
      if (!reading) continue;

      const isFocusProtagonist = normalizedFocus === county.name;
      const customVis = customCountyVisual
        ? customCountyVisual(county.name, reading)
        : null;
      // 缺測時不派出角色，避免以 0 判成好空氣
      const aqhi = calculateReadingAQHI(reading);
      if (aqhi === null) continue;
      const goodAirScore = calculateGoodAirScore(aqhi);
      const val = readMetric(reading, metric);
      const levelIndex = customVis ? customVis.levelIndex : getLevelIndex(metric, val);

      const status = customVis
        ? classifyAirSpirit({
            goodAirScore,
            aqhi,
            levelIndex,
            forceForFocus: isFocusProtagonist,
          })
        : classifyAirSpirit({
            goodAirScore,
            aqhi,
            aqi: metric === 'aqi' ? (readMetric(reading, 'aqi') ?? undefined) : undefined,
            levelIndex,
            forceForFocus: isFocusProtagonist,
          });
      if (!status) continue;

      const focusCenterX = (county.focusBounds[0][0] + county.focusBounds[1][0]) / 2;
      const focusCenterY = (county.focusBounds[0][1] + county.focusBounds[1][1]) / 2;
      const [cx, cy] = isFocusProtagonist
        ? county.isIslandStamp
          ? [county.centroid[0], county.centroid[1] + 2]
          : [focusCenterX, focusCenterY]
        : county.centroid;

      const priorityScore =
        status.kind === 'fierce-wraith'
          ? 120 + status.severity * 35 + (100 - goodAirScore)
          : 60 + goodAirScore;

      candidates.push({
        countyName: county.name,
        zone: county.zone,
        x: cx,
        y: isFocusProtagonist ? cy - 2 : cy - 6,
        status,
        priorityScore,
      });
    }

    if (normalizedFocus) {
      return candidates;
    }

    return selectRepresentativeSpirits(
      candidates,
      normalizedHover,
      normalizedHighlight,
      compact ? 5 : 7,
      compact ? 64 : 54
    );
  }, [
    spiritsEnabled,
    snapshot,
    geometry.counties,
    mainCounties,
    normalizedFocus,
    normalizedHover,
    normalizedHighlight,
    zone,
    customCountyVisual,
    metric,
    compact,
  ]);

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
      .flatMap((a) => {
        const wd = readWindDirection(a.r);
        const ws = readMetric(a.r, 'ws');
        if (wd === null || ws === null) return [];
        const curve = buildGoldenWindCurve(a.cx, a.cy, (wd + 180) % 360, ws * 1.15, a.sign);
        return [{ id: a.id, ...curve }];
      });
  }, [snapshot]);

  // 聚焦單一縣市時，為該縣市（含小市區與離島）生成 2 條貼合比例之真實風向流線
  const focusedWindTrails = useMemo(() => {
    if (!normalizedFocus || !snapshot) return [];
    const targetCounty = geometry.countyByName[normalizedFocus];
    const reading = snapshot.counties[normalizedFocus];
    const wd = readWindDirection(reading);
    const ws = readMetric(reading, 'ws');
    if (!targetCounty || wd === null || ws === null) return [];

    const flowDeg = (wd + 180) % 360;
    const [[minX, minY], [maxX, maxY]] = targetCounty.focusBounds;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const span = Math.max(16, Math.min(maxX - minX, maxY - minY));
    const offset = span * 0.24;
    const lengthScale = Math.max(0.28, Math.min(1.05, (span * 0.42) / 18));

    return [
      {
        id: `focus-wind-1-${targetCounty.id}`,
        ...buildGoldenWindCurve(cx - offset, cy - offset * 0.45, flowDeg, ws, 1, lengthScale),
      },
      {
        id: `focus-wind-2-${targetCounty.id}`,
        ...buildGoldenWindCurve(cx + offset * 0.85, cy + offset * 0.55, flowDeg, ws, -1, lengthScale),
      },
    ];
  }, [normalizedFocus, snapshot, geometry.countyByName]);

  const showTopHeaderBar = Boolean(
    (interactive && normalizedFocus && !hideResetButton) || labelOverlay
  );

  return (
    <div
      className="relative w-full overflow-hidden rounded-xl border border-[#D8C9AE] bg-[#F7F0E2] castle:border-[#8F7448] castle:bg-[#1B1626] storybook:border-[#B6C7CF] storybook:bg-[#DCE8EE] wuxia:border-[#C5BBA8] wuxia:bg-[#EFE8D9] xianxia:border-[#D8B872]/50 xianxia:bg-[#0F1D28] desk-map-sheet"
      data-testid={`watercolor-map-${mapId}`}
      data-focused-county={normalizedFocus ?? ''}
      data-target-viewbox={targetViewBoxStr}
      data-viewbox={activeViewBoxStr}
      data-zoom-phase={activeZoomPhase}
      data-gpu-scale={spotlightTransform.scale}
      data-mobile-lightweight={isLightweightMobile ? 'true' : 'false'}
      data-font-scale={fontScale}
    >
      {showTopHeaderBar ? (
        <div
          data-testid={`map-top-bar-${mapId}`}
          className={`relative z-20 flex min-h-[2.75rem] flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${
            isCastle
              ? 'border-[#3E3159] bg-[#140F22]/96'
              : isStorybook
                ? 'border-[#C9B9A6] bg-[#FAF5EB]/96'
                : isWuxia
                  ? 'border-[#CFC5B3] bg-[#F3EEE3]/96'
                  : isXianxia
                    ? 'border-[#D8B872]/35 bg-[#122431]/96'
                    : 'border-[#D9C8AA] bg-[#F4EAD6]/96'
          }`}
        >
          {interactive && normalizedFocus && !hideResetButton ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDetailState(null);
                onResetFocus?.();
              }}
              data-testid={`map-reset-zoom-btn-${mapId}`}
              className="inline-flex min-h-[2.25rem] max-w-full items-center gap-1.5 rounded-lg border border-[#C6A264] bg-[#FBF6EA] px-2.5 py-1 text-sm font-semibold text-[#332419] shadow-[0_2px_0_#CBB99B] transition-colors hover:bg-[#FFFDF6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A264] castle:border-[#C9A66B]/85 castle:bg-[#1B142B] castle:text-[#F6E2B3] castle:shadow-[0_2px_0_#09070F] castle:hover:bg-[#2A2042] storybook:border-[#8FA996] storybook:bg-[#FAF5EB] storybook:text-[#2A4D38] storybook:shadow-[0_2px_0_#C9D9CE] storybook:hover:bg-[#EAF2EC] wuxia:rounded-[4px] wuxia:border-[#2A3033] wuxia:bg-[#F7F3EA] wuxia:text-[#1F2426] wuxia:shadow-none wuxia:hover:bg-[#EFE8D9] xianxia:border-[#D8B872]/70 xianxia:bg-[#152936] xianxia:text-[#EFF6F6] xianxia:shadow-[0_2px_0_#0A151D] xianxia:hover:bg-[#1C3848]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">返回全臺總覽</span>
              <span className="wuxia-chop-seal rounded bg-[#E9DEC8] px-1.5 py-0.5 font-serif text-[0.8125rem] font-bold text-[#6E481A] castle:bg-[#33254D] castle:text-[#E8C984] storybook:bg-[#E7F0EA] storybook:text-[#2A4D38] xianxia:bg-[#47B89B]/22 xianxia:text-[#F2C96B]">
                {normalizedFocus}
              </span>
            </button>
          ) : null}

          {labelOverlay ? (
            <div className="ml-auto max-w-full rounded-md border border-[#CEBC9D] bg-[#FFFBF2] px-2.5 py-1 text-[0.8125rem] font-mono font-semibold leading-snug text-[#3B2B1E] shadow-[0_1px_0_#D8C9AE] sm:text-sm castle:border-[#9A7C4C] castle:bg-[#1B142E] castle:text-[#F0E2C4] castle:shadow-[0_1px_0_#09070F] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:shadow-[0_1px_0_#D7C8B4] wuxia:rounded-[3px] wuxia:border-[#6E7470] wuxia:bg-[#F7F3EA] wuxia:text-[#1F2426] wuxia:shadow-none xianxia:border-[#D8B872]/55 xianxia:bg-[#152936] xianxia:text-[#F2C96B] xianxia:shadow-[0_1px_0_#0A151D]">
              {labelOverlay}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 動靜分離縮放舞台外層裁切框：將超大背景矩形與縮放過渡嚴格裁切於畫布內，避免遮擋頂部工具列 */}
      <div className="relative w-full overflow-hidden">
      {/* 動靜分離縮放舞台：過渡期間啟用 GPU 硬體加速 CSS transform；靜止後立即寫入真實 SVG viewBox 並卸載 transform，維持 100% 原生銳利向量 */}
      <div
        data-testid={`map-transform-stage-${mapId}`}
        data-scale={spotlightTransform.scale}
        data-transform={activeTransform}
        data-zoom-phase={activeZoomPhase}
        onTransitionEnd={handleStageTransitionEnd}
        className="relative w-full"
        style={{
          aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}`,
          transformOrigin: '0 0',
          transform: activeTransform,
          transition: activeTransition,
          willChange: activeZoomPhase === 'animating' ? 'transform' : 'auto',
          backfaceVisibility: activeZoomPhase === 'animating' ? 'hidden' : undefined,
        }}
      >
        <svg
          viewBox={activeViewBoxStr}
          className="block h-full w-full select-none"
          style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}`, overflow: 'visible' }}
          role="img"
          aria-label={
            mapAriaLabel ??
            (isCastle
              ? `臺灣空氣品質惡靈風魔導古卷地圖 (${POLLUTANT_CONFIGS[metric].label})`
              : isStorybook
                ? `臺灣空氣品質童話繪本水粉插畫地圖 (${POLLUTANT_CONFIGS[metric].label})`
                : isWuxia
                  ? `臺灣空氣品質水墨江湖宣紙卷軸地圖 (${POLLUTANT_CONFIGS[metric].label})`
                  : isXianxia
                    ? `臺灣空氣品質仙俠御劍青黛雲海地圖 (${POLLUTANT_CONFIGS[metric].label})`
                    : `臺灣空氣品質立體書紙雕水彩地圖 (${POLLUTANT_CONFIGS[metric].label})`)
          }
        >
          <defs>
            {isStorybook ? <StorybookMapDefs mapId={mapId} /> : null}
            {isWuxia ? <WuxiaMapDefs mapId={mapId} /> : null}
            {isXianxia ? <XianxiaMapDefs mapId={mapId} /> : null}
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

                {/* 惡靈風：空氣清新區可愛小幽靈柔和月光薄荷光暈 */}
                <radialGradient id={cuteGhostGlowId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#E6FFF5" stopOpacity="0.82" />
                  <stop offset="48%" stopColor="#6EE7B7" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#3C9D78" stopOpacity="0" />
                </radialGradient>

                {/* 惡靈風：空污警戒區惡靈暗紫紅怨氣光環 */}
                <radialGradient id={wraithAuraMidId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.62" />
                  <stop offset="48%" stopColor="#7E22CE" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#1E0B2E" stopOpacity="0" />
                </radialGradient>

                {/* 惡靈風：重度空污區深淵怨靈強烈黑紫血紅光環 */}
                <radialGradient id={wraithAuraHighId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FF2E54" stopOpacity="0.8" />
                  <stop offset="45%" stopColor="#9333EA" stopOpacity="0.48" />
                  <stop offset="100%" stopColor="#140724" stopOpacity="0" />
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

                {/* 暖光紙雕：空氣清新區摺紙白紙鶴柔和暖金日光光暈 */}
                <radialGradient id={craneGlowId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFFDF2" stopOpacity="0.85" />
                  <stop offset="48%" stopColor="#FCE094" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#F5B841" stopOpacity="0" />
                </radialGradient>

                {/* 暖光紙雕：橘色提醒區低垂霧霾紙雲淡灰褐陰影 */}
                <radialGradient id={smogShadowMidId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#5C4D3E" stopOpacity="0.32" />
                  <stop offset="56%" stopColor="#7C6B5A" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#4A3C2E" stopOpacity="0" />
                </radialGradient>

                {/* 暖光紙雕：紅害／紫爆區厚重霧霾紙雲深暗遮光陰影 */}
                <radialGradient id={smogShadowHeavyId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#3B2E28" stopOpacity="0.54" />
                  <stop offset="54%" stopColor="#5A463E" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#2B1F19" stopOpacity="0" />
                </radialGradient>

                {/* 暖光紙雕：中央山脈折紙群峰間極淡暖白絲狀紙雲海漸層 */}
                <linearGradient id={cloudSeaGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FFFDF6" stopOpacity="0" />
                  <stop offset="30%" stopColor="#FFFDF6" stopOpacity="0.62" />
                  <stop offset="70%" stopColor="#FBF4E4" stopOpacity="0.58" />
                  <stop offset="100%" stopColor="#FFFDF6" stopOpacity="0" />
                </linearGradient>

                {/* 暖光紙雕：封面圖同款主要城市微縮暖燈火光點 */}
                <radialGradient id={cityLampGlowId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFFDE8" stopOpacity="0.96" />
                  <stop offset="38%" stopColor="#FFD166" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#E69A28" stopOpacity="0" />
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

          {/* LAYER 0: Cotton Watercolor Paper Sheet (Papercraft) vs Grimoire Scroll (Castlevania) vs Misty Sky Gouache (Storybook) vs Xuan Paper Scroll (Wuxia) vs Celestial Jade Sky (Xianxia) */}
          <rect
            x="-420"
            y="-420"
            width={MAP_WIDTH + 840}
            height={MAP_HEIGHT + 840}
            fill={
              isCastle
                ? `url(#${castleBgId})`
                : isStorybook
                  ? `url(#${mapId}-sb-sea)`
                  : isWuxia
                    ? `url(#${mapId}-wx-paper)`
                    : isXianxia
                      ? `url(#${mapId}-xx-sky)`
                      : `url(#${cottonPaperBgId})`
            }
            data-testid={`map-ocean-backdrop-${mapId}`}
            onClick={
              interactive && (activeDetail || normalizedFocus)
                ? () => {
                    if (activeDetail) {
                      setDetailState(null);
                    } else {
                      onResetFocus?.();
                    }
                  }
                : undefined
            }
            className={
              interactive && (activeDetail || normalizedFocus) ? 'cursor-zoom-out' : undefined
            }
          />

          {/* Storybook Layer 1 Distant Clouds / Wuxia Song Water Ripples & Ink Mist / Xianxia Constellation & Celestial Clouds */}
          {isStorybook && layers.oceanDecor && !isZoomed ? <StorybookDistantClouds /> : null}
          {isWuxia ? (
            <>
              <rect
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                fill={`url(#${mapId}-wx-song-waves)`}
                className="pointer-events-none"
              />
              <rect
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                fill={`url(#${mapId}-wx-paper-grain)`}
                className="pointer-events-none"
              />
              <rect
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                fill={`url(#${mapId}-wx-edge-wash)`}
                className="pointer-events-none"
              />
              {layers.oceanDecor && !isZoomed ? <WuxiaInkMistClouds /> : null}
            </>
          ) : null}
          {isXianxia && layers.oceanDecor && !isZoomed ? (
            <>
              <rect
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                fill={`url(#${mapId}-xx-constellation)`}
                className="pointer-events-none"
              />
              <XianxiaCelestialClouds />
            </>
          ) : null}

          {/* Cartographic Double-Rule Border */}
          <rect
            x="9"
            y="9"
            width={MAP_WIDTH - 18}
            height={MAP_HEIGHT - 18}
            rx={isWuxia ? '1' : '5'}
            fill="none"
            stroke={
              isCastle
                ? `url(#${silverGoldId})`
                : isStorybook
                  ? '#FDF9F0'
                  : isWuxia
                    ? '#2A3033'
                    : isXianxia
                      ? '#D8B872'
                      : '#C9B799'
            }
            strokeWidth={isCastle ? '1.15' : isStorybook ? '1.25' : isWuxia ? '1.6' : isXianxia ? '1.1' : '0.9'}
            opacity={isCastle ? '0.82' : isStorybook ? '0.88' : isWuxia ? '0.84' : isXianxia ? '0.62' : '0.72'}
            className="pointer-events-none"
          />
          <rect
            x="13"
            y="13"
            width={MAP_WIDTH - 26}
            height={MAP_HEIGHT - 26}
            rx={isWuxia ? '0.5' : '3'}
            fill="none"
            stroke={
              isCastle
                ? '#7B6794'
                : isStorybook
                  ? '#9BB4C0'
                  : isWuxia
                    ? '#6E7470'
                    : isXianxia
                      ? '#47B89B'
                      : '#D6C6AA'
            }
            strokeWidth={isCastle ? '0.65' : isWuxia ? '0.75' : isXianxia ? '0.6' : '0.55'}
            strokeDasharray={isWuxia ? undefined : '4 4'}
            opacity={isCastle ? '0.68' : isWuxia ? '0.68' : isXianxia ? '0.45' : '0.65'}
            className="pointer-events-none"
          />

          {isWuxia && !isZoomed ? (
            <WuxiaScrollCornerFretwork mapWidth={MAP_WIDTH} mapHeight={MAP_HEIGHT} />
          ) : null}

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
                <g opacity={isCastle ? '0.72' : isStorybook ? '0.78' : isWuxia ? '0.62' : isXianxia ? '0.58' : '0.85'}>
                  <path
                    d={geometry.mainIslandSilhouette}
                    fill="none"
                    stroke={
                      isCastle
                        ? '#2C2340'
                        : isStorybook
                          ? '#EEF5F8'
                          : isWuxia
                            ? '#D4CCB9'
                            : isXianxia
                              ? '#1E4656'
                              : '#E4D9C4'
                    }
                    strokeWidth="62"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={isCastle ? '0.52' : isStorybook ? '0.55' : isWuxia ? '0.32' : isXianxia ? '0.46' : '0.45'}
                  />
                  <path
                    d={geometry.mainIslandSilhouette}
                    fill="none"
                    stroke={
                      isCastle
                        ? '#3D3158'
                        : isStorybook
                          ? '#FDF9F0'
                          : isWuxia
                            ? '#BFC8C4'
                            : isXianxia
                              ? '#47B89B'
                              : '#DFD2BA'
                    }
                    strokeWidth="28"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={isCastle ? '0.58' : isStorybook ? '0.65' : isWuxia ? '0.36' : isXianxia ? '0.28' : '0.55'}
                  />
                </g>
              ) : null}

              {/* Tropic of Cancer 23.5°N */}
              <line
                x1="158"
                y1="406"
                x2="594"
                y2="406"
                stroke={
                  isCastle
                    ? '#7B6D96'
                    : isStorybook
                      ? '#7A5C48'
                      : isWuxia
                        ? '#737E82'
                        : isXianxia
                          ? '#D8B872'
                          : '#A89375'
                }
                strokeWidth="0.85"
                strokeDasharray="6 5"
                opacity={isCastle ? '0.58' : isStorybook ? '0.52' : isWuxia ? '0.5' : isXianxia ? '0.48' : '0.6'}
              />
              <text
                x="588"
                y="399"
                textAnchor="end"
                fill={
                  isCastle
                    ? '#A799BE'
                    : isStorybook
                      ? '#4E626E'
                      : isWuxia
                        ? '#4A5357'
                        : isXianxia
                          ? '#B9D3D6'
                          : '#7D684E'
                }
                fontSize={tropicFontSize}
                fontWeight="600"
                className="font-serif"
              >
                北回歸線 23.5°N
              </text>

              {/* Sea Waves */}
              {INTAGLIO_WAVES.map((w, idx) => (
                <g key={idx} transform={`translate(${w.x}, ${w.y}) scale(${w.scale})`} opacity={isWuxia ? '0.46' : isXianxia ? '0.5' : '0.58'}>
                  <path
                    d="M -20 2 Q -12 -3 -4 2 Q 4 -3 12 2 Q 18 -2 23 2"
                    fill="none"
                    stroke={
                      isCastle
                        ? '#655884'
                        : isStorybook
                          ? '#FDF9F0'
                          : isWuxia
                            ? '#8D989C'
                            : isXianxia
                              ? '#47B89B'
                              : '#B4A184'
                    }
                    strokeWidth={isStorybook ? '1.35' : '1.05'}
                    strokeLinecap="round"
                  />
                  <path
                    d="M -14 6.2 Q -7 2.8 0 6.2 Q 7 2.8 14 6.2"
                    fill="none"
                    stroke={
                      isCastle
                        ? '#483D63'
                        : isStorybook
                          ? '#9AB6C4'
                          : isWuxia
                            ? '#AAB4B6'
                            : isXianxia
                              ? '#D8B872'
                              : '#C9B89C'
                    }
                    strokeWidth="0.85"
                    strokeLinecap="round"
                  />
                </g>
              ))}

              {/* Sea Typography */}
              <text
                x="96"
                y="505"
                fill={
                  isCastle
                    ? '#8F82AA'
                    : isStorybook
                      ? '#49616E'
                      : isWuxia
                        ? '#4A5357'
                        : isXianxia
                          ? '#B9D3D6'
                          : '#8C775D'
                }
                fontSize={seaLabelFontSize}
                letterSpacing="5"
                fontFamily={isWuxia ? 'var(--font-wuxia-kai)' : undefined}
                className="font-serif"
                opacity="0.86"
              >
                臺灣海峽
              </text>
              <text
                x="546"
                y="462"
                fill={
                  isCastle
                    ? '#8F82AA'
                    : isStorybook
                      ? '#49616E'
                      : isWuxia
                        ? '#4A5357'
                        : isXianxia
                          ? '#B9D3D6'
                          : '#8C775D'
                }
                fontSize={seaLabelFontSize}
                letterSpacing="5"
                fontFamily={isWuxia ? 'var(--font-wuxia-kai)' : undefined}
                className="font-serif"
                opacity="0.86"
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
                    fontSize={compassNorthFontSize}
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
                    fontSize={compassSouthFontSize}
                    fill="#B8AECB"
                    className="font-serif"
                  >
                    南
                  </text>
                </g>
              ) : isStorybook ? (
                /* 童話繪本：溫潤米白與鼠尾草綠羅盤 */
                <g transform="translate(534, 666)">
                  <circle cx="2" cy="3" r="30.5" fill="#4E3E32" opacity="0.12" />
                  <circle
                    cx="0"
                    cy="0"
                    r="29.5"
                    fill="#FAF5EB"
                    stroke="#8FA996"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="24.5"
                    fill="none"
                    stroke="#C9B9A6"
                    strokeWidth="0.75"
                    strokeDasharray="2.5 2.5"
                  />
                  <path d="M 0 -22 L -4.2 0 L 0 -3 Z" fill="#E06B53" stroke="#7A5C48" strokeWidth="0.4" />
                  <path d="M 0 -22 L 4.2 0 L 0 -3 Z" fill="#C4533C" stroke="#7A5C48" strokeWidth="0.4" />
                  <path d="M 0 20 L -3.6 0 L 0 2.6 Z" fill="#DCE8EE" stroke="#7A5C48" strokeWidth="0.35" />
                  <path d="M 0 20 L 3.6 0 L 0 2.6 Z" fill="#8FA996" stroke="#7A5C48" strokeWidth="0.35" />
                  <path d="M -20 0 L 0 -3.4 L -2.6 0 Z" fill="#F2E9D8" stroke="#7A5C48" strokeWidth="0.35" />
                  <path d="M -20 0 L 0 3.4 L -2.6 0 Z" fill="#8FA996" stroke="#7A5C48" strokeWidth="0.35" />
                  <path d="M 20 0 L 0 -3.4 L 2.6 0 Z" fill="#F2E9D8" stroke="#7A5C48" strokeWidth="0.35" />
                  <path d="M 20 0 L 0 3.4 L 2.6 0 Z" fill="#8FA996" stroke="#7A5C48" strokeWidth="0.35" />
                  <circle cx="0" cy="0" r="3.1" fill="#F4B956" stroke="#FDF9F0" strokeWidth="0.9" />
                  <text
                    x="0"
                    y="-33"
                    textAnchor="middle"
                    fontSize={compassNorthFontSize}
                    fontWeight="700"
                    fill="#3D2E25"
                    className="font-serif"
                  >
                    N
                  </text>
                  <text
                    x="0"
                    y="41"
                    textAnchor="middle"
                    fontSize={compassSouthFontSize}
                    fill="#5B483D"
                    className="font-serif"
                  >
                    南
                  </text>
                </g>
              ) : isXianxia ? (
                /* 仙俠御劍：青玉八卦星象羅盤 */
                <g transform="translate(534, 666)">
                  <polygon
                    points="-12,-29 12,-29 29,-12 29,12 12,29 -12,29 -29,12 -29,-12"
                    fill="#132634"
                    stroke="#D8B872"
                    strokeWidth="1.35"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="21"
                    fill="none"
                    stroke="#47B89B"
                    strokeWidth="0.8"
                    strokeDasharray="3 2.5"
                  />
                  <path d="M 0 -20 L -3.6 0 L 0 -2.6 Z" fill="#F2C96B" />
                  <path d="M 0 -20 L 3.6 0 L 0 -2.6 Z" fill="#B68B38" />
                  <path d="M 0 18 L -3.2 0 L 0 2.4 Z" fill="#47B89B" />
                  <path d="M 0 18 L 3.2 0 L 0 2.4 Z" fill="#286B64" />
                  <path d="M -18 0 L 0 -3 L -2.2 0 Z" fill="#47B89B" />
                  <path d="M 18 0 L 0 3 L 2.2 0 Z" fill="#D8B872" />
                  <circle cx="0" cy="0" r="2.8" fill="#152936" stroke="#F2C96B" strokeWidth="1" />
                  <text
                    x="0"
                    y="-33"
                    textAnchor="middle"
                    fontSize={compassNorthFontSize}
                    fontWeight="700"
                    fill="#F2C96B"
                    className="font-serif"
                  >
                    北
                  </text>
                  <text
                    x="0"
                    y="41"
                    textAnchor="middle"
                    fontSize={compassSouthFontSize}
                    fill="#B9D3D6"
                    className="font-serif"
                  >
                    南
                  </text>
                </g>
              ) : isWuxia ? (
                /* 水墨江湖：古籍羅盤司南（宣紙、松煙墨線與硃砂指北針） */
                <g transform="translate(534, 666)">
                  <circle cx="0" cy="0" r="29" fill="#F6F2E8" stroke="#4A5357" strokeWidth="1.4" />
                  <circle
                    cx="0"
                    cy="0"
                    r="23.5"
                    fill="none"
                    stroke="#8D989C"
                    strokeWidth="0.7"
                    strokeDasharray="2.5 2.5"
                  />
                  <path d="M 0 -21 L -3.6 0 L 0 -2.6 Z" fill="#B83B2E" stroke="#1F2426" strokeWidth="0.35" />
                  <path d="M 0 -21 L 3.6 0 L 0 -2.6 Z" fill="#8C261C" stroke="#1F2426" strokeWidth="0.35" />
                  <path d="M 0 19 L -3.2 0 L 0 2.4 Z" fill="#E9E1D2" stroke="#4A5357" strokeWidth="0.35" />
                  <path d="M 0 19 L 3.2 0 L 0 2.4 Z" fill="#4D7A6E" stroke="#4A5357" strokeWidth="0.35" />
                  <path d="M -19 0 L 0 -3 L -2.2 0 Z" fill="#E9E1D2" stroke="#4A5357" strokeWidth="0.35" />
                  <path d="M -19 0 L 0 3 L -2.2 0 Z" fill="#5B7B8C" stroke="#4A5357" strokeWidth="0.35" />
                  <path d="M 19 0 L 0 -3 L 2.2 0 Z" fill="#E9E1D2" stroke="#4A5357" strokeWidth="0.35" />
                  <path d="M 19 0 L 0 3 L 2.2 0 Z" fill="#5B7B8C" stroke="#4A5357" strokeWidth="0.35" />
                  <circle cx="0" cy="0" r="2.8" fill="#1F2426" stroke="#F3EEE3" strokeWidth="0.8" />
                  <text
                    x="0"
                    y="-33"
                    textAnchor="middle"
                    fontSize={compassNorthFontSize}
                    fontWeight="700"
                    fill="#B83B2E"
                    className="font-serif"
                  >
                    北
                  </text>
                  <text
                    x="0"
                    y="41"
                    textAnchor="middle"
                    fontSize={compassSouthFontSize}
                    fill="#4A5357"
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
                    fontSize={compassNorthFontSize}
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
                    fontSize={compassSouthFontSize}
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
            ) : isStorybook ? (
              /* 童話繪本 2D 柔影 ＋ 奶油白剪紙輪廓底托 */
              <g className="pointer-events-none">
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(7.5, 10.5)"
                  fill="#4E3E32"
                  fillOpacity="0.14"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(3.2, 4.4)"
                  fill="#D6CFC2"
                  stroke="#FDF9F0"
                  strokeWidth="1.1"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(1.2, 1.6)"
                  fill="#FAF5EB"
                  stroke="#FDF9F0"
                  strokeWidth="1.4"
                />
              </g>
            ) : isXianxia ? (
              /* 仙俠御劍：青黛浮嶼玉影與流金細岸線 */
              <g className="pointer-events-none">
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(3.5, 4.8)"
                  fill="#061018"
                  fillOpacity="0.54"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  fill="#152936"
                  stroke="#D8B872"
                  strokeWidth="1.25"
                  strokeOpacity="0.68"
                />
              </g>
            ) : isWuxia ? (
              /* 水墨江湖：宣紙淡墨暈影與細膩松煙墨岸線，零厚重 3D 層疊 */
              <g className="pointer-events-none">
                <path
                  d={geometry.mainIslandSilhouette}
                  transform="translate(3.5, 4.5)"
                  fill="#1F2426"
                  fillOpacity="0.09"
                />
                <path
                  d={geometry.mainIslandSilhouette}
                  fill="#F6F2E8"
                  stroke="#4A5357"
                  strokeWidth="1.25"
                  strokeOpacity="0.58"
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
              const val = readMetric(reading, metric);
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
                  data-county-name={county.name}
                  data-county-dimmed={dimmed ? 'true' : 'false'}
                  role={interactive ? 'button' : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-label={ariaLabel}
                  aria-pressed={interactive ? isFocused : undefined}
                  onMouseEnter={interactive ? () => onHoverCounty?.(county.name) : undefined}
                  onMouseLeave={interactive ? () => onHoverCounty?.(null) : undefined}
                  onFocus={interactive ? () => onHoverCounty?.(county.name) : undefined}
                  onBlur={interactive ? () => onHoverCounty?.(null) : undefined}
                  onClick={
                    interactive
                      ? (e) => {
                          e.stopPropagation();
                          onSelectCounty?.(county.name);
                        }
                      : undefined
                  }
                  onKeyDown={(e) => handleCountyKeyDown(e, county.name)}
                  className={
                    interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'
                  }
                  style={{
                    opacity: dimmed ? 0.26 : 1,
                    transition: 'opacity 320ms ease-out',
                  }}
                >
                  {/* Base cast shadow */}
                  <path
                    d={county.fillPath}
                    transform={`translate(${round2((isStorybook || isWuxia || isXianxia ? 1.0 : 1.8) * strokeZoomScale)}, ${round2((isStorybook || isWuxia || isXianxia ? 1.4 : 2.5) * strokeZoomScale)})`}
                    fill={
                      isCastle
                        ? '#06040A'
                        : isStorybook
                          ? '#4E3E32'
                          : isWuxia
                            ? '#1F2426'
                            : isXianxia
                              ? '#06111A'
                              : '#26180C'
                    }
                    fillOpacity={isCastle ? 0.36 : isWuxia ? 0.07 : isStorybook ? 0.1 : isXianxia ? 0.32 : 0.14}
                  />
                  {/* Thick Paper / Basalt Side-Wall (skipped in flat 2D storybook, wuxia & xianxia) */}
                  {!isStorybook && !isWuxia && !isXianxia ? (
                    <path
                      d={county.fillPath}
                      transform={`translate(${round2(1.15 * strokeZoomScale)}, ${round2(1.55 * strokeZoomScale)})`}
                      fill={isCastle ? '#151022' : '#5A4633'}
                      fillOpacity={isCastle ? 0.65 : 0.34}
                    />
                  ) : null}
                  {/* Base Pigment Fill（水墨江湖藝術色階採內濃外淡徑向水墨暈染，官方色階維持純色） */}
                  <path
                    d={county.fillPath}
                    fill={
                      isWuxia && !customVis && palette !== 'official' && levelIdx >= 0 && levelIdx <= 5
                        ? `url(#${mapId}-wx-air-${levelIdx})`
                        : fillColor
                    }
                    fillOpacity={isCastle ? 0.88 : isWuxia ? 0.94 : isStorybook ? 0.96 : isXianxia ? 0.92 : 0.94}
                    stroke={isCastle ? '#2C233F' : isWuxia ? '#F6F2E8' : isXianxia ? '#D8B872' : '#FDF9F0'}
                    strokeWidth={round2((isStorybook ? 1.35 : isWuxia ? 1.05 : isXianxia ? 0.95 : 0.95) * strokeZoomScale)}
                    strokeOpacity={isStorybook ? 0.9 : isWuxia ? 0.78 : isXianxia ? 0.65 : 0.72}
                    strokeLinejoin="round"
                  />
                  {!isXianxia && !(isWuxia && palette === 'official') ? (
                    <path
                      d={county.fillPath}
                      fill={
                        isCastle
                          ? `url(#${castleWashId})`
                          : isStorybook
                            ? `url(#${mapId}-sb-wash)`
                            : isWuxia
                              ? `url(#${mapId}-wx-wash)`
                              : `url(#${watercolorWashId})`
                      }
                      fillOpacity={isStorybook ? 0.65 : isWuxia ? 0.78 : 0.9}
                    />
                  ) : null}
                  {!isLightweightMobile && !isStorybook && !isWuxia && !isXianxia ? (
                    <path
                      d={county.fillPath}
                      fill={isCastle ? `url(#${stoneGrainId})` : `url(#${paperGrainId})`}
                      fillOpacity={0.95}
                    />
                  ) : null}
                  {!isCastle && !isStorybook && !isWuxia && !isXianxia && isHighPollution && !dimmed && palette === 'watercolor' ? (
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

                  {/* Deterministic Fixed-Seed Rough.js Hand-Drawn Outlines（水墨江湖深化為焦墨枯筆線 #1E2326） */}
                  <g opacity={dimmed ? 0.2 : isCastle ? 0.52 : isWuxia ? 0.74 : isStorybook ? 0.34 : isXianxia ? 0.34 : 0.42}>
                    {county.roughStrokePaths.map((strokeItem, sIdx) => (
                      <path
                        key={sIdx}
                        d={strokeItem.d}
                        fill="none"
                        stroke={
                          isCastle
                            ? '#C8C2DA'
                            : isStorybook
                              ? '#7A5C48'
                              : isWuxia
                                ? '#1E2326'
                                : isXianxia
                                  ? '#D8B872'
                                  : '#3B2C20'
                        }
                        strokeWidth={strokeItem.strokeWidth * (isStorybook ? 0.58 : isWuxia ? 0.84 : isXianxia ? 0.62 : 0.72)}
                        strokeDasharray={isWuxia && sIdx % 2 === 1 ? '16 2.2 7 1.6' : undefined}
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
              const val = readMetric(reading, metric);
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
                : isStorybook
                  ? '#4E6B58'
                  : isWuxia
                    ? '#B83B2E'
                    : isXianxia
                      ? isHighPollution
                        ? '#E05A47'
                        : '#47B89B'
                      : '#E8A52E';
              const innerGlowStroke = isCastle
                ? isHighPollution
                  ? '#FF99A8'
                  : '#E6C687'
                : isStorybook
                  ? '#FDF9F0'
                  : isWuxia
                    ? '#F3EEE3'
                    : isXianxia
                      ? '#F2C96B'
                      : '#FCE08E';

              return (
                <g key={`elevated-${county.id}`} className="pointer-events-none">
                  {/* Deepened soft pop-up cast shadow */}
                  <path
                    d={county.fillPath}
                    transform={`translate(${round2((isWuxia || isXianxia ? 4.2 : 6.5) * strokeZoomScale)}, ${round2((isWuxia || isXianxia ? 6.0 : 9.5) * strokeZoomScale)})`}
                    fill={
                      isCastle
                        ? '#050309'
                        : isStorybook
                          ? '#4E3E32'
                          : isWuxia
                            ? '#1F2426'
                            : isXianxia
                              ? '#050D14'
                              : '#26180C'
                    }
                    fillOpacity={isCastle ? '0.62' : isWuxia ? '0.14' : isStorybook ? '0.18' : isXianxia ? '0.5' : '0.34'}
                  />
                  <g
                    style={{
                      transformOrigin: `${cx}px ${cy}px`,
                      transform: `translate(${round2((isWuxia || isXianxia ? -1.8 : -2.8) * strokeZoomScale)}px, ${round2((isWuxia || isXianxia ? -3.0 : -4.8) * strokeZoomScale)}px) scale(${isWuxia || isXianxia ? '1.012' : '1.016'})`,
                    }}
                  >
                    {/* Rim Highlight (Cinnabar Seal Edge in Wuxia, Jade-Gold Edge in Xianxia, zero neon bloom) */}
                    <path
                      d={county.fillPath}
                      fill="none"
                      stroke={outerGlowStroke}
                      strokeWidth={round2((isWuxia || isXianxia ? 4.2 : 6.4) * strokeZoomScale)}
                      strokeLinejoin="round"
                      opacity={isCastle ? '0.46' : isWuxia ? '0.42' : isXianxia ? '0.42' : isStorybook ? '0.38' : '0.36'}
                    />
                    <path
                      d={county.fillPath}
                      fill="none"
                      stroke={innerGlowStroke}
                      strokeWidth={round2((isWuxia || isXianxia ? 2.0 : 2.8) * strokeZoomScale)}
                      strokeLinejoin="round"
                      opacity="0.96"
                    />
                    {!isStorybook && !isWuxia && !isXianxia ? (
                      <path
                        d={county.fillPath}
                        transform={`translate(${round2(1.2 * strokeZoomScale)}, ${round2(1.6 * strokeZoomScale)})`}
                        fill={isCastle ? '#140F20' : '#5A4633'}
                        fillOpacity={isCastle ? '0.65' : '0.38'}
                      />
                    ) : null}
                    <path
                      d={county.fillPath}
                      fill={
                        isWuxia && !customVis && palette !== 'official' && levelIdx >= 0 && levelIdx <= 5
                          ? `url(#${mapId}-wx-air-${levelIdx})`
                          : fillColor
                      }
                      fillOpacity={isCastle ? '0.93' : isXianxia ? '0.95' : '0.98'}
                      stroke={isCastle ? '#F0E2C4' : isWuxia ? '#F6F2E8' : isXianxia ? '#F2C96B' : '#FDF9F0'}
                      strokeWidth={round2(1.6 * strokeZoomScale)}
                      strokeLinejoin="round"
                    />
                    {!isXianxia && !(isWuxia && palette === 'official') ? (
                      <path
                        d={county.fillPath}
                        fill={
                          isCastle
                            ? `url(#${castleWashId})`
                            : isStorybook
                              ? `url(#${mapId}-sb-wash)`
                              : isWuxia
                                ? `url(#${mapId}-wx-wash)`
                                : `url(#${watercolorWashId})`
                        }
                        opacity={isStorybook ? '0.65' : isWuxia ? '0.78' : '0.9'}
                      />
                    ) : null}
                    {!isLightweightMobile && !isStorybook && !isWuxia && !isXianxia ? (
                      <path
                        d={county.fillPath}
                        fill={isCastle ? `url(#${stoneGrainId})` : `url(#${paperGrainId})`}
                        opacity="0.95"
                      />
                    ) : null}
                    {!isCastle && !isStorybook && !isWuxia && !isXianxia && isHighPollution && palette === 'watercolor' ? (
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
                              : isStorybook
                                ? isFocused
                                  ? '#4E6B58'
                                  : '#7A5C48'
                                : isWuxia
                                  ? isFocused
                                    ? '#B83B2E'
                                    : '#1F2426'
                                  : isXianxia
                                    ? isFocused
                                      ? '#F2C96B'
                                      : '#EFF6F6'
                                    : isFocused
                                      ? '#8C2D19'
                                      : '#3B2C20'
                          }
                          strokeWidth={round2(
                            (isFocused
                              ? strokeItem.strokeWidth * 1.15
                              : strokeItem.strokeWidth * 0.78) * strokeZoomScale
                          )}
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
                    {!isWuxia && !isXianxia ? (
                      <path
                        d={ml.path}
                        transform={`translate(${style.shadowDx}, ${style.shadowDy})`}
                        fill={isCastle ? '#050309' : '#2B1C0E'}
                        fillOpacity={isCastle ? '0.42' : '0.16'}
                      />
                    ) : null}
                    {!isWuxia && !isXianxia ? (
                      <path
                        d={ml.path}
                        transform="translate(0.9, 1.3)"
                        fill={isCastle ? '#140E21' : '#8B7963'}
                        fillOpacity={isCastle ? '0.62' : '0.34'}
                      />
                    ) : null}
                    <path
                      d={ml.path}
                      fill={style.fill}
                      fillOpacity={style.opacity}
                      stroke={
                        isCastle
                          ? '#9A8EB8'
                          : isWuxia
                            ? '#F3EEE3'
                            : isXianxia
                              ? '#D8B872'
                              : '#FFFDF8'
                      }
                      strokeWidth={isWuxia || isXianxia ? '0.8' : '0.9'}
                      strokeOpacity={isCastle ? '0.58' : isWuxia ? '0.72' : isXianxia ? '0.55' : '0.78'}
                    />
                  </g>
                );
              })}

              {/* Alpine Peaks (Origami Ivory vs Obsidian Slate vs Storybook Sage vs Blue-Green Ink Wash vs Jade Floating Immortal Peaks) */}
              {geometry.mountainPeaks.map((peak, pIdx) => (
                <g
                  key={peak.id}
                  transform={`translate(${peak.x}, ${peak.y}) scale(${peak.scale})`}
                >
                  {!isWuxia && !isXianxia ? (
                    <path
                      d={isCastle ? 'M -11 7 L 0 -11.5 L 12 7 Z' : 'M -10 7 L 0 -9.5 L 11.5 7 Z'}
                      transform="translate(3.2, 3.6) skewX(12)"
                      fill={isCastle ? '#050308' : '#2B1C0E'}
                      opacity={isCastle ? '0.45' : '0.17'}
                    />
                  ) : null}
                  {/* Sunlit / Moonlit West Facet */}
                  <path
                    d={isCastle ? 'M -11.5 7 L 0 -11.5 L 1.4 7 Z' : 'M -11 7 L 0 -9.5 L 1.4 7 Z'}
                    fill={
                      isCastle
                        ? '#584D76'
                        : isStorybook
                          ? '#9BB8A2'
                          : isWuxia
                            ? '#52877A'
                            : isXianxia
                              ? '#47B89B'
                              : '#FFFBF2'
                    }
                    fillOpacity={isWuxia ? '0.92' : isXianxia ? '0.88' : '0.95'}
                  />
                  {/* Shaded East Facet */}
                  <path
                    d={isCastle ? 'M 0 -11.5 L 12 7 L 1.4 7 Z' : 'M 0 -9.5 L 11.8 7 L 1.4 7 Z'}
                    fill={
                      isCastle
                        ? '#151022'
                        : isStorybook
                          ? '#6F8E78'
                          : isWuxia
                            ? '#24453E'
                            : isXianxia
                              ? '#1B494E'
                              : '#C7B9A5'
                    }
                    fillOpacity={isWuxia ? '0.94' : isXianxia ? '0.9' : '0.95'}
                  />
                  {/* Crisp Folded / Ink / Jade-Gold Ridge Crease */}
                  <line
                    x1="0"
                    y1={isCastle ? '-11.5' : '-9.5'}
                    x2="1.4"
                    y2="7"
                    stroke={isCastle ? '#CFC8E3' : isWuxia ? '#1C2124' : isXianxia ? '#F2C96B' : '#FDF9F0'}
                    strokeWidth={isWuxia ? '0.8' : '0.65'}
                    opacity={isWuxia ? '0.62' : isXianxia ? '0.82' : '0.88'}
                  />
                  {/* 仙俠御劍：主峰點綴金簷瓊樓剪影 */}
                  {isXianxia && (pIdx === 1 || pIdx === 3) ? (
                    <g transform="translate(0, -10.5)">
                      <rect x="-3" y="-2.5" width="6" height="2.8" fill="#152936" stroke="#D8B872" strokeWidth="0.5" />
                      <path d="M -5.2 -2.2 Q 0 -5.6 5.2 -2.2 Z" fill="#F2C96B" stroke="#8C6B28" strokeWidth="0.45" />
                      <path d="M -3.5 -5.4 Q 0 -8.4 3.5 -5.4 Z" fill="#F2C96B" stroke="#8C6B28" strokeWidth="0.4" />
                      <circle cx="0" cy="-9" r="0.95" fill="#47B89B" />
                    </g>
                  ) : null}
                  {/* 惡靈風：山脊點綴殘破古堡城垛、尖頂哨塔、古老十字架與傾斜墓碑／古墓 */}
                  {isCastle && (pIdx === 1 || pIdx === 4) ? (
                    <g transform="translate(0, -11.5)">
                      <path
                        d="M -2.6 0 L -2.6 -5.8 L -3.3 -5.8 L -3.3 -7.6 L -1.5 -7.6 L -1.5 -6.3 L 0 -6.3 L 0 -7.6 L 1.5 -7.6 L 1.5 -6.3 L 3.3 -6.3 L 3.3 -7.6 L 2.6 -5.8 L 2.6 0 Z"
                        fill="#1B152A"
                        stroke="#B89962"
                        strokeWidth="0.55"
                      />
                      <path d="M -2.3 -7.6 L 0 -12.4 L 2.3 -7.6 Z" fill="#2E2542" stroke="#C8C2DA" strokeWidth="0.45" />
                      <rect x="-0.65" y="-4.6" width="1.3" height="2.4" fill="#FF4D6D" />
                    </g>
                  ) : isCastle && pIdx === 2 ? (
                    /* 殘破古堡城垛 ＋ 傾斜墓碑 */
                    <g transform="translate(0, -11)">
                      <path
                        d="M -4.2 1 L -4.2 -3.6 L -2.8 -3.6 L -2.8 -2.2 L -1.1 -2.2 L -1.1 -4.2 L 0.8 -4.2 L 0.8 -1.8 L 2.8 -1.8 L 2.8 1 Z"
                        fill="#1E172E"
                        stroke="#A89CC0"
                        strokeWidth="0.5"
                      />
                      {/* Arched crypt doorway */}
                      <path d="M -1.1 1 L -1.1 -0.8 Q 0 -1.9 1.1 -0.8 L 1.1 1 Z" fill="#090611" />
                    </g>
                  ) : isCastle && (pIdx === 0 || pIdx === 3 || pIdx === 5) ? (
                    /* 古老十字架與墓碑群剪影（Crypts & Gravestones） */
                    <g transform="translate(0, -10.5)">
                      {/* Tilted weathered gravestone */}
                      <path
                        d="M -4.2 1.8 L -4.6 -2.4 Q -3.1 -4.2 -1.6 -2.4 L -1.8 1.8 Z"
                        fill="#2A223D"
                        stroke="#C8C2DA"
                        strokeWidth="0.45"
                      />
                      {/* Ancient cemetery cross */}
                      <line x1="2.2" y1="1.8" x2="2.2" y2="-4.8" stroke="#D8B878" strokeWidth="0.85" strokeLinecap="round" />
                      <line x1="0.3" y1="-2.8" x2="4.1" y2="-2.8" stroke="#D8B878" strokeWidth="0.75" strokeLinecap="round" />
                    </g>
                  ) : null}
                </g>
              ))}

              {/* 仙俠御劍：中央山脈主峰浮空碧玉仙山與金簷瓊樓 */}
              {isXianxia && !normalizedFocus ? <XianxiaImmortalPeaks mapId={mapId} /> : null}
              {/* 水墨江湖：中央山脈山腰留白雲嵐帶 */}
              {isWuxia && !normalizedFocus ? <WuxiaMountainMistBands mapId={mapId} /> : null}

              {/* 暖光紙雕：中央山脈折紙群峰間緩慢飄移之暖白絲狀紙雲海 */}
              {!isCastle && !isStorybook && !isWuxia && !isXianxia ? (
                <g data-testid="papercraft-mountain-clouds" className="pointer-events-none">
                  <g className="paper-sea-of-clouds" style={{ animationDelay: '0s' }}>
                    <path
                      d="M 378 242 Q 402 232 426 239 Q 445 244 460 237"
                      fill="none"
                      stroke={`url(#${cloudSeaGradId})`}
                      strokeWidth="7.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 390 250 Q 414 244 440 249"
                      fill="none"
                      stroke="#FFFDF8"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      opacity="0.42"
                    />
                  </g>
                  <g className="paper-sea-of-clouds" style={{ animationDelay: '-3.4s' }}>
                    <path
                      d="M 342 356 Q 372 344 402 352 Q 422 358 438 349"
                      fill="none"
                      stroke={`url(#${cloudSeaGradId})`}
                      strokeWidth="8.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 354 366 Q 382 358 414 364"
                      fill="none"
                      stroke="#FFFDF8"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      opacity="0.45"
                    />
                  </g>
                  <g className="paper-sea-of-clouds" style={{ animationDelay: '-6.2s' }}>
                    <path
                      d="M 328 474 Q 354 464 380 471 Q 396 476 410 469"
                      fill="none"
                      stroke={`url(#${cloudSeaGradId})`}
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                  </g>
                </g>
              ) : null}

              {!compact && !normalizedFocus ? (
                <text
                  x="412"
                  y="436"
                  fill={
                    isCastle
                      ? '#C8C0DC'
                      : isStorybook
                        ? '#3B5644'
                        : isWuxia
                          ? '#1E2F2A'
                          : isXianxia
                            ? '#F2C96B'
                            : '#5A4837'
                  }
                  fontSize={mountainLabelFontSize}
                  fontWeight="700"
                  letterSpacing="3.5"
                  fontFamily={isWuxia ? 'var(--font-wuxia-kai)' : undefined}
                  className="font-serif"
                  writingMode="vertical-rl"
                  opacity="0.9"
                >
                  中央山脈
                </text>
              ) : null}
            </g>
          ) : null}

          {/* LAYER 5 (Animated Wind Trails) is isolated into the lightweight sibling FX SVG below for 60fps compositing */}

          {/* LAYER 6: Landmarks, City Warm Lights & 7 Thermal Power Plants */}
          {layers.powerPlants ? (
            <g>
              {/* 暖光紙雕：封面圖同款主要城市微縮暖燈火呼吸光點 */}
              {!isCastle && !isStorybook && !isWuxia && !isXianxia ? (
                <g data-testid="papercraft-city-lights" className="pointer-events-none">
                  {projectedCityLights.map((city) => {
                    const [cx, cy] = city.point;
                    const dimmed = Boolean(normalizedFocus && city.county !== normalizedFocus);
                    return (
                      <g
                        key={city.id}
                        transform={`translate(${round2(cx)}, ${round2(cy)})`}
                        opacity={dimmed ? 0.16 : 0.92}
                      >
                        <g className="paper-city-twinkle" style={{ animationDelay: city.delay }}>
                          <circle cx="0" cy="0" r={city.radius} fill={`url(#${cityLampGlowId})`} />
                          <circle cx="0" cy="0" r="1.45" fill="#FFFDF2" />
                        </g>
                      </g>
                    );
                  })}
                </g>
              ) : null}

              {geometry.landmarks.map((lm) =>
                renderMiniatureLandmark(
                  lm,
                  amberHaloId,
                  Boolean(normalizedFocus && lm.county !== normalizedFocus),
                  isCastle,
                  isStorybook,
                  isWuxia,
                  isXianxia,
                  soulHaloId,
                  bloodHaloId,
                  windmillDurationSec,
                  centralWindSpeed,
                  normalizedFocus ? round2(Math.max(0.28, detailScale * 0.92)) : 1
                )
              )}

              {/* 7 Miniature Papercut Thermal Power Plants with Amber Load Glow & Load-Driven Smoke Wisps */}
              {projectedPlants.map((plant, plantIdx) => {
                const [px, py] = plant.point;
                const loadPct = snapshot?.plantLoads?.[plant.id] ?? plant.defaultLoadPct;
                const isHighLoad = loadPct >= 75;
                const dimmed = Boolean(normalizedFocus && plant.county !== normalizedFocus);
                const labelCfg = PLANT_LABEL_OFFSET[plant.id] ?? {
                  dx: -15,
                  dy: 4,
                  anchor: 'end' as const,
                };
                const smokeDyn = computePlantSmokeDynamics(loadPct);
                const plumeScale = smokeDyn.plumeScale;
                const smokeDelay = `-${round2((plantIdx * 0.52) % 2.4)}s`;
                const plantScale = normalizedFocus ? round2(Math.max(0.42, detailScale)) : 1;

                return (
                  <g
                    key={plant.id}
                    data-testid={`map-plant-pin-${plant.id}`}
                    data-plant-id={plant.id}
                    transform={
                      plantScale === 1
                        ? `translate(${px}, ${py})`
                        : `translate(${px}, ${py}) scale(${plantScale})`
                    }
                    opacity={dimmed ? 0.22 : 1}
                    role={interactive ? 'button' : undefined}
                    tabIndex={interactive ? 0 : undefined}
                    aria-label={`${plant.name}（${plant.fuel}，負載 ${loadPct}%），點擊檢視機組詳情`}
                    onClick={
                      interactive
                        ? (e) => {
                            e.stopPropagation();
                            openDetailPopover({
                              kind: 'plant',
                              plantId: plant.id,
                              plantName: plant.name,
                              shortName: plant.shortName,
                              countyName: normalizeCountyName(plant.county),
                              fuel: plant.fuel,
                              capacityMW: plant.capacityMW,
                              defaultLoadPct: plant.defaultLoadPct,
                            });
                          }
                        : undefined
                    }
                    onKeyDown={
                      interactive
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              openDetailPopover({
                                kind: 'plant',
                                plantId: plant.id,
                                plantName: plant.name,
                                shortName: plant.shortName,
                                countyName: normalizeCountyName(plant.county),
                                fuel: plant.fuel,
                                capacityMW: plant.capacityMW,
                                defaultLoadPct: plant.defaultLoadPct,
                              });
                            }
                          }
                        : undefined
                    }
                    className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                  >
                    {/* 加大觸控點擊熱區 */}
                    {interactive ? <circle cx="0" cy="0" r="14" fill="transparent" /> : null}
                    {/* Furnace Halo when Operating at High Capacity */}
                    {isHighLoad ? (
                      <circle
                        cx="1"
                        cy="-3"
                        r="16.5"
                        fill={
                          isCastle
                            ? `url(#${bloodHaloId})`
                            : isStorybook
                              ? `url(#${mapId}-sb-lantern-halo)`
                              : isWuxia
                                ? `url(#${mapId}-wx-mist-halo)`
                                : isXianxia
                                  ? `url(#${mapId}-xx-sun-wash)`
                                  : `url(#${amberHaloId})`
                        }
                        opacity={isWuxia ? '0.52' : isXianxia ? '0.58' : isStorybook ? '0.68' : '0.9'}
                      />
                    ) : null}

                    {/* Pedestal Disc */}
                    <circle
                      cx={isWuxia || isXianxia ? '1.2' : '2'}
                      cy={isWuxia || isXianxia ? '1.6' : '2.8'}
                      r="9.2"
                      fill={
                        isCastle
                          ? '#050308'
                          : isStorybook
                            ? '#4E3E32'
                            : isWuxia
                              ? '#1F2426'
                              : isXianxia
                                ? '#06111A'
                                : '#2A1B0E'
                      }
                      opacity={isCastle ? '0.45' : isWuxia ? '0.12' : isStorybook ? '0.16' : isXianxia ? '0.42' : '0.22'}
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r="9.2"
                      fill={
                        isCastle
                          ? '#181326'
                          : isStorybook
                            ? '#FAF5EB'
                            : isWuxia
                              ? '#F6F2E8'
                              : isXianxia
                                ? '#132634'
                                : '#FBF6EA'
                      }
                      stroke={
                        isCastle
                          ? isHighLoad
                            ? '#E0465A'
                            : '#9E8254'
                          : isStorybook
                            ? isHighLoad
                              ? '#E06B53'
                              : '#8FA996'
                            : isWuxia
                              ? isHighLoad
                                ? '#B83B2E'
                                : '#4A5357'
                              : isXianxia
                                ? isHighLoad
                                  ? '#F2C96B'
                                  : '#D8B872'
                                : isHighLoad
                                  ? '#E5A843'
                                  : '#C9B99D'
                      }
                      strokeWidth={isHighLoad ? 1.25 : 0.9}
                    />

                    {isCastle ? (
                      /* 惡靈風：古堡煉獄石造魔爐（石砌魔爐、熔岩鐵柵與升騰紫紅怨氣煙塵） */
                      <>
                        {/* Chiseled dark masonry furnace base */}
                        <path
                          d="M -5.6 4.8 L -5.6 -1.2 L -3.5 -2.8 L -1.2 -1.2 L -1.2 4.8 Z"
                          fill="#251C38"
                          stroke="#B89962"
                          strokeWidth="0.55"
                        />
                        {/* Stone mortar horizontal courses */}
                        <line x1="-5.3" y1="0.8" x2="-1.5" y2="0.8" stroke="#53446D" strokeWidth="0.35" />
                        <line x1="-5.3" y1="2.8" x2="-1.5" y2="2.8" stroke="#53446D" strokeWidth="0.35" />
                        {/* Twin Masonry Infernal Chimneys with Iron Crowns */}
                        <path
                          d="M 1.0 4.8 L 1.6 -5.8 L 3.0 -7.5 L 4.4 -5.8 L 4.9 4.8 Z"
                          fill="#1B142C"
                          stroke="#C8C2DA"
                          strokeWidth="0.5"
                        />
                        <line x1="1.3" y1="-5.4" x2="4.6" y2="-5.4" stroke="#D8B878" strokeWidth="0.65" />
                        <path
                          d="M -1.2 4.8 L -0.7 -3.6 L 0.3 -5.0 L 1.2 -3.6 L 1.6 4.8 Z"
                          fill="#241B38"
                          stroke="#9E8FB8"
                          strokeWidth="0.45"
                        />
                        {/* Glowing Magma Arched Furnace Grate */}
                        <path
                          d="M -4.4 4.2 L -4.4 1.3 Q -3.4 -0.1 -2.4 1.3 L -2.4 4.2 Z"
                          fill={isHighLoad ? '#FF4D6D' : '#D97706'}
                        />
                        <line x1="-3.4" y1="0.6" x2="-3.4" y2="4.2" stroke="#181126" strokeWidth="0.4" />
                        <line x1="-4.3" y1="2.4" x2="-2.5" y2="2.4" stroke="#181126" strokeWidth="0.35" />
                        {/* Rising Dark Purple-Crimson Resentment Smoke Plumes */}
                        <g transform={`translate(4.4, -7.8) scale(${plumeScale})`}>
                          <circle cx="0.6" cy="0.5" r="2.7" fill="#3B1D52" opacity="0.9" />
                          <circle cx="4.3" cy="-1.0" r="3.2" fill="#581C6B" opacity="0.86" />
                          <circle cx="8.2" cy="-2.0" r="2.4" fill="#3E154D" opacity="0.8" />
                          {loadPct >= 70 ? (
                            <g className="furnace-smoke-plume">
                              <circle cx="2.2" cy="-2.8" r="3.4" fill={`url(#${bloodHaloId})`} />
                              <circle cx="2.2" cy="-2.8" r="1.15" fill="#FF5C77" />
                              <circle cx="6.2" cy="-4.5" r="1.05" fill="#C026D3" />
                              <circle cx="9.6" cy="-5.8" r="0.85" fill="#F43F5E" />
                            </g>
                          ) : null}
                        </g>
                      </>
                    ) : isStorybook ? (
                      /* 童話繪本：圓頂溫暖工坊煙囪 */
                      <StorybookThermalWorkshop
                        fuel={
                          plant.fuel === '燃煤' || plant.fuel === '燃氣' || plant.fuel === '煤氣混燒'
                            ? plant.fuel
                            : '燃煤'
                        }
                        smokeDynamics={smokeDyn}
                        isFocused={isHighLoad}
                      />
                    ) : isWuxia ? (
                      /* 水墨江湖：鑄劍打鐵坊＋飄逸松煙墨煙 */
                      <WuxiaForgeWorkshop
                        fuel={
                          plant.fuel === '燃煤' || plant.fuel === '燃氣' || plant.fuel === '煤氣混燒'
                            ? plant.fuel
                            : '燃煤'
                        }
                        smokeDynamics={smokeDyn}
                        isHighLoad={isHighLoad}
                      />
                    ) : isXianxia ? (
                      /* 仙俠御劍：青銅煉丹八卦爐＋丹火靈煙 */
                      <XianxiaAlchemyFurnace
                        fuel={
                          plant.fuel === '燃煤' || plant.fuel === '燃氣' || plant.fuel === '煤氣混燒'
                            ? plant.fuel
                            : '燃煤'
                        }
                        smokeDynamics={smokeDyn}
                        isFocused={isHighLoad}
                        isHighLoad={isHighLoad}
                      />
                    ) : (
                      /* Miniature Papercut Powerhouse & Twin Chimneys with Load-Driven Curling Paper Smoke */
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
                        <g
                          transform={`translate(3.2, -6.2) scale(${plumeScale})`}
                          opacity={smokeDyn.smokeOpacity}
                        >
                          {/* Anchored crisp papercut puff right above stack */}
                          <circle cx="1.2" cy="1.4" r="2.2" fill="#2A1B0E" opacity="0.14" />
                          <circle cx="0.6" cy="0.4" r="2.3" fill="#FFFDF8" stroke="#D5C4A6" strokeWidth="0.4" />
                          {/* Load-driven rising curling papercut smoke wisp & faint amber motes */}
                          <g
                            className="paper-chimney-smoke"
                            style={{
                              animationDuration: `${smokeDyn.durationSec}s`,
                              animationDelay: smokeDelay,
                            }}
                          >
                            <path
                              d="M 1.4 0.2 Q 4.8 -2.8 3.6 -6.0 Q 2.4 -8.8 6.8 -10.8"
                              fill="none"
                              stroke="#F9F2E4"
                              strokeWidth="2.1"
                              strokeLinecap="round"
                              opacity="0.92"
                            />
                            <circle cx="3.8" cy="-2.2" r="2.6" fill="#F8EFE0" stroke="#D8C8AC" strokeWidth="0.35" />
                            <circle cx="7.2" cy="-4.0" r="2.1" fill="#FFF8E8" opacity="0.88" />
                            <circle cx="2.6" cy="-4.2" r="1.1" fill={isHighLoad ? '#FDBA74' : '#FDE68A'} />
                            {smokeDyn.emberCount >= 2 ? (
                              <circle cx="6.1" cy="-6.2" r="0.95" fill="#F5B841" />
                            ) : null}
                            {smokeDyn.emberCount >= 3 ? (
                              <>
                                <circle cx="4.0" cy="-5.2" r="3.2" fill={`url(#${amberHaloId})`} opacity="0.72" />
                                <circle cx="9.2" cy="-7.6" r="0.8" fill="#FEF3C7" />
                              </>
                            ) : null}
                          </g>
                        </g>
                      </>
                    )}

                    {/* Label Tag */}
                    {!compact || normalizedFocus ? (() => {
                      const plantLabelSize = computeEffectiveSvgFontSize(10.2, fontScale, {
                        maxSize: 20,
                      });
                      return (
                        <g
                          transform={`translate(${labelCfg.dx}, ${labelCfg.dy})`}
                          data-testid={`map-plant-label-${plant.id}`}
                          data-label-font-size={plantLabelSize}
                        >
                          <text
                            textAnchor={labelCfg.anchor}
                            fontSize={plantLabelSize}
                            fontWeight="600"
                            fill={
                              isCastle
                                ? '#F0E8D8'
                                : isStorybook
                                  ? '#3D2E25'
                                  : isWuxia
                                    ? '#1F2426'
                                    : isXianxia
                                      ? '#EFF6F6'
                                      : '#35261A'
                            }
                            stroke={
                              isCastle
                                ? '#120E1B'
                                : isStorybook
                                  ? '#FDF9F0'
                                  : isWuxia
                                    ? '#F3EEE3'
                                    : isXianxia
                                      ? '#0F1D28'
                                      : '#F9F3E6'
                            }
                            strokeWidth={round2(plantLabelSize * 0.34)}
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
                                  : isStorybook
                                    ? isHighLoad
                                      ? '#B8432D'
                                      : '#355E47'
                                    : isWuxia
                                      ? isHighLoad
                                        ? '#B83B2E'
                                        : '#355A50'
                                      : isXianxia
                                        ? isHighLoad
                                          ? '#F2C96B'
                                          : '#47B89B'
                                        : isHighLoad
                                          ? '#B44318'
                                          : '#7C5427'
                              }
                            >
                              {loadPct}%
                            </tspan>
                          </text>
                        </g>
                      );
                    })() : null}
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* LAYER 7: Station Pins (Shown when Focused on a Single County) */}
          {normalizedFocus && focusedStations.length > 0 ? (
            <g>
              {(() => {
                const stScale = round2(Math.max(0.28, detailScale * 0.88));
                const worldFontSize = computeEffectiveSvgFontSize(9.8, fontScale, {
                  detailScale: stScale,
                  minSize: 2.6,
                  maxSize: 22,
                });
                const labelItems: MapLabelItem[] = focusedStations.map((st) => {
                  const [sx, sy] = st.point;
                  const reading = snapshot?.stations[st.name];
                  const val = readMetric(reading, metric);
                  const formatted = formatPollutantValue(metric, val);
                  const numericVal = typeof val === 'number' && Number.isFinite(val) ? val : 0;
                  const typeBonus = st.type === 'general' ? 0.5 : st.type === 'industrial' ? 0.35 : 0.1;
                  return {
                    id: st.id,
                    anchorX: sx,
                    anchorY: sy,
                    text: `${st.name} ${formatted}`,
                    fontSize: worldFontSize,
                    priority: numericVal + typeBonus,
                    padX: worldFontSize * 0.45,
                    padY: worldFontSize * 0.24,
                    preferredDirection: 'right',
                  };
                });

                const placedList = layoutMapLabels(labelItems, {
                  anchorGap: Math.max(2.4, 6.2 * stScale),
                  collisionPadding: Math.max(1.2, 2.2 * stScale),
                  bounds: {
                    minX: targetViewBox.x + 3,
                    maxX: targetViewBox.x + targetViewBox.width - 3,
                    minY: targetViewBox.y + 3,
                    maxY: targetViewBox.y + targetViewBox.height - 3,
                  },
                  allowCompactFallback: true,
                });
                const placedById = new Map<string, PlacedMapLabel>(
                  placedList.map((item) => [item.id, item])
                );

                return focusedStations.map((st) => {
                  const [sx, sy] = st.point;
                  const reading = snapshot?.stations[st.name];
                  const val = readMetric(reading, metric);
                  const stColor = getPollutantColor(metric, val, palette, worldTheme);
                  const meta = STATION_TYPE_META[st.type];
                  const formatted = formatPollutantValue(metric, val);
                  const placed = placedById.get(st.id);
                  const isCompact = placed?.compact ?? false;

                  return (
                    <g
                      key={st.id}
                      data-testid={`map-station-pin-${st.id}`}
                      data-station-name={st.name}
                      data-label-compact={isCompact ? 'true' : 'false'}
                      data-label-font-size={worldFontSize}
                      role={interactive ? 'button' : undefined}
                      tabIndex={interactive ? 0 : undefined}
                      aria-label={`${st.name}測站（${meta.label}），目前數值 ${formatted}，點擊檢視 7 項污染物與風速風向`}
                      onClick={
                        interactive
                          ? (e) => {
                              e.stopPropagation();
                              openDetailPopover({
                                kind: 'station',
                                stationId: st.id,
                                stationName: st.name,
                                countyName: normalizeCountyName(st.county),
                                stationType: st.type,
                              });
                            }
                          : undefined
                      }
                      onKeyDown={
                        interactive
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                openDetailPopover({
                                  kind: 'station',
                                  stationId: st.id,
                                  stationName: st.name,
                                  countyName: normalizeCountyName(st.county),
                                  stationType: st.type,
                                });
                              }
                            }
                          : undefined
                      }
                      className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                    >
                      <title>{`${st.name}測站（${meta.label}）· ${formatted}`}</title>

                      {/* 若標籤避讓偏移，以細微引線連回真實測站點位 */}
                      {placed && !placed.compact && placed.displaced ? (
                        <line
                          x1={sx}
                          y1={sy}
                          x2={placed.textX}
                          y2={placed.textY}
                          stroke={isCastle ? '#C9A66B' : '#8A6B46'}
                          strokeWidth={round2(Math.max(0.45, 0.9 * stScale))}
                          strokeOpacity="0.6"
                          pointerEvents="none"
                        />
                      ) : null}

                      {/* 測站點位圖騰 */}
                      <g transform={`translate(${sx}, ${sy}) scale(${stScale})`}>
                        {/* 加大手機觸控熱區 */}
                        {interactive ? <circle cx="0" cy="0" r="13" fill="transparent" /> : null}
                        <circle
                          cx="2"
                          cy="2.8"
                          r="5.6"
                          fill={isCastle ? '#050308' : '#2A1B0E'}
                          opacity={isCastle ? '0.45' : '0.24'}
                        />
                        {meta.shape === 'circle' ? (
                          <circle
                            cx="0"
                            cy="0"
                            r="5.2"
                            fill={stColor}
                            stroke={isCastle ? '#F0E8D8' : '#FFFBF2'}
                            strokeWidth="1.7"
                          />
                        ) : meta.shape === 'triangle' ? (
                          <polygon
                            points="0,-6.2 5.8,4.8 -5.8,4.8"
                            fill={stColor}
                            stroke={isCastle ? '#F0E8D8' : '#FFFBF2'}
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                        ) : meta.shape === 'square' ? (
                          <rect
                            x="-4.8"
                            y="-4.8"
                            width="9.6"
                            height="9.6"
                            fill={stColor}
                            stroke={isCastle ? '#F0E8D8' : '#FFFBF2'}
                            strokeWidth="1.5"
                          />
                        ) : (
                          <polygon
                            points="0,-6.2 6.2,0 0,6.2 -6.2,0"
                            fill={stColor}
                            stroke={isCastle ? '#F0E8D8' : '#FFFBF2'}
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                        )}
                      </g>

                      {/* 動態防重疊膠囊標籤（密集區若空間不足則自動切換為 compact 點位，仍保留點擊詳情） */}
                      {placed && !placed.compact ? (
                        <g data-testid={`map-station-label-${st.id}`}>
                          <rect
                            x={placed.boxX}
                            y={placed.boxY}
                            width={placed.width}
                            height={placed.height}
                            rx={round2(placed.height * (isWuxia ? 0.16 : 0.34))}
                            fill={
                              isCastle
                                ? '#151024'
                                : isStorybook
                                  ? '#FAF5EB'
                                  : isWuxia
                                    ? '#F7F3EA'
                                    : isXianxia
                                      ? '#132634'
                                      : '#FBF6EA'
                            }
                            fillOpacity={isCastle || isXianxia ? '0.94' : '0.96'}
                            stroke={
                              isCastle
                                ? '#9A7C4C'
                                : isStorybook
                                  ? '#7A5C48'
                                  : isWuxia
                                    ? '#4A5357'
                                    : isXianxia
                                      ? '#D8B872'
                                      : '#C8B28E'
                            }
                            strokeWidth={round2(Math.max(0.45, 0.85 * stScale))}
                          />
                          <text
                            x={placed.textX}
                            y={placed.textY}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={placed.fontSize}
                            fontWeight="600"
                            fill={
                              isCastle
                                ? '#F4EBD8'
                                : isStorybook
                                  ? '#3D2E25'
                                  : isWuxia
                                    ? '#1F2426'
                                    : isXianxia
                                      ? '#EFF6F6'
                                      : '#2C2017'
                            }
                            className="font-sans"
                          >
                            {st.name}{' '}
                            <tspan className="font-mono" fontWeight="700">
                              {formatted}
                            </tspan>
                          </text>
                        </g>
                      ) : null}
                    </g>
                  );
                });
              })()}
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
              const val = readMetric(reading, metric);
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
                  data-county-name={county.name}
                  data-county-dimmed={dimmed ? 'true' : 'false'}
                  role={interactive ? 'button' : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-label={ariaLabel}
                  aria-pressed={interactive ? isFocused : undefined}
                  onMouseEnter={interactive ? () => onHoverCounty?.(county.name) : undefined}
                  onMouseLeave={interactive ? () => onHoverCounty?.(null) : undefined}
                  onFocus={interactive ? () => onHoverCounty?.(county.name) : undefined}
                  onBlur={interactive ? () => onHoverCounty?.(null) : undefined}
                  onClick={
                    interactive
                      ? (e) => {
                          e.stopPropagation();
                          onSelectCounty?.(county.name);
                        }
                      : undefined
                  }
                  onKeyDown={(e) => handleCountyKeyDown(e, county.name)}
                  className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                  style={{
                    opacity: dimmed ? 0.26 : 1,
                    transition: 'opacity 320ms ease-out',
                  }}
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
                      /* 惡靈風：古老墓園石碑／鐵藝雕花框（拱頂墓碑冠飾、鐵藝捲草、細微石裂與銀鉚釘） */
                      <>
                        <path
                          d={heraldicOuterPath}
                          transform="translate(1.4, 2)"
                          fill="#0B0813"
                        />
                        <path
                          d={heraldicOuterPath}
                          fill="#1B152A"
                          stroke={isFocused ? '#E6C687' : `url(#${silverGoldId})`}
                          strokeWidth={isFocused ? 1.65 : 1.15}
                        />
                        {!isLightweightMobile ? (
                          <path d={heraldicOuterPath} fill={`url(#${stoneGrainId})`} />
                        ) : null}
                        {/* Cemetery Tombstone Arch Finial Cross at Top Crest */}
                        <line
                          x1={stamp.x + stamp.width * 0.5}
                          y1={stamp.y - 9.2}
                          x2={stamp.x + stamp.width * 0.5}
                          y2={stamp.y - 3.6}
                          stroke="#D8B878"
                          strokeWidth="0.9"
                          strokeLinecap="round"
                        />
                        <line
                          x1={stamp.x + stamp.width * 0.5 - 2.6}
                          y1={stamp.y - 7.1}
                          x2={stamp.x + stamp.width * 0.5 + 2.6}
                          y2={stamp.y - 7.1}
                          stroke="#D8B878"
                          strokeWidth="0.8"
                          strokeLinecap="round"
                        />
                        {/* Wrought-Iron Corner Filigree & Subtle Weathered Stone Crack Etchings */}
                        <path
                          d={`M ${stamp.x + 2} ${stamp.y + 13} Q ${stamp.x + 7} ${stamp.y + 7} ${stamp.x + 13} ${stamp.y + 2}`}
                          fill="none"
                          stroke="#9D855A"
                          strokeWidth="0.7"
                          opacity="0.7"
                        />
                        <path
                          d={`M ${stamp.x + stamp.width - 2} ${stamp.y + 13} Q ${stamp.x + stamp.width - 7} ${stamp.y + 7} ${stamp.x + stamp.width - 13} ${stamp.y + 2}`}
                          fill="none"
                          stroke="#9D855A"
                          strokeWidth="0.7"
                          opacity="0.7"
                        />
                        <path
                          d={`M ${stamp.x + stamp.width - 16} ${stamp.y + stamp.height - 2} L ${stamp.x + stamp.width - 11} ${stamp.y + stamp.height - 6.5} L ${stamp.x + stamp.width - 8} ${stamp.y + stamp.height - 5}`}
                          fill="none"
                          stroke="#5A4D75"
                          strokeWidth="0.55"
                          opacity="0.75"
                        />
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
                    ) : isStorybook ? (
                      /* 童話繪本離島米白郵票插畫框 */
                      <>
                        <path
                          d={stamp.outerStampPath}
                          fill="#FAF5EB"
                          stroke={isFocused ? '#4E6B58' : '#7A5C48'}
                          strokeWidth={isFocused ? 1.6 : 0.95}
                        />
                        <rect x={wx} y={wy} width={ww} height={wh} rx="2" fill="#DCE8EE" />
                        <rect
                          x={wx + 4}
                          y={wy + 4}
                          width={ww - 8}
                          height={wh - 8}
                          rx="1.5"
                          fill="#EAF2F6"
                          opacity="0.72"
                        />
                      </>
                    ) : isXianxia ? (
                      /* 仙俠御劍：海外三仙島八卦玉框（澎湖／金門／馬祖） */
                      <>
                        <XianxiaBaguaStampFrame
                          x={stamp.x}
                          y={stamp.y}
                          width={stamp.width}
                          height={stamp.height}
                          isSelected={isFocused}
                          isHovered={isHovered}
                        />
                        <rect x={wx} y={wy} width={ww} height={wh} rx="1.5" fill="#0F1F2B" />
                      </>
                    ) : isWuxia ? (
                      /* 水墨江湖：古典硃砂雙線方印離島框（澎湖／金門／馬祖） */
                      <>
                        <rect
                          x={stamp.x}
                          y={stamp.y}
                          width={stamp.width}
                          height={stamp.height}
                          rx="2"
                          fill="#F6F2E8"
                          stroke={isFocused ? '#B83B2E' : '#B83B2E'}
                          strokeWidth={isFocused ? 2.1 : 1.35}
                          strokeOpacity={isFocused ? 0.95 : 0.72}
                        />
                        <rect
                          x={stamp.x + 3}
                          y={stamp.y + 3}
                          width={stamp.width - 6}
                          height={stamp.height - 6}
                          rx="1"
                          fill="none"
                          stroke="#B83B2E"
                          strokeWidth="0.55"
                          strokeOpacity="0.45"
                        />
                        <rect x={wx} y={wy} width={ww} height={wh} rx="1" fill="#EFE8D9" />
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
                        {!isLightweightMobile ? (
                          <path d={stamp.outerStampPath} fill={`url(#${paperGrainId})`} />
                        ) : null}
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
                        transform={isWuxia || isXianxia ? 'translate(1.2, 1.6)' : 'translate(2.2, 3)'}
                        fill={
                          isCastle
                            ? '#050308'
                            : isStorybook
                              ? '#4E3E32'
                              : isWuxia
                                ? '#1F2426'
                                : isXianxia
                                  ? '#06111A'
                                  : '#2A1B0E'
                        }
                        fillOpacity={isCastle ? '0.45' : isWuxia ? '0.1' : isStorybook ? '0.14' : isXianxia ? '0.4' : '0.22'}
                      />
                      {!isStorybook && !isWuxia && !isXianxia ? (
                        <path
                          d={county.fillPath}
                          transform="translate(0.9, 1.3)"
                          fill={isCastle ? '#151022' : '#5A4633'}
                          fillOpacity={isCastle ? '0.62' : '0.34'}
                        />
                      ) : null}
                      <path
                        d={county.fillPath}
                        fill={fillColor}
                        stroke={isCastle ? '#2C233F' : isWuxia ? '#F3EEE3' : isXianxia ? '#D8B872' : '#FDF9F0'}
                        strokeWidth={isStorybook ? '1.2' : '0.9'}
                        strokeLinejoin="round"
                      />
                      {!isXianxia ? (
                        <path
                          d={county.fillPath}
                          fill={
                            isCastle
                              ? `url(#${castleWashId})`
                              : isStorybook
                                ? `url(#${mapId}-sb-wash)`
                                : isWuxia
                                  ? `url(#${mapId}-wx-wash)`
                                  : `url(#${watercolorWashId})`
                          }
                          opacity={isStorybook || isWuxia ? '0.65' : '0.8'}
                        />
                      ) : null}
                      {county.roughStrokePaths.map((sp, sIdx) => (
                        <path
                          key={sIdx}
                          d={sp.d}
                          fill="none"
                          stroke={
                            isCastle
                              ? '#C8C2DA'
                              : isStorybook
                                ? '#7A5C48'
                                : isWuxia
                                  ? '#1F2426'
                                  : isXianxia
                                    ? '#D8B872'
                                    : '#3B2C20'
                          }
                          strokeWidth={sp.strokeWidth * 0.65}
                          opacity={isCastle ? '0.58' : isWuxia ? '0.45' : isXianxia ? '0.4' : isStorybook ? '0.36' : '0.48'}
                        />
                      ))}
                    </g>

                    {/* Recessed Inner Shadow & Hairline */}
                    {!isWuxia && !isXianxia ? (
                      <>
                        <rect
                          x={wx}
                          y={wy}
                          width={ww}
                          height="3.2"
                          fill={isCastle ? '#050308' : isStorybook ? '#4E3E32' : '#2A1B0E'}
                          opacity={isCastle ? '0.32' : isStorybook ? '0.07' : '0.1'}
                        />
                        <rect
                          x={wx}
                          y={wy}
                          width="3"
                          height={wh}
                          fill={isCastle ? '#050308' : isStorybook ? '#4E3E32' : '#2A1B0E'}
                          opacity={isCastle ? '0.24' : isStorybook ? '0.06' : '0.08'}
                        />
                      </>
                    ) : null}
                    <rect
                      x={wx}
                      y={wy}
                      width={ww}
                      height={wh}
                      rx={isWuxia ? '1' : '1.5'}
                      fill="none"
                      stroke={
                        isCastle
                          ? '#7B6644'
                          : isStorybook
                            ? '#8FA996'
                            : isWuxia
                              ? '#B83B2E'
                              : isXianxia
                                ? '#47B89B'
                                : '#B9A688'
                      }
                      strokeOpacity={isWuxia ? '0.45' : isXianxia ? '0.55' : '1'}
                      strokeWidth="0.85"
                    />

                    {/* Frame Header Typography */}
                    <text
                      x={stamp.x + 10}
                      y={stamp.y + 16.8}
                      fontSize={stampCountyFontSize}
                      fontWeight="700"
                      fill={
                        isCastle
                          ? '#F0E8D8'
                          : isStorybook
                            ? '#3D2E25'
                            : isWuxia
                              ? '#1F2426'
                              : isXianxia
                                ? '#EFF6F6'
                                : '#35261A'
                      }
                      fontFamily={isWuxia ? 'var(--font-wuxia-kai)' : undefined}
                      className="font-serif"
                    >
                      {stamp.countyName}
                    </text>
                    <text
                      x={stamp.x + stamp.width - 10}
                      y={stamp.y + 16.8}
                      textAnchor="end"
                      fontSize={stampValueFontSize}
                      fontWeight="600"
                      fill={
                        isCastle
                          ? '#E6C687'
                          : isStorybook
                            ? '#355E47'
                            : isWuxia
                              ? '#B83B2E'
                              : isXianxia
                                ? '#F2C96B'
                                : '#8A4B1E'
                      }
                      className="font-mono"
                    >
                      {formatted}
                    </text>

                    {/* Wind or island subtitle */}
                    <text
                      x={wx + 4.5}
                      y={wy + wh - 4.2}
                      fontSize={stampSubtitleFontSize}
                      fontWeight="500"
                      fill={
                        isCastle
                          ? '#C8BFD9'
                          : isStorybook
                            ? '#495F6B'
                            : isWuxia
                              ? '#4A5357'
                              : isXianxia
                                ? '#B9D3D6'
                                : '#5A4938'
                      }
                      stroke={
                        isCastle
                          ? '#100C1A'
                          : isStorybook
                            ? '#FAF5EB'
                            : isWuxia
                              ? '#EFE8D9'
                              : isXianxia
                                ? '#0F1D28'
                                : '#F6EFE1'
                      }
                      strokeWidth="2.2"
                      paintOrder="stroke"
                      className="font-sans"
                    >
                      {reading && layers.wind
                        ? `${formatWindDirection(reading)} ${formatWindSpeed(reading)}`
                        : stamp.subtitle}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>

          {/* LAYER 8.5: 惡靈風動態靈體層（好空氣＝可愛友善小幽靈 vs 壞空氣＝兇惡陰森惡靈／怨靈；點擊可檢視生活體感） */}
          {isCastle && spiritsEnabled && activeSpirits.length > 0 ? (
            <g
              className={interactive ? undefined : 'pointer-events-none'}
              data-testid={`map-spirits-layer-${mapId}`}
            >
              {activeSpirits.map((spirit, idx) => {
                const isActive =
                  normalizedHover === spirit.countyName ||
                  normalizedFocus === spirit.countyName;
                const isCute = spirit.status.kind === 'cute-ghost';
                const severity = spirit.status.severity;
                const auraRadius = isCute ? 17 : severity === 3 ? 25 : severity === 2 ? 21 : 18;
                const delay = `${((idx * 0.55) % 2.4).toFixed(2)}s`;

                const spiritBaseScale = normalizedFocus ? round2(detailScale * 1.12) : 1;

                return (
                  <g
                    key={`spirit-${spirit.countyName}`}
                    transform={`translate(${round2(spirit.x)}, ${round2(spirit.y)}) scale(${spiritBaseScale})`}
                    data-testid={isCute ? 'map-spirit-cute-ghost' : 'map-spirit-fierce-wraith'}
                    data-spirit-county={spirit.countyName}
                    role={interactive ? 'button' : undefined}
                    tabIndex={interactive ? 0 : undefined}
                    aria-label={`${spirit.countyName} ${spirit.status.label}，點擊檢視好空氣分數與生活建議`}
                    onClick={
                      interactive
                        ? (e) => {
                            e.stopPropagation();
                            openDetailPopover({
                              kind: 'character',
                              countyName: spirit.countyName,
                              isClean: isCute,
                              label: spirit.status.label,
                            });
                          }
                        : undefined
                    }
                    onKeyDown={
                      interactive
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              openDetailPopover({
                                kind: 'character',
                                countyName: spirit.countyName,
                                isClean: isCute,
                                label: spirit.status.label,
                              });
                            }
                          }
                        : undefined
                    }
                    className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                  >
                    {/* 動態角色觸控點擊熱區 */}
                    {interactive ? <circle cx="0" cy="0" r="18" fill="transparent" /> : null}
                    <g
                      style={{
                        transform: isActive
                          ? 'translateY(-4px) scale(1.16)'
                          : 'translateY(0px) scale(1)',
                        transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    >
                      <g
                        className={isCute ? 'spirit-cute-float' : 'spirit-wraith-hover'}
                        style={{ animationDelay: delay }}
                      >
                        {isCute ? (
                          /* 可愛友善的小幽靈（空氣清新區） */
                          <g>
                            <circle
                              cx="0"
                              cy="-1"
                              r={auraRadius}
                              fill={`url(#${cuteGhostGlowId})`}
                              opacity={isActive ? '0.96' : '0.8'}
                            />
                            {/* Soft ground shadow */}
                            <ellipse cx="0" cy="11.5" rx="5.5" ry="1.8" fill="#07120E" opacity="0.34" />
                            {/* Plump rounded storybook ghost body */}
                            <path
                              d="M -8.2 6.8 Q -8.8 -7.8 0 -10.4 Q 8.8 -7.8 8.2 6.8 Q 5.6 9.5 3.1 6.8 Q 0 10.0 -3.1 6.8 Q -5.6 9.5 -8.2 6.8 Z"
                              fill="#F3FFF9"
                              stroke="#6EE7B7"
                              strokeWidth="0.95"
                              strokeLinejoin="round"
                            />
                            {/* Tiny welcoming side nub arms */}
                            <path
                              d="M -7.6 0.2 Q -10.8 -0.8 -9.8 -2.8"
                              fill="none"
                              stroke="#E6FFF5"
                              strokeWidth="2.1"
                              strokeLinecap="round"
                            />
                            <path
                              d="M 7.6 0.2 Q 10.8 -0.8 9.8 -2.8"
                              fill="none"
                              stroke="#E6FFF5"
                              strokeWidth="2.1"
                              strokeLinecap="round"
                            />
                            {/* Smiling eyes + tiny sparkle catchlights */}
                            <circle cx="-3.1" cy="-2.4" r="1.45" fill="#182C25" />
                            <circle cx="3.1" cy="-2.4" r="1.45" fill="#182C25" />
                            <circle cx="-3.6" cy="-2.9" r="0.45" fill="#FFFFFF" />
                            <circle cx="2.6" cy="-2.9" r="0.45" fill="#FFFFFF" />
                            {/* Rosy cheek blushes & friendly smile */}
                            <ellipse cx="-5.2" cy="-0.4" rx="1.4" ry="0.85" fill="#FDA4AF" opacity="0.75" />
                            <ellipse cx="5.2" cy="-0.4" rx="1.4" ry="0.85" fill="#FDA4AF" opacity="0.75" />
                            <path
                              d="M -1.8 -0.2 Q 0 1.6 1.8 -0.2"
                              fill="none"
                              stroke="#1E3A2F"
                              strokeWidth="0.95"
                              strokeLinecap="round"
                            />
                            {/* Floating mint sparkle */}
                            <circle cx="7.4" cy="-8.6" r="1.15" fill="#A7F3D0" opacity="0.9" />
                          </g>
                        ) : (
                          /* 兇惡陰森的惡靈／怨靈（空污嚴重區） */
                          <g>
                            <circle
                              cx="0"
                              cy="-1"
                              r={auraRadius}
                              fill={
                                severity >= 2
                                  ? `url(#${wraithAuraHighId})`
                                  : `url(#${wraithAuraMidId})`
                              }
                              opacity={isActive ? '1' : '0.88'}
                            />
                            {/* Swirling dark purple-crimson resentment mist wisps */}
                            <path
                              d="M -13.5 5.5 Q -15.5 -4.5 -8.5 -10.5 M 13.5 4.5 Q 16 -5 9 -11"
                              fill="none"
                              stroke={severity >= 2 ? '#FF4D6D' : '#C084FC'}
                              strokeWidth={severity === 3 ? '1.6' : '1.15'}
                              strokeLinecap="round"
                              opacity="0.78"
                            />
                            {severity >= 2 ? (
                              <path
                                d="M -11 9.5 Q 0 14.5 11 9.5"
                                fill="none"
                                stroke="#A855F7"
                                strokeWidth="1.3"
                                strokeLinecap="round"
                                opacity="0.7"
                              />
                            ) : null}
                            {/* Jagged tattered hooded wraith cloak */}
                            <path
                              d="M -9.8 7.5 L -10.8 -2.8 Q -8.8 -11.5 0 -13.2 Q 8.8 -11.5 10.8 -2.8 L 9.8 7.5 L 6.2 4.6 L 3.4 10.6 L 0 5.6 L -3.4 10.6 L -6.2 4.6 Z"
                              fill="#170B26"
                              stroke={severity >= 2 ? '#F43F5E' : '#A855F7'}
                              strokeWidth="1.05"
                              strokeLinejoin="round"
                            />
                            {/* Inner shadowy cowl edge */}
                            <path
                              d="M -6.2 -2.2 Q 0 -9.4 6.2 -2.2 Q 4.8 3.2 0 4.2 Q -4.8 3.2 -6.2 -2.2 Z"
                              fill="#0A0512"
                            />
                            {/* Sharp menacing glowing crimson / spectral-gold eyes */}
                            <polygon
                              points="-5.2,-4.2 -1.3,-2.3 -4.6,-1.2"
                              fill={severity === 3 ? '#FDE047' : '#FF2E54'}
                            />
                            <polygon
                              points="5.2,-4.2 1.3,-2.3 4.6,-1.2"
                              fill={severity === 3 ? '#FDE047' : '#FF2E54'}
                            />
                            {/* Jagged eerie grin */}
                            <path
                              d="M -3.6 1.2 L -2.1 2.5 L -0.7 1.3 L 0.7 2.5 L 2.1 1.3 L 3.6 2.4"
                              fill="none"
                              stroke={severity >= 2 ? '#FF8095' : '#D8B4FE'}
                              strokeWidth="0.95"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </g>
                        )}
                      </g>

                      {/* Crisp micro badge when user hovers or focuses this county */}
                      {isActive && (!compact || normalizedFocus === spirit.countyName) ? (() => {
                        const badgeFontSize = computeEffectiveSvgFontSize(8.8, fontScale, {
                          maxSize: 18,
                        });
                        const pill = estimateSvgPillMetrics(spirit.status.label, badgeFontSize, {
                          padX: badgeFontSize * 0.68,
                          padY: badgeFontSize * 0.36,
                          minWidth: 60,
                          minHeight: 15,
                        });
                        return (
                          <g
                            transform="translate(0, -15)"
                            data-testid="map-character-badge"
                            data-badge-font-size={badgeFontSize}
                            data-pill-width={pill.width}
                          >
                            <rect
                              x={round2(-pill.width / 2)}
                              y={round2(-pill.height)}
                              width={pill.width}
                              height={pill.height}
                              rx={round2(pill.height * 0.3)}
                              fill="#120D1E"
                              fillOpacity="0.92"
                              stroke={isCute ? '#6EE7B7' : '#F43F5E'}
                              strokeWidth="0.75"
                            />
                            <text
                              x="0"
                              y={round2(-pill.height / 2 + badgeFontSize * 0.04)}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize={badgeFontSize}
                              fontWeight="700"
                              fill={isCute ? '#A7F3D0' : '#FF9EAA'}
                              className="font-sans"
                            >
                              {spirit.status.label}
                            </text>
                          </g>
                        );
                      })() : null}
                    </g>
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* LAYER 8.6: 暖光紙雕動態生態層（空氣清新＝摺紙白紙鶴與暖金光屑 vs 空氣惡化＝層疊霧霾紙雲與戴口罩小灰雲；點擊可檢視生活體感） */}
          {!isCastle && !isStorybook && !isWuxia && !isXianxia && spiritsEnabled && activeSpirits.length > 0 ? (
            <g
              className={interactive ? undefined : 'pointer-events-none'}
              data-testid={`map-papercraft-eco-layer-${mapId}`}
            >
              {activeSpirits.map((spirit, idx) => {
                const isActive =
                  normalizedHover === spirit.countyName ||
                  normalizedFocus === spirit.countyName;
                const isClean = spirit.status.kind === 'cute-ghost';
                const severity = spirit.status.severity;
                const ecoLabel = getPapercraftEcologyLabel(spirit.status);
                const delay = `${((idx * 0.62) % 2.8).toFixed(2)}s`;
                const smogShadeRadius = severity === 3 ? 28 : severity === 2 ? 23 : 18;

                const ecoBaseScale = normalizedFocus ? round2(detailScale * 1.12) : 1;

                return (
                  <g
                    key={`paper-eco-${spirit.countyName}`}
                    transform={`translate(${round2(spirit.x)}, ${round2(spirit.y)}) scale(${ecoBaseScale})`}
                    data-testid={isClean ? 'map-paper-crane' : 'map-paper-smog-cloud'}
                    data-eco-county={spirit.countyName}
                    data-eco-severity={severity}
                    role={interactive ? 'button' : undefined}
                    tabIndex={interactive ? 0 : undefined}
                    aria-label={`${spirit.countyName} ${ecoLabel}，點擊檢視好空氣分數與生活建議`}
                    onClick={
                      interactive
                        ? (e) => {
                            e.stopPropagation();
                            openDetailPopover({
                              kind: 'character',
                              countyName: spirit.countyName,
                              isClean,
                              label: ecoLabel,
                            });
                          }
                        : undefined
                    }
                    onKeyDown={
                      interactive
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              openDetailPopover({
                                kind: 'character',
                                countyName: spirit.countyName,
                                isClean,
                                label: ecoLabel,
                              });
                            }
                          }
                        : undefined
                    }
                    className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                  >
                    {/* 動態角色觸控點擊熱區 */}
                    {interactive ? <circle cx="0" cy="0" r="18" fill="transparent" /> : null}
                    <g
                      style={{
                        transform: isActive
                          ? 'translateY(-4px) scale(1.16)'
                          : 'translateY(0px) scale(1)',
                        transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    >
                      {isClean ? (
                        /* 空氣清新區：優雅立體摺紙白紙鶴／海鷗 ＋ 暖金微光光點／蒲公英光屑 */
                        <g className="paper-crane-glide" style={{ animationDelay: delay }}>
                          {/* Warm banker's-lamp sunlit halo */}
                          <circle
                            cx="0"
                            cy="-1"
                            r="18"
                            fill={`url(#${craneGlowId})`}
                            opacity={isActive ? '0.96' : '0.82'}
                          />
                          {/* Soft paper cast shadow below gliding crane */}
                          <ellipse cx="2.5" cy="10.2" rx="6.5" ry="2.0" fill="#2A1B0E" opacity="0.16" />

                          {/* Gently beating 3D folded origami white crane / seabird */}
                          <g className="paper-crane-wing" style={{ animationDelay: delay }}>
                            {/* Back folded right wing (warm shaded ivory) */}
                            <polygon
                              points="1,-1.5 11.8,-7.6 5.2,0.8"
                              fill="#E8DBC2"
                              stroke="#8C714E"
                              strokeWidth="0.55"
                              strokeLinejoin="round"
                            />
                            {/* Folded tail fan */}
                            <polygon
                              points="-2.5,0.6 -10.8,-3.8 -6.6,2.8"
                              fill="#EFE3CC"
                              stroke="#8C714E"
                              strokeWidth="0.55"
                              strokeLinejoin="round"
                            />
                            {/* Origami diamond body */}
                            <polygon
                              points="-5.5,1.2 1.2,-2.2 6.8,1.0 -0.4,3.8"
                              fill="#FFFDF8"
                              stroke="#8C714E"
                              strokeWidth="0.6"
                              strokeLinejoin="round"
                            />
                            {/* Shaded lower body crease */}
                            <polygon
                              points="-5.5,1.2 6.8,1.0 -0.4,3.8"
                              fill="#E4D4B7"
                              opacity="0.72"
                            />
                            {/* Graceful folded neck & beak */}
                            <polygon
                              points="4.2,0.2 9.4,-3.4 11.4,-2.6 8.2,-1.0 6.5,1.4"
                              fill="#FFFBF0"
                              stroke="#8C714E"
                              strokeWidth="0.5"
                              strokeLinejoin="round"
                            />
                            {/* Front sunlit left wing (bright ivory highlight) */}
                            <polygon
                              points="-1.6,-0.2 -8.4,-10.2 3.2,-1.2"
                              fill="#FFFDF9"
                              stroke="#8C714E"
                              strokeWidth="0.6"
                              strokeLinejoin="round"
                            />
                            {/* Crisp origami wing-fold ridge line */}
                            <line
                              x1="-1.2"
                              y1="-0.3"
                              x2="-6.8"
                              y2="-8.2"
                              stroke="#DFCFAF"
                              strokeWidth="0.5"
                            />
                          </g>

                          {/* Floating warm-gold dandelion light motes / tungsten dust sparkles */}
                          <g className="paper-dandelion-drift" style={{ animationDelay: delay }}>
                            <circle cx="-11.5" cy="-5.8" r="1.4" fill="#FCE08E" opacity="0.92" />
                            <circle cx="-11.5" cy="-5.8" r="3.2" fill={`url(#${amberHaloId})`} opacity="0.55" />
                          </g>
                          <g
                            className="paper-dandelion-drift"
                            style={{ animationDelay: `${((idx * 0.62 + 1.4) % 3.2).toFixed(2)}s` }}
                          >
                            <circle cx="11.2" cy="4.4" r="1.2" fill="#FFF4C2" opacity="0.95" />
                            <path
                              d="M 11.2 2.4 L 11.2 6.4 M 9.2 4.4 L 13.2 4.4"
                              stroke="#F6C85F"
                              strokeWidth="0.45"
                              opacity="0.78"
                            />
                          </g>
                          <g
                            className="paper-dandelion-drift"
                            style={{ animationDelay: `${((idx * 0.62 + 2.3) % 3.6).toFixed(2)}s` }}
                          >
                            <circle cx="6.8" cy="-10.8" r="1.05" fill="#FDE68A" opacity="0.88" />
                          </g>
                        </g>
                      ) : (
                        /* 空氣惡化區：層疊灰琥珀霧霾紙雲團（越嚴重越厚重遮光）＋ 繪本剪紙風格戴口罩小灰雲 */
                        <g className="paper-smog-hover" style={{ animationDelay: delay }}>
                          {/* Overcast dim shadow beneath cloud, thickening at red/purple alerts */}
                          <circle
                            cx="0"
                            cy="1"
                            r={smogShadeRadius}
                            fill={
                              severity >= 2
                                ? `url(#${smogShadowHeavyId})`
                                : `url(#${smogShadowMidId})`
                            }
                            opacity={severity === 3 ? '0.96' : severity === 2 ? '0.88' : '0.78'}
                          />

                          {/* Heavy warm-brown cast paper shadow */}
                          <path
                            d="M -11.5 6.8 Q -13.5 2.0 -8.8 0.2 Q -6.8 -5.4 -0.6 -4.6 Q 5.2 -6.4 8.6 -1.4 Q 13.5 0.2 12.0 6.8 Z"
                            transform="translate(2.6, 3.6)"
                            fill="#26180C"
                            opacity={severity >= 2 ? '0.32' : '0.22'}
                          />

                          {/* Back thick papercut smog layer (deeper charcoal-amber at severity >= 2) */}
                          <path
                            d="M -13.2 5.4 Q -14.8 -0.6 -9.4 -2.2 Q -7.2 -8.2 -0.2 -7.4 Q 6.4 -9.4 10.2 -3.2 Q 15.2 -1.2 13.6 5.4 Z"
                            fill={severity === 3 ? '#52443E' : severity === 2 ? '#6B5D54' : '#85786C'}
                            stroke="#CBBBA4"
                            strokeWidth="0.65"
                            strokeLinejoin="round"
                          />

                          {/* Extra middle heavy overcast paper slab for red/purple severity */}
                          {severity >= 2 ? (
                            <path
                              d="M -14.4 7.4 Q -15.4 2.4 -10.8 0.8 Q -8.4 -3.6 -2.4 -3.2 Q 4.4 -5.2 9.4 -0.6 Q 14.8 1.2 13.4 7.4 Z"
                              fill={severity === 3 ? '#433533' : '#5E5048'}
                              stroke="#B8A38C"
                              strokeWidth="0.55"
                              strokeLinejoin="round"
                              opacity="0.94"
                            />
                          ) : null}

                          {/* Foreground papercut storybook little grey cloud wearing a mini white paper mask */}
                          <path
                            d="M -10.4 6.4 Q -12.0 1.4 -7.6 -0.2 Q -5.8 -5.4 0 -4.8 Q 5.4 -6.0 8.0 -0.8 Q 12.2 0.8 10.8 6.4 Z"
                            fill={severity === 3 ? '#76675F' : severity === 2 ? '#8B7D72' : '#A39689'}
                            stroke="#EFE4D2"
                            strokeWidth="0.85"
                            strokeLinejoin="round"
                          />
                          {/* Furrowed concerned eyebrows & dark eyes */}
                          <path
                            d="M -5.4 -0.8 L -2.6 0.2 M 5.4 -0.8 L 2.6 0.2"
                            stroke="#2F241E"
                            strokeWidth="0.85"
                            strokeLinecap="round"
                          />
                          <circle cx="-3.8" cy="1.1" r="0.95" fill="#2A201B" />
                          <circle cx="3.8" cy="1.1" r="0.95" fill="#2A201B" />

                          {/* Crisp miniature folded white paper mask with delicate ear loops */}
                          <path
                            d="M -6.8 2.4 L -3.8 2.6 M 6.8 2.4 L 3.8 2.6 M -6.2 4.6 L -3.8 4.4 M 6.2 4.6 L 3.8 4.4"
                            stroke="#E8DCC8"
                            strokeWidth="0.55"
                            strokeLinecap="round"
                          />
                          <rect
                            x="-4.0"
                            y="2.1"
                            width="8.0"
                            height="3.4"
                            rx="0.9"
                            fill="#FFFDF8"
                            stroke="#8E7963"
                            strokeWidth="0.55"
                          />
                          <line x1="-2.7" y1="3.3" x2="2.7" y2="3.3" stroke="#D2C2AA" strokeWidth="0.45" />
                          <line x1="-2.7" y1="4.4" x2="2.7" y2="4.4" stroke="#D2C2AA" strokeWidth="0.45" />

                          {/* Suspended stagnant grey-amber particulate motes */}
                          <g className="paper-smog-mote" style={{ animationDelay: delay }}>
                            <circle cx="-13.6" cy="-5.2" r="1.2" fill="#B59F86" opacity="0.82" />
                            <circle cx="13.4" cy="-4.0" r="1.35" fill="#C4926B" opacity="0.84" />
                            <circle cx="11.2" cy="8.2" r="1.0" fill="#8C7B6B" opacity="0.78" />
                          </g>
                          {severity >= 2 ? (
                            <g
                              className="paper-smog-mote"
                              style={{ animationDelay: `${((idx * 0.55 + 1.3) % 3.1).toFixed(2)}s` }}
                            >
                              <circle cx="-11.5" cy="9.2" r="1.25" fill="#C46B48" opacity="0.8" />
                              <circle cx="2.0" cy="-9.6" r="1.15" fill="#9E8272" opacity="0.8" />
                            </g>
                          ) : null}
                        </g>
                      )}

                      {/* Crisp archival cardstock micro badge when user hovers or focuses this county */}
                      {isActive && (!compact || normalizedFocus === spirit.countyName) ? (() => {
                        const badgeFontSize = computeEffectiveSvgFontSize(8.6, fontScale, {
                          maxSize: 18,
                        });
                        const pill = estimateSvgPillMetrics(ecoLabel, badgeFontSize, {
                          padX: badgeFontSize * 0.68,
                          padY: badgeFontSize * 0.36,
                          minWidth: 72,
                          minHeight: 15,
                        });
                        return (
                          <g
                            transform="translate(0, -15)"
                            data-testid="map-character-badge"
                            data-badge-font-size={badgeFontSize}
                            data-pill-width={pill.width}
                          >
                            <rect
                              x={round2(-pill.width / 2)}
                              y={round2(-pill.height)}
                              width={pill.width}
                              height={pill.height}
                              rx={round2(pill.height * 0.3)}
                              fill="#FBF5E8"
                              fillOpacity="0.96"
                              stroke={isClean ? '#5E9E6E' : '#B44318'}
                              strokeWidth="0.8"
                            />
                            <text
                              x="0"
                              y={round2(-pill.height / 2 + badgeFontSize * 0.04)}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize={badgeFontSize}
                              fontWeight="700"
                              fill={isClean ? '#2B5B3F' : '#8F2D18'}
                              className="font-sans"
                            >
                              {ecoLabel}
                            </text>
                          </g>
                        );
                      })() : null}
                    </g>
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* LAYER 8.7: 童話繪本四階可愛精靈層（雲朵精靈／散步風車精靈／微霧小怪／紅燈籠霧氣小怪；點擊檢視雙頁體感） */}
          {isStorybook && spiritsEnabled && activeSpirits.length > 0 ? (
            <g
              className={interactive ? undefined : 'pointer-events-none'}
              data-testid={`map-storybook-sprites-layer-${mapId}`}
            >
              {activeSpirits.map((spirit, idx) => {
                const isActive =
                  normalizedHover === spirit.countyName ||
                  normalizedFocus === spirit.countyName;
                const reading = snapshot?.counties[spirit.countyName];
                const customVis =
                  reading && customCountyVisual
                    ? customCountyVisual(spirit.countyName, reading)
                    : null;
                const aqhi = calculateReadingAQHI(reading) ?? 3;
                const goodAirScore = calculateGoodAirScore(aqhi);
                const levelIndex = customVis
                  ? customVis.levelIndex
                  : getLevelIndex(metric, readMetric(reading, metric));
                const tier = getStorybookAirSpriteTier({ goodAirScore, aqhi, levelIndex });
                const sbLabel = getStorybookAirSpriteLabel(tier);
                const isClean = tier === 'good' || tier === 'moderate';
                const delay = `${((idx * 0.58) % 2.6).toFixed(2)}s`;
                const spriteBaseScale = normalizedFocus ? round2(detailScale * 1.12) : 1;

                return (
                  <g
                    key={`sb-sprite-${spirit.countyName}`}
                    transform={`translate(${round2(spirit.x)}, ${round2(spirit.y)}) scale(${spriteBaseScale})`}
                    data-testid={`map-storybook-sprite-${tier}`}
                    data-sprite-county={spirit.countyName}
                    role={interactive ? 'button' : undefined}
                    tabIndex={interactive ? 0 : undefined}
                    aria-label={`${spirit.countyName} ${sbLabel}，點擊檢視好空氣分數與生活建議`}
                    onClick={
                      interactive
                        ? (e) => {
                            e.stopPropagation();
                            openDetailPopover({
                              kind: 'character',
                              countyName: spirit.countyName,
                              isClean,
                              label: sbLabel,
                            });
                          }
                        : undefined
                    }
                    onKeyDown={
                      interactive
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              openDetailPopover({
                                kind: 'character',
                                countyName: spirit.countyName,
                                isClean,
                                label: sbLabel,
                              });
                            }
                          }
                        : undefined
                    }
                    className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                  >
                    {interactive ? <circle cx="0" cy="0" r="18" fill="transparent" /> : null}
                    <g
                      style={{
                        transform: isActive
                          ? 'translateY(-4px) scale(1.16)'
                          : 'translateY(0px) scale(1)',
                        transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    >
                      <g className="storybook-sprite-float" style={{ animationDelay: delay }}>
                        <StorybookAirSprite
                          tier={tier}
                          haloId={`${mapId}-sb-lantern-halo`}
                        />
                      </g>

                      {isActive && (!compact || normalizedFocus === spirit.countyName) ? (() => {
                        const badgeFontSize = computeEffectiveSvgFontSize(8.8, fontScale, {
                          maxSize: 18,
                        });
                        const pill = estimateSvgPillMetrics(sbLabel, badgeFontSize, {
                          padX: badgeFontSize * 0.68,
                          padY: badgeFontSize * 0.36,
                          minWidth: 72,
                          minHeight: 15,
                        });
                        return (
                          <g
                            transform="translate(0, -16)"
                            data-testid="map-character-badge"
                            data-badge-font-size={badgeFontSize}
                            data-pill-width={pill.width}
                          >
                            <rect
                              x={round2(-pill.width / 2)}
                              y={round2(-pill.height)}
                              width={pill.width}
                              height={pill.height}
                              rx={round2(pill.height * 0.32)}
                              fill="#FAF5EB"
                              fillOpacity="0.97"
                              stroke={isClean ? '#4E6B58' : '#C8533C'}
                              strokeWidth="0.9"
                            />
                            <text
                              x="0"
                              y={round2(-pill.height / 2 + badgeFontSize * 0.04)}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize={badgeFontSize}
                              fontWeight="700"
                              fill={isClean ? '#2A4D38' : '#8F2D1C'}
                              className="font-sans"
                            >
                              {sbLabel}
                            </text>
                          </g>
                        );
                      })() : null}
                    </g>
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* LAYER 8.8: 水墨江湖四階動態角色層（竹笠飛燕／紙扇過客／掩袖旅人／烏雲毒瘴印；點擊檢視雙頁體感） */}
          {isWuxia && spiritsEnabled && activeSpirits.length > 0 ? (
            <g
              className={interactive ? undefined : 'pointer-events-none'}
              data-testid={`map-wuxia-sprites-layer-${mapId}`}
            >
              {activeSpirits.map((spirit, idx) => {
                const isActive =
                  normalizedHover === spirit.countyName ||
                  normalizedFocus === spirit.countyName;
                const reading = snapshot?.counties[spirit.countyName];
                const customVis =
                  reading && customCountyVisual
                    ? customCountyVisual(spirit.countyName, reading)
                    : null;
                const aqhi = calculateReadingAQHI(reading) ?? 3;
                const goodAirScore = calculateGoodAirScore(aqhi);
                const levelIndex = customVis
                  ? customVis.levelIndex
                  : getLevelIndex(metric, readMetric(reading, metric));
                const tier = getWuxiaAirSpriteTier({ goodAirScore, aqhi, levelIndex });
                const wxLabel = getWuxiaAirSpriteLabel(tier);
                const isClean = tier === 'good' || tier === 'moderate';
                const delay = `${((idx * 0.62) % 2.8).toFixed(2)}s`;
                const spriteBaseScale = normalizedFocus ? round2(detailScale * 1.12) : 1;

                return (
                  <g
                    key={`wx-sprite-${spirit.countyName}`}
                    transform={`translate(${round2(spirit.x)}, ${round2(spirit.y)}) scale(${spriteBaseScale})`}
                    data-testid={`map-wuxia-sprite-${tier}`}
                    data-sprite-county={spirit.countyName}
                    role={interactive ? 'button' : undefined}
                    tabIndex={interactive ? 0 : undefined}
                    aria-label={`${spirit.countyName} ${wxLabel}，點擊檢視好空氣分數與生活建議`}
                    onClick={
                      interactive
                        ? (e) => {
                            e.stopPropagation();
                            openDetailPopover({
                              kind: 'character',
                              countyName: spirit.countyName,
                              isClean,
                              label: wxLabel,
                            });
                          }
                        : undefined
                    }
                    onKeyDown={
                      interactive
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              openDetailPopover({
                                kind: 'character',
                                countyName: spirit.countyName,
                                isClean,
                                label: wxLabel,
                              });
                            }
                          }
                        : undefined
                    }
                    className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                  >
                    {interactive ? <circle cx="0" cy="0" r="18" fill="transparent" /> : null}
                    <g
                      style={{
                        transform: isActive
                          ? 'translateY(-4px) scale(1.16)'
                          : 'translateY(0px) scale(1)',
                        transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    >
                      <g className="wuxia-swallow-drift" style={{ animationDelay: delay }}>
                        <WuxiaAirSprite
                          tier={tier}
                          mistHaloId={`${mapId}-wx-mist-halo`}
                        />
                      </g>

                      {isActive && (!compact || normalizedFocus === spirit.countyName) ? (() => {
                        const badgeFontSize = computeEffectiveSvgFontSize(8.8, fontScale, {
                          maxSize: 18,
                        });
                        const pill = estimateSvgPillMetrics(wxLabel, badgeFontSize, {
                          padX: badgeFontSize * 0.68,
                          padY: badgeFontSize * 0.36,
                          minWidth: 74,
                          minHeight: 15,
                        });
                        return (
                          <g
                            transform="translate(0, -16)"
                            data-testid="map-character-badge"
                            data-badge-font-size={badgeFontSize}
                            data-pill-width={pill.width}
                          >
                            <rect
                              x={round2(-pill.width / 2)}
                              y={round2(-pill.height)}
                              width={pill.width}
                              height={pill.height}
                              rx={round2(pill.height * 0.16)}
                              fill="#F7F3EA"
                              fillOpacity="0.97"
                              stroke={isClean ? '#4D7A6E' : '#B83B2E'}
                              strokeWidth="0.95"
                            />
                            <text
                              x="0"
                              y={round2(-pill.height / 2 + badgeFontSize * 0.04)}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize={badgeFontSize}
                              fontWeight="700"
                              fill={isClean ? '#1F2426' : '#8F2419'}
                              className="font-serif"
                            >
                              {wxLabel}
                            </text>
                          </g>
                        );
                      })() : null}
                    </g>
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* LAYER 8.9: 仙俠御劍四階動態角色層（御劍白鶴／乘祥雲小道童／薄雲掩面丹師／劫雲雷霧赤金符；點擊檢視雙頁體感） */}
          {isXianxia && spiritsEnabled && activeSpirits.length > 0 ? (
            <g
              className={interactive ? undefined : 'pointer-events-none'}
              data-testid={`map-xianxia-sprites-layer-${mapId}`}
            >
              {activeSpirits.map((spirit, idx) => {
                const isActive =
                  normalizedHover === spirit.countyName ||
                  normalizedFocus === spirit.countyName;
                const reading = snapshot?.counties[spirit.countyName];
                const customVis =
                  reading && customCountyVisual
                    ? customCountyVisual(spirit.countyName, reading)
                    : null;
                const aqhi = calculateReadingAQHI(reading) ?? 3;
                const goodAirScore = calculateGoodAirScore(aqhi);
                const levelIndex = customVis
                  ? customVis.levelIndex
                  : getLevelIndex(metric, readMetric(reading, metric));
                const tier = getXianxiaAirSpriteTier({ goodAirScore, aqhi, levelIndex });
                const xxLabel = getXianxiaAirSpriteLabel(tier);
                const isClean = tier === 'good' || tier === 'moderate';
                const delay = `${((idx * 0.62) % 2.8).toFixed(2)}s`;
                const spriteBaseScale = normalizedFocus ? round2(detailScale * 1.12) : 1;

                return (
                  <g
                    key={`xx-sprite-${spirit.countyName}`}
                    transform={`translate(${round2(spirit.x)}, ${round2(spirit.y)}) scale(${spriteBaseScale})`}
                    data-testid={`map-xianxia-sprite-${tier}`}
                    data-sprite-county={spirit.countyName}
                    role={interactive ? 'button' : undefined}
                    tabIndex={interactive ? 0 : undefined}
                    aria-label={`${spirit.countyName} ${xxLabel}，點擊檢視好空氣分數與生活建議`}
                    onClick={
                      interactive
                        ? (e) => {
                            e.stopPropagation();
                            openDetailPopover({
                              kind: 'character',
                              countyName: spirit.countyName,
                              isClean,
                              label: xxLabel,
                            });
                          }
                        : undefined
                    }
                    onKeyDown={
                      interactive
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              openDetailPopover({
                                kind: 'character',
                                countyName: spirit.countyName,
                                isClean,
                                label: xxLabel,
                              });
                            }
                          }
                        : undefined
                    }
                    className={interactive ? 'cursor-pointer outline-none' : 'pointer-events-none'}
                  >
                    {interactive ? <circle cx="0" cy="0" r="18" fill="transparent" /> : null}
                    <g
                      style={{
                        transform: isActive
                          ? 'translateY(-4px) scale(1.16)'
                          : 'translateY(0px) scale(1)',
                        transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    >
                      <g className="xianxia-sprite-float" style={{ animationDelay: delay }}>
                        <XianxiaAirSprite
                          tier={tier}
                          mistHaloId={`${mapId}-xx-tribulation-halo`}
                        />
                      </g>

                      {isActive && (!compact || normalizedFocus === spirit.countyName) ? (() => {
                        const badgeFontSize = computeEffectiveSvgFontSize(8.8, fontScale, {
                          maxSize: 18,
                        });
                        const pill = estimateSvgPillMetrics(xxLabel, badgeFontSize, {
                          padX: badgeFontSize * 0.68,
                          padY: badgeFontSize * 0.36,
                          minWidth: 74,
                          minHeight: 15,
                        });
                        return (
                          <g
                            transform="translate(0, -16)"
                            data-testid="map-character-badge"
                            data-badge-font-size={badgeFontSize}
                            data-pill-width={pill.width}
                          >
                            <rect
                              x={round2(-pill.width / 2)}
                              y={round2(-pill.height)}
                              width={pill.width}
                              height={pill.height}
                              rx={round2(pill.height * 0.2)}
                              fill="#132634"
                              fillOpacity="0.97"
                              stroke={isClean ? '#47B89B' : '#F2C96B'}
                              strokeWidth="0.95"
                            />
                            <text
                              x="0"
                              y={round2(-pill.height / 2 + badgeFontSize * 0.04)}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize={badgeFontSize}
                              fontWeight="700"
                              fill={isClean ? '#EFF6F6' : '#F2C96B'}
                              className="font-serif"
                            >
                              {xxLabel}
                            </text>
                          </g>
                        );
                      })() : null}
                    </g>
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* LAYER 9: Global Fine Texture Overlay + Storybook Foliage / Wuxia Cinnabar Seal / Xianxia Octagonal Jade Seal */}
          {!isLightweightMobile && !isWuxia && !isXianxia ? (
            <rect
              x="-420"
              y="-420"
              width={MAP_WIDTH + 840}
              height={MAP_HEIGHT + 840}
              fill={
                isCastle
                  ? `url(#${stoneGrainId})`
                  : isStorybook
                    ? `url(#${mapId}-sb-paper-grain)`
                    : `url(#${paperGrainId})`
              }
              opacity={isCastle ? '0.52' : isStorybook ? '0.55' : '0.58'}
              className="pointer-events-none"
            />
          ) : null}

          {isStorybook && !isZoomed ? (
            <StorybookCornerFoliage mapWidth={MAP_WIDTH} mapHeight={MAP_HEIGHT} />
          ) : null}
          {isWuxia && !isZoomed ? (
            <WuxiaCornerSeal mapWidth={MAP_WIDTH} mapHeight={MAP_HEIGHT} text="島嶼氣息" />
          ) : null}
          {isXianxia && !isZoomed ? (
            <XianxiaCornerEmblem mapWidth={MAP_WIDTH} mapHeight={MAP_HEIGHT} text="仙島氣息" />
          ) : null}
        </svg>

        {/* ISOLATED GPU-FAST FX OVERLAY SVG: Golden / Spectral / Storybook / Dry-Brush Feibai / Cyan-Gold Sword-Light Wind Trails */}
        {layers.wind && snapshot ? (
          <svg
            viewBox={activeViewBoxStr}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 block h-full w-full select-none"
            style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}`, overflow: 'visible' }}
          >
            <defs>
              {isCastle ? (
                <radialGradient id={`${mapId}-fx-soul`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ECFEFF" stopOpacity="0.95" />
                  <stop offset="44%" stopColor="#7DE8FF" stopOpacity="0.54" />
                  <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
                </radialGradient>
              ) : isStorybook ? (
                <radialGradient id={`${mapId}-fx-sb`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FDF9F0" stopOpacity="0.96" />
                  <stop offset="50%" stopColor="#F4B956" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#8FA996" stopOpacity="0" />
                </radialGradient>
              ) : isWuxia ? (
                <radialGradient id={`${mapId}-fx-wx`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#4D7A6E" stopOpacity="0.55" />
                  <stop offset="65%" stopColor="#8D989C" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#8D989C" stopOpacity="0" />
                </radialGradient>
              ) : isXianxia ? (
                <radialGradient id={`${mapId}-fx-xx`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#F2C96B" stopOpacity="0.88" />
                  <stop offset="48%" stopColor="#47B89B" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="#47B89B" stopOpacity="0" />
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
                  <g key={trail.id} opacity={isWuxia ? '0.82' : isXianxia ? '0.88' : '0.92'}>
                    <path
                      d={trail.path}
                      fill="none"
                      stroke={
                        isCastle
                          ? '#7C3AED'
                          : isStorybook
                            ? '#6B93A8'
                            : isWuxia
                              ? '#8D989C'
                              : isXianxia
                                ? '#266E68'
                                : '#D48B1E'
                      }
                      strokeWidth={isWuxia || isXianxia ? '3.6' : '5.2'}
                      strokeLinecap="round"
                      opacity={isCastle ? '0.26' : isWuxia ? '0.22' : isXianxia ? '0.26' : isStorybook ? '0.2' : '0.18'}
                    />
                    <path
                      d={trail.path}
                      fill="none"
                      stroke={
                        isCastle
                          ? '#7DE8FF'
                          : isStorybook
                            ? '#FDF9F0'
                            : isWuxia
                              ? '#4A5357'
                              : isXianxia
                                ? '#47B89B'
                                : '#E9AC3A'
                      }
                      strokeWidth={isWuxia || isXianxia ? '1.8' : '2.3'}
                      strokeLinecap="round"
                      opacity={isCastle ? '0.54' : isWuxia ? '0.45' : isXianxia ? '0.62' : isStorybook ? '0.72' : '0.5'}
                    />
                    <path
                      d={trail.path}
                      fill="none"
                      stroke={
                        isCastle
                          ? '#E8FDFF'
                          : isStorybook
                            ? '#F4B956'
                            : isWuxia
                              ? '#1F2426'
                              : isXianxia
                                ? '#F2C96B'
                                : '#FFF6D2'
                      }
                      strokeWidth={isWuxia || isXianxia ? '1.2' : '1.45'}
                      strokeLinecap="round"
                      strokeDasharray={isWuxia ? '12 4 3 5 1.5 6' : '10 6 2 6 1.5 7'}
                      className="golden-wind-trail"
                      style={{ animationDuration: `${trail.durationSec}s` }}
                    />
                    {isWuxia ? (
                      /* 水墨江湖：毛筆飛白劍氣銳利撇鋒筆尖 */
                      <path
                        d="M 4.2 0 L -7.6 -2.4 Q -4.2 0 -7.6 2.4 Z"
                        transform={`translate(${trail.tipX}, ${trail.tipY}) rotate(${trail.tipAngleDeg})`}
                        fill="#1E2326"
                        opacity="0.86"
                      />
                    ) : (
                      <>
                        <circle
                          cx={trail.tipX}
                          cy={trail.tipY}
                          r={isXianxia ? '4.8' : '5.5'}
                          fill={`url(#${mapId}-${isCastle ? 'fx-soul' : isStorybook ? 'fx-sb' : isXianxia ? 'fx-xx' : 'fx-amber'})`}
                        />
                        <circle
                          cx={trail.tipX}
                          cy={trail.tipY}
                          r="1.8"
                          fill={isCastle ? '#ECFEFF' : isXianxia ? '#F2C96B' : '#FDF9F0'}
                        />
                      </>
                    )}
                  </g>
                ))
              : null}

            {/* County-Level Real Meteorological Wind Trails */}
            {normalizedFocus
              ? focusedWindTrails.map((curve) => (
                  <g
                    key={curve.id}
                    data-testid={`focused-wind-trail-${mapId}`}
                    opacity={isWuxia ? '0.88' : isXianxia ? '0.9' : '0.96'}
                  >
                    <path
                      d={curve.path}
                      fill="none"
                      stroke={
                        isCastle
                          ? '#8B5CF6'
                          : isStorybook
                            ? '#5D8AA0'
                            : isWuxia
                              ? '#8D989C'
                              : isXianxia
                                ? '#266E68'
                                : '#C97B12'
                      }
                      strokeWidth={round2((isWuxia || isXianxia ? 3.8 : 5.2) * detailScale)}
                      strokeLinecap="round"
                      opacity={isCastle ? '0.32' : isWuxia ? '0.24' : isXianxia ? '0.28' : isStorybook ? '0.22' : '0.25'}
                    />
                    <path
                      d={curve.path}
                      fill="none"
                      stroke={
                        isCastle
                          ? '#7DE8FF'
                          : isStorybook
                            ? '#FDF9F0'
                            : isWuxia
                              ? '#4A5357'
                              : isXianxia
                                ? '#47B89B'
                                : '#F4BC45'
                      }
                      strokeWidth={round2((isWuxia || isXianxia ? 1.85 : 2.4) * detailScale)}
                      strokeLinecap="round"
                      opacity={isWuxia ? '0.52' : isXianxia ? '0.68' : isStorybook ? '0.76' : '0.62'}
                    />
                    <path
                      d={curve.path}
                      fill="none"
                      stroke={
                        isCastle
                          ? '#ECFEFF'
                          : isStorybook
                            ? '#F4B956'
                            : isWuxia
                              ? '#1E2326'
                              : isXianxia
                                ? '#F2C96B'
                                : '#FFF9DE'
                      }
                      strokeWidth={round2((isWuxia || isXianxia ? 1.25 : 1.45) * detailScale)}
                      strokeLinecap="round"
                      strokeDasharray={
                        isWuxia
                          ? `${round2(13 * detailScale)} ${round2(3.2 * detailScale)} ${round2(4 * detailScale)} ${round2(3.6 * detailScale)} ${round2(1.8 * detailScale)} ${round2(4.2 * detailScale)}`
                          : `${round2(8 * detailScale)} ${round2(4.5 * detailScale)} ${round2(2 * detailScale)} ${round2(4.5 * detailScale)}`
                      }
                      className="golden-wind-trail"
                      style={{ animationDuration: `${curve.durationSec}s` }}
                    />
                    {isWuxia ? (
                      <path
                        d="M 4.0 0 L -7.2 -2.2 Q -4.0 0 -7.2 2.2 Z"
                        transform={`translate(${curve.tipX}, ${curve.tipY}) rotate(${curve.tipAngleDeg}) scale(${round2(Math.max(0.5, detailScale))})`}
                        fill="#1E2326"
                        opacity="0.88"
                      />
                    ) : (
                      <>
                        <circle
                          cx={curve.tipX}
                          cy={curve.tipY}
                          r={round2((isXianxia ? 4.6 : 5.2) * detailScale)}
                          fill={`url(#${mapId}-${isCastle ? 'fx-soul' : isStorybook ? 'fx-sb' : isXianxia ? 'fx-xx' : 'fx-amber'})`}
                        />
                        <circle
                          cx={curve.tipX}
                          cy={curve.tipY}
                          r={round2(1.8 * detailScale)}
                          fill={isCastle ? '#ECFEFF' : isXianxia ? '#F2C96B' : '#FDF9F0'}
                        />
                      </>
                    )}
                  </g>
                ))
              : mainCounties
                  .filter((c) => WIND_TRAIL_COUNTIES.has(c.name))
                  .map((county, idx) => {
                    const reading = snapshot.counties[county.name];
                    const wd = readWindDirection(reading);
                    const ws = readMetric(reading, 'ws');
                    if (wd === null || ws === null) return null;
                    const flowDeg = (wd + 180) % 360;
                    const [cx, cy] = county.centroid;
                    const curveSign = idx % 2 === 0 ? 1 : -1;
                    const curve = buildGoldenWindCurve(cx, cy, flowDeg, ws, curveSign);

                    return (
                      <g key={`fx-wind-${county.id}`} opacity={isCountyDimmed(county) ? 0.16 : isWuxia ? 0.88 : isXianxia ? 0.9 : 0.96}>
                        <path
                          d={curve.path}
                          fill="none"
                          stroke={
                            isCastle
                              ? '#8B5CF6'
                              : isStorybook
                                ? '#5D8AA0'
                                : isWuxia
                                  ? '#8D989C'
                                  : isXianxia
                                    ? '#266E68'
                                    : '#C97B12'
                          }
                          strokeWidth={isWuxia || isXianxia ? '3.6' : '5.6'}
                          strokeLinecap="round"
                          opacity={isCastle ? '0.3' : isWuxia ? '0.22' : isXianxia ? '0.26' : isStorybook ? '0.2' : '0.24'}
                        />
                        <path
                          d={curve.path}
                          fill="none"
                          stroke={
                            isCastle
                              ? '#7DE8FF'
                              : isStorybook
                                ? '#FDF9F0'
                                : isWuxia
                                  ? '#4A5357'
                                  : isXianxia
                                    ? '#47B89B'
                                    : '#F4BC45'
                          }
                          strokeWidth={isWuxia || isXianxia ? '1.85' : '2.6'}
                          strokeLinecap="round"
                          opacity={isWuxia ? '0.5' : isXianxia ? '0.66' : isStorybook ? '0.72' : '0.58'}
                        />
                        <path
                          d={curve.path}
                          fill="none"
                          stroke={
                            isCastle
                              ? '#ECFEFF'
                              : isStorybook
                                ? '#F4B956'
                                : isWuxia
                                  ? '#1E2326'
                                  : isXianxia
                                    ? '#F2C96B'
                                    : '#FFF9DE'
                          }
                          strokeWidth={isWuxia || isXianxia ? '1.3' : '1.6'}
                          strokeLinecap="round"
                          strokeDasharray={isWuxia ? '15 3.5 4.5 3.8 1.8 4.8' : '9 5 2 5 1.5 6'}
                          className="golden-wind-trail"
                          style={{ animationDuration: `${curve.durationSec}s` }}
                        />
                        {isWuxia ? (
                          <path
                            d="M 4.0 0 L -7.4 -2.3 Q -4.2 0 -7.4 2.3 Z"
                            transform={`translate(${curve.tipX}, ${curve.tipY}) rotate(${curve.tipAngleDeg})`}
                            fill="#1E2326"
                            opacity="0.88"
                          />
                        ) : (
                          <>
                            <circle
                              cx={curve.tipX}
                              cy={curve.tipY}
                              r={isXianxia ? '5.0' : '5.8'}
                              fill={`url(#${mapId}-${isCastle ? 'fx-soul' : isStorybook ? 'fx-sb' : isXianxia ? 'fx-xx' : 'fx-amber'})`}
                            />
                            <circle
                              cx={curve.tipX}
                              cy={curve.tipY}
                              r="2.0"
                              fill={isCastle ? '#ECFEFF' : isXianxia ? '#F2C96B' : '#FDF9F0'}
                            />
                            <circle
                              cx={curve.tipX}
                              cy={curve.tipY}
                              r="0.9"
                              fill={isCastle ? '#7DE8FF' : isXianxia ? '#47B89B' : '#F4B956'}
                            />
                          </>
                        )}
                      </g>
                    );
                  })}
          </svg>
        ) : null}
      </div>
      </div>

      {/* 地圖內可點擊元素雙主題詳情氣泡卡（動態角色雙頁體感／測站點位／火力電廠） */}
      {interactive && activeDetail && snapshot ? (
        <div
          role="dialog"
          aria-label="地圖點位詳情氣泡卡"
          data-testid={`map-detail-popover-${mapId}`}
          data-detail-kind={activeDetail.kind}
          data-font-scale={fontScale}
          onClick={(e) => e.stopPropagation()}
          className={`absolute right-2.5 left-2.5 z-30 max-h-[76%] overflow-y-auto rounded-xl border p-3.5 sm:p-4 text-sm shadow-[0_12px_30px_rgba(20,12,5,0.34)] backdrop-blur-md sm:right-3 sm:left-auto sm:w-[min(26rem,calc(100%-1.5rem))] ${
            normalizedFocus && !hideBottomHud ? 'bottom-[5.5rem] sm:bottom-18' : 'bottom-3'
          } border-[#C6A264] bg-[#FBF6EA]/98 text-[#2C2017] castle:border-[#B89962] castle:bg-[#171226]/98 castle:text-[#F0E8D8] castle:shadow-[0_14px_34px_rgba(0,0,0,0.78)] wuxia:border-[#B83B2E]/45 wuxia:bg-[#F7F3EA]/98 wuxia:text-[#1F2426] wuxia:shadow-[0_10px_26px_rgba(31,36,38,0.18)] xianxia:border-[#D8B872]/65 xianxia:bg-[#132634]/98 xianxia:text-[#EFF6F6] xianxia:shadow-[0_14px_34px_rgba(5,12,18,0.72)]`}
        >
          {activeDetail.kind === 'character' ? (
            (() => {
              const reading = snapshot.counties[activeDetail.countyName];
              if (!reading) return null;
              const health = buildCitizenHealthSummary(activeDetail.countyName, reading);
              return (
                <CharacterSensoryPopover
                  key={activeDetail.countyName}
                  countyName={activeDetail.countyName}
                  characterLabel={activeDetail.label}
                  health={health}
                  pm25={readMetric(reading, 'pm25')}
                  worldTheme={worldTheme}
                  fontScale={fontScale}
                  activeActivityKey={activeActivityKey}
                  onSelectActivity={onSelectActivity}
                  onClose={() => setDetailState(null)}
                />
              );
            })()
          ) : activeDetail.kind === 'station' ? (
            (() => {
              const stReading =
                snapshot.stations[activeDetail.stationName] ??
                snapshot.counties[activeDetail.countyName];
              const typeMeta = STATION_TYPE_META[activeDetail.stationType];
              if (!stReading) return null;
              return (
                <div className="space-y-3 text-left" data-testid="station-detail-popover">
                  <div className="flex items-start justify-between gap-2 border-b border-[#E3D5BC] pb-2 castle:border-[#3D3155] wuxia:border-[#D4CBB8] xianxia:border-[#D8B872]/35">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded bg-[#EFE4CF] px-2 py-0.5 font-bold text-[#6E481A] castle:bg-[#2F234A] castle:text-[#E8C984] wuxia:bg-[#E7E0D0] wuxia:text-[#2D4D45] xianxia:bg-[#1C3A4A] xianxia:text-[#F2C96B] ${popoverBadgeTextClass}`}
                        >
                          <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{typeMeta.label}</span>
                        </span>
                        <span
                          className={`text-[#6D5C4B] castle:text-[#B4A7C9] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6] ${popoverLabelTextClass}`}
                        >
                          {activeDetail.countyName}
                        </span>
                      </div>
                      <h3
                        className={`mt-0.5 font-serif font-bold text-[#2C2017] castle:text-[#F6E2B3] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6] ${popoverTitleTextClass}`}
                      >
                        {activeDetail.stationName}監測站
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailState(null);
                      }}
                      data-testid="map-detail-popover-close"
                      aria-label="關閉詳情氣泡卡"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D4C3A6] bg-[#FFFBF2] text-[#5C4936] hover:bg-[#EFE4CF] castle:border-[#4F406B] castle:bg-[#221A36] castle:text-[#D5C9E2] castle:hover:bg-[#31254D] wuxia:border-[#C5BBA8] wuxia:bg-[#F3EEE3] wuxia:text-[#4A5357] wuxia:hover:bg-[#E9E1D2] xianxia:border-[#D8B872]/50 xianxia:bg-[#183141] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#214254]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DFCEB2] bg-[#F5ECDC] px-2.5 py-2 castle:border-[#4A3C63] castle:bg-[#221A36] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] xianxia:border-[#47B89B]/40 xianxia:bg-[#183040] ${popoverLabelTextClass}`}
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#5A4634] castle:text-[#CFC3E2] wuxia:text-[#3A4347] xianxia:text-[#B9D3D6]">
                      <Compass className="h-4 w-4 text-[#3B6253] castle:text-[#5FD9A6] wuxia:text-[#4D7A6E] xianxia:text-[#47B89B]" aria-hidden="true" />
                      <span>測站風向風速</span>
                    </span>
                    <span
                      className={`font-mono font-bold text-[#2C2017] tabular-nums castle:text-[#F6E2B3] wuxia:text-[#1F2426] xianxia:text-[#F2C96B] ${popoverValueTextClass}`}
                    >
                      {formatWindDirection(stReading)}・{formatWindSpeed(stReading)}
                    </span>
                  </div>

                  <div className={`grid gap-2 font-mono tabular-nums ${popoverGridColsClass}`}>
                    {POLLUTANT_LIST.map((cfg) => {
                      const val = readMetric(stReading, cfg.key);
                      const swatch = getPollutantColor(cfg.key, val, palette, worldTheme);
                      return (
                        <div
                          key={cfg.key}
                          className="flex items-center justify-between gap-1.5 rounded-lg border border-[#E2D4BC] bg-[#FFFBF2] px-2.5 py-2 castle:border-[#3E3257] castle:bg-[#1E1730] wuxia:border-[#D4CBB8] wuxia:bg-[#FAF6EE] xianxia:border-[#D8B872]/35 xianxia:bg-[#152936]"
                        >
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold text-[#4F3D2D] castle:text-[#D5C9E2] wuxia:text-[#3A4347] xianxia:text-[#B9D3D6] ${popoverLabelTextClass}`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: swatch }}
                              aria-hidden="true"
                            />
                            {cfg.shortLabel}
                          </span>
                          <span
                            data-testid={`station-metric-${cfg.key}`}
                            className={`font-bold text-[#2C2017] castle:text-[#F6E2B3] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6] ${popoverValueTextClass}`}
                          >
                            {formatPollutantValue(cfg.key, val)}
                            {cfg.unit ? (
                              <span
                                className={`ml-0.5 font-normal text-[#7A6855] castle:text-[#A99CBE] wuxia:text-[#5A6367] xianxia:text-[#B9D3D6] ${popoverUnitTextClass}`}
                              >
                                {cfg.unit}
                              </span>
                            ) : null}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()
          ) : (
            (() => {
              const loadPct =
                snapshot.plantLoads?.[activeDetail.plantId] ?? activeDetail.defaultLoadPct;
              const countyReading = snapshot.counties[activeDetail.countyName];
              const plantWind = readWindDirection(countyReading);
              const windFrom = formatWindDirection(countyReading);
              const downwindTo =
                plantWind === null ? null : formatWindCompass((plantWind + 180) % 360);
              const wsText = formatWindSpeed(countyReading);
              return (
                <div className="space-y-3 text-left" data-testid="plant-detail-popover">
                  <div className="flex items-start justify-between gap-2 border-b border-[#E3D5BC] pb-2 castle:border-[#3D3155] wuxia:border-[#D4CBB8] xianxia:border-[#D8B872]/35">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded bg-[#EFE4CF] px-2 py-0.5 font-bold text-[#8A3B17] castle:bg-[#3A2034] castle:text-[#FF9EAA] wuxia:bg-[#F5E4E1] wuxia:text-[#962D22] xianxia:bg-[#3B2632] xianxia:text-[#F2C96B] ${popoverBadgeTextClass}`}
                        >
                          <Factory className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {activeDetail.fuel === '燃煤'
                              ? '燃煤火力機組'
                              : activeDetail.fuel === '煤氣混燒'
                                ? '煤氣混燒機組'
                                : '燃氣複循環機組'}
                          </span>
                        </span>
                        <span
                          className={`text-[#6D5C4B] castle:text-[#B4A7C9] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6] ${popoverLabelTextClass}`}
                        >
                          {activeDetail.countyName}
                        </span>
                      </div>
                      <h3
                        className={`mt-0.5 font-serif font-bold text-[#2C2017] castle:text-[#F6E2B3] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6] ${popoverTitleTextClass}`}
                      >
                        {activeDetail.plantName}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailState(null);
                      }}
                      data-testid="map-detail-popover-close"
                      aria-label="關閉詳情氣泡卡"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D4C3A6] bg-[#FFFBF2] text-[#5C4936] hover:bg-[#EFE4CF] castle:border-[#4F406B] castle:bg-[#221A36] castle:text-[#D5C9E2] castle:hover:bg-[#31254D] wuxia:border-[#C5BBA8] wuxia:bg-[#F3EEE3] wuxia:text-[#4A5357] wuxia:hover:bg-[#E9E1D2] xianxia:border-[#D8B872]/50 xianxia:bg-[#183141] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#214254]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className={`grid gap-2 font-mono tabular-nums ${popoverGridColsClass}`}>
                    <div className="rounded-lg border border-[#E2D4BC] bg-[#FFFBF2] px-2.5 py-2 castle:border-[#3E3257] castle:bg-[#1E1730] wuxia:border-[#D4CBB8] wuxia:bg-[#FAF6EE] xianxia:border-[#D8B872]/35 xianxia:bg-[#152936]">
                      <div
                        className={`font-sans text-[#6D5C4B] castle:text-[#B4A7C9] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6] ${popoverLabelTextClass}`}
                      >
                        總裝置容量
                      </div>
                      <div
                        className={`mt-0.5 font-bold text-[#2C2017] castle:text-[#F6E2B3] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6] ${popoverValueTextClass}`}
                      >
                        {activeDetail.capacityMW.toLocaleString()}{' '}
                        <span className={`font-normal ${popoverUnitTextClass}`}>MW</span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E2D4BC] bg-[#FFFBF2] px-2.5 py-2 castle:border-[#3E3257] castle:bg-[#1E1730] wuxia:border-[#D4CBB8] wuxia:bg-[#FAF6EE] xianxia:border-[#D8B872]/35 xianxia:bg-[#152936]">
                      <div
                        className={`font-sans text-[#6D5C4B] castle:text-[#B4A7C9] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6] ${popoverLabelTextClass}`}
                      >
                        即時運轉負載
                      </div>
                      <div
                        className={`mt-0.5 font-bold text-[#9A3412] castle:text-[#FF9EAA] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B] ${popoverValueTextClass}`}
                      >
                        {loadPct}%
                      </div>
                    </div>
                  </div>

                  <p
                    className={`rounded-lg border border-[#DFCEB2] bg-[#F5ECDC] px-3 py-2 leading-relaxed text-[#3B2B1E] castle:border-[#4A3C63] castle:bg-[#221A36] castle:text-[#E5DCF2] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] xianxia:border-[#47B89B]/40 xianxia:bg-[#183040] xianxia:text-[#EFF6F6] ${popoverLabelTextClass}`}
                  >
                    目前風況：
                    <strong>
                      {windFrom} {wsText}
                    </strong>
                    {downwindTo === null ? (
                      '，無法判斷煙流方向。'
                    ) : (
                      <>
                        ，煙流往<strong>{downwindTo}下風側</strong>擴散。
                      </>
                    )}
                  </p>

                  <Link
                    href="/power"
                    onClick={(e) => e.stopPropagation()}
                    data-testid="map-popover-power-link"
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#B07A33] bg-[#352418] px-3 py-2.5 font-semibold text-[#FCEAC6] transition-colors hover:bg-[#493221] castle:border-[#C9A66B]/85 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#4B3470] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#343C3F] xianxia:border-[#D8B872]/80 xianxia:bg-[#47B89B] xianxia:text-[#0F1D28] xianxia:hover:bg-[#5AC8AC] ${popoverLabelTextClass}`}
                  >
                    <span>前往《島嶼電流》檢視電廠發電</span>
                    <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                </div>
              );
            })()
          )}
        </div>
      ) : null}

      {/* 地圖底部浮動摘要條（Map Bottom HUD）：放大任一縣市時不擋主角，手機免滑動即看關鍵健康數據 */}
      {interactive && normalizedFocus && !hideBottomHud && focusedHudSummary ? (
        <div
          data-testid={`map-bottom-hud-${mapId}`}
          onClick={(e) => e.stopPropagation()}
          className={`absolute inset-x-2.5 bottom-2.5 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C6A264]/90 bg-[#FBF6EA]/96 px-3 py-2.5 text-[#2C2017] shadow-[0_6px_18px_rgba(24,14,6,0.28)] backdrop-blur-sm castle:border-[#B89962]/85 castle:bg-[#171226]/96 castle:text-[#F0E8D8] castle:shadow-[0_8px_22px_rgba(0,0,0,0.72)] storybook:border-[#8FA996] storybook:bg-[#FAF5EB]/97 storybook:text-[#3D2E25] storybook:shadow-[0_6px_16px_rgba(78,62,50,0.18)] wuxia:border-[#B83B2E]/55 wuxia:bg-[#F7F3EA]/97 wuxia:text-[#1F2426] wuxia:shadow-[0_6px_16px_rgba(31,36,38,0.16)] xianxia:border-[#D8B872]/70 xianxia:bg-[#132634]/97 xianxia:text-[#EFF6F6] xianxia:shadow-[0_8px_22px_rgba(5,12,18,0.72)] ${popoverLabelTextClass}`}
        >
          <div className="min-w-0 flex-1 leading-snug text-left">
            <strong
              className={`font-serif font-bold text-[#2C2017] castle:text-[#F6E2B3] storybook:text-[#2A4D38] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B] ${popoverValueTextClass}`}
            >
              {normalizedFocus}
            </strong>
            <span className="mx-1 text-[#A48B68] castle:text-[#6D5B8A] storybook:text-[#9AB0A1] wuxia:text-[#8D989C] xianxia:text-[#47B89B]">｜</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatHealthHudText(focusedHudSummary)}
            </span>
          </div>
          {onScrollToDetails ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onScrollToDetails();
              }}
              data-testid={`map-hud-details-btn-${mapId}`}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#352418] px-3 py-1.5 font-semibold text-[#FCEAC6] transition-colors hover:bg-[#4B3423] castle:border castle:border-[#C9A66B]/75 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#4A3270] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:hover:bg-[#3D5746] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#343C3F] xianxia:border xianxia:border-[#D8B872]/75 xianxia:bg-[#47B89B] xianxia:text-[#0F1D28] xianxia:hover:bg-[#5AC8AC] ${popoverBadgeTextClass}`}
            >
              <span>詳細建議</span>
              <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      {!isZoomed && interactive && !compact ? (
        <div
          className={`pointer-events-none absolute bottom-3 left-3 rounded border border-[#D4C4A8] bg-[#FBF6EA]/94 px-2.5 py-1 text-[#5B4938] castle:border-[#8C7046] castle:bg-[#161221]/94 castle:text-[#D5CBE4] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB]/96 storybook:text-[#4E3D31] wuxia:border-[#C5BBA8] wuxia:bg-[#F7F3EA]/96 wuxia:text-[#4A5357] xianxia:border-[#D8B872]/55 xianxia:bg-[#132634]/95 xianxia:text-[#EFF6F6] ${popoverLabelTextClass}`}
        >
          {hintText ?? '點選縣市或離島可放大檢視'}
        </div>
      ) : null}
    </div>
  );
}
