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
  onChangeSlot,
  isPlaying = false,
  onTogglePlay,
  onStep,
  compact = false,
}: TimeControlBarProps) {
  const datesMeta = getAvailableDateMeta();
  const validHours = availableDates[slot.date] ?? [];
  const validHourSet = new Set(validHours);
  const currentHourIndex = Math.max(0, validHours.indexOf(slot.hour));
  const activeDateMeta = datesMeta.find((d) => d.date === slot.date);

  const handleDateChange = (nextDate: string) => {
    const nextHours = availableDates[nextDate] ?? [];
    if (nextHours.length === 0) return;
    // Keep same hour if available on the newly chosen date, else snap to nearest valid hour
    const nextHour = nextHours.includes(slot.hour)
      ? slot.hour
      : nextHours[Math.min(currentHourIndex, nextHours.length - 1)];
    onChangeSlot({ date: nextDate, hour: nextHour });
  };

  if (compact) {
    return (
      <div className="desk-cardstock rounded-xl px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-serif text-xs font-bold text-[#332419] castle:text-[#F0E8D8] whitespace-nowrap">
              {label}
            </span>
            <span aria-hidden="true" className="text-[#BEB3A0] castle:text-[#6B5D84]">
              ·
            </span>
            <select
              aria-label={`${label} 選擇日期`}
              value={slot.date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="rounded-md border border-[#CEBC9D] bg-[#FFFBF2] px-2 py-1 text-xs font-mono text-[#332419] focus:border-[#B3833A] focus:outline-none castle:border-[#6A5842] castle:bg-[#1E172E] castle:text-[#F0E8D8] castle:focus:border-[#D8B878]"
            >
              {datesMeta.map((d) => (
                <option key={d.date} value={d.date}>
                  {d.label} ({d.scenarioTitle})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              aria-label={`${label} 選擇有效小時`}
              value={slot.hour}
              onChange={(e) => onChangeSlot({ date: slot.date, hour: e.target.value })}
              className="rounded-md border border-[#CEBC9D] bg-[#FFFBF2] px-2 py-1 text-xs font-mono font-semibold text-[#332419] tabular-nums focus:border-[#B3833A] focus:outline-none castle:border-[#6A5842] castle:bg-[#1E172E] castle:text-[#F0E8D8] castle:focus:border-[#D8B878]"
            >
              {ALL_24_HOURS.map((hh) => {
                const valid = validHourSet.has(hh);
                return (
                  <option key={hh} value={hh} disabled={!valid}>
                    {hh}:00{valid ? '' : ' (無資料)'}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Compact valid-hour indicator strip */}
        <div className="mt-2 flex items-center gap-1 overflow-x-auto pb-0.5">
          {validHours.map((hh) => {
            const active = hh === slot.hour;
            return (
              <button
                key={hh}
                type="button"
                onClick={() => onChangeSlot({ date: slot.date, hour: hh })}
                aria-label={`${label} 切換至 ${hh} 時`}
                aria-pressed={active}
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#352418] text-[#FCEAC6] font-semibold castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:ring-1 castle:ring-[#C9A66B]/75'
                    : 'bg-[#E9DFCD] text-[#5C4B3B] hover:bg-[#DDD0B8] castle:bg-[#241C36] castle:text-[#C5BACF] castle:hover:bg-[#312648]'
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
      {/* Top Row: Date selector + Current timestamp + Playback controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-serif text-sm font-bold text-[#2C2825] castle:text-[#F0E8D8] whitespace-nowrap">
            {label}
          </span>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="有效觀測日期">
            {datesMeta.map((d) => {
              const active = d.date === slot.date;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => handleDateChange(d.date)}
                  aria-pressed={active}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#2C2825] text-[#FAF6EE] castle:border castle:border-[#C9A66B]/80 castle:bg-[#372552] castle:text-[#F6E2B3]'
                      : 'border border-[#D4CAB8] bg-[#FAF6EE] text-[#4E463E] hover:bg-[#EFE9DC] castle:border-[#55466E] castle:bg-[#1E172E] castle:text-[#D1C6DF] castle:hover:bg-[#2B2240]'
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4CAB8] bg-[#FAF6EE] text-[#2C2825] hover:bg-[#EFE9DC] transition-colors castle:border-[#5C4D75] castle:bg-[#1E172E] castle:text-[#F0E8D8] castle:hover:bg-[#2D2345]"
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
                  ? 'bg-[#B4533C] text-[#FAF6EE] hover:bg-[#9C4430] castle:bg-[#B8293D] castle:hover:bg-[#9B2032]'
                  : 'bg-[#3E6B5C] text-[#FAF6EE] hover:bg-[#32574A] castle:border castle:border-[#3C9D78] castle:bg-[#1B4A3A] castle:text-[#D5FAEB] castle:hover:bg-[#235D49]'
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4CAB8] bg-[#FAF6EE] text-[#2C2825] hover:bg-[#EFE9DC] transition-colors castle:border-[#5C4D75] castle:bg-[#1E172E] castle:text-[#F0E8D8] castle:hover:bg-[#2D2345]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Scenario note + active timestamp */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E655D] castle:text-[#BDB2CD]">
        <p className="leading-relaxed">{activeDateMeta?.scenarioNote}</p>
        <span className="font-mono font-semibold text-[#2C2825] castle:text-[#E6C687] tabular-nums whitespace-nowrap">
          {slot.date.replace(/-/g, '/')} {slot.hour}:00 ({validHours.length} 個有效時段)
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
      <div className="mt-2.5 grid grid-cols-8 gap-1 sm:grid-cols-12">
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
              className={`rounded-md py-1 font-mono text-[11px] tabular-nums transition-colors ${
                active
                  ? 'bg-[#2C2825] font-semibold text-[#FAF6EE] castle:border castle:border-[#C9A66B]/85 castle:bg-[#3A2857] castle:text-[#F6E2B3]'
                  : available
                    ? 'border border-[#D4CAB8] bg-[#FAF6EE] text-[#2C2825] hover:bg-[#EAE3D4] castle:border-[#4D3F66] castle:bg-[#1E172E] castle:text-[#E5DDF0] castle:hover:bg-[#2C2242]'
                    : 'cursor-not-allowed border border-dashed border-[#DDD5C7] bg-[#F1ECE0]/50 text-[#B8AFA1] line-through castle:border-[#362C4A] castle:bg-[#130E1E]/60 castle:text-[#5B4F72]'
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
