'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  CalendarRange,
  Cigarette,
  Gauge,
  Microscope,
  Scale,
  Snowflake,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  POLLUTANT_CONFIGS,
  formatPollutantValue,
  getPollutantColor,
} from '@/lib/air-quality';
import {
  ALL_MONTHS,
  WINTER_MONTHS,
  buildTermSnapshotForMap,
  computeSubPeriodComparison,
  computeTermComparison,
  getAlignedTermMetricValue,
  rankCountiesByExcessImprovement,
} from '@/lib/analytics';
import {
  ACCUMULATING_TERM,
  isAccumulatingTerm,
  isSeedAggregate,
  toStatTermId,
} from '@/lib/currentTerm';
import { TERMS_AGGREGATE } from '@/lib/dataset';
import { getCitizenMapVisual, getGoodAirScoreColor } from '@/lib/healthMetrics';
import type {
  AirQualityZoneId,
  DataIndexFile,
  MapLayerToggles,
  PaletteMode,
  PollutantReading,
  SeasonAlignMode,
  SelectableTermId,
  TermMetricKey,
  TermPerspective,
  TermsAggregateFile,
  WorldThemeId,
} from '@/lib/types';
import { useCurrentTermProgress } from '@/hooks/useCurrentTermProgress';
import { AccumulatingTermCard, TermComparisonLockedNotice } from './AccumulatingTermCards';
import WatercolorMap from './WatercolorMap';
import ExpandableNote from './ExpandableNote';
import SeedDataBadge from './SeedDataBadge';

interface MayoralTermDuelProps {
  termA: SelectableTermId;
  termB: SelectableTermId;
  dataIndex: DataIndexFile;
  termMetric: TermMetricKey;
  termCitizenMetric: 'score' | 'cigs';
  termPerspective: TermPerspective;
  seasonMode: SeasonAlignMode;
  selectedMonths: number[];
  palette: PaletteMode;
  worldTheme?: WorldThemeId;
  layers: MapLayerToggles;
  zone: AirQualityZoneId;
  selectedCounty: string;
  hoveredCounty: string | null;
  onChangeTermA: (t: SelectableTermId) => void;
  onChangeTermB: (t: SelectableTermId) => void;
  onViewToday: () => void;
  onChangeTermMetric: (m: TermMetricKey) => void;
  onChangeTermCitizenMetric: (m: 'score' | 'cigs') => void;
  onChangeTermPerspective: (p: TermPerspective) => void;
  onChangeSeasonMode: (s: SeasonAlignMode) => void;
  onChangeSelectedMonths: (months: number[]) => void;
  onSelectCounty: (county: string) => void;
  onHoverCounty: (county: string | null) => void;
}

const CITIZEN_TERM_METRIC_OPTIONS: { key: 'score' | 'cigs'; label: string }[] = [
  { key: 'score', label: '好空氣分數' },
  { key: 'cigs', label: '等效吸菸支數' },
];

const TERM_METRIC_OPTIONS: { key: TermMetricKey; label: string; unit: string }[] = [
  { key: 'pm25', label: 'PM2.5', unit: 'µg/m³' },
  { key: 'aqi', label: 'AQI', unit: '指標值' },
  { key: 'o3', label: 'O3（8 小時）', unit: 'ppb' },
];

const SEASON_OPTIONS: { id: SeasonAlignMode; label: string; desc: string }[] = [
  { id: 'full', label: '全年全期', desc: '1–12月完整年度均值' },
  { id: 'winter', label: '秋冬空污季 (10–3月)', desc: '聚焦東北季風空污好發季' },
  { id: 'months', label: '同月份對照', desc: '自選月份消除跨季偏差' },
];

const IS_HISTORY_SEED = isSeedAggregate(TERMS_AGGREGATE);
const LAST_DATA_DATE = TERMS_AGGREGATE.termsMeta[TERMS_AGGREGATE.termsMeta.length - 1].dataEnd;

/** 統計沒有涵蓋到任期結束時，標明資料到哪一天 */
function DataEndTag({ term }: { term?: TermsAggregateFile['termsMeta'][number] }) {
  if (!term || term.dataEnd >= term.end) return null;
  return (
    <span
      className="rounded-md border border-[#C08D42]/60 bg-[#F3E5CA] px-1.5 py-0.5 text-[0.8125rem] font-semibold text-[#6F4B18] castle:border-[#C9A66B]/60 castle:bg-[#2F2149] castle:text-[#F6E2B3] xianxia:border-[#D8B872]/60 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]"
      data-testid="term-data-end"
    >
      資料到 {term.dataEnd}
    </span>
  );
}

function formatMonthList(months: number[]): string {
  return `${months.join('、')} 月`;
}

/**
 * Handmade archival cardstock / obsidian grimoire SVG curve comparing Term A vs Term B across Jan–Dec.
 */
function MonthlySeasonalitySvg({
  monthlyA,
  monthlyB,
  termALabel,
  termBLabel,
  unit,
  seasonMode,
  selectedMonths,
  decimals = 0,
  isCastle = false,
  isStorybook = false,
  isWuxia = false,
  isXianxia = false,
}: {
  monthlyA: number[];
  monthlyB: number[];
  termALabel: string;
  termBLabel: string;
  unit: string;
  seasonMode: SeasonAlignMode;
  selectedMonths: number[];
  decimals?: number;
  isCastle?: boolean;
  isStorybook?: boolean;
  isWuxia?: boolean;
  isXianxia?: boolean;
}) {
  const width = 460;
  const height = 176;
  const padL = 44;
  const padR = 16;
  const padT = 20;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const rawMax = Math.max(...monthlyA, ...monthlyB, decimals > 0 ? 0.5 : 10);
  const maxVal = rawMax * 1.16;
  const minVal = Math.max(0, Math.min(...monthlyA, ...monthlyB) * 0.72);
  const span = Math.max(decimals > 0 ? 0.2 : 1, maxVal - minVal);

  const xForMonth = (idx: number) => padL + (idx / 11) * plotW;
  const yForVal = (v: number) => padT + plotH - ((v - minVal) / span) * plotH;

  const pathA = monthlyA
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${xForMonth(i).toFixed(1)},${yForVal(v).toFixed(1)}`)
    .join(' ');
  const pathB = monthlyB
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${xForMonth(i).toFixed(1)},${yForVal(v).toFixed(1)}`)
    .join(' ');

  const activeSet = new Set(
    seasonMode === 'winter'
      ? WINTER_MONTHS
      : seasonMode === 'months'
        ? selectedMonths
        : ALL_MONTHS
  );

  const strokeA = isCastle ? '#FF8566' : isStorybook ? '#E06B53' : isWuxia ? '#B83B2E' : isXianxia ? '#FFAE99' : '#A85A3B';
  const strokeB = isCastle ? '#4ADEA8' : isStorybook ? '#4E6B58' : isWuxia ? '#4D7A6E' : isXianxia ? '#7CE0C3' : '#2E6B52';

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-4 border-t-2 border-dashed"
              style={{ borderColor: strokeA }}
            />
            <span>{termALabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4" style={{ backgroundColor: strokeB }} />
            <span>{termBLabel}</span>
          </span>
        </div>
        <span className="font-mono">{unit}</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label={`${termALabel} 與 ${termBLabel} 逐月濃度對比曲線`}
      >
        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          rx="4"
          fill={isCastle ? '#120E1D' : isStorybook ? '#FAF5EB' : isWuxia ? '#FAF6EE' : isXianxia ? '#10222E' : '#FBF7EE'}
          stroke={isCastle ? '#4D3F68' : isStorybook ? '#C9B9A6' : isWuxia ? '#C5BBA8' : isXianxia ? '#2E5466' : '#DFD1B8'}
          strokeWidth="1"
        />

        {/* Highlight winter air-pollution season bands (Jan-Mar & Oct-Dec) */}
        <rect
          x={padL}
          y={padT}
          width={xForMonth(2.4) - padL}
          height={plotH}
          fill={isCastle ? '#9D6BFF' : isStorybook ? '#E8C973' : isWuxia ? '#8D989C' : isXianxia ? '#47B89B' : '#B3833A'}
          opacity={isCastle ? '0.14' : isStorybook ? '0.2' : isWuxia ? '0.16' : isXianxia ? '0.15' : '0.11'}
        />
        <rect
          x={xForMonth(8.6)}
          y={padT}
          width={padL + plotW - xForMonth(8.6)}
          height={plotH}
          fill={isCastle ? '#9D6BFF' : isStorybook ? '#E8C973' : isWuxia ? '#8D989C' : isXianxia ? '#47B89B' : '#B3833A'}
          opacity={isCastle ? '0.14' : isStorybook ? '0.2' : isWuxia ? '0.16' : isXianxia ? '0.15' : '0.11'}
        />
        <text
          x={xForMonth(1)}
          y={padT + 13}
          textAnchor="middle"
          fontSize="11"
          fill={isCastle ? '#D8B878' : isStorybook ? '#6B4812' : isWuxia ? '#4A5357' : isXianxia ? '#F2C96B' : '#8A6128'}
        >
          冬春空污季
        </text>
        <text
          x={xForMonth(10)}
          y={padT + 13}
          textAnchor="middle"
          fontSize="11"
          fill={isCastle ? '#D8B878' : isStorybook ? '#6B4812' : isWuxia ? '#4A5357' : isXianxia ? '#F2C96B' : '#8A6128'}
        >
          秋冬空污季
        </text>

        {[0.25, 0.5, 0.75].map((r) => (
          <line
            key={r}
            x1={padL}
            y1={padT + plotH * r}
            x2={padL + plotW}
            y2={padT + plotH * r}
            stroke={isCastle ? '#302647' : isStorybook ? '#E2D6C3' : isWuxia ? '#D8CFC0' : isXianxia ? '#224254' : '#E7DCC7'}
            strokeDasharray="3 3"
            strokeWidth="0.8"
          />
        ))}

        <path
          d={pathA}
          fill="none"
          stroke={strokeA}
          strokeWidth="2.1"
          strokeDasharray="5 3"
          strokeLinecap="round"
        />

        <path
          d={pathB}
          fill="none"
          stroke={strokeB}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {monthlyA.map((v, idx) => {
          const isIncluded = activeSet.has(idx + 1);
          return (
            <g key={idx}>
              <circle
                cx={xForMonth(idx)}
                cy={yForVal(v)}
                r={isIncluded ? 2.8 : 1.8}
                fill={strokeA}
                opacity={isIncluded ? 0.95 : 0.3}
              />
              <circle
                cx={xForMonth(idx)}
                cy={yForVal(monthlyB[idx])}
                r={isIncluded ? 3.2 : 1.9}
                fill={strokeB}
                stroke={isCastle ? '#120E1D' : isXianxia ? '#10222E' : '#FFFBF2'}
                strokeWidth="0.9"
                opacity={isIncluded ? 1 : 0.35}
              />
            </g>
          );
        })}

        <text
          x={padL - 6}
          y={padT + 10}
          textAnchor="end"
          fontSize="11"
          fill={isCastle ? '#C5BACF' : isXianxia ? '#B9D3D6' : '#7A6855'}
          fontFamily="monospace"
        >
          {maxVal.toFixed(decimals)}
        </text>
        <text
          x={padL - 6}
          y={padT + plotH}
          textAnchor="end"
          fontSize="11"
          fill={isCastle ? '#C5BACF' : isXianxia ? '#B9D3D6' : '#7A6855'}
          fontFamily="monospace"
        >
          {minVal.toFixed(decimals)}
        </text>

        {ALL_MONTHS.map((m, idx) => {
          const included = activeSet.has(m);
          return (
            <text
              key={m}
              x={xForMonth(idx)}
              y={height - 8}
              textAnchor="middle"
              fontSize="11"
              fontWeight={included ? '700' : '400'}
              fill={
                isCastle
                  ? included
                    ? '#D8CEE8'
                    : '#7C6E96'
                  : isXianxia
                    ? included
                      ? '#EFF6F6'
                      : '#6D93A0'
                    : included
                      ? '#332419'
                      : '#A49480'
              }
              fontFamily="monospace"
            >
              {m}月
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export default function MayoralTermDuel({
  termA: selectedTermA,
  termB: selectedTermB,
  dataIndex,
  termMetric,
  termCitizenMetric,
  termPerspective,
  seasonMode,
  selectedMonths,
  palette,
  worldTheme = 'papercraft',
  layers,
  zone,
  selectedCounty,
  hoveredCounty,
  onChangeTermA,
  onChangeTermB,
  onViewToday,
  onChangeTermMetric,
  onChangeTermCitizenMetric,
  onChangeTermPerspective,
  onChangeSeasonMode,
  onChangeSelectedMonths,
  onSelectCounty,
  onHoverCounty,
}: MayoralTermDuelProps) {
  const [subSelectionByCounty, setSubSelectionByCounty] = useState<
    Record<string, { a: string; b: string }>
  >({});

  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const isCitizenView = termPerspective === 'citizen';

  const isAccumulatingA = isAccumulatingTerm(selectedTermA);
  const isAccumulatingB = isAccumulatingTerm(selectedTermB);
  const isComparisonLocked = isAccumulatingA || isAccumulatingB;
  const progress = useCurrentTermProgress(dataIndex);

  // 累積中的一側沒有統計值，改以另一側代入讓下方計算維持有效；
  // isComparisonLocked 時不顯示任何跨任期差異，也不顯示累積中那一側的數字。
  const termA = toStatTermId(selectedTermA) ?? toStatTermId(selectedTermB) ?? '2022-2026';
  const termB = toStatTermId(selectedTermB) ?? termA;

  const citizenVisualResolver = useMemo(() => {
    if (!isCitizenView) return undefined;
    return (countyName: string, reading: PollutantReading | undefined) =>
      getCitizenMapVisual(countyName, reading, termCitizenMetric, 'jogging', palette, worldTheme);
  }, [isCitizenView, termCitizenMetric, palette, worldTheme]);

  // 好空氣分數（AQHI）用 O3 全日平均，統計視角用每日最大 8 小時平均
  const o3Basis = isCitizenView ? 'hourly' : 'max8h';
  const snapshotTermA = useMemo(
    () => buildTermSnapshotForMap(termA, seasonMode, selectedMonths, o3Basis),
    [termA, seasonMode, selectedMonths, o3Basis]
  );
  const snapshotTermB = useMemo(
    () => buildTermSnapshotForMap(termB, seasonMode, selectedMonths, o3Basis),
    [termB, seasonMode, selectedMonths, o3Basis]
  );

  const comparison = useMemo(
    () =>
      computeTermComparison(
        selectedCounty,
        termA,
        termB,
        termMetric,
        seasonMode,
        selectedMonths
      ),
    [selectedCounty, termA, termB, termMetric, seasonMode, selectedMonths]
  );

  const rankingRows = useMemo(
    () => rankCountiesByExcessImprovement(termA, termB, termMetric, seasonMode, selectedMonths),
    [termA, termB, termMetric, seasonMode, selectedMonths]
  );

  const activeSubIds = useMemo(() => {
    const subs = comparison?.subPeriods ?? [];
    if (subs.length < 2) return null;
    const saved = subSelectionByCounty[selectedCounty];
    if (
      saved &&
      subs.some((s) => s.id === saved.a) &&
      subs.some((s) => s.id === saved.b)
    ) {
      return saved;
    }
    return { a: subs[0].id, b: subs[subs.length - 1].id };
  }, [comparison, selectedCounty, subSelectionByCounty]);

  const subComparison = useMemo(() => {
    if (!activeSubIds) return null;
    return computeSubPeriodComparison(
      selectedCounty,
      activeSubIds.a,
      activeSubIds.b,
      termMetric,
      seasonMode,
      selectedMonths
    );
  }, [activeSubIds, selectedCounty, termMetric, seasonMode, selectedMonths]);

  const toggleMonth = (m: number) => {
    const exists = selectedMonths.includes(m);
    if (exists && selectedMonths.length <= 1) return; // keep at least 1 month
    const next = exists
      ? selectedMonths.filter((x) => x !== m)
      : [...selectedMonths, m].sort((a, b) => a - b);
    onChangeSelectedMonths(next);
  };

  const metricCfg =
    termMetric === 'o3'
      ? { ...POLLUTANT_CONFIGS.o3, shortLabel: 'O3（8 小時）' }
      : POLLUTANT_CONFIGS[termMetric];
  const termAMeta = TERMS_AGGREGATE.termsMeta.find((t) => t.termId === termA);
  const termBMeta = TERMS_AGGREGATE.termsMeta.find((t) => t.termId === termB);

  const nationalDailyCigs = useMemo(() => {
    const natA = TERMS_AGGREGATE.nationalBaseline[termA];
    const natB = TERMS_AGGREGATE.nationalBaseline[termB];
    const pm25A = natA ? getAlignedTermMetricValue(natA, 'pm25', seasonMode, selectedMonths) : 0;
    const pm25B = natB ? getAlignedTermMetricValue(natB, 'pm25', seasonMode, selectedMonths) : 0;
    return {
      a: (pm25A / 22).toFixed(1),
      b: (pm25B / 22).toFixed(1),
    };
  }, [termA, termB, seasonMode, selectedMonths]);

  const monthlyCigs = useMemo(() => {
    const rec = TERMS_AGGREGATE.counties[selectedCounty];
    const mA = rec?.terms[termA]?.monthlyPm25 ?? [];
    const mB = rec?.terms[termB]?.monthlyPm25 ?? [];
    return {
      a: mA.map((v) => Number((v / 22).toFixed(2))),
      b: mB.map((v) => Number((v / 22).toFixed(2))),
    };
  }, [selectedCounty, termA, termB]);

  const mapLayersWithoutWind: MapLayerToggles = {
    ...layers,
    wind: false, // Multi-year term averages focus on spatial relief & color clarity
  };

  const maxAbsRate = comparison
    ? Math.max(
        15,
        Math.abs(comparison.improvementPct),
        Math.abs(comparison.nationalImprovementPct),
        Math.abs(comparison.zoneImprovementPct)
      )
    : 30;

  return (
    <div className="space-y-4" data-testid="mayoral-term-duel">
      {/* Top Archival Control Strip — Fixed-Position Row 1 Perspective Switch + Row 2 Sub-Metrics & Seasonal Controls */}
      <section className="desk-cardstock rounded-xl p-4">
        {/* ROW 1: Fixed Title/Subtitle on Left + Fixed Primary Perspective Toggle on Right (Zero Layout Jump) */}
        <div className="flex flex-col gap-3 border-b border-[#DFD1B8] pb-3 sm:flex-row sm:items-start sm:justify-between castle:border-[#3D3155] xianxia:border-[#2E5466]">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Scale
                className="h-4 w-4 shrink-0 text-[#9A3412] castle:text-[#E3C27A] xianxia:text-[#F2C96B]"
                aria-hidden="true"
              />
              <h2 className="font-serif text-base font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                縣市首長任期空品比較（2014/12/25 起跨屆校準）
              </h2>
            </div>
            {IS_HISTORY_SEED ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#5C4B3B] castle:text-[#CEC3DE] xianxia:text-[#CBE0E3]">
                <SeedDataBadge />
                <span>2014–2026 的任期數字是示範，不是環境部統計。</span>
              </div>
            ) : null}
            <p className="mt-1 text-left text-sm leading-relaxed text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              與全國及同空品區基準線同步對照，客觀看出跨屆進步幅度。
            </p>
            <ExpandableNote
              className="mt-1.5"
              expandLabel="展開計算方式"
              collapseLabel="收合計算方式"
            >
              <span className="block">
                只採環境部的一般測站，不含交通、工業與背景測站。彰化縣缺大城、員林兩站的資料，數字會和官方略有不同。
              </span>
              <span className="mt-1.5 block">
                超標天數是「平均每站每年幾天」，所有年份都用 2025 年起的新標準重算，所以舊年份會比當年公布的數字高。O3 是每日最大 8 小時平均。
              </span>
              <span className="mt-1.5 block">
                濃度變化也受天氣與境外污染影響，不等於施政成效。「秋冬空污季」與「同月份對照」可減少季節差異，與全國、同空品區並列可看出大環境的變化。
              </span>
            </ExpandableNote>
          </div>

          {/* Primary Perspective Switch — Locked Position, Unified Active Style */}
          <div className="shrink-0 self-start">
            <div
              className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] storybook:border-[#C9B9A6] storybook:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
              role="group"
              aria-label="切換任期空品比較視角"
              data-testid="terms-perspective-switch"
            >
              <button
                type="button"
                onClick={() => onChangeTermPerspective('citizen')}
                aria-pressed={isCitizenView}
                data-testid="terms-perspective-citizen"
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isCitizenView
                    ? 'border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'border-transparent text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <Gauge className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>民眾體感視角</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTermPerspective('pro')}
                aria-pressed={!isCitizenView}
                data-testid="terms-perspective-pro"
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  !isCitizenView
                    ? 'border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'border-transparent text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <Microscope className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>專業統計視角</span>
              </button>
            </div>
          </div>
        </div>

        {/* ROW 2: Fixed Left Sub-Metric Selector + Fixed Right Seasonal Comparison Controls */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DAC4] pb-3 castle:border-[#3D3155] storybook:border-[#D6C8B6] wuxia:border-[#D4CBB8] xianxia:border-[#26485A]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[0.8125rem] font-medium text-[#6D5C4B] whitespace-nowrap castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              {isCitizenView ? '體感指標：' : '統計指標：'}
            </span>
            {isCitizenView ? (
              <div
                className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] storybook:border-[#C9B9A6] storybook:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
                role="group"
                aria-label="民眾體感任期指標"
              >
                {CITIZEN_TERM_METRIC_OPTIONS.map((opt) => {
                  const active = termCitizenMetric === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onChangeTermCitizenMetric(opt.key)}
                      aria-pressed={active}
                      data-testid={`terms-citizen-metric-${opt.key}`}
                      className={`rounded-md px-2.5 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:border castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                          : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] storybook:border-[#C9B9A6] storybook:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
                role="group"
                aria-label="專業統計任期指標"
              >
                {TERM_METRIC_OPTIONS.map((opt) => {
                  const active = termMetric === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onChangeTermMetric(opt.key)}
                      aria-pressed={active}
                      data-testid={`terms-pro-metric-${opt.key}`}
                      className={`rounded-md px-2.5 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:border castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                          : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="季節同期對照模式"
          >
            <span className="mr-1 inline-flex items-center gap-1 text-[0.8125rem] font-medium text-[#6D5C4B] whitespace-nowrap castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              <Snowflake
                className="h-3.5 w-3.5 text-[#3C6E91] castle:text-[#7CC8F8] storybook:text-[#5A869E] wuxia:text-[#5B7B8C] xianxia:text-[#8BD3E6]"
                aria-hidden="true"
              />
              季節同期對照：
            </span>
            {SEASON_OPTIONS.map((opt) => {
              const active = seasonMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeSeasonMode(opt.id)}
                  aria-pressed={active}
                  disabled={isComparisonLocked}
                  title={opt.desc}
                  className={`disabled:cursor-not-allowed disabled:opacity-55 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:border castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#1E172E] castle:text-[#D3C6E2] castle:hover:bg-[#2B2240] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#193545]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            {isComparisonLocked ? (
              <span className="text-sm font-semibold text-[#7A4E12] castle:text-[#F4D99B] xianxia:text-[#F7E3AA]">
                尚未開放比較
              </span>
            ) : null}
          </div>
        </div>

        {/* ROW 3: Term A / Term B Selectors */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2 text-sm">
            <label className="inline-flex max-w-full min-w-0 items-center gap-1.5 font-medium text-[#332419] whitespace-nowrap castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
              <span className="rounded-sm bg-[#A85A3B]/15 px-1.5 py-0.5 font-mono text-[0.8125rem] font-bold text-[#8E3C1F] castle:bg-[#3D1D1E] castle:text-[#FF9E80] xianxia:bg-[#341D26] xianxia:text-[#FFAE99]">
                任期 A
              </span>
              <select
                aria-label="選擇比較任期 A"
                value={selectedTermA}
                onChange={(e) => onChangeTermA(e.target.value as SelectableTermId)}
                className="min-w-0 rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-2.5 py-1.5 font-mono text-sm text-[#332419] focus:border-[#9A3412] focus:outline-none castle:border-[#5D4C7A] castle:bg-[#191426] castle:text-[#F0E8D8] castle:focus:border-[#D8B878] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:focus:border-[#D8B872]"
              >
                {TERMS_AGGREGATE.termsMeta.map((t) => (
                  <option key={t.termId} value={t.termId}>
                    {t.label}
                  </option>
                ))}
                <option value={ACCUMULATING_TERM.termId}>{ACCUMULATING_TERM.label}（累積中）</option>
              </select>
            </label>

            <ArrowRight
              className="h-3.5 w-3.5 text-[#8A755E] shrink-0 castle:text-[#B4A7C9] xianxia:text-[#7CE0C3]"
              aria-hidden="true"
            />

            <label className="inline-flex max-w-full min-w-0 items-center gap-1.5 font-medium text-[#332419] whitespace-nowrap castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
              <span className="rounded-sm bg-[#2E6B52]/15 px-1.5 py-0.5 font-mono text-[0.8125rem] font-bold text-[#22533F] castle:bg-[#15342A] castle:text-[#6EE7B7] xianxia:bg-[#133535] xianxia:text-[#7CE0C3]">
                任期 B
              </span>
              <select
                aria-label="選擇比較任期 B"
                value={selectedTermB}
                onChange={(e) => onChangeTermB(e.target.value as SelectableTermId)}
                className="min-w-0 rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-2.5 py-1.5 font-mono text-sm text-[#332419] focus:border-[#2E6B52] focus:outline-none castle:border-[#5D4C7A] castle:bg-[#191426] castle:text-[#F0E8D8] castle:focus:border-[#5FD9A6] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:focus:border-[#47B89B]"
              >
                {TERMS_AGGREGATE.termsMeta.map((t) => (
                  <option key={t.termId} value={t.termId}>
                    {t.label}
                  </option>
                ))}
                <option value={ACCUMULATING_TERM.termId}>{ACCUMULATING_TERM.label}（累積中）</option>
              </select>
            </label>
          </div>

          <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6]">
            {isCitizenView
              ? termCitizenMetric === 'score'
                ? '地圖依任期平均好空氣分數（0–100 分）著色'
                : '地圖依任期日均等效吸菸支數（支／日）著色'
              : `地圖依任期平均 ${metricCfg.shortLabel}（${metricCfg.unit}）著色`}
          </span>
        </div>

        {/* Custom Same-Month Comparison Picker */}
        {seasonMode === 'months' && !isComparisonLocked ? (
          <div className="mt-3 rounded-lg border border-[#DFD1B8] bg-[#F7EFE0] px-3 py-2.5 castle:border-[#4A3C63] castle:bg-[#141020] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                <CalendarRange
                  className="h-3.5 w-3.5 text-[#8C5E22] castle:text-[#D8B878] xianxia:text-[#F2C96B]"
                  aria-hidden="true"
                />
                勾選同月份對照區間（已選 {selectedMonths.length} 個月）：
              </span>
              <div className="flex flex-wrap gap-1.5 text-[0.8125rem]">
                <button
                  type="button"
                  onClick={() => onChangeSelectedMonths([10, 11, 12, 1, 2, 3])}
                  className="rounded border border-[#CBBBA0] bg-[#FFFBF2] px-2 py-0.5 text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#5D4C7A] castle:bg-[#1E172E] castle:text-[#D5C9E2] castle:hover:bg-[#2B2240] xianxia:border-[#2E5466] xianxia:bg-[#132634] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4C]"
                >
                  秋冬空污季 (10–3月)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSelectedMonths([6, 7, 8])}
                  className="rounded border border-[#CBBBA0] bg-[#FFFBF2] px-2 py-0.5 text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#5D4C7A] castle:bg-[#1E172E] castle:text-[#D5C9E2] castle:hover:bg-[#2B2240] xianxia:border-[#2E5466] xianxia:bg-[#132634] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4C]"
                >
                  盛夏 (6–8月)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSelectedMonths(ALL_MONTHS)}
                  className="rounded border border-[#CBBBA0] bg-[#FFFBF2] px-2 py-0.5 text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#5D4C7A] castle:bg-[#1E172E] castle:text-[#D5C9E2] castle:hover:bg-[#2B2240] xianxia:border-[#2E5466] xianxia:bg-[#132634] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4C]"
                >
                  全選 12 月
                </button>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
              {ALL_MONTHS.map((m) => {
                const on = selectedMonths.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMonth(m)}
                    aria-pressed={on}
                    className={`rounded-md py-1 font-mono text-[0.8125rem] font-semibold transition-colors ${
                      on
                        ? 'bg-[#352418] text-[#FCEAC6] castle:border castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                        : 'border border-[#D4C4A8] bg-[#FFFBF2] text-[#7A6855] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#1E172E] castle:text-[#A99CBE] castle:hover:bg-[#2B2240] storybook:border-[#D3C4AE] storybook:bg-[#FAF5EB] storybook:text-[#5B483D] storybook:hover:bg-[#EFE6D4] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#4A5357] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#132634] xianxia:text-[#B9D3D6] xianxia:hover:bg-[#1B3A4C]'
                    }`}
                  >
                    {m}月
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      {/* Dual Pop-up Term Maps (Side-by-Side Synced Highlight) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="terms-dual-maps">
        <div className="space-y-2">
          <div className="desk-cardstock flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-3.5 py-2 text-sm">
            <span className="font-serif font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
              任期 A · {isAccumulatingA ? ACCUMULATING_TERM.label : termAMeta?.label}
            </span>
            {IS_HISTORY_SEED && !isAccumulatingA ? <SeedDataBadge /> : null}
            {isAccumulatingA ? null : <DataEndTag term={termAMeta} />}
            <span className="font-mono text-[0.8125rem] text-[#6D5C4B] tabular-nums castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              {isAccumulatingA ? (
                progress.observedDays > 0 ? '真實觀測' : '等待觀測'
              ) : isCitizenView ? (
                termCitizenMetric === 'score' ? (
                  <>
                    全國平均好空氣分數{' '}
                    <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                      {comparison ? `${comparison.nationalScoreA} 分` : '—'}
                    </strong>
                  </>
                ) : (
                  <>
                    全國均攤等效吸菸{' '}
                    <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">{`${nationalDailyCigs.a} 支/日`}</strong>
                  </>
                )
              ) : (
                <>
                  全國均值 {metricCfg.shortLabel}{' '}
                  <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {comparison ? formatPollutantValue(termMetric, comparison.nationalA) : '—'}
                  </strong>
                </>
              )}
            </span>
          </div>
          {isAccumulatingA ? (
            <AccumulatingTermCard progress={progress} onViewToday={onViewToday} />
          ) : (
            <WatercolorMap
              mapId="terms-a"
              snapshot={snapshotTermA}
              metric={termMetric}
              palette={palette}
              worldTheme={worldTheme}
              layers={mapLayersWithoutWind}
              zone={zone}
              focusedCounty={null}
              highlightedCounty={selectedCounty}
              hoveredCounty={hoveredCounty}
              onHoverCounty={onHoverCounty}
              onSelectCounty={onSelectCounty}
              compact
              labelOverlay={`任期 A · ${termAMeta?.shortLabel ?? termA}`}
              customCountyVisual={citizenVisualResolver}
            />
          )}
        </div>

        <div className="space-y-2">
          <div className="desk-cardstock flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-3.5 py-2 text-sm">
            <span className="font-serif font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
              任期 B · {isAccumulatingB ? ACCUMULATING_TERM.label : termBMeta?.label}
            </span>
            {IS_HISTORY_SEED && !isAccumulatingB ? <SeedDataBadge /> : null}
            {isAccumulatingB ? null : <DataEndTag term={termBMeta} />}
            <span className="font-mono text-[0.8125rem] text-[#6D5C4B] tabular-nums castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              {isAccumulatingB ? (
                progress.observedDays > 0 ? '真實觀測' : '等待觀測'
              ) : isCitizenView ? (
                termCitizenMetric === 'score' ? (
                  <>
                    全國平均好空氣分數{' '}
                    <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                      {comparison ? `${comparison.nationalScoreB} 分` : '—'}
                    </strong>
                  </>
                ) : (
                  <>
                    全國均攤等效吸菸{' '}
                    <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">{`${nationalDailyCigs.b} 支/日`}</strong>
                  </>
                )
              ) : (
                <>
                  全國均值 {metricCfg.shortLabel}{' '}
                  <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {comparison ? formatPollutantValue(termMetric, comparison.nationalB) : '—'}
                  </strong>
                </>
              )}
            </span>
          </div>
          {isAccumulatingB ? (
            <AccumulatingTermCard progress={progress} onViewToday={onViewToday} />
          ) : (
            <WatercolorMap
              mapId="terms-b"
              snapshot={snapshotTermB}
              metric={termMetric}
              palette={palette}
              worldTheme={worldTheme}
              layers={mapLayersWithoutWind}
              zone={zone}
              focusedCounty={null}
              highlightedCounty={selectedCounty}
              hoveredCounty={hoveredCounty}
              onHoverCounty={onHoverCounty}
              onSelectCounty={onSelectCounty}
              compact
              labelOverlay={`任期 B · ${termBMeta?.shortLabel ?? termB}`}
              customCountyVisual={citizenVisualResolver}
            />
          )}
        </div>
      </div>

      {/* 4-Metric Objective Comparison Card for Selected County */}
      {isComparisonLocked ? (
        <TermComparisonLockedNotice
          observedDays={progress.observedDays}
          isHistorySeed={IS_HISTORY_SEED}
          onReset={() => {
            onChangeTermA('2018-2022');
            onChangeTermB('2022-2026');
          }}
        />
      ) : comparison ? (
        <section
          className="desk-cardstock scroll-mt-20 rounded-xl p-4 sm:p-5"
          data-testid="term-comparison-scorecard"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFD1B8] pb-3 castle:border-[#3D3152] xianxia:border-[#2E5466]">
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h3 className="font-serif text-lg font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                  {comparison.countyName} · 跨任期四維度客觀體檢
                </h3>
                <span className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                  {comparison.zoneLabel}空品區 ·{' '}
                  {seasonMode === 'winter'
                    ? '秋冬空污季 (10–3月)'
                    : seasonMode === 'months'
                      ? `同月份對照 ${selectedMonths.join(',')} 月`
                      : '全年完整統計'}
                </span>
              </div>
              <p className="mt-0.5 text-[0.8125rem] text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                任期 A：{comparison.mayorA}（{comparison.periodA}） vs 任期 B：{comparison.mayorB}
                （{comparison.periodB}）
                {termBMeta && termBMeta.dataEnd < termBMeta.end
                  ? `，任期 B 資料到 ${termBMeta.dataEnd}`
                  : ''}
              </p>
            </div>

            <label className="inline-flex items-center gap-2 text-[0.8125rem] text-[#5C4B3B] castle:text-[#C5B8D4] xianxia:text-[#CBE0E3]">
              <span>切換縣市：</span>
              <select
                aria-label="選擇檢視縣市"
                value={selectedCounty}
                onChange={(e) => onSelectCounty(e.target.value)}
                className="rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-2.5 py-1.5 font-serif text-[0.8125rem] font-semibold text-[#332419] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#F0E8D8] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
              >
                {Object.keys(TERMS_AGGREGATE.counties).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* 4 Objective KPI Cards (adapts cleanly between Citizen Perspective & Pro Statistics) */}
          {isCitizenView ? (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {/* 1. Term Mean Good Air Score */}
              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                <div className="text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                  1. 任期平均好空氣分數 (0–100)
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-base font-semibold text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">
                    {comparison.scoreA}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9C8B76] castle:text-[#786B8E] xianxia:text-[#7AA3AC]" aria-hidden="true" />
                  <span className="text-xl font-bold text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]">
                    {comparison.scoreB}
                  </span>
                  <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">分</span>
                </div>
                <div
                  className={`mt-1.5 inline-flex items-center gap-1 font-mono text-[0.8125rem] font-semibold tabular-nums ${
                    comparison.scoreDelta >= 0
                      ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                  }`}
                >
                  {comparison.scoreDelta >= 0 ? (
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {comparison.scoreDelta >= 0
                      ? `進步 +${comparison.scoreDelta} 分`
                      : `下降 ${comparison.scoreDelta} 分`}
                  </span>
                </div>
              </div>

              {/* 2. Annual Cumulative Equivalent Cigarettes */}
              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                <div className="flex items-center justify-between text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                  <span>2. 年累積等效吸菸支數變化</span>
                  <Cigarette className="h-3.5 w-3.5 text-[#8C5E22] castle:text-[#D9B87A] xianxia:text-[#F2C96B]" aria-hidden="true" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-base font-semibold text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">
                    {comparison.annualCigsA}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9C8B76] castle:text-[#786B8E] xianxia:text-[#7AA3AC]" aria-hidden="true" />
                  <span className="text-xl font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {comparison.annualCigsB}
                  </span>
                  <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">支/年</span>
                </div>
                <div
                  className={`mt-1.5 font-mono text-[0.8125rem] font-semibold tabular-nums ${
                    comparison.annualCigsDelta <= 0
                      ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                  }`}
                >
                  {comparison.annualCigsDelta <= 0
                    ? `每年少吸約 ${Math.abs(comparison.annualCigsDelta)} 支`
                    : `每年增加約 +${comparison.annualCigsDelta} 支`}
                </div>
              </div>

              {/* 3. AQI > 100 Exceedance Days */}
              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                <div className="text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                  3. 有感空污天數 (AQI &gt; 100)
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-base font-semibold text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">
                    {comparison.over100A}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9C8B76] castle:text-[#786B8E] xianxia:text-[#7AA3AC]" aria-hidden="true" />
                  <span className="text-xl font-bold text-[#C26D2E] castle:text-[#F4B266] xianxia:text-[#F2C96B]">
                    {comparison.over100B}
                  </span>
                  <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">天/年</span>
                </div>
                <div
                  className={`mt-1.5 font-mono text-[0.8125rem] font-semibold tabular-nums ${
                    comparison.over100Delta <= 0
                      ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                  }`}
                >
                  {comparison.over100Delta <= 0
                    ? `每年減少 ${Math.abs(comparison.over100Delta)} 天`
                    : `每年增加 ${comparison.over100Delta} 天`}
                </div>
              </div>

              {/* 4. Excess Score Improvement vs National Baseline */}
              <div className="rounded-xl border border-[#B3833A]/60 bg-[#FBF2DF] p-3.5 castle:border-[#C9A66B]/65 castle:bg-[#261D38] xianxia:border-[#D8B872]/65 xianxia:bg-[#173242]">
                <div className="flex items-center justify-between text-[0.8125rem] font-semibold text-[#6D470F] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                  <span>4. 相對全國分數進步對照</span>
                  <Award className="h-3.5 w-3.5 text-[#B3833A] castle:text-[#E5C17A] xianxia:text-[#F2C96B]" aria-hidden="true" />
                </div>
                <div
                  className={`mt-1.5 flex items-baseline gap-1 font-mono text-xl font-bold tabular-nums ${
                    comparison.scoreDelta - comparison.nationalScoreDelta >= 0
                      ? 'text-[#245C42] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                  }`}
                >
                  {comparison.scoreDelta - comparison.nationalScoreDelta >= 0 ? '+' : ''}
                  {comparison.scoreDelta - comparison.nationalScoreDelta}
                  <span className="text-[0.8125rem] font-medium">分（超額）</span>
                </div>
                <div className="mt-1 text-[0.8125rem] text-[#5E4A32] castle:text-[#C8B9DC] xianxia:text-[#CBE0E3]">
                  同期全國平均變化：
                  <strong className="font-mono tabular-nums castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {comparison.nationalScoreDelta >= 0 ? '+' : ''}
                    {comparison.nationalScoreDelta} 分
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {/* 1. Term Mean Concentration */}
              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                <div className="text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                  1. 任期平均 {metricCfg.shortLabel} 變化
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-base font-semibold text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">
                    {formatPollutantValue(termMetric, comparison.valueA)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9C8B76] castle:text-[#786B8E] xianxia:text-[#7AA3AC]" aria-hidden="true" />
                  <span className="text-xl font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {formatPollutantValue(termMetric, comparison.valueB)}
                  </span>
                  <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">
                    {metricCfg.unit}
                  </span>
                </div>
                <div
                  className={`mt-1.5 inline-flex items-center gap-1 font-mono text-[0.8125rem] font-semibold tabular-nums ${
                    comparison.delta < 0
                      ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : comparison.delta > 0
                        ? 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                        : 'text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]'
                  }`}
                >
                  {comparison.delta <= 0 ? (
                    <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {comparison.delta > 0 ? `+${comparison.delta}` : comparison.delta}（
                    {comparison.improvementPct >= 0
                      ? `改善 ${comparison.improvementPct}%`
                      : `升高 ${Math.abs(comparison.improvementPct)}%`}
                    ）
                  </span>
                </div>
              </div>

              {/* 2. AQI > 100 Exceedance Days */}
              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                <div className="text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                  2. 有感超標天數 (AQI &gt; 100 橘色以上)
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-base font-semibold text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">
                    {comparison.over100A}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9C8B76] castle:text-[#786B8E] xianxia:text-[#7AA3AC]" aria-hidden="true" />
                  <span className="text-xl font-bold text-[#C26D2E] castle:text-[#F4B266] xianxia:text-[#F2C96B]">
                    {comparison.over100B}
                  </span>
                  <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">天/年</span>
                </div>
                <div
                  className={`mt-1.5 font-mono text-[0.8125rem] font-semibold tabular-nums ${
                    comparison.over100Delta <= 0
                      ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                  }`}
                >
                  {comparison.over100Delta <= 0
                    ? `每年減少 ${Math.abs(comparison.over100Delta)} 天`
                    : `每年增加 ${comparison.over100Delta} 天`}
                </div>
              </div>

              {/* 3. AQI > 150 Red Alert Days */}
              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                <div className="text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                  3. 紅色警示天數 (AQI &gt; 150 紅色以上)
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-base font-semibold text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">
                    {comparison.over150A}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9C8B76] castle:text-[#786B8E] xianxia:text-[#7AA3AC]" aria-hidden="true" />
                  <span className="text-xl font-bold text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]">
                    {comparison.over150B}
                  </span>
                  <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#988BA8] xianxia:text-[#9EC2C7]">天/年</span>
                </div>
                <div
                  className={`mt-1.5 font-mono text-[0.8125rem] font-semibold tabular-nums ${
                    comparison.over150Delta <= 0
                      ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                  }`}
                >
                  {comparison.over150Delta <= 0
                    ? `每年減少 ${Math.abs(comparison.over150Delta)} 天`
                    : `每年增加 ${comparison.over150Delta} 天`}
                </div>
              </div>

              {/* 4. Excess Improvement vs National Trend */}
              <div className="rounded-xl border border-[#B3833A]/60 bg-[#FBF2DF] p-3.5 castle:border-[#C9A66B]/65 castle:bg-[#261D38] xianxia:border-[#D8B872]/65 xianxia:bg-[#173242]">
                <div className="flex items-center justify-between text-[0.8125rem] font-semibold text-[#6D470F] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                  <span>4. 去大環境趨勢超額改善</span>
                  <Award className="h-3.5 w-3.5 text-[#B3833A] castle:text-[#E5C17A] xianxia:text-[#F2C96B]" aria-hidden="true" />
                </div>
                <div
                  className={`mt-1.5 flex items-baseline gap-1 font-mono text-xl font-bold tabular-nums ${
                    comparison.excessVsNationalPts >= 0
                      ? 'text-[#245C42] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                  }`}
                >
                  {comparison.excessVsNationalPts >= 0 ? '+' : ''}
                  {comparison.excessVsNationalPts}
                  <span className="text-[0.8125rem] font-medium">百分點</span>
                </div>
                <div className="mt-1 text-[0.8125rem] text-[#5E4A32] castle:text-[#C8B9DC] xianxia:text-[#CBE0E3]">
                  相對同空品區（{comparison.zoneLabel}）：
                  <strong className="font-mono tabular-nums castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {comparison.excessVsZonePts >= 0 ? '+' : ''}
                    {comparison.excessVsZonePts} pts
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Detailed Baseline Calibration Bars + Jan-Dec Seasonality SVG */}
          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Baseline Calibration Bars */}
            <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-4 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
              <h4 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                去大環境趨勢校正：本縣市 vs 全國 vs 同空品區改善率
              </h4>
              <p className="mt-0.5 text-[0.8125rem] text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                正值代表濃度下降（改善），負值代表濃度上升。
              </p>

              <div className="mt-3.5 space-y-3 text-[0.8125rem]">
                {[
                  {
                    label: `${comparison.countyName}（本縣市）`,
                    pct: comparison.improvementPct,
                    detail: `${comparison.valueA} ➔ ${comparison.valueB} ${metricCfg.unit}`,
                    barColor: isCastle
                      ? comparison.improvementPct >= 0
                        ? '#49B58C'
                        : '#E05A47'
                      : isXianxia
                        ? comparison.improvementPct >= 0
                          ? '#47B89B'
                          : '#E07A5F'
                        : isStorybook
                          ? comparison.improvementPct >= 0
                            ? '#4E6B58'
                            : '#E06B53'
                          : isWuxia
                            ? comparison.improvementPct >= 0
                              ? '#4D7A6E'
                              : '#B83B2E'
                            : comparison.improvementPct >= 0
                              ? '#2E6B52'
                              : '#B4533C',
                  },
                  {
                    label: `${comparison.zoneLabel}空品區基準`,
                    pct: comparison.zoneImprovementPct,
                    detail: `${comparison.zoneA} ➔ ${comparison.zoneB} ${metricCfg.unit}`,
                    barColor: isCastle
                      ? '#D8B878'
                      : isXianxia
                        ? '#F2C96B'
                        : isStorybook
                          ? '#E2AE4B'
                          : isWuxia
                            ? '#5B7B8C'
                            : '#B3833A',
                  },
                  {
                    label: '全國一般測站平均',
                    pct: comparison.nationalImprovementPct,
                    detail: `${comparison.nationalA} ➔ ${comparison.nationalB} ${metricCfg.unit}`,
                    barColor: isCastle
                      ? '#8B82A8'
                      : isXianxia
                        ? '#8BD3E6'
                        : isStorybook
                          ? '#6C94A6'
                          : isWuxia
                            ? '#8D989C'
                            : '#6E7D76',
                  },
                ].map((bar) => {
                  const widthPct = Math.min(100, Math.round((Math.abs(bar.pct) / maxAbsRate) * 100));
                  return (
                    <div key={bar.label}>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="font-medium text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                          {bar.label}
                        </span>
                        <span className="font-mono text-[0.8125rem] text-[#5C4B3B] tabular-nums castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                          {bar.detail} ·{' '}
                          <strong
                            className={
                              bar.pct >= 0
                                ? 'text-[#245C42] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                                : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                            }
                          >
                            {bar.pct >= 0 ? `改善 ${bar.pct}%` : `升高 ${Math.abs(bar.pct)}%`}
                          </strong>
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECE2CE] castle:bg-[#2B2240] xianxia:bg-[#1D394A]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${Math.max(4, widthPct)}%`, backgroundColor: bar.barColor }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Optional By-election / Acting Governance Actual Interval Card */}
              {comparison.subPeriods.length >= 2 && activeSubIds && subComparison ? (
                <div className="mt-4 rounded-lg border border-[#D4B885] bg-[#FBF2DF] p-3 castle:border-[#7A603B] castle:bg-[#241B35] xianxia:border-[#D8B872]/60 xianxia:bg-[#173242]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-serif text-[0.8125rem] font-bold text-[#5E3E12] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                      補選／代理實際執政區間對照
                    </span>
                    <span className="text-[0.8125rem] text-[#7A5B2A] castle:text-[#C5B08A] xianxia:text-[#CBE0E3]">
                      消除未滿四年任期誤差
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 text-[0.8125rem]">
                    <select
                      aria-label="選擇子任期區間 A"
                      value={activeSubIds.a}
                      onChange={(e) =>
                        setSubSelectionByCounty((prev) => ({
                          ...prev,
                          [selectedCounty]: { a: e.target.value, b: activeSubIds.b },
                        }))
                      }
                      className="rounded-md border border-[#CFC0A5] bg-[#FFFBF2] px-2 py-1 text-[0.8125rem] text-[#332419] castle:border-[#4A3C63] castle:bg-[#161221] castle:text-[#F0E8D8] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29] xianxia:text-[#EFF6F6]"
                    >
                      {comparison.subPeriods.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.label}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="選擇子任期區間 B"
                      value={activeSubIds.b}
                      onChange={(e) =>
                        setSubSelectionByCounty((prev) => ({
                          ...prev,
                          [selectedCounty]: { a: activeSubIds.a, b: e.target.value },
                        }))
                      }
                      className="rounded-md border border-[#CFC0A5] bg-[#FFFBF2] px-2 py-1 text-[0.8125rem] text-[#332419] castle:border-[#4A3C63] castle:bg-[#161221] castle:text-[#F0E8D8] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29] xianxia:text-[#EFF6F6]"
                    >
                      {comparison.subPeriods.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {subComparison.uncoveredSubs.length > 0 ? (
                    <p
                      className="mt-2 text-[0.8125rem] leading-relaxed text-[#4E3B26] castle:text-[#E2D6EE] xianxia:text-[#CBE0E3]"
                      data-testid="sub-period-uncovered"
                    >
                      <strong>這兩段期間的月份不同，不能直接比較。</strong>
                      {subComparison.uncoveredSubs
                        .map((sub) => `「${sub.label}」只有 ${formatMonthList(sub.observedMonths)}的資料。`)
                        .join('')}
                      請改用「同月份對照」，只勾選這些月份。
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-[#4E3B26] castle:text-[#E2D6EE] xianxia:text-[#CBE0E3]">
                      <span className="font-mono tabular-nums">
                        同期對照均值：{subComparison.valueA} ➔{' '}
                        <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">{subComparison.valueB}</strong>{' '}
                        {metricCfg.unit}（
                        {subComparison.improvementPct >= 0
                          ? `改善 ${subComparison.improvementPct}%`
                          : `升高 ${Math.abs(subComparison.improvementPct)}%`}
                        ）
                      </span>
                      <span className="font-mono tabular-nums">
                        年化 AQI&gt;100：{subComparison.annualizedOver100A} ➔{' '}
                        <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                          {subComparison.annualizedOver100B}
                        </strong>{' '}
                        天/年
                      </span>
                    </div>
                  )}
                  <p className="mt-1 text-[0.8125rem] text-[#7A5B2A] castle:text-[#C5B08A] xianxia:text-[#B9D3D6]">
                    {subComparison.subB.note}
                  </p>
                </div>
              ) : null}
            </div>

            {/* 12-Month Seasonal Comparison SVG Curve */}
            <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-4 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
              <h4 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                {isCitizenView
                  ? termCitizenMetric === 'score'
                    ? '1–12 月季節好空氣分數變化曲線'
                    : '1–12 月季節等效吸菸支數變化曲線'
                  : '1–12 月季節濃度變化對比曲線'}
              </h4>
              <p className="mt-0.5 mb-2.5 text-[0.8125rem] text-[#6D5C4B] castle:text-[#A89BB8] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                {isCastle
                  ? '淡紫金底帶標示 10 月至隔年 3 月東北季風秋冬空污好發季，可比較不同任期的季節變化。'
                  : isXianxia
                    ? '淡碧玉靈光底帶標示 10 月至隔年 3 月東北季風秋冬空污好發季，可比較不同任期的季節變化。'
                    : isStorybook
                      ? '蜂蜜奶油色底帶標示 10 月至隔年 3 月東北季風秋冬空污好發季，可比較不同任期的季節變化。'
                      : isWuxia
                        ? '淡煙墨底帶標示 10 月至隔年 3 月東北季風秋冬空污好發季，可比較不同任期的季節變化。'
                        : '淡琥珀色底帶標示 10 月至隔年 3 月東北季風秋冬空污好發季，可比較不同任期的季節變化。'}
              </p>
              <MonthlySeasonalitySvg
                monthlyA={
                  isCitizenView
                    ? termCitizenMetric === 'score'
                      ? comparison.monthlyScoreA
                      : monthlyCigs.a
                    : comparison.monthlyA
                }
                monthlyB={
                  isCitizenView
                    ? termCitizenMetric === 'score'
                      ? comparison.monthlyScoreB
                      : monthlyCigs.b
                    : comparison.monthlyB
                }
                termALabel={termAMeta?.label ?? termA}
                termBLabel={termBMeta?.label ?? termB}
                unit={
                  isCitizenView
                    ? termCitizenMetric === 'score'
                      ? '好空氣分數 (0–100分)'
                      : '等效吸菸 (支／日)'
                    : `${metricCfg.shortLabel} (${metricCfg.unit})`
                }
                decimals={isCitizenView && termCitizenMetric === 'cigs' ? 1 : 0}
                seasonMode={seasonMode}
                selectedMonths={selectedMonths}
                isCastle={isCastle}
                isStorybook={isStorybook}
                isWuxia={isWuxia}
                isXianxia={isXianxia}
              />
            </div>
          </div>

          <div className="mt-3 text-right text-[0.8125rem] text-[#7A6855] castle:text-[#9689A8] xianxia:text-[#9EC2C7]">
            {IS_HISTORY_SEED
              ? '2014–2026 為示範資料，不是環境部統計・依加拿大 AQHI 與 Berkeley Earth 科普換算'
              : `資料來源：環境部歷年監測資料（2014-12-25 至 ${LAST_DATA_DATE}），本站計算・依加拿大 AQHI 與 Berkeley Earth 科普換算`}
          </div>
        </section>
      ) : null}

      {/* Full 22-County Excess Improvement Objective Ranking Table */}
      {isComparisonLocked ? null : (
      <section className="desk-cardstock rounded-xl p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
              全臺 22 縣市「超額改善表現（相對全國基準）」客觀排行
            </h3>
            <p className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
              點擊任一列即可切換上方四維度體檢縣市並於雙圖醒目顯示。
            </p>
          </div>
          <span className="font-mono text-[0.8125rem] text-[#7A6855] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
            {termAMeta?.shortLabel} ➔ {termBMeta?.shortLabel} ·{' '}
            {isCitizenView ? '好空氣分數／年等效吸菸' : metricCfg.shortLabel}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#DDD1BC] bg-[#FFFBF2] castle:border-[#3D3152] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
          <table className="w-full border-collapse text-left text-[0.8125rem]">
            <thead>
              <tr className="border-b border-[#E3D7C3] bg-[#F2E9D8] text-[#5C4E41] castle:border-[#3D3152] castle:bg-[#221A33] castle:text-[#D5C9E2] xianxia:border-[#2E5466] xianxia:bg-[#163040] xianxia:text-[#CBE0E3]">
                <th className="px-3 py-2 font-medium">名次</th>
                <th className="px-3 py-2 font-medium">縣市</th>
                <th className="px-3 py-2 font-medium">空品區</th>
                {isCitizenView ? (
                  <>
                    <th className="px-3 py-2 text-right font-mono font-medium">
                      好空氣分數 A ➔ B
                    </th>
                    <th className="px-3 py-2 text-right font-mono font-medium">分數進步</th>
                    <th className="px-3 py-2 text-right font-mono font-medium">年等效吸菸變化</th>
                    <th className="px-3 py-2 text-right font-mono font-medium">AQI&gt;100 變化</th>
                  </>
                ) : (
                  <>
                    <th className="px-3 py-2 text-right font-mono font-medium">
                      任期 A ➔ B ({metricCfg.unit})
                    </th>
                    <th className="px-3 py-2 text-right font-mono font-medium">縣市改善率</th>
                    <th className="px-3 py-2 text-right font-mono font-medium">相對全國超額</th>
                    <th className="px-3 py-2 text-right font-mono font-medium">AQI&gt;100 變化</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE3D3] castle:divide-[#2E2442] xianxia:divide-[#224254]">
              {rankingRows.map((row, idx) => {
                const isSelected = row.countyName === selectedCounty;
                const swatch = isCitizenView
                  ? getGoodAirScoreColor(row.scoreB, palette, worldTheme).fill
                  : getPollutantColor(termMetric, row.valueB, palette, worldTheme);
                return (
                  <tr
                    key={row.countyName}
                    onClick={() => onSelectCounty(row.countyName)}
                    onMouseEnter={() => onHoverCounty(row.countyName)}
                    onMouseLeave={() => onHoverCounty(null)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#F6EBD4] castle:bg-[#2E2247] xianxia:bg-[#1E4457]'
                        : 'hover:bg-[#F7F1E5] castle:hover:bg-[#231B36] xianxia:hover:bg-[#173242]'
                    }`}
                  >
                    <td className="px-3 py-2 font-mono text-[#7A6855] tabular-nums castle:text-[#9A8DB0] xianxia:text-[#9EC2C7]">
                      #{idx + 1}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#332419] whitespace-nowrap castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-xs border border-[#332419]/30 castle:border-[#D9C7A3]/40 xianxia:border-[#D8B872]/50"
                          style={{ backgroundColor: swatch }}
                          aria-hidden="true"
                        />
                        {row.countyName}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[#6D5C4B] whitespace-nowrap castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                      {row.zoneLabel}
                    </td>
                    {isCitizenView ? (
                      <>
                        <td className="px-3 py-2 text-right font-mono text-[#332419] tabular-nums whitespace-nowrap castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                          {row.scoreA} ➔ <strong>{row.scoreB} 分</strong>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          <span
                            className={
                              row.scoreDelta >= 0
                                ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                                : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                            }
                          >
                            {row.scoreDelta >= 0 ? `+${row.scoreDelta}` : row.scoreDelta} 分
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          <span
                            className={
                              row.annualCigsDelta <= 0
                                ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                                : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                            }
                          >
                            {row.annualCigsDelta <= 0
                              ? `減少 ${Math.abs(row.annualCigsDelta)} 支`
                              : `+${row.annualCigsDelta} 支`}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              row.over100Delta <= 0
                                ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                                : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                            }
                          >
                            {row.over100Delta > 0 ? `+${row.over100Delta}` : row.over100Delta} 天/年
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-2 text-right font-mono text-[#332419] tabular-nums whitespace-nowrap castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                          {formatPollutantValue(termMetric, row.valueA)} ➔{' '}
                          <strong>{formatPollutantValue(termMetric, row.valueB)}</strong>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              row.improvementPct >= 0
                                ? 'text-[#2B6649] font-semibold castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                                : 'text-[#A83828] font-semibold castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                            }
                          >
                            {row.improvementPct >= 0
                              ? `-${row.improvementPct}%`
                              : `+${Math.abs(row.improvementPct)}%`}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-0.5 ${
                              row.excessVsNationalPts >= 0
                                ? 'text-[#245C42] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                                : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                            }`}
                          >
                            {row.excessVsNationalPts >= 0 ? (
                              <TrendingDown className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <TrendingUp className="h-3 w-3" aria-hidden="true" />
                            )}
                            {row.excessVsNationalPts >= 0 ? '+' : ''}
                            {row.excessVsNationalPts} pts
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              row.over100Delta <= 0
                                ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                                : 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                            }
                          >
                            {row.over100Delta > 0 ? `+${row.over100Delta}` : row.over100Delta} 天/年
                          </span>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      )}
    </div>
  );
}
