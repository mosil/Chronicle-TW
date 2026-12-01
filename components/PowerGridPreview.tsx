'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  Compass,
  Droplets,
  Factory,
  Flame,
  Gauge,
  Moon,
  SlidersHorizontal,
  Sun,
  TrendingDown,
  Wind,
  Zap,
} from 'lucide-react';
import ChronicleHeader from '@/components/ChronicleHeader';
import { useWorldTheme } from '@/hooks/useWorldTheme';
import { POWER_PLANT_HISTORY_DATA, SOURCES_AND_PLANTS } from '@/lib/dataset';
import { summarizePlantCoalReduction } from '@/lib/powerPlantHistory';
import { WORLD_THEMES } from '@/lib/themes';

interface EnergySourceSlice {
  id: 'gas' | 'coal' | 'solar' | 'wind' | 'nuclear' | 'hydro' | 'storage';
  label: string;
  pct: number;
  mw: number;
  color: string;
  castleColor: string;
  note: string;
}

const POWER_MIX_SNAPSHOTS: Record<
  'day_peak' | 'night_peak',
  {
    label: string;
    timeLabel: string;
    totalLoadMW: number;
    reserveMarginPct: number;
    slices: EnergySourceSlice[];
    insight: string;
  }
> = {
  day_peak: {
    label: '日間光電尖峰',
    timeLabel: '13:00 示範負載基準',
    totalLoadMW: 35620,
    reserveMarginPct: 12.4,
    insight:
      '午間太陽光電發電占比突破一成，搭配離岸風電與抽蓄水力儲能，有效分擔中南部燃煤機組的日間尖峰負荷。',
    slices: [
      {
        id: 'gas',
        label: '燃氣',
        pct: 41.2,
        mw: 14675,
        color: '#3C6E91',
        castleColor: '#60A5FA',
        note: '複循環主力基載與快速升降載調節',
      },
      {
        id: 'coal',
        label: '燃煤',
        pct: 29.4,
        mw: 10472,
        color: '#8C4A2F',
        castleColor: '#E07A5F',
        note: '持續隨空污季降載與燃氣新機接棒遞減',
      },
      {
        id: 'solar',
        label: '太陽能',
        pct: 14.8,
        mw: 5272,
        color: '#D49A2A',
        castleColor: '#FACC15',
        note: '午間發電尖峰主力，大幅削平日間淨負載',
      },
      {
        id: 'wind',
        label: '風力',
        pct: 6.4,
        mw: 2280,
        color: '#2E7D6B',
        castleColor: '#34D399',
        note: '彰化外海與苗栗離岸風場穩定併網',
      },
      {
        id: 'nuclear',
        label: '核能',
        pct: 3.9,
        mw: 1389,
        color: '#7A4972',
        castleColor: '#C084FC',
        note: '無碳基載機組（依各機組運轉排程呈現）',
      },
      {
        id: 'hydro',
        label: '水力',
        pct: 2.6,
        mw: 926,
        color: '#4B86B4',
        castleColor: '#38BDF8',
        note: '慣常水力與川流式水電併網供電',
      },
      {
        id: 'storage',
        label: '儲能與抽蓄',
        pct: 1.7,
        mw: 606,
        color: '#4E8D66',
        castleColor: '#4ADE80',
        note: '日間抽水儲能與電池輔助頻率調度',
      },
    ],
  },
  night_peak: {
    label: '夜間負載尖峰',
    timeLabel: '20:00 示範負載基準',
    totalLoadMW: 33480,
    reserveMarginPct: 10.2,
    insight:
      '日落後太陽光電歸零進入「鴨子曲線」爬坡段，改由燃氣機組、抽蓄水力放水與電池儲能快速補位，維持夜尖峰電網穩定。',
    slices: [
      {
        id: 'gas',
        label: '燃氣',
        pct: 48.6,
        mw: 16271,
        color: '#3C6E91',
        castleColor: '#60A5FA',
        note: '夜尖峰爬坡核心調度主力',
      },
      {
        id: 'coal',
        label: '燃煤',
        pct: 33.4,
        mw: 11182,
        color: '#8C4A2F',
        castleColor: '#E07A5F',
        note: '維持系統基本慣量與夜間基載',
      },
      {
        id: 'wind',
        label: '風力',
        pct: 7.8,
        mw: 2611,
        color: '#2E7D6B',
        castleColor: '#34D399',
        note: '秋冬東北季風夜間發電效益顯著',
      },
      {
        id: 'nuclear',
        label: '核能',
        pct: 4.1,
        mw: 1373,
        color: '#7A4972',
        castleColor: '#C084FC',
        note: '全日穩定輸出之基載電力',
      },
      {
        id: 'storage',
        label: '儲能與抽蓄',
        pct: 3.4,
        mw: 1138,
        color: '#4E8D66',
        castleColor: '#4ADE80',
        note: '明潭／大觀抽蓄放水與併網電池放電支援',
      },
      {
        id: 'hydro',
        label: '水力',
        pct: 2.7,
        mw: 905,
        color: '#4B86B4',
        castleColor: '#38BDF8',
        note: '水庫發電配合夜尖峰彈性放水',
      },
      {
        id: 'solar',
        label: '太陽能',
        pct: 0,
        mw: 0,
        color: '#D49A2A',
        castleColor: '#FACC15',
        note: '夜間無日照輸出（0%）',
      },
    ],
  },
};

export default function PowerGridPreview() {
  const { rootRef, worldTheme, isCastle, handleChangeWorldTheme } = useWorldTheme();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [slotMode, setSlotMode] = useState<'day_peak' | 'night_peak'>('day_peak');

  const themeSpec = WORLD_THEMES[worldTheme];
  const buildHref = (path: string) =>
    isCastle ? `${path}${path.includes('?') ? '&' : '?'}theme=castlevania` : path;
  const activeMix = POWER_MIX_SNAPSHOTS[slotMode];

  const plantSummaries = useMemo(() => {
    const historyMap = new Map(
      POWER_PLANT_HISTORY_DATA.plants.map((p) => [p.id, summarizePlantCoalReduction(p)])
    );
    return SOURCES_AND_PLANTS.powerPlants.map((plant) => ({
      ...plant,
      history: historyMap.get(plant.id) ?? null,
    }));
  }, []);

  return (
    <div
      ref={rootRef}
      data-world-theme={worldTheme}
      className={`min-h-screen ${themeSpec.surfaceClass} text-[#2C241D] castle:text-[#F0E8D8]`}
    >
      <ChronicleHeader
        activeRoute="power"
        worldTheme={worldTheme}
        onChangeWorldTheme={handleChangeWorldTheme}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8">
        {/* 頂部導覽麵包屑與快速切換 */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#DFCBB0] castle:text-[#C5B9D8]">
          <div className="flex items-center gap-2">
            <Link
              href={buildHref('/')}
              className="inline-flex items-center gap-1 hover:text-white hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>返回《島嶼編年史》</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#F8D68D] castle:text-[#F2D591]">
              VOL. 02 島嶼電流（預覽版）
            </span>
          </div>
          <Link
            href={buildHref('/air')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C79A4B]/55 bg-[#2A1D13]/85 px-3 py-1 font-medium text-[#FCE5B2] hover:border-[#F5CF7B] castle:border-[#6B548A] castle:bg-[#1E1630] castle:text-[#F2D591]"
          >
            <Wind className="h-3.5 w-3.5" aria-hidden="true" />
            <span>前往 VOL. 01《島嶼氣息》對照空品</span>
          </Link>
        </div>

        {/* 視覺橫幅：臺灣能源電流立體紙雕地圖 */}
        <section
          aria-label="島嶼電流專頁主視覺"
          className="desk-cardstock overflow-hidden rounded-2xl"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="relative min-h-[250px] bg-[#1C140E] sm:min-h-[320px] lg:col-span-7 castle:bg-[#0F0B18]">
              <Image
                src={heroImgFailed ? '/og-cover.jpg' : '/og-power.png'}
                alt="島嶼電流 — 臺灣發電配比、離岸風機、太陽能板與金色輸電網立體紙雕地圖"
                fill
                priority
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="object-cover"
                data-testid="power-hero-image"
              />
              <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-[#E2B765]/75 bg-[#231810]/88 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-[#F8D68D]">
                  VOL. 02 · POWER ATLAS
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#D49A42]/75 bg-[#3D2712]/90 px-2.5 py-1 text-xs font-semibold text-[#FCE2A6] castle:border-[#B89962]/75 castle:bg-[#2C1E42]/92">
                  <Compass className="h-3 w-3" aria-hidden="true" />
                  企劃開發中・預覽版
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-md border border-[#D49A42]/60 bg-[#F7E9CE] px-2.5 py-1 text-xs font-semibold text-[#7A4913] castle:border-[#765D98] castle:bg-[#241B38] castle:text-[#F2D591]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>臺灣電力結構・能源轉型・空品連動</span>
                </div>
                <h1 className="mt-3.5 font-serif text-2xl font-bold leading-snug text-[#2E2015] sm:text-3xl [text-wrap:balance] castle:text-[#F7ECD6]">
                  島嶼電流 — 拆解全臺發電結構與十年能源轉型軌跡
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[#574738] castle:text-[#CEC3DE]">
                  本頁為《島嶼電流》正式地圖的前導預覽版，彙整台灣電力公司公開發電結構基準與 7 座大型火力發電廠運轉／減煤檔案，為下一階段完整「立體電網地圖」與「日夜鴨子曲線」奠定基礎。
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={buildHref('/air?tab=terms&sub=trends&county=臺中市')}
                  data-testid="power-to-air-trends-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#C99B4E] bg-[#352418] px-4 py-2.5 text-xs font-bold text-[#FCE9C3] hover:bg-[#493222] castle:border-[#C9A66B] castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#4A346E]"
                >
                  <TrendingDown className="h-4 w-4 text-[#F5C76B]" aria-hidden="true" />
                  <span>在《島嶼氣息》對照台中電廠減煤與 PM2.5</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 全臺即時電力結構預覽卡 */}
        <section
          aria-label="全臺即時電力結構預覽"
          data-testid="power-mix-preview-card"
          className="desk-cardstock mt-6 rounded-2xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DFD1B8] pb-4 castle:border-[#3D3152]">
            <div>
              <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#2E2015] castle:text-[#F5E6C8]">
                <Zap className="h-5 w-5 text-[#B45309] castle:text-[#F5C76B]" aria-hidden="true" />
                <span>全臺即時電力結構預覽（核能／燃煤／燃氣／風力／太陽能／水力／儲能）</span>
              </h2>
              <p className="mt-1 text-xs text-[#6D5C4B] castle:text-[#BEB2D1]">
                依台灣電力公司各機組即時發電量（001.json）與能源結構分類建置之示範基準；可切換日間與夜間負載對照光電與儲能調度差異。
              </p>
            </div>

            <div
              role="group"
              aria-label="切換日夜負載示範時段"
              className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 text-xs castle:border-[#4A3C63] castle:bg-[#141020]"
            >
              <button
                type="button"
                onClick={() => setSlotMode('day_peak')}
                aria-pressed={slotMode === 'day_peak'}
                data-testid="power-slot-day"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                  slotMode === 'day_peak'
                    ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:bg-[#3A2857] castle:text-[#F6E2B3]'
                    : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F5EFE2]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>日間光電尖峰</span>
              </button>
              <button
                type="button"
                onClick={() => setSlotMode('night_peak')}
                aria-pressed={slotMode === 'night_peak'}
                data-testid="power-slot-night"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                  slotMode === 'night_peak'
                    ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:bg-[#3A2857] castle:text-[#F6E2B3]'
                    : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F5EFE2]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>夜間負載尖峰</span>
              </button>
            </div>
          </div>

          {/* 總負載與備轉容量指標列 */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] px-4 py-3 castle:border-[#42355A] castle:bg-[#181326]">
              <div className="text-[11px] font-medium text-[#6D5C4B] castle:text-[#B4A7C9]">
                目前示範時段
              </div>
              <div className="mt-1 font-serif text-base font-bold text-[#332419] castle:text-[#F5EFE2]">
                {activeMix.label} · {activeMix.timeLabel}
              </div>
            </div>
            <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] px-4 py-3 castle:border-[#42355A] castle:bg-[#181326]">
              <div className="text-[11px] font-medium text-[#6D5C4B] castle:text-[#B4A7C9]">
                全臺系統總用電負載
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[#332419] tabular-nums castle:text-[#F2D591]">
                {activeMix.totalLoadMW.toLocaleString()} <span className="text-xs font-normal">MW</span>
              </div>
            </div>
            <div className="rounded-xl border border-[#BBD9C2] bg-[#EAF5ED] px-4 py-3 castle:border-[#245C4B] castle:bg-[#112A24]">
              <div className="text-[11px] font-semibold text-[#1F5C38] castle:text-[#6EE7B7]">
                預估備轉容量率
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[#1B4F30] tabular-nums castle:text-[#A7F3D0]">
                {activeMix.reserveMarginPct.toFixed(1)}%{' '}
                <span className="text-xs font-medium">（供電充裕）</span>
              </div>
            </div>
          </div>

          {/* 堆疊占比長條圖 */}
          <div className="mt-5">
            <div
              className="flex h-6 w-full overflow-hidden rounded-full border border-[#CFC0A5] bg-[#EAE0CE] castle:border-[#493B61] castle:bg-[#231B36]"
              role="img"
              aria-label={`全臺電力結構占比：${activeMix.slices.map((s) => `${s.label} ${s.pct}%`).join('、')}`}
            >
              {activeMix.slices
                .filter((s) => s.pct > 0)
                .map((slice) => (
                  <div
                    key={slice.id}
                    style={{
                      width: `${slice.pct}%`,
                      backgroundColor: isCastle ? slice.castleColor : slice.color,
                    }}
                    title={`${slice.label} ${slice.pct}%（${slice.mw.toLocaleString()} MW）`}
                    className="h-full border-r border-white/25 last:border-r-0 transition-all duration-300"
                  />
                ))}
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[#574738] castle:text-[#CEC3DE]">
              {activeMix.insight}
            </p>
          </div>

          {/* 7 類能源結構詳細小卡 */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {activeMix.slices.map((slice) => {
              const dotColor = isCastle ? slice.castleColor : slice.color;
              return (
                <div
                  key={slice.id}
                  className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-3 castle:border-[#42355A] castle:bg-[#191426]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#332419] castle:text-[#F0E8D8]">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      {slice.label}
                    </span>
                  </div>
                  <div className="mt-1.5 font-mono text-lg font-bold text-[#332419] tabular-nums castle:text-[#F5EFE2]">
                    {slice.pct.toFixed(1)}%
                  </div>
                  <div className="font-mono text-[11px] text-[#7A6855] tabular-nums castle:text-[#B4A7C9]">
                    {slice.mw.toLocaleString()} MW
                  </div>
                  <p className="mt-1.5 text-[10px] leading-snug text-[#6D5C4B] castle:text-[#AEA1C4]">
                    {slice.note}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 全臺 7 座大型火力發電廠現況與減煤檔案速覽 */}
        <section
          aria-label="全臺大型火力發電廠運轉與減煤檔案"
          className="desk-cardstock mt-6 rounded-2xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD1B8] pb-3 castle:border-[#3D3152]">
            <div className="flex items-center gap-2">
              <Factory
                className="h-5 w-5 text-[#8C5E22] castle:text-[#E5C17A]"
                aria-hidden="true"
              />
              <h2 className="font-serif text-lg font-bold text-[#2E2015] castle:text-[#F5E6C8]">
                7 座主要火力發電廠基準負載與減煤轉型檔案
              </h2>
            </div>
            <span className="text-xs text-[#6D5C4B] castle:text-[#BEB2D1]">
              與《島嶼氣息》同步連動之電廠基準資料
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {plantSummaries.map((plant) => (
              <div
                key={plant.id}
                className="flex flex-col justify-between rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-4 castle:border-[#42355A] castle:bg-[#191426]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 font-serif text-base font-bold text-[#332419] castle:text-[#F2D591]">
                        <Flame
                          className="h-4 w-4 text-[#B4533C] castle:text-[#FF8A75]"
                          aria-hidden="true"
                        />
                        <span>{plant.name}</span>
                      </h3>
                      <p className="mt-0.5 text-xs text-[#6D5C4B] castle:text-[#B4A7C9]">
                        {plant.county} · {plant.fuel} · {plant.capacityMW.toLocaleString()} MW
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#D8C8AE] bg-[#F5ECDB] px-2 py-0.5 font-mono text-xs font-semibold text-[#332419] tabular-nums castle:border-[#534370] castle:bg-[#241B38] castle:text-[#F5EFE2]">
                      <Gauge className="h-3 w-3 text-[#8C5E22] castle:text-[#E5C17A]" aria-hidden="true" />
                      {plant.defaultLoadPct}%
                    </span>
                  </div>

                  {plant.history ? (
                    <div className="mt-3 rounded-lg border border-[#E5D8C2] bg-[#FAF3E4] p-2.5 text-xs castle:border-[#3A2F50] castle:bg-[#141020]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#6D5C4B] castle:text-[#B4A7C9]">
                          較 {plant.history.peakYear} 高峰累積減煤
                        </span>
                        <span className="font-mono font-bold text-[#256D3F] tabular-nums castle:text-[#6EE7B7]">
                          {plant.history.coalDeltaMt < 0
                            ? `${plant.history.coalDeltaMt} 萬公噸 (-${plant.history.coalReductionPct}%)`
                            : '以高效超超臨界減排為主'}
                        </span>
                      </div>
                      {plant.history.latestMilestones[0] && (
                        <p className="mt-1.5 text-[11px] leading-snug text-[#574738] castle:text-[#CEC3DE]">
                          最新里程碑（{plant.history.latestMilestones[0].year}）：
                          {plant.history.latestMilestones[0].title}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-lg border border-[#D6E6DD] bg-[#EFF7F2] p-2.5 text-xs text-[#2B5D44] castle:border-[#245C4B] castle:bg-[#112A24] castle:text-[#86EFAC]">
                      以天然氣複循環發電為主，屬以氣換煤之低碳排與低粒狀物關鍵調節電廠。
                    </div>
                  )}
                </div>

                <div className="mt-3 flex justify-end">
                  <Link
                    href={buildHref(`/air?tab=terms&sub=trends&county=${encodeURIComponent(plant.county)}`)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A3B1E] hover:underline castle:text-[#E8C984]"
                  >
                    <span>在《島嶼氣息》檢視 {plant.county} 歷年趨勢</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* VOL. 02 即將推出功能預告 */}
        <section aria-label="即將推出功能預告" className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="desk-cardstock rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-serif text-base font-bold text-[#2E2015] castle:text-[#F2D591]">
                <SlidersHorizontal
                  className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A]"
                  aria-hidden="true"
                />
                <span>功能預告 1：跨年度能源轉型拉簾對比</span>
              </div>
              <span className="rounded-md bg-[#F2E5CC] px-2 py-0.5 text-[11px] font-semibold text-[#7A4913] castle:bg-[#2A203E] castle:text-[#E8C984]">
                企劃建置中
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#574738] castle:text-[#CEC3DE]">
              延續《島嶼氣息》廣受好評的黃銅拉簾互動舞台，左右拖曳即可直觀對照 2016 年與 2026 年全臺發電裝置分佈——看離岸風機如何從無到有沿彰化海岸展開、中南部太陽光電案場與燃氣機組如何逐步接棒燃煤基載。
            </p>
          </div>

          <div className="desk-cardstock rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-serif text-base font-bold text-[#2E2015] castle:text-[#F2D591]">
                <Activity
                  className="h-4 w-4 text-[#3C6E91] castle:text-[#60A5FA]"
                  aria-hidden="true"
                />
                <span>功能預告 2：24 小時日夜鴨子曲線與儲能調度</span>
              </div>
              <span className="rounded-md bg-[#F2E5CC] px-2 py-0.5 text-[11px] font-semibold text-[#7A4913] castle:bg-[#2A203E] castle:text-[#E8C984]">
                企劃建置中
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#574738] castle:text-[#CEC3DE]">
              以 24 小時逐時堆疊曲線拆解「總負載」與「扣除再生能源後之淨負載（鴨子曲線）」，同步標示午後日落斜坡段中燃氣、抽蓄水力（明潭／大觀）與併網儲能電池如何即時補位。
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#6D5C4B] castle:text-[#B4A7C9]">
              <span className="inline-flex items-center gap-1">
                <Sun className="h-3 w-3 text-[#D49A2A]" aria-hidden="true" />
                光電午間削峰
              </span>
              <span className="inline-flex items-center gap-1">
                <Droplets className="h-3 w-3 text-[#3C6E91]" aria-hidden="true" />
                抽蓄水力儲放
              </span>
              <span className="inline-flex items-center gap-1">
                <BatteryCharging className="h-3 w-3 text-[#2E6B52]" aria-hidden="true" />
                儲能系統調頻
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-10 border-t border-[#4B3727]/80 bg-[#1E150F]/85 castle:border-[#493B61]/85 castle:bg-[#0D0A16]/92">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-[#BBA78E] sm:px-6 castle:text-[#A89BB8]">
          <span>島嶼電流（VOL. 02 預覽版）· 屬《島嶼編年史 Chronicle-TW》開源圖誌系列</span>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={buildHref('/')} className="hover:text-[#FAF0DD] hover:underline">
              返回島嶼編年史
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              href={buildHref('/air')}
              className="text-[#F4CF82] hover:underline castle:text-[#E8C984]"
            >
              前往《島嶼氣息》
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
