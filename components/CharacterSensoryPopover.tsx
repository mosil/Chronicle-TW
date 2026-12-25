'use client';

import React, { useId, useRef, useState } from 'react';
import {
  Baby,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Shirt,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import { formatPollutantValue } from '@/lib/air-quality';
import {
  ACTIVITY_META,
  formatOneDecimal,
  TRAFFIC_LIGHT_COLORS,
  type CitizenHealthSummary,
} from '@/lib/healthMetrics';
import {
  CASTLEVANIA_TRAFFIC_BADGES,
  STORYBOOK_TRAFFIC_BADGES,
  WUXIA_TRAFFIC_BADGES,
  XIANXIA_TRAFFIC_BADGES,
} from '@/lib/themes';
import {
  CHARACTER_POPOVER_PAGES,
  DEFAULT_CHARACTER_POPOVER_PAGE,
  getPopoverPageMeta,
  resolvePopoverPageForKey,
  resolvePopoverSwipe,
  stepPopoverPage,
  type CharacterPopoverPage,
} from '@/lib/popover-pager';
import type { FontScaleId } from '@/lib/preferences';
import type { ActivityKey, WorldThemeId } from '@/lib/types';

const ACTIVITY_ICONS: Record<ActivityKey, React.ComponentType<{ className?: string }>> = {
  jogging: Footprints,
  ventilation: Wind,
  sensitive: Baby,
  laundry: Shirt,
};

export interface CharacterSensoryPopoverProps {
  countyName: string;
  characterLabel: string;
  health: CitizenHealthSummary;
  pm25: number | null;
  worldTheme: WorldThemeId;
  fontScale: FontScaleId;
  activeActivityKey?: ActivityKey | null;
  onSelectActivity?: (key: ActivityKey) => void;
  onClose: () => void;
}

export default function CharacterSensoryPopover({
  countyName,
  characterLabel,
  health,
  pm25,
  worldTheme,
  fontScale,
  activeActivityKey = null,
  onSelectActivity,
  onClose,
}: CharacterSensoryPopoverProps) {
  const [page, setPage] = useState<CharacterPopoverPage>(DEFAULT_CHARACTER_POPOVER_PAGE);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const baseId = useId();

  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';
  const pageMeta = getPopoverPageMeta(page);

  // 隨三段字級顯著同步放大的純 rem 字級階層（避免任何固定 px 鎖死字體）
  const badgeTextClass =
    fontScale === 'xlarge'
      ? 'text-[0.9375rem]'
      : fontScale === 'large'
        ? 'text-sm'
        : 'text-[0.8125rem]';
  const titleTextClass =
    fontScale === 'xlarge'
      ? 'text-[1.1875rem]'
      : fontScale === 'large'
        ? 'text-[1.125rem]'
        : 'text-[1.0625rem]';
  const labelTextClass =
    fontScale === 'xlarge'
      ? 'text-[0.9375rem]'
      : fontScale === 'large'
        ? 'text-sm'
        : 'text-[0.8125rem]';
  const valueTextClass =
    fontScale === 'xlarge'
      ? 'text-[1.1875rem]'
      : fontScale === 'large'
        ? 'text-[1.0625rem]'
        : 'text-base';
  const bodyTextClass =
    fontScale === 'xlarge'
      ? 'text-base'
      : fontScale === 'large'
        ? 'text-[0.9375rem]'
        : 'text-sm';
  const gridColsClass = fontScale === 'xlarge' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2';

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const nextPage = resolvePopoverSwipe(dx, dy, page);
    if (nextPage !== page) {
      setPage(nextPage);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = resolvePopoverPageForKey(e.key, page);
    if (next !== null) {
      e.preventDefault();
      e.stopPropagation();
      setPage(next);
    }
  };

  return (
    <div
      className="space-y-3 text-left outline-none"
      data-testid="character-sensory-popover"
      data-popover-page={page}
      data-popover-county={countyName}
      onKeyDown={handleKeyDown}
    >
      {/* Header：縣市名稱、目前頁別副標與角色狀態徽章 */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E3D5BC] pb-2 castle:border-[#3D3155] storybook:border-[#C9B9A6] wuxia:border-[#CFC5B3] xianxia:border-[#2A4C5E]">
        <div className="min-w-0">
          <div
            className={`inline-flex items-center gap-1.5 font-semibold text-[#8A5A1E] castle:text-[#E5C17B] storybook:text-[#4E6B58] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B] ${badgeTextClass}`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 xianxia:text-[#47B89B]" aria-hidden="true" />
            <span>{characterLabel}</span>
          </div>
          <h3
            data-testid="character-popover-title"
            className={`mt-0.5 font-serif font-bold leading-snug text-[#2C2017] castle:text-[#F6E2B3] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6] ${titleTextClass}`}
          >
            {countyName}・{pageMeta.subtitle}
          </h3>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          data-testid="map-detail-popover-close"
          aria-label="關閉詳情氣泡卡"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D4C3A6] bg-[#FFFBF2] text-[#5C4936] hover:bg-[#EFE4CF] castle:border-[#4F406B] castle:bg-[#221A36] castle:text-[#D5C9E2] castle:hover:bg-[#31254D] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB] storybook:text-[#635044] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#F3EEE3] wuxia:text-[#4A5357] wuxia:hover:bg-[#E9E1D2] xianxia:border-[#D8B872]/50 xianxia:bg-[#173040] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1E3F52]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* 頂部雙頁 Segmented Tabs */}
      <div
        role="tablist"
        aria-label="縣市體感雙頁切換"
        className="grid grid-cols-2 gap-1 rounded-lg border border-[#DCCBB0] bg-[#EFE5D2] p-1 castle:border-[#43365E] castle:bg-[#120D1F] storybook:border-[#C9B9A6] storybook:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#E7E0D0] xianxia:border-[#2A4C5E] xianxia:bg-[#0D1C26]"
      >
        {CHARACTER_POPOVER_PAGES.map((tab) => {
          const isSelected = page === tab.index;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              data-testid={`popover-tab-${tab.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setPage(tab.index);
              }}
              className={`rounded-md px-2.5 py-1.5 font-semibold transition-colors ${badgeTextClass} ${
                isSelected
                  ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:bg-[#1E4654] xianxia:text-[#F2C96B]'
                  : 'text-[#5A4735] hover:bg-[#E5D7BF] castle:text-[#BEB2D1] castle:hover:bg-[#231B38] storybook:text-[#635044] storybook:hover:bg-[#E5DBCA] wuxia:text-[#3A4347] wuxia:hover:bg-[#F3EEE3] xianxia:text-[#B9D3D6] xianxia:hover:bg-[#173040]'
              }`}
            >
              {tab.tabLabel}
            </button>
          );
        })}
      </div>

      {/* 雙頁左右滑動內容區（支援觸控滑動 >40px 換頁，並維持頁面切換高度穩定） */}
      <div
        className="overflow-hidden touch-pan-y"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        data-testid="popover-swipe-viewport"
      >
        <div
          className="flex w-full transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${page * 100}%)` }}
        >
          {/* 第 1 頁（預設）：四大生活行動建議 */}
          <div
            role="tabpanel"
            id={`${baseId}-panel-activities`}
            aria-labelledby={`${baseId}-tab-activities`}
            aria-hidden={page !== 0}
            data-testid="popover-panel-activities"
            className="w-full shrink-0"
          >
            <div className={`grid gap-2 ${gridColsClass}`}>
              {ACTIVITY_META.map((meta) => {
                const Icon = ACTIVITY_ICONS[meta.key];
                const adv = health.activities[meta.key];
                const paperStyle = TRAFFIC_LIGHT_COLORS[adv.light];
                const castleStyle = CASTLEVANIA_TRAFFIC_BADGES[adv.light];
                const storybookStyle = STORYBOOK_TRAFFIC_BADGES[adv.light];
                const wuxiaStyle = WUXIA_TRAFFIC_BADGES[adv.light];
                const xianxiaStyle = XIANXIA_TRAFFIC_BADGES[adv.light];
                const badgeBg = isCastle
                  ? castleStyle.badgeBg
                  : isStorybook
                    ? storybookStyle.badgeBg
                    : isWuxia
                      ? wuxiaStyle.badgeBg
                      : isXianxia
                        ? xianxiaStyle.badgeBg
                        : paperStyle.badgeBg;
                const badgeText = isCastle
                  ? castleStyle.badgeText
                  : isStorybook
                    ? storybookStyle.badgeText
                    : isWuxia
                      ? wuxiaStyle.badgeText
                      : isXianxia
                        ? xianxiaStyle.badgeText
                        : paperStyle.badgeText;
                const dotColor = isCastle
                  ? castleStyle.dot
                  : isStorybook
                    ? storybookStyle.dot
                    : isWuxia
                      ? wuxiaStyle.dot
                      : isXianxia
                        ? xianxiaStyle.dot
                        : paperStyle.watercolor;
                const isSelected = activeActivityKey === meta.key;

                return (
                  <button
                    key={meta.key}
                    type="button"
                    tabIndex={page === 0 ? 0 : -1}
                    aria-pressed={isSelected}
                    data-testid={`popover-activity-${meta.key}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectActivity?.(meta.key);
                    }}
                    className={`flex flex-col rounded-lg border px-2.5 py-2 text-left transition-all ${
                      isSelected
                        ? 'border-[#352418] bg-[#FBF1DF] ring-2 ring-[#C59B5F]/70 castle:border-[#E5C17B] castle:bg-[#291E40] castle:ring-[#E5C17B]/60 storybook:border-[#4E6B58] storybook:bg-[#EDF4EF] storybook:ring-[#6F8E78]/60 wuxia:border-[#B83B2E] wuxia:bg-[#F5EBE6] wuxia:ring-[#B83B2E]/45 xianxia:border-[#F2C96B] xianxia:bg-[#1B3A4B] xianxia:ring-[#D8B872]/60'
                        : 'border-[#E2D4BC] bg-[#FFFBF2] hover:border-[#C5A46B] castle:border-[#3E3257] castle:bg-[#1E1730] castle:hover:border-[#9E8254] storybook:border-[#D6C8B6] storybook:bg-[#FDF9F0] storybook:hover:border-[#6F8E78] wuxia:border-[#D4CBB8] wuxia:bg-[#FAF6EE] wuxia:hover:border-[#4D7A6E] xianxia:border-[#2C5063] xianxia:bg-[#152B39] xianxia:hover:border-[#D8B872]/70'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className="h-4 w-4 shrink-0 text-[#6E5338] castle:text-[#E5C17B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#47B89B]"
                        aria-hidden="true"
                      />
                      <span
                        className={`font-serif font-bold leading-snug whitespace-nowrap text-[#2C2017] castle:text-[#F0E8D8] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6] ${labelTextClass}`}
                      >
                        {adv.title}
                      </span>
                    </div>
                    <span
                      className="mt-1.5 inline-flex self-start items-center gap-1 rounded-md px-2 py-0.5 font-bold whitespace-nowrap"
                      style={{
                        fontSize: fontScale === 'xlarge' ? '0.875rem' : '0.8125rem',
                        backgroundColor: badgeBg,
                        color: badgeText,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      {adv.statusLabel}
                    </span>
                    <p
                      className={`mt-1.5 leading-snug text-[#5A4837] castle:text-[#C5B9D8] xianxia:text-[#CBE0E3] ${labelTextClass}`}
                    >
                      {adv.reason}
                    </p>
                  </button>
                );
              })}
            </div>
            {onSelectActivity ? (
              <p
                className={`mt-2 text-[#6D5C4B] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6] ${labelTextClass}`}
              >
                點擊任一建議卡片，可即時切換全臺同項生活燈號地圖。
              </p>
            ) : null}
          </div>

          {/* 第 2 頁：即時空氣體感（4 項核心指標 ＋ 白話結論） */}
          <div
            role="tabpanel"
            id={`${baseId}-panel-metrics`}
            aria-labelledby={`${baseId}-tab-metrics`}
            aria-hidden={page !== 1}
            data-testid="popover-panel-metrics"
            className="w-full shrink-0 space-y-2.5"
          >
            <div className={`grid gap-2 font-mono tabular-nums ${gridColsClass}`}>
              <div className="rounded-lg border border-[#E2D4BC] bg-[#FFFBF2] px-2.5 py-2 castle:border-[#3E3257] castle:bg-[#1E1730] xianxia:border-[#2C5063] xianxia:bg-[#152B39]">
                <div className={`font-sans text-[#6D5C4B] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6] ${labelTextClass}`}>
                  好空氣分數
                </div>
                <div className={`mt-0.5 font-bold text-[#2C2017] castle:text-[#F6E2B3] xianxia:text-[#F2C96B] ${valueTextClass}`}>
                  {health.score ?? '—'}{' '}
                  <span className={`font-sans font-normal ${labelTextClass}`}>/ 100 分</span>
                </div>
              </div>
              <div className="rounded-lg border border-[#E2D4BC] bg-[#FFFBF2] px-2.5 py-2 castle:border-[#3E3257] castle:bg-[#1E1730] xianxia:border-[#2C5063] xianxia:bg-[#152B39]">
                <div className={`font-sans text-[#6D5C4B] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6] ${labelTextClass}`}>
                  健康風險 AQHI
                </div>
                <div className={`mt-0.5 font-bold text-[#2C2017] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] ${valueTextClass}`}>
                  {formatOneDecimal(health.aqhi)}{' '}
                  <span
                    className={`font-sans font-medium text-[#7A634C] castle:text-[#C5B4D9] xianxia:text-[#B9D3D6] ${labelTextClass}`}
                  >
                    {health.aqhiBand}
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-[#E2D4BC] bg-[#FFFBF2] px-2.5 py-2 castle:border-[#3E3257] castle:bg-[#1E1730] xianxia:border-[#2C5063] xianxia:bg-[#152B39]">
                <div className={`font-sans text-[#6D5C4B] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6] ${labelTextClass}`}>
                  細懸浮微粒 PM2.5
                </div>
                <div className={`mt-0.5 font-bold text-[#2C2017] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6] ${valueTextClass}`}>
                  {formatPollutantValue('pm25', pm25)}{' '}
                  <span className={`font-normal ${labelTextClass}`}>µg/m³</span>
                </div>
              </div>
              <div className="rounded-lg border border-[#E2D4BC] bg-[#FFFBF2] px-2.5 py-2 castle:border-[#3E3257] castle:bg-[#1E1730] xianxia:border-[#2C5063] xianxia:bg-[#152B39]">
                <div className={`font-sans text-[#6D5C4B] castle:text-[#B4A7C9] xianxia:text-[#B9D3D6] ${labelTextClass}`}>
                  等效吸菸（24h）
                </div>
                <div className={`mt-0.5 font-bold text-[#9A3412] castle:text-[#FF9EAA] xianxia:text-[#FFAE99] ${valueTextClass}`}>
                  ≈ {formatOneDecimal(health.cigsPerDay)}{' '}
                  <span className={`font-sans font-normal ${labelTextClass}`}>支/日</span>
                </div>
              </div>
            </div>

            <p
              className={`rounded-lg border border-[#DFCEB2] bg-[#F5ECDC] px-3 py-2.5 leading-relaxed text-[#3B2B1E] castle:border-[#4A3C63] castle:bg-[#221A36] castle:text-[#E5DCF2] storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8] storybook:text-[#3D2E25] wuxia:border-[#CFC5B3] wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#173040] xianxia:text-[#E5F2F3] ${bodyTextClass}`}
            >
              <strong className="font-bold text-[#2C2017] castle:text-[#F6E2B3] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                {health.plainConclusion}
              </strong>
              ：{health.plainAction}
            </p>
          </div>
        </div>
      </div>

      {/* 底部頁碼指示點 ＋ 左右切換箭頭 */}
      <div className="flex items-center justify-between gap-2 border-t border-[#E3D5BC] pt-2 castle:border-[#3D3155] storybook:border-[#C9B9A6] wuxia:border-[#CFC5B3] xianxia:border-[#2A4C5E]">
        <button
          type="button"
          disabled={page === 0}
          onClick={(e) => {
            e.stopPropagation();
            setPage((prev) => stepPopoverPage(prev, -1));
          }}
          data-testid="popover-prev-page"
          aria-label="上一頁：生活行動建議"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4C3A6] bg-[#FFFBF2] text-[#4E3D2E] transition-colors hover:bg-[#EFE4CF] disabled:cursor-not-allowed disabled:opacity-40 castle:border-[#4F406B] castle:bg-[#221A36] castle:text-[#E2D6F0] castle:hover:bg-[#31254D] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#F7F3EA] wuxia:text-[#1F2426] wuxia:hover:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#173040] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1E3F52]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2">
          {CHARACTER_POPOVER_PAGES.map((dot) => {
            const active = page === dot.index;
            return (
              <button
                key={dot.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPage(dot.index);
                }}
                data-testid={`popover-dot-${dot.index}`}
                aria-label={dot.ariaLabel}
                aria-current={active ? 'page' : undefined}
                className={`h-2.5 rounded-full transition-all ${
                  active
                    ? 'w-6 bg-[#352418] castle:bg-[#E5C17B] storybook:bg-[#4E6B58] wuxia:bg-[#B83B2E] xianxia:bg-[#F2C96B]'
                    : 'w-2.5 bg-[#CBB99B] hover:bg-[#9C8461] castle:bg-[#524372] castle:hover:bg-[#7A67A1] storybook:bg-[#C9B9A6] storybook:hover:bg-[#8FA996] wuxia:bg-[#C5BBA8] wuxia:hover:bg-[#8D989C] xianxia:bg-[#2E5466] xianxia:hover:bg-[#47B89B]'
                }`}
              />
            );
          })}
          <span
            className={`ml-1 font-mono font-semibold tabular-nums text-[#6D5C4B] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6] ${labelTextClass}`}
          >
            {page + 1} / 2
          </span>
        </div>

        <button
          type="button"
          disabled={page === 1}
          onClick={(e) => {
            e.stopPropagation();
            setPage((prev) => stepPopoverPage(prev, 1));
          }}
          data-testid="popover-next-page"
          aria-label="下一頁：即時空氣體感"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4C3A6] bg-[#FFFBF2] text-[#4E3D2E] transition-colors hover:bg-[#EFE4CF] disabled:cursor-not-allowed disabled:opacity-40 castle:border-[#4F406B] castle:bg-[#221A36] castle:text-[#E2D6F0] castle:hover:bg-[#31254D] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#F7F3EA] wuxia:text-[#1F2426] wuxia:hover:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#173040] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1E3F52]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
