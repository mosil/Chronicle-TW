'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  BarChart3,
  Bird,
  Bookmark,
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  Columns2,
  Compass,
  Factory,
  FlaskConical,
  Ghost,
  History,
  Landmark,
  Layers,
  Leaf,
  Map as MapIcon,
  Microscope,
  Mountain,
  Palette,
  RotateCcw,
  Scale,
  ScrollText,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Wand2,
  Wind,
} from 'lucide-react';
import {
  AIR_QUALITY_ZONES,
  formatPollutantValue,
  getPollutantColor,
  getPollutantLevel,
  normalizeCountyName,
  parseTimeSlotKey,
  parseUrlState,
  POLLUTANT_CONFIGS,
  POLLUTANT_LIST,
  serializeUrlState,
  stepAvailableHour,
  type AppUrlState,
} from '@/lib/air-quality';
import {
  DATA_INDEX,
  fetchDataIndex,
  getHourSnapshot,
  isRemoteDataSourceConfigured,
} from '@/lib/dataset';
import { resolveWorldTheme, WORLD_THEMES } from '@/lib/themes';
import type {
  ActivityKey,
  AirQualityZoneId,
  BookmarkPreset,
  CitizenMetricMode,
  MainTab,
  MapLayerToggles,
  PaletteMode,
  PollutantKey,
  SeasonAlignMode,
  TermId,
  TermMetricKey,
  TermPerspective,
  TermsSubView,
  TimeSlot,
  ViewMode,
  WorldThemeId,
} from '@/lib/types';
import { WINTER_MONTHS } from '@/lib/analytics';
import WatercolorMap from './WatercolorMap';
import SwipeComparisonStage from './SwipeComparisonStage';
import TimeControlBar from './TimeControlBar';
import LegendBar from './LegendBar';
import { ComparisonFloatingCard } from './ComparisonHoverCard';
import PollutionSourceDetective from './PollutionSourceDetective';
import MayoralTermDuel from './MayoralTermDuel';
import YearlyTrendsPanel from './YearlyTrendsPanel';
import AdvocacyChroniclePanel from './AdvocacyChroniclePanel';
import HomeAirJournal from './HomeAirJournal';
import DataSourcesModal from './DataSourcesModal';

const WORLD_THEME_STORAGE_KEY = 'island-breath-world-theme';

const DEFAULT_STATE: AppUrlState = {
  tab: 'home',
  theme: 'papercraft',
  citizenMode: 'score',
  activity: 'jogging',
  termView: 'citizen',
  termSub: 'duel',
  mode: 'single',
  metric: 'aqi',
  palette: 'watercolor',
  timeA: { date: '2025-12-10', hour: '18' },
  timeB: { date: '2025-12-10', hour: '06' },
  zone: 'all',
  county: null,
  termA: '2018-2022',
  termB: '2022-2026',
  season: 'full',
};

const MAIN_TABS: {
  id: MainTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: '今日空氣手札', icon: Leaf },
  { id: 'params', label: '專業參數與成因偵探', icon: Microscope },
  { id: 'terms', label: '首長任期與事件編年史', icon: Landmark },
];

export default function AirQualityAtlas() {
  const searchParams = useSearchParams();

  // Initialize from URL search params (validated strictly against availableDates)
  const initialState = useMemo(() => {
    const params = new URLSearchParams(searchParams?.toString() ?? '');
    return parseUrlState(params, DATA_INDEX.availableDates, DEFAULT_STATE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasExplicitThemeParam = useMemo(() => {
    const raw = searchParams?.get('theme');
    return raw === 'papercraft' || raw === 'castlevania' || raw === 'ghost';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [worldTheme, setWorldTheme] = useState<WorldThemeId>(initialState.theme ?? 'papercraft');
  const [activeDataIndex, setActiveDataIndex] = useState(DATA_INDEX);
  const [brandImgFailed, setBrandImgFailed] = useState<boolean>(false);
  const [showRpgSubtitles, setShowRpgSubtitles] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<MainTab>(initialState.tab ?? 'home');
  const [citizenMode, setCitizenMode] = useState<CitizenMetricMode>(
    initialState.citizenMode ?? 'score'
  );
  const [activityKey, setActivityKey] = useState<ActivityKey>(
    initialState.activity ?? 'jogging'
  );
  const [termPerspective, setTermPerspective] = useState<TermPerspective>(
    initialState.termView ?? 'citizen'
  );
  const [termsSubView, setTermsSubView] = useState<TermsSubView>(
    initialState.termSub ?? 'duel'
  );
  const [paramsSubMode, setParamsSubMode] = useState<'single' | 'split' | 'swipe'>(() =>
    initialState.mode === 'split' || initialState.mode === 'swipe' ? initialState.mode : 'single'
  );
  const [metric, setMetric] = useState<PollutantKey>(initialState.metric);
  const [palette, setPalette] = useState<PaletteMode>(initialState.palette);
  const [timeA, setTimeA] = useState<TimeSlot>(initialState.timeA);
  const [timeB, setTimeB] = useState<TimeSlot>(initialState.timeB);
  const [zone, setZone] = useState<AirQualityZoneId>(initialState.zone);
  const [focusedCounty, setFocusedCounty] = useState<string | null>(initialState.county);
  const [hoveredCounty, setHoveredCounty] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [perspective3d, setPerspective3d] = useState<boolean>(false);
  const [sourcesModalOpen, setSourcesModalOpen] = useState<boolean>(false);
  const [termA, setTermA] = useState<TermId>(initialState.termA ?? '2018-2022');
  const [termB, setTermB] = useState<TermId>(initialState.termB ?? '2022-2026');
  const [termMetric, setTermMetric] = useState<TermMetricKey>(() => {
    const raw = searchParams?.get('metric');
    if (raw === 'pm25' || raw === 'aqi' || raw === 'o3') return raw;
    return 'pm25';
  });
  const [termCitizenMetric, setTermCitizenMetric] = useState<'score' | 'cigs'>('score');
  const [seasonMode, setSeasonMode] = useState<SeasonAlignMode>(initialState.season ?? 'full');
  const [selectedMonths, setSelectedMonths] = useState<number[]>(WINTER_MONTHS);

  const [layers, setLayers] = useState<MapLayerToggles>({
    mountains: true,
    wind: true,
    powerPlants: true,
    oceanDecor: true,
    spirits: true,
  });

  // SSR-safe localStorage preference fallback when URL does not explicitly specify ?theme=
  useEffect(() => {
    if (hasExplicitThemeParam || typeof window === 'undefined') return;
    let rafId = 0;
    try {
      const saved = window.localStorage.getItem(WORLD_THEME_STORAGE_KEY);
      if (saved === 'castlevania' || saved === 'papercraft') {
        const resolved = resolveWorldTheme(saved);
        rafId = window.requestAnimationFrame(() => {
          setWorldTheme(resolved);
        });
      }
    } catch {
      // Ignore storage access restrictions in private iframes
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [hasExplicitThemeParam]);

  // 若部署環境已設定遠端 Cloudflare R2 資料網址，於載入後同步最新 index.json（dataMode / lastUpdated）
  useEffect(() => {
    if (!isRemoteDataSourceConfigured()) return;
    let active = true;
    fetchDataIndex()
      .then((remoteIndex) => {
        if (active && remoteIndex) {
          setActiveDataIndex(remoteIndex);
        }
      })
      .catch(() => {
        // 遠端連線異常時保留內建基準資料，不中斷介面
      });
    return () => {
      active = false;
    };
  }, []);

  const rootRef = useRef<HTMLDivElement | null>(null);

  const handleChangeWorldTheme = useCallback((nextTheme: WorldThemeId) => {
    const rootEl = rootRef.current;
    if (rootEl) {
      rootEl.dataset.themeSwitching = 'true';
    }
    setWorldTheme(nextTheme);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(WORLD_THEME_STORAGE_KEY, nextTheme);
      } catch {
        // Ignore storage access restrictions
      }
      if (rootEl) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            delete rootEl.dataset.themeSwitching;
          });
        });
      }
    }
  }, []);

  const effectiveViewMode: ViewMode =
    activeTab === 'terms' ? 'terms' : activeTab === 'params' ? paramsSubMode : 'single';

  // Sync cross-tab interactive state into URL Search Params cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qs = serializeUrlState({
      tab: activeTab,
      theme: worldTheme,
      citizenMode,
      activity: activityKey,
      termView: termPerspective,
      termSub: termsSubView,
      mode: effectiveViewMode,
      metric: activeTab === 'terms' ? termMetric : metric,
      palette,
      timeA,
      timeB,
      zone,
      county: focusedCounty,
      termA,
      termB,
      season: seasonMode,
    });
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [
    activeTab,
    worldTheme,
    citizenMode,
    activityKey,
    termPerspective,
    termsSubView,
    effectiveViewMode,
    metric,
    termMetric,
    palette,
    timeA,
    timeB,
    zone,
    focusedCounty,
    termA,
    termB,
    seasonMode,
  ]);

  const handleChangeTab = useCallback((nextTab: MainTab) => {
    setActiveTab(nextTab);
    setHoveredCounty(null);
    if (nextTab !== 'params') {
      setIsPlaying(false);
    }
  }, []);

  const handleChangeParamsSubMode = useCallback((nextMode: 'single' | 'split' | 'swipe') => {
    setParamsSubMode(nextMode);
    if (nextMode !== 'single') {
      setIsPlaying(false);
    }
  }, []);

  // Seamless Tab 1 -> Tab 2 handoff carrying exact county & time slot
  const handleInspectExpertFromHome = useCallback((countyName: string) => {
    const canonical = normalizeCountyName(countyName);
    setFocusedCounty(canonical);
    setParamsSubMode('single');
    setActiveTab('params');
    setHoveredCounty(null);
    window.setTimeout(() => {
      const el = document.querySelector('[data-testid="pollution-source-detective"]');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  }, []);

  // 24-hour valid-slot animation playback timer (in Tab 2 single mode)
  useEffect(() => {
    if (!isPlaying || activeTab !== 'params' || paramsSubMode !== 'single') return;
    const timer = window.setInterval(() => {
      setTimeA((prev) => stepAvailableHour(prev, DATA_INDEX.availableDates, 1));
    }, 1150);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeTab, paramsSubMode]);

  const snapshotA = useMemo(() => getHourSnapshot(timeA), [timeA]);
  const snapshotB = useMemo(() => getHourSnapshot(timeB), [timeB]);

  const handleApplyBookmark = useCallback((bm: BookmarkPreset) => {
    setIsPlaying(false);
    const parsedA = parseTimeSlotKey(bm.timeA, DATA_INDEX.availableDates);
    const parsedB = parseTimeSlotKey(bm.timeB, DATA_INDEX.availableDates);
    if (parsedA) setTimeA(parsedA);
    if (parsedB) setTimeB(parsedB);
    setMetric(bm.recommendedMetric);
    if (bm.recommendedMode === 'split' || bm.recommendedMode === 'swipe') {
      setParamsSubMode(bm.recommendedMode);
    } else {
      setParamsSubMode('single');
    }
  }, []);

  const handleSelectCounty = useCallback((countyName: string) => {
    const canonical = normalizeCountyName(countyName);
    setFocusedCounty((prev) => (prev === canonical ? null : canonical));
  }, []);

  const handleSelectZone = useCallback((nextZone: AirQualityZoneId) => {
    setZone(nextZone);
    setFocusedCounty(null);
  }, []);

  const handleStepHour = useCallback((dir: 1 | -1) => {
    setIsPlaying(false);
    setTimeA((prev) => stepAvailableHour(prev, DATA_INDEX.availableDates, dir));
  }, []);

  const handleCopyShareUrl = useCallback(async () => {
    const qs = serializeUrlState({
      tab: activeTab,
      theme: worldTheme,
      citizenMode,
      activity: activityKey,
      termView: termPerspective,
      termSub: termsSubView,
      mode: effectiveViewMode,
      metric: activeTab === 'terms' ? termMetric : metric,
      palette,
      timeA,
      timeB,
      zone,
      county: focusedCounty,
      termA,
      termB,
      season: seasonMode,
    });
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?${qs}`
        : `?${qs}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    }
  }, [
    activeTab,
    worldTheme,
    citizenMode,
    activityKey,
    termPerspective,
    termsSubView,
    effectiveViewMode,
    metric,
    termMetric,
    palette,
    timeA,
    timeB,
    zone,
    focusedCounty,
    termA,
    termB,
    seasonMode,
  ]);

  const toggleLayer = (key: keyof MapLayerToggles) => {
    setLayers((prev) => ({
      ...prev,
      [key]: key === 'spirits' ? !(prev.spirits ?? true) : !prev[key],
    }));
  };

  // Compute island-wide ranking summary for current snapshotA (Tab 2)
  const rankingSummary = useMemo(() => {
    if (!snapshotA) return { highest: [], lowest: [], avg: 0 };
    const entries = Object.entries(snapshotA.counties).map(([name, r]) => ({
      name,
      value: r[metric],
    }));
    entries.sort((a, b) => b.value - a.value);
    const sum = entries.reduce((acc, item) => acc + item.value, 0);
    return {
      highest: entries.slice(0, 4),
      lowest: entries.slice(-4).reverse(),
      avg: entries.length > 0 ? sum / entries.length : 0,
    };
  }, [snapshotA, metric]);

  const activeCountyForCard = hoveredCounty ?? focusedCounty;
  const activeMetricCfg = POLLUTANT_CONFIGS[metric];
  const isSeedMode = (activeDataIndex.dataMode ?? 'seed') === 'seed';
  const themeSpec = WORLD_THEMES[worldTheme];
  const isCastle = worldTheme === 'castlevania';

  return (
    <div
      ref={rootRef}
      data-world-theme={worldTheme}
      className={`min-h-screen ${themeSpec.surfaceClass} text-[#2C241D] castle:text-[#F0E8D8]`}
    >
      {/* Top Navigation Bar — Zero Vertical Scrollbar Guardrail (wraps cleanly to 2 rows below 1024px) */}
      <header className="sticky top-0 z-40 border-b border-[#533D2B] bg-[#231912] shadow-[0_6px_22px_rgba(8,4,2,0.5)] castle:border-[#5D4937] castle:bg-[#110D1B] castle:shadow-[0_6px_26px_rgba(0,0,0,0.75)]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1.5 sm:px-6 lg:flex-nowrap lg:gap-4 xl:gap-6 lg:py-0">
          {/* Zone 1: Single-line Brand Wordmark with /app-icon.jpg Thumbnail */}
          <Link
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleChangeTab('home');
              setZone('all');
            }}
            className="inline-flex items-center gap-2 py-1.5 font-serif text-lg font-bold tracking-wide text-[#F9EBD2] whitespace-nowrap shrink-0 lg:py-2.5 castle:text-[#F5E6C8]"
          >
            {!brandImgFailed ? (
              <span className="relative inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 overflow-hidden rounded-lg border border-[#E2B765]/75 bg-[#2A1D14] shadow-[0_2px_6px_rgba(0,0,0,0.42)] castle:border-[#C9A66B]/80 castle:bg-[#1B152A]">
                <Image
                  src="/app-icon.jpg"
                  alt="島嶼氣息品牌圖示"
                  width={32}
                  height={32}
                  referrerPolicy="no-referrer"
                  onError={() => setBrandImgFailed(true)}
                  className="h-full w-full object-cover"
                  data-testid="header-brand-icon"
                />
              </span>
            ) : isCastle ? (
              <Ghost className="h-5 w-5 text-[#D8B878]" aria-hidden="true" />
            ) : (
              <Sparkles className="h-5 w-5 text-[#E6B85C]" aria-hidden="true" />
            )}
            <span>島嶼氣息</span>
          </Link>

          {/* Zone 2: Three Main Tabs (strictly overflow-y-hidden + internal underline, wraps cleanly on <1024px) */}
          <nav
            aria-label="全站主分頁導覽"
            data-testid="main-header-nav"
            className="order-3 flex w-full items-center justify-center gap-4 overflow-x-auto overflow-y-hidden no-scrollbar border-t border-[#4B3727]/65 px-1 text-sm font-medium sm:gap-6 lg:order-none lg:w-auto lg:flex-1 lg:border-t-0 lg:px-1.5 lg:gap-4 xl:gap-7 castle:border-[#392C4F]"
          >
            {MAIN_TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleChangeTab(id)}
                  aria-current={active ? 'page' : undefined}
                  data-testid={`main-tab-${id}`}
                  className={`relative inline-flex items-center gap-1.5 py-2.5 whitespace-nowrap shrink-0 transition-colors lg:py-3.5 ${
                    active
                      ? 'font-bold text-[#FBE6BA] castle:text-[#F5E1B0]'
                      : 'text-[#C6B39A] hover:text-[#F9EBD2] castle:text-[#B5A7CC] castle:hover:text-[#F3E9D8]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active
                        ? 'text-[#F5C76B] castle:text-[#E5C17B]'
                        : 'text-[#A69177] castle:text-[#8E7FA8]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-[#C5923F] via-[#FCE19C] to-[#C5923F] castle:from-[#9E7E4E] castle:via-[#F2DFAF] castle:to-[#9E7E4E]"
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Dual World-Theme Switcher + Primary Share Action */}
          <div className="flex items-center gap-2 shrink-0 py-1 lg:py-2">
            <div
              data-testid="world-theme-switcher"
              role="group"
              aria-label="切換世界觀主題"
              className="inline-flex items-center rounded-lg border border-[#5E4632] bg-[#1A120C] p-0.5 castle:border-[#5D4C7A] castle:bg-[#191326]"
            >
              <button
                type="button"
                onClick={() => handleChangeWorldTheme('papercraft')}
                aria-pressed={!isCastle}
                data-testid="theme-btn-papercraft"
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  !isCastle
                    ? 'border-transparent bg-gradient-to-b from-[#E7BC66] to-[#B88332] text-[#24160B] shadow-xs'
                    : 'border-transparent text-[#B5A7CC] hover:text-[#F5E6C8]'
                }`}
              >
                <ScrollText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>暖光紙雕</span>
              </button>
              <button
                type="button"
                onClick={() => handleChangeWorldTheme('castlevania')}
                aria-pressed={isCastle}
                data-testid="theme-btn-castlevania"
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isCastle
                    ? 'border-[#C9A66B]/80 bg-[#3A2857] text-[#F6E2B3] shadow-xs'
                    : 'border-transparent text-[#C6B39A] hover:text-[#F9EBD2]'
                }`}
              >
                <Ghost className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>惡靈風</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyShareUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4A75A]/65 bg-gradient-to-b from-[#493424] to-[#342418] px-3 py-1.5 text-xs font-medium text-[#FCE9C3] shadow-[0_2px_8px_rgba(0,0,0,0.35)] hover:border-[#F5CF7B] hover:text-white transition-colors whitespace-nowrap shrink-0 castle:border-[#B89962]/70 castle:from-[#2C2042] castle:to-[#1C142B] castle:text-[#F2D591] castle:hover:border-[#E8C984]"
            >
              {copiedUrl ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-[#F6C869] castle:text-[#5FD9A6]"
                    aria-hidden="true"
                  />
                  <span>已複製網址</span>
                </>
              ) : (
                <>
                  <Share2
                    className="h-3.5 w-3.5 text-[#E8BC66] castle:text-[#D8B878]"
                    aria-hidden="true"
                  />
                  <span>分享視圖</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main 1440px Asymmetric Desk Workspace */}
      <main className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-5">
        {/* Tier 1: Global Data Sync Status Strip */}
        <div
          data-testid="global-data-sync-strip"
          className="mb-4 flex w-full max-w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl border border-[#5B4330]/75 bg-[#241A13]/85 px-3.5 py-2 text-xs text-[#DFCBB0] castle:border-[#4A3B63] castle:bg-[#161124]/90 castle:text-[#CFC4DF]"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            {isSeedMode ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#C79A4B]/55 bg-[#463119]/75 px-2 py-0.5 font-medium text-[#FBE1A8] castle:border-[#B89962]/60 castle:bg-[#2B2040] castle:text-[#F2D591]">
                <FlaskConical
                  className="h-3.5 w-3.5 text-[#F4C462] castle:text-[#E3C27A]"
                  aria-hidden="true"
                />
                <span>擬真示範資料模式</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#5E9E6E]/55 bg-[#1F3A26]/75 px-2 py-0.5 font-medium text-[#CBEBD1] castle:border-[#49B58C]/60 castle:bg-[#143329] castle:text-[#84E6BD]">
                <CheckCircle2
                  className="h-3.5 w-3.5 text-[#7FB685] castle:text-[#5FD9A6]"
                  aria-hidden="true"
                />
                <span>即時資料已同步</span>
              </span>
            )}
            <span className="text-[#CBB79C] castle:text-[#B4A7C9]">
              最新觀測基準：
              <strong className="ml-1 font-mono text-[#FAF0DD] tabular-nums castle:text-[#F0E8D8]">
                {activeDataIndex.lastUpdated.slice(0, 16).replace('T', ' ')}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isCastle ? (
              <button
                type="button"
                onClick={() => setShowRpgSubtitles((v) => !v)}
                aria-pressed={showRpgSubtitles}
                data-testid="toggle-rpg-subtitles-btn"
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showRpgSubtitles
                    ? 'border-[#C9A66B] bg-[#3A2857] text-[#F6E2B3]'
                    : 'border-[#534470] bg-[#1E172E] text-[#C5BACF] hover:border-[#B89962] hover:text-[#F0E8D8]'
                }`}
              >
                <Wand2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>RPG 魔導書副標</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setSourcesModalOpen(true)}
              data-testid="sync-strip-sources-btn"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F4CF82] hover:text-white hover:underline whitespace-nowrap shrink-0 castle:text-[#E3C27A] castle:hover:text-[#FAF0DD]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>資料來源與公式手札</span>
            </button>
          </div>
        </div>

        {/* Lamp-Lit / Moonlight Desk Heading Band (adapts cleanly to active main tab & world theme) */}
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[#5B4330]/60 pb-3.5 castle:border-[#41335A]">
          <div className="max-w-4xl">
            <h1 className="font-serif text-xl font-bold tracking-tight text-[#FAF0DD] sm:text-2xl [text-wrap:balance] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] castle:text-[#F4E6CA]">
              {activeTab === 'home'
                ? isCastle
                  ? '今日空氣魔導手札 · 一眼看懂全臺呼吸體感'
                  : '今日空氣手札 · 一眼看懂全臺呼吸體感'
                : activeTab === 'params'
                  ? '專業化學參數比對與污染成因偵探'
                  : '首長任期對決與環團空污事件編年史'}
            </h1>
            <p className="mt-0.5 text-xs text-[#D5C3AA] sm:text-sm castle:text-[#BEB2D1]">
              {activeTab === 'home'
                ? '隱藏艱澀化學名詞，直接以好空氣分數、健康風險 AQHI、等效吸菸支數與生活行動紅綠燈掌握今日出門建議。'
                : activeTab === 'params'
                  ? '檢視 7 項完整化學監測指標、單時／並排／拉簾雙時空對照，點擊縣市展開 TEDS 排放清冊與上風處電廠溯源。'
                  : '自 2014/12/25 起跨三屆法定任期，客觀對決各縣市空品演變，並並置查核歷年環團倡議發聲與真實空氣數據。'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#D5C3AA] castle:text-[#BEB2D1]">
            {activeTab === 'terms' ? (
              <>
                <span>
                  資料回溯起點：
                  <strong className="ml-1 font-mono text-sm font-semibold text-[#F8D07E] tabular-nums castle:text-[#E8C984]">
                    2014/12/25
                  </strong>
                </span>
                <span aria-hidden="true" className="text-[#8E7358] castle:text-[#6A5A86]">
                  ·
                </span>
                <span>
                  對決區間：
                  <span className="font-mono text-[#FAF0DD] tabular-nums castle:text-[#F0E8D8]">
                    {termA} vs {termB}
                  </span>
                </span>
              </>
            ) : activeTab === 'params' ? (
              <>
                <span>
                  全臺平均 {activeMetricCfg.shortLabel}：
                  <strong className="ml-1 font-mono text-sm font-semibold text-[#F8D07E] tabular-nums castle:text-[#E8C984]">
                    {formatPollutantValue(metric, rankingSummary.avg)}
                  </strong>{' '}
                  {activeMetricCfg.unit}
                </span>
                <span aria-hidden="true" className="text-[#8E7358] castle:text-[#6A5A86]">
                  ·
                </span>
                <span>
                  觀測基準：
                  <span className="font-mono text-[#FAF0DD] tabular-nums castle:text-[#F0E8D8]">
                    {timeA.date.replace(/-/g, '/')} {timeA.hour}:00
                  </span>
                </span>
              </>
            ) : (
              <span>
                目前檢視縣市：
                <strong className="ml-1 font-serif text-sm text-[#F8D07E] castle:text-[#E8C984]">
                  {hoveredCounty ?? focusedCounty ?? '臺北市'}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* =====================================================================
            TAB 1 (DEFAULT HOME): 今日空氣手札（民眾體感模式）
        ===================================================================== */}
        {activeTab === 'home' ? (
          <HomeAirJournal
            citizenMode={citizenMode}
            activityKey={activityKey}
            palette={palette}
            worldTheme={worldTheme}
            showRpgSubtitles={showRpgSubtitles}
            layers={layers}
            zone={zone}
            selectedCounty={focusedCounty ?? '臺北市'}
            hoveredCounty={hoveredCounty}
            timeA={timeA}
            timeB={timeB}
            snapshotA={snapshotA}
            snapshotB={snapshotB}
            onChangeCitizenMode={setCitizenMode}
            onChangeActivityKey={setActivityKey}
            onSelectCounty={(county) => setFocusedCounty(normalizeCountyName(county))}
            onHoverCounty={setHoveredCounty}
            onChangeTimeA={setTimeA}
            onChangeTimeB={setTimeB}
            onToggleSpirits={() => toggleLayer('spirits')}
            onOpenSourcesModal={() => setSourcesModalOpen(true)}
            onInspectExpert={handleInspectExpertFromHome}
          />
        ) : (
          /* =====================================================================
              TAB 2 (專業參數與成因偵探) & TAB 3 (首長任期對決)
          ===================================================================== */
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[316px_minmax(0,1fr)]">
            {/* LEFT ARCHIVAL INDEX CARD CONTROL COLUMN */}
            <aside aria-label="地圖圖層與篩選控制面板" className="space-y-4">
              {activeTab === 'terms' ? (
                <section className="desk-cardstock rounded-xl p-4">
                  <div className="mb-2.5 flex items-center gap-1.5">
                    <Bookmark className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A]" aria-hidden="true" />
                    <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2]">
                      精選任期對決書籤
                    </h2>
                  </div>
                  <div className="space-y-2">
                    {[
                      {
                        title: '近兩屆秋冬空污季對決',
                        subtitle: '2018–2022 ➔ 2022–2026 · 鎖定 10–3 月東北季風季',
                        a: '2018-2022' as TermId,
                        b: '2022-2026' as TermId,
                        m: 'pm25' as TermMetricKey,
                        s: 'winter' as SeasonAlignMode,
                        county: '臺中市',
                      },
                      {
                        title: '跨十年長程減量檢驗',
                        subtitle: '2014–2018 ➔ 2022–2026 · 檢視十年空品結構轉型',
                        a: '2014-2018' as TermId,
                        b: '2022-2026' as TermId,
                        m: 'pm25' as TermMetricKey,
                        s: 'full' as SeasonAlignMode,
                        county: '高雄市',
                      },
                      {
                        title: '高屏臭氧長期趨勢觀察',
                        subtitle: '2014–2018 ➔ 2022–2026 · 比較光化 O3 跨屆走勢',
                        a: '2014-2018' as TermId,
                        b: '2022-2026' as TermId,
                        m: 'o3' as TermMetricKey,
                        s: 'full' as SeasonAlignMode,
                        county: '屏東縣',
                      },
                    ].map((preset) => (
                      <button
                        key={preset.title}
                        type="button"
                        onClick={() => {
                          setTermA(preset.a);
                          setTermB(preset.b);
                          setTermMetric(preset.m);
                          setSeasonMode(preset.s);
                          setFocusedCounty(preset.county);
                        }}
                        className="w-full rounded-lg border border-[#D8C8AE] bg-[#FFFBF2]/90 px-3 py-2.5 text-left transition-colors hover:border-[#B68438] hover:bg-[#F7EFE0] castle:border-[#4A3C63] castle:bg-[#191426] castle:hover:border-[#C9A66B] castle:hover:bg-[#231B36]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#332419] castle:text-[#F5EFE2]">
                            {preset.title}
                          </span>
                          <span className="font-mono text-[10px] font-semibold text-[#8C5A21] whitespace-nowrap shrink-0 castle:text-[#E8C984]">
                            {POLLUTANT_CONFIGS[preset.m].shortLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#6D5C4B] castle:text-[#A89BB8]">
                          {preset.subtitle}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              ) : (
                <>
                  {/* Tab 2: Featured Event Bookmarks */}
                  <section className="desk-cardstock rounded-xl p-4">
                    <div className="mb-2.5 flex items-center gap-1.5">
                      <Bookmark className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A]" aria-hidden="true" />
                      <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2]">
                        精選事件對比書籤
                      </h2>
                    </div>
                    <div className="space-y-2">
                      {DATA_INDEX.bookmarks.map((bm) => (
                        <button
                          key={bm.id}
                          type="button"
                          onClick={() => handleApplyBookmark(bm)}
                          className="w-full rounded-lg border border-[#D8C8AE] bg-[#FFFBF2]/90 px-3 py-2.5 text-left transition-colors hover:border-[#B68438] hover:bg-[#F7EFE0] castle:border-[#4A3C63] castle:bg-[#191426] castle:hover:border-[#C9A66B] castle:hover:bg-[#231B36]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#332419] castle:text-[#F5EFE2]">
                              {bm.title}
                            </span>
                            <span className="font-mono text-[10px] font-semibold text-[#8C5A21] whitespace-nowrap shrink-0 castle:text-[#E8C984]">
                              {POLLUTANT_CONFIGS[bm.recommendedMetric].shortLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#6D5C4B] castle:text-[#A89BB8]">
                            {bm.subtitle}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Tab 2: 7-Pollutant Metric Selector */}
                  <section className="desk-cardstock rounded-xl p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2]">
                        污染指標切換
                      </h2>
                      <span className="font-mono text-[11px] text-[#6D5C4B] castle:text-[#A89BB8]">
                        {activeMetricCfg.unit}
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:grid-cols-4"
                      role="group"
                      aria-label="選擇污染指標"
                    >
                      {POLLUTANT_LIST.map((p) => {
                        const active = metric === p.key;
                        return (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => setMetric(p.key)}
                            aria-pressed={active}
                            className={`rounded-lg px-2 py-2 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:border castle:border-[#C9A66B]/60 castle:bg-[#3A2857] castle:text-[#F2D591]'
                                : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#C5B8D4] castle:hover:bg-[#251D38]'
                            }`}
                          >
                            {p.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-xs text-[#6D5C4B] castle:text-[#A89BB8]">
                      {activeMetricCfg.description}
                    </p>
                  </section>
                </>
              )}

              {/* Regional Focus (All Taiwan -> 6 Air Quality Zones + Islands) */}
              <section className="desk-cardstock rounded-xl p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2]">
                    空品區聚焦
                  </h2>
                  {zone !== 'all' || focusedCounty ? (
                    <button
                      type="button"
                      onClick={() => {
                        setZone('all');
                        setFocusedCounty(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#9A3412] hover:underline whitespace-nowrap shrink-0 castle:text-[#E8C984]"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>重設全臺</span>
                    </button>
                  ) : null}
                </div>
                <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="選擇空品區">
                  {AIR_QUALITY_ZONES.map((z) => {
                    const active = zone === z.id && !focusedCounty;
                    return (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => handleSelectZone(z.id)}
                        aria-pressed={active}
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#3B6253] text-[#FAF5E8] castle:border castle:border-[#5FD9A6]/50 castle:bg-[#1F4A3C] castle:text-[#E8FFF5]'
                            : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#C5B8D4] castle:hover:bg-[#251D38]'
                        }`}
                      >
                        {z.label}
                      </button>
                    );
                  })}
                </div>
                {focusedCounty ? (
                  <div className="mt-2.5 text-xs text-[#332419] castle:text-[#E2D6EE]">
                    目前聚焦單一縣市：
                    <strong className="font-serif castle:text-[#F2D591]">{focusedCounty}</strong>
                  </div>
                ) : null}
              </section>

              {/* Theme-Aware Decorative Layers + Dual Palette Toggle */}
              <section className="desk-cardstock rounded-xl p-4 space-y-4">
                <div>
                  <div className="mb-2.5 flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-[#8C5E22] castle:text-[#E5C17A]" aria-hidden="true" />
                      <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2]">
                        {isCastle ? '惡靈風古堡與靈體圖層' : '立體紙雕與光軌圖層'}
                      </h2>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { key: 'mountains', label: themeSpec.layerLabels.mountains, icon: Mountain },
                          { key: 'wind', label: themeSpec.layerLabels.wind, icon: Wind },
                          { key: 'powerPlants', label: themeSpec.layerLabels.powerPlants, icon: Factory },
                          { key: 'oceanDecor', label: themeSpec.layerLabels.oceanDecor, icon: Compass },
                        ] as const
                      ).map(({ key, label, icon: Icon }) => {
                        const enabled = layers[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleLayer(key)}
                            aria-pressed={enabled}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              enabled
                                ? 'border border-[#B3833A] bg-[#B3833A]/15 text-[#4A3114] castle:border-[#C9A66B]/75 castle:bg-[#3A2857]/80 castle:text-[#F2D591]'
                                : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#7D6C5A] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#9689A8] castle:hover:bg-[#251D38]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => toggleLayer('spirits')}
                        aria-pressed={layers.spirits ?? true}
                        data-testid="layer-toggle-spirits"
                        className={`col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isCastle
                            ? (layers.spirits ?? true)
                              ? 'border border-[#C9A66B]/75 bg-[#3A2857]/80 text-[#F2D591]'
                              : 'border border-[#4A3C63] bg-[#191426] text-[#9689A8] hover:bg-[#251D38]'
                            : (layers.spirits ?? true)
                              ? 'border border-[#B3833A] bg-[#B3833A]/15 text-[#4A3114]'
                              : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#7D6C5A] hover:bg-[#EFE5D3]'
                        }`}
                      >
                        {isCastle ? (
                          <Ghost className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Bird className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {themeSpec.layerLabels.spirits}
                          {isCastle ? '（好空氣幽靈 / 空污惡靈）' : '（紙鶴清新 / 霧霾警戒）'}
                        </span>
                      </button>
                    </div>
                  </div>

                <div className="border-t border-[#DFD1B8] pt-3.5 castle:border-[#3D3152]">
                  <div className="mb-2 flex items-center gap-1.5">
                    <Palette className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A]" aria-hidden="true" />
                    <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2]">
                      {isCastle ? '雙色階魔瘴切換' : '雙色階紙材切換'}
                    </h2>
                  </div>
                  <div
                    className="grid grid-cols-2 gap-1 rounded-lg bg-[#E6DAC4] p-1 castle:border castle:border-[#4A3C63] castle:bg-[#141020]"
                    role="group"
                    aria-label="切換色階風格"
                  >
                    <button
                      type="button"
                      onClick={() => setPalette('watercolor')}
                      aria-pressed={palette === 'watercolor'}
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        palette === 'watercolor'
                          ? 'bg-[#FFFBF2] text-[#332419] shadow-xs castle:bg-[#3A2857] castle:text-[#F2D591]'
                          : 'text-[#6D5C4B] hover:text-[#332419] castle:text-[#A89BB8] castle:hover:text-[#F5EFE2]'
                      }`}
                    >
                      {themeSpec.paletteLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPalette('official')}
                      aria-pressed={palette === 'official'}
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        palette === 'official'
                          ? 'bg-[#FFFBF2] text-[#332419] shadow-xs castle:bg-[#3A2857] castle:text-[#F2D591]'
                          : 'text-[#6D5C4B] hover:text-[#332419] castle:text-[#A89BB8] castle:hover:text-[#F5EFE2]'
                      }`}
                    >
                      環境部標準 AQI
                    </button>
                  </div>
                </div>
              </section>
            </aside>

            {/* MAIN ATLAS STAGE */}
            <div className="min-w-0 space-y-3.5">
              {activeTab === 'terms' ? (
                <div className="space-y-4">
                  {/* Tab 3 Sub-View Switcher: Cross-Term Map Duel <-> Yearly Trends <-> Advocacy Events Chronicle */}
                  <div
                    className="desk-cardstock flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-4 py-2.5"
                    data-testid="terms-subview-bar"
                  >
                    <div
                      className="inline-flex flex-wrap gap-0.5 rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020]"
                      role="group"
                      aria-label="切換任期對決、歷年趨勢與環團事件編年史"
                      data-testid="terms-subview-switch"
                    >
                      <button
                        type="button"
                        onClick={() => setTermsSubView('duel')}
                        aria-pressed={termsSubView === 'duel'}
                        data-testid="terms-subview-duel"
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          termsSubView === 'duel'
                            ? 'border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3]'
                            : 'border-transparent text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8]'
                        }`}
                      >
                        <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>跨屆任期地圖對決</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTermsSubView('trends')}
                        aria-pressed={termsSubView === 'trends'}
                        data-testid="terms-subview-trends"
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          termsSubView === 'trends'
                            ? 'border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3]'
                            : 'border-transparent text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8]'
                        }`}
                      >
                        <BarChart3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>歷年年度趨勢</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTermsSubView('chronicle')}
                        aria-pressed={termsSubView === 'chronicle'}
                        data-testid="terms-subview-chronicle"
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          termsSubView === 'chronicle'
                            ? 'border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3]'
                            : 'border-transparent text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8]'
                        }`}
                      >
                        <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>環團發聲與空品編年史</span>
                      </button>
                    </div>

                    <span className="text-xs text-[#6D5C4B] castle:text-[#BEB2D1]">
                      目前連動縣市：
                      <strong className="ml-1 font-serif text-[#332419] castle:text-[#F2D591]">
                        {focusedCounty ?? '高雄市'}
                      </strong>
                    </span>
                  </div>

                  {termsSubView === 'duel' ? (
                    <MayoralTermDuel
                      termA={termA}
                      termB={termB}
                      termMetric={termMetric}
                      termCitizenMetric={termCitizenMetric}
                      termPerspective={termPerspective}
                      seasonMode={seasonMode}
                      selectedMonths={selectedMonths}
                      palette={palette}
                      worldTheme={worldTheme}
                      layers={layers}
                      zone={zone}
                      selectedCounty={focusedCounty ?? '高雄市'}
                      hoveredCounty={hoveredCounty}
                      onChangeTermA={setTermA}
                      onChangeTermB={setTermB}
                      onChangeTermMetric={setTermMetric}
                      onChangeTermCitizenMetric={setTermCitizenMetric}
                      onChangeTermPerspective={setTermPerspective}
                      onChangeSeasonMode={setSeasonMode}
                      onChangeSelectedMonths={setSelectedMonths}
                      onSelectCounty={(county) => setFocusedCounty(normalizeCountyName(county))}
                      onHoverCounty={setHoveredCounty}
                    />
                  ) : termsSubView === 'trends' ? (
                    <YearlyTrendsPanel
                      selectedCounty={focusedCounty ?? '高雄市'}
                      worldTheme={worldTheme}
                      onSelectCounty={(county) => setFocusedCounty(normalizeCountyName(county))}
                    />
                  ) : (
                    <AdvocacyChroniclePanel
                      selectedCounty={focusedCounty ?? '高雄市'}
                      worldTheme={worldTheme}
                      onSelectCounty={(county) => setFocusedCounty(normalizeCountyName(county))}
                    />
                  )}
                </div>
              ) : (
                <>
                  {/* Tab 2 Sub-Mode Switcher Strip: Single / Split / Curtain */}
                  <div className="desk-cardstock flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-4 py-2.5">
                    <div
                      className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020]"
                      role="group"
                      aria-label="切換專業檢視與對比模式"
                    >
                      {(
                        [
                          { id: 'single', label: '單時探索', icon: MapIcon },
                          { id: 'split', label: '左右並排對比', icon: Columns2 },
                          { id: 'swipe', label: '拉簾滑桿對比', icon: SlidersHorizontal },
                        ] as const
                      ).map(({ id, label, icon: Icon }) => {
                        const active = paramsSubMode === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleChangeParamsSubMode(id)}
                            aria-pressed={active}
                            data-testid={`params-submode-${id}`}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:bg-[#3A2857] castle:text-[#F2D591]'
                                : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#A89BB8] castle:hover:text-[#F5EFE2]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {paramsSubMode === 'single' ? (
                      <div
                        className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020]"
                        role="group"
                        aria-label="切換單時地圖檢視角度"
                      >
                        <button
                          type="button"
                          onClick={() => setPerspective3d(false)}
                          aria-pressed={!perspective3d}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            !perspective3d
                              ? 'bg-[#FFFBF2] text-[#332419] castle:bg-[#3A2857] castle:text-[#F2D591]'
                              : 'text-[#6D5C4B] hover:text-[#332419] castle:text-[#A89BB8] castle:hover:text-[#F5EFE2]'
                          }`}
                        >
                          <Square className="h-3 w-3" aria-hidden="true" />
                          <span>精準平面</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPerspective3d(true)}
                          aria-pressed={perspective3d}
                          data-testid="toggle-perspective-25d"
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            perspective3d
                              ? 'bg-gradient-to-b from-[#E7BC66] to-[#B88332] text-[#26180C] font-semibold castle:from-[#6C3F99] castle:to-[#4A2570] castle:text-[#F5EFE2]'
                              : 'text-[#6D5C4B] hover:text-[#332419] castle:text-[#A89BB8] castle:hover:text-[#F5EFE2]'
                          }`}
                        >
                          <Box className="h-3 w-3" aria-hidden="true" />
                          <span>2.5D 立體俯視</span>
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* Persistent Zero-CLS Hover / Synced Comparison Index Card */}
                  <ComparisonFloatingCard
                    countyName={activeCountyForCard}
                    mode={paramsSubMode}
                    metric={metric}
                    palette={palette}
                    worldTheme={worldTheme}
                    showRpgSubtitles={showRpgSubtitles}
                    snapshotA={snapshotA}
                    snapshotB={snapshotB}
                    timeA={timeA}
                    timeB={timeB}
                  />

                  {paramsSubMode === 'single' ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
                        <WatercolorMap
                          mapId="params-single"
                          snapshot={snapshotA}
                          metric={metric}
                          palette={palette}
                          worldTheme={worldTheme}
                          layers={layers}
                          zone={zone}
                          focusedCounty={focusedCounty}
                          hoveredCounty={hoveredCounty}
                          onHoverCounty={setHoveredCounty}
                          onSelectCounty={handleSelectCounty}
                          labelOverlay={`${timeA.date.replace(/-/g, '/')} ${timeA.hour}:00`}
                          perspective3d={perspective3d}
                        />

                        {/* Right Archival Almanac & Field Note Cards */}
                        <div className="space-y-4">
                          <div className="desk-cardstock rounded-xl p-4">
                            <div className="flex items-baseline justify-between gap-2 border-b border-[#DFD1B8] pb-2.5 castle:border-[#3D3152]">
                              <h3 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2]">
                                即時濃度高低縣市排行
                              </h3>
                              <span className="font-mono text-xs text-[#6D5C4B] castle:text-[#A89BB8]">
                                {activeMetricCfg.shortLabel} ({activeMetricCfg.unit})
                              </span>
                            </div>

                            <div className="mt-3 space-y-3">
                              <div>
                                <div className="mb-1.5 text-xs font-medium text-[#9A3412] castle:text-[#FF8A96]">
                                  濃度最高 4 縣市
                                </div>
                                <div className="space-y-1">
                                  {rankingSummary.highest.map((item) => {
                                    const swatch = getPollutantColor(
                                      metric,
                                      item.value,
                                      palette,
                                      worldTheme
                                    );
                                    const level = getPollutantLevel(metric, item.value);
                                    return (
                                      <button
                                        key={item.name}
                                        type="button"
                                        onMouseEnter={() => setHoveredCounty(item.name)}
                                        onMouseLeave={() => setHoveredCounty(null)}
                                        onClick={() => handleSelectCounty(item.name)}
                                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-[#ECE1CE] transition-colors castle:hover:bg-[#251D38]"
                                      >
                                        <span className="flex items-center gap-2 font-medium text-[#332419] castle:text-[#F5EFE2]">
                                          <span
                                            className="h-3 w-3 rounded-xs border border-[#332419]/30 castle:border-[#D9C7A3]/40"
                                            style={{ backgroundColor: swatch }}
                                            aria-hidden="true"
                                          />
                                          {item.name}
                                        </span>
                                        <span className="font-mono text-[#332419] tabular-nums castle:text-[#F0E8D8]">
                                          <strong>{formatPollutantValue(metric, item.value)}</strong>{' '}
                                          <span className="text-[11px] text-[#6D5C4B] castle:text-[#A89BB8]">
                                            {level?.shortName}
                                          </span>
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="border-t border-[#DFD1B8] pt-3 castle:border-[#3D3152]">
                                <div className="mb-1.5 text-xs font-medium text-[#2B6649] castle:text-[#5FD9A6]">
                                  空氣最清新 4 縣市
                                </div>
                                <div className="space-y-1">
                                  {rankingSummary.lowest.map((item) => {
                                    const swatch = getPollutantColor(
                                      metric,
                                      item.value,
                                      palette,
                                      worldTheme
                                    );
                                    const level = getPollutantLevel(metric, item.value);
                                    return (
                                      <button
                                        key={item.name}
                                        type="button"
                                        onMouseEnter={() => setHoveredCounty(item.name)}
                                        onMouseLeave={() => setHoveredCounty(null)}
                                        onClick={() => handleSelectCounty(item.name)}
                                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-[#ECE1CE] transition-colors castle:hover:bg-[#251D38]"
                                      >
                                        <span className="flex items-center gap-2 font-medium text-[#332419] castle:text-[#F5EFE2]">
                                          <span
                                            className="h-3 w-3 rounded-xs border border-[#332419]/30 castle:border-[#D9C7A3]/40"
                                            style={{ backgroundColor: swatch }}
                                            aria-hidden="true"
                                          />
                                          {item.name}
                                        </span>
                                        <span className="font-mono text-[#332419] tabular-nums castle:text-[#F0E8D8]">
                                          <strong>{formatPollutantValue(metric, item.value)}</strong>{' '}
                                          <span className="text-[11px] text-[#6D5C4B] castle:text-[#A89BB8]">
                                            {level?.shortName}
                                          </span>
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="desk-cardstock rounded-xl p-4 text-xs leading-relaxed text-[#5C4C3D] castle:text-[#C5B8D4]">
                            <div className="font-serif text-sm font-bold text-[#332419] castle:text-[#F2D591]">
                              {isCastle ? '惡靈風古堡古墓與靈體異象誌' : '立體紙雕地形與風場手札'}
                            </div>
                            <p className="mt-1.5">
                              {isCastle
                                ? '東北季風南下時，幽魂靈風會沿著海峽掠過古堡古墓山脊，在空氣清新的東臺灣召喚出友善可愛的小幽靈棲息，而中南部背風側累積空污時則會引來兇惡怨靈盤踞，高運轉率煉獄石造魔爐同步升起紫紅煙塵。點擊任一縣市即可展開下方污染成因偵探面板。'
                                : '東北季風南下時，金色粒子風軌會順著臺灣海峽南行並受折紙中央山脈阻擋，於中南部背風側形成緩速渦旋與微粒累積。高運轉率火力電廠與微縮地標皆點亮暖黃微光，點擊任一縣市即可展開下方污染成因偵探面板。'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <TimeControlBar
                        label="單時探索時間軸"
                        slot={timeA}
                        availableDates={DATA_INDEX.availableDates}
                        onChangeSlot={(next) => {
                          setIsPlaying(false);
                          setTimeA(next);
                        }}
                        isPlaying={isPlaying}
                        onTogglePlay={() => setIsPlaying((p) => !p)}
                        onStep={handleStepHour}
                      />
                    </div>
                  ) : paramsSubMode === 'split' ? (
                    <div
                      className="grid grid-cols-1 gap-4 md:grid-cols-2"
                      data-testid="split-comparison-stage"
                    >
                      <div className="space-y-2.5">
                        <TimeControlBar
                          label="地圖 A"
                          slot={timeA}
                          availableDates={DATA_INDEX.availableDates}
                          onChangeSlot={setTimeA}
                          compact
                        />
                        <WatercolorMap
                          mapId="params-split-a"
                          snapshot={snapshotA}
                          metric={metric}
                          palette={palette}
                          worldTheme={worldTheme}
                          layers={layers}
                          zone={zone}
                          focusedCounty={focusedCounty}
                          hoveredCounty={hoveredCounty}
                          onHoverCounty={setHoveredCounty}
                          onSelectCounty={handleSelectCounty}
                          compact
                          labelOverlay={`A · ${timeA.date.replace(/-/g, '/')} ${timeA.hour}:00`}
                        />
                      </div>

                      <div className="space-y-2.5">
                        <TimeControlBar
                          label="地圖 B"
                          slot={timeB}
                          availableDates={DATA_INDEX.availableDates}
                          onChangeSlot={setTimeB}
                          compact
                        />
                        <WatercolorMap
                          mapId="params-split-b"
                          snapshot={snapshotB}
                          metric={metric}
                          palette={palette}
                          worldTheme={worldTheme}
                          layers={layers}
                          zone={zone}
                          focusedCounty={focusedCounty}
                          hoveredCounty={hoveredCounty}
                          onHoverCounty={setHoveredCounty}
                          onSelectCounty={handleSelectCounty}
                          compact
                          labelOverlay={`B · ${timeB.date.replace(/-/g, '/')} ${timeB.hour}:00`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <TimeControlBar
                          label="左側拉簾 A"
                          slot={timeA}
                          availableDates={DATA_INDEX.availableDates}
                          onChangeSlot={setTimeA}
                          compact
                        />
                        <TimeControlBar
                          label="右側拉簾 B"
                          slot={timeB}
                          availableDates={DATA_INDEX.availableDates}
                          onChangeSlot={setTimeB}
                          compact
                        />
                      </div>

                      <SwipeComparisonStage
                        mapIdPrefix="params-swipe"
                        snapshotA={snapshotA}
                        snapshotB={snapshotB}
                        timeA={timeA}
                        timeB={timeB}
                        metric={metric}
                        palette={palette}
                        worldTheme={worldTheme}
                        layers={layers}
                        zone={zone}
                        focusedCounty={focusedCounty}
                        hoveredCounty={hoveredCounty}
                        onHoverCounty={setHoveredCounty}
                        onSelectCounty={handleSelectCounty}
                      />
                    </div>
                  )}

                  {/* Pollution Source Detective + Station Inspector (shown when a county is focused) */}
                  {focusedCounty ? (
                    <PollutionSourceDetective
                      countyName={focusedCounty}
                      metric={metric}
                      palette={palette}
                      worldTheme={worldTheme}
                      snapshot={snapshotA}
                      timeSlot={timeA}
                      onClose={() => setFocusedCounty(null)}
                    />
                  ) : null}
                </>
              )}

              {/* Dual-Palette Legend Index Card (shown for map views; hidden on chronicle timeline) */}
              {activeTab === 'terms' && termsSubView === 'chronicle' ? null : (
                <LegendBar
                  metric={activeTab === 'terms' ? termMetric : metric}
                  palette={palette}
                  worldTheme={worldTheme}
                  showRpgSubtitles={showRpgSubtitles}
                  citizenLegendMode={
                    activeTab === 'terms' && termPerspective === 'citizen'
                      ? termCitizenMetric
                      : undefined
                  }
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Quiet Desk Footer with Tier 3 Modal Entry */}
      <footer className="mt-10 border-t border-[#4B3727]/80 bg-[#1E150F]/85 castle:border-[#493B61]/85 castle:bg-[#0D0A16]/92">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-[#BBA78E] sm:px-6 castle:text-[#A89BB8]">
          <span>
            {isCastle
              ? '島嶼氣息 · 惡靈風暗黑古堡古墓 × 臺灣空品魔導書視覺化與時空比對平台'
              : '島嶼氣息 · 臺灣空品立體書紙雕手繪視覺化與時空比對平台'}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span>
              資料更新基準{' '}
              <span className="font-mono tabular-nums text-[#E8D7BE] castle:text-[#F0E8D8]">
                {activeDataIndex.lastUpdated.slice(0, 16).replace('T', ' ')}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#6E5944] castle:text-[#5B4D75]">
              ·
            </span>
            <button
              type="button"
              onClick={() => setSourcesModalOpen(true)}
              className="inline-flex items-center gap-1 font-medium text-[#F4CF82] hover:text-white hover:underline castle:text-[#E8C984]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>資料來源與公式手札</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Tier 3 Transparent Data Sources & Formula Modal */}
      <DataSourcesModal open={sourcesModalOpen} onClose={() => setSourcesModalOpen(false)} />
    </div>
  );
}
