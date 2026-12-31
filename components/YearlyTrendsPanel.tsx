'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BarChart3,
  CalendarRange,
  Check,
  Download,
  Flame,
  Info,
  Layers,
  Milestone,
  Minus,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { AIR_QUALITY_ZONES, normalizeCountyName } from '@/lib/air-quality';
import { isSeedAggregate } from '@/lib/currentTerm';
import { POWER_PLANT_HISTORY_DATA, YEARLY_TRENDS_DATA } from '@/lib/dataset';
import {
  buildCountyCoalOverlaySeries,
  getHostPlantsForCounty,
  MILESTONE_CATEGORY_META,
} from '@/lib/powerPlantHistory';
import {
  buildExportableTrendSvg,
  buildTrendPaths,
  CALIBRATION_LABEL,
  buildYearlyTrendSeries,
  formatSignedDelta,
  formatYearlyMetricValue,
  getVisibleNeutralTermBands,
  isDeltaImproved,
  PM25_STD_CURRENT,
  PM25_STD_LEGACY,
  YEARLY_METRIC_LIST,
} from '@/lib/yearlyTrends';
import type {
  PowerPlantMilestone,
  WorldThemeId,
  YearlyMetricKey,
  YearlyRangeMode,
} from '@/lib/types';
import ExpandableNote from './ExpandableNote';
import SeedDataBadge from './SeedDataBadge';

const IS_SEED = isSeedAggregate(YEARLY_TRENDS_DATA);

interface YearlyTrendsPanelProps {
  selectedCounty: string;
  worldTheme: WorldThemeId;
  onSelectCounty: (county: string) => void;
}

const ORDERED_COUNTIES: { zoneLabel: string; counties: string[] }[] = AIR_QUALITY_ZONES.filter(
  (z) => z.id !== 'all'
).map((z) => ({
  zoneLabel: z.label,
  counties: z.counties,
}));

export default function YearlyTrendsPanel({
  selectedCounty,
  worldTheme,
  onSelectCounty,
}: YearlyTrendsPanelProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';

  const [metric, setMetric] = useState<YearlyMetricKey>('pm25');
  const [rangeMode, setRangeMode] = useState<YearlyRangeMode>('recent_terms');
  const [showNationalAvg, setShowNationalAvg] = useState<boolean>(true);
  const [showPm25Standards, setShowPm25Standards] = useState<boolean>(true);
  const [showNeutralTermBands, setShowNeutralTermBands] = useState<boolean>(false);
  const [showCoalOverlay, setShowCoalOverlay] = useState<boolean>(true);
  const [showCoalMilestones, setShowCoalMilestones] = useState<boolean>(true);
  const [selectedPlantId, setSelectedPlantId] = useState<string>('');
  const [activeMilestoneKey, setActiveMilestoneKey] = useState<string | null>(null);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [exportState, setExportState] = useState<'idle' | 'exporting' | 'done' | 'error'>('idle');

  const canonicalCounty = normalizeCountyName(selectedCounty || '高雄市');

  const series = useMemo(
    () => buildYearlyTrendSeries(YEARLY_TRENDS_DATA, canonicalCounty, metric, rangeMode),
    [canonicalCounty, metric, rangeMode]
  );

  const visibleYears = useMemo(() => series.points.map((p) => p.year), [series.points]);
  const neutralBands = useMemo(
    () => (showNeutralTermBands ? getVisibleNeutralTermBands(visibleYears) : []),
    [showNeutralTermBands, visibleYears]
  );

  const hostPlants = useMemo(
    () => getHostPlantsForCounty(POWER_PLANT_HISTORY_DATA, canonicalCounty),
    [canonicalCounty]
  );

  const coalOverlay = useMemo(
    () =>
      buildCountyCoalOverlaySeries(
        POWER_PLANT_HISTORY_DATA,
        canonicalCounty,
        visibleYears,
        selectedPlantId || undefined
      ),
    [canonicalCounty, visibleYears, selectedPlantId]
  );

  const hasCoalOverlayActive = Boolean(coalOverlay && showCoalOverlay);
  const hasMilestonesActive = Boolean(coalOverlay && showCoalMilestones);

  const visibleMilestones = useMemo(() => {
    if (!coalOverlay) return [];
    const list: { year: number; idx: number; milestone: PowerPlantMilestone; key: string }[] = [];
    coalOverlay.points.forEach((pt, idx) => {
      pt.milestones.forEach((ms, mIdx) => {
        list.push({
          year: pt.year,
          idx,
          milestone: ms,
          key: `${coalOverlay.plant.id}-${pt.year}-${mIdx}`,
        });
      });
    });
    return list;
  }, [coalOverlay]);

  const activeMilestoneEntry = useMemo(() => {
    if (visibleMilestones.length === 0) return null;
    if (activeMilestoneKey) {
      const exact = visibleMilestones.find((m) => m.key === activeMilestoneKey);
      if (exact) return exact;
    }
    return visibleMilestones[visibleMilestones.length - 1];
  }, [activeMilestoneKey, visibleMilestones]);

  const activePoint = useMemo(() => {
    if (hoveredYear !== null) {
      const match = series.points.find((p) => p.year === hoveredYear);
      if (match) return match;
    }
    return series.latestValidPoint ?? series.points[series.points.length - 1] ?? null;
  }, [hoveredYear, series.latestValidPoint, series.points]);

  // SVG layout geometry (responsive width when <= 15 bars; horizontal scroll when > 15 bars)
  const barCount = Math.max(1, series.points.length);
  const marginLeft = 52;
  const marginRight = hasCoalOverlayActive
    ? 86
    : metric === 'pm25' && showPm25Standards
      ? 140
      : 28;
  const plotTop = 58;
  const plotHeight = 264;
  const plotBottom = plotTop + plotHeight;
  const bandAreaHeight = showNeutralTermBands ? 36 : 0;
  const svgHeight = plotBottom + 58 + bandAreaHeight;

  const baseWidth = series.needsHorizontalScroll
    ? Math.max(980, marginLeft + marginRight + barCount * 66)
    : 880;
  const plotRight = baseWidth - marginRight;
  const innerWidth = Math.max(200, plotRight - marginLeft);
  const stepX = innerWidth / barCount;
  const barWidth = Math.min(40, Math.max(22, stepX * 0.54));

  const yOf = (val: number) =>
    plotBottom -
    (Math.max(0, Math.min(series.yMax, val)) / Math.max(0.001, series.yMax)) * plotHeight;
  const xOf = (idx: number) => marginLeft + stepX * (idx + 0.5);

  const yOfCoal = (val: number) => {
    const maxCoal = coalOverlay?.coalYMax ?? 2000;
    return plotBottom - (Math.max(0, Math.min(maxCoal, val)) / Math.max(1, maxCoal)) * plotHeight;
  };

  const mainCoords = useMemo(
    () =>
      series.points.map((pt, idx) =>
        pt.value !== null ? { x: xOf(idx), y: yOf(pt.value) } : null
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series.points, series.yMax, baseWidth, marginRight]
  );

  const natCoords = useMemo(
    () =>
      series.points.map((pt, idx) =>
        pt.nationalValue !== null ? { x: xOf(idx), y: yOf(pt.nationalValue) } : null
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series.points, series.yMax, baseWidth, marginRight]
  );

  const coalCoords = useMemo(
    () =>
      coalOverlay
        ? coalOverlay.points.map((pt, idx) =>
            pt.coalMt !== null ? { x: xOf(idx), y: yOfCoal(pt.coalMt) } : null
          )
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [coalOverlay, baseWidth, marginRight]
  );

  const mainSmoothPaths = useMemo(
    () => buildTrendPaths(mainCoords, series.calibrationIndex),
    [mainCoords, series.calibrationIndex]
  );
  const natSmoothPaths = useMemo(
    () => (showNationalAvg ? buildTrendPaths(natCoords, series.calibrationIndex) : []),
    [natCoords, showNationalAvg, series.calibrationIndex]
  );
  const coalSmoothPaths = useMemo(
    () => (hasCoalOverlayActive ? buildTrendPaths(coalCoords, null) : []),
    [coalCoords, hasCoalOverlayActive]
  );

  const handleExportPng = async () => {
    if (exportState === 'exporting') return;
    setExportState('exporting');
    try {
      const svgMarkup = buildExportableTrendSvg({
        series,
        worldTheme,
        showNationalAvg,
        showPm25Standards,
        showNeutralTermBands,
        dataNotice: YEARLY_TRENDS_DATA.dataNotice,
        isSeedData: IS_SEED,
      });

      const parser = new DOMParser();
      const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
      const svgEl = doc.documentElement;
      const width = Number(svgEl.getAttribute('width') || 980);
      const height = Number(svgEl.getAttribute('height') || 560);

      const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      await new Promise<void>((resolve, reject) => {
        const img = new window.Image();
        img.onload = () => {
          try {
            const scale = 2; // HiDPI 2x export
            const canvas = document.createElement('canvas');
            canvas.width = width * scale;
            canvas.height = height * scale;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              throw new Error('Canvas 2D context unavailable');
            }
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0, width, height);

            const pngUrl = canvas.toDataURL('image/png');
            const link = document.createElement('a');
            link.href = pngUrl;
            link.download = `島嶼氣息_${series.county}_${series.metric}_${series.visibleStartYear}-${series.visibleEndYear}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            resolve();
          } catch (err) {
            URL.revokeObjectURL(url);
            reject(err);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('SVG rasterization failed'));
        };
        img.src = url;
      });

      setExportState('done');
      window.setTimeout(() => {
        setExportState('idle');
      }, 2600);
    } catch {
      setExportState('error');
      window.setTimeout(() => {
        setExportState('idle');
      }, 3000);
    }
  };

  // Theme color palette for SVG elements
  const palette = isCastle
    ? {
        grid: 'rgba(139, 114, 179, 0.24)',
        axisText: '#B9ADD0',
        yearText: '#EFE7DA',
        barTop: '#8B5CF6',
        barBottom: '#2F1F4E',
        barStroke: '#A78BFA',
        bestTop: '#34D399',
        bestBottom: '#144438',
        bestStroke: '#34D399',
        trendLine: '#F2D591',
        dotFill: '#171124',
        natLine: '#93C5FD',
        miniBg: '#251C38',
        miniBorder: '#65508A',
        miniText: '#F5EFE2',
        bestMiniBg: '#113A2F',
        bestMiniBorder: '#34D399',
        bestMiniText: '#86EFAC',
        hoverCol: 'rgba(242, 213, 145, 0.08)',
        stdCurr: '#FB7185',
        stdLeg: '#F59E0B',
        partialBg: '#3A2857',
        partialBorder: '#C9A66B',
        partialText: '#F6E2B3',
        bandEven: 'rgba(139, 92, 246, 0.16)',
        bandOdd: 'rgba(56, 189, 248, 0.13)',
        bandBorder: '#4F3E6D',
      }
    : isStorybook
      ? {
          grid: 'rgba(122, 92, 72, 0.18)',
          axisText: '#635044',
          yearText: '#3D2E25',
          barTop: '#E5965C',
          barBottom: '#F5E4CA',
          barStroke: '#C97B48',
          bestTop: '#6F8E78',
          bestBottom: '#D6E8DA',
          bestStroke: '#4E6B58',
          trendLine: '#C8533C',
          dotFill: '#FDF9F0',
          natLine: '#5A869E',
          miniBg: '#FDF9F0',
          miniBorder: '#C9B9A6',
          miniText: '#3D2E25',
          bestMiniBg: '#E7F1E9',
          bestMiniBorder: '#6F8E78',
          bestMiniText: '#2A4D38',
          hoverCol: 'rgba(143, 169, 150, 0.14)',
          stdCurr: '#C8533C',
          stdLeg: '#C9892B',
          partialBg: '#FBF2DC',
          partialBorder: '#D9A648',
          partialText: '#6B4812',
          bandEven: 'rgba(220, 232, 238, 0.55)',
          bandOdd: 'rgba(143, 169, 150, 0.22)',
          bandBorder: '#C9B9A6',
        }
      : isWuxia
        ? {
            grid: 'rgba(141, 152, 156, 0.28)',
            axisText: '#4A5357',
            yearText: '#1F2426',
            barTop: '#5B7B8C',
            barBottom: '#DFE5E7',
            barStroke: '#466170',
            bestTop: '#4D7A6E',
            bestBottom: '#D6E5E0',
            bestStroke: '#2D574C',
            trendLine: '#B83B2E',
            dotFill: '#FAF6EE',
            natLine: '#4A5357',
            miniBg: '#FAF6EE',
            miniBorder: '#C5BBA8',
            miniText: '#1F2426',
            bestMiniBg: '#E4EFEA',
            bestMiniBorder: '#4D7A6E',
            bestMiniText: '#2D574C',
            hoverCol: 'rgba(91, 123, 140, 0.12)',
            stdCurr: '#B83B2E',
            stdLeg: '#8C6239',
            partialBg: '#EFE8D9',
            partialBorder: '#8D989C',
            partialText: '#1F2426',
            bandEven: 'rgba(141, 152, 156, 0.16)',
            bandOdd: 'rgba(77, 122, 110, 0.14)',
            bandBorder: '#C5BBA8',
          }
        : isXianxia
          ? {
              grid: 'rgba(124, 178, 191, 0.22)',
              axisText: '#B9D3D6',
              yearText: '#EFF6F6',
              barTop: '#47B89B',
              barBottom: '#173B47',
              barStroke: '#7CE0C3',
              bestTop: '#7CE0C3',
              bestBottom: '#164440',
              bestStroke: '#7CE0C3',
              trendLine: '#F2C96B',
              dotFill: '#10222E',
              natLine: '#8BD3E6',
              miniBg: '#152936',
              miniBorder: '#2E5466',
              miniText: '#EFF6F6',
              bestMiniBg: '#123736',
              bestMiniBorder: '#47B89B',
              bestMiniText: '#7CE0C3',
              hoverCol: 'rgba(242, 201, 107, 0.10)',
              stdCurr: '#FFAE99',
              stdLeg: '#F2C96B',
              partialBg: '#1E4457',
              partialBorder: '#D8B872',
              partialText: '#F2C96B',
              bandEven: 'rgba(71, 184, 155, 0.16)',
              bandOdd: 'rgba(139, 211, 230, 0.14)',
              bandBorder: '#2E5466',
            }
          : {
              grid: 'rgba(138, 116, 92, 0.22)',
              axisText: '#6D5C4B',
              yearText: '#332419',
              barTop: '#C97B4B',
              barBottom: '#F1DAB6',
              barStroke: '#A85C30',
              bestTop: '#4E8D66',
              bestBottom: '#CEE6D4',
              bestStroke: '#3E7A56',
              trendLine: '#8A3B1E',
              dotFill: '#FFFBF2',
              natLine: '#3C6E91',
              miniBg: '#FFFDF7',
              miniBorder: '#CBB694',
              miniText: '#332419',
              bestMiniBg: '#E4F3E8',
              bestMiniBorder: '#4E8D66',
              bestMiniText: '#1D5636',
              hoverCol: 'rgba(180, 130, 74, 0.10)',
              stdCurr: '#C23B2B',
              stdLeg: '#B4691E',
              partialBg: '#F3E5CA',
              partialBorder: '#C08D42',
              partialText: '#7A4913',
              bandEven: 'rgba(184, 142, 92, 0.16)',
              bandOdd: 'rgba(116, 152, 128, 0.16)',
              bandBorder: '#D5C3A5',
            };

  const rangeImproved = isDeltaImproved(series.rangeDelta, metric);
  const activeYoyImproved = isDeltaImproved(activePoint?.yoyDelta, metric);
  const activeVsNatImproved = isDeltaImproved(activePoint?.vsNationalDelta, metric);

  return (
    <section
      className="space-y-4"
      aria-label="歷年年度空品趨勢複合圖"
      data-testid="yearly-trends-panel"
    >
      {/* Header & Controls Card */}
      <div className="desk-cardstock rounded-2xl p-4 sm:p-5">
        {/* Row 1: Title + Export PNG Button */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 font-serif text-lg font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
              <BarChart3
                className="h-5 w-5 shrink-0 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]"
                aria-hidden="true"
              />
              <span>
                {series.county}・{series.meta.label}歷年年度趨勢
              </span>
              {IS_SEED ? <SeedDataBadge /> : null}
            </h2>
            <p className="mt-1 text-left text-sm leading-relaxed text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              {series.meta.description}；橫軸僅標示客觀年份，支援疊加主力電廠用煤曲線。
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportPng}
            disabled={exportState === 'exporting'}
            data-testid="trends-export-png-btn"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#C6B18E] bg-[#352418] px-3.5 py-2 text-[0.8125rem] font-semibold text-[#FCEAC6] shadow-xs transition-colors hover:bg-[#493222] disabled:opacity-60 castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#4A346E] storybook:border-[#B24430] storybook:bg-[#C8533C] storybook:text-[#FDF9F0] storybook:hover:bg-[#B24430] wuxia:border-[#B83B2E] wuxia:bg-[#B83B2E] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#962D22] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B] xianxia:hover:bg-[#245168]"
          >
            {exportState === 'done' ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#86EFAC]" aria-hidden="true" />
                <span>已下載高解析圖卡</span>
              </>
            ) : exportState === 'error' ? (
              <>
                <ShieldAlert className="h-3.5 w-3.5 text-[#FCA5A5]" aria-hidden="true" />
                <span>匯出失敗，請再試</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{exportState === 'exporting' ? '圖卡繪製中…' : '匯出趨勢圖卡'}</span>
              </>
            )}
          </button>
        </div>

        {/* Row 2: County Selector + Dynamic Year Range + 4 Annual Metrics */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#DFD1B8] pt-3.5 castle:border-[#3D3152] wuxia:border-[#D4CBB8] xianxia:border-[#224254]">
          {/* 22-County Select */}
          <label className="inline-flex items-center gap-2 text-[0.8125rem] font-semibold text-[#5C4B3B] castle:text-[#CFC3E0] wuxia:text-[#1F2426] xianxia:text-[#CBE0E3]">
            <span className="whitespace-nowrap">縣市</span>
            <select
              value={series.county}
              onChange={(e) => {
                onSelectCounty(normalizeCountyName(e.target.value));
                setHoveredYear(null);
              }}
              aria-label="選擇歷年趨勢縣市"
              data-testid="trends-county-select"
              className="rounded-lg border border-[#D4C4A8] bg-[#FFFBF2] px-2.5 py-1.5 text-[0.8125rem] font-semibold text-[#332419] focus:border-[#9A3412] focus:outline-none castle:border-[#4F3F6B] castle:bg-[#191326] castle:text-[#F5EFE2] castle:focus:border-[#E5C17A] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:focus:border-[#4D7A6E] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:focus:border-[#D8B872]"
            >
              {ORDERED_COUNTIES.map((group) => (
                <optgroup key={group.zoneLabel} label={`${group.zoneLabel}空品區`}>
                  {group.counties.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {/* Dynamic Year Range Switcher */}
          <div
            className="inline-flex flex-wrap rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] wuxia:border-[#C5BBA8] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
            role="group"
            aria-label="切換歷年年份區間"
            data-testid="trends-range-switch"
          >
            <button
              type="button"
              onClick={() => {
                setRangeMode('recent_terms');
                setHoveredYear(null);
              }}
              aria-pressed={rangeMode === 'recent_terms'}
              data-testid="trends-range-recent"
              className={`rounded-md px-2.5 py-1.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                rangeMode === 'recent_terms'
                  ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                  : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
              }`}
            >
              {series.defaultRangeStart}–{series.allEndYear}（近三屆）
            </button>
            <button
              type="button"
              onClick={() => {
                setRangeMode('all');
                setHoveredYear(null);
              }}
              aria-pressed={rangeMode === 'all'}
              data-testid="trends-range-all"
              className={`rounded-md px-2.5 py-1.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                rangeMode === 'all'
                  ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                  : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
              }`}
            >
              全部可用年份（{series.allStartYear}–{series.allEndYear}）
            </button>
          </div>
        </div>

        {/* Row 3: 4 Annual Metric Tabs + Optional Overlays */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
          <div
            className="inline-flex flex-wrap gap-1 rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-1 castle:border-[#4A3C63] castle:bg-[#141020] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
            role="group"
            aria-label="切換歷年統計指標"
            data-testid="trends-metric-switch"
          >
            {YEARLY_METRIC_LIST.map((m) => {
              const active = metric === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMetric(m.key)}
                  aria-pressed={active}
                  data-testid={`trends-metric-${m.key}`}
                  className={`rounded-md px-2.5 py-1 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#FFFBF2] text-[#332419] shadow-xs castle:bg-[#3A2857] castle:text-[#F2D591] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F5EFE2] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                  }`}
                >
                  {m.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNationalAvg((prev) => !prev)}
              aria-pressed={showNationalAvg}
              data-testid="trends-toggle-national"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                showNationalAvg
                  ? 'border-[#3C6E91]/60 bg-[#E6F0F7] text-[#1E4B6B] castle:border-[#93C5FD]/60 castle:bg-[#1A2D46] castle:text-[#BFDBFE] xianxia:border-[#8BD3E6]/60 xianxia:bg-[#133344] xianxia:text-[#8BD3E6]'
                  : 'border-[#D4C4A8] bg-[#FFFBF2]/70 text-[#6D5C4B] hover:text-[#332419] castle:border-[#44365C] castle:bg-[#1A1426] castle:text-[#A89BB8] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#9EC2C7] xianxia:hover:text-[#EFF6F6]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>疊加全臺平均基準線</span>
            </button>

            {metric === 'pm25' && (
              <button
                type="button"
                onClick={() => setShowPm25Standards((prev) => !prev)}
                aria-pressed={showPm25Standards}
                data-testid="trends-toggle-standards"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                  showPm25Standards
                    ? 'border-[#C23B2B]/50 bg-[#FBEAE6] text-[#94261A] castle:border-[#FB7185]/60 castle:bg-[#3D1B28] castle:text-[#FDA4AF] xianxia:border-[#FFAE99]/60 xianxia:bg-[#38232A] xianxia:text-[#FFAE99]'
                    : 'border-[#D4C4A8] bg-[#FFFBF2]/70 text-[#6D5C4B] hover:text-[#332419] castle:border-[#44365C] castle:bg-[#1A1426] castle:text-[#A89BB8] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#9EC2C7] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <span>國家標準線（12.0 / 15.0）</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNeutralTermBands((prev) => !prev)}
              aria-pressed={showNeutralTermBands}
              data-testid="trends-toggle-term-bands"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                showNeutralTermBands
                  ? 'border-[#9A6B2F]/60 bg-[#F5E8CE] text-[#6B4311] castle:border-[#E5C17A]/60 castle:bg-[#34264E] castle:text-[#F6E2B3] xianxia:border-[#D8B872]/65 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                  : 'border-[#D4C4A8] bg-[#FFFBF2]/70 text-[#6D5C4B] hover:text-[#332419] castle:border-[#44365C] castle:bg-[#1A1426] castle:text-[#A89BB8] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#9EC2C7] xianxia:hover:text-[#EFF6F6]'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
              <span>顯示四年屆次年份區間條</span>
            </button>
          </div>
        </div>

        {/* Row 4 (Step 6): Coal Consumption & Fuel Improvement Milestones Overlay Controls */}
        {hostPlants.length > 0 && coalOverlay && (
          <div
            data-testid="trends-coal-controls"
            className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#DFC7A0] bg-[#FBF3E2] px-3.5 py-2.5 castle:border-[#53426E] castle:bg-[#1B1429] xianxia:border-[#2E5466] xianxia:bg-[#10222E]"
          >
            <div className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
              <span className="inline-flex items-center gap-1 font-serif font-bold text-[#7A3E12] castle:text-[#F5C76B] xianxia:text-[#F2C96B]">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                <span>大型火力電廠對照（{coalOverlay.plant.name}）</span>
              </span>

              {hostPlants.length > 1 && (
                <div
                  role="group"
                  aria-label="選擇對照電廠"
                  className="inline-flex rounded-md border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
                >
                  {hostPlants.map((pl) => {
                    const active = coalOverlay.plant.id === pl.id;
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlantId(pl.id);
                          setActiveMilestoneKey(null);
                        }}
                        aria-pressed={active}
                        className={`rounded px-2 py-0.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#352418] text-[#FCEAC6] castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                            : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                        }`}
                      >
                        {pl.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCoalOverlay((prev) => !prev)}
                aria-pressed={showCoalOverlay}
                data-testid="trends-toggle-coal-overlay"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                  showCoalOverlay
                    ? 'border-[#B45309]/65 bg-[#FCE9CC] text-[#7A3408] castle:border-[#F59E0B]/70 castle:bg-[#3B2614] castle:text-[#FCD34D] xianxia:border-[#D8B872]/70 xianxia:bg-[#2F2B1D] xianxia:text-[#F2C96B]'
                    : 'border-[#D4C4A8] bg-[#FFFBF2]/75 text-[#6D5C4B] hover:text-[#332419] castle:border-[#44365C] castle:bg-[#161124] castle:text-[#A89BB8] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29] xianxia:text-[#9EC2C7] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                <span>疊加主力電廠用煤量（萬公噸）</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCoalMilestones((prev) => !prev)}
                aria-pressed={showCoalMilestones}
                data-testid="trends-toggle-coal-milestones"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap ${
                  showCoalMilestones
                    ? 'border-[#2E6B52]/65 bg-[#E4F3EA] text-[#1D5636] castle:border-[#34D399]/70 castle:bg-[#133329] castle:text-[#6EE7B7] xianxia:border-[#47B89B]/65 xianxia:bg-[#123736] xianxia:text-[#7CE0C3]'
                    : 'border-[#D4C4A8] bg-[#FFFBF2]/75 text-[#6D5C4B] hover:text-[#332419] castle:border-[#44365C] castle:bg-[#161124] castle:text-[#A89BB8] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29] xianxia:text-[#9EC2C7] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <Milestone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>顯示減煤／換煤／改燃氣里程碑</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Composite Chart Card */}
      <div className="desk-cardstock rounded-2xl p-4 sm:p-5">
        {/* 3 Compact Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {/* KPI 1: Latest Year */}
          <div className="rounded-xl border border-[#DFD1B8] bg-[#FAF3E4]/85 px-3.5 py-2.5 castle:border-[#3E3154] castle:bg-[#191326]/90 xianxia:border-[#2E5466] xianxia:bg-[#10222E]/90">
            <div className="flex items-center justify-between gap-2 text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#B9ADD0] xianxia:text-[#B9D3D6]">
              <span>
                最新年度（{series.latestValidPoint?.year ?? '—'} 年）
              </span>
              {series.latestValidPoint?.isPartialYear && (
                <span className="rounded bg-[#EFE2C8] px-1.5 py-0.5 text-[0.8125rem] font-bold text-[#7A4913] castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]">
                  累計至今
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                {formatYearlyMetricValue(series.latestValidPoint?.value, metric)}
              </span>
              <span className="text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                {series.meta.unit}
              </span>
            </div>
          </div>

          {/* KPI 2: Range Long-term Delta */}
          <div className="rounded-xl border border-[#DFD1B8] bg-[#FAF3E4]/85 px-3.5 py-2.5 castle:border-[#3E3154] castle:bg-[#191326]/90 xianxia:border-[#2E5466] xianxia:bg-[#10222E]/90">
            <div className="text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#B9ADD0] xianxia:text-[#B9D3D6]">
              區間長期變化（{series.firstValidPoint?.year ?? '—'} → {series.latestValidPoint?.year ?? '—'}）
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              {rangeImproved === true ? (
                <TrendingDown
                  className="h-4 w-4 shrink-0 text-[#2E7D4A] castle:text-[#34D399] xianxia:text-[#7CE0C3]"
                  aria-hidden="true"
                />
              ) : rangeImproved === false ? (
                <TrendingUp
                  className="h-4 w-4 shrink-0 text-[#B83B2A] castle:text-[#FB7185] xianxia:text-[#FFAE99]"
                  aria-hidden="true"
                />
              ) : (
                <Minus className="h-4 w-4 shrink-0 text-[#6D5C4B] xianxia:text-[#B9D3D6]" aria-hidden="true" />
              )}
              <span
                className={`font-mono text-xl font-bold ${
                  rangeImproved === true
                    ? 'text-[#256D3F] castle:text-[#6EE7B7] xianxia:text-[#7CE0C3]'
                    : rangeImproved === false
                      ? 'text-[#A83224] castle:text-[#FDA4AF] xianxia:text-[#FFAE99]'
                      : 'text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]'
                }`}
              >
                {formatSignedDelta(series.rangeDelta, metric)} {series.meta.unit}
              </span>
              {series.rangeDeltaPercent !== null && (
                <span className="font-mono text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                  ({series.rangeDeltaPercent > 0 ? '+' : ''}
                  {series.rangeDeltaPercent}%)
                </span>
              )}
            </div>
          </div>

          {/* KPI 3: Range Best Point */}
          <div className="rounded-xl border border-[#BBD9C2] bg-[#EAF5ED]/90 px-3.5 py-2.5 castle:border-[#245C4B] castle:bg-[#112A24]/90 xianxia:border-[#47B89B]/55 xianxia:bg-[#123736]/90">
            <div className="flex items-center gap-1 text-[0.8125rem] font-semibold text-[#1F5C38] castle:text-[#6EE7B7] xianxia:text-[#7CE0C3]">
              <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{series.meta.bestBadgeLabel}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-[#1B4F30] castle:text-[#A7F3D0] xianxia:text-[#EFF6F6]">
                {formatYearlyMetricValue(series.bestPoint?.value, metric)}
              </span>
              <span className="text-[0.8125rem] font-semibold text-[#2E6E47] castle:text-[#6EE7B7] xianxia:text-[#7CE0C3]">
                {series.meta.unit}（{series.bestPoint?.year ?? '—'} 年）
              </span>
            </div>
          </div>
        </div>

        {/* Zero-CLS Hover / Focus Detail Inspector Bar */}
        <div
          className="mt-3 flex min-h-[54px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] px-3.5 py-2 text-[0.8125rem] castle:border-[#45375E] castle:bg-[#151021] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
          data-testid="trends-hover-detail"
        >
          {activePoint ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#352418] px-2 py-0.5 font-mono text-[0.8125rem] font-bold text-[#FCEAC6] castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]">
                  {activePoint.year} 年
                </span>
                {activePoint.isPartialYear && (
                  <span className="rounded-md border border-[#C08D42]/60 bg-[#F3E5CA] px-1.5 py-0.5 text-[0.8125rem] font-semibold text-[#7A4913] castle:border-[#C9A66B]/60 castle:bg-[#2F2149] castle:text-[#F6E2B3] xianxia:border-[#D8B872]/60 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]">
                    累計至今
                  </span>
                )}
                {activePoint.value !== null ? (
                  <span className="font-semibold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {series.county}：
                    <strong className="ml-0.5 font-mono text-sm">
                      {formatYearlyMetricValue(activePoint.value, metric)}
                    </strong>{' '}
                    {series.meta.unit}
                  </span>
                ) : (
                  <span className="font-semibold text-[#9A3412] castle:text-[#FDA4AF] xianxia:text-[#FFAE99]">
                    {activePoint.missingReason ?? '該年度無監測資料'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[0.8125rem]">
                <span className="text-[#5C4B3B] castle:text-[#C5B9D8] xianxia:text-[#B9D3D6]">
                  較前一年變化：
                  <strong
                    className={`ml-1 font-mono ${
                      activeYoyImproved === true
                        ? 'text-[#256D3F] castle:text-[#6EE7B7] xianxia:text-[#7CE0C3]'
                        : activeYoyImproved === false
                          ? 'text-[#A83224] castle:text-[#FDA4AF] xianxia:text-[#FFAE99]'
                          : 'text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]'
                    }`}
                  >
                    {activePoint.yoyDelta !== null
                      ? `${formatSignedDelta(activePoint.yoyDelta, metric)} ${series.meta.unit}${
                          activePoint.yoyPercent !== null
                            ? ` (${activePoint.yoyPercent > 0 ? '+' : ''}${activePoint.yoyPercent}%)`
                            : ''
                        }`
                      : activePoint.isCalibrationStart
                        ? '量測方式不同，不比較'
                        : '無前一年基準'}
                  </strong>
                </span>

                <span className="text-[#5C4B3B] castle:text-[#C5B9D8] xianxia:text-[#B9D3D6]">
                  與同期全臺平均差距：
                  <strong
                    className={`ml-1 font-mono ${
                      activeVsNatImproved === true
                        ? 'text-[#256D3F] castle:text-[#6EE7B7] xianxia:text-[#7CE0C3]'
                        : activeVsNatImproved === false
                          ? 'text-[#A83224] castle:text-[#FDA4AF] xianxia:text-[#FFAE99]'
                          : 'text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]'
                    }`}
                  >
                    {activePoint.vsNationalDelta !== null
                      ? `${formatSignedDelta(activePoint.vsNationalDelta, metric)} ${series.meta.unit}（全臺 ${formatYearlyMetricValue(activePoint.nationalValue, metric)}）`
                      : '—'}
                  </strong>
                </span>
              </div>
            </>
          ) : (
            <span className="text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              滑鼠移至任一年度長條即可檢視逐年變化與全臺對照。
            </span>
          )}
        </div>

        {/* Scroll hint when > 15 bars */}
        {series.needsHorizontalScroll && (
          <div
            className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]"
            data-testid="trends-scroll-hint"
          >
            <span>
              目前顯示 {series.points.length} 個年度（{series.visibleStartYear}–{series.visibleEndYear}），可左右捲動檢視完整年份。
            </span>
            <span className="font-mono font-medium shrink-0">← 左右滑動檢視 →</span>
          </div>
        )}

        {/* Composite SVG Chart Stage */}
        <div
          className={`mt-2 rounded-xl border border-[#E2D4BC] bg-[#FFFDF7]/90 p-2 castle:border-[#3D3054] castle:bg-[#140F20]/90 xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]/90 ${
            series.needsHorizontalScroll ? 'overflow-x-auto' : 'overflow-x-auto'
          }`}
          data-testid="trends-chart-scroll-container"
        >
          <svg
            viewBox={`0 0 ${baseWidth} ${svgHeight}`}
            width={series.needsHorizontalScroll ? baseWidth : undefined}
            className={series.needsHorizontalScroll ? 'block h-auto min-w-[980px]' : 'block h-auto w-full'}
            role="img"
            aria-label={`${series.county} ${series.visibleStartYear} 至 ${series.visibleEndYear} 年 ${series.meta.label} 複合趨勢圖`}
            data-testid="trends-chart-svg"
          >
            <defs>
              <linearGradient id="yearlyMainBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.barTop} stopOpacity="0.92" />
                <stop offset="100%" stopColor={palette.barBottom} stopOpacity="0.58" />
              </linearGradient>
              <linearGradient id="yearlyBestBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.bestTop} stopOpacity="0.96" />
                <stop offset="100%" stopColor={palette.bestBottom} stopOpacity="0.65" />
              </linearGradient>
              <pattern
                id="partialYearHatch"
                width="8"
                height="8"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="8"
                  stroke={isCastle || isXianxia ? 'rgba(242,201,107,0.28)' : 'rgba(255,251,242,0.48)'}
                  strokeWidth="2.5"
                />
              </pattern>
            </defs>

            {/* Unit Label & Inline Legend */}
            <text
              x={marginLeft}
              y={22}
              fontSize="11"
              fontWeight="600"
              fill={palette.axisText}
            >
              單位：{series.meta.unit}
            </text>

            <g
              transform={`translate(${
                plotRight -
                (showNationalAvg ? 248 : 112) -
                (hasCoalOverlayActive ? 148 : 0)
              }, 18)`}
            >
              <line
                x1="0"
                y1="0"
                x2="20"
                y2="0"
                stroke={palette.trendLine}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle
                cx="10"
                cy="0"
                r="3.2"
                fill={palette.dotFill}
                stroke={palette.trendLine}
                strokeWidth="2"
              />
              <text x="26" y="4" fontSize="11" fontWeight="600" fill={palette.axisText}>
                {series.county}趨勢
              </text>

              {showNationalAvg && (
                <g transform="translate(118, 0)">
                  <line
                    x1="0"
                    y1="0"
                    x2="22"
                    y2="0"
                    stroke={palette.natLine}
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    strokeLinecap="round"
                  />
                  <text x="28" y="4" fontSize="11" fontWeight="600" fill={palette.natLine}>
                    全臺平均基準線
                  </text>
                </g>
              )}

              {hasCoalOverlayActive && coalOverlay && (
                <g transform={`translate(${showNationalAvg ? 256 : 118}, 0)`}>
                  <line
                    x1="0"
                    y1="0"
                    x2="22"
                    y2="0"
                    stroke={isCastle ? '#F59E0B' : isXianxia ? '#F2C96B' : '#B45309'}
                    strokeWidth="2.4"
                    strokeDasharray="6 3"
                    strokeLinecap="round"
                  />
                  <text
                    x="28"
                    y="4"
                    fontSize="11"
                    fontWeight="700"
                    fill={isCastle ? '#FCD34D' : isXianxia ? '#F2C96B' : '#9A3412'}
                  >
                    {coalOverlay.plant.shortName}用煤(萬噸)
                  </text>
                </g>
              )}
            </g>

            {/* Horizontal Grid Lines & Y-Axis Ticks */}
            {series.yTicks.map((tick) => {
              const y = yOf(tick);
              return (
                <g key={tick}>
                  <line
                    x1={marginLeft}
                    y1={y}
                    x2={plotRight}
                    y2={y}
                    stroke={palette.grid}
                    strokeWidth={tick === 0 ? 1.25 : 1}
                    strokeDasharray={tick === 0 ? undefined : '3 4'}
                  />
                  <text
                    x={marginLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    className="font-mono"
                    fill={palette.axisText}
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* 2014 年前後 PM2.5 量測方式不同的分界 */}
            {series.calibrationIndex !== null && (
              <g data-testid="trends-calibration-line">
                <line
                  x1={xOf(series.calibrationIndex) - stepX / 2}
                  y1={plotTop}
                  x2={xOf(series.calibrationIndex) - stepX / 2}
                  y2={plotBottom}
                  stroke={palette.axisText}
                  strokeWidth="1.4"
                  strokeDasharray="2 4"
                />
                <text
                  x={xOf(series.calibrationIndex) - stepX / 2}
                  y={plotTop - 6}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="600"
                  fill={palette.axisText}
                >
                  {CALIBRATION_LABEL}
                </text>
              </g>
            )}

            {/* Dual PM2.5 National Standard Dashed Reference Lines */}
            {metric === 'pm25' && showPm25Standards && (
              <g data-testid="trends-pm25-standards">
                {/* Legacy 15.0 μg/m³ */}
                <line
                  x1={marginLeft}
                  y1={yOf(PM25_STD_LEGACY)}
                  x2={plotRight}
                  y2={yOf(PM25_STD_LEGACY)}
                  stroke={palette.stdLeg}
                  strokeWidth="1.4"
                  strokeDasharray="6 4"
                  strokeOpacity="0.82"
                />
                <text
                  x={hasCoalOverlayActive ? plotRight - 6 : plotRight + 8}
                  y={hasCoalOverlayActive ? yOf(PM25_STD_LEGACY) - 4 : yOf(PM25_STD_LEGACY) + 4}
                  textAnchor={hasCoalOverlayActive ? 'end' : 'start'}
                  fontSize="11"
                  fontWeight="700"
                  fill={palette.stdLeg}
                >
                  舊制標準 {PM25_STD_LEGACY.toFixed(1)}
                </text>

                {/* Current 12.0 μg/m³ (2024/09 revision) */}
                <line
                  x1={marginLeft}
                  y1={yOf(PM25_STD_CURRENT)}
                  x2={plotRight}
                  y2={yOf(PM25_STD_CURRENT)}
                  stroke={palette.stdCurr}
                  strokeWidth="1.9"
                  strokeDasharray="7 4"
                />
                <text
                  x={hasCoalOverlayActive ? plotRight - 6 : plotRight + 8}
                  y={hasCoalOverlayActive ? yOf(PM25_STD_CURRENT) - 4 : yOf(PM25_STD_CURRENT) + 4}
                  textAnchor={hasCoalOverlayActive ? 'end' : 'start'}
                  fontSize="11"
                  fontWeight="700"
                  fill={palette.stdCurr}
                >
                  現行標準 {PM25_STD_CURRENT.toFixed(1)}
                </text>
              </g>
            )}

            {/* Right Secondary Y-Axis for Coal Consumption (萬公噸) */}
            {hasCoalOverlayActive && coalOverlay && (
              <g data-testid="trends-coal-right-axis">
                <line
                  x1={plotRight}
                  y1={plotTop}
                  x2={plotRight}
                  y2={plotBottom}
                  stroke={isCastle ? '#F59E0B' : isXianxia ? '#F2C96B' : '#B45309'}
                  strokeWidth="1.2"
                  strokeOpacity="0.65"
                />
                <text
                  x={plotRight + 8}
                  y={plotTop - 10}
                  fontSize="11"
                  fontWeight="700"
                  fill={isCastle ? '#FCD34D' : isXianxia ? '#F2C96B' : '#9A3412'}
                >
                  用煤(萬噸)
                </text>
                {coalOverlay.coalYTicks.map((tick) => {
                  const y = yOfCoal(tick);
                  return (
                    <g key={`coal-tick-${tick}`}>
                      <line
                        x1={plotRight}
                        y1={y}
                        x2={plotRight + 4}
                        y2={y}
                        stroke={isCastle ? '#F59E0B' : isXianxia ? '#F2C96B' : '#B45309'}
                        strokeWidth="1"
                      />
                      <text
                        x={plotRight + 8}
                        y={y + 3.5}
                        fontSize="11"
                        className="font-mono"
                        fill={isCastle ? '#FCD34D' : isXianxia ? '#F2C96B' : '#9A3412'}
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Bars, Column Spotlights, Top Value Mini-Cards, Best Badge & Year-Only X-Axis */}
            {series.points.map((pt, idx) => {
              const cx = xOf(idx);
              const bx = cx - barWidth / 2;
              const isHovered = hoveredYear === pt.year;
              const yearY = plotBottom + 21;

              const barTop = pt.value !== null ? yOf(pt.value) : plotBottom - 18;
              const barH = pt.value !== null ? Math.max(4, plotBottom - barTop) : 18;
              const valStr = formatYearlyMetricValue(pt.value, metric);
              const miniW = Math.max(40, valStr.length * 7.6 + 12);
              const miniH = 21;
              const miniY = Math.max(30, barTop - 32);

              return (
                <g
                  key={pt.year}
                  className="cursor-pointer outline-none"
                  tabIndex={0}
                  role="button"
                  aria-label={
                    pt.value !== null
                      ? `${pt.year} 年 ${series.meta.shortLabel} ${valStr} ${series.meta.unit}`
                      : `${pt.year} 年 ${pt.missingReason ?? '無資料'}`
                  }
                  data-testid={`trends-bar-${pt.year}`}
                  onMouseEnter={() => setHoveredYear(pt.year)}
                  onMouseLeave={() => setHoveredYear(null)}
                  onFocus={() => setHoveredYear(pt.year)}
                  onBlur={() => setHoveredYear(null)}
                >
                  {/* Hover column spotlight & generous hit target */}
                  <rect
                    x={cx - stepX / 2}
                    y={plotTop - 16}
                    width={stepX}
                    height={plotHeight + 52}
                    rx="8"
                    fill={isHovered ? palette.hoverCol : 'transparent'}
                  />

                  {pt.value !== null ? (
                    <>
                      {/* Main gradient rounded bar */}
                      <rect
                        x={bx}
                        y={barTop}
                        width={barWidth}
                        height={barH}
                        rx="6"
                        fill={pt.isBestPoint ? 'url(#yearlyBestBarGrad)' : 'url(#yearlyMainBarGrad)'}
                        fillOpacity={pt.isPartialYear ? 0.85 : isHovered ? 1 : 0.92}
                        stroke={pt.isBestPoint ? palette.bestStroke : palette.barStroke}
                        strokeWidth={isHovered ? 1.8 : 1}
                        strokeOpacity={isHovered ? 0.9 : 0.45}
                        strokeDasharray={pt.isPartialYear ? '4 2.5' : undefined}
                      />

                      {/* Subtle diagonal hatch on partial year (e.g. 2026) */}
                      {pt.isPartialYear && (
                        <rect
                          x={bx}
                          y={barTop}
                          width={barWidth}
                          height={barH}
                          rx="6"
                          fill="url(#partialYearHatch)"
                          pointerEvents="none"
                        />
                      )}

                      {/* Top Value Mini-Card Box */}
                      <rect
                        x={cx - miniW / 2}
                        y={miniY}
                        width={miniW}
                        height={miniH}
                        rx="6"
                        fill={pt.isBestPoint ? palette.bestMiniBg : palette.miniBg}
                        stroke={
                          isHovered
                            ? palette.trendLine
                            : pt.isBestPoint
                              ? palette.bestMiniBorder
                              : palette.miniBorder
                        }
                        strokeWidth={isHovered || pt.isBestPoint ? 1.5 : 1}
                      />
                      <text
                        x={cx}
                        y={miniY + 14}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        className="font-mono"
                        fill={pt.isBestPoint ? palette.bestMiniText : palette.miniText}
                      >
                        {valStr}
                      </text>

                      {/* Auto-detected Best Point Pill */}
                      {pt.isBestPoint && (
                        <g data-testid="trends-best-badge">
                          <rect
                            x={cx - 47}
                            y={Math.max(4, miniY - 23)}
                            width={94}
                            height={19}
                            rx="9.5"
                            fill={palette.bestMiniBg}
                            stroke={palette.bestMiniBorder}
                            strokeWidth="1"
                          />
                          <text
                            x={cx}
                            y={Math.max(4, miniY - 23) + 13.5}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill={palette.bestMiniText}
                          >
                            {series.meta.bestBadgeLabel}
                          </text>
                        </g>
                      )}
                    </>
                  ) : (
                    <>
                      {/* Graceful Null/Missing Placeholder */}
                      <rect
                        x={bx}
                        y={plotBottom - 22}
                        width={barWidth}
                        height={22}
                        rx="4"
                        fill="none"
                        stroke={palette.grid}
                        strokeWidth="1.2"
                        strokeDasharray="3 2"
                      />
                      <text
                        x={cx}
                        y={plotBottom - 7}
                        textAnchor="middle"
                        fontSize="11"
                        fill={palette.axisText}
                      >
                        無資料
                      </text>
                    </>
                  )}

                  {/* X-Axis Year Number ONLY (Zero Politician Names) */}
                  <text
                    x={cx}
                    y={yearY}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight={isHovered || pt.isBestPoint ? '800' : '700'}
                    className="font-mono"
                    fill={isHovered ? palette.trendLine : palette.yearText}
                  >
                    {pt.year}
                  </text>

                  {/* Partial Year Tag (累計至今) */}
                  {pt.isPartialYear && (
                    <g data-testid="trends-partial-year-badge">
                      <rect
                        x={cx - 28}
                        y={yearY + 6}
                        width={56}
                        height={18}
                        rx="9"
                        fill={palette.partialBg}
                        stroke={palette.partialBorder}
                        strokeWidth="0.9"
                      />
                      <text
                        x={cx}
                        y={yearY + 19}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill={palette.partialText}
                      >
                        累計至今
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* National Average Dashed Reference Polyline */}
            {showNationalAvg && (
              <g pointerEvents="none" data-testid="trends-national-line">
                {natSmoothPaths.map((d, i) => (
                  <path
                    key={`nat-seg-${i}`}
                    d={d}
                    fill="none"
                    stroke={palette.natLine}
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    strokeLinecap="round"
                    opacity="0.9"
                  />
                ))}
                {natCoords.map((pt, idx) =>
                  pt ? (
                    <circle
                      key={`nat-dot-${series.points[idx].year}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredYear === series.points[idx].year ? 3.5 : 2.3}
                      fill={palette.natLine}
                      opacity="0.92"
                    />
                  ) : null
                )}
              </g>
            )}

            {/* Main Smooth Trend Line & Dots */}
            <g pointerEvents="none">
              {mainSmoothPaths.map((d, i) => (
                <path
                  key={`main-seg-${i}`}
                  d={d}
                  fill="none"
                  stroke={palette.trendLine}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {mainCoords.map((pt, idx) => {
                if (!pt) return null;
                const row = series.points[idx];
                const isHovered = hoveredYear === row.year;
                return (
                  <circle
                    key={`dot-${row.year}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 5.6 : row.isBestPoint ? 4.8 : 3.6}
                    fill={row.isBestPoint ? palette.bestStroke : palette.dotFill}
                    stroke={row.isBestPoint ? palette.dotFill : palette.trendLine}
                    strokeWidth="2.2"
                  />
                );
              })}
            </g>

            {/* Step 6: Coal Consumption Secondary-Axis Polyline */}
            {hasCoalOverlayActive && coalOverlay && (
              <g pointerEvents="none" data-testid="trends-coal-line">
                {coalSmoothPaths.map((d, i) => (
                  <path
                    key={`coal-seg-${i}`}
                    d={d}
                    fill="none"
                    stroke={isCastle ? '#F59E0B' : isXianxia ? '#F2C96B' : '#B45309'}
                    strokeWidth="2.4"
                    strokeDasharray="6 3"
                    strokeLinecap="round"
                  />
                ))}
                {coalCoords.map((pt, idx) =>
                  pt ? (
                    <circle
                      key={`coal-dot-${coalOverlay.points[idx].year}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredYear === coalOverlay.points[idx].year ? 4.6 : 3.1}
                      fill={isCastle ? '#171124' : isXianxia ? '#10222E' : '#FFFBF2'}
                      stroke={isCastle ? '#F59E0B' : isXianxia ? '#F2C96B' : '#B45309'}
                      strokeWidth="2"
                    />
                  ) : null
                )}
              </g>
            )}

            {/* Step 6: Interactive Coal-Cut / Coal-Quality / Equipment / Gas-Shift Milestone Pins */}
            {hasMilestonesActive && visibleMilestones.length > 0 && (
              <g data-testid="trends-coal-milestones">
                {visibleMilestones.map((entry) => {
                  const cx = xOf(entry.idx);
                  const coalPt = coalCoords[entry.idx];
                  const cy =
                    hasCoalOverlayActive && coalPt
                      ? Math.max(plotTop + 14, coalPt.y - 16)
                      : plotTop + 16;
                  const meta = MILESTONE_CATEGORY_META[entry.milestone.category];
                  const pinColor = isCastle
                    ? meta.castleColor
                    : isStorybook
                      ? meta.storybookColor
                      : isWuxia
                        ? meta.wuxiaColor
                        : isXianxia
                          ? meta.xianxiaColor
                          : meta.papercraftColor;
                  const isSelected = activeMilestoneEntry?.key === entry.key;
                  return (
                    <g
                      key={entry.key}
                      transform={`translate(${cx}, ${cy})`}
                      className="cursor-pointer outline-none"
                      tabIndex={0}
                      role="button"
                      aria-label={`${entry.year} 年 ${meta.label}：${entry.milestone.title}`}
                      data-testid={`trends-milestone-${entry.year}`}
                      onMouseEnter={() => setActiveMilestoneKey(entry.key)}
                      onClick={() => setActiveMilestoneKey(entry.key)}
                      onFocus={() => setActiveMilestoneKey(entry.key)}
                    >
                      <polygon
                        points="0,-8 8,0 0,8 -8,0"
                        fill={pinColor}
                        stroke={isSelected ? '#FFFDF7' : isCastle ? '#171124' : isXianxia ? '#0E1E29' : '#332419'}
                        strokeWidth={isSelected ? 2.2 : 1.2}
                      />
                      <circle cx="0" cy="0" r="2.2" fill="#FFFDF7" />
                    </g>
                  );
                })}
              </g>
            )}

            {/* Optional Neutral 4-Year Interval Bands (Default OFF, Strictly Years Only) */}
            {showNeutralTermBands && neutralBands.length > 0 && (
              <g data-testid="trends-neutral-term-bands">
                {neutralBands.map((band, i) => {
                  const x1 = xOf(band.startIndex) - stepX * 0.44;
                  const x2 = xOf(band.endIndex) + stepX * 0.44;
                  const y = plotBottom + 48;
                  return (
                    <g key={band.id}>
                      <rect
                        x={x1}
                        y={y}
                        width={Math.max(28, x2 - x1)}
                        height={22}
                        rx="6"
                        fill={i % 2 === 0 ? palette.bandEven : palette.bandOdd}
                        stroke={palette.bandBorder}
                        strokeWidth="0.9"
                      />
                      <text
                        x={(x1 + x2) / 2}
                        y={y + 15}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        className="font-mono"
                        fill={palette.axisText}
                      >
                        {band.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        </div>

        {/* Step 6: Interactive Coal Reduction & Milestone Inspector Card */}
        {coalOverlay && (hasCoalOverlayActive || hasMilestonesActive) && (
          <div
            data-testid="trends-coal-milestone-inspector"
            className="mt-3 rounded-xl border border-[#DFC7A0] bg-[#FBF4E5] p-3.5 text-[0.8125rem] castle:border-[#52416C] castle:bg-[#191326] xianxia:border-[#2E5466] xianxia:bg-[#10222E]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5D5B8] pb-2 castle:border-[#3A2E52] xianxia:border-[#224254]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-serif font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                  {coalOverlay.plant.name} 減煤與環保改善大事紀
                </span>
                <span className="rounded bg-[#EAF5ED] px-2 py-0.5 font-mono text-[0.8125rem] font-bold text-[#1B4F30] castle:bg-[#133329] castle:text-[#6EE7B7] xianxia:bg-[#123736] xianxia:text-[#7CE0C3]">
                  {coalOverlay.summary.peakYear} 高峰 {coalOverlay.summary.peakCoalMt} →{' '}
                  {coalOverlay.summary.latestYear} 年 {coalOverlay.summary.latestCoalMt} 萬噸（-
                  {coalOverlay.summary.coalReductionPct}%）
                </span>
              </div>

              <Link
                href="/power"
                className="inline-flex items-center gap-1 font-semibold text-[#8A3B1E] hover:underline castle:text-[#E8C984] xianxia:text-[#F2C96B]"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>探索《島嶼電流》</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>

            {visibleMilestones.length > 0 && (
              <>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {visibleMilestones.map((entry) => {
                    const meta = MILESTONE_CATEGORY_META[entry.milestone.category];
                    const pinColor = isCastle
                      ? meta.castleColor
                      : isStorybook
                        ? meta.storybookColor
                        : isWuxia
                          ? meta.wuxiaColor
                          : isXianxia
                            ? meta.xianxiaColor
                            : meta.papercraftColor;
                    const isSelected = activeMilestoneEntry?.key === entry.key;
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        onClick={() => setActiveMilestoneKey(entry.key)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[0.8125rem] font-semibold transition-colors ${
                          isSelected
                            ? 'border-[#332419] bg-[#352418] text-[#FCEAC6] castle:border-[#E5C17A] castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                            : 'border-[#D8C8AE] bg-[#FFFBF2] text-[#4B3A2C] hover:bg-[#F1E6D2] castle:border-[#493B61] castle:bg-[#151021] castle:text-[#CFC4DF] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#173242]'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-xs"
                          style={{ backgroundColor: pinColor }}
                          aria-hidden="true"
                        />
                        <span className="font-mono">{entry.year}</span>
                        <span>{meta.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {activeMilestoneEntry && (
                  <div className="mt-2.5 rounded-lg border border-[#E2D4BC] bg-[#FFFBF2] px-3 py-2 castle:border-[#3E3156] castle:bg-[#140F20] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#9A3412] castle:text-[#F5C76B] xianxia:text-[#F2C96B]">
                        {activeMilestoneEntry.year} 年
                      </span>
                      <span className="rounded bg-[#F2E5CC] px-1.5 py-0.5 text-[0.8125rem] font-bold text-[#6F4B18] castle:bg-[#2A203E] castle:text-[#E8C984] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]">
                        {MILESTONE_CATEGORY_META[activeMilestoneEntry.milestone.category].label}
                      </span>
                      <strong className="text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                        {activeMilestoneEntry.milestone.title}
                      </strong>
                    </div>
                    <p className="mt-1 leading-relaxed text-[#5C4B3B] castle:text-[#CEC3DE] xianxia:text-[#CBE0E3]">
                      {activeMilestoneEntry.milestone.detail}
                    </p>
                  </div>
                )}
              </>
            )}

            <div className="mt-2">
              <ExpandableNote
                expandLabel="展開電廠資料說明"
                collapseLabel="收合電廠資料說明"
              >
                {POWER_PLANT_HISTORY_DATA.dataNotice}
              </ExpandableNote>
            </div>
          </div>
        )}

        {/* Footer Micro-Attribution & Brand Signature */}
        <div className="mt-3 border-t border-[#DFD1B8] pt-2.5 text-left text-[0.8125rem] text-[#6D5C4B] castle:border-[#3D3152] castle:text-[#AEA1C4] xianxia:border-[#224254] xianxia:text-[#B9D3D6]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]" aria-hidden="true" />
              <span>
                {IS_SEED
                  ? '歷年數字為示範資料，不是環境部統計。'
                  : `資料由環境部歷年監測資料計算，到 ${series.allEndYear} 年底。`}
              </span>
            </span>
            <span className="shrink-0 font-mono font-bold text-[#8A3B1E] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
              air.chronicle.tw
            </span>
          </div>
          <ExpandableNote
            className="mt-1.5"
            expandLabel="展開完整資料來源說明"
            collapseLabel="收合完整資料來源說明"
          >
            {YEARLY_TRENDS_DATA.dataNotice}
          </ExpandableNote>
        </div>
      </div>
    </section>
  );
}
