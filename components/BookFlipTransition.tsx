'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, Sparkles, Wind, Zap } from 'lucide-react';
import {
  BOOK_LIFT_DURATION_MS,
  BOOK_REVEAL_FADE_MS,
  computeBookFlipStageGeometry,
  resolveBookFlipCover,
  type BookFlipPhase,
  type BookOriginRect,
  type BookVolumeSpec,
  type ViewportSize,
} from '@/lib/bookFlip';
import type { WorldThemeId } from '@/lib/types';

interface BookFlipTransitionProps {
  volume: BookVolumeSpec | null;
  phase: BookFlipPhase;
  originRect: BookOriginRect | null;
  viewport: ViewportSize;
  worldTheme: WorldThemeId;
}

/**
 * 全域持久精裝立體書 3D 翻開轉場遮罩層（掛載於 app/layout.tsx 根層級）：
 * - 階段 1（lifting, 0–260ms）：從被點擊書卡原位精準 FLIP 浮起滑移至視窗正中央
 * - 階段 2（opening, 260–720ms）：繞左側書脊 rotateY(0° -> -155°) 翻開封面，露出精裝扉頁並平滑展開為滿版過渡簾幕
 * - 階段 3（curtain -> revealing）：滿版扉頁完全遮覆直至目標頁真正掛載並完成首幀繪製，才以柔和放大淡出揭開新頁
 */
export default function BookFlipTransition({
  volume,
  phase,
  originRect,
  viewport,
  worldTheme,
}: BookFlipTransitionProps) {
  const [failedCoverSrc, setFailedCoverSrc] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';

  if (shouldReduceMotion || !volume || phase === 'idle') {
    return null;
  }

  const themeCover = resolveBookFlipCover(volume.id, worldTheme);
  const effectiveCoverSrc =
    failedCoverSrc === themeCover.src ? themeCover.fallbackSrc : themeCover.src;
  const effectiveCoverAlt = themeCover.alt || `${volume.titlePageHeading} 精裝書封面`;

  const stage = computeBookFlipStageGeometry(originRect, viewport);
  const isOpeningOrLater = phase === 'opening' || phase === 'curtain' || phase === 'revealing';
  const isCurtainVisible = phase === 'opening' || phase === 'curtain' || phase === 'revealing';
  const isRevealing = phase === 'revealing';

  const liftSec = BOOK_LIFT_DURATION_MS / 1000;
  const revealSec = BOOK_REVEAL_FADE_MS / 1000;

  return (
    <AnimatePresence>
      <motion.div
        key={`global-book-flip-${volume.id}`}
        data-testid="book-flip-overlay"
        data-flip-volume={volume.id}
        data-flip-phase={phase}
        data-world-theme={worldTheme}
        role="status"
        aria-live="polite"
        aria-label={`正在翻開 ${volume.titlePageHeading}`}
        initial={{ opacity: 1 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className={`fixed inset-0 z-[120] overflow-hidden ${
          isRevealing ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        {/* 背景木桌／古堡柔和壓暗層（lifting 階段展開，revealing 階段隨滿版簾幕同步消退） */}
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: isRevealing ? 0 : 1 }}
          transition={{
            duration: isRevealing ? revealSec : liftSec,
            ease: 'easeOut',
          }}
          className={`absolute inset-0 backdrop-blur-xs ${
            isCastle
              ? 'bg-[radial-gradient(circle_at_50%_45%,rgba(34,21,58,0.82)_0%,rgba(10,7,18,0.92)_64%,rgba(5,3,10,0.96)_100%)]'
              : isStorybook
                ? 'bg-[radial-gradient(circle_at_50%_45%,rgba(220,232,238,0.86)_0%,rgba(191,211,220,0.92)_64%,rgba(162,188,200,0.96)_100%)]'
                : isWuxia
                  ? 'bg-[radial-gradient(circle_at_50%_45%,rgba(243,238,227,0.9)_0%,rgba(233,225,210,0.94)_64%,rgba(218,208,191,0.97)_100%)]'
                  : isXianxia
                    ? 'bg-[radial-gradient(circle_at_50%_45%,rgba(24,48,64,0.86)_0%,rgba(15,29,40,0.94)_64%,rgba(9,18,26,0.97)_100%)]'
                    : 'bg-[radial-gradient(circle_at_50%_45%,rgba(66,46,28,0.78)_0%,rgba(26,17,11,0.9)_64%,rgba(14,9,5,0.95)_100%)]'
          }`}
        />

        {/* 階段 1 & 2：原位 FLIP 浮移居中 ＋ 3D 精裝立體書本翻開舞台 */}
        {phase === 'lifting' || phase === 'opening' ? (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            style={{ perspective: '1900px' }}
          >
            <motion.div
              data-testid="book-flip-stage-book"
              initial={{
                x: stage.initialX,
                y: stage.initialY,
                scaleX: stage.initialScaleX,
                scaleY: stage.initialScaleY,
                rotateX: 4,
              }}
              animate={{
                x: 0,
                y: 0,
                scaleX: 1,
                scaleY: 1,
                rotateX: isOpeningOrLater ? 0 : 3,
              }}
              transition={{
                duration: liftSec,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                width: stage.targetWidth,
                height: stage.targetHeight,
                transformStyle: 'preserve-3d',
              }}
              className="relative will-change-transform"
            >
              {/* 右側與底部厚實精裝書頁疊影 */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -right-2.5 top-2 bottom-2 w-3 rounded-r-md border-y border-r ${
                  isCastle
                    ? 'border-[#8D7144]/70 bg-[repeating-linear-gradient(90deg,#2D233F_0px,#2D233F_1px,#181226_1px,#181226_3px)] shadow-[8px_16px_34px_rgba(3,1,10,0.88)]'
                    : isStorybook
                      ? 'border-[#C9B9A6] bg-[repeating-linear-gradient(90deg,#FDF9F0_0px,#FDF9F0_1px,#EFE4D0_1px,#EFE4D0_3px)] shadow-[8px_14px_28px_rgba(78,62,50,0.26)]'
                      : isWuxia
                        ? 'border-[#C5BBA8] bg-[repeating-linear-gradient(90deg,#F7F3EA_0px,#F7F3EA_1px,#E5DDCD_1px,#E5DDCD_3px)] shadow-[8px_12px_24px_rgba(31,36,38,0.18)]'
                        : isXianxia
                          ? 'border-[#D8B872]/70 bg-[repeating-linear-gradient(90deg,#234556_0px,#234556_1px,#122430_1px,#122430_3px)] shadow-[8px_16px_34px_rgba(4,10,16,0.84)]'
                          : 'border-[#C9B38C] bg-[repeating-linear-gradient(90deg,#FFFBF1_0px,#FFFBF1_1px,#E5D6BC_1px,#E5D6BC_3px)] shadow-[10px_18px_36px_rgba(14,8,4,0.68)]'
                }`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute left-2 right-1 -bottom-2 h-2.5 rounded-b-md border-x border-b ${
                  isCastle
                    ? 'border-[#735B3A]/65 bg-[#1B142B]'
                    : isStorybook
                      ? 'border-[#C9B9A6] bg-[#EFE4D0]'
                      : isWuxia
                        ? 'border-[#C5BBA8] bg-[#E5DDCD]'
                        : isXianxia
                          ? 'border-[#D8B872]/55 bg-[#132634]'
                          : 'border-[#C5AF88] bg-[#E8DAC0]'
                }`}
              />

              {/* 精裝扉頁（Title Page，明確位於 Z=0 底層防止與封面 Z-fighting 透字） */}
              <div
                data-testid="book-flip-title-page"
                style={{ transform: 'translateZ(0px)' }}
                className={`absolute inset-0 z-0 flex flex-col justify-between overflow-hidden rounded-r-xl rounded-l-xs border p-6 sm:p-7 ${
                  isCastle
                    ? 'border-[#B89962]/80 bg-gradient-to-br from-[#231A38] via-[#171126] to-[#110C1D] text-[#F4E6C8] shadow-[0_24px_56px_rgba(3,2,10,0.88)]'
                    : isStorybook
                      ? 'border-[#8FA996] bg-gradient-to-br from-[#FDF9F0] via-[#FAF5EB] to-[#F2E9D8] text-[#3D2E25] shadow-[0_20px_48px_rgba(78,62,50,0.22)]'
                      : isWuxia
                        ? 'rounded-[4px] border-[1.5px] border-[#2A3033] bg-gradient-to-br from-[#FAF6EE] via-[#F3EEE3] to-[#E9E1D2] text-[#1F2426] shadow-[0_14px_30px_rgba(31,36,38,0.16)]'
                        : isXianxia
                          ? 'border-[#D8B872]/80 bg-gradient-to-br from-[#1A3544] via-[#152936] to-[#0F1D28] text-[#EFF6F6] shadow-[0_24px_56px_rgba(4,10,16,0.84)]'
                          : 'border-[#D1BE9D] bg-gradient-to-br from-[#FFFDF7] via-[#FAF2E1] to-[#EFE2C8] text-[#2E2015] shadow-[0_24px_56px_rgba(16,10,5,0.62)]'
                }`}
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 ${
                    isCastle
                      ? 'bg-[radial-gradient(circle_at_68%_32%,rgba(201,166,107,0.18)_0%,rgba(139,92,246,0.12)_42%,transparent_72%)]'
                      : isStorybook
                        ? 'bg-[radial-gradient(circle_at_30%_22%,rgba(220,232,238,0.5)_0%,transparent_64%)]'
                        : isWuxia
                          ? 'bg-[radial-gradient(circle_at_72%_24%,rgba(77,122,110,0.1)_0%,transparent_62%)]'
                          : isXianxia
                            ? 'bg-[radial-gradient(circle_at_64%_28%,rgba(71,184,155,0.16)_0%,rgba(242,201,107,0.12)_42%,transparent_72%)]'
                            : 'bg-[radial-gradient(circle_at_30%_22%,rgba(255,232,184,0.46)_0%,transparent_64%)]'
                  }`}
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-3 rounded-lg border ${
                    isCastle
                      ? 'border-[#C9A66B]/48 shadow-[inset_0_0_24px_rgba(201,166,107,0.12)]'
                      : isStorybook
                        ? 'border-[#8FA996]/65'
                        : isWuxia
                          ? 'rounded-[2px] border-[#6E7470]/75'
                          : isXianxia
                            ? 'border-[#D8B872]/55 shadow-[inset_0_0_20px_rgba(71,184,155,0.1)]'
                            : 'border-[#C7AE82]/55'
                  }`}
                />

                {isCastle || isXianxia || isWuxia ? (
                  <>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 border-l-2 border-t-2 ${
                        isXianxia
                          ? 'border-[#F2C96B]'
                          : isWuxia
                            ? 'border-[#2A3033]'
                            : 'border-[#D9B675]'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 border-r-2 border-t-2 ${
                        isXianxia
                          ? 'border-[#F2C96B]'
                          : isWuxia
                            ? 'border-[#2A3033]'
                            : 'border-[#D9B675]'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-2.5 left-2.5 h-3.5 w-3.5 border-b-2 border-l-2 ${
                        isXianxia
                          ? 'border-[#F2C96B]'
                          : isWuxia
                            ? 'border-[#2A3033]'
                            : 'border-[#D9B675]'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-2.5 right-2.5 h-3.5 w-3.5 border-b-2 border-r-2 ${
                        isXianxia
                          ? 'border-[#F2C96B]'
                          : isWuxia
                            ? 'border-[#2A3033]'
                            : 'border-[#D9B675]'
                      }`}
                    />
                  </>
                ) : null}

                {/* 動態移動書背陰影（隨封面 rotateY 掀開滑向左側書脊） */}
                <motion.div
                  aria-hidden="true"
                  data-testid="book-flip-spine-shadow"
                  initial={{ opacity: 0.92, scaleX: 1.9, x: '16%' }}
                  animate={
                    isOpeningOrLater
                      ? {
                          opacity: [0.92, 0.62, 0.24],
                          scaleX: [1.9, 1.15, 0.7],
                          x: ['16%', '4%', '0%'],
                        }
                      : { opacity: 0.92, scaleX: 1.9, x: '16%' }
                  }
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: 'left center' }}
                  className={`pointer-events-none absolute inset-y-0 left-0 w-24 ${
                    isCastle
                      ? 'bg-gradient-to-r from-[#06030D]/95 via-[#0F0A1D]/60 to-transparent'
                      : isXianxia
                        ? 'bg-gradient-to-r from-[#07111A]/92 via-[#0F1E2A]/58 to-transparent'
                        : 'bg-gradient-to-r from-[#3D2716]/58 via-[#725132]/26 to-transparent'
                  }`}
                />

                {/* 扉頁紙面光澤掃掠 */}
                <motion.div
                  aria-hidden="true"
                  data-testid="book-flip-page-sheen"
                  initial={{ x: '-115%', opacity: 0 }}
                  animate={
                    isOpeningOrLater
                      ? { x: '130%', opacity: [0, 0.68, 0] }
                      : { x: '-115%', opacity: 0 }
                  }
                  transition={{ duration: 0.38, delay: 0.08, ease: 'easeInOut' }}
                  className={`pointer-events-none absolute inset-y-0 w-1/2 -skew-x-16 ${
                    isCastle
                      ? 'bg-gradient-to-r from-transparent via-[#E9CA86]/24 to-transparent'
                      : isXianxia
                        ? 'bg-gradient-to-r from-transparent via-[#7CE0C3]/22 to-transparent'
                        : 'bg-gradient-to-r from-transparent via-[#FFF7E2]/68 to-transparent'
                  }`}
                />

                <div className="relative z-10 flex items-center justify-between font-mono text-[0.8125rem] tracking-widest">
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      isCastle
                        ? 'text-[#DFBE7B]'
                        : isStorybook
                          ? 'text-[#4E6B58]'
                          : isWuxia
                            ? 'text-[#B83B2E]'
                            : isXianxia
                              ? 'text-[#F2C96B]'
                              : 'text-[#8C5E22]'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>CHRONICLE-TW</span>
                  </span>
                  <span className={isCastle ? 'text-[#9F91B8]' : isStorybook ? 'text-[#635044]' : isWuxia ? 'text-[#4A5357]' : isXianxia ? 'text-[#B9D3D6]' : 'text-[#8B755E]'}>
                    {volume.spineCode}
                  </span>
                </div>

                <div className="relative z-10 my-auto text-center">
                  <div
                    className={`mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full border ${
                      isCastle
                        ? 'border-[#C9A66B]/65 bg-[#2A1E44] text-[#F1D18A] shadow-[0_0_18px_rgba(201,166,107,0.28)]'
                        : isStorybook
                          ? 'border-[#8FA996] bg-[#E8F1EB] text-[#4E6B58]'
                          : isWuxia
                            ? 'border-[#B83B2E]/65 bg-[#F5EAE6] text-[#B83B2E]'
                            : isXianxia
                              ? 'border-[#D8B872]/75 bg-[#1B3E4D] text-[#7CE0C3] shadow-[0_0_16px_rgba(71,184,155,0.22)]'
                              : 'border-[#D4B684] bg-[#F5E8CE] text-[#7D4F18]'
                    }`}
                  >
                    {volume.id === 'air' ? (
                      <Wind className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Zap className="h-5 w-5" aria-hidden="true" />
                    )}
                  </div>
                  <p
                    className={`font-mono text-[0.8125rem] font-bold tracking-[0.2em] ${
                      isCastle
                        ? 'text-[#C9A66B]'
                        : isStorybook
                          ? 'text-[#4E6B58]'
                          : isWuxia
                            ? 'text-[#4D7A6E]'
                            : isXianxia
                              ? 'text-[#F2C96B]'
                              : 'text-[#9A6826]'
                    }`}
                  >
                    {volume.editionNote}
                  </p>
                  <h2
                    className={`mt-2 font-serif text-2xl font-bold tracking-wide sm:text-[26px] ${
                      isCastle
                        ? 'text-[#FAF0D7]'
                        : isStorybook
                          ? 'text-[#3D2E25]'
                          : isWuxia
                            ? 'text-[#1F2426]'
                            : isXianxia
                              ? 'text-[#EFF6F6]'
                              : 'text-[#2B1D12]'
                    }`}
                  >
                    {volume.titlePageHeading}
                  </h2>
                  <div
                    aria-hidden="true"
                    className={`mx-auto my-3 h-px w-20 ${
                      isCastle
                        ? 'bg-gradient-to-r from-transparent via-[#C9A66B] to-transparent'
                        : isStorybook
                          ? 'bg-gradient-to-r from-transparent via-[#8FA996] to-transparent'
                          : isWuxia
                            ? 'bg-gradient-to-r from-transparent via-[#B83B2E] to-transparent'
                            : isXianxia
                              ? 'bg-gradient-to-r from-transparent via-[#D8B872] to-transparent'
                              : 'bg-gradient-to-r from-transparent via-[#B8935B] to-transparent'
                    }`}
                  />
                  <p
                    className={`mx-auto max-w-[240px] text-xs leading-relaxed ${
                      isCastle
                        ? 'text-[#C8BCDC]'
                        : isStorybook
                          ? 'text-[#635044]'
                          : isWuxia
                            ? 'text-[#4A5357]'
                            : isXianxia
                              ? 'text-[#B9D3D6]'
                              : 'text-[#5E4C3B]'
                    }`}
                  >
                    {volume.subtitle}
                  </p>
                </div>

                <div
                  className={`relative z-10 flex items-center justify-center gap-1.5 text-[0.8125rem] font-medium ${
                    isCastle
                      ? 'text-[#B4A3CF]'
                      : isStorybook
                        ? 'text-[#4E6B58]'
                        : isWuxia
                          ? 'text-[#4D7A6E]'
                          : isXianxia
                            ? 'text-[#7CE0C3]'
                            : 'text-[#7C6853]'
                  }`}
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>展開圖誌中⋯</span>
                </div>
              </div>

              {/* 半透明薄棉紙扉頁（位於 Z=2px，封面掀起後緊接翻過） */}
              <motion.div
                aria-hidden="true"
                initial={{ rotateY: 0, z: 2, opacity: 0.72 }}
                animate={
                  isOpeningOrLater
                    ? { rotateY: -132, z: 2, opacity: [0.72, 0.82, 0.2] }
                    : { rotateY: 0, z: 2, opacity: 0.72 }
                }
                transition={{
                  duration: 0.36,
                  delay: 0.1,
                  ease: [0.36, 0.04, 0.22, 1],
                }}
                style={{
                  transformOrigin: 'left center',
                  backfaceVisibility: 'hidden',
                }}
                className={`pointer-events-none absolute inset-y-1 left-0 right-1 z-10 rounded-r-xl border ${
                  isCastle
                    ? 'border-[#B89962]/35 bg-gradient-to-r from-[#2D2148]/60 via-[#1E1633]/42 to-[#2F244A]/52'
                    : isXianxia
                      ? 'border-[#D8B872]/40 bg-gradient-to-r from-[#1D3E4E]/62 via-[#152936]/46 to-[#1D3E4E]/54'
                      : 'border-[#DFCFAF]/75 bg-gradient-to-r from-[#FFFDF8]/72 via-[#F9F0DD]/48 to-[#FFFBF2]/65'
                }`}
              />

              {/* 精裝書封面（明確位於 Z=6px 最上層，抵達正中央後繞左側書背 rotateY 0° -> -155° 優雅向左翻開） */}
              <motion.div
                data-testid="book-flip-cover"
                initial={{ rotateY: 0, z: 6 }}
                animate={{ rotateY: isOpeningOrLater ? -155 : 0, z: 6 }}
                transition={{
                  duration: 0.42,
                  ease: [0.34, 0.02, 0.18, 1],
                }}
                style={{
                  transformOrigin: 'left center',
                  transformStyle: 'preserve-3d',
                }}
                className="absolute inset-0 z-20 will-change-transform"
              >
                {/* 封面正面 */}
                <div
                  style={{ backfaceVisibility: 'hidden', transform: 'translateZ(1px)' }}
                  className={`absolute inset-0 overflow-hidden rounded-r-xl rounded-l-xs border ${
                    isCastle
                      ? 'border-[#C9A66B]/85 bg-[#151024] shadow-[0_18px_42px_rgba(2,1,8,0.82)]'
                      : isStorybook
                        ? 'border-[#FDF9F0] bg-[#DCE8EE] shadow-[0_16px_36px_rgba(78,62,50,0.28)]'
                        : isWuxia
                          ? 'rounded-[4px] border-[1.5px] border-[#2A3033] bg-[#E9E1D2] shadow-[0_12px_28px_rgba(31,36,38,0.2)]'
                          : isXianxia
                            ? 'border-[#D8B872]/85 bg-[#122430] shadow-[0_18px_42px_rgba(4,10,16,0.82)]'
                            : 'border-[#C7A162]/85 bg-[#2A1D14] shadow-[0_18px_42px_rgba(14,8,4,0.62)]'
                  }`}
                >
                  <Image
                    src={effectiveCoverSrc}
                    alt={effectiveCoverAlt}
                    fill
                    priority
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (effectiveCoverSrc !== themeCover.fallbackSrc) {
                        setFailedCoverSrc(themeCover.src);
                      }
                    }}
                    className="object-cover"
                    data-testid="book-flip-cover-image"
                    data-cover-src={effectiveCoverSrc}
                  />
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 ${
                      isCastle
                        ? 'bg-gradient-to-t from-[#0D0819]/88 via-[#1E1336]/24 to-[#120B22]/32'
                        : isStorybook
                          ? 'bg-gradient-to-t from-[#3D2E25]/62 via-transparent to-[#FDF9F0]/14'
                          : isWuxia
                            ? 'bg-gradient-to-t from-[#1F2426]/65 via-transparent to-[#F3EEE3]/14'
                            : isXianxia
                              ? 'bg-gradient-to-t from-[#0A1721]/88 via-[#152936]/24 to-[#0F1E2A]/30'
                              : 'bg-gradient-to-t from-[#1E130B]/88 via-transparent to-[#2A1A0E]/22'
                    }`}
                  />
                  {/* 左側書脊裝幀壓痕 */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-y-0 left-0 w-4 ${
                      isCastle
                        ? 'bg-gradient-to-r from-[#090612]/90 via-[#C9A66B]/28 to-transparent'
                        : isStorybook
                          ? 'bg-gradient-to-r from-[#7A5C48]/42 via-[#FDF9F0]/38 to-transparent'
                          : isWuxia
                            ? 'bg-gradient-to-r from-[#1F2426]/42 via-[#F3EEE3]/34 to-transparent'
                            : isXianxia
                              ? 'bg-gradient-to-r from-[#07111A]/90 via-[#D8B872]/30 to-transparent'
                              : 'bg-gradient-to-r from-[#1A1009]/78 via-[#F7DFA8]/28 to-transparent'
                    }`}
                  />
                  {isCastle ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#C9A66B]/65"
                    />
                  ) : isStorybook ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#FDF9F0]/80"
                    />
                  ) : isWuxia ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2.5 rounded-sm border border-[#B83B2E]/55"
                    />
                  ) : isXianxia ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#D8B872]/65"
                    />
                  ) : null}

                  {/* 封面紙張反光（翻開瞬間同步斜向掃過） */}
                  <motion.div
                    aria-hidden="true"
                    initial={{ x: '-125%', opacity: 0 }}
                    animate={
                      isOpeningOrLater
                        ? { x: '135%', opacity: [0, 0.88, 0] }
                        : { x: '-125%', opacity: 0 }
                    }
                    transition={{ duration: 0.4, ease: 'easeInOut' }}
                    className={`pointer-events-none absolute inset-y-0 w-2/3 -skew-x-18 ${
                      isCastle
                        ? 'bg-gradient-to-r from-transparent via-[#F1D59B]/36 to-transparent'
                        : isStorybook
                          ? 'bg-gradient-to-r from-transparent via-[#FDF9F0]/58 to-transparent'
                          : isWuxia
                            ? 'bg-gradient-to-r from-transparent via-[#FAF6EE]/44 to-transparent'
                            : isXianxia
                              ? 'bg-gradient-to-r from-transparent via-[#F2C96B]/34 to-transparent'
                              : 'bg-gradient-to-r from-transparent via-[#FFF4D6]/48 to-transparent'
                    }`}
                  />

                  <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-5">
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded-md border px-2.5 py-1 font-mono text-[0.8125rem] font-bold tracking-wider ${
                          isCastle
                            ? 'border-[#C9A66B]/80 bg-[#140E24]/88 text-[#F2D591]'
                            : isStorybook
                              ? 'border-[#FDF9F0] bg-[#FAF5EB]/94 text-[#3D2E25] shadow-[0_2px_8px_rgba(78,62,50,0.16)]'
                              : isWuxia
                                ? 'wuxia-chop-seal'
                                : isXianxia
                                  ? 'border-[#D8B872]/80 bg-[#0F1E2A]/90 text-[#F2C96B]'
                                  : 'border-[#E2B765]/75 bg-[#231810]/85 text-[#F8D68D]'
                        }`}
                      >
                        {volume.volumeTag}
                      </span>
                    </div>
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 backdrop-blur-xs ${
                        isCastle
                          ? 'border-[#C9A66B]/65 bg-[#120C20]/86 text-[#F7E8C5]'
                          : isStorybook
                            ? 'border-[#FDF9F0] bg-[#FAF5EB]/92 text-[#3D2E25] shadow-[0_4px_14px_rgba(78,62,50,0.18)]'
                            : isWuxia
                              ? 'rounded-[3px] border-[1.5px] border-[#2A3033] bg-[#F7F3EA]/95 text-[#1F2426]'
                              : isXianxia
                                ? 'border-[#D8B872]/70 bg-[#0F1E2A]/88 text-[#EFF6F6]'
                                : 'border-[#DFBA78]/65 bg-[#24170F]/84 text-[#FCF0D8]'
                      }`}
                    >
                      <p className="wuxia-kai-font font-serif text-base font-bold tracking-wide sm:text-lg">
                        {volume.titlePageHeading}
                      </p>
                      <p
                        className={`mt-0.5 text-[0.8125rem] ${
                          isCastle
                            ? 'text-[#C9BCDD]'
                            : isStorybook
                              ? 'text-[#635044]'
                              : isWuxia
                                ? 'text-[#4A5357]'
                                : isXianxia
                                  ? 'text-[#B9D3D6]'
                                  : 'text-[#DFCBB0]'
                        }`}
                      >
                        {volume.editionNote}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 封面內側襯頁（背面，零破圖閃爍） */}
                <div
                  aria-hidden="true"
                  style={{
                    transform: 'rotateY(180deg) translateZ(1px)',
                    backfaceVisibility: 'hidden',
                  }}
                  className={`absolute inset-0 rounded-l-xl rounded-r-xs border p-5 ${
                    isCastle
                      ? 'border-[#9F824F]/75 bg-gradient-to-bl from-[#221838] via-[#161026] to-[#110C1D]'
                      : isStorybook
                        ? 'border-[#C9B9A6] bg-gradient-to-bl from-[#FDF9F0] via-[#FAF5EB] to-[#F2E9D8]'
                        : isWuxia
                          ? 'border-[#C5BBA8] bg-gradient-to-bl from-[#FAF6EE] via-[#F3EEE3] to-[#E9E1D2]'
                          : isXianxia
                            ? 'border-[#D8B872]/70 bg-gradient-to-bl from-[#1A3544] via-[#152936] to-[#0F1D28]'
                            : 'border-[#C7B089] bg-gradient-to-bl from-[#F4E8D1] via-[#EADAC0] to-[#DFCCA9]'
                  }`}
                >
                  <div
                    className={`h-full w-full rounded-md border border-dashed ${
                      isCastle
                        ? 'border-[#C9A66B]/40'
                        : isStorybook
                          ? 'border-[#8FA996]/60'
                          : isWuxia
                            ? 'border-[#B83B2E]/40'
                            : isXianxia
                              ? 'border-[#D8B872]/45'
                              : 'border-[#A68859]/45'
                    }`}
                  />
                </div>
              </motion.div>
            </motion.div>
          </div>
        ) : null}

        {/* 階段 2 尾聲 ➔ 階段 3：滿版扉頁過渡簾幕（完全遮覆首頁至目標頁就緒後，才以柔和放大淡出揭開新頁） */}
        {isCurtainVisible ? (
          <motion.div
            data-testid="book-flip-curtain"
            initial={{ opacity: 0, scale: 0.74 }}
            animate={
              isRevealing
                ? { opacity: 0, scale: 1.02 }
                : { opacity: 1, scale: 1 }
            }
            transition={
              isRevealing
                ? { duration: revealSec, ease: [0.22, 1, 0.36, 1] }
                : {
                    duration: 0.24,
                    delay: phase === 'opening' ? 0.22 : 0,
                    ease: [0.22, 1, 0.36, 1],
                  }
            }
            className={`absolute inset-0 flex items-center justify-center p-6 will-change-transform ${
              isCastle
                ? 'bg-[radial-gradient(circle_at_50%_42%,#241B3B_0%,#151024_52%,#0D0917_100%)] text-[#F5E8CC]'
                : isStorybook
                  ? 'bg-[radial-gradient(circle_at_50%_38%,#FDF9F0_0%,#FAF5EB_52%,#DCE8EE_100%)] text-[#3D2E25]'
                  : isWuxia
                    ? 'bg-[radial-gradient(circle_at_50%_38%,#FAF6EE_0%,#F3EEE3_56%,#E5DDCD_100%)] text-[#1F2426]'
                    : isXianxia
                      ? 'bg-[radial-gradient(circle_at_50%_40%,#1C3848_0%,#132634_54%,#0D1B25_100%)] text-[#EFF6F6]'
                      : 'bg-[radial-gradient(circle_at_50%_38%,#FFFDF7_0%,#F8EFE0_54%,#ECE0C8_100%)] text-[#2E2015]'
            }`}
          >
            {/* 滿版典雅內框線 */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-5 rounded-2xl border sm:inset-8 ${
                isCastle
                  ? 'border-[#C9A66B]/32'
                  : isStorybook
                    ? 'border-[#8FA996]/60'
                    : isWuxia
                      ? 'rounded-[4px] border-[1.5px] border-[#2A3033]/55 shadow-[inset_0_0_0_4px_#F3EEE3,inset_0_0_0_5px_rgba(110,116,112,0.55)]'
                      : isXianxia
                        ? 'border-[#D8B872]/42'
                        : 'border-[#C9B38C]/55'
              }`}
            />

            {/* 中央淡雅扉頁印記與「展開圖誌中…」呼吸微光 */}
            <div className="relative z-10 flex max-w-md flex-col items-center text-center">
              <div
                className={`mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full border ${
                  isCastle
                    ? 'border-[#C9A66B]/70 bg-[#271C40] text-[#F2D591] shadow-[0_0_28px_rgba(201,166,107,0.24)]'
                    : isStorybook
                      ? 'border-[#8FA996] bg-[#E8F1EB] text-[#4E6B58] shadow-[0_4px_14px_rgba(78,62,50,0.12)]'
                      : isWuxia
                        ? 'border-[#B83B2E]/70 bg-[#F5EAE6] text-[#B83B2E]'
                        : isXianxia
                          ? 'border-[#D8B872]/75 bg-[#1A3D4C] text-[#7CE0C3] shadow-[0_0_24px_rgba(71,184,155,0.22)]'
                          : 'border-[#D4B684] bg-[#F5E8CE] text-[#7D4F18] shadow-[0_4px_16px_rgba(110,74,28,0.12)]'
                }`}
              >
                {volume.id === 'air' ? (
                  <Wind className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Zap className="h-6 w-6" aria-hidden="true" />
                )}
              </div>

              <p
                className={`font-mono text-[0.8125rem] font-bold tracking-[0.22em] ${
                  isCastle
                    ? 'text-[#C9A66B]'
                    : isStorybook
                      ? 'text-[#4E6B58]'
                      : isWuxia
                        ? 'text-[#4D7A6E]'
                        : isXianxia
                          ? 'text-[#F2C96B]'
                          : 'text-[#9A6826]'
                }`}
              >
                CHRONICLE-TW · {volume.spineCode}
              </p>

              <h2
                className={`mt-2.5 font-serif text-3xl font-bold tracking-wide sm:text-4xl ${
                  isCastle
                    ? 'text-[#FAF0D7]'
                    : isStorybook
                      ? 'text-[#3D2E25]'
                      : isWuxia
                        ? 'text-[#1F2426]'
                        : isXianxia
                          ? 'text-[#EFF6F6]'
                          : 'text-[#2B1D12]'
                }`}
              >
                {volume.titlePageHeading}
              </h2>

              <div
                aria-hidden="true"
                className={`my-4 h-px w-24 ${
                  isCastle
                    ? 'bg-gradient-to-r from-transparent via-[#C9A66B] to-transparent'
                    : isStorybook
                      ? 'bg-gradient-to-r from-transparent via-[#8FA996] to-transparent'
                      : isWuxia
                        ? 'bg-gradient-to-r from-transparent via-[#B83B2E] to-transparent'
                        : isXianxia
                          ? 'bg-gradient-to-r from-transparent via-[#D8B872] to-transparent'
                          : 'bg-gradient-to-r from-transparent via-[#B8935B] to-transparent'
                }`}
              />

              <p
                className={`text-sm leading-relaxed ${
                  isCastle
                    ? 'text-[#C8BCDC]'
                    : isStorybook
                      ? 'text-[#635044]'
                      : isWuxia
                        ? 'text-[#4A5357]'
                        : isXianxia
                          ? 'text-[#B9D3D6]'
                          : 'text-[#5E4C3B]'
                }`}
              >
                {volume.subtitle}
              </p>

              <motion.div
                animate={{ opacity: [0.45, 0.95, 0.45] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                className={`mt-6 inline-flex items-center gap-1.5 text-xs font-medium tracking-wider ${
                  isCastle
                    ? 'text-[#D9BD82]'
                    : isStorybook
                      ? 'text-[#4E6B58]'
                      : isWuxia
                        ? 'text-[#B83B2E]'
                        : isXianxia
                          ? 'text-[#7CE0C3]'
                          : 'text-[#8C6126]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>展開圖誌中⋯</span>
              </motion.div>
            </div>
          </motion.div>
        ) : null}
      </motion.div>
    </AnimatePresence>
  );
}
