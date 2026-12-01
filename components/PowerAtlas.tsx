'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowUpRight,
  GitCompareArrows,
  Info,
  Layers,
  ScrollText,
  Wind,
  Zap,
} from 'lucide-react';
import ChronicleHeader from '@/components/ChronicleHeader';
import PowerTaiwanMap from '@/components/PowerTaiwanMap';
import DuckCurveChart from '@/components/DuckCurveChart';
import PowerTransitionPanel from '@/components/PowerTransitionPanel';
import PowerChroniclePanel from '@/components/PowerChroniclePanel';
import { useWorldTheme } from '@/hooks/useWorldTheme';
import {
  fetchPowerDaily,
  fetchPowerHistoryMix,
  fetchPowerLive,
  isRemoteDataSourceConfigured,
  POWER_DAILY_20261201,
  POWER_HISTORY_MIX,
  POWER_LIVE_DATA,
} from '@/lib/dataset';
import {
  buildEnergySlicesFromHour,
  generatePlainLanguageGridInsight,
  getCountyRenewablesForYear,
  getFacilityDynamicState,
  getReserveLightMeta,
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
  shortLabel: string;
  icon: typeof Zap;
}> = [
  {
    id: 'live',
    label: '即時電力手札與鴨子曲線',
    shortLabel: '即時電力手札',
    icon: Zap,
  },
  {
    id: 'transition',
    label: '能源轉型雙時空對比',
    shortLabel: '能源轉型對比',
    icon: GitCompareArrows,
  },
  {
    id: 'chronicle',
    label: '機組除役與新商轉編年史',
    shortLabel: '機組編年史',
    icon: ScrollText,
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

function parseSubTab(raw: string | null): PowerSubTab {
  if (raw === 'transition' || raw === 'chronicle') return raw;
  return 'live';
}

function parseHour(raw: string | null): string {
  if (!raw) return '13';
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 0 && num <= 23) {
    return String(num).padStart(2, '0');
  }
  return '13';
}

function parseYear(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 2014 && num <= 2026) return num;
  return fallback;
}

export default function PowerAtlas() {
  const searchParams = useSearchParams();
  const { rootRef, worldTheme, isCastle, handleChangeWorldTheme } = useWorldTheme();

  const [activeTab, setActiveTab] = useState<PowerSubTab>(() =>
    parseSubTab(searchParams.get('tab'))
  );
  const [selectedHour, setSelectedHour] = useState<string>(() =>
    parseHour(searchParams.get('hour'))
  );
  const [isPlaying24h, setIsPlaying24h] = useState(false);
  const [yearA, setYearA] = useState<number>(() => parseYear(searchParams.get('yA'), 2014));
  const [yearB, setYearB] = useState<number>(() => parseYear(searchParams.get('yB'), 2026));

  // 靜態預聚合資料（預設先呈現內建示範資料，並自動嘗試從 NEXT_PUBLIC_DATA_BASE_URL 同步）
  const [liveData, setLiveData] = useState<PowerLiveFile>(POWER_LIVE_DATA);
  const [dailyData, setDailyData] = useState<PowerDailyFile>(POWER_DAILY_20261201);
  const [historyData, setHistoryData] = useState<PowerHistoryMixFile>(POWER_HISTORY_MIX);

  // 地圖互動狀態
  const [showRenewableChoropleth, setShowRenewableChoropleth] = useState(false);
  const [activeCategories, setActiveCategories] = useState<Set<PowerEnergyCategory>>(
    () => new Set(FACILITY_LAYER_FILTERS)
  );
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>('ch-offshore');
  const [hoveredFacilityId, setHoveredFacilityId] = useState<string | null>(null);
  const [selectedCounty, setSelectedCounty] = useState<string>('彰化縣');
  const [hoveredCounty, setHoveredCounty] = useState<string | null>(null);

  useEffect(() => {
    if (!isRemoteDataSourceConfigured()) return;
    let cancelled = false;
    Promise.all([fetchPowerLive(), fetchPowerDaily('2026-12-01'), fetchPowerHistoryMix()]).then(
      ([live, daily, history]) => {
        if (cancelled) return;
        setLiveData(live);
        setDailyData(daily);
        setHistoryData(history);
      }
    );
    return () => {
      cancelled = true;
    };
  }, []);

  // 24 小時鴨子曲線輪播計時器
  useEffect(() => {
    if (!isPlaying24h) return;
    const timer = window.setInterval(() => {
      setSelectedHour((prev) => {
        const next = (Number(prev) + 1) % 24;
        return String(next).padStart(2, '0');
      });
    }, 1350);
    return () => window.clearInterval(timer);
  }, [isPlaying24h]);

  // 同步網址參數，方便分享目前檢視分頁、時段與對比年份
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    params.set('tab', activeTab);
    if (activeTab === 'live') {
      params.set('hour', selectedHour);
      params.delete('yA');
      params.delete('yB');
    } else if (activeTab === 'transition') {
      params.set('yA', String(yearA));
      params.set('yB', String(yearB));
      params.delete('hour');
    } else {
      params.delete('hour');
      params.delete('yA');
      params.delete('yB');
    }
    if (isCastle) params.set('theme', 'castlevania');
    else params.delete('theme');
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [activeTab, selectedHour, yearA, yearB, isCastle]);

  const currentHourRecord = useMemo(() => {
    return dailyData.hours.find((h) => h.hour === selectedHour) ?? dailyData.hours[13] ?? dailyData.hours[0];
  }, [dailyData.hours, selectedHour]);

  const { totalGenerationMW, slices } = useMemo(
    () => buildEnergySlicesFromHour(currentHourRecord),
    [currentHourRecord]
  );

  const reserveLight = useMemo(
    () => getReserveLightMeta(currentHourRecord.reserveMarginPct),
    [currentHourRecord.reserveMarginPct]
  );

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

  const activeFacilityState = useMemo(() => {
    if (!activeFacility) return null;
    return getFacilityDynamicState(activeFacility, currentHourRecord);
  }, [activeFacility, currentHourRecord]);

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

  const buildAirLink = (county: string) => {
    const base = `/air?tab=terms&sub=trends&county=${encodeURIComponent(county)}`;
    return isCastle ? `${base}&theme=castlevania` : base;
  };

  return (
    <div
      ref={rootRef}
      data-world-theme={worldTheme}
      className={`min-h-screen transition-colors ${
        isCastle ? 'castle-stone-surface text-[#EAE2F5]' : 'walnut-desk-surface text-[#2C241D]'
      }`}
    >
      {/* 共用家族主導覽列 */}
      <ChronicleHeader
        activeRoute="power"
        worldTheme={worldTheme}
        onChangeWorldTheme={handleChangeWorldTheme}
      />

      {/* VOL. 02 專頁次導覽列（嚴守零垂直捲軸防呆 overflow-y-hidden） */}
      <div
        data-testid="power-subnav-bar"
        className="border-b border-[#4E3928]/80 bg-[#2C2017]/95 castle:border-[#3A2D52] castle:bg-[#161124]/95"
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="hidden items-center gap-2 py-2.5 text-xs font-bold text-[#E6C78A] md:flex whitespace-nowrap shrink-0 castle:text-[#D8B878]">
            <span className="rounded border border-[#C69B4D]/60 bg-[#3C2B1E] px-1.5 py-0.5 font-mono text-[10px] castle:border-[#7B629F] castle:bg-[#251C3B]">
              VOL. 02
            </span>
            <span className="font-serif text-sm text-[#FAF0DD]">島嶼電流</span>
          </div>

          <nav
            role="tablist"
            aria-label="島嶼電流功能分頁"
            data-testid="power-subtab-nav"
            className="flex flex-1 items-center gap-1.5 overflow-x-auto overflow-y-hidden no-scrollbar py-1.5 sm:gap-2 md:justify-center"
          >
            {SUB_TABS.map(({ id, label, shortLabel, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`power-tab-${id}`}
                  onClick={() => {
                    setActiveTab(id);
                    if (id !== 'live') setIsPlaying24h(false);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors sm:text-sm ${
                    active
                      ? 'border-[#D6A654] bg-[#453121] text-[#FCE9C3] shadow-xs castle:border-[#C9A66B] castle:bg-[#342450] castle:text-[#F8E2B0]'
                      : 'border-transparent text-[#CDBBA4] hover:bg-[#38291E] hover:text-[#FAF0DD] castle:text-[#B5A7CC] castle:hover:bg-[#231B36] castle:hover:text-[#F4E9D6]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden items-center gap-1.5 text-[11px] text-[#C9B69E] xl:flex whitespace-nowrap shrink-0 castle:text-[#A99BC2]">
            <Activity className="h-3.5 w-3.5 text-[#52C48A]" aria-hidden="true" />
            <span>{liveData.dataMode === 'live' ? 'R2 即時同步模式' : '擬真示範資料模式'}</span>
          </div>
        </div>
      </div>

      {/* 主工作區 */}
      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6">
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
                      const swatch = isCastle ? meta.castleColor : meta.papercraftColor;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategory(cat)}
                          aria-pressed={active}
                          data-testid={`power-layer-toggle-${cat}`}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                            active
                              ? 'border-[#C9B493] bg-[#FAF2E1] text-[#2F2116] castle:border-[#624E82] castle:bg-[#241C38] castle:text-[#F4E7CA]'
                              : 'border-transparent bg-transparent text-[#948069] opacity-60 hover:opacity-90 castle:text-[#7D6E96]'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: swatch }}
                          />
                          <span>{isCastle ? meta.castleLabel : meta.shortTag}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowRenewableChoropleth((prev) => !prev)}
                    aria-pressed={showRenewableChoropleth}
                    data-testid="toggle-county-renewable-choropleth"
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                      showRenewableChoropleth
                        ? 'border-[#2E7D6B] bg-[#21634E] text-[#F4FCF8] castle:border-[#34D399] castle:bg-[#134234] castle:text-[#A7F3D0]'
                        : 'border-[#CDBB9E] bg-[#FFF8EB] text-[#4C3826] hover:bg-[#EFE2C8] castle:border-[#4F406B] castle:bg-[#1A1529] castle:text-[#D1C4E6]'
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
                    countyRenewables={counties2026}
                    showRenewableChoropleth={showRenewableChoropleth}
                    badgeText={
                      isCastle
                        ? `魔導電網觀測・${currentHourRecord.hour}:00`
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
                      <p className="text-xs font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B]">
                        VOL. 02 即時電力手札・{dailyData.date} {currentHourRecord.hour}:00
                      </p>
                      <h1 className="mt-0.5 font-serif text-2xl font-bold text-[#2B1F15] castle:text-[#F6E8CC]">
                        全臺發電 {totalGenerationMW.toLocaleString()}{' '}
                        <span className="font-mono text-base font-semibold text-[#7A6148] castle:text-[#B8A9D1]">
                          MW
                        </span>
                      </h1>
                    </div>

                    <div
                      data-testid="power-reserve-badge"
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${reserveLight.badgeClass}`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: reserveLight.dotColor }}
                        aria-hidden="true"
                      />
                      <span>{reserveLight.label}</span>
                      <span className="font-mono">
                        {currentHourRecord.reserveMarginPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  {/* 一句話白話解讀 */}
                  <div
                    data-testid="power-plain-insight"
                    className="mt-3 rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-3 text-sm leading-relaxed text-[#3D2C1E] castle:border-[#44365E] castle:bg-[#181326] castle:text-[#E5DCF2]"
                  >
                    {citizenInsight}
                  </div>

                  {/* 8 大能源別堆疊比例長條圖 */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs text-[#6B543E] castle:text-[#B3A4CC]">
                      <span className="font-bold">全臺 8 大能源別發電占比</span>
                      <span className="font-mono">負載 {currentHourRecord.totalLoadMW.toLocaleString()} MW</span>
                    </div>
                    <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#E5D8C0] castle:bg-[#261E38]">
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
                                  : meta.papercraftColor,
                              }}
                              title={`${meta.label} ${s.mw.toLocaleString()} MW (${s.pct}%)`}
                            />
                          );
                        })}
                    </div>

                    {/* 8 大能源別細項表格 */}
                    <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {slices.map((s) => {
                        const meta = POWER_ENERGY_META[s.id];
                        return (
                          <div
                            key={s.id}
                            className="flex items-center justify-between rounded-lg border border-[#E5D7BF] bg-[#FBF6EB]/85 px-2.5 py-1.5 text-xs castle:border-[#392E52] castle:bg-[#191428]"
                          >
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#35261A] castle:text-[#EBE1F8]">
                              <span
                                className="h-2.5 w-2.5 rounded-xs shrink-0"
                                style={{
                                  backgroundColor: isCastle
                                    ? meta.castleColor
                                    : meta.papercraftColor,
                                }}
                              />
                              <span>{isCastle ? meta.castleLabel : meta.label}</span>
                            </span>
                            <span className="font-mono text-[#4F3B29] castle:text-[#CFC2E4]">
                              {s.mw.toLocaleString()} MW{' '}
                              <strong className="text-[#22170E] castle:text-[#F7E7C4]">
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
                        <p className="text-[11px] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B]">
                          地圖聚焦設施・{activeFacility.county}
                        </p>
                        <h2 className="font-serif text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC]">
                          {activeFacility.name}
                        </h2>
                      </div>
                      <span
                        className="rounded-md px-2 py-0.5 text-xs font-bold"
                        style={{
                          backgroundColor: isCastle
                            ? POWER_ENERGY_META[activeFacility.category].castleColor
                            : POWER_ENERGY_META[activeFacility.category].papercraftColor,
                          color: isCastle ? '#110D1B' : '#FFFDF8',
                        }}
                      >
                        {isCastle
                          ? POWER_ENERGY_META[activeFacility.category].castleLabel
                          : POWER_ENERGY_META[activeFacility.category].label}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2 castle:border-[#3D3157] castle:bg-[#171225]">
                        <p className="text-[11px] text-[#7A634C] castle:text-[#A99BC2]">即時出力</p>
                        <p className="font-mono text-sm font-bold text-[#2B1F15] castle:text-[#F6E8CC]">
                          {activeFacilityState.currentMW.toLocaleString()} MW
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2 castle:border-[#3D3157] castle:bg-[#171225]">
                        <p className="text-[11px] text-[#7A634C] castle:text-[#A99BC2]">裝置容量</p>
                        <p className="font-mono text-sm font-bold text-[#2B1F15] castle:text-[#F6E8CC]">
                          {activeFacility.capacityMW.toLocaleString()} MW
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] p-2 castle:border-[#3D3157] castle:bg-[#171225]">
                        <p className="text-[11px] text-[#7A634C] castle:text-[#A99BC2]">負載率</p>
                        <p className="font-mono text-sm font-bold text-[#1F6F54] castle:text-[#34D399]">
                          {activeFacilityState.loadPct}%
                        </p>
                      </div>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[#574331] castle:text-[#CEC3DE]">
                      <strong className="text-[#2E2015] castle:text-[#F5E6C8]">
                        {activeFacilityState.statusLabel}：
                      </strong>
                      {activeFacility.note}
                    </p>

                    {activeFacility.airLinkCounty ? (
                      <div className="mt-3 flex items-center justify-between border-t border-[#E4D4B9] pt-2.5 castle:border-[#3A2E52]">
                        <span className="inline-flex items-center gap-1 text-xs text-[#6B543E] castle:text-[#B3A4CC]">
                          <Wind className="h-3.5 w-3.5 text-[#2E7D6B] castle:text-[#6EE7B7]" />
                          跨冊對照《島嶼氣息》
                        </span>
                        <Link
                          href={buildAirLink(activeFacility.airLinkCounty)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#B07A33] bg-[#2D1F14] px-2.5 py-1 text-xs font-bold text-[#FCE6BA] hover:bg-[#3F2C1D] castle:border-[#C9A66B] castle:bg-[#342450] castle:text-[#F8E2B0]"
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
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#2E2015] castle:text-[#F5E6C8]">
                        {activeCountyName}・2026 再生能源總裝置容量
                      </span>
                      <span className="font-mono font-bold text-[#1F6F54] castle:text-[#34D399]">
                        {activeCountyRenewable.totalMW.toLocaleString()} MW
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-[#6A533E] castle:text-[#B5A7CC]">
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

        {/* 資料出處與科普免責頁尾 */}
        <footer className="mt-8 rounded-2xl border border-[#5B4430]/60 bg-[#231912]/90 px-4 py-4 text-xs leading-relaxed text-[#D8C7B0] castle:border-[#3D3157] castle:bg-[#120E1D]/92 castle:text-[#B8AAD1]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2 max-w-3xl">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#E5B85B] castle:text-[#D8B878]" />
              <div>
                <p className="font-bold text-[#F9EBD2] castle:text-[#F5E6C8]">
                  資料出處與示範模式說明（OGDL 1.0）
                </p>
                <p className="mt-1">
                  參考台灣電力公司「今日電力資訊／各機組發電量開放資料」、經濟部能源署「能源統計年報與電力排碳係數」公開統計。
                  {liveData.dataMode === 'seed'
                    ? '目前頁面運行於「擬真示範資料模式」（public/data/power/），完整重現臺灣 2014–2026 能源轉型與日夜鴨子曲線特徵；正式即時資料排程將於 Step 8 接入 Cloudflare Workers 與 R2。'
                    : '目前已連線至遠端靜態電力資料來源。'}
                </p>
              </div>
            </div>
            <Link
              href={isCastle ? '/air?theme=castlevania' : '/air'}
              className="inline-flex items-center gap-1 rounded-lg border border-[#6E533B] bg-[#312319] px-3 py-1.5 font-bold text-[#FCE6BA] hover:bg-[#422F22] castle:border-[#5D4C7A] castle:bg-[#221A34] castle:text-[#F4E1B2]"
            >
              <Wind className="h-3.5 w-3.5" aria-hidden="true" />
              <span>前往 VOL. 01《島嶼氣息》</span>
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
