'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Baby,
  Bird,
  Bookmark,
  Cigarette,
  Columns2,
  Compass,
  Footprints,
  Gauge,
  Ghost,
  HeartPulse,
  HelpCircle,
  Map as MapIcon,
  Microscope,
  Shirt,
  Sparkles,
  Wind,
} from 'lucide-react';
import {
  AIR_QUALITY_ZONES,
  formatWindDirection,
  formatWindSpeed,
  getZoneForCounty,
  normalizeCountyName,
  parseTimeSlotKey,
} from '@/lib/air-quality';
import { analyzeCountyWeather } from '@/lib/analytics';
import { prefersReducedMotion } from '@/lib/bookFlip';
import { DATA_INDEX } from '@/lib/dataset';
import {
  ACTIVITY_META,
  buildCitizenHealthSummary,
  CITIZEN_MODE_OPTIONS,
  formatOneDecimal,
  getCitizenMapVisual,
  getGoodAirScoreColor,
  TRAFFIC_LIGHT_COLORS,
} from '@/lib/healthMetrics';
import type { AirForecastFile } from '@/lib/moenv-normalizer';
import {
  CASTLEVANIA_TRAFFIC_BADGES,
  getRpgAqhiSubtitle,
  getRpgScoreSubtitle,
  getThemePollutantFill,
  STORYBOOK_TRAFFIC_BADGES,
  WORLD_THEMES,
  WUXIA_TRAFFIC_BADGES,
  XIANXIA_TRAFFIC_BADGES,
} from '@/lib/themes';
import type {
  ActivityKey,
  AirQualityZoneId,
  BookmarkPreset,
  CitizenMetricMode,
  HourSnapshot,
  MapLayerToggles,
  PaletteMode,
  PollutantReading,
  TimeSlot,
  WorldThemeId,
} from '@/lib/types';
import WatercolorMap from './WatercolorMap';
import SwipeComparisonStage from './SwipeComparisonStage';
import TimeControlBar from './TimeControlBar';
import WeatherAirCard from './WeatherAirCard';

interface HomeAirJournalProps {
  citizenMode: CitizenMetricMode;
  activityKey: ActivityKey;
  palette: PaletteMode;
  worldTheme?: WorldThemeId;
  showRpgSubtitles?: boolean;
  layers: MapLayerToggles;
  zone: AirQualityZoneId;
  focusedCounty: string | null;
  selectedCounty: string;
  hoveredCounty: string | null;
  timeA: TimeSlot;
  timeB: TimeSlot;
  availableDates?: Record<string, string[]>;
  availableYears?: number[];
  loadingYear?: number | null;
  onLoadYear?: (year: number) => void;
  bookmarks?: BookmarkPreset[];
  snapshotA: HourSnapshot | null;
  snapshotB: HourSnapshot | null;
  airForecast: AirForecastFile | null;
  /** timeA 是否為今天（臺北時區） */
  isToday: boolean;
  /** 觀測資料為內建示範資料 */
  isSeedMode: boolean;
  onChangeCitizenMode: (mode: CitizenMetricMode) => void;
  onChangeActivityKey: (key: ActivityKey) => void;
  onSelectCounty: (county: string) => void;
  onPickCounty: (county: string) => void;
  onResetFocus: () => void;
  onHoverCounty: (county: string | null) => void;
  onChangeTimeA: (slot: TimeSlot) => void;
  onChangeTimeB: (slot: TimeSlot) => void;
  onToggleSpirits?: () => void;
  onOpenSourcesModal: () => void;
  onInspectExpert: (countyName: string) => void;
}

const CITIZEN_MODE_ICONS: Record<CitizenMetricMode, React.ComponentType<{ className?: string }>> = {
  score: Gauge,
  aqhi: HeartPulse,
  cigs: Cigarette,
  activity: Footprints,
};

const ACTIVITY_ICONS: Record<ActivityKey, React.ComponentType<{ className?: string }>> = {
  jogging: Footprints,
  ventilation: Wind,
  sensitive: Baby,
  laundry: Shirt,
};

export default function HomeAirJournal({
  citizenMode,
  activityKey,
  palette,
  worldTheme = 'papercraft',
  showRpgSubtitles = false,
  layers,
  zone,
  focusedCounty,
  selectedCounty,
  hoveredCounty,
  timeA,
  timeB,
  availableDates = DATA_INDEX.availableDates,
  availableYears,
  loadingYear = null,
  onLoadYear,
  bookmarks = DATA_INDEX.bookmarks,
  snapshotA,
  snapshotB,
  airForecast,
  isToday,
  isSeedMode,
  onChangeCitizenMode,
  onChangeActivityKey,
  onSelectCounty,
  onPickCounty,
  onResetFocus,
  onHoverCounty,
  onChangeTimeA,
  onChangeTimeB,
  onToggleSpirits,
  onOpenSourcesModal,
  onInspectExpert,
}: HomeAirJournalProps) {
  const [compareCurtain, setCompareCurtain] = useState<boolean>(false);
  const journalCardRef = useRef<HTMLElement | null>(null);

  const handleScrollToDetails = useCallback(() => {
    journalCardRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const activeCounty = normalizeCountyName(hoveredCounty ?? selectedCounty);
  const activeReading = snapshotA?.counties[activeCounty];
  const activeReadingB = snapshotB?.counties[activeCounty];

  const healthA = useMemo(
    () => (activeReading ? buildCitizenHealthSummary(activeCounty, activeReading) : null),
    [activeCounty, activeReading]
  );
  const healthB = useMemo(
    () => (activeReadingB ? buildCitizenHealthSummary(activeCounty, activeReadingB) : null),
    [activeCounty, activeReadingB]
  );

  const weatherAttribution = useMemo(
    () =>
      analyzeCountyWeather({
        countyName: activeCounty,
        snapshot: snapshotA,
        timeSlot: timeA,
        forecast: airForecast,
        isToday,
      }),
    [activeCounty, snapshotA, timeA, airForecast, isToday]
  );

  const citizenVisualResolver = useMemo(() => {
    return (countyName: string, reading: PollutantReading | undefined) =>
      getCitizenMapVisual(countyName, reading, citizenMode, activityKey, palette, worldTheme);
  }, [citizenMode, activityKey, palette, worldTheme]);

  // All-Taiwan citizen score ranking for quick browsing
  const islandCitizenRank = useMemo(() => {
    if (!snapshotA) return { freshest: [], alert: [], avgScore: null };
    // 缺測縣市沒有分數，不列入排行與平均
    const list = Object.entries(snapshotA.counties).flatMap(([name, r]) => {
      const h = buildCitizenHealthSummary(name, r);
      return h.score === null
        ? []
        : [{ name, score: h.score, band: h.scoreBand, cigs: h.cigsPerDay }];
    });
    list.sort((a, b) => b.score - a.score);
    const avgScore =
      list.length > 0
        ? Math.round(list.reduce((s, item) => s + item.score, 0) / list.length)
        : null;
    return {
      freshest: list.slice(0, 3),
      alert: list.slice(-3).reverse(),
      avgScore,
    };
  }, [snapshotA]);

  const handleApplyHomeBookmark = (bm: BookmarkPreset) => {
    const parsedA = parseTimeSlotKey(bm.timeA, availableDates);
    const parsedB = parseTimeSlotKey(bm.timeB, availableDates);
    if (parsedA) onChangeTimeA(parsedA);
    if (parsedB) onChangeTimeB(parsedB);
    setCompareCurtain(true);
  };

  const zoneId = getZoneForCounty(activeCounty);
  const zoneLabel = AIR_QUALITY_ZONES.find((z) => z.id === zoneId)?.label ?? '臺灣';

  const activeModeMeta =
    CITIZEN_MODE_OPTIONS.find((m) => m.id === citizenMode) ?? CITIZEN_MODE_OPTIONS[0];
  const activeActivityMeta =
    ACTIVITY_META.find((a) => a.key === activityKey) ?? ACTIVITY_META[0];

  const allCounties = useMemo(
    () => (snapshotA ? Object.keys(snapshotA.counties) : ['臺北市', '臺中市', '高雄市']),
    [snapshotA]
  );

  const scoreA = healthA?.score ?? null;
  const scoreB = healthB?.score ?? null;
  const cigsA = healthA?.cigsPerDay ?? null;
  const cigsB = healthB?.cigsPerDay ?? null;
  const scoreDiff = scoreA !== null && scoreB !== null ? scoreB - scoreA : null;
  const cigsDiff =
    cigsA !== null && cigsB !== null ? Math.round((cigsB - cigsA) * 10) / 10 : null;

  const scoreBadgeStyle = ((): React.CSSProperties | undefined => {
    if (scoreA === null) {
      const { badgeBg, badgeText } = isCastle
        ? CASTLEVANIA_TRAFFIC_BADGES.unknown
        : isStorybook
          ? STORYBOOK_TRAFFIC_BADGES.unknown
          : isWuxia
            ? WUXIA_TRAFFIC_BADGES.unknown
            : isXianxia
              ? XIANXIA_TRAFFIC_BADGES.unknown
              : TRAFFIC_LIGHT_COLORS.unknown;
      return { backgroundColor: badgeBg, color: badgeText };
    }
    if (isWuxia && scoreA < 60) return undefined;
    return {
      backgroundColor: getGoodAirScoreColor(scoreA, palette, worldTheme).fill,
      color:
        isCastle && scoreA >= 60 && scoreA < 70
          ? '#1E1608'
          : isXianxia
            ? scoreA >= 60
              ? '#0F1D28'
              : '#EFF6F6'
            : isStorybook
              ? scoreA >= 30
                ? '#2C2017'
                : '#FDF9F0'
              : isWuxia
                ? '#1F2426'
                : !isCastle && scoreA >= 60
                  ? '#24301E'
                  : '#FAF4E6',
    };
  })();

  return (
    <div className="space-y-4" data-testid="home-air-journal">
      {/* Top 4-in-1 Citizen Switcher + Minimalist Curtain Toggle */}
      <section className="desk-cardstock rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 4-in-1 Citizen Map Mode Selector */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="民眾體感地圖切換"
          >
            {CITIZEN_MODE_OPTIONS.map((opt) => {
              const Icon = CITIZEN_MODE_ICONS[opt.id];
              const active = citizenMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeCitizenMode(opt.id)}
                  aria-pressed={active}
                  data-testid={`citizen-mode-${opt.id}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 wuxia:rounded-[3px] ${
                    active
                      ? 'wuxia-ink-active border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border-[#D5C5AA] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#1E172E] castle:text-[#D3C6E2] castle:hover:bg-[#2B2240] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#6E7470]/65 wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#122634] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4B]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Minimalist Single vs Curtain Comparison Switch */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] storybook:border-[#C9B9A6] storybook:bg-[#EFE7D8] wuxia:rounded-[4px] wuxia:border-[#2A3033]/75 wuxia:bg-[#E4DCCB] xianxia:border-[#2E5466] xianxia:bg-[#0D1A24]"
              role="group"
              aria-label="切換單一時段或拉簾對比"
            >
              <button
                type="button"
                onClick={() => setCompareCurtain(false)}
                aria-pressed={!compareCurtain}
                data-testid="home-mode-single"
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap wuxia:rounded-[3px] ${
                  !compareCurtain
                    ? 'wuxia-ink-active border-transparent bg-[#FFFBF2] text-[#332419] shadow-xs castle:border-[#C9A66B]/75 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'border-transparent text-[#6D5C4B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#2F373A] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <MapIcon className="h-4 w-4" aria-hidden="true" />
                <span>單一時段</span>
              </button>
              <button
                type="button"
                onClick={() => setCompareCurtain(true)}
                aria-pressed={compareCurtain}
                data-testid="home-mode-curtain"
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap wuxia:rounded-[3px] ${
                  compareCurtain
                    ? 'wuxia-ink-active border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/75 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'border-transparent text-[#6D5C4B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#2F373A] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                <Columns2 className="h-4 w-4" aria-hidden="true" />
                <span>拉簾對比</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sub-row when Lifestyle Activity Map is active */}
        {citizenMode === 'activity' ? (
          <div
            className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2D5BE] pt-3 castle:border-[#3D3155] xianxia:border-[#2A4C5E]"
            role="group"
            aria-label="選擇生活行動地圖類別"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm font-medium text-[#5E4E3F] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                選擇活動：
              </span>
              {ACTIVITY_META.map((act) => {
                const ActIcon = ACTIVITY_ICONS[act.key];
                const active = activityKey === act.key;
                return (
                  <button
                    key={act.key}
                    type="button"
                    onClick={() => onChangeActivityKey(act.key)}
                    aria-pressed={active}
                    data-testid={`activity-sub-${act.key}`}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap wuxia:rounded-[3px] ${
                      active
                        ? 'wuxia-ink-active bg-[#3B6253] text-[#FAF5E8] castle:border castle:border-[#5FD9A6]/70 castle:bg-[#193A31] castle:text-[#9AF0C9] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] xianxia:border xianxia:border-[#47B89B]/80 xianxia:bg-[#184B47] xianxia:text-[#EFF6F6]'
                        : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#1E172E] castle:text-[#D3C6E2] castle:hover:bg-[#2B2240] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#6E7470]/65 wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#122634] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4B]'
                    }`}
                  >
                    <ActIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              {activeActivityMeta.ruleHint}
            </span>
          </div>
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5D9C4] pt-2.5 text-sm text-[#5E4E3F] castle:border-[#3D3155] castle:text-[#CFC3E2] wuxia:border-[#CFC5B3] wuxia:text-[#4A5357] xianxia:border-[#2A4C5E] xianxia:text-[#CBE0E3]">
            <span>{activeModeMeta.subtitle}</span>
            <span>
              全臺平均：
              <strong className="ml-1 font-mono text-sm font-bold text-[#332419] tabular-nums castle:text-[#F2D591] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                {islandCitizenRank.avgScore ?? '—'} 分
              </strong>
            </span>
          </div>
        )}
      </section>

      {/* Main 2-Column Workspace: Left Pop-Up Taiwan Map Stage + Right Citizen Air Journal Card */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,470px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,570px)_minmax(0,1fr)]">
        {/* LEFT COLUMN: Map Stage + Quick Bookmarks + Citizen Legend */}
        <div className="min-w-0 max-w-full space-y-3.5">
          {/* Featured Event Bookmarks & Angle / Spirit Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {bookmarks.length > 0 ? (
                <>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#E5D4BB] castle:text-[#D9CEE6] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#CBE0E3]">
                    <Bookmark
                      className="h-3.5 w-3.5 text-[#E8BC66] castle:text-[#D8B878] storybook:text-[#C8533C] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]"
                      aria-hidden="true"
                    />
                    早晚變化書籤：
                  </span>
                  {bookmarks.map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => handleApplyHomeBookmark(bm)}
                      className="rounded-lg border border-[#6E533D] bg-[#2D2017]/90 px-2.5 py-1 text-xs font-medium text-[#F5E6CC] hover:border-[#E6B85C] hover:text-white transition-colors whitespace-nowrap castle:border-[#5D4C7A] castle:bg-[#181226]/90 castle:text-[#EAE0F2] castle:hover:border-[#D8B878] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB]/95 storybook:text-[#3D2E25] storybook:hover:border-[#4E6B58] storybook:hover:bg-[#FDF9F0] storybook:hover:text-[#3D2E25] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE]/95 wuxia:text-[#1F2426] wuxia:hover:border-[#B83B2E] wuxia:hover:bg-[#EFE8D9] wuxia:hover:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#132634]/92 xianxia:text-[#EFF6F6] xianxia:hover:border-[#D8B872] xianxia:hover:bg-[#1B3A4B]"
                    >
                      {bm.title}
                    </button>
                  ))}
                </>
              ) : (
                <span className="text-sm font-medium text-[#E5D4BB] castle:text-[#D2C6E6] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#CBE0E3]">
                  點選縣市放大，再點測站或電廠看詳情
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onToggleSpirits ? (
                <button
                  type="button"
                  onClick={onToggleSpirits}
                  aria-pressed={layers.spirits ?? true}
                  data-testid="home-toggle-spirits-btn"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isCastle
                      ? (layers.spirits ?? true)
                        ? 'border-[#C9A66B]/80 bg-[#3A2857] text-[#F6E2B3]'
                        : 'border-[#5D4C7A] bg-[#140F20]/90 text-[#AFA2C4] hover:text-[#F0E8D8]'
                      : isXianxia
                        ? (layers.spirits ?? true)
                          ? 'border-[#47B89B]/80 bg-[#184B47] text-[#EFF6F6]'
                          : 'border-[#2E5466] bg-[#122634]/90 text-[#B9D3D6] hover:text-[#EFF6F6]'
                        : isStorybook
                          ? (layers.spirits ?? true)
                            ? 'border-[#4E6B58] bg-[#4E6B58] text-[#FDF9F0] shadow-xs'
                            : 'border-[#C9B9A6] bg-[#FAF5EB]/95 text-[#635044] hover:text-[#3D2E25]'
                          : isWuxia
                            ? (layers.spirits ?? true)
                              ? 'wuxia-ink-active'
                              : 'rounded-[3px] border-[#6E7470]/65 bg-[#FAF6EE]/95 text-[#3A4347] hover:text-[#1F2426]'
                            : (layers.spirits ?? true)
                              ? 'border-[#D4A653] bg-[#3B2A1C] text-[#FBE7BC] shadow-[0_1px_4px_rgba(24,14,6,0.3)]'
                              : 'border-[#5B4330] bg-[#251A13]/85 text-[#CBB89E] hover:text-[#FAF0DD]'
                  }`}
                >
                  {isCastle ? (
                    <Ghost className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : isStorybook || isXianxia ? (
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Bird className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{WORLD_THEMES[worldTheme].layerLabels.spirits}</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Curtain Live Comparison Strip when comparing A vs B */}
          {compareCurtain && healthA && healthB ? (
            <div
              data-testid="home-curtain-delta-bar"
              className="desk-cardstock flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <strong className="font-serif text-base text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                  {activeCounty}
                </strong>
                <span className="font-mono text-[#5C4B3B] tabular-nums castle:text-[#D5C9E2] xianxia:text-[#CBE0E3]">
                  好空氣分數：{scoreA ?? '—'} ➔{' '}
                  <strong className="castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">{scoreB ?? '—'} 分</strong>
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums ${
                    scoreDiff !== null && scoreDiff > 0
                      ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                      : scoreDiff !== null && scoreDiff < 0
                        ? 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                        : 'text-[#6D5C4B] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6]'
                  }`}
                >
                  {scoreDiff === null ? null : scoreDiff >= 0 ? (
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                  )}
                  {scoreDiff === null
                    ? '缺測，無法比較'
                    : `${scoreDiff > 0 ? '+' : ''}${scoreDiff} 分`}
                </span>
              </div>
              <div className="font-mono text-[0.8125rem] text-[#5C4B3B] tabular-nums castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                等效吸菸：{formatOneDecimal(cigsA)} ➔{' '}
                <strong className="text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                  {formatOneDecimal(cigsB)} 支/日
                </strong>
                {cigsDiff === null
                  ? '（缺測，無法比較）'
                  : `（${cigsDiff > 0 ? '+' : ''}${cigsDiff.toFixed(1)} 支）`}
              </div>
            </div>
          ) : null}

          {/* Map Stage: Single Pop-Up Map or Brushed Brass / Gothic Scepter Curtain Slider */}
          {!compareCurtain ? (
            <div className="w-full">
              <WatercolorMap
                mapId="home-single"
                snapshot={snapshotA}
                metric="aqi"
                palette={palette}
                worldTheme={worldTheme}
                layers={layers}
                zone={zone}
                focusedCounty={focusedCounty}
                highlightedCounty={focusedCounty ? null : activeCounty}
                hoveredCounty={hoveredCounty}
                onHoverCounty={onHoverCounty}
                onSelectCounty={(name) => onSelectCounty(normalizeCountyName(name))}
                onResetFocus={onResetFocus}
                onScrollToDetails={handleScrollToDetails}
                activeActivityKey={citizenMode === 'activity' ? activityKey : null}
                onSelectActivity={(key) => {
                  onChangeCitizenMode('activity');
                  onChangeActivityKey(key);
                }}
                labelOverlay={`${activeModeMeta.shortLabel} · ${timeA.date.replace(/-/g, '/')} ${timeA.hour}:00`}
                customCountyVisual={citizenVisualResolver}
                hintText={
                  isCastle
                    ? '點擊任一縣市或離島古墓石碑框，居中放大聚焦並檢視魔導手札'
                    : isStorybook
                      ? '點擊任一縣市或離島繪本郵票，居中放大聚焦並檢視童話手札'
                      : isWuxia
                        ? '點擊任一縣市或離島朱砂方印框，居中放大聚焦並檢視江湖手札'
                        : isXianxia
                          ? '點擊任一縣市或海外三仙島八卦玉框，居中放大聚焦並檢視仙俠玉簡'
                          : '點擊任一縣市或離島立體郵票卡，居中放大聚焦並檢視生活手札'
                }
                mapAriaLabel={`臺灣今日空氣手札${
                  isCastle
                    ? '惡靈風魔導古卷'
                    : isStorybook
                      ? '童話繪本插畫'
                      : isWuxia
                        ? '水墨江湖山水畫卷'
                        : isXianxia
                          ? '仙俠御劍雲海仙圖'
                          : '立體紙雕'
                }地圖 (${activeModeMeta.label})`}
              />
            </div>
          ) : (
            <div className="min-w-0 max-w-full space-y-2.5">
              <div
                data-testid="home-swipe-time-grid"
                className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 overflow-hidden sm:grid-cols-2 [&>*]:min-w-0"
              >
                <TimeControlBar
                  label="左側拉簾 A"
                  slot={timeA}
                  availableDates={availableDates}
                  availableYears={availableYears}
                  loadingYear={loadingYear}
                  onLoadYear={onLoadYear}
                  onChangeSlot={onChangeTimeA}
                  compact
                />
                <TimeControlBar
                  label="右側拉簾 B"
                  slot={timeB}
                  availableDates={availableDates}
                  availableYears={availableYears}
                  loadingYear={loadingYear}
                  onLoadYear={onLoadYear}
                  onChangeSlot={onChangeTimeB}
                  compact
                />
              </div>
              <SwipeComparisonStage
                mapIdPrefix="home-swipe"
                snapshotA={snapshotA}
                snapshotB={snapshotB}
                timeA={timeA}
                timeB={timeB}
                metric="aqi"
                palette={palette}
                worldTheme={worldTheme}
                layers={layers}
                zone={zone}
                focusedCounty={focusedCounty}
                highlightedCounty={focusedCounty ? null : activeCounty}
                hoveredCounty={hoveredCounty}
                onHoverCounty={onHoverCounty}
                onSelectCounty={(name) => onSelectCounty(normalizeCountyName(name))}
                onResetFocus={onResetFocus}
                onScrollToDetails={handleScrollToDetails}
                customCountyVisual={citizenVisualResolver}
                hintText={
                  isCastle
                    ? '左右拖曳古銀權杖拉簾，點擊縣市可同步放大比較早晚變化'
                    : isStorybook
                      ? '左右拖曳暖木書籤拉簾，點擊縣市可同步放大比較早晚變化'
                      : isWuxia
                        ? '左右拖曳畫軸墨線拉簾，點擊縣市可同步放大比較早晚變化'
                        : isXianxia
                          ? '左右拖曳青金靈劍光軸拉簾，點擊縣市可同步放大比較早晚變化'
                          : '左右拖曳黃銅拉簾，點擊縣市可同步放大比較早晚變化'
                }
              />
            </div>
          )}

          {/* Compact Time Selector in Single Mode */}
          {!compareCurtain ? (
            <TimeControlBar
              label="觀測時段選擇"
              slot={timeA}
              availableDates={availableDates}
              availableYears={availableYears}
              loadingYear={loadingYear}
              onLoadYear={onLoadYear}
              onChangeSlot={onChangeTimeA}
              compact
            />
          ) : null}

          {/* Citizen-Friendly Legend Card with Tier 2 Micro-Attribution */}
          <section
            aria-label="民眾體感地圖色階圖例"
            className="desk-cardstock rounded-xl px-4 py-3"
          >
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-serif text-sm font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                {citizenMode === 'activity'
                  ? `行動圖例：${activeActivityMeta.label}`
                  : `${activeModeMeta.label}色階`}
              </span>
              <span className="text-[0.8125rem] text-[#6B5947] castle:text-[#B8AAD1] xianxia:text-[#B9D3D6]">
                來源：環境部・台電
              </span>
            </div>

            {citizenMode === 'activity' ? (
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { light: 'green', label: '適合', desc: '安心進行' },
                    { light: 'yellow', label: '留意', desc: '適度調整' },
                    { light: 'red', label: '不建議', desc: '改室內' },
                  ] as const
                ).map((item) => {
                  const colors = TRAFFIC_LIGHT_COLORS[item.light];
                  const swatch =
                    palette === 'watercolor'
                      ? WORLD_THEMES[worldTheme].trafficLightFills[item.light]
                      : colors.official;
                  return (
                    <div key={item.light} className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-4 w-4 shrink-0 rounded-xs border border-[#FFFDF8] shadow-xs castle:border-[#8E77A8] xianxia:border-[#D8B872]/65"
                        style={{ backgroundColor: swatch }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 leading-snug">
                        <div className="truncate text-sm font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                          {item.label}
                        </div>
                        <div className="truncate text-[0.8125rem] text-[#5E4E3F] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                          {item.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : citizenMode === 'score' ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: '森林清新', range: '90–100', score: 95 },
                  { label: '舒適宜人', range: '70–89', score: 80 },
                  { label: '尚可留意', range: '60–69', score: 64 },
                  { label: '空污警戒', range: '≤ 59', score: 40 },
                ].map((item) => {
                  const swatch = getGoodAirScoreColor(item.score, palette, worldTheme).fill;
                  return (
                    <div key={item.label} className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-4 w-4 shrink-0 rounded-xs border border-[#FFFDF8] shadow-xs castle:border-[#8E77A8] xianxia:border-[#D8B872]/65"
                        style={{ backgroundColor: swatch }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 leading-snug">
                        <div className="truncate text-sm font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                          {item.label}
                        </div>
                        <div className="truncate font-mono text-[0.8125rem] text-[#5E4E3F] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                          {item.range}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : citizenMode === 'aqhi' ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: '低風險', range: '1–3', levelIdx: 0 },
                  { label: '中風險', range: '4–6', levelIdx: 1 },
                  { label: '高風險', range: '7–9', levelIdx: 3 },
                  { label: '極高風險', range: '10+', levelIdx: 4 },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-4 w-4 shrink-0 rounded-xs border border-[#FFFDF8] shadow-xs castle:border-[#8E77A8] xianxia:border-[#D8B872]/65"
                      style={{
                        backgroundColor: getThemePollutantFill(item.levelIdx, palette, worldTheme),
                      }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 leading-snug">
                      <div className="truncate text-sm font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                        {item.label}
                      </div>
                      <div className="truncate font-mono text-[0.8125rem] text-[#5E4E3F] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                        {item.range}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  {
                    label: '極低負擔',
                    range: '≤ 0.5 支',
                    color: getGoodAirScoreColor(95, palette, worldTheme).fill,
                  },
                  {
                    label: '輕微暴露',
                    range: '0.6–1.0',
                    color: getGoodAirScoreColor(80, palette, worldTheme).fill,
                  },
                  {
                    label: '中度暴露',
                    range: '1.1–2.0',
                    color: getThemePollutantFill(1, palette, worldTheme),
                  },
                  {
                    label: '高暴露',
                    range: '> 2.0 支',
                    color: getThemePollutantFill(3, palette, worldTheme),
                  },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-4 w-4 shrink-0 rounded-xs border border-[#FFFDF8] shadow-xs castle:border-[#8E77A8] xianxia:border-[#D8B872]/65"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 leading-snug">
                      <div className="truncate text-sm font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                        {item.label}
                      </div>
                      <div className="truncate font-mono text-[0.8125rem] text-[#5E4E3F] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                        {item.range}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isCastle ? (
              <div
                data-testid="home-spirit-legend-strip"
                className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#4D3F68] bg-[#130E20]/80 px-3 py-1.5 text-[0.8125rem] text-[#E6DEC8]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#6EE7B7] shadow-[0_0_6px_rgba(110,231,183,0.75)]" aria-hidden="true" />
                  <strong className="font-medium text-[#9AF0CD]">可愛幽靈</strong>
                  <span className="text-[#C8BCD9]">空氣清新</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#E11D48] shadow-[0_0_6px_rgba(225,29,72,0.8)]" aria-hidden="true" />
                  <strong className="font-medium text-[#FF9EAA]">惡靈警戒</strong>
                  <span className="text-[#C8BCD9]">空污嚴重</span>
                </span>
              </div>
            ) : isStorybook ? (
              <div
                data-testid="home-spirit-legend-strip"
                className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#C9B9A6] bg-[#FAF5EB] px-3 py-1.5 text-[0.8125rem] text-[#3D2E25]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#6D9B79]" aria-hidden="true" />
                  <strong className="font-medium text-[#2F523B]">雲朵小精靈</strong>
                  <span className="text-[#635044]">空氣清新</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#E8C973]" aria-hidden="true" />
                  <strong className="font-medium text-[#6B4812]">薄霧小精靈</strong>
                  <span className="text-[#635044]">敏感留意</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#FDF9F0] bg-[#E06B53]" aria-hidden="true" />
                  <strong className="font-medium text-[#8C3020]">提燈小霧怪</strong>
                  <span className="text-[#635044]">空污警戒</span>
                </span>
              </div>
            ) : isWuxia ? (
              <div
                data-testid="home-spirit-legend-strip"
                className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#CFC5B3] bg-[#F7F3EA] px-3 py-1.5 text-[0.8125rem] text-[#1F2426]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#FAF6EE] bg-[#4D7A6E]" aria-hidden="true" />
                  <strong className="font-medium text-[#2D574C]">竹笠飛燕</strong>
                  <span className="text-[#4A5357]">山嵐清朗</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#FAF6EE] bg-[#C4A882]" aria-hidden="true" />
                  <strong className="font-medium text-[#5C4528]">掩袖旅人</strong>
                  <span className="text-[#4A5357]">敏感留意</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#FAF6EE] bg-[#B83B2E]" aria-hidden="true" />
                  <strong className="font-medium text-[#962D22]">毒瘴墨印</strong>
                  <span className="text-[#4A5357]">空污警戒</span>
                </span>
              </div>
            ) : isXianxia ? (
              <div
                data-testid="home-spirit-legend-strip"
                className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#2E5466] bg-[#10222E]/88 px-3 py-1.5 text-[0.8125rem] text-[#EFF6F6]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/70 bg-[#47B89B]" aria-hidden="true" />
                  <strong className="font-medium text-[#7CE0C3]">御劍白鶴</strong>
                  <span className="text-[#B9D3D6]">靈氣清朗</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/70 bg-[#F2C96B]" aria-hidden="true" />
                  <strong className="font-medium text-[#F2C96B]">薄雲丹師</strong>
                  <span className="text-[#B9D3D6]">敏感留意</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#EFF6F6]/70 bg-[#B64860]" aria-hidden="true" />
                  <strong className="font-medium text-[#FFAE99]">暗紫劫雲</strong>
                  <span className="text-[#B9D3D6]">空污警戒</span>
                </span>
              </div>
            ) : (
              <div
                data-testid="home-spirit-legend-strip"
                className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#DFD1B8] bg-[#FFFBF2]/90 px-3 py-1.5 text-[0.8125rem] text-[#4E3D2E]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#5E9E6E] shadow-[0_0_5px_rgba(244,191,82,0.7)]" aria-hidden="true" />
                  <strong className="font-medium text-[#2E5E42]">紙鶴滑翔</strong>
                  <span className="text-[#5E4E3F]">空氣清新</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#8D7B68] shadow-[0_0_5px_rgba(141,123,104,0.5)]" aria-hidden="true" />
                  <strong className="font-medium text-[#8C3B28]">霧霾紙雲</strong>
                  <span className="text-[#5E4E3F]">空污警戒</span>
                </span>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Archival Cardstock / Gothic Grimoire / Xianxia Jade Tablet 「縣市生活手札卡」 */}
        <div className="min-w-0 max-w-full space-y-4">
          {healthA && activeReading ? (
            <section
              id="air-county-journal-card"
              ref={journalCardRef}
              data-testid="citizen-journal-card"
              aria-label={`${activeCounty} 今日空氣生活手札`}
              className="desk-cardstock max-w-full min-w-0 scroll-mt-24 overflow-hidden rounded-2xl p-4 sm:p-5"
            >
              {/* Card Header + County Switcher */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DFD1B8] pb-3.5 text-left castle:border-[#3D3155] xianxia:border-[#2A4C5E]">
                <div>
                  <div className="flex items-baseline gap-2">
                    <h2 className="font-serif text-xl font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                      {activeCounty}
                    </h2>
                    <span className="text-sm text-[#5E4E3F] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                      {zoneLabel}空品區
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-sm text-[#5E4E3F] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                    <Compass
                      className="h-4 w-4 text-[#3B6253] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]"
                      aria-hidden="true"
                    />
                    <span>
                      {formatWindDirection(activeReading)} {formatWindSpeed(activeReading)} ·{' '}
                      <span className="font-mono tabular-nums castle:text-[#E8DFF2] xianxia:text-[#EFF6F6]">
                        {timeA.date.replace(/-/g, '/')} {timeA.hour}:00
                      </span>
                    </span>
                  </div>
                </div>

                <label className="inline-flex items-center gap-1.5 text-sm text-[#5C4B3B] castle:text-[#D5C9E2] xianxia:text-[#CBE0E3]">
                  <span className="sr-only">切換手札縣市</span>
                  <select
                    aria-label="切換縣市生活手札"
                    value={selectedCounty}
                    onChange={(e) => onPickCounty(e.target.value)}
                    className="wuxia-kai-font rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-3 py-1.5 font-serif text-sm font-semibold text-[#332419] focus:border-[#9A3412] focus:outline-none castle:border-[#5D4C7A] castle:bg-[#191426] castle:text-[#F0E8D8] castle:focus:border-[#D8B878] wuxia:rounded-[3px] wuxia:border-[#2A3033]/75 wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:focus:border-[#B83B2E] xianxia:border-[#D8B872]/55 xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:focus:border-[#F2C96B]"
                  >
                    {allCounties.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Hero Primary Citizen Metric + Side-by-Side AQHI & Cigarettes Badges */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:grid-cols-1 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
                {/* Primary Hero Score Block */}
                <div className="min-w-0 rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-4 text-left castle:border-[#4A3C63] castle:bg-[#191426] wuxia:rounded-[4px] wuxia:border-[#6E7470]/70 wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#5E4E3F] castle:text-[#BEB2D1] wuxia:text-[#3A4347] xianxia:text-[#B9D3D6]">
                      今日好空氣分數
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-[0.8125rem] font-bold whitespace-nowrap ${
                        isWuxia && scoreA !== null && scoreA < 60
                          ? 'wuxia-chop-seal'
                          : 'wuxia:rounded-[2px]'
                      }`}
                      style={scoreBadgeStyle}
                    >
                      {healthA.scoreBand}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                      <span
                        data-testid="citizen-good-air-score"
                        className="text-4xl font-bold tracking-tight text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]"
                      >
                        {scoreA ?? '—'}
                      </span>
                      <span className="text-sm font-medium text-[#6B5947] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                        / 100 分
                      </span>
                    </div>
                    {isCastle && showRpgSubtitles && scoreA !== null ? (
                      <span
                        data-testid="rpg-score-subtitle"
                        className="rounded-sm border border-[#B89962]/45 bg-[#2A203E] px-2 py-0.5 font-serif text-[0.8125rem] font-semibold text-[#E8C984]"
                      >
                        {getRpgScoreSubtitle(scoreA)}
                      </span>
                    ) : null}
                  </div>

                  {/* 0-100 Score Progress Meter with 60-point passing line */}
                  <div className="mt-3">
                    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#E8DEC9] castle:bg-[#2B2240] xianxia:bg-[#1D394A]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${scoreA ?? 0}%`,
                          backgroundColor:
                            scoreA === null
                              ? 'transparent'
                              : getGoodAirScoreColor(scoreA, palette, worldTheme).fill,
                        }}
                      />
                      <div
                        aria-hidden="true"
                        title="60 分及格線"
                        className="absolute inset-y-0 w-0.5 bg-[#332419]/60 castle:bg-[#F0E8D8]/70 xianxia:bg-[#EFF6F6]/75"
                        style={{ left: '60%' }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between font-mono text-[0.8125rem] text-[#6B5947] castle:text-[#B8AAD1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                      <span>0 警戒</span>
                      <span>60 及格</span>
                      <span>100 清新</span>
                    </div>
                  </div>
                </div>

                {/* Side-by-Side AQHI & Equivalent Cigarettes Mini Cards */}
                <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-1">
                  <div className="min-w-0 rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] px-3.5 py-3 text-left castle:border-[#4A3C63] castle:bg-[#191426] wuxia:rounded-[3px] wuxia:border-[#6E7470]/75 wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                    <div className="flex items-center justify-between gap-2 text-[0.8125rem] text-[#5E4E3F] castle:text-[#BEB2D1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                      <span className="truncate">健康風險 AQHI</span>
                      <HeartPulse
                        className="h-4 w-4 shrink-0 text-[#9A3412] castle:text-[#E56B7A] wuxia:text-[#B83B2E] xianxia:text-[#FFAE99]"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="font-mono text-xl font-bold text-[#332419] tabular-nums castle:text-[#F5EFE2] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        {formatOneDecimal(healthA.aqhi)}
                      </span>
                      <span className="text-sm font-semibold text-[#5E4935] castle:text-[#D8B878] wuxia:text-[#2D574C] xianxia:text-[#F2C96B]">
                        {healthA.aqhiBand}
                        {isCastle && showRpgSubtitles && healthA.aqhi !== null
                          ? ` · ${getRpgAqhiSubtitle(healthA.aqhi)}`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] px-3.5 py-3 text-left castle:border-[#4A3C63] castle:bg-[#191426] wuxia:rounded-[3px] wuxia:border-[#6E7470]/75 wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                    <div className="flex items-center justify-between gap-2 text-[0.8125rem] text-[#5E4E3F] castle:text-[#BEB2D1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                      <span className="truncate">等效吸菸支數</span>
                      <Cigarette
                        className="h-4 w-4 shrink-0 text-[#8C5E22] castle:text-[#D8B878] wuxia:text-[#7F5E34] xianxia:text-[#F2C96B]"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="font-mono text-xl font-bold text-[#332419] tabular-nums castle:text-[#F5EFE2] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        {formatOneDecimal(healthA.cigsPerDay)}
                      </span>
                      <span className="text-[0.8125rem] text-[#5E4E3F] castle:text-[#BEB2D1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                        支／日（24h 估算）
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 結論先行：今日空氣白話翻譯（15 字內行動建議 + 粗體掃讀錨點） */}
              <div
                data-testid="plain-language-summary-box"
                className="mt-3.5 rounded-xl border border-[#D8C5A3] bg-[#F8EFE0] px-4 py-3.5 text-left castle:border-[#B89962]/45 castle:bg-[#211932] wuxia:rounded-[3px] wuxia:border-[#2A3033]/55 wuxia:bg-[#EFE8D9] xianxia:border-[#D8B872]/50 xianxia:bg-[#122A3A]"
              >
                <div className="text-[0.8125rem] font-semibold text-[#8A5A1E] castle:text-[#E3C27A] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]">
                  今日空氣白話翻譯
                </div>
                <p className="mt-1 text-base leading-relaxed tracking-[0.02em] font-medium text-[#332419] castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                  <strong className="font-bold text-[#24160B] castle:text-[#F6E2B3] wuxia:text-[#1C2124] xianxia:text-[#F2C96B]">
                    {healthA.plainConclusion}
                  </strong>
                  ：{healthA.plainAction}
                </p>
              </div>

              {/* 4 Everyday Action Traffic-Light Cards（大字紅綠燈 + 10 字內超短句） */}
              <div className="mt-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1 text-sm">
                  <span className="wuxia-kai-font font-serif font-bold text-[#332419] castle:text-[#F2D591] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                    四大生活行動建議
                  </span>
                  <span className="text-[0.8125rem] text-[#6B5947] castle:text-[#BEB2D1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                    點選卡片切換行動地圖
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {ACTIVITY_META.map((meta) => {
                    const advice = healthA.activities[meta.key];
                    const ActIcon = ACTIVITY_ICONS[meta.key];
                    const paperStyle = TRAFFIC_LIGHT_COLORS[advice.light];
                    const castleStyle = CASTLEVANIA_TRAFFIC_BADGES[advice.light];
                    const storybookStyle = STORYBOOK_TRAFFIC_BADGES[advice.light];
                    const wuxiaStyle = WUXIA_TRAFFIC_BADGES[advice.light];
                    const xianxiaStyle = XIANXIA_TRAFFIC_BADGES[advice.light];
                    const badgeBg = isCastle
                      ? castleStyle.badgeBg
                      : isStorybook
                        ? storybookStyle.badgeBg
                        : isWuxia
                          ? wuxiaStyle.badgeBg
                          : isXianxia
                            ? xianxiaStyle.badgeBg
                            : paperStyle.badgeBg;
                    const badgeText = isCastle
                      ? castleStyle.badgeText
                      : isStorybook
                        ? storybookStyle.badgeText
                        : isWuxia
                          ? wuxiaStyle.badgeText
                          : isXianxia
                            ? xianxiaStyle.badgeText
                            : paperStyle.badgeText;
                    const dotColor = isCastle
                      ? castleStyle.dot
                      : isStorybook
                        ? storybookStyle.dot
                        : isWuxia
                          ? wuxiaStyle.dot
                          : isXianxia
                            ? xianxiaStyle.dot
                            : paperStyle.watercolor;
                    const selectedOnMap = citizenMode === 'activity' && activityKey === meta.key;
                    const useWuxiaChopSeal = isWuxia && advice.light === 'red';

                    return (
                      <button
                        key={meta.key}
                        type="button"
                        data-testid={`activity-card-${meta.key}`}
                        onClick={() => {
                          onChangeCitizenMode('activity');
                          onChangeActivityKey(meta.key);
                        }}
                        className={`rounded-xl border p-3.5 text-left transition-colors wuxia:rounded-[3px] ${
                          selectedOnMap
                            ? 'border-[#3B6253] bg-[#F2F7F3] castle:border-[#5FD9A6]/80 castle:bg-[#19332C] storybook:border-[#4E6B58] storybook:bg-[#EDF4EF] wuxia:border-[#2A3033] wuxia:bg-[#E8EFEA] xianxia:border-[#47B89B]/85 xianxia:bg-[#173B42]'
                            : 'border-[#DFD1B8] bg-[#FFFBF2] hover:border-[#B68438] hover:bg-[#FAF2E2] castle:border-[#4A3C63] castle:bg-[#191426] castle:hover:border-[#C9A66B] castle:hover:bg-[#231B36] storybook:border-[#D6C8B6] storybook:bg-[#FDF9F0] storybook:hover:border-[#6F8E78] storybook:hover:bg-[#F5EFE3] wuxia:border-[#6E7470]/65 wuxia:bg-[#FAF6EE] wuxia:hover:border-[#2A3033] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:hover:border-[#D8B872] xianxia:hover:bg-[#183546]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[0.9375rem] font-bold text-[#332419] castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                            <ActIcon
                              className="h-4 w-4 text-[#6D5C4B] castle:text-[#C5B4D9] wuxia:text-[#4A5357] xianxia:text-[#7CE0C3]"
                              aria-hidden="true"
                            />
                            <span className="wuxia-kai-font">{advice.title}</span>
                          </span>
                          <span
                            className={
                              useWuxiaChopSeal
                                ? 'wuxia-chop-seal inline-flex shrink-0 items-center px-2 py-0.5 text-sm leading-tight'
                                : 'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-0.5 text-sm font-bold wuxia:rounded-[2px]'
                            }
                            style={
                              useWuxiaChopSeal
                                ? undefined
                                : {
                                    backgroundColor: badgeBg,
                                    color: badgeText,
                                  }
                            }
                          >
                            {!useWuxiaChopSeal ? (
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: dotColor }}
                                aria-hidden="true"
                              />
                            ) : null}
                            {advice.statusLabel}
                          </span>
                        </div>
                        <p className="mt-2 text-[0.9375rem] leading-snug font-medium text-[#4E3E30] castle:text-[#D5CBE4] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
                          {advice.reason}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Footer: Formula Help + Direct Jump to Tab 2 Expert Detective */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DFD1B8] pt-3.5 castle:border-[#3D3155] wuxia:border-[#6E7470]/60 xianxia:border-[#2A4C5E]">
                <button
                  type="button"
                  onClick={onOpenSourcesModal}
                  data-testid="open-formula-modal-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-3.5 py-2 text-sm font-medium text-[#4E3E30] hover:border-[#9A3412] hover:text-[#332419] transition-colors whitespace-nowrap castle:border-[#5D4C7A] castle:bg-[#1E172E] castle:text-[#D5C9E2] castle:hover:border-[#D8B878] castle:hover:text-[#F6E2B3] wuxia:rounded-[3px] wuxia:border-[#2A3033]/75 wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:border-[#B83B2E] wuxia:hover:text-[#B83B2E] xianxia:border-[#2E5466] xianxia:bg-[#122634] xianxia:text-[#CBE0E3] xianxia:hover:border-[#D8B872] xianxia:hover:text-[#F2C96B]"
                >
                  <HelpCircle
                    className="h-4 w-4 text-[#8C5E22] castle:text-[#D8B878] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]"
                    aria-hidden="true"
                  />
                  <span>公式怎麼算</span>
                </button>

                <button
                  type="button"
                  onClick={() => onInspectExpert(activeCounty)}
                  data-testid="jump-to-expert-detective-btn"
                  className="wuxia-ink-active inline-flex items-center gap-2 rounded-lg bg-[#352418] px-4 py-2 text-sm font-semibold text-[#FCEAC6] shadow-xs hover:bg-[#4B3423] transition-colors whitespace-nowrap castle:border castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#49326B] storybook:bg-[#C8533C] storybook:text-[#FDF9F0] storybook:hover:bg-[#B24430] wuxia:hover:bg-[#B83B2E] xianxia:border xianxia:border-[#D8B872]/85 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B] xianxia:hover:bg-[#27556B]"
                >
                  <Microscope
                    className="h-4 w-4 text-[#F6C869] castle:text-[#F2D591] storybook:text-[#FBF0D9] wuxia:text-[#F6F2E8] xianxia:text-[#7CE0C3]"
                    aria-hidden="true"
                  />
                  <span>查看詳細參數與成因</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Tier 2 Corner Micro-Attribution */}
              <div className="mt-3 text-left text-[0.8125rem] leading-relaxed text-[#6B5947] castle:text-[#B8AAD1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                依據：加拿大 AQHI 模型・Berkeley Earth 暴露換算（非醫療診斷）
              </div>
            </section>
          ) : null}

          {weatherAttribution ? (
            <WeatherAirCard
              attribution={weatherAttribution}
              timeSlot={timeA}
              isToday={isToday}
              isSeedMode={isSeedMode}
              forecastMode={airForecast?.dataMode}
            />
          ) : null}

          {/* Quick Jump Archival Index Card: Freshest vs Watchlist Counties */}
          <section className="desk-cardstock rounded-xl p-4 text-left">
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-serif text-base font-bold text-[#332419] castle:text-[#F2D591] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                此刻全臺最清新 vs 需留意
              </h3>
              <span className="text-[0.8125rem] text-[#6B5947] castle:text-[#BEB2D1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">點選切換</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-sm font-semibold text-[#2B6649] castle:text-[#5FD9A6] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
                  空氣最清新
                </div>
                <div className="space-y-1">
                  {islandCitizenRank.freshest.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onMouseEnter={() => onHoverCounty(item.name)}
                      onMouseLeave={() => onHoverCounty(null)}
                      onClick={() => onSelectCounty(item.name)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm hover:bg-[#ECE1CE] transition-colors castle:hover:bg-[#261D3A] wuxia:rounded-[3px] wuxia:hover:bg-[#E7E0D0] xianxia:hover:bg-[#1B3A4B]"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#332419] castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        <span
                          className="h-3 w-3 rounded-xs border border-[#332419]/25 castle:border-[#8E77A8] wuxia:border-[#2A3033]/50 xianxia:border-[#D8B872]/60"
                          style={{
                            backgroundColor: getGoodAirScoreColor(
                              item.score,
                              palette,
                              worldTheme
                            ).fill,
                          }}
                          aria-hidden="true"
                        />
                        <span className="wuxia-kai-font">{item.name}</span>
                      </span>
                      <span className="font-mono text-[#2B6649] font-semibold tabular-nums castle:text-[#5FD9A6] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
                        {item.score} 分
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-sm font-semibold text-[#9A3412] castle:text-[#FF8A96] wuxia:text-[#96261B] xianxia:text-[#FFAE99]">
                  建議多留意
                </div>
                <div className="space-y-1">
                  {islandCitizenRank.alert.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onMouseEnter={() => onHoverCounty(item.name)}
                      onMouseLeave={() => onHoverCounty(null)}
                      onClick={() => onSelectCounty(item.name)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm hover:bg-[#ECE1CE] transition-colors castle:hover:bg-[#261D3A] wuxia:rounded-[3px] wuxia:hover:bg-[#E7E0D0] xianxia:hover:bg-[#1B3A4B]"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#332419] castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        <span
                          className="h-3 w-3 rounded-xs border border-[#332419]/25 castle:border-[#8E77A8] wuxia:border-[#2A3033]/50 xianxia:border-[#D8B872]/60"
                          style={{
                            backgroundColor: getGoodAirScoreColor(
                              item.score,
                              palette,
                              worldTheme
                            ).fill,
                          }}
                          aria-hidden="true"
                        />
                        <span className="wuxia-kai-font">{item.name}</span>
                      </span>
                      <span className="font-mono text-[#9A3412] font-semibold tabular-nums castle:text-[#FF8A96] wuxia:text-[#96261B] xianxia:text-[#FFAE99]">
                        {item.score} 分 · {formatOneDecimal(item.cigs)}支
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
