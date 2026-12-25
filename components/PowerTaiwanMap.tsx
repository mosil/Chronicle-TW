'use client';

import React, { useMemo } from 'react';
import { getTaiwanMapGeometry, MAP_HEIGHT, MAP_WIDTH } from '@/lib/map-geometry';
import {
  computeEffectiveSvgFontSize,
  estimateSvgPillMetrics,
} from '@/lib/map-label-layout';
import { useFontScale } from '@/hooks/useFontScale';
import {
  getCountyRenewableColor,
  getFacilityDynamicState,
  POWER_ENERGY_META,
  type CountyRenewableRecord,
  type PowerEnergyCategory,
  type PowerFacility,
  type PowerHourlyRecord,
} from '@/lib/power';
import {
  StorybookCornerFoliage,
  StorybookDistantClouds,
  StorybookMapDefs,
  StorybookPowerFacilityIcon,
} from '@/components/StorybookIllustrations';
import {
  WuxiaCornerSeal,
  WuxiaInkMistClouds,
  WuxiaMapDefs,
  WuxiaMountainMistBands,
  WuxiaPowerFacilityIcon,
  WuxiaScrollCornerFretwork,
} from '@/components/WuxiaIllustrations';
import {
  XianxiaBaguaStampFrame,
  XianxiaCelestialClouds,
  XianxiaCornerEmblem,
  XianxiaImmortalPeaks,
  XianxiaMapDefs,
  XianxiaPowerFacilityIcon,
} from '@/components/XianxiaIllustrations';
import type { WorldThemeId } from '@/lib/types';

export interface PowerTaiwanMapProps {
  mapId: string;
  mode: 'live' | 'history';
  worldTheme: WorldThemeId;
  facilities?: PowerFacility[];
  hourRecord?: PowerHourlyRecord | null;
  facilityBaselineMW?: Partial<Record<PowerEnergyCategory, number>>;
  countyRenewables?: Record<string, CountyRenewableRecord>;
  showRenewableChoropleth?: boolean;
  yearLabel?: string;
  selectedFacilityId?: string | null;
  hoveredFacilityId?: string | null;
  selectedCounty?: string | null;
  hoveredCounty?: string | null;
  activeCategories?: Set<PowerEnergyCategory>;
  onSelectFacility?: (facility: PowerFacility) => void;
  onHoverFacility?: (facilityId: string | null) => void;
  onSelectCounty?: (countyName: string) => void;
  onHoverCounty?: (countyName: string | null) => void;
  interactive?: boolean;
  badgeText?: string;
  badgePosition?: 'left' | 'right';
  hideFooterNote?: boolean;
  mapAriaLabel?: string;
}

const SEA_WAVES: Array<{ x: number; y: number; scale: number }> = [
  { x: 162, y: 186, scale: 0.9 },
  { x: 136, y: 404, scale: 1.0 },
  { x: 158, y: 560, scale: 0.9 },
  { x: 500, y: 128, scale: 0.85 },
  { x: 536, y: 344, scale: 0.96 },
  { x: 472, y: 562, scale: 0.88 },
];

export default function PowerTaiwanMap({
  mapId,
  mode,
  worldTheme,
  facilities = [],
  hourRecord = null,
  facilityBaselineMW,
  countyRenewables = {},
  showRenewableChoropleth = false,
  yearLabel,
  selectedFacilityId = null,
  hoveredFacilityId = null,
  selectedCounty = null,
  hoveredCounty = null,
  activeCategories,
  onSelectFacility,
  onHoverFacility,
  onSelectCounty,
  onHoverCounty,
  interactive = true,
  badgeText,
  badgePosition = 'left',
  hideFooterNote = false,
  mapAriaLabel = '臺灣電力結構與能源設施立體紙雕地圖',
}: PowerTaiwanMapProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const { fontScale } = useFontScale();
  const geometry = useMemo(() => getTaiwanMapGeometry(), []);

  const visibleFacilities = useMemo(() => {
    if (mode !== 'live') return [];
    return facilities
      .filter((f) => (!activeCategories ? true : activeCategories.has(f.category)))
      .map((f) => {
        const pt = geometry.projectPoint(f.lon, f.lat, f.county);
        if (!pt) return null;
        const [x, y] = pt;
        const dynamic = getFacilityDynamicState(f, hourRecord, facilityBaselineMW);
        return { facility: f, x, y, dynamic };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [mode, facilities, activeCategories, geometry, hourRecord, facilityBaselineMW]);

  // 歷史模式時，呈現重點縣市再生能源樞紐光點
  const historyHighlights = useMemo(() => {
    if (mode !== 'history') return [];
    return geometry.counties
      .map((c) => {
        const rec = countyRenewables[c.name];
        if (!rec || rec.totalMW < 350) return null;
        return {
          county: c.name,
          cx: c.centroid[0],
          cy: c.centroid[1],
          rec,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [mode, geometry.counties, countyRenewables]);

  const seaBg = isCastle
    ? `url(#${mapId}-sea-castle)`
    : isStorybook
      ? `url(#${mapId}-sb-sea)`
      : isWuxia
        ? `url(#${mapId}-wx-paper)`
        : isXianxia
          ? `url(#${mapId}-xx-sky)`
          : `url(#${mapId}-sea-paper)`;
  const borderInk = isCastle
    ? '#8F7A9E'
    : isStorybook
      ? '#7A5C48'
      : isWuxia
        ? '#4A5357'
        : isXianxia
          ? '#D8B872'
          : '#8C7559';
  const baseLandFill = isCastle
    ? '#26203B'
    : isStorybook
      ? '#EFE8D8'
      : isWuxia
        ? `url(#${mapId}-wx-pwr-land)`
        : isXianxia
          ? '#1A3845'
          : '#EFE5D1';

  const renewableDotFontSize = computeEffectiveSvgFontSize(9, fontScale, {
    maxSize: 16,
  });
  const facilityPillFontSize = computeEffectiveSvgFontSize(11.5, fontScale, {
    maxSize: 20,
  });
  const footerNoteFontSize = computeEffectiveSvgFontSize(11, fontScale, {
    maxSize: 17,
  });
  const seaLabelFontSize = computeEffectiveSvgFontSize(11, fontScale, {
    maxSize: 17,
  });
  const stampLabelFontSize = computeEffectiveSvgFontSize(11.5, fontScale, {
    maxSize: 16.5,
  });

  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl desk-map-sheet select-none"
      data-testid={`power-map-container-${mapId}`}
      data-font-scale={fontScale}
    >
      {badgeText || yearLabel ? (
        <div
          className={`flex min-h-[2.625rem] flex-wrap items-center gap-2 border-b px-3 py-1.5 ${
            badgeText && yearLabel
              ? 'justify-between'
              : badgePosition === 'right'
                ? 'justify-end'
                : 'justify-start'
          } ${
            isCastle
              ? 'border-[#3E3159] bg-[#140F22]/96'
              : isStorybook
                ? 'border-[#D5C7B2] bg-[#FAF5EB]/96'
                : isWuxia
                  ? 'border-[#C8BFA9] bg-[#F3EEE3]/96'
                  : isXianxia
                    ? 'border-[#D8B872]/35 bg-[#122431]/96'
                    : 'border-[#D9C8AA] bg-[#F4EAD6]/96'
          }`}
        >
          {badgePosition === 'right' ? (
            <>
              {yearLabel ? (
                <div
                  className={`rounded-md border px-2.5 py-0.5 font-mono text-[0.8125rem] font-bold whitespace-nowrap ${
                    isCastle
                      ? 'border-[#5D4C7A] bg-[#1D1631] text-[#84E6BD]'
                      : isStorybook
                        ? 'border-[#A7BBA9] bg-[#EEF4EF] text-[#2F4F3B]'
                        : isWuxia
                          ? 'border-[#4D7A6E]/65 bg-[#E6EFEA] text-[#1F473E]'
                          : isXianxia
                            ? 'border-[#47B89B]/60 bg-[#152B39] text-[#47B89B]'
                            : 'border-[#C5B191] bg-[#FFFBF2] text-[#2C5E49]'
                  }`}
                >
                  {yearLabel}
                </div>
              ) : null}
              {badgeText ? (
                <div
                  className={`rounded-md border px-2.5 py-0.5 text-[0.8125rem] font-bold tracking-wide whitespace-nowrap ${
                    isCastle
                      ? 'border-[#C9A66B]/65 bg-[#1B142E] text-[#F5E1B0]'
                      : isStorybook
                        ? 'border-[#CBBBA3] bg-[#FDF9F0] text-[#3D2E25]'
                        : isWuxia
                          ? 'border-[#B83B2E]/55 bg-[#F8F4EB] text-[#1F2426]'
                          : isXianxia
                            ? 'border-[#D8B872]/60 bg-[#152B39] text-[#F2C96B]'
                            : 'border-[#B89763]/70 bg-[#FFFBF2] text-[#3B2A1A]'
                  }`}
                >
                  {badgeText}
                </div>
              ) : null}
            </>
          ) : (
            <>
              {badgeText ? (
                <div
                  className={`rounded-md border px-2.5 py-0.5 text-[0.8125rem] font-bold tracking-wide whitespace-nowrap ${
                    isCastle
                      ? 'border-[#C9A66B]/65 bg-[#1B142E] text-[#F5E1B0]'
                      : isStorybook
                        ? 'border-[#CBBBA3] bg-[#FDF9F0] text-[#3D2E25]'
                        : isWuxia
                          ? 'border-[#B83B2E]/55 bg-[#F8F4EB] text-[#1F2426]'
                          : isXianxia
                            ? 'border-[#D8B872]/60 bg-[#152B39] text-[#F2C96B]'
                            : 'border-[#B89763]/70 bg-[#FFFBF2] text-[#3B2A1A]'
                  }`}
                >
                  {badgeText}
                </div>
              ) : null}
              {yearLabel ? (
                <div
                  className={`rounded-md border px-2.5 py-0.5 font-mono text-[0.8125rem] font-bold whitespace-nowrap ${
                    isCastle
                      ? 'border-[#5D4C7A] bg-[#1D1631] text-[#84E6BD]'
                      : isStorybook
                        ? 'border-[#A7BBA9] bg-[#EEF4EF] text-[#2F4F3B]'
                        : isWuxia
                          ? 'border-[#4D7A6E]/65 bg-[#E6EFEA] text-[#1F473E]'
                          : isXianxia
                            ? 'border-[#47B89B]/60 bg-[#152B39] text-[#47B89B]'
                            : 'border-[#C5B191] bg-[#FFFBF2] text-[#2C5E49]'
                  }`}
                >
                  {yearLabel}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="img"
        aria-label={mapAriaLabel}
        className="block h-auto w-full"
      >
        <defs>
          {/* 暖光紙雕海面 */}
          <radialGradient id={`${mapId}-sea-paper`} cx="45%" cy="35%" r="78%">
            <stop offset="0%" stopColor="#F5EDDC" />
            <stop offset="56%" stopColor="#E9DEC8" />
            <stop offset="100%" stopColor="#D9CBB0" />
          </radialGradient>

          {/* 惡靈風暗月海面 */}
          <radialGradient id={`${mapId}-sea-castle`} cx="42%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#1D1730" />
            <stop offset="60%" stopColor="#130F21" />
            <stop offset="100%" stopColor="#0B0814" />
          </radialGradient>

          {/* 紙雕浮雕投影 */}
          <filter id={`${mapId}-paper-lift`} x="-10%" y="-10%" width="124%" height="124%">
            <feDropShadow
              dx="3"
              dy="5"
              stdDeviation="3.2"
              floodColor={isCastle ? '#04020A' : '#533B22'}
              floodOpacity={isCastle ? '0.68' : '0.32'}
            />
          </filter>

          {/* 太陽光電柔光漸層（免高斯模糊濾鏡，渲染零卡頓） */}
          <radialGradient id={`${mapId}-solar-halo`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isCastle ? '#FEF08A' : '#F6B93B'} stopOpacity="0.85" />
            <stop offset="55%" stopColor={isCastle ? '#FACC15' : '#E5A931'} stopOpacity="0.32" />
            <stop offset="100%" stopColor={isCastle ? '#FACC15' : '#E5A931'} stopOpacity="0" />
          </radialGradient>

          {/* 中央山脈層疊色 */}
          <linearGradient id={`${mapId}-ridge`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isCastle ? '#382E58' : '#D2C2A3'} stopOpacity="0.45" />
            <stop offset="100%" stopColor={isCastle ? '#1B1530' : '#A9926E'} stopOpacity="0.22" />
          </linearGradient>

          {isStorybook ? <StorybookMapDefs mapId={mapId} /> : null}
          {isWuxia ? <WuxiaMapDefs mapId={mapId} /> : null}
          {isXianxia ? <XianxiaMapDefs mapId={mapId} /> : null}
        </defs>

        {/* 1. 畫紙底圖與雕版海波 */}
        <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill={seaBg} />
        {isStorybook ? (
          <>
            <rect
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              fill={`url(#${mapId}-sb-paper-grain)`}
              pointerEvents="none"
            />
            <StorybookDistantClouds />
          </>
        ) : null}
        {isWuxia ? (
          <>
            <rect
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              fill={`url(#${mapId}-wx-song-waves)`}
              pointerEvents="none"
            />
            <rect
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              fill={`url(#${mapId}-wx-paper-grain)`}
              pointerEvents="none"
            />
            <rect
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              fill={`url(#${mapId}-wx-edge-wash)`}
              pointerEvents="none"
            />
            <WuxiaInkMistClouds />
          </>
        ) : null}
        {isXianxia ? (
          <>
            <rect
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              fill={`url(#${mapId}-xx-constellation)`}
              pointerEvents="none"
            />
            <XianxiaCelestialClouds />
          </>
        ) : null}
        <rect
          x="10"
          y="10"
          width={MAP_WIDTH - 20}
          height={MAP_HEIGHT - 20}
          rx={isWuxia ? '1' : '12'}
          fill="none"
          stroke={
            isCastle
              ? '#4E3F6B'
              : isStorybook
                ? '#9DB4BF'
                : isWuxia
                  ? '#2A3033'
                  : isXianxia
                    ? '#D8B872'
                    : '#C6B394'
          }
          strokeWidth={isWuxia ? '1.5' : isXianxia ? '1.1' : '1.2'}
          strokeDasharray={isWuxia ? undefined : isXianxia ? '8 4' : '6 4'}
          opacity={isWuxia ? '0.82' : isXianxia ? '0.45' : '0.7'}
        />
        {isWuxia ? (
          <>
            <rect
              x="14"
              y="14"
              width={MAP_WIDTH - 28}
              height={MAP_HEIGHT - 28}
              rx="0.5"
              fill="none"
              stroke="#6E7470"
              strokeWidth="0.7"
              opacity="0.65"
            />
            <WuxiaScrollCornerFretwork mapWidth={MAP_WIDTH} mapHeight={MAP_HEIGHT} />
          </>
        ) : null}

        {/* 海域方位羅盤與海峽標註 */}
        <g opacity={isCastle ? '0.42' : isStorybook ? '0.62' : isWuxia ? '0.54' : isXianxia ? '0.58' : '0.52'}>
          {SEA_WAVES.map((w, idx) => (
            <path
              key={idx}
              d={`M ${w.x - 16 * w.scale} ${w.y} Q ${w.x - 8 * w.scale} ${w.y - 4 * w.scale} ${w.x} ${w.y} T ${w.x + 16 * w.scale} ${w.y}`}
              fill="none"
              stroke={
                isCastle
                  ? '#6E5B94'
                  : isStorybook
                    ? '#8CA8B8'
                    : isWuxia
                      ? '#8D989C'
                      : isXianxia
                        ? '#47B89B'
                        : '#A59277'
              }
              strokeWidth="1.15"
              strokeLinecap="round"
            />
          ))}
          <text
            x="106"
            y="314"
            fill={
              isCastle
                ? '#9685B8'
                : isStorybook
                  ? '#5B707C'
                  : isWuxia
                    ? '#4A5357'
                    : isXianxia
                      ? '#B9D3D6'
                      : '#7D684E'
            }
            fontSize={seaLabelFontSize}
            fontFamily={isWuxia ? 'var(--font-wuxia-kai)' : 'var(--font-serif)'}
            letterSpacing="4"
          >
            臺灣海峽
          </text>
          <text
            x="484"
            y="436"
            fill={
              isCastle
                ? '#9685B8'
                : isStorybook
                  ? '#5B707C'
                  : isWuxia
                    ? '#4A5357'
                    : isXianxia
                      ? '#B9D3D6'
                      : '#7D684E'
            }
            fontSize={seaLabelFontSize}
            fontFamily={isWuxia ? 'var(--font-wuxia-kai)' : 'var(--font-serif)'}
            letterSpacing="4"
          >
            太平洋
          </text>
        </g>

        {/* 2. 離島郵票框（水墨江湖改採古典硃砂方印框、仙俠御劍改採海外三仙島八卦玉框） */}
        <g>
          {geometry.stamps.map((stamp) => {
            const isActive =
              selectedCounty === stamp.countyName || hoveredCounty === stamp.countyName;
            return (
              <g key={stamp.countyId}>
                {isXianxia ? (
                  <XianxiaBaguaStampFrame
                    x={stamp.x}
                    y={stamp.y}
                    width={stamp.width}
                    height={stamp.height}
                    isSelected={selectedCounty === stamp.countyName}
                    isHovered={hoveredCounty === stamp.countyName}
                  />
                ) : isWuxia ? (
                  <>
                    <rect
                      x={stamp.x}
                      y={stamp.y}
                      width={stamp.width}
                      height={stamp.height}
                      rx="2"
                      fill="#F6F2E8"
                      stroke="#B83B2E"
                      strokeWidth={isActive ? '2.2' : '1.45'}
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
                      strokeOpacity="0.62"
                    />
                  </>
                ) : (
                  <path
                    d={stamp.outerStampPath}
                    fill={isCastle ? '#1A142B' : isStorybook ? '#FAF5EB' : '#F8F1E1'}
                    stroke={
                      isActive
                        ? isCastle
                          ? '#F5D07E'
                          : isStorybook
                            ? '#E06B53'
                            : '#B46924'
                        : isCastle
                          ? '#564575'
                          : isStorybook
                            ? '#B7A790'
                            : '#C4AF8E'
                    }
                    strokeWidth={isActive ? '2' : '1.2'}
                  />
                )}
                <text
                  x={stamp.x + 10}
                  y={stamp.y + 17}
                  fill={
                    isCastle
                      ? '#D9C9B0'
                      : isStorybook
                        ? '#5B483D'
                        : isWuxia
                          ? '#B83B2E'
                          : isXianxia
                            ? '#F2C96B'
                            : '#6A5640'
                  }
                  fontSize={stampLabelFontSize}
                  fontWeight="700"
                  fontFamily={isWuxia ? 'var(--font-wuxia-kai)' : 'var(--font-serif)'}
                >
                  {stamp.countyName}
                </text>
              </g>
            );
          })}
        </g>

        {/* 3. 本島雙層厚紙板厚度剪影（繪本、水墨與仙俠模式改採柔和單層暈影，零重濾鏡） */}
        {geometry.mainIslandSilhouette ? (
          isStorybook || isWuxia || isXianxia ? (
            <path
              d={geometry.mainIslandSilhouette}
              transform="translate(3 5)"
              fill={
                isWuxia
                  ? 'rgba(31, 36, 38, 0.13)'
                  : isXianxia
                    ? 'rgba(6, 14, 21, 0.56)'
                    : 'rgba(78, 62, 50, 0.16)'
              }
            />
          ) : (
            <g>
              <path
                d={geometry.mainIslandSilhouette}
                transform="translate(5 8)"
                fill={isCastle ? '#080510' : '#B7A283'}
                opacity={isCastle ? '0.7' : '0.48'}
              />
              <path
                d={geometry.mainIslandSilhouette}
                transform="translate(2.5 4)"
                fill={isCastle ? '#181129' : '#D2C0A3'}
                opacity={isCastle ? '0.85' : '0.78'}
              />
            </g>
          )
        ) : null}

        {/* 4. 22 縣市紙雕向量圖層（繪本、水墨與仙俠模式零逐路徑濾鏡，確保行動端 60fps 零閃爍） */}
        <g filter={isStorybook || isWuxia || isXianxia ? undefined : `url(#${mapId}-paper-lift)`}>
          {geometry.counties.map((county) => {
            const rec = countyRenewables[county.name];
            const useChoropleth = mode === 'history' || showRenewableChoropleth;
            const fillColor =
              useChoropleth && rec
                ? getCountyRenewableColor(rec.totalMW, worldTheme)
                : baseLandFill;
            const isSelected = selectedCounty === county.name;
            const isHovered = hoveredCounty === county.name;

            return (
              <g
                key={county.name}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label={
                  rec
                    ? `${county.name}，再生能源裝置容量 ${rec.totalMW.toLocaleString()} MW`
                    : county.name
                }
                className={interactive ? 'cursor-pointer outline-none' : undefined}
                onMouseEnter={interactive ? () => onHoverCounty?.(county.name) : undefined}
                onMouseLeave={interactive ? () => onHoverCounty?.(null) : undefined}
                onClick={interactive ? () => onSelectCounty?.(county.name) : undefined}
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectCounty?.(county.name);
                        }
                      }
                    : undefined
                }
              >
                <path
                  d={county.fillPath}
                  fill={fillColor}
                  stroke={
                    isSelected || isHovered
                      ? isCastle
                        ? '#FACC15'
                        : isStorybook
                          ? '#E06B53'
                          : isWuxia
                            ? '#B83B2E'
                            : isXianxia
                              ? '#F2C96B'
                              : '#9A4D16'
                      : isStorybook
                        ? '#FDF9F0'
                        : isWuxia
                          ? '#F6F2E8'
                          : isXianxia
                            ? '#D8B872'
                            : borderInk
                  }
                  strokeWidth={
                    isSelected
                      ? 2.2
                      : isHovered
                        ? 1.8
                        : isStorybook
                          ? 1.1
                          : isWuxia
                            ? 0.95
                            : isXianxia
                              ? 0.85
                              : 0.9
                  }
                  strokeLinejoin="round"
                  opacity={isSelected || isHovered ? 1 : 0.96}
                />
                {isWuxia && useChoropleth ? (
                  <path
                    d={county.fillPath}
                    fill={`url(#${mapId}-wx-wash)`}
                    fillOpacity="0.72"
                    pointerEvents="none"
                  />
                ) : null}
                {county.roughStrokePaths.slice(0, 1).map((strokeItem, idx) => (
                  <path
                    key={idx}
                    d={strokeItem.d}
                    fill="none"
                    stroke={
                      isCastle
                        ? '#A894C4'
                        : isStorybook
                          ? '#7A5C48'
                          : isWuxia
                            ? '#1E2326'
                            : isXianxia
                              ? '#47B89B'
                              : '#705A40'
                    }
                    strokeWidth={strokeItem.strokeWidth * (isStorybook ? 0.52 : isWuxia ? 0.82 : isXianxia ? 0.55 : 0.65)}
                    opacity={isCastle ? '0.35' : isStorybook ? '0.34' : isWuxia ? '0.72' : isXianxia ? '0.3' : '0.45'}
                    pointerEvents="none"
                  />
                ))}
              </g>
            );
          })}
        </g>

        {/* 5. 中央山脈立體紙層（水墨為青綠潑墨疊嶂、仙俠為碧玉浮空仙山與金簷瓊樓） */}
        <g pointerEvents="none">
          {geometry.mountainLayers.map((layer) => (
            <path
              key={layer.level}
              d={layer.path}
              fill={
                isStorybook
                  ? `url(#${mapId}-sb-ridge)`
                  : isWuxia
                    ? layer.level >= 2
                      ? `url(#${mapId}-wx-ridge-deep)`
                      : `url(#${mapId}-wx-ridge)`
                    : isXianxia
                      ? layer.level >= 2
                        ? `url(#${mapId}-xx-ridge)`
                        : `url(#${mapId}-xx-ridge-deep)`
                      : `url(#${mapId}-ridge)`
              }
              stroke={
                isCastle
                  ? '#65558C'
                  : isStorybook
                    ? '#6F8E78'
                    : isWuxia
                      ? '#2F4944'
                      : isXianxia
                        ? '#47B89B'
                        : '#A9926E'
              }
              strokeWidth={isWuxia || isXianxia ? '0.85' : '0.7'}
              opacity={showRenewableChoropleth || mode === 'history' ? 0.35 : isWuxia || isXianxia ? 0.72 : 0.65}
            />
          ))}
          {isWuxia && !showRenewableChoropleth && mode !== 'history' ? (
            <WuxiaMountainMistBands mapId={mapId} />
          ) : null}
          {isXianxia && !showRenewableChoropleth && mode !== 'history' ? (
            <XianxiaImmortalPeaks mapId={mapId} />
          ) : null}
        </g>

        {/* 6. 歷史對比模式：縣市綠電規模徽章 */}
        {mode === 'history' ? (
          <g pointerEvents="none">
            {historyHighlights.map((item) => {
              const radius = Math.min(18, Math.max(5.5, Math.sqrt(item.rec.totalMW) * 0.23));
              const isWindDom = item.rec.dominantSource === '風力';
              const isHydroDom = item.rec.dominantSource === '水力';
              const dotFill = isWindDom
                ? isCastle
                  ? '#34D399'
                  : isStorybook
                    ? '#5B9880'
                    : isWuxia
                      ? '#4D7A6E'
                      : isXianxia
                        ? '#47B89B'
                        : '#2E7D6B'
                : isHydroDom
                  ? isCastle
                    ? '#60A5FA'
                    : isStorybook
                      ? '#6B9FC0'
                      : isWuxia
                        ? '#5B7B8C'
                        : isXianxia
                          ? '#64B6C9'
                          : '#4B86B4'
                  : isCastle
                    ? '#FACC15'
                    : isStorybook
                      ? '#E8B349'
                      : isWuxia
                        ? '#B58938'
                        : isXianxia
                          ? '#F2C96B'
                          : '#D69E2E';
              return (
                <g key={item.county} transform={`translate(${item.cx} ${item.cy})`}>
                  <circle
                    r={radius + 3}
                    fill={dotFill}
                    opacity={isCastle || isXianxia ? '0.24' : '0.18'}
                  />
                  <circle
                    r={radius}
                    fill={dotFill}
                    fillOpacity="0.88"
                    stroke={isCastle ? '#F8E9C8' : isXianxia ? '#0F1D28' : '#FDF9F0'}
                    strokeWidth="1.3"
                  />
                  {item.rec.totalMW >= 1500 ? (
                    <text
                      y="3"
                      textAnchor="middle"
                      fontSize={renewableDotFontSize}
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill={
                        isCastle
                          ? '#120C1F'
                          : isStorybook
                            ? '#3D2E25'
                            : isWuxia
                              ? '#F3EEE3'
                              : isXianxia
                                ? '#0F1D28'
                                : '#23170D'
                      }
                    >
                      {(item.rec.totalMW / 1000).toFixed(1)}G
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        ) : null}

        {/* 7. 即時電力模式：動態電力設施圖騰 */}
        {mode === 'live' ? (
          <g>
            {visibleFacilities.map(({ facility, x, y, dynamic }) => {
              const isSelected = selectedFacilityId === facility.id;
              const isHovered = hoveredFacilityId === facility.id;
              const meta = POWER_ENERGY_META[facility.category];
              const color = isCastle
                ? meta.castleColor
                : isStorybook
                  ? meta.storybookColor
                  : isWuxia
                    ? meta.wuxiaColor
                    : isXianxia
                      ? meta.xianxiaColor
                      : meta.papercraftColor;
              const scale = isSelected ? 1.24 : isHovered ? 1.14 : 1;

              return (
                <g
                  key={facility.id}
                  transform={`translate(${x} ${y}) scale(${scale})`}
                  role={interactive ? 'button' : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-label={`${facility.name}（${isCastle ? meta.castleLabel : isStorybook ? meta.storybookLabel : isWuxia ? meta.wuxiaLabel : isXianxia ? meta.xianxiaLabel : meta.label}），即時發電 ${dynamic.currentMW.toLocaleString()} MW，負載率 ${dynamic.loadPct}%`}
                  data-testid={`power-facility-${facility.id}`}
                  className={interactive ? 'cursor-pointer outline-none' : undefined}
                  onMouseEnter={interactive ? () => onHoverFacility?.(facility.id) : undefined}
                  onMouseLeave={interactive ? () => onHoverFacility?.(null) : undefined}
                  onClick={
                    interactive
                      ? (e) => {
                          e.stopPropagation();
                          onSelectFacility?.(facility);
                        }
                      : undefined
                  }
                  onKeyDown={
                    interactive
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            onSelectFacility?.(facility);
                          }
                        }
                      : undefined
                  }
                >
                  {/* 透明點擊緩衝區 */}
                  <circle r="15" fill="transparent" />

                  {/* 選取光環 */}
                  {isSelected || isHovered ? (
                    <circle
                      r="14"
                      fill="none"
                      stroke={
                        isCastle
                          ? '#FACC15'
                          : isStorybook
                            ? isSelected
                              ? '#E06B53'
                              : '#4E6B58'
                            : isWuxia
                              ? isSelected
                                ? '#B83B2E'
                                : '#4D7A6E'
                              : isXianxia
                                ? isSelected
                                  ? '#F2C96B'
                                  : '#47B89B'
                                : '#A45318'
                      }
                      strokeWidth={isSelected ? '2.2' : '1.4'}
                      strokeDasharray={isSelected ? undefined : '3 2'}
                    />
                  ) : null}

                  {isStorybook ? (
                    <StorybookPowerFacilityIcon
                      category={facility.category}
                      status={facility.status}
                      windSpinSeconds={dynamic.windSpinSeconds || 3.4}
                      solarGlowIntensity={dynamic.solarGlowIntensity}
                      pumpedMode={hourRecord?.pumpedMode}
                      sunHaloId={`${mapId}-sb-sun-halo`}
                      selected={isSelected}
                    />
                  ) : isWuxia ? (
                    <WuxiaPowerFacilityIcon
                      category={facility.category}
                      status={facility.status}
                      windSpinSeconds={dynamic.windSpinSeconds || 3.4}
                      solarGlowIntensity={dynamic.solarGlowIntensity}
                      pumpedMode={hourRecord?.pumpedMode}
                      sunWashId={`${mapId}-wx-sun-wash`}
                      selected={isSelected}
                    />
                  ) : isXianxia ? (
                    <XianxiaPowerFacilityIcon
                      category={facility.category}
                      status={facility.status}
                      windSpinSeconds={dynamic.windSpinSeconds || 3.4}
                      solarGlowIntensity={dynamic.solarGlowIntensity}
                      pumpedMode={hourRecord?.pumpedMode}
                      sunWashId={`${mapId}-xx-sun-wash`}
                      selected={isSelected}
                    />
                  ) : (
                    <>
                  {/* 風力發電機（葉片隨風電出力轉動） */}
                  {facility.category === 'wind' ? (
                    <g>
                      <circle
                        r="10"
                        fill={isCastle ? '#0F2B26' : '#EBF7F3'}
                        stroke={color}
                        strokeWidth="1.4"
                        opacity="0.92"
                      />
                      {/* 塔架 */}
                      <line
                        x1="0"
                        y1="-1"
                        x2="0"
                        y2="8"
                        stroke={isCastle ? '#D1FAE5' : '#1F5145'}
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                      {/* 旋轉葉片 */}
                      <g
                        transform="translate(0 -1.5)"
                        className="paper-windmill-spin"
                        style={{
                          animationDuration: `${dynamic.windSpinSeconds || 3.4}s`,
                        }}
                      >
                        <path
                          d="M 0 0 L -1.5 -8.5 L 1.2 -8.5 Z"
                          fill={color}
                        />
                        <path
                          d="M 0 0 L 7.8 3.6 L 6.3 5.8 Z"
                          fill={color}
                        />
                        <path
                          d="M 0 0 L -7.8 3.6 L -6.3 5.8 Z"
                          fill={color}
                        />
                        <circle r="1.8" fill={isCastle ? '#FFF7D6' : '#FFFFFF'} />
                      </g>
                    </g>
                  ) : null}

                  {/* 太陽光電陣列（亮度隨該小時光電發電量動態呼吸） */}
                  {facility.category === 'solar' ? (
                    <g>
                      {dynamic.solarGlowIntensity > 0.12 ? (
                        <circle
                          r={11 + dynamic.solarGlowIntensity * 10}
                          fill={`url(#${mapId}-solar-halo)`}
                          opacity={0.35 + dynamic.solarGlowIntensity * 0.6}
                          className="magic-lantern-glow"
                        />
                      ) : null}
                      <rect
                        x="-8.5"
                        y="-6"
                        width="17"
                        height="12"
                        rx="2.5"
                        fill={
                          dynamic.solarGlowIntensity > 0.12
                            ? color
                            : isCastle
                              ? '#312A48'
                              : '#9E9382'
                        }
                        stroke={isCastle ? '#FEF08A' : '#FFF8E6'}
                        strokeWidth="1.2"
                      />
                      <line
                        x1="-8"
                        y1="0"
                        x2="8"
                        y2="0"
                        stroke={isCastle ? '#1B142C' : '#573D0B'}
                        strokeWidth="0.9"
                        opacity="0.7"
                      />
                      <line
                        x1="-2.5"
                        y1="-6"
                        x2="-2.5"
                        y2="6"
                        stroke={isCastle ? '#1B142C' : '#573D0B'}
                        strokeWidth="0.9"
                        opacity="0.7"
                      />
                      <line
                        x1="3"
                        y1="-6"
                        x2="3"
                        y2="6"
                        stroke={isCastle ? '#1B142C' : '#573D0B'}
                        strokeWidth="0.9"
                        opacity="0.7"
                      />
                    </g>
                  ) : null}

                  {/* 水力與抽蓄水庫大壩 */}
                  {facility.category === 'hydro_pumped' ? (
                    <g>
                      <polygon
                        points="-8,6 -5,-6 5,-6 8,6"
                        fill={color}
                        stroke={isCastle ? '#DBEAFE' : '#FFFDF8'}
                        strokeWidth="1.3"
                      />
                      <path
                        d="M -4 1 Q 0 -2 4 1"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                      />
                      {hourRecord?.pumpedMode === 'discharging' ? (
                        <circle
                          r="11"
                          fill="none"
                          stroke={isCastle ? '#93C5FD' : '#2E6FA3'}
                          strokeWidth="1.2"
                          strokeDasharray="2 2"
                          className="magic-lantern-glow"
                        />
                      ) : null}
                    </g>
                  ) : null}

                  {/* 燃氣複循環電廠（幽藍魔力塔） */}
                  {facility.category === 'gas' ? (
                    <g>
                      <rect
                        x="-7.5"
                        y="-2"
                        width="15"
                        height="8"
                        rx="2"
                        fill={color}
                        stroke={isCastle ? '#E0F2FE' : '#FFFDF7'}
                        strokeWidth="1.2"
                      />
                      <rect x="-5" y="-8.5" width="3.2" height="7" rx="1" fill={color} />
                      <rect x="1.8" y="-9.5" width="3.2" height="8" rx="1" fill={color} />
                      <circle
                        cx="3.4"
                        cy="-11"
                        r="2.4"
                        fill={isCastle ? '#7DD3FC' : '#63B3ED'}
                        className="magic-lantern-glow"
                      />
                    </g>
                  ) : null}

                  {/* 燃煤電廠（赤晶熔爐） */}
                  {facility.category === 'coal' ? (
                    <g>
                      <rect
                        x="-8"
                        y="-1.5"
                        width="16"
                        height="8"
                        rx="2"
                        fill={color}
                        stroke={isCastle ? '#FECACA' : '#FAF3E6'}
                        strokeWidth="1.2"
                      />
                      <rect x="-5.5" y="-8" width="3.6" height="7" rx="0.8" fill={color} />
                      <rect x="2" y="-8" width="3.6" height="7" rx="0.8" fill={color} />
                      <circle
                        cx="-3.7"
                        cy="-11.5"
                        r="2.2"
                        fill={isCastle ? '#F43F5E' : '#8C624A'}
                        opacity="0.78"
                        className={isCastle ? 'furnace-smoke-plume' : 'plant-ember-particle'}
                      />
                    </g>
                  ) : null}

                  {/* 核能電廠（已除役：虛線封印圓頂） */}
                  {facility.category === 'nuclear' ? (
                    <g opacity="0.72">
                      <path
                        d="M -7 5 L -7 0 A 7 7 0 0 1 7 0 L 7 5 Z"
                        fill={isCastle ? '#2C2142' : '#CFC5D6'}
                        stroke={color}
                        strokeWidth="1.3"
                        strokeDasharray="2 1.5"
                      />
                      <line
                        x1="-4"
                        y1="-1"
                        x2="4"
                        y2="4"
                        stroke={color}
                        strokeWidth="1.2"
                      />
                    </g>
                  ) : null}

                  {/* 電網儲能系統（深淵蓄能水晶） */}
                  {facility.category === 'storage' ? (
                    <g>
                      <polygon
                        points="0,-8.5 7,0 0,8.5 -7,0"
                        fill={color}
                        stroke={isCastle ? '#CCFBF1' : '#FFFDF8'}
                        strokeWidth="1.3"
                      />
                      <circle
                        r="2.2"
                        fill="#FFFFFF"
                        opacity={hourRecord && hourRecord.storageMW >= 600 ? '0.95' : '0.55'}
                        className="magic-lantern-glow"
                      />
                    </g>
                  ) : null}
                    </>
                  )}

                  {/* 選中或滑鼠移入時顯示動態寬度精簡設施標籤（含左右視窗邊界防裁切） */}
                  {isSelected || isHovered ? (() => {
                    const labelText = `${facility.shortName} ${dynamic.currentMW}MW`;
                    const pill = estimateSvgPillMetrics(labelText, facilityPillFontSize, {
                      padX: facilityPillFontSize * 0.72,
                      padY: facilityPillFontSize * 0.36,
                      minWidth: 96,
                      minHeight: 20,
                    });
                    // 轉換至父層縮放後的本地位移修正，避免沿海電廠標籤超出地圖邊界
                    const halfScaledW = (pill.width * scale) / 2;
                    let clampedDx = 0;
                    if (x - halfScaledW < 10) {
                      clampedDx = (10 - (x - halfScaledW)) / scale;
                    } else if (x + halfScaledW > MAP_WIDTH - 10) {
                      clampedDx = (MAP_WIDTH - 10 - (x + halfScaledW)) / scale;
                    }
                    return (
                      <g
                        transform={`translate(${Number(clampedDx.toFixed(1))} -18)`}
                        pointerEvents="none"
                        data-testid={`power-facility-label-${facility.id}`}
                        data-label-font-size={facilityPillFontSize}
                        data-pill-width={pill.width}
                      >
                        <rect
                          x={Number((-pill.width / 2).toFixed(1))}
                          y={Number((-pill.height).toFixed(1))}
                          width={pill.width}
                          height={pill.height}
                          rx={Number((pill.height * 0.28).toFixed(1))}
                          fill={
                            isCastle
                              ? '#140F22'
                              : isStorybook
                                ? '#FAF5EB'
                                : isWuxia
                                  ? '#F6F2E8'
                                  : isXianxia
                                    ? '#132634'
                                    : '#291D13'
                          }
                          stroke={
                            isCastle
                              ? '#C9A66B'
                              : isStorybook
                                ? isSelected
                                  ? '#E06B53'
                                  : '#7A5C48'
                                : isWuxia
                                  ? isSelected
                                    ? '#B83B2E'
                                    : '#4A5357'
                                  : isXianxia
                                    ? isSelected
                                      ? '#F2C96B'
                                      : '#D8B872'
                                    : '#E5BC6E'
                          }
                          strokeWidth={isStorybook || isWuxia || isXianxia ? '1.2' : '1'}
                        />
                        <text
                          y={Number((-pill.height / 2 + facilityPillFontSize * 0.05).toFixed(1))}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize={facilityPillFontSize}
                          fontWeight="700"
                          fill={
                            isCastle
                              ? '#F8E6BE'
                              : isStorybook
                                ? '#3D2E25'
                                : isWuxia
                                  ? '#1F2426'
                                  : isXianxia
                                    ? '#EFF6F6'
                                    : '#FCF1DC'
                          }
                        >
                          {labelText}
                        </text>
                      </g>
                    );
                  })() : null}
                </g>
              );
            })}
          </g>
        ) : null}

        {/* 7.5 繪本微前景 / 水墨江湖直式硃砂閒章 / 仙俠御劍八邊玉印 */}
        {isStorybook ? <StorybookCornerFoliage mapWidth={MAP_WIDTH} mapHeight={MAP_HEIGHT} /> : null}
        {isWuxia ? <WuxiaCornerSeal mapWidth={MAP_WIDTH} mapHeight={MAP_HEIGHT} text="島嶼電流" /> : null}
        {isXianxia ? <XianxiaCornerEmblem mapWidth={MAP_WIDTH} mapHeight={MAP_HEIGHT} text="仙島電脈" /> : null}

        {/* 8. 底部圖例浮水印 */}
        {!hideFooterNote ? (
          <g transform={`translate(18 ${MAP_HEIGHT - 22})`} pointerEvents="none">
            <text
              fontSize={footerNoteFontSize}
              fill={
                isCastle
                  ? '#B0A0D0'
                  : isStorybook
                    ? '#5B483D'
                    : isWuxia
                      ? '#4A5357'
                      : isXianxia
                        ? '#B9D3D6'
                        : '#6A5640'
              }
              fontFamily="var(--font-serif)"
            >
              {mode === 'history' || showRenewableChoropleth
                ? '底色：各縣市再生能源容量（淺➔深 代表 0 ➔ 3,500+ MW）'
                : isCastle
                  ? '點擊設施看即時出力・滑動下方鴨子曲線觀察日夜調度'
                  : '點擊地圖設施看即時出力・滑動鴨子曲線觀察日夜調度'}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}
