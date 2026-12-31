'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BarChart3,
  Check,
  GitCompareArrows,
  Info,
  Layers,
  ScrollText,
  Share2,
  Wind,
  Zap,
} from 'lucide-react';
import ChronicleHeader from '@/components/ChronicleHeader';
import VolumeSubTabs from '@/components/VolumeSubTabs';
import PowerTaiwanMap from '@/components/PowerTaiwanMap';
import DuckCurveChart from '@/components/DuckCurveChart';
import PowerTransitionPanel from '@/components/PowerTransitionPanel';
import PowerChroniclePanel from '@/components/PowerChroniclePanel';
import PowerHistoryPanel, {
  type PowerHistoryFreshnessInfo,
  type PowerHistoryPanelState,
} from '@/components/PowerHistoryPanel';
import ExpandableNote from '@/components/ExpandableNote';
import DataFreshnessBadge from '@/components/DataFreshnessBadge';
import { WuxiaScrollBackdrop } from '@/components/WuxiaIllustrations';
import { useWorldTheme } from '@/hooks/useWorldTheme';
import {
  cleanBrowserUrlQuery,
  hasPowerShareParams,
  parsePowerShareParams,
  POWER_SESSION_STATE_KEY,
  readSessionState,
  writeSessionState,
} from '@/lib/preferences';
import {
  buildAirCountyTrendHref,
  buildPowerShareUrl,
  decodePowerShareToken,
  extractShareTokenFromHash,
} from '@/lib/shareCodec';
import {
  describeObservationStatus,
  fetchPowerDaily,
  fetchPowerHistoryMix,
  fetchPowerLiveWithStatus,
  POWER_DAILY_20261201,
  POWER_HISTORY_MIX,
  POWER_LIVE_DATA,
} from '@/lib/dataset';
import {
  buildEnergySlicesFromHour,
  generatePlainLanguageGridInsight,
  getCountyRenewablesForYear,
  getFacilityBaselineMW,
  getFacilityDynamicState,
  buildDailyFromLive,
  describeReserveBadge,
  POWER_ENERGY_META,
  type PowerDailyFile,
  type PowerEnergyCategory,
  type PowerFacility,
  type PowerHistoryMixFile,
  type PowerLiveFile,
  type PowerSubTab,
} from '@/lib/power';

const SUB_TABS: Array<{
  id: PowerSubTab;
  label: string;
  icon: typeof Zap;
}> = [
  {
    id: 'live',
    label: '即時電力手札與鴨子曲線',
    icon: Zap,
  },
  {
    id: 'transition',
    label: '能源轉型雙時空對比',
    icon: GitCompareArrows,
  },
  {
    id: 'chronicle',
    label: '機組除役與新商轉編年史',
    icon: ScrollText,
  },
  {
    id: 'history',
    label: '歷史出力分析',
    icon: BarChart3,
  },
];

const FACILITY_LAYER_FILTERS: PowerEnergyCategory[] = [
  'wind',
  'solar',
  'gas',
  'coal',
  'hydro_pumped',
  'storage',
  'nuclear',
];

interface PowerSessionState {
  activeTab: PowerSubTab;
  selectedHour: string;
  yearA: number;
  yearB: number;
  selectedCounty: string;
  selectedFacilityId: string | null;
  historyState?: PowerHistoryPanelState;
}

const DEFAULT_HISTORY_STATE: PowerHistoryPanelState = {
  plants: ['__all__'],
  range: '30d',
  displayMode: 'stack_fuel',
  resolution: 'auto',
};

const DEFAULT_POWER_SHARE = {
  tab: 'live' as PowerSubTab,
  hour: '13',
  yearA: 2014,
  yearB: 2026,
  county: '彰化縣',
  historyPlants: DEFAULT_HISTORY_STATE.plants,
  historyRange: DEFAULT_HISTORY_STATE.range,
  historyDisplay: DEFAULT_HISTORY_STATE.displayMode,
  historyResolution: DEFAULT_HISTORY_STATE.resolution,
};

/** 沒有燈號時的中性樣式，避免看起來像台電的綠、黃、橘、紅燈 */
const RESERVE_NEUTRAL_BADGE_CLASS =
  'border-[#8E7B65] border-dashed bg-[#F3EDE0] text-[#4A3B2C] castle:border-[#8E7FA8] castle:bg-[#282138] castle:text-[#D5CBE4] storybook:border-[#A3917F] storybook:bg-[#EFE9DD] storybook:text-[#4A3B31] wuxia:border-[#7C878B] wuxia:bg-[#ECE6DA] wuxia:text-[#3A4347] xianxia:border-[#8FB3BC] xianxia:bg-[#1B3444] xianxia:text-[#D8EAEB]';

export default function PowerAtlas() {
  const {
    rootRef,
    worldTheme,
    isCastle,
    isStorybook,
    isWuxia,
    isXianxia,
    handleChangeWorldTheme,
  } = useWorldTheme({
    cleanLegacyQueryOnMount: false,
  });

  const [activeTab, setActiveTab] = useState<PowerSubTab>(DEFAULT_POWER_SHARE.tab);
  const [selectedHour, setSelectedHour] = useState<string>(DEFAULT_POWER_SHARE.hour);
  const [isPlaying24h, setIsPlaying24h] = useState(false);
  const [yearA, setYearA] = useState<number>(DEFAULT_POWER_SHARE.yearA);
  const [yearB, setYearB] = useState<number>(DEFAULT_POWER_SHARE.yearB);
  const [historyState, setHistoryState] = useState<PowerHistoryPanelState>(DEFAULT_HISTORY_STATE);
  const [historyResetKey, setHistoryResetKey] = useState(0);
  const [historyFreshness, setHistoryFreshness] = useState<PowerHistoryFreshnessInfo | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [lastShareUrl, setLastShareUrl] = useState('');

  // 靜態預聚合資料（預設先呈現內建示範資料，並自動嘗試從 NEXT_PUBLIC_DATA_BASE_URL 同步）
  const [liveData, setLiveData] = useState<PowerLiveFile>(POWER_LIVE_DATA);
  const [isPowerFallback, setIsPowerFallback] = useState<boolean>(false);
  const [dailyData, setDailyData] = useState<PowerDailyFile>(POWER_DAILY_20261201);
  const [historyData, setHistoryData] = useState<PowerHistoryMixFile>(POWER_HISTORY_MIX);

  // 地圖互動狀態
  const [showRenewableChoropleth, setShowRenewableChoropleth] = useState(false);
  const [activeCategories, setActiveCategories] = useState<Set<PowerEnergyCategory>>(
    () => new Set(FACILITY_LAYER_FILTERS)
  );
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>('ch-offshore');
  const [hoveredFacilityId, setHoveredFacilityId] = useState<string | null>(null);
  const [selectedCounty, setSelectedCounty] = useState<string>(DEFAULT_POWER_SHARE.county);
  const [hoveredCounty, setHoveredCounty] = useState<string | null>(null);

  const hasHydratedRef = useRef(false);
  const hasInitialHourParamRef = useRef(false);

  // 掛載時優先解析純前端 #v= 分享碼（並向下相容舊版 querystring），還原後立即整理回乾淨 /power
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hashToken = extractShareTokenFromHash(window.location.hash);
    const decodedHash = hashToken ? decodePowerShareToken(hashToken, DEFAULT_POWER_SHARE) : null;

    const params = new URLSearchParams(window.location.search);
    const hasIncomingQuery = hasPowerShareParams(params);
    hasInitialHourParamRef.current = decodedHash ? decodedHash.hasHourParam : params.has('hour');

    const parsedShare =
      decodedHash ??
      (hasIncomingQuery ? parsePowerShareParams(params, DEFAULT_POWER_SHARE) : null);
    const savedSession = !parsedShare
      ? readSessionState<PowerSessionState>(POWER_SESSION_STATE_KEY)
      : null;

    const shouldCleanUrl = Boolean(window.location.search || window.location.hash);

    const rafId = window.requestAnimationFrame(() => {
      if (parsedShare) {
        setActiveTab(parsedShare.tab);
        setSelectedHour(parsedShare.hour);
        setYearA(parsedShare.yearA);
        setYearB(parsedShare.yearB);
        if (parsedShare.county) setSelectedCounty(parsedShare.county);
        if (parsedShare.tab === 'history') {
          setHistoryState({
            plants: parsedShare.historyPlants ?? DEFAULT_HISTORY_STATE.plants,
            range: parsedShare.historyRange ?? DEFAULT_HISTORY_STATE.range,
            startDate: parsedShare.historyStart,
            endDate: parsedShare.historyEnd,
            displayMode: parsedShare.historyDisplay ?? DEFAULT_HISTORY_STATE.displayMode,
            resolution: parsedShare.historyResolution ?? DEFAULT_HISTORY_STATE.resolution,
          });
          setHistoryResetKey((k) => k + 1);
          setHistoryFreshness(null);
        }
      } else if (savedSession) {
        if (savedSession.activeTab) setActiveTab(savedSession.activeTab);
        if (savedSession.selectedHour) setSelectedHour(savedSession.selectedHour);
        if (typeof savedSession.yearA === 'number') setYearA(savedSession.yearA);
        if (typeof savedSession.yearB === 'number') setYearB(savedSession.yearB);
        if (savedSession.selectedCounty) setSelectedCounty(savedSession.selectedCounty);
        if (savedSession.selectedFacilityId !== undefined) {
          setSelectedFacilityId(savedSession.selectedFacilityId);
        }
        if (savedSession.historyState) {
          setHistoryState(savedSession.historyState);
        }
      }
      if (shouldCleanUrl) {
        cleanBrowserUrlQuery(window);
      }
      hasHydratedRef.current = true;
      setHasHydrated(true);
    });

    const handleHashChange = () => {
      const nextToken = extractShareTokenFromHash(window.location.hash);
      if (nextToken) {
        const decoded = decodePowerShareToken(nextToken, DEFAULT_POWER_SHARE);
        if (decoded) {
          hasInitialHourParamRef.current = decoded.hasHourParam;
          setActiveTab(decoded.tab);
          setSelectedHour(decoded.hour);
          setYearA(decoded.yearA);
          setYearB(decoded.yearB);
          if (decoded.county) setSelectedCounty(decoded.county);
          if (decoded.tab === 'history') {
            setHistoryState({
              plants: decoded.historyPlants ?? DEFAULT_HISTORY_STATE.plants,
              range: decoded.historyRange ?? DEFAULT_HISTORY_STATE.range,
              startDate: decoded.historyStart,
              endDate: decoded.historyEnd,
              displayMode: decoded.historyDisplay ?? DEFAULT_HISTORY_STATE.displayMode,
              resolution: decoded.historyResolution ?? DEFAULT_HISTORY_STATE.resolution,
            });
            setHistoryResetKey((k) => k + 1);
            setHistoryFreshness(null);
          }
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

  // 掛載時以 { cache: 'no-store' } 重新抓取最新電力資料，避免瀏覽器舊快取
  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchPowerLiveWithStatus(), fetchPowerHistoryMix()])
      .then(async ([liveRes, history]) => {
        if (cancelled) return;
        const { data: live, isFallback } = liveRes;
        setIsPowerFallback(isFallback);
        setLiveData(live);
        setHistoryData(history);
        const targetDate = /^\d{4}-\d{2}-\d{2}/.test(live.lastUpdated)
          ? live.lastUpdated.slice(0, 10)
          : '2026-12-01';
        const fetchedDaily = await fetchPowerDaily(targetDate);
        if (cancelled) return;
        // 逐時檔讀不到時：即時資料只顯示最新一筆，示範模式才用示範日
        const daily =
          fetchedDaily ?? (live.dataMode === 'live' ? buildDailyFromLive(live) : POWER_DAILY_20261201);
        setDailyData(daily);
        if (live.dataMode === 'live' && daily.hours.length > 0 && !hasInitialHourParamRef.current) {
          const latestHour = daily.hours[daily.hours.length - 1]?.hour;
          if (latestHour) setSelectedHour(latestHour);
        }
      })
      .catch(() => {
        if (!cancelled) setIsPowerFallback(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 24 小時鴨子曲線輪播計時器
  useEffect(() => {
    if (!isPlaying24h) return;
    const timer = window.setInterval(() => {
      setSelectedHour((prev) => {
        // 即時資料當天只有已發生的時段，僅在有資料的時段間輪播
        const hours = dailyData.hours;
        const idx = hours.findIndex((h) => h.hour === prev);
        return hours[(idx + 1) % hours.length]?.hour ?? prev;
      });
    }, 1350);
    return () => window.clearInterval(timer);
  }, [isPlaying24h, dailyData.hours]);

  // 平時操作以 sessionStorage 保留探索進度，絕不改寫網址列 querystring
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    writeSessionState<PowerSessionState>(POWER_SESSION_STATE_KEY, {
      activeTab,
      selectedHour,
      yearA,
      yearB,
      selectedCounty,
      selectedFacilityId,
      historyState,
    });
  }, [activeTab, selectedHour, yearA, yearB, selectedCounty, selectedFacilityId, historyState]);

  const handleCopyShareUrl = useCallback(async () => {
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '/power';
    const fullUrl = buildPowerShareUrl(baseUrl, {
      tab: activeTab,
      hour: selectedHour,
      yearA,
      yearB,
      county: selectedCounty,
      ...(activeTab === 'history'
        ? {
            historyPlants: historyState.plants,
            historyRange: historyState.range,
            historyStart: historyState.startDate,
            historyEnd: historyState.endDate,
            historyDisplay: historyState.displayMode,
            historyResolution: historyState.resolution,
          }
        : {}),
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
  }, [activeTab, selectedHour, yearA, yearB, selectedCounty, historyState]);

  const isHistoryPendingFreshness = activeTab === 'history' && !historyFreshness;
  const badgeSource =
    activeTab === 'history' && historyFreshness
      ? {
          dataMode: historyFreshness.dataMode,
          fetchedAt: historyFreshness.fetchedAt,
          sourceUpdatedAt: historyFreshness.sourceUpdatedAt,
          legacyUpdatedAt: historyFreshness.lastUpdated,
          isFallback: historyFreshness.isFallback,
        }
      : {
          dataMode: liveData.dataMode,
          fetchedAt: liveData.fetchedAt,
          sourceUpdatedAt: liveData.sourceUpdatedAt,
          legacyUpdatedAt: liveData.lastUpdated,
          isFallback: isPowerFallback,
        };

  const currentHourRecord = useMemo(() => {
    return dailyData.hours.find((h) => h.hour === selectedHour) ?? dailyData.hours[dailyData.hours.length - 1];
  }, [dailyData.hours, selectedHour]);

  const { totalGenerationMW, slices } = useMemo(
    () => buildEnergySlicesFromHour(currentHourRecord),
    [currentHourRecord]
  );

  const reserveBadge = useMemo(
    () => describeReserveBadge(currentHourRecord, dailyData.dataMode),
    [currentHourRecord, dailyData.dataMode]
  );
  const useReserveSeal =
    isWuxia && reserveBadge.light !== null && currentHourRecord.reserveMarginPct < 6;

  const citizenInsight = useMemo(
    () => generatePlainLanguageGridInsight(currentHourRecord),
    [currentHourRecord]
  );

  const counties2026 = useMemo(
    () => getCountyRenewablesForYear(historyData, 2026),
    [historyData]
  );

  const activeFacility: PowerFacility | undefined = useMemo(() => {
    const targetId = hoveredFacilityId ?? selectedFacilityId;
    return liveData.facilities.find((f) => f.id === targetId) ?? liveData.facilities[0];
  }, [liveData.facilities, hoveredFacilityId, selectedFacilityId]);

  const facilityBaselineMW = useMemo(() => getFacilityBaselineMW(liveData), [liveData]);

  const activeFacilityState = useMemo(() => {
    if (!activeFacility) return null;
    return getFacilityDynamicState(activeFacility, currentHourRecord, facilityBaselineMW);
  }, [activeFacility, currentHourRecord, facilityBaselineMW]);

  const activeCountyName = hoveredCounty ?? selectedCounty;
  const activeCountyRenewable = counties2026[activeCountyName];

  const toggleCategory = (cat: PowerEnergyCategory) => {
    setActiveCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat) && next.size > 1) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const powerObservationStatus = useMemo(
    () =>
      describeObservationStatus({
        dataMode: dailyData.dataMode,
        lastUpdated: liveData.lastUpdated,
        selectedDate: dailyData.date,
      }),
    [dailyData.dataMode, liveData.lastUpdated, dailyData.date]
  );

  const buildAirLink = (county: string) => buildAirCountyTrendHref(county);

  return (
    <div
      ref={rootRef}
      data-world-theme={worldTheme}
      className={`relative min-h-screen transition-colors ${
        isCastle
          ? 'castle-stone-surface text-[#EAE2F5]'
          : isXianxia
            ? 'xianxia-celestial-surface text-[#EFF6F6]'
            : isStorybook
              ? 'storybook-meadow-surface text-[#3D2E25]'
              : isWuxia
                ? 'wuxia-scroll-surface text-[#1F2426]'
                : 'walnut-desk-surface text-[#2C241D]'
      }`}
    >
      {isWuxia ? <WuxiaScrollBackdrop /> : null}

      {/* 共用家族主導覽列 */}
      <ChronicleHeader
        activeRoute="power"
        worldTheme={worldTheme}
        onChangeWorldTheme={handleChangeWorldTheme}
        rightSlot={
          <button
            type="button"
            onClick={handleCopyShareUrl}
            data-testid="power-copy-share-url-btn"
            data-last-share-url={lastShareUrl}
            aria-label={copiedUrl ? '已複製分享連結' : '複製分享連結'}
            className="wuxia-ink-active inline-flex items-center gap-1.5 rounded-lg border border-[#D4A75A]/65 bg-gradient-to-b from-[#493424] to-[#342418] px-2.5 py-1.5 text-[0.8125rem] font-medium text-[#FCE9C3] shadow-[0_2px_8px_rgba(0,0,0,0.35)] hover:border-[#F5CF7B] hover:text-white transition-colors whitespace-nowrap shrink-0 sm:px-3 sm:text-[0.875rem] castle:border-[#B89962]/70 castle:from-[#2C2042] castle:to-[#1C142B] castle:text-[#F2D591] castle:hover:border-[#E8C984] storybook:border-[#FDF9F0] storybook:bg-none storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:shadow-[0_2px_6px_rgba(78,62,50,0.16)] storybook:hover:bg-[#3D5746] wuxia:bg-none wuxia:hover:bg-[#B83B2E] xianxia:border-[#D8B872]/80 xianxia:from-[#1E4457] xianxia:to-[#132C3A] xianxia:text-[#F2C96B] xianxia:hover:border-[#F2C96B]"
          >
            {copiedUrl ? (
              <>
                <Check
                  className="h-3.5 w-3.5 text-[#F6C869] castle:text-[#5FD9A6] storybook:text-[#F4B956] wuxia:text-[#F6F2E8] xianxia:text-[#7CE0C3]"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">已複製分享連結</span>
                <span className="sm:hidden">已複製</span>
              </>
            ) : (
              <>
                <Share2
                  className="h-3.5 w-3.5 text-[#E8BC66] castle:text-[#D8B878] storybook:text-[#FDF9F0] wuxia:text-[#F6F2E8] xianxia:text-[#F2C96B]"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">複製分享連結</span>
                <span className="sm:hidden">分享</span>
              </>
            )}
          </button>
        }
      />

      {/* VOL. 02 專頁高對比凹槽托盤子分頁列（與 /air 100% 一致） */}
      <VolumeSubTabs
        ariaLabel="島嶼電流功能分頁"
        barTestId="power-subnav-bar"
        navTestId="power-subtab-nav"
        activeTab={activeTab}
        onSelectTab={(id) => {
          if (id === 'history' && activeTab !== 'history') {
            setHistoryFreshness(null);
          }
          setActiveTab(id);
          if (id !== 'live') setIsPlaying24h(false);
        }}
        tabs={SUB_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          icon: tab.icon,
          testId: `power-tab-${tab.id}`,
        }))}
        leftMeta={
          <div className="inline-flex items-center gap-2 text-[0.875rem] text-[#E4D5BF] castle:text-[#D6C9EB] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            <span className="wuxia-chop-seal font-mono text-[0.8125rem] font-bold tracking-wider text-[#F0C872] castle:text-[#E5C17B] storybook:text-[#4E6B58] wuxia:px-1.5 wuxia:py-0.5 wuxia:leading-none xianxia:text-[#F2C96B]">
              VOL. 02
            </span>
            <span
              aria-hidden="true"
              className="text-[#7E644B] castle:text-[#5B4A78] storybook:text-[#B5A38C] wuxia:text-[#8D989C] xianxia:text-[#5A8596]"
            >
              ·
            </span>
            <span className="wuxia-kai-font font-serif text-[0.9375rem] font-bold text-[#FAF0DD] castle:text-[#F5E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              島嶼電流
            </span>
          </div>
        }
        rightMeta={
          isHistoryPendingFreshness ? (
            <span
              data-testid="power-observation-status"
              className="inline-flex items-center rounded-full border border-[#8E7B65] bg-[#2D2118]/90 px-3 py-1 text-[0.8125rem] font-semibold text-[#EADCC5] castle:border-[#5D4C7A] castle:bg-[#1E1730] castle:text-[#D9CCED] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB] storybook:text-[#5B483D] wuxia:border-[#6E7470] wuxia:bg-[#EFE8D9] wuxia:text-[#2D3538] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#B9D3D6]"
            >
              正在確認歷史索引來源…
            </span>
          ) : (
            <DataFreshnessBadge
              source="power"
              dataMode={badgeSource.dataMode}
              fetchedAt={badgeSource.fetchedAt}
              sourceUpdatedAt={badgeSource.sourceUpdatedAt}
              legacyUpdatedAt={badgeSource.legacyUpdatedAt}
              isFallback={badgeSource.isFallback}
              testId="power-observation-status"
            />
          )
        }
      />

      {/* 主工作區 */}
      <main className="book-page-arrive relative z-10 mx-auto max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6">
        <div className="mb-4 empty:hidden">
          {!isHistoryPendingFreshness ? (
            <DataFreshnessBadge
              source="power"
              dataMode={badgeSource.dataMode}
              fetchedAt={badgeSource.fetchedAt}
              sourceUpdatedAt={badgeSource.sourceUpdatedAt}
              legacyUpdatedAt={badgeSource.legacyUpdatedAt}
              isFallback={badgeSource.isFallback}
              variant="banner"
              testId="power-freshness-alert-banner"
            />
          ) : null}
        </div>
        {/* 子分頁 1：即時電力手札與鴨子曲線 */}
        {activeTab === 'live' ? (
          <div className="space-y-5" data-testid="power-live-panel">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* 左側 7 欄：臺灣電力立體紙雕地圖 + 圖層切換 + 鎖定設施卡 */}
              <div className="space-y-3 lg:col-span-7">
                {/* 地圖工具條 */}
                <div className="desk-cardstock flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {FACILITY_LAYER_FILTERS.map((cat) => {
                      const meta = POWER_ENERGY_META[cat];
                      const active = activeCategories.has(cat);
                      const swatch = isCastle
                        ? meta.castleColor
                        : isXianxia
                          ? meta.xianxiaColor
                          : isStorybook
                            ? meta.storybookColor
                            : isWuxia
                              ? meta.wuxiaColor
                              : meta.papercraftColor;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategory(cat)}
                          aria-pressed={active}
                          data-testid={`power-layer-toggle-${cat}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] font-bold transition-colors wuxia:rounded-[3px] ${
                            active
                              ? 'border-[#C9B493] bg-[#FAF2E1] text-[#2F2116] castle:border-[#624E82] castle:bg-[#241C38] castle:text-[#F4E7CA] storybook:border-[#B7C7B8] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] wuxia:border-[#2A3033] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] xianxia:border-[#D8B872]/65 xianxia:bg-[#173242] xianxia:text-[#EFF6F6]'
                              : 'border-transparent bg-transparent text-[#948069] opacity-60 hover:opacity-90 castle:text-[#7D6E96] storybook:text-[#7A6859] wuxia:border-[#6E7470]/35 wuxia:text-[#6B7478] xianxia:text-[#7CA3AD]'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: swatch }}
                          />
                          <span>
                            {isCastle
                              ? meta.castleLabel
                              : isXianxia
                                ? meta.xianxiaLabel
                                : isStorybook
                                  ? meta.storybookLabel
                                  : isWuxia
                                    ? meta.wuxiaLabel
                                    : meta.shortTag}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowRenewableChoropleth((prev) => !prev)}
                    aria-pressed={showRenewableChoropleth}
                    data-testid="toggle-county-renewable-choropleth"
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[0.875rem] font-bold transition-colors wuxia:rounded-[3px] ${
                      showRenewableChoropleth
                        ? 'wuxia-ink-active border-[#2E7D6B] bg-[#21634E] text-[#F4FCF8] castle:border-[#34D399] castle:bg-[#134234] castle:text-[#A7F3D0] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] xianxia:border-[#47B89B] xianxia:bg-[#123A38] xianxia:text-[#7CE0C3]'
                        : 'border-[#CDBB9E] bg-[#FFF8EB] text-[#4C3826] hover:bg-[#EFE2C8] castle:border-[#4F406B] castle:bg-[#1A1529] castle:text-[#D1C4E6] storybook:border-[#CBBBA3] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE6D4] wuxia:border-[#2A3033]/75 wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#173242]'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>各縣市再生能源分布</span>
                  </button>
                </div>

                {/* 立體紙雕電力地圖 */}
                <div className="mx-auto max-w-[600px] lg:max-w-none">
                  <PowerTaiwanMap
                    mapId="power-live-main"
                    mode="live"
                    worldTheme={worldTheme}
                    facilities={liveData.facilities}
                    hourRecord={currentHourRecord}
                    facilityBaselineMW={facilityBaselineMW}
                    countyRenewables={counties2026}
                    showRenewableChoropleth={showRenewableChoropleth}
                    badgeText={
                      isCastle
                        ? `魔導電網觀測・${currentHourRecord.hour}:00`
                        : isXianxia
                          ? `青黛仙境靈脈電網・${currentHourRecord.hour}:00`
                          : isStorybook
                            ? `繪本電力圖譜・${currentHourRecord.hour}:00`
                            : isWuxia
                              ? `水墨江湖電網圖卷・${currentHourRecord.hour}:00`
                              : `全臺電力立體圖譜・${currentHourRecord.hour}:00`
                    }
                    yearLabel={`總發電 ${(totalGenerationMW / 1000).toFixed(2)} GW`}
                    selectedFacilityId={selectedFacilityId}
                    hoveredFacilityId={hoveredFacilityId}
                    selectedCounty={selectedCounty}
                    hoveredCounty={hoveredCounty}
                    activeCategories={activeCategories}
                    onSelectFacility={(fac) => {
                      setSelectedFacilityId(fac.id);
                      setSelectedCounty(fac.county);
                    }}
                    onHoverFacility={setHoveredFacilityId}
                    onSelectCounty={setSelectedCounty}
                    onHoverCounty={setHoveredCounty}
                  />
                </div>
              </div>

              {/* 右側 5 欄：即時電力手札卡片 + 設施／縣市細節卡 */}
              <div className="space-y-4 lg:col-span-5">
                {/* 主手札卡：總發電量 + 備轉容量率燈號 + 白話解讀 + 8 大能源別占比 */}
                <section
                  data-testid="power-live-journal-card"
                  className="desk-cardstock rounded-2xl p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
                        VOL. 02 {powerObservationStatus.badgeLabel}・{dailyData.date}{' '}
                        {currentHourRecord.hour}:00
                      </p>
                      <h1 className="mt-0.5 font-serif text-2xl font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        全臺發電 {totalGenerationMW.toLocaleString()}{' '}
                        <span className="font-mono text-base font-semibold text-[#7A6148] castle:text-[#B8A9D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                          MW
                        </span>
                      </h1>
                    </div>

                    <div
                      data-testid="power-reserve-badge"
                      data-reserve-source={
                        dailyData.dataMode === 'seed'
                          ? 'seed'
                          : (currentHourRecord.reserveMarginSource ?? 'unrecorded')
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[0.875rem] font-bold ${
                        useReserveSeal
                          ? 'wuxia-chop-seal'
                          : `${reserveBadge.light?.badgeClass ?? RESERVE_NEUTRAL_BADGE_CLASS} wuxia:rounded-[3px]`
                      }`}
                    >
                      {reserveBadge.light && !useReserveSeal ? (
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: reserveBadge.light.dotColor }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span>{reserveBadge.label}</span>
                      {reserveBadge.valueText ? (
                        <span className="font-mono">{reserveBadge.valueText}</span>
                      ) : null}
                    </div>
                  </div>
                  <p
                    data-testid="power-reserve-source-note"
                    className="mt-2 text-left text-[0.875rem] leading-relaxed text-[#6B543E] castle:text-[#B3A4CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]"
                  >
                    {reserveBadge.sourceNote}
                  </p>

                  {/* 一句話白話解讀（結論加粗先行） */}
                  <div
                    data-testid="power-plain-insight"
                    className="mt-3 rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-3.5 text-[0.9375rem] leading-relaxed text-[#3D2C1E] castle:border-[#44365E] castle:bg-[#181326] castle:text-[#E5DCF2] storybook:border-[#D9CBB6] storybook:bg-[#F5EFE2] storybook:text-[#3D2E25] wuxia:rounded-[3px] wuxia:border-[#2A3033]/55 wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
                  >
                    {citizenInsight.includes('：') ? (
                      <>
                        <strong className="font-bold text-[#2B1F15] castle:text-[#F8E2B0] storybook:text-[#2D4435] wuxia:text-[#1C2124] xianxia:text-[#F2C96B]">
                          {citizenInsight.slice(0, citizenInsight.indexOf('：') + 1)}
                        </strong>
                        {citizenInsight.slice(citizenInsight.indexOf('：') + 1)}
                      </>
                    ) : (
                      citizenInsight
                    )}
                  </div>

                  {/* 8 大能源別堆疊比例長條圖 */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-[0.875rem] text-[#6B543E] castle:text-[#B3A4CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                      <span className="wuxia-kai-font font-bold">全臺 8 大能源別發電占比</span>
                      <span className="font-mono">負載 {currentHourRecord.totalLoadMW.toLocaleString()} MW</span>
                    </div>
                    <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#E5D8C0] castle:bg-[#261E38] storybook:bg-[#E7DEC9] wuxia:rounded-[2px] wuxia:border wuxia:border-[#6E7470]/60 wuxia:bg-[#E2D9C8] xianxia:bg-[#1A3444]">
                      {slices
                        .filter((s) => s.pct > 0)
                        .map((s) => {
                          const meta = POWER_ENERGY_META[s.id];
                          return (
                            <div
                              key={s.id}
                              style={{
                                width: `${s.pct}%`,
                                backgroundColor: isCastle
                                  ? meta.castleColor
                                  : isXianxia
                                    ? meta.xianxiaColor
                                    : isStorybook
                                      ? meta.storybookColor
                                      : isWuxia
                                        ? meta.wuxiaColor
                                        : meta.papercraftColor,
                              }}
                              title={`${meta.label} ${s.mw.toLocaleString()} MW (${s.pct}%)`}
                            />
                          );
                        })}
                    </div>

                    {/* 8 大能源別細項表格 */}
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {slices.map((s) => {
                        const meta = POWER_ENERGY_META[s.id];
                        return (
                          <div
                            key={s.id}
                            className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg border border-[#E5D7BF] bg-[#FBF6EB]/85 px-2.5 py-2 text-[0.8125rem] castle:border-[#392E52] castle:bg-[#191428] storybook:border-[#DFD2BE] storybook:bg-[#FAF5EB] wuxia:rounded-[3px] wuxia:border-[#6E7470]/65 wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E]"
                          >
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold text-[#35261A] castle:text-[#EBE1F8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                              <span
                                className="h-2.5 w-2.5 rounded-xs shrink-0"
                                style={{
                                  backgroundColor: isCastle
                                    ? meta.castleColor
                                    : isXianxia
                                      ? meta.xianxiaColor
                                      : isStorybook
                                        ? meta.storybookColor
                                        : isWuxia
                                          ? meta.wuxiaColor
                                          : meta.papercraftColor,
                                }}
                              />
                              <span>
                                {isCastle
                                  ? meta.castleLabel
                                  : isXianxia
                                    ? meta.xianxiaLabel
                                    : isStorybook
                                      ? meta.storybookLabel
                                      : isWuxia
                                        ? meta.wuxiaLabel
                                        : meta.label}
                              </span>
                            </span>
                            <span className="whitespace-nowrap font-mono tabular-nums text-[#4F3B29] castle:text-[#CFC2E4] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                              {s.mw.toLocaleString()} MW{' '}
                              <strong className="text-[#22170E] castle:text-[#F7E7C4] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                                ({s.pct}%)
                              </strong>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* 鎖定設施詳情卡 */}
                {activeFacility && activeFacilityState ? (
                  <section
                    data-testid="power-facility-detail-card"
                    className="desk-cardstock rounded-2xl p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
                          地圖聚焦設施・{activeFacility.county}
                        </p>
                        <h2 className="font-serif text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                          {activeFacility.name}
                        </h2>
                      </div>
                      <span
                        className="rounded-md px-2.5 py-0.5 text-[0.8125rem] font-bold wuxia:rounded-[2px]"
                        style={{
                          backgroundColor: isCastle
                            ? POWER_ENERGY_META[activeFacility.category].castleColor
                            : isXianxia
                              ? POWER_ENERGY_META[activeFacility.category].xianxiaColor
                              : isStorybook
                                ? POWER_ENERGY_META[activeFacility.category].storybookColor
                                : isWuxia
                                  ? POWER_ENERGY_META[activeFacility.category].wuxiaColor
                                  : POWER_ENERGY_META[activeFacility.category].papercraftColor,
                          color: isCastle || isXianxia
                            ? '#0E1C26'
                            : isStorybook && activeFacility.category === 'solar'
                              ? '#3D2E25'
                              : isWuxia && activeFacility.category === 'solar'
                                ? '#1F2426'
                                : '#FDF9F0',
                        }}
                      >
                        {isCastle
                          ? POWER_ENERGY_META[activeFacility.category].castleLabel
                          : isXianxia
                            ? POWER_ENERGY_META[activeFacility.category].xianxiaLabel
                            : isStorybook
                              ? POWER_ENERGY_META[activeFacility.category].storybookLabel
                              : isWuxia
                                ? POWER_ENERGY_META[activeFacility.category].wuxiaLabel
                                : POWER_ENERGY_META[activeFacility.category].label}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2.5 castle:border-[#3D3157] castle:bg-[#171225] storybook:border-[#DDD0BC] storybook:bg-[#F5EFE2] wuxia:rounded-[3px] wuxia:border-[#6E7470]/65 wuxia:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                        <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                          即時出力
                        </p>
                        <p className="font-mono text-[0.9375rem] font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                          {activeFacilityState.currentMW.toLocaleString()} MW
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2.5 castle:border-[#3D3157] castle:bg-[#171225] storybook:border-[#DDD0BC] storybook:bg-[#F5EFE2] wuxia:rounded-[3px] wuxia:border-[#6E7470]/65 wuxia:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                        <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                          裝置容量
                        </p>
                        <p className="font-mono text-[0.9375rem] font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                          {activeFacility.capacityMW.toLocaleString()} MW
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2.5 castle:border-[#3D3157] castle:bg-[#171225] storybook:border-[#DDD0BC] storybook:bg-[#F5EFE2] wuxia:rounded-[3px] wuxia:border-[#6E7470]/65 wuxia:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
                        <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                          負載率
                        </p>
                        <p className="font-mono text-[0.9375rem] font-bold text-[#1F6F54] castle:text-[#34D399] storybook:text-[#355A44] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
                          {activeFacilityState.loadPct}%
                        </p>
                      </div>
                    </div>

                    <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-[#574331] castle:text-[#CEC3DE] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
                      <strong className="text-[#2E2015] castle:text-[#F5E6C8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                        {activeFacilityState.statusLabel}：
                      </strong>
                      {activeFacility.note}
                    </p>

                    {activeFacility.airLinkCounty ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4D4B9] pt-2.5 castle:border-[#3A2E52] storybook:border-[#DFD2BE] wuxia:border-[#6E7470]/60 xianxia:border-[#2E5466]">
                        <span className="inline-flex items-center gap-1.5 text-[0.875rem] text-[#6B543E] castle:text-[#B3A4CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                          <Wind className="h-4 w-4 text-[#2E7D6B] castle:text-[#6EE7B7] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#7CE0C3]" />
                          跨冊對照《島嶼氣息》
                        </span>
                        <Link
                          href={buildAirLink(activeFacility.airLinkCounty)}
                          className="wuxia-ink-active inline-flex items-center gap-1 rounded-lg border border-[#B07A33] bg-[#2D1F14] px-3 py-1.5 text-[0.875rem] font-bold text-[#FCE6BA] hover:bg-[#3F2C1D] castle:border-[#C9A66B] castle:bg-[#342450] castle:text-[#F8E2B0] storybook:border-[#C8533C] storybook:bg-[#E06B53] storybook:text-[#FDF9F0] storybook:hover:bg-[#C8533C] wuxia:hover:bg-[#B83B2E] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B] xianxia:hover:bg-[#26566D]"
                        >
                          <span>查看 {activeFacility.airLinkCounty} 空品趨勢</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    ) : null}
                  </section>
                ) : null}

                {/* 縣市再生能源快覽條 */}
                {activeCountyRenewable ? (
                  <section className="desk-cardstock rounded-2xl px-4 py-3">
                    <div className="flex items-center justify-between text-[0.9375rem]">
                      <span className="wuxia-kai-font font-bold text-[#2E2015] castle:text-[#F5E6C8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        {activeCountyName}・2026 綠電總容量
                      </span>
                      <span className="font-mono font-bold text-[#1F6F54] castle:text-[#34D399] storybook:text-[#355A44] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
                        {activeCountyRenewable.totalMW.toLocaleString()} MW
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-[0.875rem] text-[#6A533E] castle:text-[#B5A7CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                      <span>太陽能 {activeCountyRenewable.solarMW.toLocaleString()} MW</span>
                      <span>風力 {activeCountyRenewable.windMW.toLocaleString()} MW</span>
                      <span>水力 {activeCountyRenewable.hydroMW.toLocaleString()} MW</span>
                    </div>
                  </section>
                ) : null}
              </div>
            </div>

            {/* 下方全寬：24 小時日夜鴨子曲線互動模組 */}
            <DuckCurveChart
              daily={dailyData}
              selectedHour={selectedHour}
              onSelectHour={(hr) => {
                setIsPlaying24h(false);
                setSelectedHour(hr);
              }}
              isPlaying={isPlaying24h}
              onTogglePlay={() => setIsPlaying24h((p) => !p)}
              worldTheme={worldTheme}
            />
          </div>
        ) : null}

        {/* 子分頁 2：能源轉型雙時空對比 */}
        {activeTab === 'transition' ? (
          <PowerTransitionPanel
            history={historyData}
            yearA={yearA}
            yearB={yearB}
            onChangeYearA={setYearA}
            onChangeYearB={setYearB}
            worldTheme={worldTheme}
          />
        ) : null}

        {/* 子分頁 3：機組除役與新商轉編年史 */}
        {activeTab === 'chronicle' ? (
          <PowerChroniclePanel events={historyData.unitEvents} worldTheme={worldTheme} />
        ) : null}

        {/* 子分頁 4：歷史出力分析（僅於進入本分頁且完成狀態還原後才按需載入歷史資料；key 確保同分頁再次套用 #v= 完整還原） */}
        {activeTab === 'history' && hasHydrated ? (
          <PowerHistoryPanel
            key={historyResetKey}
            worldTheme={worldTheme}
            initialState={historyState}
            onChangeState={setHistoryState}
            onReportFreshness={setHistoryFreshness}
          />
        ) : null}

        {/* 資料出處與科普免責頁尾 */}
        <footer className="relative z-10 mt-8 rounded-2xl border border-[#5B4430]/60 bg-[#231912]/90 px-4 py-4 text-[0.875rem] leading-relaxed text-[#D8C7B0] castle:border-[#3D3157] castle:bg-[#120E1D]/92 castle:text-[#B8AAD1] storybook:border-[#D5C6AE] storybook:bg-[#FAF5EB]/95 storybook:text-[#5B483D] wuxia:rounded-[4px] wuxia:border-[1.5px] wuxia:border-[#2A3033] wuxia:bg-[#EFE8D9]/95 wuxia:text-[#4A5357] xianxia:border-[#D8B872]/50 xianxia:bg-[#0E1E29]/95 xianxia:text-[#B9D3D6]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2 max-w-3xl">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#E5B85B] castle:text-[#D8B878] storybook:text-[#4E6B58] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]" />
              <div className="min-w-0">
                <p className="font-bold text-[#F9EBD2] castle:text-[#F5E6C8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                  資料出處：台電今日電力資訊、經濟部能源署年報（OGDL 1.0）。
                </p>
                <ExpandableNote
                  expandLabel="展開資料模式與同步說明"
                  collapseLabel="收合資料模式與同步說明"
                  testId="power-footer-notice"
                  className="mt-2"
                >
                  <p className="text-[0.875rem] leading-relaxed text-[#3E2C1E] castle:text-[#D8CCE9] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
                    {isHistoryPendingFreshness
                      ? '正在確認歷史索引資料來源，完成後將如實標示為示範觀測基準或即時資料管線。'
                      : badgeSource.dataMode === 'seed'
                        ? '目前為「示範觀測基準」模式（public/data/power/），重現 2014–2026 能源轉型與日夜鴨子曲線；設定 NEXT_PUBLIC_DATA_BASE_URL 後將自動對接即時電力資料。'
                        : '目前已連線至 Cloudflare R2 即時電力資料管線（data/power/live.json、逐日鴨子曲線與歷史彙整索引）。'}
                  </p>
                </ExpandableNote>
              </div>
            </div>
            <Link
              href="/air"
              className="wuxia-ink-active inline-flex items-center gap-1.5 rounded-lg border border-[#6E533B] bg-[#312319] px-3.5 py-2 text-[0.875rem] font-bold text-[#FCE6BA] hover:bg-[#422F22] castle:border-[#5D4C7A] castle:bg-[#221A34] castle:text-[#F4E1B2] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:hover:bg-[#3F5847] wuxia:hover:bg-[#B83B2E] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B] xianxia:hover:bg-[#26566D]"
            >
              <Wind className="h-4 w-4" aria-hidden="true" />
              <span>前往 VOL. 01《島嶼氣息》</span>
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
