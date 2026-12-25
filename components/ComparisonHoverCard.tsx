'use client';

import React from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Compass, MapPin, Minus, X } from 'lucide-react';
import {
  AIR_QUALITY_ZONES,
  computeComparisonDelta,
  formatPollutantValue,
  formatWindDirection,
  formatWindSpeed,
  getPollutantColor,
  getPollutantLevel,
  getZoneForCounty,
  POLLUTANT_CONFIGS,
  POLLUTANT_LIST,
  STATION_TYPE_META,
} from '@/lib/air-quality';
import { getStationsForCounty } from '@/lib/dataset';
import { getRpgLevelSubtitle, getXianxiaLevelSubtitle } from '@/lib/themes';
import { readMetric } from '@/lib/reading';
import type {
  HourSnapshot,
  PaletteMode,
  PollutantKey,
  TimeSlot,
  ViewMode,
  WorldThemeId,
} from '@/lib/types';

interface ComparisonHoverCardProps {
  countyName: string | null;
  mode: ViewMode;
  metric: PollutantKey;
  palette: PaletteMode;
  snapshotA: HourSnapshot | null;
  snapshotB: HourSnapshot | null;
  timeA: TimeSlot;
  timeB: TimeSlot;
  worldTheme?: WorldThemeId;
  showRpgSubtitles?: boolean;
}

export function ComparisonFloatingCard({
  countyName,
  mode,
  metric,
  palette,
  snapshotA,
  snapshotB,
  timeA,
  timeB,
  worldTheme = 'papercraft',
  showRpgSubtitles = false,
}: ComparisonHoverCardProps) {
  const isCastle = worldTheme === 'castlevania';
  const isXianxia = worldTheme === 'xianxia';
  const cfg = POLLUTANT_CONFIGS[metric];

  if (!countyName) {
    return (
      <div
        data-testid="floating-comparison-card"
        className="desk-cardstock flex min-h-[68px] items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-sm leading-relaxed text-[#5E4D3D] castle:text-[#C5BACF] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#CBE0E3]"
      >
        <span>
          {mode === 'single'
            ? '滑鼠移至縣市即時預覽；點擊縣市展開「污染成因偵探手札」。'
            : mode === 'split'
              ? '滑鼠移至任一縣市，雙圖同步對照增減幅度；點擊展開成因偵探。'
              : '左右拖曳拉桿比對兩時段；點擊任一縣市展開成因偵探。'}
        </span>
        <span className="hidden font-mono text-[0.8125rem] text-[#8A755E] castle:text-[#D8B878] storybook:text-[#4E6B58] wuxia:text-[#2D574C] xianxia:text-[#F2C96B] sm:inline whitespace-nowrap shrink-0">
          指標：{cfg.shortLabel} ({cfg.unit})
        </span>
      </div>
    );
  }

  const readingA = snapshotA?.counties[countyName];
  const readingB = snapshotB?.counties[countyName];
  const zoneId = getZoneForCounty(countyName);
  const zoneLabel = AIR_QUALITY_ZONES.find((z) => z.id === zoneId)?.label ?? '臺灣';

  if (mode === 'single') {
    if (!readingA) return null;
    const val = readMetric(readingA, metric);
    const level = getPollutantLevel(metric, val);
    const swatch = getPollutantColor(metric, val, palette, worldTheme);

    return (
      <div
        data-testid="floating-county-card"
        className="desk-cardstock flex min-h-[68px] flex-col justify-center rounded-xl px-4 py-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <h3 className="font-serif text-base font-bold text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
              {countyName}
            </h3>
            <span className="text-xs text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
              {zoneLabel}空品區 · {formatWindDirection(readingA)} {formatWindSpeed(readingA)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-xs border border-[#2C2825]/35 castle:border-[#D8B878]/70 xianxia:border-[#D8B872]/70"
              style={{ backgroundColor: swatch }}
              aria-hidden="true"
            />
            <span className="font-mono text-lg font-semibold text-[#2C2825] castle:text-[#F6E2B3] xianxia:text-[#F2C96B] tabular-nums">
              {formatPollutantValue(metric, val)}
            </span>
            <span className="text-xs text-[#6E655D] castle:text-[#C5BACF] xianxia:text-[#CBE0E3]">
              {cfg.unit} · {level?.shortName ?? '—'}
              {isCastle && showRpgSubtitles && level ? `（${getRpgLevelSubtitle(level.index)}）` : ''}
              {isXianxia && showRpgSubtitles && level ? `（${getXianxiaLevelSubtitle(level.index)}）` : ''}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const delta = computeComparisonDelta(metric, readingA, readingB);
  if (!readingA || !readingB) return null;

  const valueA = readMetric(readingA, metric);
  const valueB = readMetric(readingB, metric);
  const colorA = getPollutantColor(metric, valueA, palette, worldTheme);
  const colorB = getPollutantColor(metric, valueB, palette, worldTheme);

  const deltaColor =
    delta?.direction === 'improved'
      ? 'text-[#2B6649] castle:text-[#6EE7B7] storybook:text-[#355A44] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]'
      : delta?.direction === 'worsened'
        ? 'text-[#A83828] castle:text-[#FF8599] storybook:text-[#C8533C] wuxia:text-[#B83B2E] xianxia:text-[#FFAE99]'
        : 'text-[#6E655D] castle:text-[#BDB2CD] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]';

  const DeltaIcon =
    delta?.direction === 'improved'
      ? ArrowDownRight
      : delta?.direction === 'worsened'
        ? ArrowUpRight
        : Minus;

  return (
    <div
      data-testid="floating-comparison-card"
      className="desk-cardstock flex min-h-[68px] flex-col justify-center rounded-xl px-4 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h3 className="font-serif text-base font-bold text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
            {countyName}
          </h3>
          <span className="text-xs text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">{zoneLabel}空品區</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          {/* Time A */}
          <div className="flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded-xs border border-[#2C2825]/35 castle:border-[#D8B878]/70 xianxia:border-[#D8B872]/70"
              style={{ backgroundColor: colorA }}
              aria-hidden="true"
            />
            <span className="text-xs text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">A ({timeA.hour}時)</span>
            <span className="font-mono font-semibold text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] tabular-nums">
              {cfg.shortLabel} {formatPollutantValue(metric, valueA)}
            </span>
          </div>

          <ArrowRight className="h-3.5 w-3.5 text-[#8D8273] castle:text-[#9E8FB5] xianxia:text-[#6D9AA8]" aria-hidden="true" />

          {/* Time B */}
          <div className="flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded-xs border border-[#2C2825]/35 castle:border-[#D8B878]/70 xianxia:border-[#D8B872]/70"
              style={{ backgroundColor: colorB }}
              aria-hidden="true"
            />
            <span className="text-xs text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">B ({timeB.hour}時)</span>
            <span className="font-mono font-semibold text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] tabular-nums">
              {cfg.shortLabel} {formatPollutantValue(metric, valueB)}
            </span>
          </div>

          <span aria-hidden="true" className="text-[#CFC6B4] castle:text-[#5B4D72] xianxia:text-[#3A6475]">
            |
          </span>

          {/* Explicit Direction + Signed Numeric Delta */}
          <div className={`flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${deltaColor}`}>
            <DeltaIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{delta?.summaryLabel ?? '有時段缺測，無法比較'}</span>
          </div>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
        <span>
          風場變化：{formatWindDirection(readingA)} {formatWindSpeed(readingA)} ➔{' '}
          {formatWindDirection(readingB)} {formatWindSpeed(readingB)}
        </span>
        <span className="font-mono tabular-nums">
          {timeA.date.replace(/-/g, '/')} {timeA.hour}:00 vs {timeB.date.replace(/-/g, '/')} {timeB.hour}:00
        </span>
      </div>
    </div>
  );
}

interface CountyStationDrawerProps {
  countyName: string;
  metric: PollutantKey;
  palette: PaletteMode;
  snapshot: HourSnapshot | null;
  timeSlot: TimeSlot;
  onClose: () => void;
  worldTheme?: WorldThemeId;
}

export function CountyStationInspector({
  countyName,
  metric,
  palette,
  snapshot,
  timeSlot,
  onClose,
  worldTheme = 'papercraft',
}: CountyStationDrawerProps) {
  const reading = snapshot?.counties[countyName];
  const stations = getStationsForCounty(countyName);
  const zoneId = getZoneForCounty(countyName);
  const zoneLabel = AIR_QUALITY_ZONES.find((z) => z.id === zoneId)?.label ?? '臺灣';

  return (
    <section
      data-testid="county-station-inspector"
      aria-label={`${countyName} 測站與污染明細`}
      className="desk-cardstock rounded-xl p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E1D8C8] pb-3 castle:border-[#3D3155] xianxia:border-[#2E5466]">
        <div>
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-serif text-lg font-bold text-[#2C2825] castle:text-[#F2D591] xianxia:text-[#F2C96B]">{countyName}</h2>
            <span className="text-xs text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
              {zoneLabel}空品區 · {stations.length} 座代表測站 · {timeSlot.date.replace(/-/g, '/')}{' '}
              {timeSlot.hour}:00
            </span>
          </div>
          {reading ? (
            <div className="mt-1 flex items-center gap-3 text-xs text-[#5E554C] castle:text-[#C5BACF] xianxia:text-[#CBE0E3]">
              <span className="inline-flex items-center gap-1">
                <Compass className="h-3.5 w-3.5 text-[#3E6B5C] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]" aria-hidden="true" />
                {formatWindDirection(reading)} · {formatWindSpeed(reading)}
              </span>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg border border-[#CFC6B4] bg-[#FAF6EE] px-3 py-1.5 text-xs font-medium text-[#2C2825] hover:bg-[#EFE8DA] transition-colors whitespace-nowrap shrink-0 castle:border-[#5D4C7A] castle:bg-[#1E172E] castle:text-[#E5DBEE] castle:hover:bg-[#2B2240] xianxia:border-[#D8B872]/65 xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1B3849]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>返回全臺總覽</span>
        </button>
      </div>

      {/* 7-Pollutant County Snapshot */}
      {reading ? (
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
          {POLLUTANT_LIST.map((p) => {
            const val = readMetric(reading, p.key);
            const active = p.key === metric;
            const swatch = getPollutantColor(p.key, val, palette, worldTheme);
            return (
              <div
                key={p.key}
                className={`rounded-lg border px-2.5 py-2 ${
                  active
                    ? 'border-[#2C2825] bg-[#FAF6EE] castle:border-[#D8B878] castle:bg-[#241B38] xianxia:border-[#D8B872] xianxia:bg-[#1B3A4C]'
                    : 'border-[#E2D9C9] bg-[#FAF6EE]/70 castle:border-[#3D3155] castle:bg-[#181325] xianxia:border-[#2A4C5E] xianxia:bg-[#112330]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[0.8125rem] font-medium text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">{p.shortLabel}</span>
                  <span
                    className="h-2.5 w-2.5 rounded-xs border border-[#2C2825]/30 castle:border-[#8E77A8] xianxia:border-[#D8B872]/60"
                    style={{ backgroundColor: swatch }}
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-1 font-mono text-base font-semibold text-[#2C2825] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6] tabular-nums">
                  {formatPollutantValue(p.key, val)}
                </div>
                <div className="text-[0.8125rem] text-[#8B8175] castle:text-[#A99CBE] xianxia:text-[#9EC2C7]">{p.unit}</div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Individual Stations Table with Official Station Attribute Types */}
      <div className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-[0.9375rem] font-bold text-[#2C2825] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
            境內測站明細與屬性分類
          </h3>
          <div className="flex flex-wrap items-center gap-3 text-[0.8125rem] text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6]">
            <span>● 一般站</span>
            <span>▲ 交通站</span>
            <span>■ 工業站</span>
            <span>◆ 背景站</span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#DDD4C5] bg-[#FAF6EE] castle:border-[#3D3155] castle:bg-[#141020] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5DDD0] bg-[#F3EDE0] text-[#5C534A] castle:border-[#3D3155] castle:bg-[#1E1730] castle:text-[#C5BACF] xianxia:border-[#2E5466] xianxia:bg-[#173040] xianxia:text-[#CBE0E3]">
                <th className="px-3 py-2 font-medium">測站</th>
                <th className="px-3 py-2 font-medium">屬性</th>
                <th className="px-3 py-2 text-right font-mono font-medium">AQI</th>
                <th className="px-3 py-2 text-right font-mono font-medium">PM2.5</th>
                <th className="px-3 py-2 text-right font-mono font-medium">O3</th>
                <th className="px-3 py-2 text-right font-mono font-medium">NO2</th>
                <th className="px-3 py-2 text-right font-mono font-medium">SO2</th>
                <th className="px-3 py-2 text-right font-medium">風場</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE5D7] castle:divide-[#2D2342] xianxia:divide-[#244354]">
              {stations.map((st) => {
                const stReading = snapshot?.stations[st.name];
                const meta = STATION_TYPE_META[st.type];
                const shapeSymbol =
                  meta.shape === 'circle'
                    ? '●'
                    : meta.shape === 'triangle'
                      ? '▲'
                      : meta.shape === 'square'
                        ? '■'
                        : '◆';

                return (
                  <tr key={st.id} className="hover:bg-[#F4EFE4] castle:hover:bg-[#1D162E] xianxia:hover:bg-[#173242]">
                    <td className="px-3 py-2 font-medium text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 text-[#7D7367] castle:text-[#A99CBE] xianxia:text-[#7CE0C3]" aria-hidden="true" />
                        {st.name}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span style={{ color: meta.color }} className="font-medium">
                        {shapeSymbol} {meta.label}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-[#2C2825] castle:text-[#F5EFE2] xianxia:text-[#F2C96B] tabular-nums">
                      {formatPollutantValue('aqi', readMetric(stReading, 'aqi'))}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] tabular-nums">
                      {formatPollutantValue('pm25', readMetric(stReading, 'pm25'))}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] tabular-nums">
                      {formatPollutantValue('o3', readMetric(stReading, 'o3'))}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] tabular-nums">
                      {formatPollutantValue('no2', readMetric(stReading, 'no2'))}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#2C2825] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] tabular-nums">
                      {formatPollutantValue('so2', readMetric(stReading, 'so2'))}
                    </td>
                    <td className="px-3 py-2 text-right text-[#6E655D] castle:text-[#BDB2CD] xianxia:text-[#B9D3D6] whitespace-nowrap font-mono tabular-nums">
                      {stReading
                        ? `${formatWindDirection(stReading)} ${formatWindSpeed(stReading)}`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
