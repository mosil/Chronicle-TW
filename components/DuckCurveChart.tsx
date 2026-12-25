'use client';

import React, { useMemo } from 'react';
import { Pause, Play, Sun, Sunset, Moon, Zap } from 'lucide-react';
import {
  computeDuckCurveMetrics,
  type PowerDailyFile,
  type PowerHourlyRecord,
} from '@/lib/power';
import type { WorldThemeId } from '@/lib/types';

interface DuckCurveChartProps {
  daily: PowerDailyFile;
  selectedHour: string;
  onSelectHour: (hour: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  worldTheme: WorldThemeId;
}

const QUICK_HOURS: Array<{
  hour: string;
  label: string;
  sub: string;
  icon: typeof Sun;
}> = [
  { hour: '04', label: '04:00', sub: '清晨低谷', icon: Moon },
  { hour: '13', label: '13:00', sub: '光電尖峰', icon: Sun },
  { hour: '18', label: '18:00', sub: '日落爬坡', icon: Sunset },
  { hour: '21', label: '21:00', sub: '夜間基載', icon: Zap },
];

export default function DuckCurveChart({
  daily,
  selectedHour,
  onSelectHour,
  isPlaying,
  onTogglePlay,
  worldTheme,
}: DuckCurveChartProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const metrics = useMemo(() => computeDuckCurveMetrics(daily.hours), [daily.hours]);
  // 選取的時段尚無資料時，改顯示最新一筆，與地圖一致
  const matchedIndex = daily.hours.findIndex((h) => h.hour === selectedHour);
  const selectedIndex = matchedIndex >= 0 ? matchedIndex : Math.max(0, daily.hours.length - 1);
  const hasEveningData = daily.hours.some((h) => Number(h.hour) >= 17 && Number(h.hour) <= 20);
  const currentRec: PowerHourlyRecord = daily.hours[selectedIndex] ?? daily.hours[0];

  // SVG 幾何座標
  const W = 760;
  const H = 250;
  const padL = 52;
  const padR = 20;
  const padT = 22;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxY = 40000;

  const xOf = (idx: number) =>
    padL + (idx / Math.max(1, metrics.points.length - 1)) * plotW;
  const yOf = (mw: number) => padT + plotH - (Math.min(maxY, Math.max(0, mw)) / maxY) * plotH;

  const { totalLoadPath, netLoadPath, solarRibbonPath, windRibbonPath } = useMemo(() => {
    const pts = metrics.points;
    if (pts.length === 0) {
      return {
        totalLoadPath: '',
        netLoadPath: '',
        solarRibbonPath: '',
        windRibbonPath: '',
      };
    }

    const xAt = (idx: number) =>
      padL + (idx / Math.max(1, pts.length - 1)) * plotW;
    const yAt = (mw: number) =>
      padT + plotH - (Math.min(maxY, Math.max(0, mw)) / maxY) * plotH;

    const totalLine = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.totalLoadMW).toFixed(1)}`)
      .join(' ');

    const netLine = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.netLoadMW).toFixed(1)}`)
      .join(' ');

    // 太陽能削峰色帶：位於 totalLoad 與 (totalLoad - solar) 之間
    const solarTop = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.totalLoadMW).toFixed(1)}`)
      .join(' ');
    const solarBottom = [...pts]
      .reverse()
      .map(
        (p, revIdx) =>
          `L ${xAt(pts.length - 1 - revIdx).toFixed(1)} ${yAt(
            Math.max(0, p.totalLoadMW - p.solarMW)
          ).toFixed(1)}`
      )
      .join(' ');

    // 風電色帶：位於 (totalLoad - solar) 與 netLoad 之間
    const windTop = pts
      .map(
        (p, i) =>
          `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(
            Math.max(0, p.totalLoadMW - p.solarMW)
          ).toFixed(1)}`
      )
      .join(' ');
    const windBottom = [...pts]
      .reverse()
      .map(
        (p, revIdx) =>
          `L ${xAt(pts.length - 1 - revIdx).toFixed(1)} ${yAt(p.netLoadMW).toFixed(1)}`
      )
      .join(' ');

    return {
      totalLoadPath: totalLine,
      netLoadPath: netLine,
      solarRibbonPath: `${solarTop} ${solarBottom} Z`,
      windRibbonPath: `${windTop} ${windBottom} Z`,
    };
  }, [metrics.points, padL, padT, plotW, plotH, maxY]);

  const activePoint = metrics.points[selectedIndex] ?? metrics.points[0];
  const cursorX = xOf(selectedIndex);

  return (
    <section
      data-testid="duck-curve-section"
      className="desk-cardstock rounded-2xl p-4 sm:p-5"
    >
      {/* 頂部標題與 24h 播放控制 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
            24 小時日夜鴨子曲線（{daily.date}）
          </p>
          <h2 className="mt-0.5 font-serif text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
            {daily.scenarioTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            data-testid="duck-curve-play-btn"
            aria-label={isPlaying ? '暫停 24 小時電力演變' : '播放 24 小時電力演變'}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[0.875rem] font-bold transition-colors ${
              isPlaying
                ? 'border-[#B86320] bg-[#D6822F] text-[#FFFDF8] castle:border-[#FACC15] castle:bg-[#7A5714] castle:text-[#FEF08A] storybook:border-[#C8533C] storybook:bg-[#E06B53] storybook:text-[#FDF9F0] wuxia:border-[#B83B2E] wuxia:bg-[#B83B2E] wuxia:text-[#FAF6EE] xianxia:border-[#F2C96B] xianxia:bg-[#5E4618] xianxia:text-[#F2C96B]'
                : 'border-[#C5AF8E] bg-[#FFF8EB] text-[#45311F] hover:bg-[#F3E5CA] castle:border-[#5D4C7A] castle:bg-[#221B36] castle:text-[#E8DBFA] castle:hover:bg-[#2D2347] storybook:border-[#C5B49C] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE6D4] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#173242]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>暫停輪播</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>播放 24h 日夜變化</span>
              </>
            )}
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_HOURS.map(({ hour, label, sub, icon: Icon }) => {
              const hasData = daily.hours.some((h) => h.hour === hour);
              const active = hasData && selectedHour === hour;
              return (
                <button
                  key={hour}
                  type="button"
                  onClick={() => onSelectHour(hour)}
                  disabled={!hasData}
                  title={hasData ? undefined : '這個時段還沒有資料'}
                  data-testid={`duck-preset-${hour}`}
                  className={`inline-flex disabled:cursor-not-allowed disabled:opacity-60 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] font-semibold transition-colors ${
                    active
                      ? 'border-[#A66A24] bg-[#2D1F14] text-[#FCE6BA] castle:border-[#D8B878] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border-[#D5C3A5] bg-[#FAF2E2] text-[#5B4531] hover:bg-[#EFE2C8] castle:border-[#493A63] castle:bg-[#191426] castle:text-[#BDB0D4] castle:hover:text-[#F3E9D8] storybook:border-[#D6C7B2] storybook:bg-[#FAF5EB] storybook:text-[#5B483D] storybook:hover:bg-[#EFE6D4] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#4A5357] wuxia:hover:bg-[#EFE8D9] wuxia:hover:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#B9D3D6] xianxia:hover:bg-[#173242] xianxia:hover:text-[#EFF6F6]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-mono">{label}</span>
                  <span className="hidden sm:inline text-[0.8125rem] opacity-90">{sub}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 四項關鍵鴨子曲線指標條 */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4]/85 px-3 py-2.5 castle:border-[#3D3157] castle:bg-[#171225] storybook:border-[#DDD0BC] storybook:bg-[#F5EFE2] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
          <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            目前檢視時段
          </p>
          <p className="font-mono text-base font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
            {currentRec.hour}:00
            <span className="ml-1.5 text-[0.875rem] font-normal text-[#6F5740] castle:text-[#B8A9D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              {(currentRec.totalLoadMW / 1000).toFixed(1)} GW
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4]/85 px-3 py-2.5 castle:border-[#3D3157] castle:bg-[#171225] storybook:border-[#DDD0BC] storybook:bg-[#F5EFE2] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
          <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            午間光電最高峰
          </p>
          <p className="font-mono text-base font-bold text-[#B37812] castle:text-[#FACC15] storybook:text-[#9A6A18] wuxia:text-[#7D5E24] xianxia:text-[#F2C96B]">
            {metrics.peakSolarMW.toLocaleString()} MW
            <span className="ml-1 text-[0.8125rem] font-normal opacity-85">
              ({metrics.peakSolarHour}:00)
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4]/85 px-3 py-2.5 castle:border-[#3D3157] castle:bg-[#171225] storybook:border-[#DDD0BC] storybook:bg-[#F5EFE2] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
          <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            傍晚淨負載爬坡
          </p>
          <p className="font-mono text-base font-bold text-[#B04922] castle:text-[#FB923C] storybook:text-[#C8533C] wuxia:text-[#B83B2E] xianxia:text-[#FFAE99]">
            {hasEveningData ? `+${metrics.eveningRampMW.toLocaleString()} MW` : '傍晚後才有資料'}
          </p>
        </div>
        <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF3E4]/85 px-3 py-2.5 castle:border-[#3D3157] castle:bg-[#171225] storybook:border-[#DDD0BC] storybook:bg-[#F5EFE2] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] xianxia:border-[#2E5466] xianxia:bg-[#10222E]">
          <p className="text-[0.8125rem] text-[#7A634C] castle:text-[#A99BC2] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            抽蓄水力狀態
          </p>
          <p className="text-[0.9375rem] font-bold text-[#25638A] castle:text-[#60A5FA] storybook:text-[#3B6D8C] wuxia:text-[#4A697A] xianxia:text-[#8BD3E6]">
            {currentRec.pumpedMode === 'charging'
              ? '午間抽水蓄能'
              : currentRec.pumpedMode === 'discharging'
                ? '傍晚放水補位'
                : '機動待命中'}
          </p>
        </div>
      </div>

      {/* SVG 鴨子曲線主圖 */}
      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="臺灣單日 24 小時總用電負載與扣除風光後淨負載鴨子曲線圖"
          className="h-auto w-full min-w-[540px]"
        >
          {isStorybook || isWuxia || isXianxia ? (
            <rect
              x={padL}
              y={padT - 4}
              width={plotW}
              height={plotH + 4}
              rx={isWuxia ? '4' : '8'}
              fill={isXianxia ? '#0E1E29' : isWuxia ? '#FAF6EE' : '#FAF5EB'}
              stroke={isXianxia ? '#2E5466' : isWuxia ? '#CFC5B3' : '#DDD0BC'}
              strokeWidth="1"
            />
          ) : null}
          {/* 網格橫線 */}
          {[0, 10000, 20000, 30000, 40000].map((val) => {
            const y = yOf(val);
            return (
              <g key={val}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke={
                    isCastle
                      ? '#342A4C'
                      : isXianxia
                        ? '#224254'
                        : isStorybook
                          ? '#DDD0BC'
                          : isWuxia
                            ? '#D7CEBD'
                            : '#E0D1B8'
                  }
                  strokeWidth="1"
                  strokeDasharray={val === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11.5"
                  fontFamily="var(--font-mono)"
                  fill={
                    isCastle
                      ? '#9E8FBC'
                      : isXianxia
                        ? '#B9D3D6'
                        : isStorybook
                          ? '#635044'
                          : isWuxia
                            ? '#4A5357'
                            : '#7B6650'
                  }
                >
                  {val / 1000}GW
                </text>
              </g>
            );
          })}

          {/* 太陽光電削峰面積帶 */}
          <path
            d={solarRibbonPath}
            fill={
              isCastle
                ? '#FACC15'
                : isXianxia
                  ? '#F2C96B'
                  : isStorybook
                    ? '#F4B956'
                    : isWuxia
                      ? '#C4A882'
                      : '#E5A931'
            }
            opacity={isCastle || isXianxia ? '0.32' : isStorybook ? '0.42' : isWuxia ? '0.44' : '0.36'}
          />

          {/* 風電面積帶 */}
          <path
            d={windRibbonPath}
            fill={
              isCastle
                ? '#34D399'
                : isXianxia
                  ? '#47B89B'
                  : isStorybook
                    ? '#6F8E78'
                    : isWuxia
                      ? '#4D7A6E'
                      : '#2E7D6B'
            }
            opacity={isCastle || isXianxia ? '0.28' : isStorybook ? '0.34' : isWuxia ? '0.32' : '0.3'}
          />

          {/* 總用電負載虛線 */}
          <path
            d={totalLoadPath}
            fill="none"
            stroke={
              isCastle
                ? '#D8C9EC'
                : isXianxia
                  ? '#CBE0E3'
                  : isStorybook
                    ? '#7A5C48'
                    : isWuxia
                      ? '#4A5357'
                      : '#6A533E'
            }
            strokeWidth="2"
            strokeDasharray="5 4"
          />

          {/* 淨負載（鴨子曲線本體） */}
          <path
            d={netLoadPath}
            fill="none"
            stroke={
              isCastle
                ? '#38BDF8'
                : isXianxia
                  ? '#7CE0C3'
                  : isStorybook
                    ? '#4E7E9C'
                    : isWuxia
                      ? '#1F2426'
                      : '#1E5B88'
            }
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* 選取小時垂直準線與雙圓點 */}
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={padT + plotH}
            stroke={
              isCastle
                ? '#FACC15'
                : isXianxia
                  ? '#F2C96B'
                  : isStorybook
                    ? '#E06B53'
                    : isWuxia
                      ? '#B83B2E'
                      : '#B55D1B'
            }
            strokeWidth="1.8"
            strokeDasharray="3 2"
          />
          {activePoint ? (
            <>
              <circle
                cx={cursorX}
                cy={yOf(activePoint.totalLoadMW)}
                r="4.5"
                fill={
                  isCastle
                    ? '#F8E7C0'
                    : isXianxia
                      ? '#EFF6F6'
                      : isStorybook
                        ? '#635044'
                        : isWuxia
                          ? '#4A5357'
                          : '#4E3724'
                }
                stroke={isCastle ? '#151024' : isXianxia ? '#0E1E29' : isWuxia ? '#FAF6EE' : '#FDF9F0'}
                strokeWidth="1.5"
              />
              <circle
                cx={cursorX}
                cy={yOf(activePoint.netLoadMW)}
                r="5.5"
                fill={
                  isCastle
                    ? '#38BDF8'
                    : isXianxia
                      ? '#F2C96B'
                      : isStorybook
                        ? '#E06B53'
                        : isWuxia
                          ? '#B83B2E'
                          : '#1E5B88'
                }
                stroke={isXianxia ? '#0E1E29' : isWuxia ? '#FAF6EE' : '#FDF9F0'}
                strokeWidth="2"
              />
            </>
          ) : null}

          {/* X 軸時刻標籤與可點擊熱區 */}
          {metrics.points.map((pt, idx) => {
            const x = xOf(idx);
            const showTick = idx % 3 === 0 || idx === 23;
            return (
              <g key={pt.hour}>
                {showTick ? (
                  <text
                    x={x}
                    y={H - 10}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontFamily="var(--font-mono)"
                    fill={
                      pt.hour === selectedHour
                        ? isCastle
                          ? '#FACC15'
                          : isXianxia
                            ? '#F2C96B'
                            : isStorybook
                              ? '#C8533C'
                              : isWuxia
                                ? '#B83B2E'
                                : '#9B4812'
                        : isCastle
                          ? '#9E8FBC'
                          : isXianxia
                            ? '#B9D3D6'
                            : isStorybook
                              ? '#635044'
                              : isWuxia
                                ? '#4A5357'
                                : '#7B6650'
                    }
                    fontWeight={pt.hour === selectedHour ? '700' : '500'}
                  >
                    {pt.hour}:00
                  </text>
                ) : null}
                <rect
                  x={x - plotW / 48}
                  y={padT}
                  width={plotW / 24}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onClick={() => onSelectHour(pt.hour)}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* 滑桿控制列與圖例 */}
      <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-3">
          <label
            htmlFor="duck-hour-slider"
            className="text-[0.875rem] font-bold whitespace-nowrap text-[#4B3623] castle:text-[#E4D7F5] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]"
          >
            拉動時段：
          </label>
          <input
            id="duck-hour-slider"
            data-testid="duck-hour-slider"
            type="range"
            min={0}
            max={Math.max(0, daily.hours.length - 1)}
            step={1}
            value={selectedIndex}
            onChange={(e) => {
              const idx = Number(e.target.value);
              const target = daily.hours[idx];
              if (target) onSelectHour(target.hour);
            }}
            className="h-2 flex-1 cursor-pointer accent-[#B87424] castle:accent-[#D8B878] storybook:accent-[#4E6B58] wuxia:accent-[#B83B2E] xianxia:accent-[#F2C96B]"
          />
          <span className="w-16 text-right font-mono text-[0.875rem] font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
            {currentRec.hour}:00
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[0.8125rem] text-[#66503B] castle:text-[#B9ABD1] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#6A533E] castle:border-[#D8C9EC] storybook:border-[#7A5C48] wuxia:border-[#4A5357] xianxia:border-[#CBE0E3]" />
            總用電負載
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#E5A931]/65 castle:bg-[#FACC15]/60 storybook:bg-[#F4B956]/75 wuxia:bg-[#C4A882]/80 xianxia:bg-[#F2C96B]/75" />
            太陽光電削峰
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#2E7D6B]/60 castle:bg-[#34D399]/60 storybook:bg-[#6F8E78]/70 wuxia:bg-[#4D7A6E]/80 xianxia:bg-[#47B89B]/75" />
            風電出力
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-[#1E5B88] castle:bg-[#38BDF8] storybook:bg-[#4E7E9C] wuxia:bg-[#1F2426] xianxia:bg-[#7CE0C3]" />
            淨負載（鴨子曲線）
          </span>
        </div>
      </div>
    </section>
  );
}
