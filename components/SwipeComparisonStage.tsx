'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, MoveHorizontal } from 'lucide-react';
import { normalizeCountyName } from '@/lib/air-quality';
import { buildCitizenHealthSummary } from '@/lib/healthMetrics';
import WatercolorMap, { type CustomCountyVisualResult } from './WatercolorMap';
import type {
  AirQualityZoneId,
  HourSnapshot,
  MapLayerToggles,
  PaletteMode,
  PollutantKey,
  PollutantReading,
  TimeSlot,
  WorldThemeId,
} from '@/lib/types';

interface SwipeComparisonStageProps {
  snapshotA: HourSnapshot | null;
  snapshotB: HourSnapshot | null;
  timeA: TimeSlot;
  timeB: TimeSlot;
  metric: PollutantKey;
  palette: PaletteMode;
  layers: MapLayerToggles;
  zone: AirQualityZoneId;
  focusedCounty: string | null;
  highlightedCounty?: string | null;
  hoveredCounty: string | null;
  onHoverCounty: (countyName: string | null) => void;
  onSelectCounty: (countyName: string) => void;
  onResetFocus?: () => void;
  onScrollToDetails?: () => void;
  mapIdPrefix?: string;
  customCountyVisual?: (
    countyName: string,
    reading: PollutantReading | undefined
  ) => CustomCountyVisualResult;
  hintText?: string;
  worldTheme?: WorldThemeId;
}

export default function SwipeComparisonStage({
  snapshotA,
  snapshotB,
  timeA,
  timeB,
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
  mapIdPrefix = 'swipe',
  customCountyVisual,
  hintText,
  worldTheme = 'papercraft',
}: SwipeComparisonStageProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const [splitPct, setSplitPct] = useState<number>(50);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const normalizedFocus = focusedCounty ? normalizeCountyName(focusedCounty) : null;
  const focusedHudSummary = useMemo(() => {
    if (!normalizedFocus) return null;
    const reading = snapshotA?.counties[normalizedFocus] ?? snapshotB?.counties[normalizedFocus];
    if (!reading) return null;
    return buildCitizenHealthSummary(normalizedFocus, reading);
  }, [normalizedFocus, snapshotA, snapshotB]);

  const updateFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(6, Math.min(94, raw));
    setSplitPct(clamped);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPct((prev) => Math.max(6, prev - 4));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPct((prev) => Math.min(94, prev + 4));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSplitPct(10);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSplitPct(90);
    }
  };

  const labelA = `A · ${timeA.date.replace(/-/g, '/')} ${timeA.hour}:00`;
  const labelB = `B · ${timeB.date.replace(/-/g, '/')} ${timeB.hour}:00`;

  return (
    <div
      ref={containerRef}
      data-testid="swipe-comparison-stage"
      className="relative mx-auto w-full max-w-[600px] select-none overflow-hidden rounded-xl desk-map-sheet"
    >
      {/* Bottom Layer: Map B (Right / After — strictly 100% flat precision alignment) */}
      <div className="relative w-full">
        <WatercolorMap
          mapId={`${mapIdPrefix}-b`}
          snapshot={snapshotB}
          metric={metric}
          palette={palette}
          layers={layers}
          zone={zone}
          focusedCounty={focusedCounty}
          highlightedCounty={highlightedCounty}
          hoveredCounty={hoveredCounty}
          onHoverCounty={onHoverCounty}
          onSelectCounty={onSelectCounty}
          onResetFocus={onResetFocus}
          hideResetButton
          hideBottomHud
          interactive
          compact
          customCountyVisual={customCountyVisual}
          hintText={hintText}
          worldTheme={worldTheme}
        />
      </div>

      {/* Top Clipped Layer: Map A (Left / Before — strictly 100% flat precision alignment) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        aria-hidden="true"
      >
        <WatercolorMap
          mapId={`${mapIdPrefix}-a`}
          snapshot={snapshotA}
          metric={metric}
          palette={palette}
          layers={layers}
          zone={zone}
          focusedCounty={focusedCounty}
          highlightedCounty={highlightedCounty}
          hoveredCounty={hoveredCounty}
          hideResetButton
          hideBottomHud
          interactive={false}
          compact
          customCountyVisual={customCountyVisual}
          worldTheme={worldTheme}
        />
      </div>

      {/* Unclipped top-left reset zoom button synced across both swipe layers */}
      {focusedCounty && onResetFocus ? (
        <button
          type="button"
          onClick={onResetFocus}
          data-testid={`map-reset-zoom-btn-${mapIdPrefix}`}
          className="absolute top-3 left-3 z-40 inline-flex items-center gap-1.5 rounded-lg border border-[#C6A264] bg-[#FBF6EA]/96 px-2.5 py-1.5 text-sm font-semibold text-[#332419] shadow-[0_2px_0_#CBB99B,0_6px_14px_rgba(24,14,6,0.28)] transition-colors hover:bg-[#FFFDF6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A264] castle:border-[#C9A66B]/85 castle:bg-[#1B142B]/96 castle:text-[#F6E2B3] castle:shadow-[0_2px_0_#09070F,0_6px_16px_rgba(0,0,0,0.68)] castle:hover:bg-[#2A2042] storybook:border-[#8FA996] storybook:bg-[#FAF5EB]/96 storybook:text-[#3D2E25] storybook:shadow-[0_4px_12px_rgba(78,62,50,0.16)] storybook:hover:bg-[#FDF9F0] wuxia:border-[#C5BBA8] wuxia:bg-[#F7F3EA]/96 wuxia:text-[#1F2426] wuxia:shadow-[0_3px_10px_rgba(31,36,38,0.14)] wuxia:hover:bg-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#152936]/96 xianxia:text-[#F2C96B] xianxia:shadow-[0_2px_0_#0A1620,0_6px_16px_rgba(6,14,21,0.65)] xianxia:hover:bg-[#1E3B4D]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>返回全臺總覽</span>
          <span className="rounded bg-[#E9DEC8] px-1.5 py-0.5 font-serif text-[0.8125rem] font-bold text-[#6E481A] castle:bg-[#33254D] castle:text-[#E8C984] storybook:bg-[#E7F1E9] storybook:text-[#2F523B] wuxia:bg-[#EFE8D9] wuxia:text-[#B83B2E] xianxia:bg-[#1C3D4A] xianxia:text-[#7CE0C3]">
            {focusedCounty}
          </span>
        </button>
      ) : null}

      {/* Bottom Corner Timestamp Tags（聚焦放大時上移避開底部摘要條） */}
      <div
        className={`pointer-events-none absolute left-3 z-20 rounded-md border border-[#CEBC9D] bg-[#FBF6EA]/95 px-2.5 py-1 font-mono text-[0.8125rem] font-semibold text-[#35261A] tabular-nums shadow-[0_2px_0_#C7B596,0_4px_10px_rgba(20,12,5,0.24)] castle:border-[#9A7C4C] castle:bg-[#161221]/95 castle:text-[#F0E2C4] castle:shadow-[0_2px_0_#09070F,0_6px_14px_rgba(0,0,0,0.65)] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB]/95 storybook:text-[#3D2E25] storybook:shadow-[0_3px_10px_rgba(78,62,50,0.14)] wuxia:border-[#C5BBA8] wuxia:bg-[#F7F3EA]/95 wuxia:text-[#1F2426] wuxia:shadow-[0_2px_8px_rgba(31,36,38,0.12)] xianxia:border-[#D8B872]/70 xianxia:bg-[#132634]/95 xianxia:text-[#EFF6F6] xianxia:shadow-[0_2px_0_#0A1620,0_6px_14px_rgba(6,14,21,0.6)] ${
          focusedHudSummary ? 'bottom-18' : 'bottom-3'
        }`}
      >
        {labelA}
      </div>
      <div
        className={`pointer-events-none absolute right-3 z-20 rounded-md border border-[#CEBC9D] bg-[#FBF6EA]/95 px-2.5 py-1 font-mono text-[0.8125rem] font-semibold text-[#9A3412] tabular-nums shadow-[0_2px_0_#C7B596,0_4px_10px_rgba(20,12,5,0.24)] castle:border-[#B8293D]/80 castle:bg-[#221224]/95 castle:text-[#FF9EAA] castle:shadow-[0_2px_0_#09070F,0_6px_14px_rgba(0,0,0,0.65)] storybook:border-[#DF9E8E] storybook:bg-[#FAF5EB]/95 storybook:text-[#A33D28] storybook:shadow-[0_3px_10px_rgba(78,62,50,0.14)] wuxia:border-[#B83B2E]/50 wuxia:bg-[#F7F3EA]/95 wuxia:text-[#B83B2E] wuxia:shadow-[0_2px_8px_rgba(31,36,38,0.12)] xianxia:border-[#47B89B]/75 xianxia:bg-[#122D36]/95 xianxia:text-[#F2C96B] xianxia:shadow-[0_2px_0_#0A1620,0_6px_14px_rgba(6,14,21,0.6)] ${
          focusedHudSummary ? 'bottom-18' : 'bottom-3'
        }`}
      >
        {labelB}
      </div>

      {/* Unclipped Map Bottom HUD when zoomed in Swipe Mode */}
      {normalizedFocus && focusedHudSummary ? (
        <div
          data-testid={`map-bottom-hud-${mapIdPrefix}`}
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-2.5 bottom-2.5 z-40 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C6A264]/90 bg-[#FBF6EA]/96 px-3 py-2.5 text-[0.8125rem] text-[#2C2017] shadow-[0_6px_18px_rgba(24,14,6,0.28)] backdrop-blur-sm castle:border-[#B89962]/85 castle:bg-[#171226]/96 castle:text-[#F0E8D8] castle:shadow-[0_8px_22px_rgba(0,0,0,0.72)] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB]/96 storybook:text-[#3D2E25] storybook:shadow-[0_6px_16px_rgba(78,62,50,0.16)] wuxia:border-[#C5BBA8] wuxia:bg-[#F7F3EA]/96 wuxia:text-[#1F2426] wuxia:shadow-[0_4px_14px_rgba(31,36,38,0.14)] xianxia:border-[#D8B872]/80 xianxia:bg-[#132634]/96 xianxia:text-[#EFF6F6] xianxia:shadow-[0_8px_22px_rgba(6,14,21,0.72)]"
        >
          <div className="min-w-0 flex-1 leading-snug text-left">
            <strong className="font-serif text-sm font-bold text-[#2C2017] castle:text-[#F6E2B3] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
              {normalizedFocus}
            </strong>
            <span className="mx-1 text-[#A48B68] castle:text-[#6D5B8A] storybook:text-[#B8A692] wuxia:text-[#8D989C] xianxia:text-[#3A6475]">｜</span>
            <span className="font-mono font-semibold tabular-nums">
              好空氣 {focusedHudSummary.score} 分・AQHI {focusedHudSummary.aqhi.toFixed(1)}・≈{' '}
              {focusedHudSummary.cigsPerDay.toFixed(1)} 支菸/日
            </span>
          </div>
          {onScrollToDetails ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onScrollToDetails();
              }}
              data-testid={`map-hud-details-btn-${mapIdPrefix}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#352418] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#FCEAC6] transition-colors hover:bg-[#4B3423] castle:border castle:border-[#C9A66B]/75 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#4A3270] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:hover:bg-[#3D5746] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#343C40] xianxia:border xianxia:border-[#D8B872]/75 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B] xianxia:hover:bg-[#27566E]"
            >
              <span>詳細建議</span>
              <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Brushed Brass Rod (Papercraft) vs Ancient Silver & Obsidian Gothic Scepter Rod (Castlevania) */}
      <div
        className="pointer-events-none absolute inset-y-0 z-30 w-0"
        style={{ left: `${splitPct}%` }}
      >
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0.5 w-4 ${
            isCastle
              ? 'bg-gradient-to-r from-[#050308]/65 via-[#090612]/25 to-transparent'
              : isStorybook
                ? 'bg-gradient-to-r from-[#4E3E32]/20 via-[#4E3E32]/8 to-transparent'
                : isWuxia
                  ? 'bg-gradient-to-r from-[#1F2426]/18 via-[#1F2426]/6 to-transparent'
                  : isXianxia
                    ? 'bg-gradient-to-r from-[#071119]/60 via-[#0F2430]/24 to-transparent'
                    : 'bg-gradient-to-r from-[#241508]/36 via-[#241508]/14 to-transparent'
          }`}
        />
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 -left-[2.5px] w-[5px] ${
            isCastle
              ? 'bg-gradient-to-r from-[#261E38] via-[#D6D0E8] to-[#584972] shadow-[0_0_10px_rgba(157,107,255,0.45)]'
              : isStorybook
                ? 'bg-gradient-to-r from-[#7A5C48] via-[#FDF9F0] to-[#6F8E78]'
                : isWuxia
                  ? 'bg-gradient-to-r from-[#1F2426] via-[#C8BFA9] to-[#4A5357]'
                  : isXianxia
                    ? 'bg-gradient-to-r from-[#1A4352] via-[#F2C96B] to-[#47B89B] shadow-[0_0_8px_rgba(71,184,155,0.38)]'
                    : 'bg-gradient-to-r from-[#4E351B] via-[#F2D184] to-[#6E4D24] shadow-[0_0_8px_rgba(245,200,104,0.35)]'
          }`}
        />
        {/* Top & Bottom Finials (Brass Spheres vs Gothic Diamonds vs Storybook Dots vs Wuxia Seals vs Xianxia Jade Diamonds) */}
        <div
          aria-hidden="true"
          className={
            isCastle
              ? 'absolute top-2.5 left-0 h-3 w-3 -translate-x-1/2 rotate-45 border border-[#F0E2C4] bg-gradient-to-br from-[#D8B878] via-[#8B42D6] to-[#1D152C] shadow-sm'
              : isStorybook
                ? 'absolute top-2 left-0 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-[#FDF9F0] bg-[#F4B956] shadow-xs'
                : isWuxia
                  ? 'absolute top-2 left-0 h-3 w-3 -translate-x-1/2 rounded-[2px] border border-[#FAF6EE] bg-[#B83B2E]'
                  : isXianxia
                    ? 'absolute top-2.5 left-0 h-3 w-3 -translate-x-1/2 rotate-45 border border-[#F2C96B] bg-gradient-to-br from-[#7CE0C3] via-[#47B89B] to-[#152936] shadow-sm'
                    : 'absolute top-2 left-0 h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-[#FFF7DF] bg-gradient-to-br from-[#FCE29F] to-[#8C6123] shadow-sm'
          }
        />
        <div
          aria-hidden="true"
          className={
            isCastle
              ? 'absolute bottom-2.5 left-0 h-3 w-3 -translate-x-1/2 rotate-45 border border-[#F0E2C4] bg-gradient-to-br from-[#D8B878] via-[#8B42D6] to-[#1D152C] shadow-sm'
              : isStorybook
                ? 'absolute bottom-2 left-0 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-[#FDF9F0] bg-[#F4B956] shadow-xs'
                : isWuxia
                  ? 'absolute bottom-2 left-0 h-3 w-3 -translate-x-1/2 rounded-[2px] border border-[#FAF6EE] bg-[#B83B2E]'
                  : isXianxia
                    ? 'absolute bottom-2.5 left-0 h-3 w-3 -translate-x-1/2 rotate-45 border border-[#F2C96B] bg-gradient-to-br from-[#7CE0C3] via-[#47B89B] to-[#152936] shadow-sm'
                    : 'absolute bottom-2 left-0 h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-[#FFF7DF] bg-gradient-to-br from-[#FCE29F] to-[#8C6123] shadow-sm'
          }
        />

        {/* Interactive Slider Handle */}
        <button
          type="button"
          role="slider"
          aria-label={
            isCastle
              ? '拖曳古銀黑曜哥德權杖拉桿對比時間 A 與時間 B'
              : isStorybook
                ? '拖曳童話繪本暖木拉簾拉桿對比時間 A 與時間 B'
                : isWuxia
                  ? '拖曳水墨卷軸墨桿拉手對比時間 A 與時間 B'
                  : isXianxia
                    ? '拖曳青金御劍靈光拉桿對比時間 A 與時間 B'
                    : '拖曳復古黃銅拉簾拉桿對比時間 A 與時間 B'
          }
          aria-valuemin={6}
          aria-valuemax={94}
          aria-valuenow={Math.round(splitPct)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
          className={`pointer-events-auto absolute top-1/2 left-0 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border-2 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isCastle
              ? `border-[#D8B878] bg-gradient-to-br from-[#2B2042] via-[#171226] to-[#0B0812] text-[#E6D6B8] shadow-[0_0_0_2px_rgba(157,107,255,0.45),0_6px_18px_rgba(0,0,0,0.75)] focus-visible:outline-[#9D6BFF] ${
                  isDragging
                    ? 'scale-110 shadow-[0_0_22px_rgba(157,107,255,0.68),0_8px_22px_rgba(0,0,0,0.85)]'
                    : 'hover:scale-105'
                }`
              : isStorybook
                ? `border-[#FDF9F0] bg-[#4E6B58] text-[#FDF9F0] shadow-[0_0_0_2px_rgba(122,92,72,0.45),0_6px_14px_rgba(78,62,50,0.24)] focus-visible:outline-[#4E6B58] ${
                    isDragging ? 'scale-110 bg-[#3D5746]' : 'hover:scale-105 hover:bg-[#3D5746]'
                  }`
                : isWuxia
                  ? `border-[#FAF6EE] bg-[#1F2426] text-[#FAF6EE] shadow-[0_0_0_2px_rgba(184,59,46,0.55),0_4px_12px_rgba(31,36,38,0.22)] focus-visible:outline-[#B83B2E] ${
                      isDragging ? 'scale-110 bg-[#B83B2E]' : 'hover:scale-105 hover:bg-[#2F373A]'
                    }`
                  : isXianxia
                    ? `border-[#D8B872] bg-gradient-to-br from-[#1E4457] via-[#152936] to-[#0E1E29] text-[#F2C96B] shadow-[0_0_0_2px_rgba(71,184,155,0.42),0_6px_18px_rgba(6,14,21,0.72)] focus-visible:outline-[#47B89B] ${
                        isDragging
                          ? 'scale-110 shadow-[0_0_18px_rgba(71,184,155,0.52),0_8px_20px_rgba(6,14,21,0.8)]'
                          : 'hover:scale-105'
                      }`
                    : `border-[#F8DF9C] bg-gradient-to-br from-[#4D3624] via-[#342317] to-[#21150D] text-[#F9DF96] shadow-[0_0_0_2px_rgba(140,97,35,0.65),0_6px_16px_rgba(14,8,3,0.55)] focus-visible:outline-[#F5C76B] ${
                        isDragging
                          ? 'scale-110 shadow-[0_0_20px_rgba(246,200,105,0.65),0_8px_20px_rgba(14,8,3,0.65)]'
                          : 'hover:scale-105'
                      }`
          }`}
        >
          <MoveHorizontal className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
