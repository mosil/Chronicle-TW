import React from 'react';
import { CalendarClock, Leaf } from 'lucide-react';
import { MIN_VALID_DAYS_PER_MONTH, type CurrentTermProgress } from '@/lib/currentTerm';

const PRIMARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-lg bg-[#352418] px-3.5 py-2 text-[0.9375rem] font-semibold text-[#FCEAC6] transition-colors hover:bg-[#493222] castle:border castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]';
const HEADING = 'font-serif font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]';
const BODY = 'text-[0.9375rem] leading-relaxed text-[#5C4B3B] castle:text-[#CEC3DE] xianxia:text-[#CBE0E3]';

/** 取代進行中任期的地圖：只呈現累積進度，不顯示分數、顏色或名次。 */
export function AccumulatingTermCard({
  progress,
  onViewToday,
}: {
  progress: CurrentTermProgress;
  onViewToday: () => void;
}) {
  return (
    <div className="desk-cardstock rounded-xl p-3" data-testid="accumulating-term-card">
      <div className="rounded-lg border border-dashed border-[#C6B18E] p-5 text-left castle:border-[#5D4C7A] xianxia:border-[#3E6A7D]">
        <CalendarClock
          className="h-7 w-7 text-[#8C5E22] castle:text-[#D8B878] xianxia:text-[#F2C96B]"
          aria-hidden="true"
        />
        <h3 className={`mt-3 text-xl ${HEADING}`}>新任期資料累積中</h3>
        <p className="mt-1 text-lg font-bold text-[#7A4E12] castle:text-[#F4D99B] xianxia:text-[#F7E3AA]">
          {progress.observedDays > 0 ? `已觀測 ${progress.observedDays} 天` : '尚無即時觀測'}
        </p>

        <div className="mt-4 border-t border-[#DFD1B8] pt-4 castle:border-[#3D3155] xianxia:border-[#224254]">
          <p className={BODY}>
            從 2027 年 1 月起計算。一個月有 {MIN_VALID_DAYS_PER_MONTH} 天觀測，就算完整月。
          </p>
          <ul className="mt-3 grid grid-cols-3 gap-2.5">
            {progress.months.map((m) => (
              <li key={m.monthKey}>
                <span className="text-[0.9375rem] font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                  {m.label}
                </span>
                <span
                  className={`mt-1 block rounded border px-2 py-1 text-sm tabular-nums ${
                    m.isValid
                      ? 'border-[#B3833A] bg-[#F5E3BC] text-[#4A2E0D] castle:border-[#C9A66B] castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:border-[#D8B872] xianxia:bg-[#1E4457] xianxia:text-[#F7E3AA]'
                      : 'border-[#CFC0A5] bg-[#FFFBF2] text-[#4E3E30] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#D3C6E2] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3]'
                  }`}
                >
                  {m.observedDays}／{m.totalDays} 天
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-4 border-t border-[#DFD1B8] pt-4 text-base font-semibold text-[#332419] castle:border-[#3D3155] castle:text-[#F0E8D8] xianxia:border-[#224254] xianxia:text-[#EFF6F6]">
          最快 2027 年 4 月開放同期比較
        </p>
        <button type="button" onClick={onViewToday} className={`mt-3 ${PRIMARY_BUTTON}`}>
          <Leaf className="h-4 w-4" aria-hidden="true" />
          先看今日空品
        </button>
      </div>
    </div>
  );
}

const STAGES = [
  { when: '最快 2027 年 4 月', title: '滿 3 個完整月', detail: '可比較兩屆的相同月份。' },
  { when: '最快 2028 年 1 月', title: '滿 1 個完整年度', detail: '可看全年空品與縣市排行。' },
  { when: '2030 年 12 月 25 日起', title: '任期結束', detail: '可看整屆的空品變化。' },
];

/** 取代四維度體檢與縣市排行：說明為什麼還不能比、什麼時候可以比。 */
export function TermComparisonLockedNotice({
  observedDays,
  isHistorySeed,
  onReset,
}: {
  observedDays: number;
  isHistorySeed: boolean;
  onReset: () => void;
}) {
  return (
    <section
      className="desk-cardstock rounded-xl p-4 text-left sm:p-5"
      data-testid="term-comparison-locked"
    >
      <h3 className={`text-lg ${HEADING}`}>新任期暫不比較</h3>
      <p className={`mt-1 ${BODY}`}>
        {observedDays > 0 ? `新任期只觀測了 ${observedDays} 天，` : '新任期還沒有足夠的觀測，'}
        {isHistorySeed
          ? '而且真實觀測不能和前三屆的示範資料相減。'
          : '現在比較容易受短期天氣影響。'}
      </p>
      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {STAGES.map((stage) => (
          <li
            key={stage.title}
            className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2] p-3.5 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#10222E]"
          >
            <span className="text-sm font-semibold text-[#7A4E12] castle:text-[#F4D99B] xianxia:text-[#F7E3AA]">
              {stage.when}
            </span>
            <strong className={`mt-1 block text-base ${HEADING}`}>{stage.title}</strong>
            <span className={`mt-1 block ${BODY}`}>{stage.detail}</span>
          </li>
        ))}
      </ul>
      {isHistorySeed ? (
        <p className={`mt-3 ${BODY}`}>跨屆比較也要等歷史資料換成真實觀測後才會開放。</p>
      ) : null}
      <button type="button" onClick={onReset} className={`mt-4 ${PRIMARY_BUTTON}`}>
        回到 2018–2022 對 2022–2026
      </button>
    </section>
  );
}
