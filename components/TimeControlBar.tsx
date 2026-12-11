'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { getAvailableDateMeta } from '@/lib/dataset';
import type { TimeSlot } from '@/lib/types';

const ALL_24_HOURS = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0'));

interface TimeControlBarProps {
  label: string;
  slot: TimeSlot;
  availableDates: Record<string, string[]>;
  availableYears?: number[];
  loadingYear?: number | null;
  onLoadYear?: (year: number) => void;
  onChangeSlot: (next: TimeSlot) => void;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onStep?: (dir: 1 | -1) => void;
  compact?: boolean;
}

export default function TimeControlBar({
  label,
  slot,
  availableDates,
  availableYears,
  loadingYear = null,
  onLoadYear,
  onChangeSlot,
  isPlaying = false,
  onTogglePlay,
  onStep,
  compact = false,
}: TimeControlBarProps) {
  const datesMeta = getAvailableDateMeta(availableDates);
  const validHours = availableDates[slot.date] ?? [];
  const validHourSet = new Set(validHours);
  const currentHourIndex = Math.max(0, validHours.indexOf(slot.hour));
  const activeDateMeta = datesMeta.find((d) => d.date === slot.date);
  const currentYear = Number(slot.date.slice(0, 4));
  const sortedYears = React.useMemo(() => {
    const years = new Set<number>(availableYears ?? []);
    for (const d of datesMeta) {
      const y = Number(d.date.slice(0, 4));
      if (Number.isInteger(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [availableYears, datesMeta]);

  const handleDateChange = (nextDate: string) => {
    const nextHours = availableDates[nextDate] ?? [];
    if (nextHours.length === 0) return;
    // Keep same hour if available on the newly chosen date, else snap to nearest valid hour
    const nextHour = nextHours.includes(slot.hour)
      ? slot.hour
      : nextHours[Math.min(currentHourIndex, nextHours.length - 1)];
    onChangeSlot({ date: nextDate, hour: nextHour });
  };

  const handleYearSwitch = (targetYear: number) => {
    onLoadYear?.(targetYear);
    const sameYearDates = datesMeta.filter((d) => d.date.startsWith(`${targetYear}-`));
    if (sameYearDates.length > 0) {
      const latestInYear = sameYearDates[sameYearDates.length - 1];
      if (latestInYear && latestInYear.date !== slot.date) {
        handleDateChange(latestInYear.date);
      }
    }
  };

  if (compact) {
    const fullScenarioTooltip = activeDateMeta
      ? `${activeDateMeta.label}・${activeDateMeta.scenarioTitle}${activeDateMeta.scenarioNote ? `（${activeDateMeta.scenarioNote}）` : ''}`
      : slot.date.replace(/-/g, '/');

    return (
      <div
        data-testid="time-control-compact-card"
        className="desk-cardstock min-w-0 max-w-full overflow-hidden rounded-xl px-3 py-2.5"
      >
        {/* 獨立上方標題列：左側卡片名稱 + 右側目前選取時段 */}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 truncate font-serif text-sm font-bold text-[#332419] castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
            {label}
          </span>
          <span className="shrink-0 font-mono text-[0.8125rem] font-semibold tabular-nums text-[#6B5744] castle:text-[#D5C4E8] wuxia:text-[#4A5357] xianxia:text-[#F2C96B]">
            {slot.date.replace(/-/g, '/')} {slot.hour}:00
          </span>
        </div>

        {/* 若有多年份歷史冷索引，提供精簡年份切換按鈕列（純記憶體懶載入，絕不寫入網址列） */}
        {sortedYears.length > 1 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`${label} 年份選擇`}>
            {sortedYears.map((yr) => {
              const active = yr === currentYear;
              const isLoadingThis = loadingYear === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => handleYearSwitch(yr)}
                  aria-pressed={active}
                  data-testid={`time-year-btn-${yr}`}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[0.8125rem] font-semibold tabular-nums transition-colors ${
                    active
                      ? 'border-transparent bg-[#352418] text-[#FCEAC6] castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border-[#DCCCB1] bg-[#F7EFE0] text-[#5B4837] hover:bg-[#EBDFCA] castle:border-[#4A3C63] castle:bg-[#1E172E] castle:text-[#CFC5DF] castle:hover:bg-[#2C2144] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4B]'
                  }`}
                >
                  {yr}年{isLoadingThis ? '…' : ''}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* 第二列：日期與小時下拉選單（採 rem 寬度隨長者字級同步縮放，完整顯示 YYYY/MM/DD 與 HH:00） */}
        <div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_6.5rem] items-center gap-1.5">
          <select
            aria-label={`${label} 選擇日期`}
            title={fullScenarioTooltip}
            value={slot.date}
            onChange={(e) => handleDateChange(e.target.value)}
            className="w-full min-w-0 max-w-full truncate rounded-md border border-[#CEBC9D] bg-[#FFFBF2] px-2 py-1.5 text-[0.8125rem] font-mono text-[#332419] focus:border-[#B3833A] focus:outline-none castle:border-[#6A5842] castle:bg-[#1E172E] castle:text-[#F0E8D8] castle:focus:border-[#D8B878] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:focus:border-[#4D7A6E] xianxia:border-[#D8B872]/50 xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:focus:border-[#F2C96B]"
          >
            {datesMeta.map((d) => (
              <option key={d.date} value={d.date} title={`${d.label}・${d.scenarioTitle}`}>
                {d.label}
              </option>
            ))}
          </select>

          <select
            aria-label={`${label} 選擇有效小時`}
            value={slot.hour}
            onChange={(e) => onChangeSlot({ date: slot.date, hour: e.target.value })}
            className="w-full min-w-0 max-w-full truncate rounded-md border border-[#CEBC9D] bg-[#FFFBF2] px-2 py-1.5 text-[0.8125rem] font-mono font-semibold text-[#332419] tabular-nums focus:border-[#B3833A] focus:outline-none castle:border-[#6A5842] castle:bg-[#1E172E] castle:text-[#F0E8D8] castle:focus:border-[#D8B878] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:focus:border-[#4D7A6E] xianxia:border-[#D8B872]/50 xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:focus:border-[#F2C96B]"
          >
            {ALL_24_HOURS.map((hh) => {
              const valid = validHourSet.has(hh);
              return (
                <option key={hh} value={hh} disabled={!valid}>
                  {hh}:00{valid ? '' : ' ×'}
                </option>
              );
            })}
          </select>
        </div>

        {/* 精簡情境副標（單行截斷，滑鼠移至顯示完整情境說明） */}
        {activeDateMeta?.scenarioTitle ? (
          <p
            title={fullScenarioTooltip}
            className="mt-1.5 truncate text-left text-[0.8125rem] text-[#6B5947] castle:text-[#BEB2D1] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]"
          >
            {activeDateMeta.scenarioTitle}
          </p>
        ) : null}

        {/* 清爽自動換行小時快選列（徹底消除原生灰色橫向捲軸） */}
        <div
          data-testid="compact-hour-pills"
          className="mt-2 flex flex-wrap items-center gap-1.5"
        >
          {validHours.map((hh) => {
            const active = hh === slot.hour;
            return (
              <button
                key={hh}
                type="button"
                onClick={() => onChangeSlot({ date: slot.date, hour: hh })}
                aria-label={`${label} 切換至 ${hh} 時`}
                aria-pressed={active}
                className={`rounded-md border px-2 py-1 font-mono text-[0.8125rem] tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-transparent bg-[#352418] text-[#FCEAC6] font-semibold shadow-2xs castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'border-[#DCCCB1] bg-[#EFE6D5] text-[#4F4032] hover:bg-[#E4D7BE] castle:border-[#4A3C63] castle:bg-[#221A34] castle:text-[#CFC5DF] castle:hover:bg-[#302447] storybook:border-[#D4C5B2] storybook:bg-[#F5EFE3] storybook:text-[#3D2E25] storybook:hover:bg-[#EAE1D0] wuxia:border-[#C8BFA9] wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] wuxia:hover:bg-[#E5DCCB] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4B]'
                }`}
              >
                {hh}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="有效時間軸與 24 小時播放控制"
      className="desk-cardstock rounded-xl p-4"
    >
      {/* Top Row: Year & Date selector + Current timestamp + Playback controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-serif text-sm font-bold text-[#2C2825] castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6] whitespace-nowrap">
            {label}
          </span>
          {sortedYears.length > 1 ? (
            <select
              aria-label="切換觀測年份"
              value={currentYear}
              onChange={(e) => handleYearSwitch(Number(e.target.value))}
              className="rounded-lg border border-[#CEBC9D] bg-[#FFFBF2] px-2.5 py-1.5 font-mono text-[0.8125rem] font-semibold text-[#332419] focus:border-[#B3833A] focus:outline-none castle:border-[#6A5842] castle:bg-[#1E172E] castle:text-[#F0E8D8] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:focus:border-[#4D7A6E] xianxia:border-[#D8B872]/50 xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:focus:border-[#F2C96B]"
            >
              {sortedYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr} 年{loadingYear === yr ? '（載入中…）' : ''}
                </option>
              ))}
            </select>
          ) : null}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="有效觀測日期">
            {datesMeta.slice(-12).map((d) => {
              const active = d.date === slot.date;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => handleDateChange(d.date)}
                  aria-pressed={active}
                  className={`rounded-lg px-2.5 py-1.5 text-[0.8125rem] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#2C2825] text-[#FAF6EE] castle:border castle:border-[#C9A66B]/80 castle:bg-[#372552] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border border-[#D4CAB8] bg-[#FAF6EE] text-[#4E463E] hover:bg-[#EFE9DC] castle:border-[#55466E] castle:bg-[#1E172E] castle:text-[#D1C6DF] castle:hover:bg-[#2B2240] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#1B3A4B]'
                  }`}
                >
                  <span className="font-mono tabular-nums">{d.label}</span>
                  <span className="ml-1.5 hidden sm:inline">{d.scenarioTitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Playback & stepping controls */}
        <div className="flex items-center gap-1.5">
          {onStep ? (
            <button
              type="button"
              onClick={() => onStep(-1)}
              aria-label="上一個有效時段"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4CAB8] bg-[#FAF6EE] text-[#2C2825] hover:bg-[#EFE9DC] transition-colors castle:border-[#5C4D75] castle:bg-[#1E172E] castle:text-[#F0E8D8] castle:hover:bg-[#2D2345] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1B3A4B]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : null}

          {onTogglePlay ? (
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? '暫停逐時播放' : '播放逐時變化'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'bg-[#B4533C] text-[#FAF6EE] hover:bg-[#9C4430] castle:bg-[#B8293D] castle:hover:bg-[#9B2032] storybook:bg-[#C8533C] storybook:text-[#FDF9F0] storybook:hover:bg-[#B24430] wuxia:bg-[#B83B2E] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#962D22] xianxia:border xianxia:border-[#FFAE99]/60 xianxia:bg-[#6E2638] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#822E43]'
                  : 'bg-[#3E6B5C] text-[#FAF6EE] hover:bg-[#32574A] castle:border castle:border-[#3C9D78] castle:bg-[#1B4A3A] castle:text-[#D5FAEB] castle:hover:bg-[#235D49] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:hover:bg-[#3D5746] wuxia:bg-[#4D7A6E] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#3C6258] xianxia:border xianxia:border-[#47B89B]/80 xianxia:bg-[#184B47] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1E5E59]'
              }`}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? '暫停播放' : '播放動畫'}</span>
            </button>
          ) : null}

          {onStep ? (
            <button
              type="button"
              onClick={() => onStep(1)}
              aria-label="下一個有效時段"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4CAB8] bg-[#FAF6EE] text-[#2C2825] hover:bg-[#EFE9DC] transition-colors castle:border-[#5C4D75] castle:bg-[#1E172E] castle:text-[#F0E8D8] castle:hover:bg-[#2D2345] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1B3A4B]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Scenario note + active timestamp */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-sm text-[#5E5247] castle:text-[#C8BCD9] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
        <p className="text-left leading-relaxed">{activeDateMeta?.scenarioNote}</p>
        <span className="font-mono font-semibold text-[#2C2825] castle:text-[#E6C687] wuxia:text-[#1F2426] xianxia:text-[#F2C96B] tabular-nums whitespace-nowrap">
          {slot.date.replace(/-/g, '/')} {slot.hour}:00 ({validHours.length} 時段)
        </span>
      </div>

      {/* Valid-hour scrubber slider */}
      <div className="mt-3">
        <input
          type="range"
          min={0}
          max={Math.max(0, validHours.length - 1)}
          step={1}
          value={currentHourIndex}
          onChange={(e) => {
            const hh = validHours[Number(e.target.value)];
            if (hh) onChangeSlot({ date: slot.date, hour: hh });
          }}
          aria-label="拖曳切換有效觀測小時"
          className="watercolor-range w-full"
        />
      </div>

      {/* 24-hour foolproof grid: unavailable hours are visibly disabled */}
      <div className="mt-2.5 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
        {ALL_24_HOURS.map((hh) => {
          const available = validHourSet.has(hh);
          const active = hh === slot.hour;
          return (
            <button
              key={hh}
              type="button"
              disabled={!available}
              onClick={() => available && onChangeSlot({ date: slot.date, hour: hh })}
              title={available ? `${slot.date} ${hh}:00` : `${hh}:00 無觀測資料`}
              aria-label={available ? `切換至 ${hh}:00` : `${hh}:00 無觀測資料`}
              aria-pressed={active}
              className={`rounded-md py-1.5 font-mono text-[0.8125rem] tabular-nums transition-colors ${
                active
                  ? 'bg-[#2C2825] font-semibold text-[#FAF6EE] castle:border castle:border-[#C9A66B]/85 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/85 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                  : available
                    ? 'border border-[#D4CAB8] bg-[#FAF6EE] text-[#2C2825] hover:bg-[#EAE3D4] castle:border-[#4D3F66] castle:bg-[#1E172E] castle:text-[#E5DDF0] castle:hover:bg-[#2C2242] storybook:border-[#D4C5B2] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C8BFA9] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1B3A4B]'
                    : 'cursor-not-allowed border border-dashed border-[#DDD5C7] bg-[#F1ECE0]/50 text-[#B8AFA1] line-through castle:border-[#362C4A] castle:bg-[#130E1E]/60 castle:text-[#5B4F72] storybook:border-[#D8CCC0] storybook:bg-[#F2ECE0]/60 storybook:text-[#A39382] wuxia:border-[#D4CCBC] wuxia:bg-[#EFE8D9]/50 wuxia:text-[#969E9F] xianxia:border-[#1E3B4B] xianxia:bg-[#0C1A24]/60 xianxia:text-[#4D6D7D]'
              }`}
            >
              {hh}
            </button>
          );
        })}
      </div>
    </section>
  );
}
