'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Columns2, SlidersHorizontal, TrendingDown, Leaf, Flame, Award } from 'lucide-react';
import PowerTaiwanMap from './PowerTaiwanMap';
import ExpandableNote from './ExpandableNote';
import {
  comparePowerYears,
  getCountyRenewableRankings,
  getCountyRenewablesForYear,
  type PowerHistoryMixFile,
} from '@/lib/power';
import type { WorldThemeId } from '@/lib/types';

interface PowerTransitionPanelProps {
  history: PowerHistoryMixFile;
  yearA: number;
  yearB: number;
  onChangeYearA: (year: number) => void;
  onChangeYearB: (year: number) => void;
  worldTheme: WorldThemeId;
}

export default function PowerTransitionPanel({
  history,
  yearA,
  yearB,
  onChangeYearA,
  onChangeYearB,
  worldTheme,
}: PowerTransitionPanelProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const [compareMode, setCompareMode] = useState<'swipe' | 'split'>('swipe');
  const [splitPct, setSplitPct] = useState<number>(50);
  const [isDragging, setIsDragging] = useState(false);
  const [focusedCounty, setFocusedCounty] = useState<string>('彰化縣');
  const [hoveredCounty, setHoveredCounty] = useState<string | null>(null);
  const [rankingYearChoice, setRankingYearChoice] = useState<'B' | 'A'>('B');
  const [hoveredMixYear, setHoveredMixYear] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const yearsList = useMemo(() => history.years.map((y) => y.year), [history.years]);
  const comparison = useMemo(
    () => comparePowerYears(history, yearA, yearB),
    [history, yearA, yearB]
  );
  const countiesA = useMemo(
    () => getCountyRenewablesForYear(history, yearA),
    [history, yearA]
  );
  const countiesB = useMemo(
    () => getCountyRenewablesForYear(history, yearB),
    [history, yearB]
  );

  const activeCountyName = hoveredCounty ?? focusedCounty;
  const activeCountyA = countiesA[activeCountyName];
  const activeCountyB = countiesB[activeCountyName];

  const rankings = useMemo(
    () => getCountyRenewableRankings(history, rankingYearChoice === 'B' ? yearB : yearA),
    [history, rankingYearChoice, yearA, yearB]
  );
  const topRankingMW = rankings[0]?.totalMW || 1;

  const updateFromClientX = useCallback((clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.min(92, Math.max(8, raw)));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = () => setIsDragging(false);

  // 2014-2026 堆疊面積圖座標
  const areaChart = useMemo(() => {
    const W = 560;
    const H = 220;
    const padL = 40;
    const padR = 16;
    const padT = 16;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yrs = history.years;
    const xOf = (i: number) => padL + (i / Math.max(1, yrs.length - 1)) * plotW;
    const yOf = (pct: number) => padT + plotH - (Math.min(100, Math.max(0, pct)) / 100) * plotH;

    // 堆疊順序（下至上）：coal -> gas -> nuclear -> renewable -> other
    const buildBand = (
      getBottom: (y: (typeof yrs)[number]) => number,
      getTop: (y: (typeof yrs)[number]) => number
    ) => {
      const topPts = yrs
        .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(getTop(r)).toFixed(1)}`)
        .join(' ');
      const botPts = [...yrs]
        .reverse()
        .map(
          (r, revIdx) =>
            `L ${xOf(yrs.length - 1 - revIdx).toFixed(1)} ${yOf(getBottom(r)).toFixed(1)}`
        )
        .join(' ');
      return `${topPts} ${botPts} Z`;
    };

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      xOf,
      yOf,
      coalPath: buildBand(() => 0, (r) => r.coalPct),
      gasPath: buildBand((r) => r.coalPct, (r) => r.coalPct + r.gasPct),
      nuclearPath: buildBand(
        (r) => r.coalPct + r.gasPct,
        (r) => r.coalPct + r.gasPct + r.nuclearPct
      ),
      renewablePath: buildBand(
        (r) => r.coalPct + r.gasPct + r.nuclearPct,
        (r) => r.coalPct + r.gasPct + r.nuclearPct + r.renewablePct
      ),
      otherPath: buildBand(
        (r) => r.coalPct + r.gasPct + r.nuclearPct + r.renewablePct,
        () => 100
      ),
    };
  }, [history.years]);

  // 電力排碳係數折線圖座標
  const carbonChart = useMemo(() => {
    const W = 560;
    const H = 220;
    const padL = 48;
    const padR = 18;
    const padT = 18;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yrs = history.years;
    const minC = 0.4;
    const maxC = 0.57;
    const xOf = (i: number) => padL + (i / Math.max(1, yrs.length - 1)) * plotW;
    const yOf = (val: number) =>
      padT + plotH - ((Math.min(maxC, Math.max(minC, val)) - minC) / (maxC - minC)) * plotH;

    const line = yrs
      .map(
        (r, i) =>
          `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(r.carbonFactorKgPerKwh).toFixed(1)}`
      )
      .join(' ');
    const area = `${line} L ${xOf(yrs.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    return { W, H, padL, padR, padT, padB, plotW, plotH, xOf, yOf, line, area };
  }, [history.years]);

  const inspectedYearRec =
    history.years.find((y) => y.year === (hoveredMixYear ?? yearB)) ??
    history.years[history.years.length - 1];

  return (
    <div className="space-y-5" data-testid="power-transition-panel">
      {/* 1. 控制列：年份選擇 + 拉簾／並排模式切換 */}
      <section className="desk-cardstock rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
              能源轉型雙時空對比（2014–2026）
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              {yearA} 年 vs {yearB} 年・綠電版圖與排碳轉型
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 左時空年份 */}
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C2A4] bg-[#FAF2E1] px-3 py-1.5 text-[0.875rem] font-bold text-[#4A3521] castle:border-[#534370] castle:bg-[#1A1529] castle:text-[#E4D7F5] storybook:border-[#D3C4AE] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]">
              <span>左側年份</span>
              <select
                aria-label="選擇左側對比年份"
                data-testid="power-year-a-select"
                value={yearA}
                onChange={(e) => onChangeYearA(Number(e.target.value))}
                className="bg-transparent font-mono font-bold outline-none"
              >
                {yearsList.map((yr) => (
                  <option key={yr} value={yr} className="bg-[#FAF2E1] text-[#2B1F15] castle:bg-[#1A1529] castle:text-[#E4D7F5] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]">
                    {yr} 年
                  </option>
                ))}
              </select>
            </label>

            {/* 右時空年份 */}
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C2A4] bg-[#FAF2E1] px-3 py-1.5 text-[0.875rem] font-bold text-[#4A3521] castle:border-[#534370] castle:bg-[#1A1529] castle:text-[#E4D7F5] storybook:border-[#D3C4AE] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]">
              <span>右側年份</span>
              <select
                aria-label="選擇右側對比年份"
                data-testid="power-year-b-select"
                value={yearB}
                onChange={(e) => onChangeYearB(Number(e.target.value))}
                className="bg-transparent font-mono font-bold outline-none"
              >
                {yearsList.map((yr) => (
                  <option key={yr} value={yr} className="bg-[#FAF2E1] text-[#2B1F15] castle:bg-[#1A1529] castle:text-[#E4D7F5] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]">
                    {yr} 年
                  </option>
                ))}
              </select>
            </label>

            {/* 拉簾 / 並排切換 */}
            <div
              role="group"
              aria-label="切換對比模式"
              className="inline-flex rounded-lg border border-[#CDBB9B] bg-[#EFE3CC] p-0.5 castle:border-[#534370] castle:bg-[#151024] storybook:border-[#D3C4AE] storybook:bg-[#EFE6D4] wuxia:border-[#CFC5B3] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
            >
              <button
                type="button"
                onClick={() => setCompareMode('swipe')}
                aria-pressed={compareMode === 'swipe'}
                data-testid="power-compare-mode-swipe"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[0.875rem] font-bold transition-colors ${
                  compareMode === 'swipe'
                    ? 'bg-[#2C1E14] text-[#FCE6BA] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'text-[#614A34] hover:text-[#2B1F15] castle:text-[#B5A7CC] storybook:text-[#5B483D] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>拉簾滑桿</span>
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('split')}
                aria-pressed={compareMode === 'split'}
                data-testid="power-compare-mode-split"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[0.875rem] font-bold transition-colors ${
                  compareMode === 'split'
                    ? 'bg-[#2C1E14] text-[#FCE6BA] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'text-[#614A34] hover:text-[#2B1F15] castle:text-[#B5A7CC] storybook:text-[#5B483D] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>左右並排</span>
              </button>
            </div>
          </div>
        </div>

        {/* 關鍵轉型摘要 4 指標卡 */}
        {comparison ? (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-3 castle:border-[#3D3157] castle:bg-[#171225] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
              <div className="flex items-center justify-between text-[0.875rem] text-[#735B43] castle:text-[#B0A2C9] xianxia:text-[#B9D3D6]">
                <span>燃煤發電占比</span>
                <Flame className="h-4 w-4 text-[#8C4D36] castle:text-[#E07A5F] xianxia:text-[#FFAE99]" />
              </div>
              <p className="mt-1 font-mono text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] xianxia:text-[#EFF6F6]">
                {comparison.yearA.coalPct}% ➔ {comparison.yearB.coalPct}%
              </p>
              <p className="text-[0.875rem] font-semibold text-[#1F6F54] castle:text-[#34D399] xianxia:text-[#7CE0C3]">
                {comparison.coalDeltaPct > 0 ? '+' : ''}
                {comparison.coalDeltaPct} 個百分點
              </p>
            </div>

            <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-3 castle:border-[#3D3157] castle:bg-[#171225] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
              <div className="flex items-center justify-between text-[0.875rem] text-[#735B43] castle:text-[#B0A2C9] xianxia:text-[#B9D3D6]">
                <span>再生能源占比</span>
                <Leaf className="h-4 w-4 text-[#2E7D6B] castle:text-[#34D399] xianxia:text-[#7CE0C3]" />
              </div>
              <p className="mt-1 font-mono text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] xianxia:text-[#EFF6F6]">
                {comparison.yearA.renewablePct}% ➔ {comparison.yearB.renewablePct}%
              </p>
              <p className="text-[0.875rem] font-semibold text-[#1F6F54] castle:text-[#34D399] xianxia:text-[#7CE0C3]">
                容量成長 {comparison.renewableGrowthRatio} 倍
              </p>
            </div>

            <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-3 castle:border-[#3D3157] castle:bg-[#171225] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
              <div className="flex items-center justify-between text-[0.875rem] text-[#735B43] castle:text-[#B0A2C9] xianxia:text-[#B9D3D6]">
                <span>燃氣發電占比</span>
                <SlidersHorizontal className="h-4 w-4 text-[#2B6E9E] castle:text-[#38BDF8] xianxia:text-[#8BD3E6]" />
              </div>
              <p className="mt-1 font-mono text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] xianxia:text-[#EFF6F6]">
                {comparison.yearA.gasPct}% ➔ {comparison.yearB.gasPct}%
              </p>
              <p className="text-[0.875rem] font-semibold text-[#2B6E9E] castle:text-[#38BDF8] xianxia:text-[#8BD3E6]">
                {comparison.gasDeltaPct > 0 ? '+' : ''}
                {comparison.gasDeltaPct} 個百分點
              </p>
            </div>

            <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-3 castle:border-[#3D3157] castle:bg-[#171225] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
              <div className="flex items-center justify-between text-[0.875rem] text-[#735B43] castle:text-[#B0A2C9] xianxia:text-[#B9D3D6]">
                <span>電力排碳係數</span>
                <TrendingDown className="h-4 w-4 text-[#2E7D6B] castle:text-[#34D399] xianxia:text-[#7CE0C3]" />
              </div>
              <p className="mt-1 font-mono text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] xianxia:text-[#EFF6F6]">
                {comparison.yearA.carbonFactorKgPerKwh} ➔ {comparison.yearB.carbonFactorKgPerKwh}
              </p>
              <p className="text-[0.875rem] font-semibold text-[#1F6F54] castle:text-[#34D399] xianxia:text-[#7CE0C3]">
                每度電 {comparison.carbonDeltaPct}%（kg CO₂e）
              </p>
            </div>
          </div>
        ) : null}
      </section>

      {/* 2. 主視覺區：地圖對比 + 右側縣市綠電差異手札與 22 縣市排行 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 左側地圖對比（7 欄） */}
        <div className="lg:col-span-7">
          {compareMode === 'swipe' ? (
            <div className="desk-cardstock rounded-2xl p-3 sm:p-4">
              <div
                ref={stageRef}
                data-testid="power-swipe-stage"
                className="relative mx-auto max-w-[540px] touch-none select-none overflow-hidden rounded-2xl"
              >
                {/* 底層：右側年份 (yearB) */}
                <PowerTaiwanMap
                  mapId="power-swipe-b"
                  mode="history"
                  worldTheme={worldTheme}
                  countyRenewables={countiesB}
                  badgeText={`${yearB} 年・${(comparison?.yearB.totalRenewableMW ?? 0).toLocaleString()} MW`}
                  badgePosition="right"
                  hideFooterNote
                  selectedCounty={focusedCounty}
                  hoveredCounty={hoveredCounty}
                  onSelectCounty={setFocusedCounty}
                  onHoverCounty={setHoveredCounty}
                  mapAriaLabel={`${yearB} 年全臺各縣市再生能源裝置容量地圖`}
                />

                {/* 上層裁切：左側年份 (yearA) */}
                <div
                  className="pointer-events-none absolute inset-0 z-10"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <PowerTaiwanMap
                    mapId="power-swipe-a"
                    mode="history"
                    worldTheme={worldTheme}
                    countyRenewables={countiesA}
                    badgeText={`${yearA} 年・${(comparison?.yearA.totalRenewableMW ?? 0).toLocaleString()} MW`}
                    badgePosition="left"
                    hideFooterNote
                    selectedCounty={focusedCounty}
                    hoveredCounty={hoveredCounty}
                    interactive={false}
                    mapAriaLabel={`${yearA} 年全臺各縣市再生能源裝置容量地圖`}
                  />
                </div>

                {/* 黃銅 / 鍛鐵拉簾滑桿 */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="左右拖曳拉簾比較兩年份全臺再生能源分布"
                  aria-valuemin={8}
                  aria-valuemax={92}
                  aria-valuenow={Math.round(splitPct)}
                  data-testid="power-swipe-handle"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(8, p - 4));
                    if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(92, p + 4));
                  }}
                  style={{ left: `${splitPct}%` }}
                  className="absolute inset-y-0 z-20 -ml-4 flex w-8 cursor-ew-resize items-center justify-center focus:outline-none"
                >
                  <div
                    className={`h-full w-0.5 shadow-md ${
                      isCastle
                        ? 'bg-gradient-to-b from-[#D8B878] via-[#FACC15] to-[#D8B878]'
                        : isStorybook
                          ? 'bg-gradient-to-b from-[#7A5C48] via-[#F4B956] to-[#7A5C48]'
                          : isWuxia
                            ? 'bg-gradient-to-b from-[#1F2426] via-[#B83B2E] to-[#1F2426]'
                            : isXianxia
                              ? 'bg-gradient-to-b from-[#47B89B] via-[#F2C96B] to-[#47B89B]'
                              : 'bg-gradient-to-b from-[#8C5B24] via-[#F0C878] to-[#8C5B24]'
                    }`}
                  />
                  <div
                    className={`absolute flex h-10 w-10 items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-lg ${
                      isCastle
                        ? 'border-[#E6C885] bg-[#1C142D] text-[#F8E2B0]'
                        : isStorybook
                          ? 'border-[#FDF9F0] bg-[#4E6B58] text-[#FDF9F0]'
                          : isWuxia
                            ? 'border-[#FAF6EE] bg-[#B83B2E] text-[#FAF6EE] shadow-none'
                            : isXianxia
                              ? 'border-[#D8B872] bg-[#152936] text-[#F2C96B]'
                              : 'border-[#F7DFAA] bg-[#3B2615] text-[#FCE6BA]'
                    }`}
                  >
                    ⇄
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-[0.875rem] leading-relaxed text-[#6B543E] castle:text-[#B1A2C9] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                左右拖曳拉簾對比 {yearA} 與 {yearB} 年綠電版圖，點擊縣市看細節。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="desk-cardstock rounded-2xl p-3">
                <PowerTaiwanMap
                  mapId="power-split-a"
                  mode="history"
                  worldTheme={worldTheme}
                  countyRenewables={countiesA}
                  badgeText={`${yearA} 年`}
                  yearLabel={`${(comparison?.yearA.totalRenewableMW ?? 0).toLocaleString()} MW`}
                  selectedCounty={focusedCounty}
                  hoveredCounty={hoveredCounty}
                  onSelectCounty={setFocusedCounty}
                  onHoverCounty={setHoveredCounty}
                />
              </div>
              <div className="desk-cardstock rounded-2xl p-3">
                <PowerTaiwanMap
                  mapId="power-split-b"
                  mode="history"
                  worldTheme={worldTheme}
                  countyRenewables={countiesB}
                  badgeText={`${yearB} 年`}
                  yearLabel={`${(comparison?.yearB.totalRenewableMW ?? 0).toLocaleString()} MW`}
                  selectedCounty={focusedCounty}
                  hoveredCounty={hoveredCounty}
                  onSelectCounty={setFocusedCounty}
                  onHoverCounty={setHoveredCounty}
                />
              </div>
            </div>
          )}
        </div>

        {/* 右側：固定高度縣市綠電對比卡 + 22 縣市再生能源排行（5 欄） */}
        <div className="space-y-4 lg:col-span-5">
          {/* 選定縣市雙年細項對照（Zero-CLS） */}
          <div
            data-testid="power-county-delta-card"
            className="desk-cardstock rounded-2xl p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] xianxia:text-[#F2C96B]">
                  鎖定縣市再生能源變遷
                </p>
                <h3 className="font-serif text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] xianxia:text-[#EFF6F6]">
                  {activeCountyName}
                </h3>
              </div>
              {activeCountyB ? (
                <span className="rounded-lg border border-[#2E7D6B]/45 bg-[#E6F4EE] px-2.5 py-1 text-[0.8125rem] font-bold text-[#1B5C49] castle:border-[#34D399]/50 castle:bg-[#13332B] castle:text-[#6EE7B7] xianxia:border-[#47B89B]/55 xianxia:bg-[#123736] xianxia:text-[#7CE0C3]">
                  主力：{activeCountyB.dominantSource}
                </span>
              ) : null}
            </div>

            {activeCountyA && activeCountyB ? (
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2.5 castle:border-[#3D3157] castle:bg-[#171225] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                    <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] xianxia:text-[#B9D3D6]">{yearA} 年</p>
                    <p className="font-mono text-[0.9375rem] font-bold text-[#2B1F15] castle:text-[#F6E8CC] xianxia:text-[#EFF6F6]">
                      {activeCountyA.totalMW.toLocaleString()} MW
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2.5 castle:border-[#3D3157] castle:bg-[#171225] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                    <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] xianxia:text-[#B9D3D6]">{yearB} 年</p>
                    <p className="font-mono text-[0.9375rem] font-bold text-[#1F6F54] castle:text-[#34D399] xianxia:text-[#7CE0C3]">
                      {activeCountyB.totalMW.toLocaleString()} MW
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2.5 castle:border-[#3D3157] castle:bg-[#171225] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                    <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] xianxia:text-[#B9D3D6]">淨增減</p>
                    <p className="font-mono text-[0.9375rem] font-bold text-[#B05C19] castle:text-[#FACC15] xianxia:text-[#F2C96B]">
                      {activeCountyB.totalMW - activeCountyA.totalMW >= 0 ? '+' : ''}
                      {(activeCountyB.totalMW - activeCountyA.totalMW).toLocaleString()} MW
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[0.875rem] text-[#5E4732] castle:text-[#C4B7DC] xianxia:text-[#CBE0E3]">
                  <div>☀️ 光電：{activeCountyB.solarMW.toLocaleString()} MW</div>
                  <div>🌬️ 風力：{activeCountyB.windMW.toLocaleString()} MW</div>
                  <div>💧 水力：{activeCountyB.hydroMW.toLocaleString()} MW</div>
                </div>
              </div>
            ) : null}
          </div>

          {/* 22 縣市再生能源裝置容量排行榜卡片 */}
          <div
            data-testid="power-county-ranking-card"
            className="desk-cardstock rounded-2xl p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Award className="h-4 w-4 text-[#B57B20] castle:text-[#FACC15] xianxia:text-[#F2C96B]" />
                <h3 className="font-serif text-base font-bold text-[#2B1F15] castle:text-[#F6E8CC] xianxia:text-[#EFF6F6]">
                  全臺 22 縣市綠電排行榜
                </h3>
              </div>
              <div className="inline-flex rounded-md border border-[#D4C2A4] bg-[#F3E7D2] p-0.5 text-[0.8125rem] castle:border-[#4D3D6B] castle:bg-[#151024] storybook:border-[#D3C4AE] storybook:bg-[#EFE6D4] wuxia:border-[#CFC5B3] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]">
                <button
                  type="button"
                  onClick={() => setRankingYearChoice('A')}
                  className={`rounded px-2.5 py-0.5 font-mono font-bold ${
                    rankingYearChoice === 'A'
                      ? 'bg-[#2B1E14] text-[#FCE6BA] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'text-[#6A533C] castle:text-[#A99BC2] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]'
                  }`}
                >
                  {yearA}
                </button>
                <button
                  type="button"
                  onClick={() => setRankingYearChoice('B')}
                  className={`rounded px-2.5 py-0.5 font-mono font-bold ${
                    rankingYearChoice === 'B'
                      ? 'bg-[#2B1E14] text-[#FCE6BA] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'text-[#6A533C] castle:text-[#A99BC2] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]'
                  }`}
                >
                  {yearB}
                </button>
              </div>
            </div>

            <div className="mt-3 max-h-[340px] space-y-2 overflow-y-auto pr-1">
              {rankings.map((item, idx) => {
                const solarW = (item.solarMW / topRankingMW) * 100;
                const windW = (item.windMW / topRankingMW) * 100;
                const hydroW = (item.hydroMW / topRankingMW) * 100;
                const isSelected = focusedCounty === item.county;
                return (
                  <button
                    key={item.county}
                    type="button"
                    onClick={() => setFocusedCounty(item.county)}
                    className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-[#B47024] bg-[#F7E8CC] castle:border-[#D8B878] castle:bg-[#271F3D] storybook:border-[#4E6B58] storybook:bg-[#EDF3EE] wuxia:border-[#B83B2E] wuxia:bg-[#F5EBE7] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457]'
                        : 'border-transparent bg-[#FAF4E7]/70 hover:border-[#D7C4A5] castle:bg-[#181326]/80 castle:hover:border-[#4B3C68] storybook:bg-[#FAF5EB] storybook:hover:border-[#C5B49C] wuxia:bg-[#FAF6EE] wuxia:hover:border-[#CFC5B3] xianxia:bg-[#10222E]/85 xianxia:hover:border-[#2E5466]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[0.875rem]">
                      <span className="font-bold text-[#2B1F15] castle:text-[#F4E7CA] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        <span className="mr-1.5 inline-block w-6 font-mono text-[#8A6D4E] castle:text-[#9D8EC0] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#9EC2C7]">
                          #{idx + 1}
                        </span>
                        {item.county}
                      </span>
                      <span className="font-mono font-bold text-[#1F6F54] castle:text-[#6EE7B7] storybook:text-[#355A44] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
                        {item.totalMW.toLocaleString()} MW
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-[#E6DAC2] castle:bg-[#2A223E] storybook:bg-[#E7DEC9] wuxia:bg-[#E2D9C8] xianxia:bg-[#1B3A4B]">
                      <div
                        style={{ width: `${solarW}%` }}
                        className="bg-[#D69E2E] castle:bg-[#FACC15] storybook:bg-[#E8B349] wuxia:bg-[#C4A882] xianxia:bg-[#F2C96B]"
                        title={`太陽能 ${item.solarMW} MW`}
                      />
                      <div
                        style={{ width: `${windW}%` }}
                        className="bg-[#2E7D6B] castle:bg-[#34D399] storybook:bg-[#5B9880] wuxia:bg-[#4D7A6E] xianxia:bg-[#47B89B]"
                        title={`風力 ${item.windMW} MW`}
                      />
                      <div
                        style={{ width: `${hydroW}%` }}
                        className="bg-[#4B86B4] castle:bg-[#60A5FA] storybook:bg-[#6B9FC0] wuxia:bg-[#5B7B8C] xianxia:bg-[#6BC5D8]"
                        title={`水力 ${item.hydroMW} MW`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 3. 下方雙圖表：2014–2026 發電結構堆疊面積圖 + 電力排碳係數趨勢折線圖 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 堆疊面積圖 */}
        <section
          data-testid="power-stacked-mix-chart"
          className="desk-cardstock rounded-2xl p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] xianxia:text-[#F2C96B]">
                歷年發電結構演變（2014–2026）
              </p>
              <h3 className="font-serif text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] xianxia:text-[#EFF6F6]">
                核能退場・減煤增氣・綠電倍增堆疊圖
              </h3>
            </div>
            <div className="rounded-lg border border-[#DBC9AA] bg-[#FAF2E2] px-2.5 py-1 font-mono text-[0.8125rem] text-[#3F2D1D] castle:border-[#4D3D6B] castle:bg-[#171225] castle:text-[#E7DAF8] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]">
              {inspectedYearRec.year}：煤{inspectedYearRec.coalPct}% / 氣{inspectedYearRec.gasPct}% / 綠{inspectedYearRec.renewablePct}% / 核{inspectedYearRec.nuclearPct}%
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${areaChart.W} ${areaChart.H}`}
              role="img"
              aria-label="2014 至 2026 年臺灣發電結構堆疊面積圖"
              className="h-auto w-full min-w-[440px]"
            >
              {[0, 25, 50, 75, 100].map((pct) => (
                <g key={pct}>
                  <line
                    x1={areaChart.padL}
                    y1={areaChart.yOf(pct)}
                    x2={areaChart.W - areaChart.padR}
                    y2={areaChart.yOf(pct)}
                    stroke={isCastle ? '#33284A' : isStorybook ? '#DDD0BC' : isWuxia ? '#D7CEBD' : isXianxia ? '#224254' : '#E2D3B8'}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={areaChart.padL - 6}
                    y={areaChart.yOf(pct) + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                    fill={isCastle ? '#9E8FBC' : isStorybook ? '#635044' : isWuxia ? '#4A5357' : isXianxia ? '#B9D3D6' : '#7B6650'}
                  >
                    {pct}%
                  </text>
                </g>
              ))}

              <path
                d={areaChart.coalPath}
                fill={isCastle ? '#C45C4B' : isStorybook ? '#9C6D58' : isWuxia ? '#4A5357' : isXianxia ? '#C96A58' : '#7D5446'}
                opacity="0.86"
              />
              <path
                d={areaChart.gasPath}
                fill={isCastle ? '#2589BD' : isStorybook ? '#5B8EA8' : isWuxia ? '#5B7B8C' : isXianxia ? '#4BA8C7' : '#3574A3'}
                opacity="0.86"
              />
              <path
                d={areaChart.nuclearPath}
                fill={isCastle ? '#9B63CF' : isStorybook ? '#967B9B' : isWuxia ? '#7D6A7B' : isXianxia ? '#9E7CD6' : '#85588A'}
                opacity="0.84"
              />
              <path
                d={areaChart.renewablePath}
                fill={isCastle ? '#26A67B' : isStorybook ? '#5B9880' : isWuxia ? '#4D7A6E' : isXianxia ? '#47B89B' : '#32896B'}
                opacity="0.9"
              />
              <path
                d={areaChart.otherPath}
                fill={isCastle ? '#B08938' : isStorybook ? '#C48A5A' : isWuxia ? '#C4A882' : isXianxia ? '#D8B872' : '#C7A05D'}
                opacity="0.72"
              />

              {history.years.map((yr, i) => {
                const x = areaChart.xOf(i);
                const isSelectedPair = yr.year === yearA || yr.year === yearB;
                return (
                  <g key={yr.year}>
                    {i % 2 === 0 || yr.year === 2026 ? (
                      <text
                        x={x}
                        y={areaChart.H - 8}
                        textAnchor="middle"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                        fontWeight={isSelectedPair ? '700' : '500'}
                        fill={
                          isSelectedPair
                            ? isCastle
                              ? '#FACC15'
                              : isStorybook
                                ? '#C8533C'
                                : isWuxia
                                  ? '#B83B2E'
                                  : isXianxia
                                    ? '#F2C96B'
                                    : '#9B4812'
                            : isCastle
                              ? '#9E8FBC'
                              : isStorybook
                                ? '#635044'
                                : isWuxia
                                  ? '#4A5357'
                                  : isXianxia
                                    ? '#B9D3D6'
                                    : '#7B6650'
                        }
                      >
                        {yr.year}
                      </text>
                    ) : null}
                    <rect
                      x={x - areaChart.plotW / 26}
                      y={areaChart.padT}
                      width={areaChart.plotW / 13}
                      height={areaChart.plotH}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredMixYear(yr.year)}
                      onMouseLeave={() => setHoveredMixYear(null)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[0.8125rem] text-[#5F4A36] castle:text-[#B9ABD1] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#CBE0E3]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#7D5446] castle:bg-[#C45C4B] storybook:bg-[#9C6D58] wuxia:bg-[#4A5357] xianxia:bg-[#C96A58]" /> 燃煤
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#3574A3] castle:bg-[#2589BD] storybook:bg-[#5B8EA8] wuxia:bg-[#5B7B8C] xianxia:bg-[#4BA8C7]" /> 燃氣
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#85588A] castle:bg-[#9B63CF] storybook:bg-[#967B9B] wuxia:bg-[#7D6A7B] xianxia:bg-[#9E7CD6]" /> 核能
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#32896B] castle:bg-[#26A67B] storybook:bg-[#5B9880] wuxia:bg-[#4D7A6E] xianxia:bg-[#47B89B]" /> 再生能源
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#C7A05D] castle:bg-[#B08938] storybook:bg-[#C48A5A] wuxia:bg-[#C4A882] xianxia:bg-[#D8B872]" /> 汽電／抽蓄其他
            </span>
          </div>
        </section>

        {/* 電力排碳係數趨勢折線圖 */}
        <section
          data-testid="power-carbon-factor-chart"
          className="desk-cardstock rounded-2xl p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
                每度電排碳量追蹤（kg CO₂e / kWh）
              </p>
              <h3 className="font-serif text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                電力排碳係數長期趨勢曲線
              </h3>
            </div>
            <span className="rounded-lg border border-[#2E7D6B]/45 bg-[#E6F4EE] px-2.5 py-1 font-mono text-[0.8125rem] font-bold text-[#1B5C49] castle:border-[#34D399]/50 castle:bg-[#13332B] castle:text-[#6EE7B7] storybook:border-[#6F8E78] storybook:bg-[#E7F1E9] storybook:text-[#2A4D38] wuxia:border-[#4D7A6E]/55 wuxia:bg-[#E7F0EC] wuxia:text-[#2D574C] xianxia:border-[#47B89B]/55 xianxia:bg-[#123736] xianxia:text-[#7CE0C3]">
              {history.years[history.years.length - 1]?.year ?? 2026} 預估{' '}
              {(history.years[history.years.length - 1]?.carbonFactorKgPerKwh ?? 0.432).toFixed(3)} kg
            </span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${carbonChart.W} ${carbonChart.H}`}
              role="img"
              aria-label="2014 至 2026 年臺灣電力排碳係數趨勢折線圖"
              className="h-auto w-full min-w-[440px]"
            >
              {[0.42, 0.46, 0.5, 0.54].map((val) => (
                <g key={val}>
                  <line
                    x1={carbonChart.padL}
                    y1={carbonChart.yOf(val)}
                    x2={carbonChart.W - carbonChart.padR}
                    y2={carbonChart.yOf(val)}
                    stroke={isCastle ? '#33284A' : isStorybook ? '#DDD0BC' : isWuxia ? '#D7CEBD' : isXianxia ? '#224254' : '#E2D3B8'}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={carbonChart.padL - 8}
                    y={carbonChart.yOf(val) + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                    fill={isCastle ? '#9E8FBC' : isStorybook ? '#635044' : isWuxia ? '#4A5357' : isXianxia ? '#B9D3D6' : '#7B6650'}
                  >
                    {val.toFixed(2)}
                  </text>
                </g>
              ))}

              <path
                d={carbonChart.area}
                fill={isCastle ? '#34D399' : isStorybook ? '#6F8E78' : isWuxia ? '#4D7A6E' : isXianxia ? '#47B89B' : '#2E7D6B'}
                opacity={isCastle ? '0.16' : isXianxia ? '0.18' : '0.2'}
              />
              <path
                d={carbonChart.line}
                fill="none"
                stroke={isCastle ? '#34D399' : isStorybook ? '#4E6B58' : isWuxia ? '#2D574C' : isXianxia ? '#7CE0C3' : '#1F6F54'}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {history.years.map((yr, i) => {
                const cx = carbonChart.xOf(i);
                const cy = carbonChart.yOf(yr.carbonFactorKgPerKwh);
                const isEdge = yr.year === yearA || yr.year === yearB;
                return (
                  <g key={yr.year}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isEdge ? 5 : 3.2}
                      fill={
                        isEdge
                          ? isCastle
                            ? '#FACC15'
                            : isStorybook
                              ? '#E06B53'
                              : isWuxia
                                ? '#B83B2E'
                                : isXianxia
                                  ? '#F2C96B'
                                  : '#C25E1A'
                          : isCastle
                            ? '#6EE7B7'
                            : isStorybook
                              ? '#4E6B58'
                              : isWuxia
                                ? '#4D7A6E'
                                : isXianxia
                                  ? '#7CE0C3'
                                  : '#1F6F54'
                      }
                      stroke={isCastle ? '#151024' : isXianxia ? '#0E1E29' : isWuxia ? '#FAF6EE' : '#FDF9F0'}
                      strokeWidth="1.5"
                    />
                    {i % 2 === 0 || yr.year === 2026 ? (
                      <text
                        x={cx}
                        y={carbonChart.H - 8}
                        textAnchor="middle"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                        fill={isCastle ? '#9E8FBC' : isStorybook ? '#635044' : isWuxia ? '#4A5357' : isXianxia ? '#B9D3D6' : '#7B6650'}
                      >
                        {yr.year}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          </div>
          <p className="mt-2.5 text-[0.875rem] leading-relaxed text-[#5F4A36] castle:text-[#C4B7DC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#CBE0E3]">
            <strong className="text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              排碳走低：
            </strong>
            減煤增氣與綠電併網，使每度電碳排逐年下降。
          </p>
          <ExpandableNote
            expandLabel="展開排碳係數詳細說明"
            collapseLabel="收合排碳係數詳細說明"
            testId="power-carbon-note"
            className="mt-2"
          >
            <p className="text-[0.875rem] leading-relaxed text-[#574331] castle:text-[#CEC3DE] xianxia:text-[#CBE0E3]">
              電力排碳係數衡量每發一度電平均排放的二氧化碳當量。隨著燃煤占比從{' '}
              {history.years[0]?.year ?? 2014} 年 {history.years[0]?.coalPct ?? 46.9}% 下修至{' '}
              {history.years[history.years.length - 1]?.year ?? 2026} 年約{' '}
              {history.years[history.years.length - 1]?.coalPct ?? 31.8}%，加上風光綠電併網，整體電網碳排強度呈現明確下降趨勢。
            </p>
          </ExpandableNote>
        </section>
      </div>
    </div>
  );
}
