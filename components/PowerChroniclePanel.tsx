'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Calendar, Filter, Power, PowerOff, Wind } from 'lucide-react';
import {
  POWER_ENERGY_META,
  type PowerEnergyCategory,
  type PowerUnitEvent,
} from '@/lib/power';
import { buildAirCountyTrendHref } from '@/lib/shareCodec';
import type { WorldThemeId } from '@/lib/types';

interface PowerChroniclePanelProps {
  events: PowerUnitEvent[];
  worldTheme: WorldThemeId;
}

const ENERGY_FILTER_OPTIONS: Array<{ id: 'all' | PowerEnergyCategory; label: string }> = [
  { id: 'all', label: '全部能源' },
  { id: 'gas', label: '燃氣' },
  { id: 'coal', label: '燃煤' },
  { id: 'wind', label: '風力' },
  { id: 'solar', label: '太陽能' },
  { id: 'nuclear', label: '核能' },
  { id: 'storage', label: '儲能' },
  { id: 'hydro_pumped', label: '水力' },
];

export default function PowerChroniclePanel({
  events,
  worldTheme,
}: PowerChroniclePanelProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const [energyFilter, setEnergyFilter] = useState<'all' | PowerEnergyCategory>('all');
  const [eventTypeFilter, setEventTypeFilter] = useState<'all' | 'commission' | 'decommission'>(
    'all'
  );

  const filteredEvents = useMemo(() => {
    return [...events]
      .filter((ev) => (energyFilter === 'all' ? true : ev.energyType === energyFilter))
      .filter((ev) => (eventTypeFilter === 'all' ? true : ev.eventType === eventTypeFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [events, energyFilter, eventTypeFilter]);

  const stats = useMemo(() => {
    const commissionMW = filteredEvents
      .filter((e) => e.eventType === 'commission')
      .reduce((sum, e) => sum + Math.max(0, e.capacityDeltaMW), 0);
    const decommissionMW = filteredEvents
      .filter((e) => e.eventType === 'decommission')
      .reduce((sum, e) => sum + Math.abs(e.capacityDeltaMW), 0);
    return {
      total: filteredEvents.length,
      commissionMW,
      decommissionMW,
    };
  }, [filteredEvents]);

  const buildAirTrendHref = (county: string) => buildAirCountyTrendHref(county);

  return (
    <div className="space-y-5" data-testid="power-chronicle-panel">
      {/* 篩選與統計工具列 */}
      <section className="desk-cardstock rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
              機組除役與新商轉編年史（2016–2026）
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              臺灣重大發電機組退場與併網里程碑
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[0.875rem]">
            <span className="rounded-lg border border-[#2E7D6B]/45 bg-[#E6F4EE] px-2.5 py-1 font-mono font-bold text-[#1B5C49] castle:border-[#34D399]/50 castle:bg-[#13332B] castle:text-[#6EE7B7] storybook:border-[#6F8E78] storybook:bg-[#E7F1E9] storybook:text-[#2A4D38] wuxia:border-[#4D7A6E]/55 wuxia:bg-[#E7F0EC] wuxia:text-[#2D574C] xianxia:border-[#47B89B]/60 xianxia:bg-[#123736] xianxia:text-[#7CE0C3]">
              商轉新增 +{stats.commissionMW.toLocaleString()} MW
            </span>
            <span className="rounded-lg border border-[#B05C2E]/45 bg-[#FDEEE6] px-2.5 py-1 font-mono font-bold text-[#8E3A14] castle:border-[#FB923C]/50 castle:bg-[#351B14] castle:text-[#FDBA74] storybook:border-[#DF9482] storybook:bg-[#FCECE7] storybook:text-[#8E3321] wuxia:border-[#B83B2E]/50 wuxia:bg-[#F7E8E5] wuxia:text-[#962D22] xianxia:border-[#E07A5F]/60 xianxia:bg-[#38211E] xianxia:text-[#FFAE99]">
              除役退場 -{stats.decommissionMW.toLocaleString()} MW
            </span>
          </div>
        </div>

        {/* 篩選按鈕群組 */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[0.875rem] font-bold text-[#6A533E] castle:text-[#B3A5CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              能源別：
            </span>
            {ENERGY_FILTER_OPTIONS.map((opt) => {
              const active = energyFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEnergyFilter(opt.id)}
                  data-testid={`chronicle-filter-energy-${opt.id}`}
                  aria-pressed={active}
                  className={`rounded-lg border px-3 py-1.5 text-[0.875rem] font-bold transition-colors ${
                    active
                      ? 'border-[#9B6323] bg-[#2D1F14] text-[#FCE6BA] castle:border-[#D8B878] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border-[#D8C7AB] bg-[#FAF2E2] text-[#5B4531] hover:bg-[#EFE2C8] castle:border-[#4B3C66] castle:bg-[#171225] castle:text-[#B9ABD1] storybook:border-[#D3C4AE] storybook:bg-[#FAF5EB] storybook:text-[#5B483D] storybook:hover:bg-[#EFE6D4] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#4A5357] wuxia:hover:bg-[#EFE8D9] wuxia:hover:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#B9D3D6] xianxia:hover:bg-[#173242] xianxia:hover:text-[#EFF6F6]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-lg border border-[#D4C2A4] bg-[#F2E5CE] p-0.5 text-[0.875rem] castle:border-[#4D3D6B] castle:bg-[#151024] storybook:border-[#D3C4AE] storybook:bg-[#EFE6D4] wuxia:border-[#CFC5B3] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]">
            {[
              { id: 'all' as const, label: '全部事件' },
              { id: 'commission' as const, label: '新機組商轉' },
              { id: 'decommission' as const, label: '舊機組除役' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setEventTypeFilter(item.id)}
                data-testid={`chronicle-filter-type-${item.id}`}
                aria-pressed={eventTypeFilter === item.id}
                className={`rounded-md px-3 py-1.5 font-bold transition-colors ${
                  eventTypeFilter === item.id
                    ? 'bg-[#2C1E14] text-[#FCE6BA] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'text-[#614A34] castle:text-[#B5A7CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 時間軸事件卡片清單 */}
      {filteredEvents.length === 0 ? (
        <div className="desk-cardstock rounded-2xl p-8 text-center text-sm text-[#6C5540] castle:text-[#B5A7CC] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
          目前篩選條件下尚無對應機組事件，請切換能源別或事件類型檢視。
        </div>
      ) : (
        <ol className="relative space-y-4 before:absolute before:top-4 before:bottom-4 before:left-5 before:w-0.5 before:bg-[#D4C0A1] castle:before:bg-[#463761] storybook:before:bg-[#CBBBA3] wuxia:before:bg-[#CFC5B3] xianxia:before:bg-[#2E5466]">
          {filteredEvents.map((ev) => {
            const meta = POWER_ENERGY_META[ev.energyType];
            const isCommission = ev.eventType === 'commission';
            return (
              <li
                key={ev.id}
                data-testid={`power-event-${ev.id}`}
                className="relative pl-12"
              >
                {/* 時間軸節點 */}
                <span
                  aria-hidden="true"
                  className={`absolute top-5 left-2.5 flex h-5 w-5 items-center justify-center rounded-full border-2 shadow-xs ${
                    isCommission
                      ? 'border-[#FAF2E1] bg-[#2E7D6B] text-white castle:border-[#151024] castle:bg-[#34D399] castle:text-[#0F1B17] storybook:border-[#FAF5EB] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#FAF6EE] wuxia:bg-[#4D7A6E] wuxia:text-[#FAF6EE] xianxia:border-[#0F1D28] xianxia:bg-[#47B89B] xianxia:text-[#0B1720]'
                      : 'border-[#FAF2E1] bg-[#B05C2E] text-white castle:border-[#151024] castle:bg-[#FB923C] castle:text-[#1F120A] storybook:border-[#FAF5EB] storybook:bg-[#E06B53] storybook:text-[#FDF9F0] wuxia:border-[#FAF6EE] wuxia:bg-[#B83B2E] wuxia:text-[#FAF6EE] xianxia:border-[#0F1D28] xianxia:bg-[#F2C96B] xianxia:text-[#0F1D28]'
                  }`}
                >
                  {isCommission ? (
                    <Power className="h-2.5 w-2.5" />
                  ) : (
                    <PowerOff className="h-2.5 w-2.5" />
                  )}
                </span>

                <article className="desk-cardstock rounded-2xl p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#D8C6A7] bg-[#FAF2E1] px-2.5 py-0.5 font-mono text-[0.8125rem] font-bold text-[#4B3623] castle:border-[#4D3D6B] castle:bg-[#191428] castle:text-[#E5D8F6] storybook:border-[#D5C6AE] storybook:bg-[#F5EFE2] storybook:text-[#3D2E25] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {ev.date}
                      </span>
                      <span
                        className="rounded-md px-2.5 py-0.5 text-[0.8125rem] font-bold"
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
                          color: isCastle || isXianxia
                            ? '#0E1C26'
                            : isStorybook && ev.energyType === 'solar'
                              ? '#3D2E25'
                              : isWuxia && ev.energyType === 'solar'
                                ? '#1F2426'
                                : '#FDF9F0',
                        }}
                      >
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
                      <span className="rounded-md border border-[#DFCEB2] bg-[#F5ECDB] px-2.5 py-0.5 text-[0.8125rem] font-semibold text-[#5E4732] castle:border-[#44355E] castle:bg-[#1F1830] castle:text-[#C5B8DC] storybook:border-[#DDD0BC] storybook:bg-[#F5EFE2] storybook:text-[#5B483D] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] wuxia:text-[#4A5357] xianxia:border-[#2E5466] xianxia:bg-[#173242] xianxia:text-[#CBE0E3]">
                        {ev.county}
                      </span>
                    </div>

                    <span
                      className={`font-mono text-[0.875rem] font-bold ${
                        isCommission
                          ? 'text-[#1F6F54] castle:text-[#34D399] storybook:text-[#355A44] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]'
                          : 'text-[#A2431A] castle:text-[#FB923C] storybook:text-[#C8533C] wuxia:text-[#B83B2E] xianxia:text-[#FFAE99]'
                      }`}
                    >
                      {isCommission ? '新商轉 ' : '除役 '}
                      {ev.capacityDeltaMW > 0 ? '+' : ''}
                      {ev.capacityDeltaMW.toLocaleString()} MW
                    </span>
                  </div>

                  <h3 className="mt-2 font-serif text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                    {ev.title}
                  </h3>
                  <p className="mt-0.5 text-[0.875rem] font-semibold text-[#7A6148] castle:text-[#B3A4CC] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                    {ev.plantName}・{ev.unitLabel}
                  </p>
                  <p className="mt-2 text-[0.9375rem] leading-relaxed text-[#4C3928] castle:text-[#D5CBE8] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
                    {ev.detail}
                  </p>

                  {/* 火力電廠專屬一鍵跳轉至《島嶼氣息》空品歷年趨勢 */}
                  {ev.airCounty ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4D4B9] pt-3 castle:border-[#3A2E52] storybook:border-[#DFD2BE] wuxia:border-[#CFC5B3] xianxia:border-[#2E5466]">
                      <span className="inline-flex items-center gap-1.5 text-[0.875rem] text-[#6E5640] castle:text-[#B5A7CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                        <Wind className="h-4 w-4 text-[#2E7D6B] castle:text-[#6EE7B7] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#7CE0C3]" />
                        對照 {ev.airCounty} 歷年 PM2.5 減煤趨勢
                      </span>
                      <Link
                        href={buildAirTrendHref(ev.airCounty)}
                        data-testid={`power-to-air-link-${ev.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#B07A33] bg-[#2D1F14] px-3 py-1.5 text-[0.875rem] font-bold text-[#FCE6BA] transition-colors hover:bg-[#3F2C1D] castle:border-[#C9A66B] castle:bg-[#342450] castle:text-[#F8E2B0] castle:hover:bg-[#443066] storybook:border-[#C8533C] storybook:bg-[#E06B53] storybook:text-[#FDF9F0] storybook:hover:bg-[#C8533C] wuxia:border-[#B83B2E] wuxia:bg-[#B83B2E] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#962D22] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B] xianxia:hover:bg-[#26566D]"
                      >
                        <span>查看該區空品趨勢</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
