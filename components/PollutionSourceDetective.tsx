'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  CircleAlert,
  CloudSun,
  Compass,
  Factory,
  FileText,
  Flame,
  Gauge,
  MapPin,
  PieChart,
  Radio,
  Search,
  TrendingDown,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { describeWeatherSignal, type CountyAirAttributionResult } from '@/lib/air-attribution';
import {
  formatPollutantValue,
  formatWindDirection,
  formatWindSpeed,
  getPollutantColor,
  POLLUTANT_LIST,
  STATION_TYPE_META,
} from '@/lib/air-quality';
import { analyzeCountyWeather, analyzePollutionSources } from '@/lib/analytics';
import {
  getStationsForCounty,
  POWER_PLANT_HISTORY_DATA,
  type CemsSummaryFetchResult,
} from '@/lib/dataset';
import { describeStaleForecast, formatTaipeiDisplayTime } from '@/lib/freshness';
import { readMetric, readWindDirection } from '@/lib/reading';
import {
  CEMS_STANDARD_DISCLAIMER,
  type AirForecastFile,
  type CemsAnomalyItem,
  type PlantCemsSummary,
} from '@/lib/moenv-normalizer';
import {
  getNearbyHistoryPlantForCounty,
  MILESTONE_CATEGORY_META,
  summarizePlantCoalReduction,
} from '@/lib/powerPlantHistory';
import { summarizeNationalSignals, SYNOPTIC_WIND_LABEL } from '@/lib/regional-attribution';
import type { HourSnapshot, PaletteMode, PollutantKey, TimeSlot, WorldThemeId } from '@/lib/types';
import ExpandableNote from './ExpandableNote';

interface PollutionSourceDetectiveProps {
  countyName: string;
  metric: PollutantKey;
  palette: PaletteMode;
  worldTheme?: WorldThemeId;
  snapshot: HourSnapshot | null;
  timeSlot: TimeSlot;
  airForecast: AirForecastFile | null;
  /** 今日固定污染源 CEMS 與燃燒塔摘要（歷史日期必傳 null） */
  cemsResult?: CemsSummaryFetchResult | null;
  /** timeSlot 是否為今天（臺北時區） */
  isToday: boolean;
  /** 觀測資料為內建示範資料 */
  isSeedMode: boolean;
  onClose: () => void;
}

/** 訊號來源標示：文字與圖示並用，不只靠顏色區分 */
const SIGNAL_SOURCE_META = {
  forecast: {
    label: '官方原文點名',
    icon: FileText,
    className:
      'border-[#3C6E91]/45 bg-[#3C6E91]/10 text-[#2A506B] castle:border-[#7CC8F8]/45 castle:bg-[#132236] castle:text-[#93C5FD] storybook:border-[#7FA0B0]/60 storybook:bg-[#EAF2F5] storybook:text-[#2F5364] wuxia:border-[#5B7B8C]/55 wuxia:bg-[#E7EEF1] wuxia:text-[#2D4754] xianxia:border-[#8BD3E6]/50 xianxia:bg-[#193040] xianxia:text-[#CBE0E3]',
  },
  observed: {
    label: '當地實測',
    icon: Radio,
    className:
      'border-[#2E6B52]/45 bg-[#2E6B52]/12 text-[#23543F] castle:border-[#49B58C]/55 castle:bg-[#143329] castle:text-[#84E6BD] storybook:border-[#6D9B79]/60 storybook:bg-[#EDF4EF] storybook:text-[#2F523B] wuxia:border-[#4D7A6E]/55 wuxia:bg-[#E4EFEA] wuxia:text-[#2D574C] xianxia:border-[#47B89B]/55 xianxia:bg-[#143836] xianxia:text-[#7CE0C3]',
  },
} as const;

const ATMOSPHERE_TITLE =
  'font-semibold text-[#332419] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]';
const ATMOSPHERE_BODY =
  'text-[#4E3E30] castle:text-[#D5CBE4] storybook:text-[#4E3E32] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]';
const ATMOSPHERE_MUTED =
  'text-[#5E4E3F] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]';

/** 大氣條件：訊號來源、綜觀風型與判讀依據；不輸出單一測站的境外結論。 */
function AtmosphereEvidence({
  attribution,
  isToday,
  isSeedMode,
  forecastMode,
}: {
  attribution: CountyAirAttributionResult;
  isToday: boolean;
  isSeedMode: boolean;
  forecastMode?: 'seed' | 'live';
}) {
  const { regional, synopticWind, officialContentExcerpt, sourceUpdatedAt } =
    attribution.layers.atmosphere;
  const windLabel = SYNOPTIC_WIND_LABEL[synopticWind.type];
  // 風型另有專列，依據清單不重複
  const basis = regional.basis.filter((text) => text !== windLabel);
  const national = summarizeNationalSignals(regional.national);
  const forecastTime = formatTaipeiDisplayTime(sourceUpdatedAt, 'datetime');
  const staleForecastNotice =
    isToday && forecastMode === 'live' ? describeStaleForecast(sourceUpdatedAt) : null;

  return (
    <div
      data-testid="detective-atmosphere-card"
      className="min-w-0 rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 text-left xl:col-span-2 castle:border-[#4A3C63] castle:bg-[#191426] storybook:border-[#D6C8B6] storybook:bg-[#FDF9F0] wuxia:rounded-[4px] wuxia:border-[#6E7470]/65 wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#122634]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBE0CC] pb-2 castle:border-[#3D3155] wuxia:border-[#CFC5B3] xianxia:border-[#26485A]">
        <div className="flex items-center gap-1.5">
          <CloudSun
            className="h-4 w-4 shrink-0 text-[#3C6E91] castle:text-[#7CC8F8] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#7CE0C3]"
            aria-hidden="true"
          />
          <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
            大氣條件
          </h3>
        </div>
        <span className={`text-[0.8125rem] ${ATMOSPHERE_MUTED}`}>
          {isSeedMode ? '示範觀測基準' : isToday ? '預報與實測對照' : '歷史日期只顯示當時的實測'}
        </span>
      </div>

      <p className={`mt-3 text-base leading-relaxed ${ATMOSPHERE_TITLE}`}>{attribution.headline}</p>

      {staleForecastNotice ? (
        <p
          data-testid="detective-stale-forecast"
          className="mt-2 flex items-start gap-1.5 rounded-md border border-[#B3833A]/55 bg-[#C78F37]/15 px-2.5 py-1.5 text-[0.875rem] leading-relaxed font-semibold text-[#6D470F] castle:border-[#D8B878]/55 castle:bg-[#332714] castle:text-[#F4DF7E] storybook:border-[#D9A83F]/60 storybook:bg-[#FBF1D6] storybook:text-[#6B4812] wuxia:rounded-[2px] wuxia:border-[#7F5E34]/50 wuxia:bg-[#EFE4D2] wuxia:text-[#5C4528] xianxia:border-[#D8B872]/55 xianxia:bg-[#2A2C22] xianxia:text-[#F2C96B]"
        >
          <CircleAlert className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{staleForecastNotice}</span>
        </p>
      ) : null}

      <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div>
            <h4 className={`text-[0.9375rem] ${ATMOSPHERE_TITLE}`}>天氣訊號</h4>
            {regional.signals.length > 0 ? (
              <ul className="mt-1.5 space-y-1.5">
                {regional.signals.map((signal, index) => {
                  const { label, icon: SourceIcon, className } = SIGNAL_SOURCE_META[signal.source];
                  return (
                    <li
                      key={`${signal.source}-${signal.kind}-${index}`}
                      className="flex flex-wrap items-center gap-x-2 gap-y-1"
                    >
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[0.8125rem] font-semibold wuxia:rounded-[2px] ${className}`}
                      >
                        <SourceIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {label}
                      </span>
                      <span className={`text-[0.9375rem] ${ATMOSPHERE_BODY}`}>
                        {describeWeatherSignal(signal)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={`mt-1 text-[0.9375rem] leading-relaxed ${ATMOSPHERE_BODY}`}>
                {isToday ? '這一帶目前沒有可用的天氣訊號。' : '這天的實測沒有可用的天氣訊號。'}
              </p>
            )}
          </div>

          <div>
            <h4 className={`text-[0.9375rem] ${ATMOSPHERE_TITLE}`}>全臺風型</h4>
            <p className={`mt-1 text-[0.9375rem] leading-relaxed ${ATMOSPHERE_BODY}`}>
              {windLabel ?? '背景測站風向不一致或資料不足，暫不判斷'}。
            </p>
            {synopticWind.anchorStations.length > 0 ? (
              <p className={`mt-0.5 text-[0.8125rem] leading-relaxed ${ATMOSPHERE_MUTED}`}>
                參考測站：{synopticWind.anchorStations.join('、')}
              </p>
            ) : null}
          </div>
        </div>

        <div className="min-w-0">
          <h4 className={`text-[0.9375rem] ${ATMOSPHERE_TITLE}`}>判讀依據</h4>
          {basis.length > 0 ? (
            <ul
              className={`mt-1 list-disc space-y-1 pl-5 text-[0.9375rem] leading-relaxed ${ATMOSPHERE_BODY}`}
            >
              {basis.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          ) : (
            <p className={`mt-1 text-[0.9375rem] leading-relaxed ${ATMOSPHERE_BODY}`}>
              沒有其他可列出的依據。
            </p>
          )}
        </div>
      </div>

      {national || officialContentExcerpt ? (
        <ExpandableNote
          className="mt-3"
          expandLabel="展開預報原文摘錄"
          collapseLabel="收合預報原文摘錄"
          testId="detective-forecast-excerpt"
        >
          {national ? <p>{national}</p> : null}
          {officialContentExcerpt ? (
            <p className={national ? 'mt-1' : ''}>原文摘錄：{officialContentExcerpt}</p>
          ) : null}
          {forecastTime ? (
            <p className="mt-1">
              出處：環境部空氣品質預報，{forecastMode === 'seed' ? '示範資料，' : ''}發布時間{' '}
              {forecastTime}
            </p>
          ) : null}
        </ExpandableNote>
      ) : null}
    </div>
  );
}

const CASTLE_STATION_TYPE_COLORS: Record<string, string> = {
  general: '#5FD9A6',
  traffic: '#FF8A75',
  industrial: '#C894FF',
  background: '#7CC8F8',
};

const XIANXIA_STATION_TYPE_COLORS: Record<string, string> = {
  general: '#7CE0C3',
  traffic: '#FFAE99',
  industrial: '#F2C96B',
  background: '#8BD3E6',
};

/**
 * Handmade cardstock / obsidian grimoire / wuxia Xuan-paper SVG donut chart for MOENV TEDS emission inventory shares.
 */
function TedsDonutSvg({
  point,
  line,
  area,
  isCastle = false,
  isStorybook = false,
  isWuxia = false,
  isXianxia = false,
}: {
  point: number;
  line: number;
  area: number;
  isCastle?: boolean;
  isStorybook?: boolean;
  isWuxia?: boolean;
  isXianxia?: boolean;
}) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const pointLen = (point / 100) * circumference;
  const lineLen = (line / 100) * circumference;
  const areaLen = (area / 100) * circumference;

  const pointStroke = isCastle ? '#E05A47' : isStorybook ? '#E06B53' : isWuxia ? '#B83B2E' : isXianxia ? '#FFAE99' : '#B4533C';
  const lineStroke = isCastle ? '#E5A93B' : isStorybook ? '#E8B84E' : isWuxia ? '#5B7B8C' : isXianxia ? '#F2C96B' : '#C98A32';
  const areaStroke = isCastle ? '#49B58C' : isStorybook ? '#6F8E78' : isWuxia ? '#4D7A6E' : isXianxia ? '#47B89B' : '#4C7A67';

  return (
    <svg
      viewBox="0 0 104 104"
      className="h-24 w-24 shrink-0"
      role="img"
      aria-label={`TEDS 排放結構：點源 ${point}%、線源 ${line}%、面源 ${area}%`}
    >
      <circle
        cx="52"
        cy="52"
        r={radius}
        fill={isCastle ? '#171226' : isStorybook ? '#FAF5EB' : isWuxia ? '#F7F3EA' : isXianxia ? '#132634' : '#FAF4E6'}
        stroke={isCastle ? '#342A4C' : isStorybook ? '#E4D8C7' : isWuxia ? '#D8CFC0' : isXianxia ? '#2A4C5E' : '#E5D8C0'}
        strokeWidth="13"
      />
      <g transform="rotate(-90 52 52)">
        {/* Point Source */}
        <circle
          cx="52"
          cy="52"
          r={radius}
          fill="none"
          stroke={pointStroke}
          strokeWidth="12"
          strokeDasharray={`${pointLen} ${circumference}`}
          strokeDashoffset="0"
        />
        {/* Line Source */}
        <circle
          cx="52"
          cy="52"
          r={radius}
          fill="none"
          stroke={lineStroke}
          strokeWidth="12"
          strokeDasharray={`${lineLen} ${circumference}`}
          strokeDashoffset={-pointLen}
        />
        {/* Area Source */}
        <circle
          cx="52"
          cy="52"
          r={radius}
          fill="none"
          stroke={areaStroke}
          strokeWidth="12"
          strokeDasharray={`${areaLen} ${circumference}`}
          strokeDashoffset={-(pointLen + lineLen)}
        />
      </g>
      <circle
        cx="52"
        cy="52"
        r="27"
        fill={isCastle ? '#171226' : isXianxia ? '#132634' : '#FBF7EE'}
        stroke={isCastle ? '#534470' : isXianxia ? '#2E5466' : '#DFD1B8'}
        strokeWidth="1"
      />
      <text
        x="52"
        y="48"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill={isCastle ? '#F0E8D8' : isXianxia ? '#EFF6F6' : '#332419'}
        fontFamily="var(--font-serif)"
      >
        TEDS
      </text>
      <text x="52" y="63" textAnchor="middle" fontSize="11" fill={isCastle ? '#C4B8D4' : isXianxia ? '#B9D3D6' : '#7A6855'}>
        排放清冊
      </text>
    </svg>
  );
}

/**
 * Handmade cardstock / obsidian grimoire / xianxia celadon 24-hour chemical fingerprint SVG curve chart.
 */
function ChemicalFingerprintChart({
  series,
  activeHour,
  mode,
  isCastle = false,
  isStorybook = false,
  isWuxia = false,
  isXianxia = false,
}: {
  series: { hour: string; no2: number | null; co: number | null; so2: number | null }[];
  activeHour: string;
  mode: 'traffic' | 'industrial';
  isCastle?: boolean;
  isStorybook?: boolean;
  isWuxia?: boolean;
  isXianxia?: boolean;
}) {
  const width = 380;
  const height = 144;
  const padL = 38;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xForHour = (h: number) => padL + (h / 23) * plotW;

  const maxNo2 = Math.max(36, ...series.map((d) => (d.no2 ?? 0) * 1.15));
  const maxCo = Math.max(0.9, ...series.map((d) => (d.co ?? 0) * 1.2));
  const maxSo2 = Math.max(6, ...series.map((d) => (d.so2 ?? 0) * 1.25));

  const yNo2 = (v: number) => padT + plotH - (v / maxNo2) * plotH;
  const yCo = (v: number) => padT + plotH - (v / maxCo) * plotH;
  const ySo2 = (v: number) => padT + plotH - (v / maxSo2) * plotH;

  // 缺測時段留白：曲線在該處中斷，不畫成 0，也不跨越相連
  const buildSegments = (
    key: 'no2' | 'co' | 'so2',
    toY: (v: number) => number
  ): { x: number; y: number }[][] => {
    const segments: { x: number; y: number }[][] = [];
    let current: { x: number; y: number }[] | null = null;
    for (const pt of series) {
      const value = pt[key];
      if (value === null) {
        current = null;
        continue;
      }
      if (current === null) {
        current = [];
        segments.push(current);
      }
      current.push({ x: xForHour(Number(pt.hour)), y: toY(value) });
    }
    return segments;
  };
  const toLine = (points: { x: number; y: number }[]) =>
    points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');

  const no2Path = buildSegments('no2', yNo2).map(toLine).join(' ');
  const coPath = buildSegments('co', yCo).map(toLine).join(' ');
  const so2Segments = buildSegments('so2', ySo2);
  const so2Path = so2Segments.map(toLine).join(' ');
  const so2Area = so2Segments
    .map(
      (seg) =>
        `${toLine(seg)} L${seg[seg.length - 1].x.toFixed(1)},${padT + plotH} L${seg[0].x.toFixed(1)},${padT + plotH} Z`
    )
    .join(' ');

  const activeX = xForHour(Number(activeHour));
  const activePt = series.find((s) => s.hour === activeHour);

  const no2Stroke = isCastle ? '#FF7A66' : isStorybook ? '#E06B53' : isWuxia ? '#B83B2E' : isXianxia ? '#FFAE99' : '#B4533C';
  const coStroke = isCastle ? '#5EEAD4' : isStorybook ? '#4E6B58' : isWuxia ? '#4D7A6E' : isXianxia ? '#7CE0C3' : '#4C7A67';
  const so2Stroke = isCastle ? '#C084FC' : isStorybook ? '#8F6289' : isWuxia ? '#5B7B8C' : isXianxia ? '#F2C96B' : '#7A4972';
  const axisFill = isCastle ? '#C5BACF' : isStorybook ? '#635044' : isWuxia ? '#4A5357' : isXianxia ? '#B9D3D6' : '#6D5C4B';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto"
      role="img"
      aria-label={mode === 'traffic' ? '24小時交通化學指紋 NO2 與 CO 曲線' : '24小時工業燃煤指紋 SO2 曲線'}
    >
      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        rx="4"
        fill={isCastle ? '#120E1D' : isStorybook ? '#FAF5EB' : isWuxia ? '#FAF6EE' : isXianxia ? '#10222E' : '#FBF7EE'}
        stroke={isCastle ? '#4D3F68' : isStorybook ? '#C9B9A6' : isWuxia ? '#C8BFA9' : isXianxia ? '#2E5466' : '#DFD1B8'}
        strokeWidth="1"
      />

      {[0.25, 0.5, 0.75].map((ratio) => {
        const y = padT + plotH * ratio;
        return (
          <line
            key={ratio}
            x1={padL}
            y1={y}
            x2={padL + plotW}
            y2={y}
            stroke={isCastle ? '#302647' : isXianxia ? '#224254' : '#E7DCC7'}
            strokeDasharray="3 3"
            strokeWidth="0.8"
          />
        );
      })}

      {mode === 'traffic' ? (
        <>
          <rect
            x={xForHour(7)}
            y={padT}
            width={xForHour(9) - xForHour(7)}
            height={plotH}
            fill={isCastle ? '#B89962' : isXianxia ? '#D8B872' : '#C98A32'}
            opacity={isCastle || isXianxia ? '0.16' : '0.14'}
          />
          <rect
            x={xForHour(17)}
            y={padT}
            width={xForHour(19) - xForHour(17)}
            height={plotH}
            fill={isCastle ? '#B89962' : isXianxia ? '#D8B872' : '#C98A32'}
            opacity={isCastle || isXianxia ? '0.16' : '0.14'}
          />
          <text
            x={xForHour(8)}
            y={padT + 13}
            textAnchor="middle"
            fontSize="11"
            fill={isCastle ? '#E3C27A' : isXianxia ? '#F2C96B' : '#8C5A21'}
          >
            早尖峰
          </text>
          <text
            x={xForHour(18)}
            y={padT + 13}
            textAnchor="middle"
            fontSize="11"
            fill={isCastle ? '#E3C27A' : isXianxia ? '#F2C96B' : '#8C5A21'}
          >
            晚尖峰
          </text>
        </>
      ) : null}

      <line
        x1={activeX}
        y1={padT}
        x2={activeX}
        y2={padT + plotH}
        stroke={isCastle ? '#D8B878' : isXianxia ? '#F2C96B' : '#B3833A'}
        strokeWidth="1.4"
        strokeDasharray="3 2"
      />

      {mode === 'traffic' ? (
        <>
          <path d={coPath} fill="none" stroke={coStroke} strokeWidth="1.8" strokeDasharray="4 2.5" />
          <path d={no2Path} fill="none" stroke={no2Stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {series.map((pt) => {
            if (pt.no2 === null) return null;
            const isCur = pt.hour === activeHour;
            return (
              <circle
                key={pt.hour}
                cx={xForHour(Number(pt.hour))}
                cy={yNo2(pt.no2)}
                r={isCur ? 3.8 : 2.1}
                fill={isCur ? '#F5CF7B' : no2Stroke}
                stroke={isCastle ? '#120E1D' : isXianxia ? '#10222E' : '#332419'}
                strokeWidth={isCur ? 1.2 : 0.5}
              />
            );
          })}
          {activePt && activePt.co !== null ? (
            <circle
              cx={xForHour(Number(activePt.hour))}
              cy={yCo(activePt.co)}
              r="3.2"
              fill={coStroke}
              stroke={isCastle ? '#120E1D' : isXianxia ? '#10222E' : '#FFFBF2'}
              strokeWidth="1"
            />
          ) : null}
        </>
      ) : (
        <>
          {so2Area ? (
            <path d={so2Area} fill={isCastle ? '#C084FC' : isXianxia ? '#F2C96B' : '#B3833A'} opacity="0.16" />
          ) : null}
          <path d={so2Path} fill="none" stroke={so2Stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {series.map((pt) => {
            if (pt.so2 === null) return null;
            const isCur = pt.hour === activeHour;
            return (
              <circle
                key={pt.hour}
                cx={xForHour(Number(pt.hour))}
                cy={ySo2(pt.so2)}
                r={isCur ? 3.8 : 2.1}
                fill={isCur ? '#F5CF7B' : so2Stroke}
                stroke={isCastle ? '#120E1D' : isXianxia ? '#10222E' : '#332419'}
                strokeWidth={isCur ? 1.2 : 0.5}
              />
            );
          })}
        </>
      )}

      <text x={padL - 5} y={padT + 11} textAnchor="end" fontSize="11" fill={axisFill} fontFamily="monospace">
        {mode === 'traffic' ? Math.round(maxNo2) : maxSo2.toFixed(1)}
      </text>
      <text x={padL - 5} y={padT + plotH} textAnchor="end" fontSize="11" fill={axisFill} fontFamily="monospace">
        0
      </text>

      {[0, 6, 12, 18, 23].map((h) => (
        <text
          key={h}
          x={xForHour(h)}
          y={height - 6}
          textAnchor="middle"
          fontSize="11"
          fill={isCastle ? '#C5BACF' : isXianxia ? '#B9D3D6' : '#5C4B3B'}
          fontFamily="monospace"
        >
          {String(h).padStart(2, '0')}時
        </text>
      ))}
    </svg>
  );
}

function formatCemsRatio(item: CemsAnomalyItem): string {
  if (item.std !== null && item.std > 0) {
    return `${item.value} / ${item.std} ${item.unit}`.trim();
  }
  return `${item.value} ${item.unit}`.trim();
}

function CemsEvidenceCard({
  countyName,
  timeSlot,
  cemsResult,
  matchedPlantIds,
}: {
  countyName: string;
  timeSlot: TimeSlot;
  cemsResult: CemsSummaryFetchResult;
  matchedPlantIds: readonly string[];
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => setNowMs(Date.now()));
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(timer);
    };
  }, []);

  if (cemsResult.status === 'legacy_version') {
    return (
      <div
        data-testid="detective-cems-card"
        className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 xl:col-span-2 castle:border-[#4A3C63] castle:bg-[#191426] storybook:border-[#D9CBB6] storybook:bg-[#FAF5EB] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#122634]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Factory className="h-4 w-4 text-[#8C5E22] castle:text-[#D8B878] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]" aria-hidden="true" />
          <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
            固定污染源煙道監測（CEMS）
          </h3>
        </div>
        <p className="mt-2 text-left text-[0.875rem] leading-relaxed text-[#5E4E3F] castle:text-[#CFC6DE] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
          監測摘要格式升級中（遠端仍為舊版 v1.0，為避免誤判暫不顯示異常計數），待排程產出 v1.1 後將自動恢復。
        </p>
      </div>
    );
  }

  if (cemsResult.status !== 'ok') {
    return (
      <div
        data-testid="detective-cems-card"
        className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 xl:col-span-2 castle:border-[#4A3C63] castle:bg-[#191426] storybook:border-[#D9CBB6] storybook:bg-[#FAF5EB] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#122634]"
      >
        <p className="text-left text-[0.875rem] text-[#5E4E3F] castle:text-[#CFC6DE] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
          固定污染源煙道監測（CEMS）：目前暫無可用資料，不影響空品觀測判讀。
        </p>
      </div>
    );
  }

  const cems = cemsResult.data;
  const county = cems.byCounty[countyName] ?? null;
  const stackTotal = county?.operatingStacks.total ?? 0;
  const exceededCount = county?.exceededCount ?? 0;
  const nearLimitCount = county?.nearLimitCount ?? 0;
  const flareActiveCount = county?.flareActiveCount ?? 0;
  const flareAbnormalCount = county?.flareAbnormalCount ?? 0;

  // 以當下時間計算即時資料年齡（避免 Worker 停擺時 fetchedAt 與 sourceUpdatedAt 一起停在舊值而漏報延遲）
  const isStale = (() => {
    if (!cems.sourceUpdatedAt || nowMs === null) return false;
    const ms = Date.parse(cems.sourceUpdatedAt);
    return Number.isFinite(ms) && nowMs - ms > 3 * 60 * 60 * 1000;
  })();

  const selectedHourText = `${timeSlot.date} ${timeSlot.hour}:00`;
  const isDifferentHour = Boolean(cems.latestDataHour && cems.latestDataHour !== selectedHourText);

  const relatedPlants: PlantCemsSummary[] = [];
  const seenPlant = new Set<string>();
  for (const id of matchedPlantIds) {
    const p = cems.byPlant[id];
    if (p && !seenPlant.has(p.plantId)) {
      seenPlant.add(p.plantId);
      relatedPlants.push(p);
    }
  }
  for (const p of Object.values(cems.byPlant)) {
    if (p.county === countyName && !seenPlant.has(p.plantId)) {
      seenPlant.add(p.plantId);
      relatedPlants.push(p);
    }
  }

  const statusText =
    exceededCount > 0
      ? `小時值逾限 ${exceededCount} 筆`
      : nearLimitCount > 0
        ? `接近上限 ${nearLimitCount} 筆`
        : stackTotal > 0
          ? '無逾限紀錄'
          : '本縣市目前無連線煙道';

  return (
    <div
      data-testid="detective-cems-card"
      className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 xl:col-span-2 castle:border-[#4A3C63] castle:bg-[#191426] storybook:border-[#D9CBB6] storybook:bg-[#FAF5EB] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#122634]"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#EBE0CC] pb-2 castle:border-[#3D3155] xianxia:border-[#26485A]">
        <div className="flex flex-wrap items-center gap-2">
          <Factory className="h-4 w-4 text-[#8C5E22] castle:text-[#D8B878] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]" aria-hidden="true" />
          <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
            固定污染源煙道監測（CEMS）
          </h3>
          {cems.dataMode === 'seed' ? (
            <span className="rounded-md border border-[#B3833A]/50 bg-[#F5E8CE] px-2 py-0.5 text-[0.8125rem] font-semibold text-[#6F4B18] castle:border-[#6B548A] castle:bg-[#2A203E] castle:text-[#E8C984] storybook:border-[#C9B9A6] storybook:bg-[#EFE6D4] storybook:text-[#4E3D31] wuxia:border-[#C5BBA8] wuxia:bg-[#EFE8D9] wuxia:text-[#2D3538] xianxia:border-[#D8B872]/60 xianxia:bg-[#193545] xianxia:text-[#F2C96B]">
              示範基準
            </span>
          ) : null}
        </div>
        <span className="font-mono text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
          最新監測資料時間：{cems.latestDataHour ?? '未提供'}
          {isStale ? '（資料延遲逾 3 小時）' : ''}
        </span>
      </div>

      <ExpandableNote
        defaultOpen={false}
        testId="detective-cems-expandable"
        expandLabel="展開煙道與燃燒塔明細"
        collapseLabel="收合煙道與燃燒塔明細"
        summary={
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-left text-[0.9375rem] text-[#332419] castle:text-[#EFE6F7] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
            <span>
              <strong>{countyName}</strong> 連線運轉煙道 <strong>{stackTotal}</strong> 支
              {county && stackTotal > 0
                ? `（發電 ${county.operatingStacks.power}／工業 ${county.operatingStacks.industry}／焚化 ${county.operatingStacks.incinerator}）`
                : ''}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[0.8125rem] font-bold ${
                exceededCount > 0
                  ? 'border-red-700/50 bg-red-100/90 text-red-900 castle:border-red-400/60 castle:bg-red-950/60 castle:text-red-100 storybook:border-red-700/50 storybook:bg-red-100 storybook:text-red-900 wuxia:border-[#B83B2E]/60 wuxia:bg-[#F5E0DC] wuxia:text-[#7D1E15] xianxia:border-red-400/60 xianxia:bg-red-950/65 xianxia:text-red-100'
                  : nearLimitCount > 0
                    ? 'border-amber-700/50 bg-amber-100/90 text-amber-950 castle:border-amber-400/60 castle:bg-amber-950/60 castle:text-amber-100 storybook:border-amber-700/50 storybook:bg-amber-100 storybook:text-amber-950 wuxia:border-[#9E7022]/60 wuxia:bg-[#F4EBD6] wuxia:text-[#5C3D0E] xianxia:border-amber-400/60 xianxia:bg-amber-950/65 xianxia:text-amber-100'
                    : 'border-[#4C7A67]/45 bg-[#E7F2EC] text-[#22503D] castle:border-[#49B58C]/50 castle:bg-[#143329] castle:text-[#84E6BD] storybook:border-[#4E6B58]/50 storybook:bg-[#EAF1EC] storybook:text-[#2A4D38] wuxia:border-[#4D7A6E]/55 wuxia:bg-[#E4EFEA] wuxia:text-[#2D574C] xianxia:border-[#47B89B]/55 xianxia:bg-[#143836] xianxia:text-[#7CE0C3]'
              }`}
            >
              {statusText}
            </span>
            {flareActiveCount > 0 ? (
              <span className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#CFC6DE] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                燃燒塔啟用 {flareActiveCount} 座{flareAbnormalCount > 0 ? `（異常 ${flareAbnormalCount}）` : ''}
              </span>
            ) : null}
          </div>
        }
      >
        <div className="space-y-3.5 text-left text-[0.875rem] text-[#3B3026] castle:text-[#E5DCF2] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#E5F2F3]">
          {isDifferentHour ? (
            <p className="rounded-lg border border-amber-700/40 bg-amber-50/90 px-3 py-2 text-[#5E3E12] castle:border-amber-400/50 castle:bg-amber-950/45 castle:text-amber-100 storybook:border-amber-700/40 storybook:bg-amber-50 storybook:text-[#5E3E12] wuxia:border-[#9E7022]/45 wuxia:bg-[#F4EBD6] wuxia:text-[#5C3D0E] xianxia:border-amber-400/50 xianxia:bg-amber-950/55 xianxia:text-amber-100">
              提示：此為環境部最新監測資料時間（{cems.latestDataHour}），與目前檢視的空品時段（{selectedHourText}）可能不同。
            </p>
          ) : null}

          {/* 1. 逾限與接近上限明細（響應式可換行清單，禁用寬表格） */}
          {county && (county.exceededItems.length > 0 || county.nearLimitItems.length > 0) ? (
            <div className="space-y-2">
              <p className="font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                小時值異常與接近標準上限項目（小時值逾限不等於法規違法）
              </p>
              <div className="space-y-1.5">
                {[...county.exceededItems, ...county.nearLimitItems].map((item, idx) => (
                  <div
                    key={`${item.cno}-${item.polNo}-${item.itemDesc}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-[#E6DAC5] bg-white/75 px-3 py-2 castle:border-[#3D3155] castle:bg-[#141020] storybook:border-[#D5C6AE] storybook:bg-[#FDF9F0] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] xianxia:border-[#26485A] xianxia:bg-[#0E1E29]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-[#332419] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        {item.abbr}
                      </span>
                      <span className="ml-1.5 font-mono text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                        {item.polNo} · {item.itemDesc}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[0.8125rem] text-[#3B3026] castle:text-[#E5DCF2] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                      <span className="tabular-nums">{formatCemsRatio(item)}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-bold ${
                          item.status === 'exceeded'
                            ? 'bg-red-100 text-red-900 castle:bg-red-950/80 castle:text-red-200 xianxia:bg-red-950/80 xianxia:text-red-100'
                            : 'bg-amber-100 text-amber-950 castle:bg-amber-950/80 castle:text-amber-200 xianxia:bg-amber-950/80 xianxia:text-amber-100'
                        }`}
                      >
                        {item.status === 'exceeded' ? '小時值逾限' : '接近上限'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-[#5E4E3F] castle:text-[#CFC6DE] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
              本縣市目前連線有效污染測項無逾限或接近標準上限紀錄（未訂標準或輔助監測項目不列入異常計數）。
            </p>
          )}

          {/* 2. 廢氣燃燒塔明細 */}
          {county && county.flareItems.length > 0 ? (
            <div className="space-y-1.5">
              <p className="font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                廢氣燃燒塔啟用／異常紀錄
              </p>
              {county.flareItems.map((flare, idx) => (
                <div
                  key={`${flare.cno || flare.abbr}-${flare.polNo}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E6DAC5] bg-white/75 px-3 py-2 castle:border-[#3D3155] castle:bg-[#141020] storybook:border-[#D5C6AE] storybook:bg-[#FDF9F0] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] xianxia:border-[#26485A] xianxia:bg-[#0E1E29]"
                >
                  <span className="font-semibold text-[#332419] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                    {flare.abbr}（{flare.polNo}）
                  </span>
                  <span className="font-mono text-[0.8125rem] text-[#5E4E3F] castle:text-[#CFC6DE] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
                    {flare.status === 'abnormal' ? '異常：' : '啟用：'}
                    {flare.statusDesc}
                    {flare.flowRate !== null && flare.flowRate !== undefined ? ` · 流量 ${flare.flowRate}` : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {/* 3. 本縣市與鄰近主力電廠 CEMS 摘要 */}
          {relatedPlants.length > 0 ? (
            <div className="space-y-1.5">
              <p className="font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                本縣市與鄰近主力電廠煙道最高測值
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {relatedPlants.map((plant) => (
                  <div
                    key={plant.plantId}
                    className="rounded-lg border border-[#E6DAC5] bg-white/75 px-3 py-2 castle:border-[#3D3155] castle:bg-[#141020] storybook:border-[#D5C6AE] storybook:bg-[#FDF9F0] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] xianxia:border-[#26485A] xianxia:bg-[#0E1E29]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-bold text-[#332419] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                        {plant.name}（{plant.operatingStacks} 支）
                      </span>
                      <span className="text-[0.8125rem] font-semibold text-[#5E4E3F] castle:text-[#CFC6DE] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#7CE0C3]">
                        {plant.status === 'exceeded'
                          ? '有逾限項目'
                          : plant.status === 'near_limit'
                            ? '接近上限'
                            : '無逾限'}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[0.8125rem] text-[#5E4E3F] castle:text-[#CFC6DE] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
                      {plant.pollutants.so2 ? (
                        <span>
                          SO2 {plant.pollutants.so2.maxValue}
                          {plant.pollutants.so2.std ? `/${plant.pollutants.so2.std}` : ''} {plant.pollutants.so2.unit}
                        </span>
                      ) : null}
                      {plant.pollutants.nox ? (
                        <span>
                          NOx {plant.pollutants.nox.maxValue}
                          {plant.pollutants.nox.std ? `/${plant.pollutants.nox.std}` : ''} {plant.pollutants.nox.unit}
                        </span>
                      ) : null}
                      {plant.pollutants.opacity ? (
                        <span>
                          不透光率 {plant.pollutants.opacity.maxValue}
                          {plant.pollutants.opacity.std ? `/${plant.pollutants.opacity.std}` : ''}%
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* 4. 標準來源與免責聲明 */}
          <p className="border-t border-[#E4D4B9] pt-2.5 text-[0.8125rem] leading-relaxed text-[#6D5C4B] castle:border-[#3A2E52] castle:text-[#BEB2D1] storybook:border-[#D5C6AE] storybook:text-[#5B483D] wuxia:border-[#C5BBA8] wuxia:text-[#4A5357] xianxia:border-[#26485A] xianxia:text-[#B9D3D6]">
            {CEMS_STANDARD_DISCLAIMER}
            <br />
            出處：{cems.sourceAttribution}
          </p>
        </div>
      </ExpandableNote>
    </div>
  );
}

export default function PollutionSourceDetective({
  countyName,
  metric,
  palette,
  worldTheme = 'papercraft',
  snapshot,
  timeSlot,
  airForecast,
  cemsResult = null,
  isToday,
  isSeedMode,
  onClose,
}: PollutionSourceDetectiveProps) {
  const [activeTab, setActiveTab] = useState<'detective' | 'stations'>('detective');
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';

  const analysis = useMemo(() => {
    // 日檔晚於畫面載入時，快照更新後須重新分析
    void snapshot;
    return analyzePollutionSources(countyName, timeSlot.date, timeSlot.hour);
  }, [countyName, timeSlot.date, timeSlot.hour, snapshot]);

  const weatherAttribution = useMemo(
    () => analyzeCountyWeather({ countyName, snapshot, timeSlot, forecast: airForecast, isToday }),
    [countyName, snapshot, timeSlot, airForecast, isToday]
  );

  const stations = useMemo(() => getStationsForCounty(countyName), [countyName]);

  const nearbyHistoryMatch = useMemo(() => {
    const direct = getNearbyHistoryPlantForCounty(POWER_PLANT_HISTORY_DATA, countyName);
    if (direct) return direct;
    const correlations = analysis?.powerPlantCorrelations ?? [];
    const nearestCorrelated = correlations.find((c) =>
      POWER_PLANT_HISTORY_DATA.plants.some((p) => p.id === c.plant.id)
    );
    if (nearestCorrelated) {
      return getNearbyHistoryPlantForCounty(
        POWER_PLANT_HISTORY_DATA,
        countyName,
        nearestCorrelated.plant.id
      );
    }
    return null;
  }, [countyName, analysis]);

  const nearbyCoalSummary = useMemo(
    () => (nearbyHistoryMatch ? summarizePlantCoalReduction(nearbyHistoryMatch.plant) : null),
    [nearbyHistoryMatch]
  );

  if (!analysis) return null;

  const {
    zoneLabel,
    currentReading,
    teds,
    hourlySeries,
    trafficPeakInsight,
    industrialSo2Insight,
    stationGroupAverages,
    trafficIncrementPm25,
    trafficIncrementNo2,
    industrialIncrementPm25,
    industrialIncrementSo2,
    backgroundReference,
    powerPlantCorrelations,
  } = analysis;

  const windFrom = readWindDirection(currentReading);
  const chartSeries = hourlySeries.map((pt) => ({
    hour: pt.hour,
    no2: readMetric(pt.reading, 'no2'),
    co: readMetric(pt.reading, 'co'),
    so2: readMetric(pt.reading, 'so2'),
  }));

  const maxGroupPm25 = Math.max(25, ...stationGroupAverages.map((g) => g.pm25));
  const topPlants = powerPlantCorrelations.slice(0, 4);

  const powerHref = '/power';

  return (
    <section
      data-testid="pollution-source-detective"
      aria-label={`${countyName} 污染成因偵探手札`}
      className="desk-cardstock scroll-mt-20 rounded-xl p-4 sm:p-5"
    >
      {/* Header Band */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DFD1B8] pb-3 castle:border-[#3D3155] xianxia:border-[#2E5466]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md border border-[#B3833A]/50 bg-[#B3833A]/15 px-2 py-0.5 text-[0.8125rem] font-semibold text-[#5E3E12] castle:border-[#B89962]/55 castle:bg-[#2A203E] castle:text-[#E8C984] xianxia:border-[#D8B872]/55 xianxia:bg-[#193545] xianxia:text-[#F2C96B]">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              污染成因偵探手札
            </span>
            <h2 className="font-serif text-lg font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
              {countyName}
            </h2>
            <span className="text-sm text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              {zoneLabel}空品區 · {stations.length} 座測站 · {timeSlot.date.replace(/-/g, '/')}{' '}
              {timeSlot.hour}:00
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-[#5E4D3D] castle:text-[#C5BACF] xianxia:text-[#CBE0E3]">
            <span className="inline-flex items-center gap-1">
              <Compass
                className="h-3.5 w-3.5 text-[#3B6253] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]"
                aria-hidden="true"
              />
              {formatWindDirection(currentReading)}
              {windFrom === null ? '' : ` (${windFrom}°)`} ·{' '}
              <span className="font-mono font-semibold tabular-nums castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                {formatWindSpeed(currentReading)}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 text-[0.8125rem] castle:border-[#4A3C63] castle:bg-[#141020] wuxia:border-[#C5BBA8] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
            role="tablist"
            aria-label="縣市檢視分頁"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'detective'}
              onClick={() => setActiveTab('detective')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'detective'
                  ? 'bg-[#FFFBF2] text-[#332419] shadow-xs castle:border castle:border-[#C9A66B]/75 castle:bg-[#3A2857] castle:text-[#F6E2B3] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/75 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                  : 'text-[#6D5C4B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
              }`}
            >
              成因溯源
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stations'}
              onClick={() => setActiveTab('stations')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'stations'
                  ? 'bg-[#FFFBF2] text-[#332419] shadow-xs castle:border castle:border-[#C9A66B]/75 castle:bg-[#3A2857] castle:text-[#F6E2B3] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/75 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                  : 'text-[#6D5C4B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
              }`}
            >
              境內測站明細 ({stations.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-[#CBBBA0] bg-[#FFFBF2] px-2.5 py-1.5 text-[0.8125rem] font-medium text-[#332419] hover:bg-[#EFE5D3] transition-colors whitespace-nowrap shrink-0 castle:border-[#5D4C7A] castle:bg-[#1E172E] castle:text-[#E5DBEE] castle:hover:bg-[#2B2240] xianxia:border-[#D8B872]/65 xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1B3849]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>關閉</span>
          </button>
        </div>
      </div>

      {/* Compact 7-Pollutant Ribbon */}
      <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
        {POLLUTANT_LIST.map((p) => {
          const val = readMetric(currentReading, p.key);
          const active = p.key === metric;
          const swatch = getPollutantColor(p.key, val, palette, worldTheme);
          return (
            <div
              key={p.key}
              className={`rounded-lg border px-2.5 py-1.5 ${
                active
                  ? 'border-[#332419] bg-[#FFFBF2] castle:border-[#D8B878] castle:bg-[#241B38] xianxia:border-[#D8B872] xianxia:bg-[#1B3A4C]'
                  : 'border-[#E2D6C0] bg-[#FBF6EB]/85 castle:border-[#3D3155] castle:bg-[#181325] xianxia:border-[#2A4C5E] xianxia:bg-[#112330]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[0.8125rem] font-medium text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                  {p.shortLabel}
                </span>
                <span
                  className="h-2.5 w-2.5 rounded-xs border border-[#332419]/30 castle:border-[#8E77A8] xianxia:border-[#D8B872]/60"
                  style={{ backgroundColor: swatch }}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-0.5 font-mono text-base font-semibold text-[#332419] tabular-nums castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                {formatPollutantValue(p.key, val)}
              </div>
              <div className="text-[0.8125rem] text-[#8B7B68] castle:text-[#A99CBE] xianxia:text-[#9EC2C7]">{p.unit}</div>
            </div>
          );
        })}
      </div>

      {activeTab === 'detective' ? (
        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
          {weatherAttribution ? (
            <AtmosphereEvidence
              attribution={weatherAttribution}
              isToday={isToday}
              isSeedMode={isSeedMode}
              forecastMode={airForecast?.dataMode}
            />
          ) : null}

          {/* EVIDENCE 1: MOENV TEDS Emission Inventory Structure */}
          <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#122634]">
            <div className="flex items-center justify-between gap-2 border-b border-[#EBE0CC] pb-2 castle:border-[#3D3155] xianxia:border-[#26485A]">
              <div className="flex items-center gap-1.5">
                <PieChart
                  className="h-4 w-4 text-[#9A3412] castle:text-[#E56B7A] xianxia:text-[#F2C96B]"
                  aria-hidden="true"
                />
                <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                  1. 官方排放清冊結構 (TEDS)
                </h3>
              </div>
              <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6]">
                點・線・面佔比
              </span>
            </div>

            <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
              <TedsDonutSvg
                point={teds.point}
                line={teds.line}
                area={teds.area}
                isCastle={isCastle}
                isStorybook={isStorybook}
                isWuxia={isWuxia}
                isXianxia={isXianxia}
              />

              <div className="w-full flex-1 space-y-2.5 text-sm">
                {[
                  {
                    label: '點源（電廠／大型工廠）',
                    pct: teds.point,
                    color: isCastle ? '#E05A47' : isStorybook ? '#E06B53' : isWuxia ? '#B83B2E' : isXianxia ? '#FFAE99' : '#B4533C',
                  },
                  {
                    label: '線源（汽機車／柴油大貨車）',
                    pct: teds.line,
                    color: isCastle ? '#E5A93B' : isStorybook ? '#E8B84E' : isWuxia ? '#5B7B8C' : isXianxia ? '#F2C96B' : '#C98A32',
                  },
                  {
                    label: '面源（餐飲油煙／營建揚塵）',
                    pct: teds.area,
                    color: isCastle ? '#49B58C' : isStorybook ? '#6F8E78' : isWuxia ? '#4D7A6E' : isXianxia ? '#47B89B' : '#4C7A67',
                  },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-medium text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                        {item.label}
                      </span>
                      <span className="font-mono font-semibold text-[#332419] tabular-nums castle:text-[#F5EFE2] xianxia:text-[#F2C96B]">
                        {item.pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EAE0CE] castle:bg-[#2B2240] xianxia:bg-[#1E3B4C]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2.5 text-right text-[0.8125rem] text-[#7A6855] castle:text-[#A99CBE] xianxia:text-[#9EC2C7]">
              出處：環境部排放清冊 TEDS 13.0
            </div>
          </div>

          {/* EVIDENCE 2: 24-Hour Chemical Fingerprint Curves (NO2/CO & SO2) */}
          <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#122634]">
            <div className="flex items-center justify-between gap-2 border-b border-[#EBE0CC] pb-2 castle:border-[#3D3155] xianxia:border-[#26485A]">
              <div className="flex items-center gap-1.5">
                <Activity
                  className="h-4 w-4 text-[#B4533C] castle:text-[#FF7A66] xianxia:text-[#7CE0C3]"
                  aria-hidden="true"
                />
                <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                  2. 24 小時化學指紋曲線
                </h3>
              </div>
              <span className="font-mono text-[0.8125rem] text-[#7A6855] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6]">
                目前 {timeSlot.hour}:00
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between gap-1 text-[0.8125rem] whitespace-nowrap">
                  <span className="font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                    交通特徵 (NO2 / CO)
                  </span>
                  <span className="font-mono text-[#B4533C] tabular-nums castle:text-[#FF8A75] xianxia:text-[#FFAE99]">
                    峰 {trafficPeakInsight.peakNo2 ?? '—'} ppb
                  </span>
                </div>
                <ChemicalFingerprintChart
                  series={chartSeries}
                  activeHour={timeSlot.hour}
                  mode="traffic"
                  isCastle={isCastle}
                  isStorybook={isStorybook}
                  isWuxia={isWuxia}
                  isXianxia={isXianxia}
                />
                <p className="mt-1 text-left text-[0.8125rem] leading-relaxed text-[#6D5C4B] castle:text-[#C5BACF] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                  {trafficPeakInsight.summary}
                </p>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-1 text-[0.8125rem] whitespace-nowrap">
                  <span className="font-semibold text-[#332419] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                    燃煤工業 (SO2)
                  </span>
                  <span className="font-mono text-[#7A4972] tabular-nums castle:text-[#C894FF] storybook:text-[#8F6289] wuxia:text-[#5B7B8C] xianxia:text-[#F2C96B]">
                    峰 {industrialSo2Insight.peakSo2 ?? '—'} ppb
                  </span>
                </div>
                <ChemicalFingerprintChart
                  series={chartSeries}
                  activeHour={timeSlot.hour}
                  mode="industrial"
                  isCastle={isCastle}
                  isStorybook={isStorybook}
                  isWuxia={isWuxia}
                  isXianxia={isXianxia}
                />
                <p className="mt-1 text-left text-[0.8125rem] leading-relaxed text-[#6D5C4B] castle:text-[#C5BACF] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                  {industrialSo2Insight.summary}
                </p>
              </div>
            </div>
          </div>

          {/* EVIDENCE 3: Station Type Comparison & Background Station Reference */}
          <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#122634]">
            <div className="flex items-center justify-between gap-2 border-b border-[#EBE0CC] pb-2 castle:border-[#3D3155] xianxia:border-[#26485A]">
              <div className="flex items-center gap-1.5">
                <Radio
                  className="h-4 w-4 text-[#3C6E91] castle:text-[#7CC8F8] xianxia:text-[#7CE0C3]"
                  aria-hidden="true"
                />
                <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                  3. 測站屬性對照
                </h3>
              </div>
              <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6]">
                背景測站參考
              </span>
            </div>

            <div className="mt-3 rounded-lg border border-[#E5D8C2] bg-[#F7F0E2] p-3 castle:border-[#3D3155] castle:bg-[#141020] xianxia:border-[#26485A] xianxia:bg-[#0E1E29]">
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-md bg-[#FFFBF2] px-2 py-1.5 border border-[#E5D8C2] castle:border-[#3D3155] castle:bg-[#1C162B] xianxia:border-[#2A4C5E] xianxia:bg-[#152936]">
                  <div className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">富貴角站</div>
                  <div className="font-mono text-base font-bold text-[#3C6E91] tabular-nums castle:text-[#7CC8F8] xianxia:text-[#8BD3E6]">
                    {backgroundReference.fugueiPm25 ?? '—'}
                  </div>
                  <div className="text-[0.8125rem] text-[#8B7B68] castle:text-[#A99CBE] xianxia:text-[#9EC2C7]">µg/m³</div>
                </div>
                <div className="rounded-md bg-[#FFFBF2] px-2 py-1.5 border border-[#E5D8C2] castle:border-[#3D3155] castle:bg-[#1C162B] xianxia:border-[#2A4C5E] xianxia:bg-[#152936]">
                  <div className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">馬祖站</div>
                  <div className="font-mono text-base font-bold text-[#3C6E91] tabular-nums castle:text-[#7CC8F8] xianxia:text-[#8BD3E6]">
                    {backgroundReference.matsuPm25 ?? '—'}
                  </div>
                  <div className="text-[0.8125rem] text-[#8B7B68] castle:text-[#A99CBE] xianxia:text-[#9EC2C7]">µg/m³</div>
                </div>
              </div>
              <p className="mt-2 text-left text-[0.8125rem] leading-relaxed text-[#524336] castle:text-[#D5C9E2] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#CBE0E3]">
                背景測站 PM2.5 參考，不代表{countyName}的污染來源。
              </p>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                <span className="font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                  同縣市測站類型 PM2.5 均值對照
                </span>
                <div className="flex flex-wrap gap-2 font-mono">
                  {trafficIncrementNo2 !== null ? (
                    <span className="text-[#B4533C] castle:text-[#FF8A75] xianxia:text-[#FFAE99]">
                      交通站 NO2 {trafficIncrementNo2 >= 0 ? '+' : ''}
                      {trafficIncrementNo2} ppb
                    </span>
                  ) : null}
                  {industrialIncrementSo2 !== null ? (
                    <span className="text-[#6E4F7D] castle:text-[#C894FF] xianxia:text-[#F2C96B]">
                      工業站 SO2 {industrialIncrementSo2 >= 0 ? '+' : ''}
                      {industrialIncrementSo2} ppb
                    </span>
                  ) : null}
                </div>
              </div>

              {stationGroupAverages.map((grp) => {
                const meta = STATION_TYPE_META[grp.type];
                const barColor = isCastle
                  ? CASTLE_STATION_TYPE_COLORS[grp.type] ?? meta.color
                  : isXianxia
                    ? XIANXIA_STATION_TYPE_COLORS[grp.type] ?? meta.color
                    : meta.color;
                const widthPct = Math.min(100, Math.round((grp.pm25 / maxGroupPm25) * 100));
                return (
                  <div key={grp.type} className="space-y-0.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-medium" style={{ color: barColor }}>
                        {meta.label}（{grp.count} 站）
                      </span>
                      <span className="font-mono text-[0.8125rem] text-[#332419] tabular-nums castle:text-[#E8DFF2] xianxia:text-[#EFF6F6]">
                        PM2.5 <strong>{grp.pm25}</strong> · NO2 {grp.no2} · SO2 {grp.so2}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EAE0CE] castle:bg-[#2B2240] xianxia:bg-[#1E3B4C]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${widthPct}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </div>
                );
              })}

              {trafficIncrementPm25 !== null || industrialIncrementPm25 !== null ? (
                <div className="pt-1 text-[0.8125rem] leading-relaxed text-[#6D5C4B] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6]">
                  {trafficIncrementPm25 !== null
                    ? `交通測站較一般站 PM2.5 ${trafficIncrementPm25 >= 0 ? `高出 +${trafficIncrementPm25}` : `低 ${trafficIncrementPm25}`} µg/m³；`
                    : ''}
                  {industrialIncrementPm25 !== null
                    ? `工業測站較一般站 PM2.5 ${industrialIncrementPm25 >= 0 ? `高出 +${industrialIncrementPm25}` : `低 ${industrialIncrementPm25}`} µg/m³。`
                    : ''}
                </div>
              ) : null}
            </div>
          </div>

          {/* EVIDENCE 4: Thermal Power Plant Capacity Load & Upwind Vector */}
          <div className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#122634]">
            <div className="flex items-center justify-between gap-2 border-b border-[#EBE0CC] pb-2 castle:border-[#3D3155] xianxia:border-[#26485A]">
              <div className="flex items-center gap-1.5">
                <Factory
                  className="h-4 w-4 text-[#8C5E22] castle:text-[#D8B878] xianxia:text-[#F2C96B]"
                  aria-hidden="true"
                />
                <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                  4.{' '}
                  {isCastle
                    ? '煉金黑塔電廠負載與上下風關聯'
                    : isStorybook
                      ? '童話工坊電廠負載與上下風關聯'
                      : isWuxia
                        ? '水墨鍛坊電廠負載與上下風關聯'
                        : isXianxia
                          ? '煉丹八卦爐電廠負載與上下風關聯'
                          : '火力電廠運轉率與上下風關聯'}
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 text-[0.8125rem] text-[#7A6855] castle:text-[#B4A7C9] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                <Wind className="h-3.5 w-3.5" aria-hidden="true" />
                {formatWindDirection(currentReading)}
                {windFrom === null ? '，不判斷上下風' : '流向'}
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {topPlants.map((item) => {
                const barColor =
                  item.loadPct >= 80
                    ? isCastle
                      ? '#E05A47'
                      : isStorybook
                        ? '#E06B53'
                        : isWuxia
                          ? '#B83B2E'
                          : isXianxia
                            ? '#FFAE99'
                            : '#C95A49'
                    : item.loadPct >= 60
                      ? isCastle
                        ? '#E5A93B'
                        : isStorybook
                          ? '#E8B84E'
                          : isWuxia
                            ? '#5B7B8C'
                            : isXianxia
                              ? '#F2C96B'
                              : '#D48C3B'
                      : isCastle
                        ? '#49B58C'
                        : isStorybook
                          ? '#6F8E78'
                          : isWuxia
                            ? '#4D7A6E'
                            : isXianxia
                              ? '#47B89B'
                              : '#4C7A67';
                return (
                  <div
                    key={item.plant.id}
                    className={`rounded-lg border px-3 py-2 ${
                      item.isUpwind
                        ? 'border-[#C98A32]/65 bg-[#FBF2DF] castle:border-[#C9A66B]/65 castle:bg-[#261D38] xianxia:border-[#D8B872]/65 xianxia:bg-[#193544]'
                        : 'border-[#E6DAC5] bg-[#FAF5EA]/70 castle:border-[#3D3155] castle:bg-[#141020] xianxia:border-[#26485A] xianxia:bg-[#0E1E29]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Flame
                          className={`h-3.5 w-3.5 ${
                            item.isUpwind
                              ? 'text-[#B4533C] castle:text-[#FF7A66] xianxia:text-[#FFAE99]'
                              : 'text-[#8E7B65] castle:text-[#9889B0] xianxia:text-[#6D9AA8]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-bold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                          {item.plant.name}
                        </span>
                        <span className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6]">
                          {item.plant.fuel} · {item.plant.capacityMW.toLocaleString()} MW
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.isUpwind ? (
                          <span className="rounded-sm border border-[#B4533C]/40 bg-[#B4533C]/12 px-2 py-0.5 text-[0.8125rem] font-semibold text-[#8F3522] castle:border-[#FF7A66]/50 castle:bg-[#3A1622] castle:text-[#FF9EAA] xianxia:border-[#FFAE99]/55 xianxia:bg-[#341D26] xianxia:text-[#FFAE99]">
                            上風處 · {item.distanceKm} km
                          </span>
                        ) : (
                          <span className="font-mono text-[0.8125rem] text-[#7A6855] tabular-nums castle:text-[#A99CBE] xianxia:text-[#9EC2C7]">
                            距離 {item.distanceKm} km
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 flex items-center gap-2.5">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E8DEC9] castle:bg-[#2B2240] xianxia:bg-[#1E3B4C]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${item.loadPct}%`, backgroundColor: barColor }}
                        />
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[0.8125rem] font-semibold text-[#332419] tabular-nums whitespace-nowrap castle:text-[#E8DFF2] xianxia:text-[#EFF6F6]">
                        <Gauge
                          className="h-3.5 w-3.5 text-[#8C5E22] castle:text-[#D8B878] xianxia:text-[#F2C96B]"
                          aria-hidden="true"
                        />
                        {item.loadPct}% · {item.statusLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-2.5 text-right text-[0.8125rem] text-[#7A6855] castle:text-[#A99CBE] xianxia:text-[#9EC2C7]">
              出處：台電各機組即時發電量（001.json）與測站風向
            </div>
          </div>

          {/* EVIDENCE 4.5: CEMS 固定污染源煙道與廢氣燃燒塔（僅於今日顯示，且預設收合不干擾首頁） */}
          {isToday && cemsResult ? (
            <CemsEvidenceCard
              countyName={countyName}
              timeSlot={timeSlot}
              cemsResult={cemsResult}
              matchedPlantIds={topPlants.map((p) => p.plant.id)}
            />
          ) : null}

          {/* EVIDENCE 5 (Step 6): Nearby Thermal Power Plant Coal Reduction & Fuel Quality Card */}
          {nearbyHistoryMatch && nearbyCoalSummary && (
            <div
              data-testid="detective-coal-reduction-card"
              className="rounded-xl border border-[#DFD1B8] bg-[#FFFBF2]/95 p-4 xl:col-span-2 castle:border-[#4A3C63] castle:bg-[#191426] xianxia:border-[#2E5466] xianxia:bg-[#122634]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBE0CC] pb-2.5 castle:border-[#3D3155] xianxia:border-[#26485A]">
                <div className="flex flex-wrap items-center gap-2">
                  <Flame
                    className="h-4 w-4 text-[#B45309] castle:text-[#F59E0B] xianxia:text-[#F2C96B]"
                    aria-hidden="true"
                  />
                  <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                    鄰近火力電廠減煤與煤質改善 · {nearbyHistoryMatch.plant.name}
                  </h3>
                  <span className="rounded-md border border-[#C9A66B]/60 bg-[#F5E8CE] px-2 py-0.5 text-[0.8125rem] font-semibold text-[#6F4B18] castle:border-[#6B548A] castle:bg-[#2A203E] castle:text-[#E8C984] xianxia:border-[#D8B872]/60 xianxia:bg-[#193545] xianxia:text-[#F2C96B]">
                    {nearbyHistoryMatch.isLocalHost
                      ? `${countyName}境內主力電廠`
                      : `鄰近影響圈（${nearbyHistoryMatch.plant.county}）`}
                  </span>
                </div>

                <Link
                  href={powerHref}
                  data-testid="detective-to-power-cta"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6A264] bg-[#352418] px-3 py-1.5 text-sm font-bold text-[#FCEAC6] transition-colors hover:bg-[#493222] whitespace-nowrap shrink-0 castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:hover:bg-[#4A346E] storybook:border-[#B24430] storybook:bg-[#C8533C] storybook:text-[#FDF9F0] storybook:hover:bg-[#B24430] wuxia:border-[#B83B2E] wuxia:bg-[#B83B2E] wuxia:text-[#FAF6EE] wuxia:hover:bg-[#962D22] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B] xianxia:hover:bg-[#27566E]"
                >
                  <Zap className="h-3.5 w-3.5 text-[#F5C76B] storybook:text-[#FBF0D9] wuxia:text-[#FAF6EE] xianxia:text-[#7CE0C3]" aria-hidden="true" />
                  <span>前往《島嶼電流》</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
                {/* 累積減煤與減排 KPI */}
                <div className="grid grid-cols-3 gap-2 lg:col-span-5">
                  <div className="rounded-lg border border-[#E5D8C2] bg-[#FAF3E4] p-2.5 castle:border-[#3A2F50] castle:bg-[#141020] wuxia:border-[#C8BFA9] wuxia:bg-[#EFE8D9] xianxia:border-[#26485A] xianxia:bg-[#0E1E29]">
                    <div className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#B4A7C9] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                      用煤高峰（{nearbyCoalSummary.peakYear}）
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#332419] tabular-nums castle:text-[#F5EFE2] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                      {nearbyCoalSummary.peakCoalMt.toLocaleString()}
                    </div>
                    <div className="text-[0.8125rem] text-[#7A6855] castle:text-[#A99CBE] wuxia:text-[#4A5357] xianxia:text-[#9EC2C7]">萬公噸／年</div>
                  </div>

                  <div className="rounded-lg border border-[#BBD9C2] bg-[#EAF5ED] p-2.5 castle:border-[#245C4B] castle:bg-[#112A24] wuxia:border-[#4D7A6E]/45 wuxia:bg-[#E4EFEA] xianxia:border-[#47B89B]/55 xianxia:bg-[#133535]">
                    <div className="flex items-center gap-1 text-[0.8125rem] font-semibold text-[#1F5C38] castle:text-[#6EE7B7] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
                      <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>累積減煤</span>
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#1B4F30] tabular-nums castle:text-[#A7F3D0] wuxia:text-[#2D574C] xianxia:text-[#EFF6F6]">
                      -{nearbyCoalSummary.coalReductionPct}%
                    </div>
                    <div className="font-mono text-[0.8125rem] text-[#2E6E47] tabular-nums castle:text-[#6EE7B7] wuxia:text-[#4D7A6E] xianxia:text-[#7CE0C3]">
                      {nearbyCoalSummary.coalDeltaMt} 萬公噸
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#D4E2EC] bg-[#EEF5FA] p-2.5 castle:border-[#2D4A6E] castle:bg-[#132236] wuxia:border-[#5B7B8C]/45 wuxia:bg-[#E7EEF1] xianxia:border-[#8BD3E6]/45 xianxia:bg-[#153142]">
                    <div className="text-[0.8125rem] font-semibold text-[#1E4B6B] castle:text-[#93C5FD] wuxia:text-[#2D4754] xianxia:text-[#8BD3E6]">
                      空污總量降幅
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#1E4B6B] tabular-nums castle:text-[#BFDBFE] wuxia:text-[#2D4754] xianxia:text-[#EFF6F6]">
                      {nearbyCoalSummary.emissionReductionPct !== null
                        ? `-${nearbyCoalSummary.emissionReductionPct}%`
                        : '—'}
                    </div>
                    <div className="text-[0.8125rem] text-[#4C6D85] castle:text-[#93C5FD] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                      含防制升級
                    </div>
                  </div>
                </div>

                {/* 近期燃料與環保防制里程碑 */}
                <div className="space-y-2 lg:col-span-7">
                  {nearbyCoalSummary.latestMilestones.map((ms) => {
                    const meta = MILESTONE_CATEGORY_META[ms.category];
                    const accent = isCastle
                      ? meta.castleColor
                      : isStorybook
                        ? meta.storybookColor
                        : isWuxia
                          ? meta.wuxiaColor
                          : isXianxia
                            ? meta.xianxiaColor
                            : meta.papercraftColor;
                    return (
                      <div
                        key={`${ms.year}-${ms.title}`}
                        className="flex items-start gap-2.5 rounded-lg border border-[#E6DAC5] bg-[#FAF5EA]/85 px-3 py-2 text-sm castle:border-[#3A2F50] castle:bg-[#141020] xianxia:border-[#26485A] xianxia:bg-[#0E1E29]"
                      >
                        <span className="mt-0.5 shrink-0 font-mono text-[0.8125rem] font-bold text-[#332419] tabular-nums castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                          {ms.year}
                        </span>
                        <span
                          className="mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[0.8125rem] font-bold text-white xianxia:text-[#0E1E29]"
                          style={{ backgroundColor: accent }}
                        >
                          {meta.shortLabel}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                            {ms.title}
                          </div>
                          <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                            {ms.detail}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2.5">
                <ExpandableNote
                  expandLabel="展開燃料轉型與資料出處"
                  collapseLabel="收合燃料轉型與資料出處"
                >
                  <p>燃料轉型概況：{nearbyHistoryMatch.plant.fuelSummary}</p>
                  <p className="mt-1">出處：{POWER_PLANT_HISTORY_DATA.dataNotice}</p>
                </ExpandableNote>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-[0.9375rem] font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
              境內測站明細與屬性分類
            </h3>
            <div className="flex flex-wrap items-center gap-3 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              <span>● 一般站</span>
              <span>▲ 交通站</span>
              <span>■ 工業站</span>
              <span>◆ 背景站</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#DDD1BC] bg-[#FFFBF2] castle:border-[#4A3C63] castle:bg-[#171226] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
            <table className="w-full border-collapse text-left text-[0.8125rem]">
              <thead>
                <tr className="border-b border-[#E3D7C3] bg-[#F2E9D8] text-[#5C4E41] castle:border-[#3D3155] castle:bg-[#221A34] castle:text-[#D8B878] xianxia:border-[#2E5466] xianxia:bg-[#173040] xianxia:text-[#F2C96B]">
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
              <tbody className="divide-y divide-[#ECE3D3] castle:divide-[#2D2342] xianxia:divide-[#244354]">
                {stations.map((st) => {
                  const stReading = snapshot?.stations[st.name];
                  const meta = STATION_TYPE_META[st.type];
                  const typeColor = isCastle
                    ? CASTLE_STATION_TYPE_COLORS[st.type] ?? meta.color
                    : isXianxia
                      ? XIANXIA_STATION_TYPE_COLORS[st.type] ?? meta.color
                      : meta.color;
                  const shapeSymbol =
                    meta.shape === 'circle'
                      ? '●'
                      : meta.shape === 'triangle'
                        ? '▲'
                        : meta.shape === 'square'
                          ? '■'
                          : '◆';

                  return (
                    <tr key={st.id} className="hover:bg-[#F5EEE0] castle:hover:bg-[#251D38] xianxia:hover:bg-[#173242]">
                      <td className="px-3 py-2 font-medium text-[#332419] whitespace-nowrap castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin
                            className="h-3 w-3 text-[#7D6C5A] castle:text-[#B4A7C9] xianxia:text-[#7CE0C3]"
                            aria-hidden="true"
                          />
                          {st.name}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span style={{ color: typeColor }} className="font-medium">
                          {shapeSymbol} {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-[#332419] tabular-nums castle:text-[#F5EFE2] xianxia:text-[#F2C96B]">
                        {formatPollutantValue('aqi', readMetric(stReading, 'aqi'))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#332419] tabular-nums castle:text-[#E5DBEE] xianxia:text-[#EFF6F6]">
                        {formatPollutantValue('pm25', readMetric(stReading, 'pm25'))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#332419] tabular-nums castle:text-[#E5DBEE] xianxia:text-[#EFF6F6]">
                        {formatPollutantValue('o3', readMetric(stReading, 'o3'))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#332419] tabular-nums castle:text-[#E5DBEE] xianxia:text-[#EFF6F6]">
                        {formatPollutantValue('no2', readMetric(stReading, 'no2'))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#332419] tabular-nums castle:text-[#E5DBEE] xianxia:text-[#EFF6F6]">
                        {formatPollutantValue('so2', readMetric(stReading, 'so2'))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#6D5C4B] whitespace-nowrap tabular-nums castle:text-[#B4A7C9] xianxia:text-[#B9D3D6]">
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
      )}
    </section>
  );
}
