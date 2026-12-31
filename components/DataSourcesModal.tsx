'use client';

import React, { useEffect } from 'react';
import {
  BookOpen,
  Calculator,
  Database,
  ExternalLink,
  FlaskConical,
  Info,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';
import ThemeCoverImage from '@/components/ThemeCoverImage';
import { DATA_INDEX } from '@/lib/dataset';
import { formatTaipeiDisplayTime } from '@/lib/freshness';
import type { WorldThemeId } from '@/lib/types';

interface DataSourcesModalProps {
  open: boolean;
  onClose: () => void;
  worldTheme?: WorldThemeId;
  dataMode?: 'seed' | 'live';
  lastUpdated?: string;
  sourceUpdatedAt?: string | null;
  fetchedAt?: string | null;
  isFallback?: boolean;
}

const OFFICIAL_SOURCES = [
  {
    name: '環境部環境資料開放平臺 — 空氣品質指標即時監測 (aqx_p_432)',
    cadence: '每小時更新（整點後約 15 分同步）',
    url: 'https://data.moenv.gov.tw/dataset/detail/aqx_p_432',
    desc: '提供全臺 70 餘座一般、交通、工業及背景空氣品質監測站之 AQI、PM2.5、PM10、O3、NO2、SO2、CO 與風向風速觀測。',
  },
  {
    name: '環境部空氣品質監測網 — 歷年監測資料（2008–2025）',
    cadence: '環境部公布整年資料後更新',
    url: 'https://airtw.moenv.gov.tw/',
    desc: '作為「首長任期空品比較」跨屆平均濃度、AQI>100／>150 超標天數與全國／同空品區基準線之歷史彙整依據。',
  },
  {
    name: '環境部空氣污染物排放清冊 (TEDS 13.0)',
    cadence: '依環境部清冊改版週期更新',
    url: 'https://teds.moenv.gov.tw/',
    desc: '提供全臺 22 縣市點源（發電廠／大型工廠）、線源（汽機車／柴油車）與面源（餐飲／營建／揚塵）之排放結構比例。',
  },
  {
    name: '台灣電力公司 — 各機組即時發電量開放資料 (d006001/001.json)',
    cadence: '每 10 分鐘更新（免金鑰公開資料）',
    url: 'https://www.taipower.com.tw/d006/loadGraph/loadGraph/data/genary.json',
    desc: '呈現林口、大潭、通霄、台中、麥寮、興達、大林等 7 座大型火力發電廠之運轉負載百分比，搭配測站風向判斷上下風關聯。',
  },
];

export default function DataSourcesModal({
  open,
  onClose,
  worldTheme = 'papercraft',
  dataMode,
  lastUpdated,
  sourceUpdatedAt,
  fetchedAt,
  isFallback = false,
}: DataSourcesModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const hasDynamicProps =
    dataMode !== undefined ||
    lastUpdated !== undefined ||
    sourceUpdatedAt !== undefined ||
    fetchedAt !== undefined;
  const effectiveDataMode = dataMode ?? DATA_INDEX.dataMode ?? 'seed';
  const isSeedMode = effectiveDataMode === 'seed';
  const effectiveSourceUpdated = hasDynamicProps
    ? formatTaipeiDisplayTime(sourceUpdatedAt, 'datetime')
    : formatTaipeiDisplayTime(DATA_INDEX.sourceUpdatedAt, 'datetime');
  const effectiveFetched = hasDynamicProps
    ? formatTaipeiDisplayTime(fetchedAt, 'datetime')
    : formatTaipeiDisplayTime(DATA_INDEX.fetchedAt, 'datetime');
  const effectiveLastUpdated = hasDynamicProps
    ? formatTaipeiDisplayTime(lastUpdated, 'datetime')
    : formatTaipeiDisplayTime(DATA_INDEX.lastUpdated, 'datetime');
  const timeLines = [
    effectiveSourceUpdated ? `來源發布時間：${effectiveSourceUpdated}` : null,
    effectiveFetched ? `排程時間：${effectiveFetched}` : null,
    effectiveLastUpdated ? `資料基準時間：${effectiveLastUpdated}` : null,
  ].filter((line): line is string => Boolean(line));
  const showWarningTone = isSeedMode || isFallback;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140D08]/75 p-4 castle:bg-[#06040C]/82 storybook:bg-[#3D525E]/45 wuxia:bg-[#1F2426]/55 xianxia:bg-[#07111A]/82"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-sources-modal-title"
      data-testid="data-sources-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="desk-cardstock relative max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-5 sm:p-6 text-[#2C241D] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DFD1B8] pb-3.5 castle:border-[#53446D] storybook:border-[#D7C8B4] wuxia:border-[#CFC5B3] xianxia:border-[#2A4C5E]">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4.5 w-4.5 text-[#9A3412] castle:text-[#E6C687] storybook:text-[#4E6B58] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]" aria-hidden="true" />
              <h2
                id="data-sources-modal-title"
                className="font-serif text-lg font-bold text-[#332419] castle:text-[#F5EAD5] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]"
              >
                關於島嶼氣息・資料來源與科學公式手札
              </h2>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-[#6D5C4B] castle:text-[#C4B8D4] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              公開專案授權、官方開放資料與健康風險換算公式。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉資料來源與公式手札"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#CBBBA0] bg-[#FFFBF2] text-[#332419] hover:bg-[#EFE5D3] transition-colors castle:border-[#6A5842] castle:bg-[#221A34] castle:text-[#F0E8D8] castle:hover:bg-[#312649] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] storybook:hover:bg-[#E7F0EA] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#D8B872]/55 xianxia:bg-[#173040] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1E3F52]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-left text-sm leading-relaxed tracking-[0.02em]">
          {/* Project Cover Banner & MIT Open-Source Introduction */}
          <div className="overflow-hidden rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] shadow-xs castle:border-[#5B4B77] castle:bg-[#1B152A] storybook:border-[#D7C8B4] storybook:bg-[#FAF5EB] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:shadow-none xianxia:border-[#2E5466] xianxia:bg-[#132634]">
            <div className="relative aspect-[1200/520] w-full overflow-hidden border-b border-[#E5D8C0] bg-[#241A13] castle:border-[#493D63] castle:bg-[#100C1A] storybook:border-[#D7C8B4] storybook:bg-[#DCE8EE] wuxia:border-[#CFC5B3] wuxia:bg-[#E9E1D2] xianxia:border-[#2A4C5E] xianxia:bg-[#0F1D28]">
              <ThemeCoverImage
                worldTheme={worldTheme}
                slot="airCover"
                sizes="(max-width: 768px) 100vw, 720px"
                imageClassName="object-cover object-center"
                testId="modal-og-cover-img"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#19110B]/88 via-[#19110B]/45 to-transparent px-4 py-3 text-[#FAF1DF] castle:from-[#0C0817]/90 castle:via-[#0C0817]/48 storybook:from-[#3D2E25]/82 storybook:via-[#3D2E25]/36 wuxia:from-[#1F2426]/86 wuxia:via-[#1F2426]/42 xianxia:from-[#0A1721]/92 xianxia:via-[#0A1721]/48">
                <div className="font-serif text-base font-bold tracking-wide sm:text-lg">
                  島嶼氣息（Chronicle-TW）
                </div>
                <div className="mt-0.5 text-[0.8125rem] text-[#EBD9B7] storybook:text-[#FAF5EB] wuxia:text-[#F3EEE3] xianxia:text-[#EFF6F6]">
                  臺灣空品立體紙雕視覺化・暖光紙雕・惡靈古堡・童話繪本・水墨江湖・仙俠御劍五世界觀
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-2.5 px-3.5 py-3 text-[0.875rem] text-[#5C4B3B] castle:text-[#C5BACF] xianxia:text-[#CBE0E3]">
              <div className="flex min-w-0 flex-1 items-start gap-2">
                <Scale className="mt-0.5 h-4 w-4 shrink-0 text-[#8C5E22] castle:text-[#D8B878] xianxia:text-[#F2C96B]" aria-hidden="true" />
                <p className="min-w-0">
                  <strong className="text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">雙軌開源授權：</strong>
                  原始碼採 <span className="font-mono font-semibold text-[#8C5A21] castle:text-[#E6C687] xianxia:text-[#F2C96B]">MIT License</span>；環境部、台電與內政部資料依 OGDL 1.0 使用並標明出處。本平台為非官方科普專案，數據採公開資料客觀呈現。
                </p>
              </div>
            </div>
          </div>

          {/* Current Mode Banner */}
          <div
            data-testid="data-sources-mode-banner"
            className={`flex flex-wrap items-start gap-2.5 rounded-xl border px-3.5 py-2.5 ${
              showWarningTone
                ? 'border-[#C99A49]/60 bg-[#FBF2DF] text-[#5E3E12] castle:border-[#B89962]/70 castle:bg-[#2B2014] castle:text-[#F6DFB0] storybook:border-[#C99A49]/60 storybook:bg-[#FBF3DC] storybook:text-[#5C3D12] wuxia:border-[#B68438]/55 wuxia:bg-[#F6EFE2] wuxia:text-[#5E3E12] xianxia:border-[#D8B872]/65 xianxia:bg-[#1A3342] xianxia:text-[#F7E3AA]'
                : 'border-[#2E6B52]/45 bg-[#E6F4E8] text-[#1F5633] castle:border-[#3C9D78]/70 castle:bg-[#132E25] castle:text-[#9AF0CD] storybook:border-[#4E6B58]/50 storybook:bg-[#E7F0EA] storybook:text-[#234732] wuxia:border-[#4D7A6E]/55 wuxia:bg-[#E8F0ED] wuxia:text-[#1F4A3D] xianxia:border-[#47B89B]/65 xianxia:bg-[#12363C] xianxia:text-[#CCF5E8]'
            }`}
          >
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {isFallback
                  ? isSeedMode
                    ? '目前運行模式：遠端無法連線，目前使用內建示範資料 (seed)'
                    : '目前運行模式：遠端無法連線，暫保留已載入即時資料 (live)'
                  : isSeedMode
                    ? '目前運行模式：擬真示範資料模式 (seed)'
                    : '目前運行模式：即時官方資料同步模式 (live)'}
              </div>
              <p className="mt-0.5 text-[0.875rem] opacity-90">
                {isFallback && isSeedMode
                  ? '遠端即時索引暫時無法連線，改用內建 22 縣市與 50 測站之示範觀測資料。'
                  : isFallback
                    ? '遠端即時索引暫時無法連線，目前顯示先前已同步之官方觀測資料。'
                    : isSeedMode
                      ? '目前讀取內建 22 縣市與 50 測站之示範觀測資料（結構 100% 相容環境部與台電官方格式）。'
                      : '已同步最新官方觀測資料（以下時間均為臺北時間）。'}
              </p>
              {timeLines.length > 0 && (
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[0.8125rem] opacity-90">
                  {timeLines.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </p>
              )}
            </div>
          </div>

          {/* Section 1: Official Open Data Links */}
          <section>
            <div className="mb-2.5 flex items-center gap-1.5 font-serif text-base font-bold text-[#332419] castle:text-[#F5EAD5] xianxia:text-[#EFF6F6]">
              <Database className="h-4 w-4 text-[#8C5E22] castle:text-[#D8B878] xianxia:text-[#F2C96B]" aria-hidden="true" />
              <h3>一、官方開放資料來源</h3>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {OFFICIAL_SOURCES.map((src) => (
                <a
                  key={src.name}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 transition-colors hover:border-[#B3833A] hover:bg-[#FAF2E2] castle:border-[#4D3F68] castle:bg-[#1D162D] castle:hover:border-[#B89962] castle:hover:bg-[#261D3B] xianxia:border-[#2C5063] xianxia:bg-[#152B39] xianxia:hover:border-[#D8B872] xianxia:hover:bg-[#1B3748]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#332419] group-hover:text-[#9A3412] castle:text-[#F0E8D8] castle:group-hover:text-[#F6E2B3] xianxia:text-[#EFF6F6] xianxia:group-hover:text-[#F2C96B]">
                      {src.name}
                    </span>
                    <ExternalLink
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A755E] group-hover:text-[#9A3412] castle:text-[#A89CC0] castle:group-hover:text-[#E6C687] xianxia:text-[#B9D3D6] xianxia:group-hover:text-[#F2C96B]"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-1 font-mono text-[0.8125rem] font-medium text-[#8C5A21] castle:text-[#D8B878] xianxia:text-[#7CE0C3]">
                    更新頻率：{src.cadence}
                  </div>
                  <p className="mt-1 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">{src.desc}</p>
                </a>
              ))}
            </div>
          </section>

          {/* Section 2: Citizen Formulas */}
          <section>
            <div className="mb-2.5 flex items-center gap-1.5 font-serif text-base font-bold text-[#332419] castle:text-[#F5EAD5] xianxia:text-[#EFF6F6]">
              <Calculator className="h-4 w-4 text-[#2E6B52] castle:text-[#6EE7B7] xianxia:text-[#47B89B]" aria-hidden="true" />
              <h3>二、民眾體感指標與科學換算公式</h3>
            </div>
            <div className="space-y-2.5">
              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4D3F68] castle:bg-[#1D162D] xianxia:border-[#2C5063] xianxia:bg-[#152B39]">
                <div className="font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                  1. 加拿大官方健康風險指標 AQHI（1–10+ 分）
                </div>
                <p className="mt-1 text-[0.875rem] text-[#5C4B3B] castle:text-[#C5BACF] xianxia:text-[#CBE0E3]">
                  累加臭氧 (O3)、二氧化氮 (NO2) 與 PM2.5 的複合健康風險：
                </p>
                <div className="mt-2 overflow-x-auto rounded-lg border border-[#E5D8C0] bg-[#F6EFE1] px-3 py-2 font-mono text-[0.8125rem] text-[#332419] castle:border-[#5C4C78] castle:bg-[#120D1D] castle:text-[#E6C687] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29] xianxia:text-[#F2C96B]">
                  AQHI = (1000 / 10.4) × [ (exp(0.000537 × O3) - 1) + (exp(0.000871 × NO2) - 1) +
                  (exp(0.000487 × PM2.5) - 1) ]
                </div>
                <div className="mt-1.5 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
                  分級：1–3 低風險 ｜ 4–6 中風險 ｜ 7–9 高風險 ｜ 10+ 極高風險
                </div>
              </div>

              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4D3F68] castle:bg-[#1D162D] xianxia:border-[#2C5063] xianxia:bg-[#152B39]">
                <div className="font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                  2. 好空氣分數（0–100 分，越高越清新）
                </div>
                <div className="mt-1.5 rounded-lg border border-[#E5D8C0] bg-[#F6EFE1] px-3 py-2 font-mono text-[0.8125rem] text-[#332419] castle:border-[#5C4C78] castle:bg-[#120D1D] castle:text-[#E6C687] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29] xianxia:text-[#F2C96B]">
                  Score = clamp(round(108 - AQHI × 8.2), 0, 100)
                </div>
                <div className="mt-1.5 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
                  分級：90+ 森林清新 ｜ 70–89 舒適宜人 ｜ 60–69 尚可留意（60 分及格線）｜ 59 以下 空污警戒
                </div>
              </div>

              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4D3F68] castle:bg-[#1D162D] xianxia:border-[#2C5063] xianxia:bg-[#152B39]">
                <div className="font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                  3. Berkeley Earth 等效吸菸支數（支／日）與科普免責聲明
                </div>
                <div className="mt-1.5 rounded-lg border border-[#E5D8C0] bg-[#F6EFE1] px-3 py-2 font-mono text-[0.8125rem] text-[#332419] castle:border-[#5C4C78] castle:bg-[#120D1D] castle:text-[#E6C687] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29] xianxia:text-[#F2C96B]">
                  cigsPerDay = round(PM2.5 / 22, 1)
                </div>
                <p className="mt-1.5 text-[0.875rem] text-[#6D5C4B] castle:text-[#BDB2CD] xianxia:text-[#CBE0E3]">
                  連續 24 小時處於 PM2.5 約 22 µg/m³ 之群體風險約相當於 1 支香菸。
                  <strong className="text-[#8E3C1F] castle:text-[#FF9EAA] xianxia:text-[#FFAE99]">
                    僅供科普風險溝通參考，非個人醫療診斷。
                  </strong>
                </p>
              </div>

              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4D3F68] castle:bg-[#1D162D] xianxia:border-[#2C5063] xianxia:bg-[#152B39]">
                <div className="font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                  4. 四大生活行動紅綠燈門檻
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 text-[0.8125rem] text-[#5C4B3B] castle:text-[#C5BACF] xianxia:text-[#CBE0E3]">
                  <div className="rounded-lg bg-[#F7F1E4] px-3 py-2 castle:bg-[#140F21] xianxia:bg-[#10222E]">
                    <strong className="text-[#332419] castle:text-[#E6C687] xianxia:text-[#F2C96B]">戶外慢跑：</strong>
                    AQHI ≤ 4 且 O3 ≤ 65 綠燈；AQHI ≤ 6.5 且 O3 ≤ 85 黃燈；其餘紅燈。
                  </div>
                  <div className="rounded-lg bg-[#F7F1E4] px-3 py-2 castle:bg-[#140F21] xianxia:bg-[#10222E]">
                    <strong className="text-[#332419] castle:text-[#E6C687] xianxia:text-[#F2C96B]">開窗通風：</strong>
                    PM2.5 ≤ 20 且 AQHI ≤ 4.5 綠燈；PM2.5 ≤ 35 且 AQHI ≤ 6.5 黃燈；其餘紅燈。
                  </div>
                  <div className="rounded-lg bg-[#F7F1E4] px-3 py-2 castle:bg-[#140F21] xianxia:bg-[#10222E]">
                    <strong className="text-[#332419] castle:text-[#E6C687] xianxia:text-[#F2C96B]">孩童與過敏族：</strong>
                    AQHI ≤ 3.5 綠燈；3.6–5.5 黃燈；&gt; 5.5 紅燈。
                  </div>
                  <div className="rounded-lg bg-[#F7F1E4] px-3 py-2 castle:bg-[#140F21] xianxia:bg-[#10222E]">
                    <strong className="text-[#332419] castle:text-[#E6C687] xianxia:text-[#F2C96B]">戶外曬衣：</strong>
                    PM2.5 ≤ 25 且 PM10 ≤ 65 綠燈；PM2.5 ≤ 45 且 PM10 ≤ 110 黃燈；其餘紅燈。
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: Data Hygiene */}
          <section className="rounded-xl border border-[#DFD1B8] bg-[#F7EFE0] p-3.5 castle:border-[#53446D] castle:bg-[#191327] xianxia:border-[#2C5063] xianxia:bg-[#122532]">
            <div className="flex items-center gap-1.5 font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
              <ShieldCheck className="h-4 w-4 text-[#3B6253] castle:text-[#6EE7B7] xianxia:text-[#47B89B]" aria-hidden="true" />
              <h3>三、儀器無效值過濾與統計品質規則</h3>
            </div>
            <p className="mt-1 text-[0.875rem] text-[#5C4B3B] castle:text-[#C5BACF] xianxia:text-[#CBE0E3]">
              自動剔除儀器檢核標記（
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3] xianxia:bg-[#1B3A4B] xianxia:text-[#F2C96B]">#</code>、
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3] xianxia:bg-[#1B3A4B] xianxia:text-[#F2C96B]">*</code>、
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3] xianxia:bg-[#1B3A4B] xianxia:text-[#F2C96B]">x</code>、
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3] xianxia:bg-[#1B3A4B] xianxia:text-[#F2C96B]">A</code>、
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3] xianxia:bg-[#1B3A4B] xianxia:text-[#F2C96B]">-</code>
              ）與負值；API 維護時保留前一有效檔案。
            </p>
          </section>
        </div>

        {/* Footer Close */}
        <div className="mt-5 flex items-center justify-between border-t border-[#DFD1B8] pt-3.5 castle:border-[#53446D] storybook:border-[#D7C8B4] wuxia:border-[#CFC5B3] xianxia:border-[#2A4C5E]">
          <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BDB2CD] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            <Info className="h-3.5 w-3.5 text-[#8C5E22] castle:text-[#D8B878] storybook:text-[#4E6B58] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]" aria-hidden="true" />
            按 ESC 或點擊背景皆可關閉視窗
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#352418] px-4 py-2 text-sm font-semibold text-[#FCEAC6] hover:bg-[#493424] transition-colors castle:border castle:border-[#C9A66B]/85 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#4B346E] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:hover:bg-[#3D5746] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#B83B2E] xianxia:border xianxia:border-[#D8B872] xianxia:bg-[#1D4854] xianxia:text-[#F7E3AA] xianxia:hover:bg-[#255C6B]"
          >
            我瞭解了
          </button>
        </div>
      </div>
    </div>
  );
}
