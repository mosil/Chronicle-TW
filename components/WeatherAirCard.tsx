'use client';

import React from 'react';
import { CircleAlert, Clock, CloudSun, Info, TriangleAlert } from 'lucide-react';
import type { AttributionBadge, CountyAirAttributionResult } from '@/lib/air-attribution';
import { describeStaleForecast, formatTaipeiDisplayTime } from '@/lib/freshness';
import { summarizeNationalSignals } from '@/lib/regional-attribution';
import type { TimeSlot } from '@/lib/types';
import ExpandableNote from './ExpandableNote';

interface WeatherAirCardProps {
  attribution: CountyAirAttributionResult;
  timeSlot: TimeSlot;
  /** 觀測日是否為今天（臺北時區） */
  isToday: boolean;
  /** 觀測資料為內建示範資料 */
  isSeedMode: boolean;
  /** 預報檔的資料模式；沒有預報時為 undefined */
  forecastMode?: 'seed' | 'live';
}

/** 徽章同時以圖示與文字表達，不只靠顏色區分 */
const BADGE_TONES: Record<
  AttributionBadge['tone'],
  { icon: React.ComponentType<{ className?: string }>; className: string }
> = {
  alert: {
    icon: TriangleAlert,
    className:
      'border-[#9A3412]/45 bg-[#9A3412]/10 text-[#8A2E0F] castle:border-[#E05A6D]/55 castle:bg-[#3A1622] castle:text-[#FF9EAA] storybook:border-[#C8533C]/50 storybook:bg-[#FBEAE4] storybook:text-[#8C3020] wuxia:border-[#B83B2E]/50 wuxia:bg-[#B83B2E]/10 wuxia:text-[#962D22] xianxia:border-[#FFAE99]/55 xianxia:bg-[#341D26] xianxia:text-[#FFAE99]',
  },
  warn: {
    icon: CircleAlert,
    className:
      'border-[#B3833A]/55 bg-[#C78F37]/15 text-[#6D470F] castle:border-[#D8B878]/55 castle:bg-[#332714] castle:text-[#F4DF7E] storybook:border-[#D9A83F]/60 storybook:bg-[#FBF1D6] storybook:text-[#6B4812] wuxia:border-[#7F5E34]/50 wuxia:bg-[#EFE4D2] wuxia:text-[#5C4528] xianxia:border-[#D8B872]/55 xianxia:bg-[#2A2C22] xianxia:text-[#F2C96B]',
  },
  info: {
    icon: Info,
    className:
      'border-[#3C6E91]/45 bg-[#3C6E91]/10 text-[#2A506B] castle:border-[#7CC8F8]/45 castle:bg-[#132236] castle:text-[#93C5FD] storybook:border-[#7FA0B0]/60 storybook:bg-[#EAF2F5] storybook:text-[#2F5364] wuxia:border-[#5B7B8C]/55 wuxia:bg-[#E7EEF1] wuxia:text-[#2D4754] xianxia:border-[#8BD3E6]/50 xianxia:bg-[#193040] xianxia:text-[#CBE0E3]',
  },
  good: {
    icon: Info,
    className:
      'border-[#2E6B52]/45 bg-[#2E6B52]/12 text-[#23543F] castle:border-[#49B58C]/55 castle:bg-[#143329] castle:text-[#84E6BD] storybook:border-[#6D9B79]/60 storybook:bg-[#EDF4EF] storybook:text-[#2F523B] wuxia:border-[#4D7A6E]/55 wuxia:bg-[#E4EFEA] wuxia:text-[#2D574C] xianxia:border-[#47B89B]/55 xianxia:bg-[#143836] xianxia:text-[#7CE0C3]',
  },
};

const MUTED_TEXT =
  'text-[#5E4E3F] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]';

/** 分頁一「今日天氣與空氣」單卡：一句結論、最多兩枚天氣徽章、全臺概況與資料時間。 */
export default function WeatherAirCard({
  attribution,
  timeSlot,
  isToday,
  isSeedMode,
  forecastMode,
}: WeatherAirCardProps) {
  const { atmosphere } = attribution.layers;
  const nationalSummary = isToday ? summarizeNationalSignals(atmosphere.regional.national) : null;
  const forecastTime = isToday
    ? formatTaipeiDisplayTime(atmosphere.sourceUpdatedAt, 'datetime')
    : null;
  const staleForecastNotice =
    isToday && forecastMode === 'live' ? describeStaleForecast(atmosphere.sourceUpdatedAt) : null;
  const title = isToday ? '今日天氣與空氣' : '這天的天氣與空氣';

  return (
    <section
      data-testid="weather-air-card"
      aria-label={`${attribution.countyName}${title}`}
      className="desk-cardstock max-w-full min-w-0 rounded-xl p-4 text-left sm:p-5"
    >
      <div className="flex min-h-[1.875rem] flex-wrap items-center justify-between gap-2">
        <h3 className="wuxia-kai-font inline-flex flex-wrap items-center gap-x-2 gap-y-1 font-serif text-base font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
          <CloudSun
            className="h-4 w-4 shrink-0 text-[#3C6E91] castle:text-[#7CC8F8] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#7CE0C3]"
            aria-hidden="true"
          />
          <span>{title}</span>
          <span className={`text-sm font-medium ${MUTED_TEXT}`}>{attribution.countyName}</span>
        </h3>
        {attribution.weatherBadges.length > 0 ? (
          <ul className="flex min-w-0 flex-wrap gap-1.5" aria-label="天氣訊號">
            {attribution.weatherBadges.map((badge) => {
              const { icon: ToneIcon, className } = BADGE_TONES[badge.tone];
              return (
                <li
                  key={badge.id}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[0.8125rem] font-semibold wuxia:rounded-[2px] ${className}`}
                >
                  <ToneIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{badge.label}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      {/* 大螢幕保留兩行高度：滑過下方排行切換縣市時，清單才不會跟著上下跳動 */}
      <p
        data-testid="weather-air-headline"
        className="mt-2 text-base leading-relaxed font-semibold text-[#24160B] lg:min-h-[3.25rem] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]"
      >
        {attribution.headline}
      </p>

      {staleForecastNotice ? (
        <p
          data-testid="weather-air-stale-forecast"
          className={`mt-2 flex items-start gap-1.5 rounded-md border px-2.5 py-1.5 text-[0.875rem] leading-relaxed font-semibold wuxia:rounded-[2px] ${BADGE_TONES.warn.className}`}
        >
          <CircleAlert className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{staleForecastNotice}</span>
        </p>
      ) : null}

      {nationalSummary ? (
        <p
          data-testid="weather-air-national"
          className="mt-1.5 text-[0.9375rem] leading-relaxed text-[#4E3E30] castle:text-[#D5CBE4] storybook:text-[#4E3E32] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]"
        >
          {nationalSummary}
        </p>
      ) : null}

      <div
        className={`mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] leading-relaxed ${MUTED_TEXT}`}
      >
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {isSeedMode ? '示範觀測' : '觀測'}：{timeSlot.date.replace(/-/g, '/')} {timeSlot.hour}:00
          </span>
        </span>
        {forecastTime ? (
          <span>
            {forecastMode === 'seed' ? '示範預報發布' : '預報發布'}：{forecastTime}
          </span>
        ) : null}
        {!isToday ? <span>歷史日期只顯示當時的實測</span> : null}
      </div>

      <ExpandableNote
        className="mt-3"
        expandLabel="天氣和污染的關係"
        collapseLabel="收合說明"
        testId="weather-air-note"
      >
        <p>污染來自各種排放，天氣影響它往哪裡飄、容不容易散開。空氣變好，不代表排放消失了。</p>
      </ExpandableNote>
    </section>
  );
}
