'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FlaskConical,
  WifiOff,
} from 'lucide-react';
import {
  evaluateFreshness,
  type FreshnessSource,
  type FreshnessStatus,
} from '@/lib/freshness';

interface DataFreshnessBadgeProps {
  source: FreshnessSource;
  dataMode?: 'seed' | 'live';
  fetchedAt?: string | null;
  sourceUpdatedAt?: string | null;
  legacyUpdatedAt?: string | null;
  isFallback?: boolean;
  /** pill：精簡狀態膠囊（適合導覽列／同步條）；banner：提醒橫幅（資料延遲／逾時／降級時展開說明） */
  variant?: 'pill' | 'banner';
  testId?: string;
}

const STATUS_STYLES: Record<
  FreshnessStatus | 'seed',
  {
    dot: string;
    pill: string;
    banner: string;
    iconColor: string;
  }
> = {
  seed: {
    dot: 'bg-[#F0BE58] castle:bg-[#E5C17B] storybook:bg-[#D18B28] wuxia:bg-[#9A6B2F] xianxia:bg-[#F2C96B]',
    pill: 'border-[#C79A4B]/60 bg-[#463119]/80 text-[#FBE1A8] castle:border-[#B89962]/65 castle:bg-[#2B2040] castle:text-[#F2D591] storybook:border-[#D3A762] storybook:bg-[#FDF5E4] storybook:text-[#5B3D12] wuxia:border-[#B5A183] wuxia:bg-[#F5EFE1] wuxia:text-[#4F3B1A] xianxia:border-[#D8B872]/65 xianxia:bg-[#193240] xianxia:text-[#F7E3AA]',
    banner:
      'border-[#C79A4B]/55 bg-[#3A2814]/85 text-[#FBE1A8] castle:border-[#B89962]/60 castle:bg-[#241B36]/92 castle:text-[#F2D591] storybook:border-[#D3A762] storybook:bg-[#FDF5E4] storybook:text-[#5B3D12] wuxia:border-[#B5A183] wuxia:bg-[#F5EFE1] wuxia:text-[#4F3B1A] xianxia:border-[#D8B872]/65 xianxia:bg-[#152C3A]/95 xianxia:text-[#F7E3AA]',
    iconColor: 'text-[#F4C462] castle:text-[#E3C27A] storybook:text-[#9A6212] wuxia:text-[#8A5D1E] xianxia:text-[#F2C96B]',
  },
  fresh: {
    dot: 'bg-[#52C48A] castle:bg-[#5FD9A6] storybook:bg-[#3B8257] wuxia:bg-[#4D7A6E] xianxia:bg-[#47B89B]',
    pill: 'border-[#5E9E6E]/60 bg-[#1F3A26]/80 text-[#D4F3DB] castle:border-[#49B58C]/65 castle:bg-[#143329] castle:text-[#9AF0CB] storybook:border-[#7EA48A] storybook:bg-[#EAF4ED] storybook:text-[#234C35] wuxia:border-[#4D7A6E]/65 wuxia:bg-[#EBF2EE] wuxia:text-[#21453C] xianxia:border-[#47B89B]/65 xianxia:bg-[#12383D] xianxia:text-[#CCF5E8]',
    banner:
      'border-[#5E9E6E]/60 bg-[#1D3523]/85 text-[#D4F3DB] castle:border-[#49B58C]/60 castle:bg-[#132E25]/92 castle:text-[#9AF0CB] storybook:border-[#7EA48A] storybook:bg-[#EAF4ED] storybook:text-[#234C35] wuxia:border-[#4D7A6E]/65 wuxia:bg-[#EBF2EE] wuxia:text-[#21453C] xianxia:border-[#47B89B]/65 xianxia:bg-[#12353B]/95 xianxia:text-[#CCF5E8]',
    iconColor: 'text-[#7FB685] castle:text-[#5FD9A6] storybook:text-[#356347] wuxia:text-[#356156] xianxia:text-[#7CE0C3]',
  },
  delayed: {
    dot: 'bg-[#F59E0B] castle:bg-[#FBBF24] storybook:bg-[#C97B18] wuxia:bg-[#B26B27] xianxia:bg-[#F2C96B]',
    pill: 'border-[#D9822B]/70 bg-[#4A2E12]/88 text-[#FFE4B5] castle:border-[#E0A338]/70 castle:bg-[#3A2714] castle:text-[#FDE68A] storybook:border-[#D69B46] storybook:bg-[#FEF3DF] storybook:text-[#663E0B] wuxia:border-[#C28E56] wuxia:bg-[#F7EFE2] wuxia:text-[#5E3A12] xianxia:border-[#E0B354]/70 xianxia:bg-[#312918] xianxia:text-[#FDE68A]',
    banner:
      'border-[#D9822B]/75 bg-[#442910]/92 text-[#FFE8BF] castle:border-[#E0A338]/75 castle:bg-[#332212]/95 castle:text-[#FDE68A] storybook:border-[#D69B46] storybook:bg-[#FEF3DF] storybook:text-[#663E0B] wuxia:border-[#C28E56] wuxia:bg-[#F7EFE2] wuxia:text-[#5E3A12] xianxia:border-[#E0B354]/75 xianxia:bg-[#2C2415]/95 xianxia:text-[#FDE68A]',
    iconColor: 'text-[#F6B24C] castle:text-[#FBBF24] storybook:text-[#A65E0E] wuxia:text-[#9B5C1B] xianxia:text-[#F2C96B]',
  },
  stale: {
    dot: 'bg-[#EF4444] castle:bg-[#FB7185] storybook:bg-[#C84A38] wuxia:bg-[#B83B2E] xianxia:bg-[#F28C72]',
    pill: 'border-[#D14B4B]/75 bg-[#4C1A1A]/90 text-[#FFD8D8] castle:border-[#E1586F]/75 castle:bg-[#3C1423] castle:text-[#FECDD3] storybook:border-[#DA7B6B] storybook:bg-[#FCECE8] storybook:text-[#7A271C] wuxia:border-[#B83B2E]/65 wuxia:bg-[#F7E9E6] wuxia:text-[#8A241A] xianxia:border-[#E06D53]/75 xianxia:bg-[#3B1E26] xianxia:text-[#FFD6CC]',
    banner:
      'border-[#D14B4B]/80 bg-[#451717]/94 text-[#FFE0E0] castle:border-[#E1586F]/80 castle:bg-[#361220]/96 castle:text-[#FECDD3] storybook:border-[#DA7B6B] storybook:bg-[#FCECE8] storybook:text-[#7A271C] wuxia:border-[#B83B2E]/65 wuxia:bg-[#F7E9E6] wuxia:text-[#8A241A] xianxia:border-[#E06D53]/80 xianxia:bg-[#361B22]/96 xianxia:text-[#FFD6CC]',
    iconColor: 'text-[#F87171] castle:text-[#FB7185] storybook:text-[#B53D2D] wuxia:text-[#B83B2E] xianxia:text-[#FFAE99]',
  },
  fallback: {
    dot: 'bg-[#A8A29E] castle:bg-[#9CA3AF] storybook:bg-[#7A6B5E] wuxia:bg-[#6D777A] xianxia:bg-[#8FB3BC]',
    pill: 'border-[#8C7B6B]/65 bg-[#2F2822]/88 text-[#E7DED1] castle:border-[#6B6380]/70 castle:bg-[#231E33] castle:text-[#DDD6EA] storybook:border-[#BCAEA0] storybook:bg-[#F2ECE2] storybook:text-[#4A3B31] wuxia:border-[#B8B0A0] wuxia:bg-[#EFEAE0] wuxia:text-[#3A4347] xianxia:border-[#496F7E]/75 xianxia:bg-[#192F3D] xianxia:text-[#D8EAEB]',
    banner:
      'border-[#8C7B6B]/70 bg-[#2C251F]/92 text-[#EFE7DC] castle:border-[#6B6380]/70 castle:bg-[#201B2F]/95 castle:text-[#E5DFF0] storybook:border-[#BCAEA0] storybook:bg-[#F2ECE2] storybook:text-[#4A3B31] wuxia:border-[#B8B0A0] wuxia:bg-[#EFEAE0] wuxia:text-[#3A4347] xianxia:border-[#496F7E]/75 xianxia:bg-[#162B38]/95 xianxia:text-[#D8EAEB]',
    iconColor: 'text-[#D0C3B2] castle:text-[#B8AFC8] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]',
  },
};

export default function DataFreshnessBadge({
  source,
  dataMode = 'seed',
  fetchedAt,
  sourceUpdatedAt,
  legacyUpdatedAt,
  isFallback = false,
  variant = 'pill',
  testId = 'data-freshness-badge',
}: DataFreshnessBadgeProps) {
  const isSeed = dataMode !== 'live' && !isFallback;

  const evaluation = useMemo(
    () =>
      evaluateFreshness({
        source,
        fetchedAt,
        sourceUpdatedAt,
        legacyUpdatedAt,
        isFallback,
        isSeedMode: isSeed,
      }),
    [source, fetchedAt, sourceUpdatedAt, legacyUpdatedAt, isFallback, isSeed]
  );

  const visualKey: FreshnessStatus | 'seed' = isSeed ? 'seed' : evaluation.status;
  const style = STATUS_STYLES[visualKey];

  const Icon =
    visualKey === 'seed'
      ? FlaskConical
      : visualKey === 'fresh'
        ? CheckCircle2
        : visualKey === 'delayed'
          ? Clock
          : visualKey === 'stale'
            ? AlertTriangle
            : WifiOff;

  const headline = isSeed ? '擬真示範資料模式' : evaluation.badgeText;
  const detail = isSeed
    ? '目前使用內建離線示範資料，對接雲端 R2 即時資料後將自動顯示更新狀態。'
    : evaluation.detailText;

  if (variant === 'banner') {
    // 僅在降級、延遲或逾時狀態呈現醒目提醒橫幅，避免平時佔用閱讀空間
    if (isSeed || evaluation.status === 'fresh') return null;

    return (
      <div
        role="status"
        aria-live="polite"
        data-testid={testId}
        data-freshness-status={evaluation.status}
        data-freshness-cause={evaluation.cause}
        className={`flex w-full min-w-0 flex-wrap items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[0.9375rem] leading-relaxed ${style.banner}`}
      >
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{headline}</p>
          <p className="mt-0.5 text-[0.875rem] opacity-90">{detail}</p>
        </div>
      </div>
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      data-testid={testId}
      data-freshness-status={isSeed ? 'seed' : evaluation.status}
      data-freshness-cause={isSeed ? 'none' : evaluation.cause}
      title={detail}
      className={`inline-flex max-w-full min-w-0 flex-wrap items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[0.8125rem] font-semibold leading-relaxed sm:text-sm ${style.pill}`}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
      <Icon className={`h-3.5 w-3.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
      <span className="min-w-0 break-words">{headline}</span>
    </span>
  );
}
