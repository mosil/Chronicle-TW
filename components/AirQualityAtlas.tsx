'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bird,
  Bookmark,
  BookOpen,
  Check,
  Columns2,
  Compass,
  Factory,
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
  Share2,
  SlidersHorizontal,
  Wand2,
  Wind,
} from 'lucide-react';
import {
  AIR_QUALITY_ZONES,
  formatPollutantValue,
  getPollutantColor,
  getPollutantLevel,
  hasAirShareParams,
  normalizeCountyName,
  parseTimeSlotKey,
  parseUrlState,
  POLLUTANT_CONFIGS,
  POLLUTANT_LIST,
  stepAvailableHour,
  type AppUrlState,
} from '@/lib/air-quality';
import {
  DATA_INDEX,
  describeObservationStatus,
  fetchAirCemsSummaryWithStatus,
  fetchAirForecast,
  fetchDailyDataset,
  fetchDataIndexWithStatus,
  fetchYearlyIndex,
  getHourSnapshot,
  getLatestAvailableSlot,
  getPreviousAvailableSlot,
  getTaiwanTodayIsoDate,
  TERMS_AGGREGATE,
  type CemsSummaryFetchResult,
} from '@/lib/dataset';
import { isSeedAggregate } from '@/lib/currentTerm';
import { mergeAvailableDates } from '@/lib/index-tiering';
import { prefersReducedMotion } from '@/lib/bookFlip';
import { readMetric } from '@/lib/reading';
import type { AirForecastFile } from '@/lib/moenv-normalizer';
import {
  AIR_SESSION_STATE_KEY,
  cleanBrowserUrlQuery,
  DEFAULT_USER_PREFERENCES,
  readSessionState,
  readUserPreferences,
  writeSessionState,
  writeUserPreferences,
} from '@/lib/preferences';
import {
  buildAirShareUrl,
  decodeAirShareToken,
  extractShareTokenFromHash,
  readSharedSlotsFromQuery,
  readSharedSlotsFromToken,
  type SharedSlots,
} from '@/lib/shareCodec';
import { getYearsToLoad, resolveSharedSlots } from '@/lib/shared-slots';
import { isValidWorldThemeToken, resolveWorldTheme, WORLD_THEMES } from '@/lib/themes';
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
  SelectableTermId,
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
import ChronicleHeader from './ChronicleHeader';
import VolumeSubTabs from './VolumeSubTabs';
import ExpandableNote from './ExpandableNote';
import DataFreshnessBadge from './DataFreshnessBadge';
import { WuxiaScrollBackdrop } from './WuxiaIllustrations';

interface AirSessionState {
  tab: MainTab;
  citizenMode: CitizenMetricMode;
  activity: ActivityKey;
  termView: TermPerspective;
  termSub: TermsSubView;
  paramsSubMode: 'single' | 'split' | 'swipe';
  metric: PollutantKey;
  termMetric: TermMetricKey;
  timeA: TimeSlot;
  timeB: TimeSlot;
  zone: AirQualityZoneId;
  county: string | null;
  termA: SelectableTermId;
  termB: SelectableTermId;
  season: SeasonAlignMode;
}

const INITIAL_LATEST_SLOT: TimeSlot =
  getLatestAvailableSlot(DATA_INDEX.availableDates) ?? { date: '2026-11-30', hour: '18' };
const INITIAL_PREV_SLOT: TimeSlot = getPreviousAvailableSlot(
  DATA_INDEX.availableDates,
  INITIAL_LATEST_SLOT
);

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
  timeA: INITIAL_LATEST_SLOT,
  timeB: INITIAL_PREV_SLOT,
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
  const [worldTheme, setWorldTheme] = useState<WorldThemeId>(DEFAULT_USER_PREFERENCES.theme);
  const [activeDataIndex, setActiveDataIndex] = useState(DATA_INDEX);
  const [showRpgSubtitles, setShowRpgSubtitles] = useState<boolean>(
    DEFAULT_USER_PREFERENCES.rpgSubtitle
  );
  const [activeTab, setActiveTab] = useState<MainTab>(DEFAULT_STATE.tab ?? 'home');
  const [citizenMode, setCitizenMode] = useState<CitizenMetricMode>(
    DEFAULT_STATE.citizenMode ?? 'score'
  );
  const [activityKey, setActivityKey] = useState<ActivityKey>(
    DEFAULT_STATE.activity ?? 'jogging'
  );
  const [termPerspective, setTermPerspective] = useState<TermPerspective>(
    DEFAULT_STATE.termView ?? 'citizen'
  );
  const [termsSubView, setTermsSubView] = useState<TermsSubView>(
    DEFAULT_STATE.termSub ?? 'duel'
  );
  const [paramsSubMode, setParamsSubMode] = useState<'single' | 'split' | 'swipe'>('single');
  const [metric, setMetric] = useState<PollutantKey>(DEFAULT_STATE.metric);
  const [palette, setPalette] = useState<PaletteMode>(DEFAULT_USER_PREFERENCES.palette);
  const [timeA, setTimeA] = useState<TimeSlot>(DEFAULT_STATE.timeA);
  const [timeB, setTimeB] = useState<TimeSlot>(DEFAULT_STATE.timeB);
  const [zone, setZone] = useState<AirQualityZoneId>(DEFAULT_STATE.zone);
  const [focusedCounty, setFocusedCounty] = useState<string | null>(DEFAULT_STATE.county);
  const [lastViewedCounty, setLastViewedCounty] = useState<string>('臺北市');
  const [hoveredCounty, setHoveredCounty] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [lastShareUrl, setLastShareUrl] = useState<string>('');
  const [sourcesModalOpen, setSourcesModalOpen] = useState<boolean>(false);
  const [termA, setTermA] = useState<SelectableTermId>(DEFAULT_STATE.termA ?? '2018-2022');
  const [termB, setTermB] = useState<SelectableTermId>(DEFAULT_STATE.termB ?? '2022-2026');
  const [termMetric, setTermMetric] = useState<TermMetricKey>('pm25');
  const [termCitizenMetric, setTermCitizenMetric] = useState<'score' | 'cigs'>('score');
  const [seasonMode, setSeasonMode] = useState<SeasonAlignMode>(DEFAULT_STATE.season ?? 'full');
  const [selectedMonths, setSelectedMonths] = useState<number[]>(WINTER_MONTHS);

  const [dataVersion, setDataVersion] = useState<number>(0);
  const [airForecast, setAirForecast] = useState<AirForecastFile | null>(null);
  const [todayDate, setTodayDate] = useState<string>(() => getTaiwanTodayIsoDate());
  const [cemsEntry, setCemsEntry] = useState<{
    seq: number;
    key: string;
    date: string;
    result: CemsSummaryFetchResult;
  } | null>(null);
  const cemsSeqRef = useRef<number>(0);
  const [indexSynced, setIndexSynced] = useState<boolean>(false);
  const [isAirFallback, setIsAirFallback] = useState<boolean>(false);
  const [loadingYear, setLoadingYear] = useState<number | null>(null);
  const loadedYearsRef = useRef<Set<number>>(new Set());

  const [layers, setLayers] = useState<MapLayerToggles>(() => ({
    ...DEFAULT_USER_PREFERENCES.layers,
  }));

  const hasHydratedSessionRef = useRef<boolean>(false);
  const hasIncomingShareRef = useRef<boolean>(false);
  const userChangedTimeRef = useRef<boolean>(false);
  // 分享連結指定的時段，等遠端索引載入後才確認；還原完成即清空
  const [sharedSlots, setSharedSlots] = useState<SharedSlots | null>(null);
  const [sharedSlotsNotFound, setSharedSlotsNotFound] = useState<TimeSlot[]>([]);

  const handleUserChangeTimeA = useCallback((slot: TimeSlot) => {
    userChangedTimeRef.current = true;
    setSharedSlotsNotFound([]);
    setTimeA(slot);
  }, []);

  const handleUserChangeTimeB = useCallback((slot: TimeSlot) => {
    userChangedTimeRef.current = true;
    setSharedSlotsNotFound([]);
    setTimeB(slot);
  }, []);

  // SSR 安全掛載還原：
  // 1. 讀取 localStorage 個人視覺偏好（theme、palette、圖層、RPG 副標）
  // 2. 若本次從「分享連結」或「跨頁單次縣市連結」進入，解析還原後立即整理網址列回乾淨 /air
  // 3. 若無分享參數，則自 sessionStorage 還原當次瀏覽探索進度，平時絕不寫入任何 querystring
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const savedPrefs = readUserPreferences();
    const hashToken = extractShareTokenFromHash(window.location.hash);
    const decodedHashShare = hashToken
      ? decodeAirShareToken(hashToken, DATA_INDEX.availableDates, DEFAULT_STATE)
      : null;

    const params = new URLSearchParams(window.location.search);
    const hasIncomingQuery = hasAirShareParams(params);

    const rawLegacyTheme = params.get('theme');
    const hasLegacyTheme = isValidWorldThemeToken(rawLegacyTheme);
    const rawLegacyPalette = params.get('palette');
    const hasLegacyPalette = rawLegacyPalette === 'watercolor' || rawLegacyPalette === 'official';

    // 分享碼不帶主題，一律沿用訪客自己的偏好；只有舊版 ?theme= 網址會套用指定主題
    const resolvedTheme = hasLegacyTheme ? resolveWorldTheme(rawLegacyTheme) : savedPrefs.theme;
    const resolvedPalette = hasLegacyPalette
      ? (rawLegacyPalette as PaletteMode)
      : savedPrefs.palette;

    if (hasLegacyTheme || hasLegacyPalette) {
      writeUserPreferences({
        ...(hasLegacyTheme ? { theme: resolvedTheme } : {}),
        ...(hasLegacyPalette ? { palette: resolvedPalette } : {}),
      });
    }

    const parsedShare =
      decodedHashShare ??
      (hasIncomingQuery
        ? parseUrlState(params, DATA_INDEX.availableDates, DEFAULT_STATE)
        : null);
    hasIncomingShareRef.current = Boolean(parsedShare);
    const savedSession = !parsedShare
      ? readSessionState<AirSessionState>(AIR_SESSION_STATE_KEY)
      : null;

    const shouldCleanUrl = Boolean(window.location.search || window.location.hash);

    const rafId = window.requestAnimationFrame(() => {
      setWorldTheme(resolvedTheme);
      setPalette(resolvedPalette);
      setLayers(savedPrefs.layers);
      setShowRpgSubtitles(savedPrefs.rpgSubtitle);

      if (parsedShare) {
        if (parsedShare.tab) setActiveTab(parsedShare.tab);
        if (parsedShare.citizenMode) setCitizenMode(parsedShare.citizenMode);
        if (parsedShare.activity) setActivityKey(parsedShare.activity);
        if (parsedShare.termView) setTermPerspective(parsedShare.termView);
        if (parsedShare.termSub) setTermsSubView(parsedShare.termSub);
        if (parsedShare.mode === 'split' || parsedShare.mode === 'swipe') {
          setParamsSubMode(parsedShare.mode);
        } else {
          setParamsSubMode('single');
        }
        setMetric(parsedShare.metric);
        const shareMetric = decodedHashShare ? decodedHashShare.metric : params.get('metric');
        if (shareMetric === 'pm25' || shareMetric === 'aqi' || shareMetric === 'o3') {
          setTermMetric(shareMetric);
        }
        setSharedSlots(
          decodedHashShare && hashToken
            ? readSharedSlotsFromToken(hashToken)
            : readSharedSlotsFromQuery(params)
        );
        setZone(parsedShare.zone);
        setFocusedCounty(parsedShare.county);
        if (parsedShare.termA) setTermA(parsedShare.termA);
        if (parsedShare.termB) setTermB(parsedShare.termB);
        if (parsedShare.season) setSeasonMode(parsedShare.season);
      } else if (savedSession) {
        // 無分享連結進入時保留介面探索進度，但觀測時段一律自動鎖定 index.json 最新日期與最新有效小時
        if (savedSession.tab) setActiveTab(savedSession.tab);
        if (savedSession.citizenMode) setCitizenMode(savedSession.citizenMode);
        if (savedSession.activity) setActivityKey(savedSession.activity);
        if (savedSession.termView) setTermPerspective(savedSession.termView);
        if (savedSession.termSub) setTermsSubView(savedSession.termSub);
        if (savedSession.paramsSubMode) setParamsSubMode(savedSession.paramsSubMode);
        if (savedSession.metric) setMetric(savedSession.metric);
        if (savedSession.termMetric) setTermMetric(savedSession.termMetric);
        if (savedSession.zone) setZone(savedSession.zone);
        if (savedSession.county !== undefined) setFocusedCounty(savedSession.county);
        if (savedSession.termA) setTermA(savedSession.termA);
        if (savedSession.termB) setTermB(savedSession.termB);
        if (savedSession.season) setSeasonMode(savedSession.season);
      }

      if (shouldCleanUrl) {
        cleanBrowserUrlQuery(window);
      }
      hasHydratedSessionRef.current = true;
    });

    const handleHashChange = () => {
      const nextToken = extractShareTokenFromHash(window.location.hash);
      if (nextToken) {
        const decoded = decodeAirShareToken(nextToken, DATA_INDEX.availableDates, DEFAULT_STATE);
        if (decoded) {
          hasIncomingShareRef.current = true;
          if (decoded.tab) setActiveTab(decoded.tab);
          if (decoded.citizenMode) setCitizenMode(decoded.citizenMode);
          if (decoded.activity) setActivityKey(decoded.activity);
          if (decoded.termView) setTermPerspective(decoded.termView);
          if (decoded.termSub) setTermsSubView(decoded.termSub);
          setParamsSubMode(
            decoded.mode === 'split' || decoded.mode === 'swipe' ? decoded.mode : 'single'
          );
          setMetric(decoded.metric);
          if (decoded.metric === 'pm25' || decoded.metric === 'aqi' || decoded.metric === 'o3') {
            setTermMetric(decoded.metric);
          }
          userChangedTimeRef.current = false;
          setSharedSlotsNotFound([]);
          setSharedSlots(readSharedSlotsFromToken(nextToken));
          setZone(decoded.zone);
          setFocusedCounty(decoded.county);
          if (decoded.termA) setTermA(decoded.termA);
          if (decoded.termB) setTermB(decoded.termB);
          if (decoded.season) setSeasonMode(decoded.season);
        }
      }
      if (window.location.hash || window.location.search) {
        cleanBrowserUrlQuery(window);
      }
    };

    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // 掛載時以 { cache: 'no-store' } 重新抓取最新 index.json，防瀏覽器舊快取並自動鎖定最新觀測日期與小時
  useEffect(() => {
    let active = true;
    fetchDataIndexWithStatus()
      .then(({ data: freshIndex, isFallback }) => {
        if (!active || !freshIndex) return;
        setIsAirFallback(isFallback);
        setActiveDataIndex(freshIndex);
        if (!hasIncomingShareRef.current && !userChangedTimeRef.current) {
          const latestSlot = getLatestAvailableSlot(freshIndex.availableDates);
          if (latestSlot) {
            const prevSlot = getPreviousAvailableSlot(freshIndex.availableDates, latestSlot);
            setTimeA(latestSlot);
            setTimeB(prevSlot);
          }
        }
      })
      .catch(() => {
        if (active) setIsAirFallback(true);
      })
      .finally(() => {
        if (active) {
          setIndexSynced(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // 遠端索引到位後還原分享時段；近期索引沒有的日期，再載入該年度索引確認
  useEffect(() => {
    if (!indexSynced || !sharedSlots) return;
    let active = true;
    const restore = async () => {
      const years = getYearsToLoad(sharedSlots, activeDataIndex.availableDates);
      const yearly = await Promise.all(years.map((year) => fetchYearlyIndex(year)));
      if (!active) return;
      const availableDates = yearly.reduce(
        (dates, file) => (file ? mergeAvailableDates(dates, file.availableDates) : dates),
        activeDataIndex.availableDates
      );
      const resolved = resolveSharedSlots(sharedSlots, availableDates);
      setSharedSlots(null);
      if (yearly.some(Boolean)) {
        yearly.forEach((file, i) => file && loadedYearsRef.current.add(years[i]));
        setActiveDataIndex((prev) => ({ ...prev, availableDates }));
      }
      // 等待期間使用者已自行選時，以使用者的選擇為準
      if (!resolved || userChangedTimeRef.current) return;
      setTimeA(resolved.timeA);
      setTimeB(resolved.timeB);
      setSharedSlotsNotFound(resolved.notFound);
    };
    void restore();
    return () => {
      active = false;
    };
  }, [indexSynced, sharedSlots, activeDataIndex.availableDates]);

  // 按需懶載入歷史年度冷索引（data/index/YYYY.json），純記憶體合併絕不污染網址列
  const handleLoadYear = useCallback(async (year: number) => {
    if (!Number.isInteger(year) || loadedYearsRef.current.has(year)) return;
    setLoadingYear(year);
    try {
      const yearly = await fetchYearlyIndex(year);
      loadedYearsRef.current.add(year);
      if (yearly && Object.keys(yearly.availableDates).length > 0) {
        setActiveDataIndex((prev) => ({
          ...prev,
          availableDates: mergeAvailableDates(prev.availableDates, yearly.availableDates),
        }));
      }
    } finally {
      setLoadingYear((curr) => (curr === year ? null : curr));
    }
  }, []);

  // 切換日期時同步以 { cache: 'no-store' } 抓取對應當日 daily JSON，確保即時資料不落後且不對不存在日期發出 404 請求
  useEffect(() => {
    if (!indexSynced) return;
    let active = true;
    // 每次日期組合或可用日期更新時先遞增 seq 並於 microtask 使舊摘要失效，避免 A→B→A 閃現舊摘要
    const seq = cemsSeqRef.current + 1;
    cemsSeqRef.current = seq;
    queueMicrotask(() => {
      setCemsEntry((prev) => (prev && prev.seq === seq ? prev : null));
    });
    const uniqueDates = Array.from(new Set([timeA.date, timeB.date])).filter((d) =>
      Boolean(activeDataIndex.availableDates[d])
    );
    if (uniqueDates.length === 0) return;
    Promise.all(uniqueDates.map((d) => fetchDailyDataset(d)))
      .then(() => {
        if (active) {
          setDataVersion((v) => v + 1);
        }
      })
      .catch(() => {
        // 保持既有快取與內建基準資料
      });
    // 預報與 CEMS 監測摘要只適用於今天，跟著今天的日檔一起更新
    if (uniqueDates.includes(todayDate)) {
      void fetchAirForecast().then((forecast) => {
        if (active && forecast) setAirForecast(forecast);
      });
      const targetDate = todayDate;
      const targetKey = `${todayDate}::${timeA.date}::${timeB.date}`;
      void fetchAirCemsSummaryWithStatus().then((res) => {
        if (active && cemsSeqRef.current === seq) {
          setCemsEntry({ seq, key: targetKey, date: targetDate, result: res });
        }
      });
    }
    return () => {
      active = false;
    };
  }, [indexSynced, activeDataIndex.availableDates, timeA.date, timeB.date, todayDate]);

  // 掛載、頁面恢復可見或跨過午夜時重新校準臺灣日期，避免靜態建置日不同或昨日 CEMS 卡片殘留
  useEffect(() => {
    const syncToday = () => {
      const next = getTaiwanTodayIsoDate();
      setTodayDate((prev) => (prev === next ? prev : next));
    };
    const rafId = window.requestAnimationFrame(syncToday);
    const timer = window.setInterval(syncToday, 60_000);
    document.addEventListener('visibilitychange', syncToday);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncToday);
    };
  }, []);

  const rootRef = useRef<HTMLDivElement | null>(null);

  const handleChangeWorldTheme = useCallback((nextTheme: WorldThemeId) => {
    const rootEl = rootRef.current;
    if (rootEl) {
      rootEl.dataset.themeSwitching = 'true';
    }
    setWorldTheme(nextTheme);
    writeUserPreferences({ theme: nextTheme });

    if (typeof window !== 'undefined' && rootEl) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          delete rootEl.dataset.themeSwitching;
        });
      });
    }
  }, []);

  const handleChangePalette = useCallback((nextPalette: PaletteMode) => {
    setPalette(nextPalette);
    writeUserPreferences({ palette: nextPalette });
  }, []);

  const handleToggleRpgSubtitles = useCallback(() => {
    setShowRpgSubtitles((prev) => {
      const next = !prev;
      writeUserPreferences({ rpgSubtitle: next });
      return next;
    });
  }, []);

  const effectiveViewMode: ViewMode =
    activeTab === 'terms' ? 'terms' : activeTab === 'params' ? paramsSubMode : 'single';

  // 平時操作以 sessionStorage 保留探索進度，絕不改寫網址列 querystring
  useEffect(() => {
    if (!hasHydratedSessionRef.current) return;
    writeSessionState<AirSessionState>(AIR_SESSION_STATE_KEY, {
      tab: activeTab,
      citizenMode,
      activity: activityKey,
      termView: termPerspective,
      termSub: termsSubView,
      paramsSubMode,
      metric,
      termMetric,
      timeA,
      timeB,
      zone,
      county: focusedCounty,
      termA,
      termB,
      season: seasonMode,
    });
  }, [
    activeTab,
    citizenMode,
    activityKey,
    termPerspective,
    termsSubView,
    paramsSubMode,
    metric,
    termMetric,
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

  const handleScrollToDetective = useCallback(() => {
    const el = document.querySelector('[data-testid="pollution-source-detective"]');
    if (el) {
      el.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }, []);

  // 24-hour valid-slot animation playback timer (in Tab 2 single mode)
  useEffect(() => {
    if (!isPlaying || activeTab !== 'params' || paramsSubMode !== 'single') return;
    const timer = window.setInterval(() => {
      userChangedTimeRef.current = true;
      setTimeA((prev) => stepAvailableHour(prev, activeDataIndex.availableDates, 1));
    }, 1150);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeTab, paramsSubMode, activeDataIndex.availableDates]);

  const snapshotA = useMemo(() => {
    void dataVersion;
    return getHourSnapshot(timeA);
  }, [timeA, dataVersion]);
  const snapshotB = useMemo(() => {
    void dataVersion;
    return getHourSnapshot(timeB);
  }, [timeB, dataVersion]);

  const handleApplyBookmark = useCallback(
    (bm: BookmarkPreset) => {
      setIsPlaying(false);
      userChangedTimeRef.current = true;
      setSharedSlotsNotFound([]);
      const parsedA = parseTimeSlotKey(bm.timeA, activeDataIndex.availableDates);
      const parsedB = parseTimeSlotKey(bm.timeB, activeDataIndex.availableDates);
      if (parsedA) setTimeA(parsedA);
      if (parsedB) setTimeB(parsedB);
      setMetric(bm.recommendedMetric);
      if (bm.recommendedMode === 'split' || bm.recommendedMode === 'swipe') {
        setParamsSubMode(bm.recommendedMode);
      } else {
        setParamsSubMode('single');
      }
    },
    [activeDataIndex.availableDates]
  );

  const handleSelectCounty = useCallback((countyName: string) => {
    const canonical = normalizeCountyName(countyName);
    setLastViewedCounty(canonical);
    setFocusedCounty((prev) => (prev === canonical ? null : canonical));
  }, []);

  const handlePickCounty = useCallback((countyName: string) => {
    const canonical = normalizeCountyName(countyName);
    setLastViewedCounty(canonical);
    setFocusedCounty(canonical);
  }, []);

  const handleResetFocus = useCallback(() => {
    setFocusedCounty(null);
  }, []);

  const handleSelectZone = useCallback((nextZone: AirQualityZoneId) => {
    setZone(nextZone);
    setFocusedCounty(null);
  }, []);

  const handleStepHour = useCallback(
    (dir: 1 | -1) => {
      setIsPlaying(false);
      userChangedTimeRef.current = true;
      setSharedSlotsNotFound([]);
      setTimeA((prev) => stepAvailableHour(prev, activeDataIndex.availableDates, dir));
    },
    [activeDataIndex.availableDates]
  );

  // 按需組裝純前端 Hash #v= 精簡分享連結（零 querystring；只帶內容狀態，不帶主題、色階與字級）
  const handleCopyShareUrl = useCallback(async () => {
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '/air';
    const fullUrl = buildAirShareUrl(baseUrl, {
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
    setLastShareUrl(fullUrl);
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

  const toggleLayer = useCallback((key: keyof MapLayerToggles) => {
    setLayers((prev) => {
      const next: MapLayerToggles = {
        ...prev,
        [key]: key === 'spirits' ? !(prev.spirits ?? true) : !prev[key],
      };
      writeUserPreferences({ layers: next });
      return next;
    });
  }, []);

  // Compute island-wide ranking summary for current snapshotA (Tab 2)
  const rankingSummary = useMemo(() => {
    if (!snapshotA) return { highest: [], lowest: [], avg: null };
    // 缺測縣市不列入排行與平均
    const entries = Object.entries(snapshotA.counties).flatMap(([name, r]) => {
      const value = readMetric(r, metric);
      return value === null ? [] : [{ name, value }];
    });
    entries.sort((a, b) => b.value - a.value);
    const sum = entries.reduce((acc, item) => acc + item.value, 0);
    return {
      highest: entries.slice(0, 4),
      lowest: entries.slice(-4).reverse(),
      avg: entries.length > 0 ? sum / entries.length : null,
    };
  }, [snapshotA, metric]);

  const activeCountyForCard = hoveredCounty ?? focusedCounty;
  const activeMetricCfg = POLLUTANT_CONFIGS[metric];
  const observationStatus = useMemo(
    () =>
      describeObservationStatus({
        dataMode: activeDataIndex.dataMode,
        lastUpdated: activeDataIndex.lastUpdated,
        selectedDate: timeA.date,
      }),
    [activeDataIndex.dataMode, activeDataIndex.lastUpdated, timeA.date]
  );
  const isSeedMode = observationStatus.isSeedMode;
  const isObservationToday = timeA.date === todayDate;
  const activeCemsKey = `${todayDate}::${timeA.date}::${timeB.date}`;
  const themeSpec = WORLD_THEMES[worldTheme];
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';

  return (
    <div
      ref={rootRef}
      data-world-theme={worldTheme}
      className={`relative min-h-screen ${themeSpec.surfaceClass} text-[#2C241D] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]`}
    >
      {isWuxia ? <WuxiaScrollBackdrop /> : null}
      {/* 全站共用家族頂部導覽列（零垂直捲軸防呆） */}
      <ChronicleHeader
        activeRoute="air"
        worldTheme={worldTheme}
        onChangeWorldTheme={handleChangeWorldTheme}
        rightSlot={
          <button
            type="button"
            onClick={handleCopyShareUrl}
            data-testid="copy-share-url-btn"
            data-last-share-url={lastShareUrl}
            aria-label={copiedUrl ? '已複製分享連結' : '複製分享連結'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4A75A]/65 bg-gradient-to-b from-[#493424] to-[#342418] px-2.5 py-1.5 text-[0.8125rem] font-medium text-[#FCE9C3] shadow-[0_2px_8px_rgba(0,0,0,0.35)] hover:border-[#F5CF7B] hover:text-white transition-colors whitespace-nowrap shrink-0 sm:px-3 sm:text-sm castle:border-[#B89962]/70 castle:from-[#2C2042] castle:to-[#1C142B] castle:text-[#F2D591] castle:hover:border-[#E8C984] storybook:border-[#FDF9F0] storybook:bg-none storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:shadow-[0_2px_6px_rgba(78,62,50,0.16)] storybook:hover:bg-[#3D5746] wuxia:rounded-[3px] wuxia:border-[#1C2124] wuxia:bg-none wuxia:bg-[#1C2124] wuxia:text-[#F6F2E8] wuxia:shadow-[inset_0_-2px_0_#B83B2E] wuxia:hover:bg-[#2B3236] xianxia:border-[#D8B872]/80 xianxia:from-[#1B3A4B] xianxia:to-[#122634] xianxia:text-[#F2C96B] xianxia:hover:border-[#F2C96B] xianxia:hover:text-[#EFF6F6]"
          >
            {copiedUrl ? (
              <>
                <Check
                  className="h-3.5 w-3.5 text-[#F6C869] castle:text-[#5FD9A6] storybook:text-[#F4B956] wuxia:text-[#FAF6EE] xianxia:text-[#7CE0C3]"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">已複製分享連結</span>
                <span className="sm:hidden">已複製</span>
              </>
            ) : (
              <>
                <Share2
                  className="h-3.5 w-3.5 text-[#E8BC66] castle:text-[#D8B878] storybook:text-[#FDF9F0] wuxia:text-[#FAF6EE] xianxia:text-[#F2C96B]"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">複製分享連結</span>
                <span className="sm:hidden">分享</span>
              </>
            )}
          </button>
        }
      />

      {/* 《島嶼氣息》專冊高對比凹槽托盤子分頁列（與 /power 共用同一視覺規格） */}
      <VolumeSubTabs
        ariaLabel="島嶼氣息三大功能分頁"
        barTestId="air-subnav-bar"
        navTestId="main-header-nav"
        activeTab={activeTab}
        onSelectTab={handleChangeTab}
        tabs={MAIN_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          icon: tab.icon,
          testId: `main-tab-${tab.id}`,
        }))}
        leftMeta={
          <div className="inline-flex items-center gap-2 text-sm text-[#E4D5BF] castle:text-[#D6C9EB] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#CBE0E3]">
            <span className="wuxia-chop-seal font-mono text-[0.8125rem] font-bold tracking-wider text-[#F0C872] castle:text-[#E5C17B] storybook:text-[#4E6B58] wuxia:px-1.5 wuxia:py-0.5 xianxia:text-[#F2C96B]">
              VOL. 01
            </span>
            <span aria-hidden="true" className="text-[#7E644B] castle:text-[#5B4A78] storybook:text-[#A3917F] wuxia:text-[#8D989C] xianxia:text-[#476E7D]">
              ·
            </span>
            <span className="wuxia-kai-font font-serif text-[0.9375rem] font-bold text-[#FAF0DD] castle:text-[#F5E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              島嶼氣息
            </span>
          </div>
        }
      />

      {/* Main 1440px Asymmetric Desk Workspace */}
      <main className="book-page-arrive relative z-10 mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-5">
        {/* Tier 1: Global Data Sync Status Strip */}
        <div
          data-testid="global-data-sync-strip"
          className="mb-4 flex w-full max-w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl border border-[#5B4330]/75 bg-[#241A13]/85 px-3.5 py-2 text-sm text-[#DFCBB0] castle:border-[#4A3B63] castle:bg-[#161124]/90 castle:text-[#CFC4DF] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB]/94 storybook:text-[#4E3D31] wuxia:rounded-[4px] wuxia:border-[#2A3033]/75 wuxia:bg-[#F7F3EA]/96 wuxia:text-[#2F373A] xianxia:border-[#D8B872]/45 xianxia:bg-[#132634]/92 xianxia:text-[#CBE0E3]"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <DataFreshnessBadge
              source="air"
              dataMode={activeDataIndex.dataMode}
              fetchedAt={activeDataIndex.fetchedAt}
              sourceUpdatedAt={activeDataIndex.sourceUpdatedAt}
              legacyUpdatedAt={activeDataIndex.lastUpdated}
              isFallback={isAirFallback}
              testId="observation-status-badge"
            />
            <span className="text-[#CBB79C] castle:text-[#B4A7C9] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              {observationStatus.benchmarkLabel}：
              <strong
                data-testid="observation-status-timestamp"
                className="ml-1 font-mono text-[#FAF0DD] tabular-nums castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]"
              >
                {timeA.date.replace(/-/g, '/')} {timeA.hour}:00
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isCastle ? (
              <button
                type="button"
                onClick={handleToggleRpgSubtitles}
                aria-pressed={showRpgSubtitles}
                data-testid="toggle-rpg-subtitles-btn"
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[0.8125rem] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showRpgSubtitles
                    ? 'border-[#C9A66B] bg-[#3A2857] text-[#F6E2B3]'
                    : 'border-[#534470] bg-[#1E172E] text-[#C5BACF] hover:border-[#B89962] hover:text-[#F0E8D8]'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>RPG 魔導書副標</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setSourcesModalOpen(true)}
              data-testid="sync-strip-sources-btn"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#F4CF82] hover:text-white hover:underline whitespace-nowrap shrink-0 castle:text-[#E3C27A] castle:hover:text-[#FAF0DD] storybook:font-semibold storybook:text-[#355E47] storybook:hover:text-[#234331] wuxia:font-semibold wuxia:text-[#B83B2E] wuxia:hover:text-[#8E2A20] xianxia:text-[#F2C96B] xianxia:hover:text-[#EFF6F6]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>資料來源與公式手札</span>
            </button>
          </div>
        </div>

        {/* 若空品資料延遲、逾時或降級，顯示高齡友善一句話提醒橫幅 */}
        <div className="mb-3 empty:hidden">
          <DataFreshnessBadge
            source="air"
            dataMode={activeDataIndex.dataMode}
            fetchedAt={activeDataIndex.fetchedAt}
            sourceUpdatedAt={activeDataIndex.sourceUpdatedAt}
            legacyUpdatedAt={activeDataIndex.lastUpdated}
            isFallback={isAirFallback}
            variant="banner"
            testId="air-freshness-alert-banner"
          />
        </div>

        {sharedSlotsNotFound.length > 0 ? (
          <p
            role="status"
            data-testid="shared-slot-not-found"
            className="mb-3 rounded-xl border border-[#D69B46] bg-[#FEF3DF] px-3.5 py-2.5 text-left text-[0.9375rem] leading-relaxed text-[#663E0B] castle:border-[#E0A338]/75 castle:bg-[#332212] castle:text-[#FDE68A] wuxia:rounded-[3px] wuxia:border-[#C28E56] wuxia:bg-[#F7EFE2] wuxia:text-[#5E3A12] xianxia:border-[#E0B354]/75 xianxia:bg-[#2C2415] xianxia:text-[#FDE68A]"
          >
            <strong className="font-bold">分享的時段沒有資料：</strong>
            {sharedSlotsNotFound
              .map((slot) => `${slot.date.replace(/-/g, '/')} ${slot.hour}:00`)
              .join('、')}
            。目前改看 {timeA.date.replace(/-/g, '/')} {timeA.hour}:00。
          </p>
        ) : null}

        {/* Lamp-Lit / Moonlight / Storybook / Wuxia / Xianxia Heading Band */}
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[#5B4330]/60 pb-3.5 castle:border-[#41335A] storybook:border-[#B8C8CF] wuxia:border-[#CFC5B3] xianxia:border-[#D8B872]/35">
          <div className="max-w-4xl">
            <h1 className="font-serif text-xl font-bold tracking-tight text-[#FAF0DD] sm:text-2xl [text-wrap:balance] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] castle:text-[#F4E6CA] storybook:text-[#3D2E25] storybook:drop-shadow-none wuxia:text-[#1F2426] wuxia:drop-shadow-none xianxia:text-[#EFF6F6]">
              {activeTab === 'home'
                ? isCastle
                  ? '今日空氣魔導手札 · 3 秒看懂呼吸體感'
                  : isStorybook
                    ? '今日空氣繪本手札 · 3 秒看懂呼吸體感'
                    : isWuxia
                      ? '今日空氣江湖畫卷 · 3 秒看懂呼吸體感'
                      : isXianxia
                        ? '今日空氣仙俠玉簡 · 3 秒看懂呼吸體感'
                        : '今日空氣手札 · 3 秒看懂呼吸體感'
                : activeTab === 'params'
                  ? '專業化學參數與污染成因偵探'
                  : '首長任期空品比較與環團事件編年史'}
            </h1>
            <p className="mt-1 text-sm leading-relaxed tracking-[0.02em] text-[#D5C3AA] sm:text-[0.9375rem] castle:text-[#BEB2D1] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              {activeTab === 'home'
                ? '直接看分數、吸菸支數與紅綠燈，出門前 3 秒決定行動。'
                : activeTab === 'params'
                  ? '7 項監測指標與雙時空拉簾，點縣市即看排放清冊與上風處電廠。'
                  : isSeedAggregate(TERMS_AGGREGATE)
                    ? '2014 年起跨屆對照歷年空品與環團發聲；歷年數字目前為示範資料。'
                    : '2014 年起跨屆對照歷年空品與環團發聲。'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm text-[#D5C3AA] castle:text-[#BEB2D1] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            {activeTab === 'terms' ? (
              <>
                <span>
                  資料回溯起點：
                  <strong className="ml-1 font-mono text-sm font-semibold text-[#F8D07E] tabular-nums castle:text-[#E8C984] storybook:text-[#355E47] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]">
                    2014/12/25
                  </strong>
                </span>
                <span aria-hidden="true" className="text-[#8E7358] castle:text-[#6A5A86] storybook:text-[#96A6AD] wuxia:text-[#8D989C] xianxia:text-[#476E7D]">
                  ·
                </span>
                <span>
                  比較任期：
                  <span className="font-mono text-[#FAF0DD] tabular-nums castle:text-[#F0E8D8] storybook:font-semibold storybook:text-[#3D2E25] wuxia:font-semibold wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                    {termA} vs {termB}
                  </span>
                </span>
              </>
            ) : activeTab === 'params' ? (
              <>
                <span>
                  全臺平均 {activeMetricCfg.shortLabel}：
                  <strong className="ml-1 font-mono text-sm font-semibold text-[#F8D07E] tabular-nums castle:text-[#E8C984] storybook:text-[#355E47] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]">
                    {formatPollutantValue(metric, rankingSummary.avg)}
                  </strong>{' '}
                  {activeMetricCfg.unit}
                </span>
                <span aria-hidden="true" className="text-[#8E7358] castle:text-[#6A5A86] storybook:text-[#96A6AD] wuxia:text-[#8D989C] xianxia:text-[#476E7D]">
                  ·
                </span>
                <span>
                  觀測基準：
                  <span className="font-mono text-[#FAF0DD] tabular-nums castle:text-[#F0E8D8] storybook:font-semibold storybook:text-[#3D2E25] wuxia:font-semibold wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                    {timeA.date.replace(/-/g, '/')} {timeA.hour}:00
                  </span>
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span>目前檢視縣市：</span>
                <strong className="wuxia-chop-seal font-serif text-sm text-[#F8D07E] castle:text-[#E8C984] storybook:text-[#355E47] wuxia:px-2 wuxia:py-0.5 xianxia:text-[#F2C96B]">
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
            focusedCounty={focusedCounty}
            selectedCounty={focusedCounty ?? lastViewedCounty}
            hoveredCounty={hoveredCounty}
            timeA={timeA}
            timeB={timeB}
            availableDates={activeDataIndex.availableDates}
            availableYears={activeDataIndex.availableYears}
            loadingYear={loadingYear}
            onLoadYear={handleLoadYear}
            bookmarks={activeDataIndex.bookmarks}
            snapshotA={snapshotA}
            snapshotB={snapshotB}
            airForecast={airForecast}
            isToday={isObservationToday}
            isSeedMode={isSeedMode}
            onChangeCitizenMode={setCitizenMode}
            onChangeActivityKey={setActivityKey}
            onSelectCounty={handleSelectCounty}
            onPickCounty={handlePickCounty}
            onResetFocus={handleResetFocus}
            onHoverCounty={setHoveredCounty}
            onChangeTimeA={handleUserChangeTimeA}
            onChangeTimeB={handleUserChangeTimeB}
            onToggleSpirits={() => toggleLayer('spirits')}
            onOpenSourcesModal={() => setSourcesModalOpen(true)}
            onInspectExpert={handleInspectExpertFromHome}
          />
        ) : (
          /* =====================================================================
              TAB 2 (專業參數與成因偵探) & TAB 3 (首長任期空品比較)
          ===================================================================== */
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[316px_minmax(0,1fr)]">
            {/* LEFT ARCHIVAL INDEX CARD CONTROL COLUMN */}
            <aside aria-label="地圖圖層與篩選控制面板" className="space-y-4">
              {activeTab === 'terms' ? (
                <section className="desk-cardstock rounded-xl p-4">
                  <div className="mb-2.5 flex items-center gap-1.5">
                    <Bookmark className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]" aria-hidden="true" />
                    <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                      精選任期比較書籤
                    </h2>
                  </div>
                  <div className="space-y-2">
                    {[
                      {
                        title: '近兩屆秋冬空污季比較',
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
                        className="w-full rounded-lg border border-[#D8C8AE] bg-[#FFFBF2]/90 px-3 py-2.5 text-left transition-colors hover:border-[#B68438] hover:bg-[#F7EFE0] castle:border-[#4A3C63] castle:bg-[#191426] castle:hover:border-[#C9A66B] castle:hover:bg-[#231B36] xianxia:border-[#2E5466] xianxia:bg-[#122634] xianxia:hover:border-[#D8B872] xianxia:hover:bg-[#1B3A4B]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                            {preset.title}
                          </span>
                          <span className="font-mono text-[0.8125rem] font-semibold text-[#8C5A21] whitespace-nowrap shrink-0 castle:text-[#E8C984] xianxia:text-[#F2C96B]">
                            {POLLUTANT_CONFIGS[preset.m].shortLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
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
                      <Bookmark className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]" aria-hidden="true" />
                      <h2 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                        精選事件對比書籤
                      </h2>
                    </div>
                    <div className="space-y-2">
                      {activeDataIndex.bookmarks.map((bm) => (
                        <button
                          key={bm.id}
                          type="button"
                          onClick={() => handleApplyBookmark(bm)}
                          className="w-full rounded-lg border border-[#D8C8AE] bg-[#FFFBF2]/90 px-3 py-2.5 text-left transition-colors hover:border-[#B68438] hover:bg-[#F7EFE0] castle:border-[#4A3C63] castle:bg-[#191426] castle:hover:border-[#C9A66B] castle:hover:bg-[#231B36] xianxia:border-[#2E5466] xianxia:bg-[#122634] xianxia:hover:border-[#D8B872] xianxia:hover:bg-[#1B3A4B]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                              {bm.title}
                            </span>
                            <span className="font-mono text-[0.8125rem] font-semibold text-[#8C5A21] whitespace-nowrap shrink-0 castle:text-[#E8C984] xianxia:text-[#F2C96B]">
                              {POLLUTANT_CONFIGS[bm.recommendedMetric].shortLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                            {bm.subtitle}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Tab 2: 7-Pollutant Metric Selector */}
                  <section className="desk-cardstock rounded-xl p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <h2 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                        污染指標切換
                      </h2>
                      <span className="font-mono text-[0.8125rem] text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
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
                            className={`rounded-lg px-2 py-2 font-mono text-[0.8125rem] font-medium transition-colors whitespace-nowrap shrink-0 wuxia:rounded-[3px] ${
                              active
                                ? 'wuxia-ink-active bg-[#352418] text-[#FCEAC6] shadow-xs castle:border castle:border-[#C9A66B]/60 castle:bg-[#3A2857] castle:text-[#F2D591] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                                : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#C5B8D4] castle:hover:bg-[#251D38] wuxia:border-[#6E7470]/65 wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#122634] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4B]'
                            }`}
                          >
                            {p.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#6D5C4B] castle:text-[#A89BB8] wuxia:text-[#3A4347] xianxia:text-[#B9D3D6]">
                      {activeMetricCfg.description}
                    </p>
                  </section>
                </>
              )}

              {/* Regional Focus (All Taiwan -> 6 Air Quality Zones + Islands) */}
              <section className="desk-cardstock rounded-xl p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    空品區聚焦
                  </h2>
                  {zone !== 'all' || focusedCounty ? (
                    <button
                      type="button"
                      onClick={() => {
                        setZone('all');
                        setFocusedCounty(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#9A3412] hover:underline whitespace-nowrap shrink-0 castle:text-[#E8C984] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]"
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
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 wuxia:rounded-[3px] ${
                          active
                            ? 'wuxia-ink-active bg-[#3B6253] text-[#FAF5E8] castle:border castle:border-[#5FD9A6]/50 castle:bg-[#1F4A3C] castle:text-[#E8FFF5] xianxia:border xianxia:border-[#47B89B]/80 xianxia:bg-[#184B47] xianxia:text-[#EFF6F6]'
                            : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#C5B8D4] castle:hover:bg-[#251D38] wuxia:border-[#6E7470]/65 wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#122634] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4B]'
                        }`}
                      >
                        {z.label}
                      </button>
                    );
                  })}
                </div>
                {focusedCounty ? (
                  <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[#332419] castle:text-[#E2D6EE] wuxia:text-[#1F2426] xianxia:text-[#CBE0E3]">
                    <span>目前聚焦單一縣市：</span>
                    <strong className="wuxia-chop-seal font-serif castle:text-[#F2D591] wuxia:px-2 wuxia:py-0.5 xianxia:text-[#F2C96B]">{focusedCounty}</strong>
                  </div>
                ) : null}
              </section>

              {/* Theme-Aware Decorative Layers + Dual Palette Toggle */}
              <section className="desk-cardstock rounded-xl p-4 space-y-4">
                <div>
                  <div className="mb-2.5 flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-[#8C5E22] castle:text-[#E5C17A] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]" aria-hidden="true" />
                      <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        {isCastle
                          ? '惡靈風古堡與靈體圖層'
                          : isStorybook
                            ? '繪本風景與精靈圖層'
                            : isWuxia
                              ? '水墨山水與江湖意象圖層'
                              : isXianxia
                                ? '仙俠浮山與靈脈仙靈圖層'
                                : '立體紙雕與光軌圖層'}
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
                                ? 'border border-[#B3833A] bg-[#B3833A]/15 text-[#4A3114] castle:border-[#C9A66B]/75 castle:bg-[#3A2857]/80 castle:text-[#F2D591] wuxia:border-[#4D7A6E] wuxia:bg-[#E7F0EC] wuxia:text-[#1F2426] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                                : 'border border-[#D5C5AA] bg-[#FFFBF2] text-[#7D6C5A] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#9689A8] castle:hover:bg-[#251D38] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#4A5357] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#122634] xianxia:text-[#9FBBC0] xianxia:hover:bg-[#1B3A4B]'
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
                            : isXianxia
                              ? (layers.spirits ?? true)
                                ? 'border border-[#47B89B]/80 bg-[#184B47] text-[#EFF6F6]'
                                : 'border border-[#2E5466] bg-[#122634] text-[#9FBBC0] hover:bg-[#1B3A4B]'
                              : isWuxia
                                ? (layers.spirits ?? true)
                                  ? 'border border-[#B83B2E] bg-[#F7E8E5] text-[#8E2A20]'
                                  : 'border border-[#CFC5B3] bg-[#FAF6EE] text-[#4A5357] hover:bg-[#EFE8D9]'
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
                          {isCastle
                            ? '（好空氣幽靈 / 空污惡靈）'
                            : isStorybook
                              ? '（雲朵精靈 / 提燈霧怪）'
                              : isWuxia
                                ? '（竹笠飛燕 / 毒瘴墨印）'
                                : isXianxia
                                  ? '（御劍白鶴 / 暗紫劫雲）'
                                  : '（紙鶴清新 / 霧霾警戒）'}
                        </span>
                      </button>
                    </div>
                  </div>

                <div className="border-t border-[#DFD1B8] pt-3.5 castle:border-[#3D3152] wuxia:border-[#CFC5B3] xianxia:border-[#2A4C5E]">
                  <div className="mb-2 flex items-center gap-1.5">
                    <Palette className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]" aria-hidden="true" />
                    <h2 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                      {isCastle
                        ? '雙色階魔瘴切換'
                        : isWuxia
                          ? '雙色階墨韻切換'
                          : isXianxia
                            ? '雙色階靈韻切換'
                            : '雙色階紙材切換'}
                    </h2>
                  </div>
                  <div
                    className="grid grid-cols-2 gap-1 rounded-lg bg-[#E6DAC4] p-1 castle:border castle:border-[#4A3C63] castle:bg-[#141020] wuxia:border wuxia:border-[#CFC5B3] wuxia:bg-[#E9E1D2] xianxia:border xianxia:border-[#2E5466] xianxia:bg-[#0D1A24]"
                    role="group"
                    aria-label="切換色階風格"
                  >
                    <button
                      type="button"
                      onClick={() => handleChangePalette('watercolor')}
                      aria-pressed={palette === 'watercolor'}
                      data-testid="palette-btn-watercolor"
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        palette === 'watercolor'
                          ? 'bg-[#FFFBF2] text-[#332419] shadow-xs castle:bg-[#3A2857] castle:text-[#F2D591] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                          : 'text-[#6D5C4B] hover:text-[#332419] castle:text-[#A89BB8] castle:hover:text-[#F5EFE2] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                      }`}
                    >
                      {themeSpec.paletteLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangePalette('official')}
                      aria-pressed={palette === 'official'}
                      data-testid="palette-btn-official"
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        palette === 'official'
                          ? 'bg-[#FFFBF2] text-[#332419] shadow-xs castle:bg-[#3A2857] castle:text-[#F2D591] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                          : 'text-[#6D5C4B] hover:text-[#332419] castle:text-[#A89BB8] castle:hover:text-[#F5EFE2] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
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
                      className="inline-flex flex-wrap gap-0.5 rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] wuxia:rounded-[4px] wuxia:border-[#2A3033]/70 wuxia:bg-[#E4DCCB] xianxia:border-[#2E5466] xianxia:bg-[#0D1A24]"
                      role="group"
                      aria-label="切換任期空品比較、歷年趨勢與環團事件編年史"
                      data-testid="terms-subview-switch"
                    >
                      <button
                        type="button"
                        onClick={() => setTermsSubView('duel')}
                        aria-pressed={termsSubView === 'duel'}
                        data-testid="terms-subview-duel"
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 wuxia:rounded-[3px] ${
                          termsSubView === 'duel'
                            ? 'wuxia-ink-active border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                            : 'border-transparent text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] wuxia:text-[#2F373A] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                        }`}
                      >
                        <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>任期空品比較</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTermsSubView('trends')}
                        aria-pressed={termsSubView === 'trends'}
                        data-testid="terms-subview-trends"
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 wuxia:rounded-[3px] ${
                          termsSubView === 'trends'
                            ? 'wuxia-ink-active border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                            : 'border-transparent text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] wuxia:text-[#2F373A] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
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
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 wuxia:rounded-[3px] ${
                          termsSubView === 'chronicle'
                            ? 'wuxia-ink-active border-transparent bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                            : 'border-transparent text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] wuxia:text-[#2F373A] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                        }`}
                      >
                        <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>環團發聲與空品編年史</span>
                      </button>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs text-[#6D5C4B] castle:text-[#BEB2D1] wuxia:text-[#3A4347] xianxia:text-[#B9D3D6]">
                      <span>目前連動縣市：</span>
                      <strong className="wuxia-chop-seal font-serif text-[#332419] castle:text-[#F2D591] wuxia:px-2 wuxia:py-0.5 xianxia:text-[#F2C96B]">
                        {focusedCounty ?? '高雄市'}
                      </strong>
                    </span>
                  </div>

                  {termsSubView === 'duel' ? (
                    <MayoralTermDuel
                      termA={termA}
                      termB={termB}
                      dataIndex={activeDataIndex}
                      onViewToday={() => handleChangeTab('home')}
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
                      dataIndex={activeDataIndex}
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
                      className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] wuxia:rounded-[4px] wuxia:border-[#2A3033]/70 wuxia:bg-[#E4DCCB] xianxia:border-[#2E5466] xianxia:bg-[#0D1A24]"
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
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap wuxia:rounded-[3px] ${
                              active
                                ? 'wuxia-ink-active bg-[#352418] text-[#FCEAC6] shadow-xs castle:bg-[#3A2857] castle:text-[#F2D591] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                                : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#A89BB8] castle:hover:text-[#F5EFE2] wuxia:text-[#2F373A] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <span className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                      點擊縣市平滑放大聚焦 · 按 Esc 或點空白海域返回全臺
                    </span>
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
                          onResetFocus={handleResetFocus}
                          onScrollToDetails={handleScrollToDetective}
                          labelOverlay={`${timeA.date.replace(/-/g, '/')} ${timeA.hour}:00`}
                        />

                        {/* Right Archival Almanac & Field Note Cards */}
                        <div className="space-y-4">
                          <div className="desk-cardstock rounded-xl p-4">
                            <div className="flex items-baseline justify-between gap-2 border-b border-[#DFD1B8] pb-2.5 castle:border-[#3D3152] xianxia:border-[#2A4C5E]">
                              <h3 className="font-serif text-sm font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                                即時濃度高低縣市排行
                              </h3>
                              <span className="font-mono text-xs text-[#6D5C4B] castle:text-[#A89BB8] xianxia:text-[#B9D3D6]">
                                {activeMetricCfg.shortLabel} ({activeMetricCfg.unit})
                              </span>
                            </div>

                            <div className="mt-3 space-y-3">
                              <div>
                                <div className="mb-1.5 text-xs font-medium text-[#9A3412] castle:text-[#FF8A96] xianxia:text-[#FFAE99]">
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
                                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-[#ECE1CE] transition-colors castle:hover:bg-[#251D38] xianxia:hover:bg-[#1B3A4B]"
                                      >
                                        <span className="wuxia-kai-font flex items-center gap-2 font-medium text-[#332419] castle:text-[#F5EFE2] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                                          <span
                                            className="h-3 w-3 rounded-xs border border-[#332419]/30 castle:border-[#D9C7A3]/40 xianxia:border-[#D8B872]/55"
                                            style={{ backgroundColor: swatch }}
                                            aria-hidden="true"
                                          />
                                          {item.name}
                                        </span>
                                        <span className="font-mono text-[#332419] tabular-nums castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                                          <strong>{formatPollutantValue(metric, item.value)}</strong>{' '}
                                          <span className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#A89BB8] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                                            {level?.shortName}
                                          </span>
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="border-t border-[#DFD1B8] pt-3 castle:border-[#3D3152] wuxia:border-[#6E7470]/50 xianxia:border-[#2A4C5E]">
                                <div className="mb-1.5 text-sm font-medium text-[#2B6649] castle:text-[#5FD9A6] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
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
                                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm hover:bg-[#ECE1CE] transition-colors castle:hover:bg-[#251D38] wuxia:rounded-[3px] wuxia:hover:bg-[#EAE2D3] xianxia:hover:bg-[#1B3A4B]"
                                      >
                                        <span className="wuxia-kai-font flex items-center gap-2 font-medium text-[#332419] castle:text-[#F5EFE2] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                                          <span
                                            className="h-3 w-3 rounded-xs border border-[#332419]/30 castle:border-[#D9C7A3]/40 xianxia:border-[#D8B872]/55"
                                            style={{ backgroundColor: swatch }}
                                            aria-hidden="true"
                                          />
                                          {item.name}
                                        </span>
                                        <span className="font-mono text-[#332419] tabular-nums castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                                          <strong>{formatPollutantValue(metric, item.value)}</strong>{' '}
                                          <span className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#A89BB8] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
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

                          <div className="desk-cardstock rounded-xl p-4 text-left text-sm leading-relaxed tracking-[0.02em] text-[#5C4C3D] castle:text-[#C5B8D4] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                            <div className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                              {isCastle
                                ? '古堡風場與靈體導讀'
                                : isStorybook
                                  ? '童話繪本風場與精靈導讀'
                                  : isWuxia
                                    ? '水墨山水風場與江湖意象導讀'
                                    : isXianxia
                                      ? '仙俠浮山靈脈與仙靈導讀'
                                      : '立體紙雕地形與風場導讀'}
                            </div>
                            <p className="mt-1">
                              東北季風受中央山脈阻擋，中南部背風側易累積微粒；點縣市看完整溯源。
                            </p>
                            <ExpandableNote
                              className="mt-2"
                              expandLabel="展開風場地形說明"
                              collapseLabel="收合風場地形說明"
                            >
                              {isCastle
                                ? '東北季風南下時，幽魂靈風掠過山脊，空氣清新的東臺灣召喚友善小幽靈，背風側累積空污時出現惡靈與高負載魔爐紫紅煙塵。點擊縣市即可展開下方污染成因偵探面板。'
                                : isStorybook
                                  ? '季風越過鼠尾草綠的中央山脈丘陵時，清新區有小雲朵精靈吹拂星屑，背風側微粒累積時霧氣小怪會提著橘紅小燈籠提醒留意防護。點擊縣市即可展開下方偵探面板。'
                                  : isWuxia
                                    ? '飛白墨跡隨東北季風越過青綠山脊，清新之地可見竹笠飛燕輕掠，背風處若微粒聚積則現濃墨毒瘴與朱砂火爐警示。點擊縣市即可展開下方污染成因偵探面板。'
                                    : isXianxia
                                      ? '青金御劍靈脈隨東北季風掠過碧玉浮空仙山，靈氣清朗之處可見白鶴御劍盤旋，背風側微粒聚積時化為暗紫劫雲與青銅煉丹爐赤金靈符警示。點擊縣市即可展開下方污染成因偵探面板。'
                                      : '東北季風南下時，金色風軌受折紙中央山脈阻擋，於中南部背風側形成緩速渦旋與微粒累積。高運轉率火力電廠同步點亮暖黃微光，點擊縣市即可展開下方偵探面板。'}
                            </ExpandableNote>
                          </div>
                        </div>
                      </div>

                      <TimeControlBar
                        label="單時探索時間軸"
                        slot={timeA}
                        availableDates={activeDataIndex.availableDates}
                        availableYears={activeDataIndex.availableYears}
                        loadingYear={loadingYear}
                        onLoadYear={handleLoadYear}
                        onChangeSlot={(next) => {
                          setIsPlaying(false);
                          handleUserChangeTimeA(next);
                        }}
                        isPlaying={isPlaying}
                        onTogglePlay={() => setIsPlaying((p) => !p)}
                        onStep={handleStepHour}
                      />
                    </div>
                  ) : paramsSubMode === 'split' ? (
                    <div
                      className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0"
                      data-testid="split-comparison-stage"
                    >
                      <div className="min-w-0 space-y-2.5">
                        <TimeControlBar
                          label="地圖 A"
                          slot={timeA}
                          availableDates={activeDataIndex.availableDates}
                          availableYears={activeDataIndex.availableYears}
                          loadingYear={loadingYear}
                          onLoadYear={handleLoadYear}
                          onChangeSlot={handleUserChangeTimeA}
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
                          onResetFocus={handleResetFocus}
                          onScrollToDetails={handleScrollToDetective}
                          compact
                          labelOverlay={`A · ${timeA.date.replace(/-/g, '/')} ${timeA.hour}:00`}
                        />
                      </div>

                      <div className="min-w-0 space-y-2.5">
                        <TimeControlBar
                          label="地圖 B"
                          slot={timeB}
                          availableDates={activeDataIndex.availableDates}
                          availableYears={activeDataIndex.availableYears}
                          loadingYear={loadingYear}
                          onLoadYear={handleLoadYear}
                          onChangeSlot={handleUserChangeTimeB}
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
                          onResetFocus={handleResetFocus}
                          onScrollToDetails={handleScrollToDetective}
                          compact
                          labelOverlay={`B · ${timeB.date.replace(/-/g, '/')} ${timeB.hour}:00`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="min-w-0 max-w-full space-y-4">
                      <div
                        data-testid="params-swipe-time-grid"
                        className="grid min-w-0 max-w-full grid-cols-1 gap-3 overflow-hidden md:grid-cols-2 [&>*]:min-w-0"
                      >
                        <TimeControlBar
                          label="左側拉簾 A"
                          slot={timeA}
                          availableDates={activeDataIndex.availableDates}
                          availableYears={activeDataIndex.availableYears}
                          loadingYear={loadingYear}
                          onLoadYear={handleLoadYear}
                          onChangeSlot={handleUserChangeTimeA}
                          compact
                        />
                        <TimeControlBar
                          label="右側拉簾 B"
                          slot={timeB}
                          availableDates={activeDataIndex.availableDates}
                          availableYears={activeDataIndex.availableYears}
                          loadingYear={loadingYear}
                          onLoadYear={handleLoadYear}
                          onChangeSlot={handleUserChangeTimeB}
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
                        onResetFocus={handleResetFocus}
                        onScrollToDetails={handleScrollToDetective}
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
                      airForecast={airForecast}
                      cemsResult={
                        isObservationToday &&
                        cemsEntry?.date === todayDate &&
                        cemsEntry?.key === activeCemsKey
                          ? cemsEntry.result
                          : null
                      }
                      isToday={isObservationToday}
                      isSeedMode={isSeedMode}
                      onClose={() => setFocusedCounty(null)}
                    />
                  ) : null}
                </>
              )}

              {/* Dual-Palette Legend Index Card (shown for map views; hidden on chronicle timeline) */}
              {activeTab === 'terms' && termsSubView === 'chronicle' ? null : (
                <LegendBar
                  isSeedData={activeTab === 'terms' && isSeedAggregate(TERMS_AGGREGATE)}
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
      <footer className="relative z-10 mt-10 border-t border-[#4B3727]/80 bg-[#1E150F]/85 castle:border-[#493B61]/85 castle:bg-[#0D0A16]/92 storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8]/92 wuxia:border-[#2A3033]/55 wuxia:bg-[#EFE8DA]/95 xianxia:border-[#D8B872]/35 xianxia:bg-[#0C1923]/94">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm text-[#BBA78E] sm:px-6 castle:text-[#A89BB8] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
          <span>
            {isCastle
              ? '島嶼氣息 · 惡靈風暗黑古堡 × 臺灣空品立體書'
              : isStorybook
                ? '島嶼氣息 · 童話繪本水粉插畫 × 臺灣空品圖誌'
                : isWuxia
                  ? '島嶼氣息 · 水墨江湖青綠山水 × 臺灣空品畫卷'
                  : isXianxia
                    ? '島嶼氣息 · 仙俠御劍青黛雲海 × 臺灣空品玉簡'
                    : '島嶼氣息 · 臺灣空品立體紙雕與時空比對'}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span>
              資料更新基準{' '}
              <span className="font-mono tabular-nums text-[#E8D7BE] castle:text-[#F0E8D8] storybook:font-semibold storybook:text-[#3D2E25] wuxia:font-semibold wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                {activeDataIndex.lastUpdated.slice(0, 16).replace('T', ' ')}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#6E5944] castle:text-[#5B4D75] storybook:text-[#A3917F] wuxia:text-[#8D989C] xianxia:text-[#476E7D]">
              ·
            </span>
            <button
              type="button"
              onClick={() => setSourcesModalOpen(true)}
              className="inline-flex items-center gap-1 font-medium text-[#F4CF82] hover:text-white hover:underline castle:text-[#E8C984] storybook:font-semibold storybook:text-[#355E47] storybook:hover:text-[#234331] wuxia:font-semibold wuxia:text-[#B83B2E] wuxia:hover:text-[#8E2A20] xianxia:text-[#F2C96B] xianxia:hover:text-[#EFF6F6]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>資料來源與公式手札</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Tier 3 Transparent Data Sources & Formula Modal */}
      <DataSourcesModal
        open={sourcesModalOpen}
        onClose={() => setSourcesModalOpen(false)}
        worldTheme={worldTheme}
        dataMode={activeDataIndex.dataMode}
        lastUpdated={activeDataIndex.lastUpdated}
        sourceUpdatedAt={activeDataIndex.sourceUpdatedAt}
        fetchedAt={activeDataIndex.fetchedAt}
        isFallback={isAirFallback}
      />
    </div>
  );
}
