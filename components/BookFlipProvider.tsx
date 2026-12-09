'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import BookFlipTransition from '@/components/BookFlipTransition';
import {
  BOOK_FLIP_NAVIGATE_DELAY_MS,
  BOOK_FLIP_SAFETY_TIMEOUT_MS,
  BOOK_LIFT_DURATION_MS,
  BOOK_REVEAL_FADE_MS,
  BOOK_REVEAL_SETTLE_MS,
  canReleaseBookCurtain,
  getBookVolumeSpec,
  prefersReducedMotion,
  resolveBookNavigationAction,
  type BookFlipPhase,
  type BookOriginRect,
  type BookVolumeId,
  type BookVolumeSpec,
  type ClickModifierLike,
  type ViewportSize,
} from '@/lib/bookFlip';
import type { WorldThemeId } from '@/lib/types';

export interface StartBookFlipOptions {
  volumeId: BookVolumeId;
  worldTheme: WorldThemeId;
  originRect: BookOriginRect | null;
  event: ClickModifierLike & { preventDefault: () => void };
}

interface BookFlipContextValue {
  hiddenCardId: BookVolumeId | null;
  isFlipping: boolean;
  phase: BookFlipPhase;
  startBookFlip: (options: StartBookFlipOptions) => void;
  resetBookFlip: () => void;
}

const BookFlipContext = createContext<BookFlipContextValue>({
  hiddenCardId: null,
  isFlipping: false,
  phase: 'idle',
  startBookFlip: () => {},
  resetBookFlip: () => {},
});

export function useBookFlip(): BookFlipContextValue {
  return useContext(BookFlipContext);
}

/**
 * 全域持久 3D 翻書轉場管理層（掛載於 app/layout.tsx）：
 * 確保從 `/` 切換至 `/air` 或 `/power` 的整個路由生命週期中，遮罩層不會因首頁卸載而突然消失，
 * 而是監聽 usePathname() 確認目標頁真正就緒並完成首幀繪製後，才柔和淡出揭曉新頁面。
 */
export default function BookFlipProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [activeVolume, setActiveVolume] = useState<BookVolumeSpec | null>(null);
  const [hiddenCardId, setHiddenCardId] = useState<BookVolumeId | null>(null);
  const [originRect, setOriginRect] = useState<BookOriginRect | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>({ width: 1440, height: 900 });
  const [worldTheme, setWorldTheme] = useState<WorldThemeId>('papercraft');
  const [phase, setPhase] = useState<BookFlipPhase>('idle');

  const isFlippingRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const rafIdsRef = useRef<number[]>([]);

  const clearScheduledWork = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    for (const id of rafIdsRef.current) {
      window.cancelAnimationFrame(id);
    }
    rafIdsRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const resetBookFlip = useCallback(() => {
    clearScheduledWork();
    isFlippingRef.current = false;
    setPhase('idle');
    setActiveVolume(null);
    setHiddenCardId(null);
    setOriginRect(null);
  }, [clearScheduledWork]);

  // 監聽瀏覽器「上一頁」（popstate）與 bfcache 還原（pageshow），確保返回首頁時狀態徹底歸零不殘留
  useEffect(() => {
    const handleResetEvent = () => {
      if (isFlippingRef.current) {
        resetBookFlip();
      }
    };
    window.addEventListener('pageshow', handleResetEvent);
    window.addEventListener('popstate', handleResetEvent);
    return () => {
      window.removeEventListener('pageshow', handleResetEvent);
      window.removeEventListener('popstate', handleResetEvent);
      clearScheduledWork();
    };
  }, [resetBookFlip, clearScheduledWork]);

  // 步驟 3：僅當 usePathname() 確認目標頁真正掛載後，再緩衝 1–2 繪製幀（約 85ms）柔和淡出揭曉新頁面
  useEffect(() => {
    if (
      !canReleaseBookCurtain({
        phase,
        currentPathname: pathname,
        targetHref: activeVolume?.href,
      })
    ) {
      return;
    }

    let cancelled = false;
    const raf1 = window.requestAnimationFrame(() => {
      const raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        scheduleTimeout(() => {
          if (cancelled) return;
          setPhase('revealing');
          scheduleTimeout(() => {
            if (cancelled) return;
            resetBookFlip();
          }, BOOK_REVEAL_FADE_MS);
        }, BOOK_REVEAL_SETTLE_MS);
      });
      rafIdsRef.current.push(raf2);
    });
    rafIdsRef.current.push(raf1);

    return () => {
      cancelled = true;
    };
  }, [phase, pathname, activeVolume, scheduleTimeout, resetBookFlip]);

  const startBookFlip = useCallback(
    ({ volumeId, worldTheme: nextTheme, originRect: nextRect, event }: StartBookFlipOptions) => {
      const action = resolveBookNavigationAction({
        event,
        isFlipping: isFlippingRef.current,
        reducedMotion: prefersReducedMotion(),
      });

      if (action === 'native') {
        // Cmd/Ctrl+點擊、中鍵或右鍵另開新分頁：保留原生行為不阻擋
        return;
      }

      event.preventDefault();

      if (action === 'ignore') {
        return;
      }

      const spec = getBookVolumeSpec(volumeId, nextTheme);

      if (action === 'instant') {
        // prefers-reduced-motion: reduce ➔ 直接瞬切至目標頁面不播 3D 動畫
        router.push(spec.href);
        return;
      }

      clearScheduledWork();
      isFlippingRef.current = true;
      router.prefetch(spec.href);

      setViewport({
        width: window.innerWidth || 1440,
        height: window.innerHeight || 900,
      });
      setWorldTheme(nextTheme);
      setOriginRect(nextRect);
      setActiveVolume(spec);
      setHiddenCardId(volumeId);
      setPhase('lifting');

      // 步驟 1 結束（260ms）➔ 步驟 2：居中定格後 3D 翻頁並展開扉頁簾幕
      scheduleTimeout(() => {
        setPhase('opening');
      }, BOOK_LIFT_DURATION_MS);

      // 步驟 2 結束（720ms）➔ 滿版扉頁完全遮覆後，呼叫 router.push 執行路由切換
      scheduleTimeout(() => {
        setPhase('curtain');
        router.push(spec.href);
      }, BOOK_FLIP_NAVIGATE_DELAY_MS);

      // 防卡死安全保底（4000ms 強制解除）
      scheduleTimeout(() => {
        resetBookFlip();
      }, BOOK_FLIP_SAFETY_TIMEOUT_MS);
    },
    [router, clearScheduledWork, scheduleTimeout, resetBookFlip]
  );

  return (
    <BookFlipContext.Provider
      value={{
        hiddenCardId,
        isFlipping: phase !== 'idle',
        phase,
        startBookFlip,
        resetBookFlip,
      }}
    >
      {children}
      <BookFlipTransition
        volume={activeVolume}
        phase={phase}
        originRect={originRect}
        viewport={viewport}
        worldTheme={worldTheme}
      />
    </BookFlipContext.Provider>
  );
}
