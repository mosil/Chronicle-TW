'use client';

import React, { useEffect } from 'react';
import Image from 'next/image';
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
import { DATA_INDEX } from '@/lib/dataset';

interface DataSourcesModalProps {
  open: boolean;
  onClose: () => void;
}

const OFFICIAL_SOURCES = [
  {
    name: '環境部環境資料開放平臺 — 空氣品質指標即時監測 (aqx_p_432)',
    cadence: '每小時更新（整點後約 15 分同步）',
    url: 'https://data.moenv.gov.tw/dataset/detail/aqx_p_432',
    desc: '提供全臺 70 餘座一般、交通、工業及背景空氣品質監測站之 AQI、PM2.5、PM10、O3、NO2、SO2、CO 與風向風速觀測。',
  },
  {
    name: '環境部空氣品質監測網 — 歷年逐時與月報監測資料（2014–2026）',
    cadence: '每月 1 日自動彙整結算',
    url: 'https://airtw.moenv.gov.tw/',
    desc: '作為「首長任期對決」跨屆平均濃度、AQI>100／>150 超標天數與全國／同空品區基準線之歷史彙整依據。',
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

export default function DataSourcesModal({ open, onClose }: DataSourcesModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isSeedMode = (DATA_INDEX.dataMode ?? 'seed') === 'seed';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140D08]/75 p-4 castle:bg-[#06040C]/82"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-sources-modal-title"
      data-testid="data-sources-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="desk-cardstock relative max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-5 sm:p-6 text-[#2C241D] castle:text-[#F0E8D8]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DFD1B8] pb-3.5 castle:border-[#53446D]">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4.5 w-4.5 text-[#9A3412] castle:text-[#E6C687]" aria-hidden="true" />
              <h2
                id="data-sources-modal-title"
                className="font-serif text-lg font-bold text-[#332419] castle:text-[#F5EAD5]"
              >
                關於島嶼氣息・資料來源與科學公式手札
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#6D5C4B] castle:text-[#C4B8D4]">
              完整公開本平台之專案理念、MIT 開源授權、官方開放資料接口與民眾體感健康風險計算方法。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉資料來源與公式手札"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#CBBBA0] bg-[#FFFBF2] text-[#332419] hover:bg-[#EFE5D3] transition-colors castle:border-[#6A5842] castle:bg-[#221A34] castle:text-[#F0E8D8] castle:hover:bg-[#312649]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-xs leading-relaxed">
          {/* Project Cover Banner & MIT Open-Source Introduction */}
          <div className="overflow-hidden rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] shadow-xs castle:border-[#5B4B77] castle:bg-[#1B152A]">
            <div className="relative aspect-[1200/520] w-full overflow-hidden border-b border-[#E5D8C0] bg-[#241A13] castle:border-[#493D63]">
              <Image
                src="/og-cover.jpg"
                alt="島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台封面插畫"
                fill
                sizes="(max-width: 768px) 100vw, 720px"
                referrerPolicy="no-referrer"
                className="object-cover object-center"
                data-testid="modal-og-cover-img"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#19110B]/88 via-[#19110B]/45 to-transparent px-4 py-3 text-[#FAF1DF]">
                <div className="font-serif text-sm font-bold tracking-wide sm:text-base">
                  島嶼氣息（Chronicle-TW）
                </div>
                <div className="mt-0.5 text-[11px] text-[#EBD9B7]">
                  臺灣空品立體紙雕視覺化、暖光紙雕 ⇄ 惡靈風雙世界觀與時空比對開源平台
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-2.5 px-3.5 py-2.5 text-[11px] text-[#5C4B3B] castle:text-[#C5BACF]">
              <div className="flex min-w-0 flex-1 items-start gap-2">
                <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C5E22] castle:text-[#D8B878]" aria-hidden="true" />
                <p className="min-w-0">
                  <strong className="text-[#332419] castle:text-[#F0E8D8]">雙軌開源授權聲明：</strong>
                  本專案原始碼與原創向量視覺採 <span className="font-mono font-semibold text-[#8C5A21] castle:text-[#E6C687]">MIT License</span> 免費開源；環境部空品監測、TEDS 排放清冊、台電發電量與內政部縣市圖資皆依「政府資料開放授權條款-第 1 版 (OGDL 1.0)」使用並標明出處。本平台為非官方公民科普專案，所有指標與任期數據皆採客觀公開資料呈現，不代表任何政黨或團體立場。
                </p>
              </div>
            </div>
          </div>

          {/* Current Mode Banner */}
          <div
            className={`flex flex-wrap items-start gap-2.5 rounded-xl border px-3.5 py-2.5 ${
              isSeedMode
                ? 'border-[#C99A49]/60 bg-[#FBF2DF] text-[#5E3E12] castle:border-[#B89962]/70 castle:bg-[#2B2014] castle:text-[#F6DFB0]'
                : 'border-[#2E6B52]/45 bg-[#E6F4E8] text-[#1F5633] castle:border-[#3C9D78]/70 castle:bg-[#132E25] castle:text-[#9AF0CD]'
            }`}
          >
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {isSeedMode
                  ? '目前運行模式：擬真示範資料模式 (seed)'
                  : '目前運行模式：即時官方資料同步模式 (live)'}
              </div>
              <p className="mt-0.5 text-[11px] opacity-90">
                {isSeedMode
                  ? '為確保無須後端金鑰即可完整體驗所有時空情境，目前讀取內建 22 縣市與 50 測站之擬真示範資料（結構 100% 相容環境部與台電官方 Schema）。後續串接雲端自動化排程後即切換為即時資料模式。'
                  : `已透過靜態資料端點同步最新官方觀測資料，最新資料基準時間：${DATA_INDEX.lastUpdated.slice(0, 16).replace('T', ' ')}。`}
              </p>
            </div>
          </div>

          {/* Section 1: Official Open Data Links */}
          <section>
            <div className="mb-2.5 flex items-center gap-1.5 font-serif text-sm font-bold text-[#332419] castle:text-[#F5EAD5]">
              <Database className="h-4 w-4 text-[#8C5E22] castle:text-[#D8B878]" aria-hidden="true" />
              <h3>一、官方開放資料來源</h3>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {OFFICIAL_SOURCES.map((src) => (
                <a
                  key={src.name}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3 transition-colors hover:border-[#B3833A] hover:bg-[#FAF2E2] castle:border-[#4D3F68] castle:bg-[#1D162D] castle:hover:border-[#B89962] castle:hover:bg-[#261D3B]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#332419] group-hover:text-[#9A3412] castle:text-[#F0E8D8] castle:group-hover:text-[#F6E2B3]">
                      {src.name}
                    </span>
                    <ExternalLink
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A755E] group-hover:text-[#9A3412] castle:text-[#A89CC0] castle:group-hover:text-[#E6C687]"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-1 font-mono text-[10px] font-medium text-[#8C5A21] castle:text-[#D8B878]">
                    更新頻率：{src.cadence}
                  </div>
                  <p className="mt-1 text-[11px] text-[#6D5C4B] castle:text-[#BDB2CD]">{src.desc}</p>
                </a>
              ))}
            </div>
          </section>

          {/* Section 2: Citizen Formulas */}
          <section>
            <div className="mb-2.5 flex items-center gap-1.5 font-serif text-sm font-bold text-[#332419] castle:text-[#F5EAD5]">
              <Calculator className="h-4 w-4 text-[#2E6B52] castle:text-[#6EE7B7]" aria-hidden="true" />
              <h3>二、民眾體感指標與科學換算公式</h3>
            </div>
            <div className="space-y-2.5">
              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4D3F68] castle:bg-[#1D162D]">
                <div className="font-semibold text-[#332419] castle:text-[#F0E8D8]">
                  1. 加拿大官方健康風險指標 AQHI（1–10+ 分）
                </div>
                <p className="mt-1 text-[11px] text-[#5C4B3B] castle:text-[#C5BACF]">
                  不同於 AQI 僅取單一最高污染物，AQHI 採用流行病學超額死亡風險模型，同時累加臭氧 (O3)、二氧化氮 (NO2) 與細懸浮微粒 (PM2.5) 之複合健康衝擊：
                </p>
                <div className="mt-2 overflow-x-auto rounded-lg border border-[#E5D8C0] bg-[#F6EFE1] px-3 py-2 font-mono text-[11px] text-[#332419] castle:border-[#5C4C78] castle:bg-[#120D1D] castle:text-[#E6C687]">
                  AQHI = (1000 / 10.4) × [ (exp(0.000537 × O3) - 1) + (exp(0.000871 × NO2) - 1) +
                  (exp(0.000487 × PM2.5) - 1) ]
                </div>
                <div className="mt-1.5 text-[11px] text-[#6D5C4B] castle:text-[#BDB2CD]">
                  分級：1–3 低風險 ｜ 4–6 中風險 ｜ 7–9 高風險 ｜ 10+ 極高風險
                </div>
              </div>

              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4D3F68] castle:bg-[#1D162D]">
                <div className="font-semibold text-[#332419] castle:text-[#F0E8D8]">
                  2. 好空氣分數（0–100 分，越高越清新）
                </div>
                <div className="mt-1.5 rounded-lg border border-[#E5D8C0] bg-[#F6EFE1] px-3 py-2 font-mono text-[11px] text-[#332419] castle:border-[#5C4C78] castle:bg-[#120D1D] castle:text-[#E6C687]">
                  Score = clamp(round(108 - AQHI × 8.2), 0, 100)
                </div>
                <div className="mt-1.5 text-[11px] text-[#6D5C4B] castle:text-[#BDB2CD]">
                  分級：90+ 森林清新 ｜ 70–89 舒適宜人 ｜ 60–69 尚可留意（60 分及格線）｜ 59 以下 空污警戒
                </div>
              </div>

              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4D3F68] castle:bg-[#1D162D]">
                <div className="font-semibold text-[#332419] castle:text-[#F0E8D8]">
                  3. Berkeley Earth 等效吸菸支數（支／日）與科普免責聲明
                </div>
                <div className="mt-1.5 rounded-lg border border-[#E5D8C0] bg-[#F6EFE1] px-3 py-2 font-mono text-[11px] text-[#332419] castle:border-[#5C4C78] castle:bg-[#120D1D] castle:text-[#E6C687]">
                  cigsPerDay = round(PM2.5 / 22, 1)
                </div>
                <p className="mt-1.5 text-[11px] text-[#6D5C4B] castle:text-[#BDB2CD]">
                  依據 Berkeley Earth 研究估算：連續 24 小時處於 PM2.5 約 22 µg/m³ 環境之群體健康風險約相當於吸食 1 支香菸。
                  <strong className="text-[#8E3C1F] castle:text-[#FF9EAA]">
                    本數值為 24 小時群體暴露之流行病學科普換算，並非個人醫療診斷或精確劑量依據。
                  </strong>
                </p>
              </div>

              <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4D3F68] castle:bg-[#1D162D]">
                <div className="font-semibold text-[#332419] castle:text-[#F0E8D8]">
                  4. 四大生活行動紅綠燈門檻
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px] text-[#5C4B3B] castle:text-[#C5BACF]">
                  <div className="rounded-lg bg-[#F7F1E4] px-2.5 py-2 castle:bg-[#140F21]">
                    <strong className="text-[#332419] castle:text-[#E6C687]">戶外慢跑：</strong>
                    AQHI ≤ 4 且 O3 ≤ 65 綠燈；AQHI ≤ 6.5 且 O3 ≤ 85 黃燈；其餘紅燈。
                  </div>
                  <div className="rounded-lg bg-[#F7F1E4] px-2.5 py-2 castle:bg-[#140F21]">
                    <strong className="text-[#332419] castle:text-[#E6C687]">開窗通風：</strong>
                    PM2.5 ≤ 20 且 AQHI ≤ 4.5 綠燈；PM2.5 ≤ 35 且 AQHI ≤ 6.5 黃燈；其餘紅燈。
                  </div>
                  <div className="rounded-lg bg-[#F7F1E4] px-2.5 py-2 castle:bg-[#140F21]">
                    <strong className="text-[#332419] castle:text-[#E6C687]">孩童與過敏族：</strong>
                    AQHI ≤ 3.5 綠燈；3.6–5.5 黃燈；&gt; 5.5 紅燈。
                  </div>
                  <div className="rounded-lg bg-[#F7F1E4] px-2.5 py-2 castle:bg-[#140F21]">
                    <strong className="text-[#332419] castle:text-[#E6C687]">戶外曬衣：</strong>
                    PM2.5 ≤ 25 且 PM10 ≤ 65 綠燈；PM2.5 ≤ 45 且 PM10 ≤ 110 黃燈；其餘紅燈。
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: Data Hygiene */}
          <section className="rounded-xl border border-[#DFD1B8] bg-[#F7EFE0] p-3.5 castle:border-[#53446D] castle:bg-[#191327]">
            <div className="flex items-center gap-1.5 font-serif text-xs font-bold text-[#332419] castle:text-[#F0E8D8]">
              <ShieldCheck className="h-4 w-4 text-[#3B6253] castle:text-[#6EE7B7]" aria-hidden="true" />
              <h3>三、儀器無效值過濾與統計品質規則</h3>
            </div>
            <p className="mt-1 text-[11px] text-[#5C4B3B] castle:text-[#C5BACF]">
              資料清洗流程自動剔除環境部測站儀器檢核標記（如{' '}
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3]">#</code>、
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3]">*</code>、
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3]">x</code>、
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3]">A</code>、
              <code className="rounded bg-[#EAE0CE] px-1 font-mono castle:bg-[#2C2242] castle:text-[#F6E2B3]">-</code>
              ）及異常負值；若遇 API 例行維護無回應則保留既有有效檔案，不寫入空白時段。
            </p>
          </section>
        </div>

        {/* Footer Close */}
        <div className="mt-5 flex items-center justify-between border-t border-[#DFD1B8] pt-3.5 castle:border-[#53446D]">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6D5C4B] castle:text-[#BDB2CD]">
            <Info className="h-3.5 w-3.5 text-[#8C5E22] castle:text-[#D8B878]" aria-hidden="true" />
            按 ESC 或點擊背景皆可關閉視窗
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#352418] px-4 py-1.5 text-xs font-semibold text-[#FCEAC6] hover:bg-[#493424] transition-colors castle:border castle:border-[#C9A66B]/85 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#4B346E]"
          >
            我瞭解了
          </button>
        </div>
      </div>
    </div>
  );
}
