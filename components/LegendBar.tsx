'use client';

import React from 'react';
import { AQI_LEVELS, POLLUTANT_CONFIGS } from '@/lib/air-quality';
import { getGoodAirScoreColor } from '@/lib/healthMetrics';
import {
  getRpgLevelSubtitle,
  getRpgScoreSubtitle,
  getThemePollutantFill,
  WORLD_THEMES,
} from '@/lib/themes';
import type { PaletteMode, PollutantKey, WorldThemeId } from '@/lib/types';

interface LegendBarProps {
  metric: PollutantKey;
  palette: PaletteMode;
  citizenLegendMode?: 'score' | 'cigs';
  worldTheme?: WorldThemeId;
  showRpgSubtitles?: boolean;
  /** 圖例對應的地圖為示範資料時，不標示環境部來源 */
  isSeedData?: boolean;
}

const GOOD_AIR_LEGEND_BANDS = [
  { label: '森林清新', range: '90–100 分', sampleScore: 95 },
  { label: '舒適宜人', range: '70–89 分', sampleScore: 78 },
  { label: '尚可留意', range: '60–69 分', sampleScore: 64 },
  { label: '敏感警示', range: '45–59 分', sampleScore: 52 },
  { label: '空污警戒', range: '25–44 分', sampleScore: 34 },
  { label: '嚴重危害', range: '0–24 分', sampleScore: 15 },
] as const;

const CIGS_LEGEND_BANDS = [
  { label: '極低暴露', range: '0–0.4 支/日', levelIndex: 0 },
  { label: '輕度暴露', range: '0.5–0.9 支/日', levelIndex: 1 },
  { label: '中度留意', range: '1.0–1.5 支/日', levelIndex: 2 },
  { label: '偏高警戒', range: '1.6–2.4 支/日', levelIndex: 3 },
  { label: '高風險', range: '2.5–3.9 支/日', levelIndex: 4 },
  { label: '嚴重危害', range: '4.0+ 支/日', levelIndex: 5 },
] as const;

export default function LegendBar({
  metric,
  palette,
  citizenLegendMode,
  worldTheme = 'papercraft',
  showRpgSubtitles = false,
  isSeedData = false,
}: LegendBarProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const paletteDesc =
    palette === 'watercolor' ? WORLD_THEMES[worldTheme].paletteLabel : '環境部官方標準色階';
  const cfg = POLLUTANT_CONFIGS[metric];
  const thresholds = cfg.thresholds;

  const ranges = [
    `0–${thresholds[0]}`,
    `${thresholds[0]}–${thresholds[1]}`,
    `${thresholds[1]}–${thresholds[2]}`,
    `${thresholds[2]}–${thresholds[3]}`,
    `${thresholds[3]}–${thresholds[4]}`,
    `>${thresholds[4]}`,
  ];

  if (citizenLegendMode === 'score') {
    return (
      <section
        aria-label="任期好空氣分數色階圖例"
        className="desk-cardstock rounded-xl px-4 py-3"
      >
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-sm font-bold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
              任期平均好空氣分數
            </span>
            <span className="text-xs font-mono text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">(0–100 分)</span>
          </div>
          <span className="text-xs text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
            {paletteDesc} · 分數越高代表空氣越清新（60 分為及格線）
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {GOOD_AIR_LEGEND_BANDS.map((band) => {
            const swatch = getGoodAirScoreColor(band.sampleScore, palette, worldTheme);
            return (
              <div key={band.label} className="flex items-center gap-2 min-w-0">
                <span
                  className="h-4 w-4 shrink-0 rounded-xs border border-[#FFFDF8] shadow-[1.5px_2px_0_rgba(34,42,46,0.22)] castle:border-[#D8B878]/65 castle:shadow-[0_2px_6px_rgba(0,0,0,0.5)] xianxia:border-[#D8B872]/70 xianxia:shadow-[0_2px_6px_rgba(4,12,18,0.5)]"
                  style={{ backgroundColor: swatch.fill }}
                  aria-hidden="true"
                />
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-xs font-medium text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                    {band.label}
                  </div>
                  <div className="truncate font-mono text-[0.8125rem] tabular-nums text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
                    {band.range}
                  </div>
                  {isCastle && showRpgSubtitles ? (
                    <div className="truncate text-[0.8125rem] font-medium text-[#D8B878]">
                      {getRpgScoreSubtitle(band.sampleScore)}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        {isCastle ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#4D3F68] bg-[#130E20]/80 px-2.5 py-1.5 text-[0.8125rem] text-[#E6DEC8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#6EE7B7] shadow-[0_0_6px_rgba(110,231,183,0.75)]" aria-hidden="true" />
              <strong className="font-medium text-[#9AF0CD]">可愛幽靈棲息</strong>
              <span className="text-[#BDB2CD]">（空氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#E11D48] shadow-[0_0_6px_rgba(225,29,72,0.8)]" aria-hidden="true" />
              <strong className="font-medium text-[#FF9EAA]">惡靈盤踞警戒</strong>
              <span className="text-[#BDB2CD]">（空污嚴重）</span>
            </span>
          </div>
        ) : isStorybook ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#C9B9A6] bg-[#FAF5EB] px-2.5 py-1.5 text-[0.8125rem] text-[#3D2E25]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#6D9B79]" aria-hidden="true" />
              <strong className="font-medium text-[#2F523B]">雲朵小精靈</strong>
              <span className="text-[#635044]">（空氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#E8C973]" aria-hidden="true" />
              <strong className="font-medium text-[#6B4812]">薄霧小精靈</strong>
              <span className="text-[#635044]">（敏感留意）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#E06B53]" aria-hidden="true" />
              <strong className="font-medium text-[#8C3020]">提燈小霧怪</strong>
              <span className="text-[#635044]">（空污警戒）</span>
            </span>
          </div>
        ) : isWuxia ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#CFC5B3] bg-[#F7F3EA] px-2.5 py-1.5 text-[0.8125rem] text-[#1F2426]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#4D7A6E]" aria-hidden="true" />
              <strong className="font-medium text-[#2D574C]">竹笠飛燕</strong>
              <span className="text-[#4A5357]">（空氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#8D989C]" aria-hidden="true" />
              <strong className="font-medium text-[#3A4347]">掩袖旅人</strong>
              <span className="text-[#4A5357]">（敏感留意）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#B83B2E]" aria-hidden="true" />
              <strong className="font-medium text-[#962D22]">毒瘴墨印</strong>
              <span className="text-[#4A5357]">（空污警戒）</span>
            </span>
          </div>
        ) : isXianxia ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#D8B872]/40 bg-[#10222E]/88 px-2.5 py-1.5 text-[0.8125rem] text-[#EFF6F6]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#47B89B]" aria-hidden="true" />
              <strong className="font-medium text-[#7CE0C3]">御劍白鶴</strong>
              <span className="text-[#B9D3D6]">（靈氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#F2C96B]" aria-hidden="true" />
              <strong className="font-medium text-[#F2C96B]">薄雲丹師</strong>
              <span className="text-[#B9D3D6]">（敏感留意）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#E06D53]" aria-hidden="true" />
              <strong className="font-medium text-[#FFAE99]">暗紫劫雲</strong>
              <span className="text-[#B9D3D6]">（空污警戒）</span>
            </span>
          </div>
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#DFD1B8] bg-[#FFFBF2]/90 px-2.5 py-1.5 text-[0.8125rem] text-[#4E3D2E]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#5E9E6E] shadow-[0_0_5px_rgba(244,191,82,0.7)]" aria-hidden="true" />
              <strong className="font-medium text-[#2E5E42]">紙鶴滑翔</strong>
              <span className="text-[#6D5C4B]">（空氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#8D7B68] shadow-[0_0_5px_rgba(141,123,104,0.5)]" aria-hidden="true" />
              <strong className="font-medium text-[#8C3B28]">霧霾紙雲</strong>
              <span className="text-[#6D5C4B]">（空污警戒）</span>
            </span>
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DAC4] pt-2 text-[0.8125rem] text-[#7A6855] castle:border-[#493D63] castle:text-[#A89CC0] wuxia:border-[#CFC5B3] wuxia:text-[#4A5357] xianxia:border-[#2A4C5E] xianxia:text-[#B9D3D6]">
          <span>好空氣分數依加拿大 AQHI 多污染物健康模型換算</span>
          <span>
            {isSeedData ? '任期地圖為示範資料' : '資料來源：環境部歷年監測資料'}・加拿大 AQHI 模型
          </span>
        </div>
      </section>
    );
  }

  if (citizenLegendMode === 'cigs') {
    return (
      <section
        aria-label="任期等效吸菸支數色階圖例"
        className="desk-cardstock rounded-xl px-4 py-3"
      >
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-sm font-bold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
              任期平均等效吸菸支數
            </span>
            <span className="text-xs font-mono text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">(支／日)</span>
          </div>
          <span className="text-xs text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
            {paletteDesc} · 依 Berkeley Earth 基準（每 22 µg/m³ PM2.5 ≈ 1 支／日）
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {CIGS_LEGEND_BANDS.map((band) => {
            const swatch = getThemePollutantFill(band.levelIndex, palette, worldTheme);
            return (
              <div key={band.label} className="flex items-center gap-2 min-w-0">
                <span
                  className="h-4 w-4 shrink-0 rounded-xs border border-[#FFFDF8] shadow-[1.5px_2px_0_rgba(34,42,46,0.22)] castle:border-[#D8B878]/65 castle:shadow-[0_2px_6px_rgba(0,0,0,0.5)] xianxia:border-[#D8B872]/70 xianxia:shadow-[0_2px_6px_rgba(4,12,18,0.5)]"
                  style={{ backgroundColor: swatch }}
                  aria-hidden="true"
                />
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-xs font-medium text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                    {band.label}
                  </div>
                  <div className="truncate font-mono text-[0.8125rem] tabular-nums text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
                    {band.range}
                  </div>
                  {isCastle && showRpgSubtitles ? (
                    <div className="truncate text-[0.8125rem] font-medium text-[#D8B878]">
                      {getRpgLevelSubtitle(band.levelIndex)}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        {isCastle ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#4D3F68] bg-[#130E20]/80 px-2.5 py-1.5 text-[0.8125rem] text-[#E6DEC8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#6EE7B7] shadow-[0_0_6px_rgba(110,231,183,0.75)]" aria-hidden="true" />
              <strong className="font-medium text-[#9AF0CD]">可愛幽靈棲息</strong>
              <span className="text-[#BDB2CD]">（空氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#E11D48] shadow-[0_0_6px_rgba(225,29,72,0.8)]" aria-hidden="true" />
              <strong className="font-medium text-[#FF9EAA]">惡靈盤踞警戒</strong>
              <span className="text-[#BDB2CD]">（空污嚴重）</span>
            </span>
          </div>
        ) : isStorybook ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#C9B9A6] bg-[#FAF5EB] px-2.5 py-1.5 text-[0.8125rem] text-[#3D2E25]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#6D9B79]" aria-hidden="true" />
              <strong className="font-medium text-[#2F523B]">雲朵小精靈</strong>
              <span className="text-[#635044]">（空氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#E8C973]" aria-hidden="true" />
              <strong className="font-medium text-[#6B4812]">薄霧小精靈</strong>
              <span className="text-[#635044]">（敏感留意）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#E06B53]" aria-hidden="true" />
              <strong className="font-medium text-[#8C3020]">提燈小霧怪</strong>
              <span className="text-[#635044]">（空污警戒）</span>
            </span>
          </div>
        ) : isWuxia ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#CFC5B3] bg-[#F7F3EA] px-2.5 py-1.5 text-[0.8125rem] text-[#1F2426]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#4D7A6E]" aria-hidden="true" />
              <strong className="font-medium text-[#2D574C]">竹笠飛燕</strong>
              <span className="text-[#4A5357]">（空氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#8D989C]" aria-hidden="true" />
              <strong className="font-medium text-[#3A4347]">掩袖旅人</strong>
              <span className="text-[#4A5357]">（敏感留意）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#B83B2E]" aria-hidden="true" />
              <strong className="font-medium text-[#962D22]">毒瘴墨印</strong>
              <span className="text-[#4A5357]">（空污警戒）</span>
            </span>
          </div>
        ) : isXianxia ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#D8B872]/40 bg-[#10222E]/88 px-2.5 py-1.5 text-[0.8125rem] text-[#EFF6F6]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#47B89B]" aria-hidden="true" />
              <strong className="font-medium text-[#7CE0C3]">御劍白鶴</strong>
              <span className="text-[#B9D3D6]">（靈氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#F2C96B]" aria-hidden="true" />
              <strong className="font-medium text-[#F2C96B]">薄雲丹師</strong>
              <span className="text-[#B9D3D6]">（敏感留意）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#E06D53]" aria-hidden="true" />
              <strong className="font-medium text-[#FFAE99]">暗紫劫雲</strong>
              <span className="text-[#B9D3D6]">（空污警戒）</span>
            </span>
          </div>
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#DFD1B8] bg-[#FFFBF2]/90 px-2.5 py-1.5 text-[0.8125rem] text-[#4E3D2E]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#5E9E6E] shadow-[0_0_5px_rgba(244,191,82,0.7)]" aria-hidden="true" />
              <strong className="font-medium text-[#2E5E42]">紙鶴滑翔</strong>
              <span className="text-[#6D5C4B]">（空氣清新）</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#8D7B68] shadow-[0_0_5px_rgba(141,123,104,0.5)]" aria-hidden="true" />
              <strong className="font-medium text-[#8C3B28]">霧霾紙雲</strong>
              <span className="text-[#6D5C4B]">（空污警戒）</span>
            </span>
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DAC4] pt-2 text-[0.8125rem] text-[#7A6855] castle:border-[#493D63] castle:text-[#A89CC0] wuxia:border-[#CFC5B3] wuxia:text-[#4A5357] xianxia:border-[#2A4C5E] xianxia:text-[#B9D3D6]">
          <span>等效吸菸支數屬 24 小時群體暴露科普換算，非個人醫療診斷</span>
          <span>
            {isSeedData ? '任期地圖為示範資料' : '資料來源：環境部歷年監測資料'}・Berkeley Earth 換算係數
          </span>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="空氣品質色階圖例"
      className="desk-cardstock rounded-xl px-4 py-3"
    >
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="font-serif text-sm font-bold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
            {cfg.label}
          </span>
          <span className="text-xs font-mono text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">({cfg.unit})</span>
        </div>
        <span className="text-xs text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
          {paletteDesc} · {cfg.description}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {AQI_LEVELS.map((level, idx) => {
          const swatch = getThemePollutantFill(level.index, palette, worldTheme);
          return (
            <div key={level.index} className="flex items-center gap-2 min-w-0">
              <span
                className="h-4 w-4 shrink-0 rounded-xs border border-[#FFFDF8] shadow-[1.5px_2px_0_rgba(34,42,46,0.22)] castle:border-[#D8B878]/65 castle:shadow-[0_2px_6px_rgba(0,0,0,0.5)] xianxia:border-[#D8B872]/70 xianxia:shadow-[0_2px_6px_rgba(4,12,18,0.5)]"
                style={{ backgroundColor: swatch }}
                aria-hidden="true"
              />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-xs font-medium text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                  {level.shortName}
                </div>
                <div className="truncate font-mono text-[0.8125rem] tabular-nums text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
                  {ranges[idx]}
                </div>
                {isCastle && showRpgSubtitles ? (
                  <div className="truncate text-[0.8125rem] font-medium text-[#D8B878]">
                    {getRpgLevelSubtitle(level.index)}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      {isCastle ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#4D3F68] bg-[#130E20]/80 px-2.5 py-1.5 text-[0.8125rem] text-[#E6DEC8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#6EE7B7] shadow-[0_0_6px_rgba(110,231,183,0.75)]" aria-hidden="true" />
            <strong className="font-medium text-[#9AF0CD]">可愛幽靈棲息</strong>
            <span className="text-[#BDB2CD]">（空氣清新）</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#E11D48] shadow-[0_0_6px_rgba(225,29,72,0.8)]" aria-hidden="true" />
            <strong className="font-medium text-[#FF9EAA]">惡靈盤踞警戒</strong>
            <span className="text-[#BDB2CD]">（空污嚴重）</span>
          </span>
        </div>
      ) : isStorybook ? (
        <div
          data-testid="legend-storybook-sprite-strip"
          className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#C9B9A6] bg-[#FAF5EB] px-2.5 py-1.5 text-[0.8125rem] text-[#3D2E25]"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#6D9B79]" aria-hidden="true" />
            <strong className="font-medium text-[#2F523B]">雲朵小精靈</strong>
            <span className="text-[#635044]">（空氣清新）</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#E8C973]" aria-hidden="true" />
            <strong className="font-medium text-[#6B4812]">薄霧小精靈</strong>
            <span className="text-[#635044]">（敏感留意）</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#E06B53]" aria-hidden="true" />
            <strong className="font-medium text-[#8C3020]">提燈小霧怪</strong>
            <span className="text-[#635044]">（空污警戒）</span>
          </span>
        </div>
      ) : isWuxia ? (
        <div
          data-testid="legend-wuxia-sprite-strip"
          className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#CFC5B3] bg-[#F7F3EA] px-2.5 py-1.5 text-[0.8125rem] text-[#1F2426]"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#4D7A6E]" aria-hidden="true" />
            <strong className="font-medium text-[#2D574C]">竹笠飛燕</strong>
            <span className="text-[#4A5357]">（空氣清新）</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#8D989C]" aria-hidden="true" />
            <strong className="font-medium text-[#3A4347]">掩袖旅人</strong>
            <span className="text-[#4A5357]">（敏感留意）</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#F3EEE3] bg-[#B83B2E]" aria-hidden="true" />
            <strong className="font-medium text-[#962D22]">毒瘴墨印</strong>
            <span className="text-[#4A5357]">（空污警戒）</span>
          </span>
        </div>
      ) : isXianxia ? (
        <div
          data-testid="legend-xianxia-sprite-strip"
          className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#D8B872]/40 bg-[#10222E]/88 px-2.5 py-1.5 text-[0.8125rem] text-[#EFF6F6]"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#47B89B]" aria-hidden="true" />
            <strong className="font-medium text-[#7CE0C3]">御劍白鶴</strong>
            <span className="text-[#B9D3D6]">（靈氣清新）</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#F2C96B]" aria-hidden="true" />
            <strong className="font-medium text-[#F2C96B]">薄雲丹師</strong>
            <span className="text-[#B9D3D6]">（敏感留意）</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/60 bg-[#E06D53]" aria-hidden="true" />
            <strong className="font-medium text-[#FFAE99]">暗紫劫雲</strong>
            <span className="text-[#B9D3D6]">（空污警戒）</span>
          </span>
        </div>
      ) : (
        <div
          data-testid="legend-papercraft-eco-strip"
          className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#DFD1B8] bg-[#FFFBF2]/90 px-2.5 py-1.5 text-[0.8125rem] text-[#4E3D2E]"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#5E9E6E] shadow-[0_0_5px_rgba(244,191,82,0.7)]" aria-hidden="true" />
            <strong className="font-medium text-[#2E5E42]">紙鶴滑翔</strong>
            <span className="text-[#6D5C4B]">（空氣清新）</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#8D7B68] shadow-[0_0_5px_rgba(141,123,104,0.5)]" aria-hidden="true" />
            <strong className="font-medium text-[#8C3B28]">霧霾紙雲</strong>
            <span className="text-[#6D5C4B]">（空污警戒）</span>
          </span>
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DAC4] pt-2 text-[0.8125rem] text-[#7A6855] castle:border-[#493D63] castle:text-[#A89CC0] wuxia:border-[#CFC5B3] wuxia:text-[#4A5357] xianxia:border-[#2A4C5E] xianxia:text-[#B9D3D6]">
        <span>色階基準依環境部空氣品質分級標準設定</span>
        <span>{isSeedData ? '任期地圖為示範資料' : '資料來源：環境部監測站・台電發電機組'}</span>
      </div>
    </section>
  );
}
