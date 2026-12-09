'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  getFallbackCoverAsset,
  getThemeCoverAsset,
  type ThemeCoverSlot,
} from '@/lib/themeCovers';
import type { WorldThemeId } from '@/lib/types';

interface ThemeCoverImageProps {
  worldTheme: WorldThemeId;
  slot: ThemeCoverSlot;
  priority?: boolean;
  sizes?: string;
  imageClassName?: string;
  testId?: string;
}

/**
 * 三世界觀動態封面元件：
 * - 依目前主題自 lib/themeCovers.ts 即時切換封面與無障礙 alt 文字
 * - 搭配 250ms 柔和交叉淡入過渡（完整尊重 prefers-reduced-motion: reduce）
 * - 內建 onError 安全降級：若單一主題圖檔載入失敗，平滑退回 papercraft 對應封面，絕不破圖
 * - 須放置於固定長寬比（relative）容器內，確保切換主題零版面跳動（CLS = 0）
 */
export default function ThemeCoverImage({
  worldTheme,
  slot,
  priority = false,
  sizes,
  imageClassName = 'object-cover',
  testId,
}: ThemeCoverImageProps) {
  const shouldReduceMotion = useReducedMotion();
  const [failedSrcs, setFailedSrcs] = useState<Record<string, true>>({});

  const primary = getThemeCoverAsset(worldTheme, slot);
  const fallback = getFallbackCoverAsset(slot);
  const useFallback = Boolean(failedSrcs[primary.src]);
  const activeSrc = useFallback ? fallback.src : primary.src;
  const activeAlt = useFallback ? fallback.alt : primary.alt;

  return (
    <AnimatePresence initial={false} mode="sync">
      <motion.div
        key={activeSrc}
        initial={{ opacity: shouldReduceMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: shouldReduceMotion ? 1 : 0 }}
        transition={{
          duration: shouldReduceMotion ? 0 : 0.25,
          ease: 'easeOut',
        }}
        className="absolute inset-0"
      >
        <Image
          src={activeSrc}
          alt={activeAlt}
          fill
          priority={priority}
          sizes={sizes}
          referrerPolicy="no-referrer"
          onError={() => {
            if (!useFallback && primary.src !== fallback.src) {
              setFailedSrcs((prev) => ({ ...prev, [primary.src]: true }));
            }
          }}
          className={imageClassName}
          data-testid={testId}
          data-cover-theme={useFallback ? 'papercraft' : worldTheme}
          data-cover-src={activeSrc}
        />
      </motion.div>
    </AnimatePresence>
  );
}
