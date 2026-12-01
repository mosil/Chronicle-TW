'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { resolveWorldTheme, WORLD_THEME_STORAGE_KEY } from '@/lib/themes';
import type { WorldThemeId } from '@/lib/types';

/**
 * 全站共用的雙世界觀主題 Hook（papercraft ⇄ castlevania）：
 * - 優先讀取 URL ?theme= 參數
 * - 未指定時於掛載後安全退回 localStorage 偏好，避免 SSR Hydration 差異
 * - 切換主題時同步寫入 localStorage 與網址參數，保留既有其他 query string
 */
export function useWorldTheme() {
  const searchParams = useSearchParams();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const initialParam = searchParams?.get('theme');
  const hasExplicitParam =
    initialParam === 'papercraft' || initialParam === 'castlevania' || initialParam === 'ghost';

  const [worldTheme, setWorldTheme] = useState<WorldThemeId>(() =>
    hasExplicitParam ? resolveWorldTheme(initialParam) : 'papercraft'
  );

  useEffect(() => {
    if (hasExplicitParam || typeof window === 'undefined') return;
    let rafId = 0;
    try {
      const saved = window.localStorage.getItem(WORLD_THEME_STORAGE_KEY);
      if (saved === 'castlevania' || saved === 'papercraft') {
        const resolved = resolveWorldTheme(saved);
        rafId = window.requestAnimationFrame(() => {
          setWorldTheme(resolved);
        });
      }
    } catch {
      // 忽略私密視窗或 iframe 環境之儲存空間存取限制
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [hasExplicitParam]);

  const handleChangeWorldTheme = useCallback((nextTheme: WorldThemeId) => {
    const rootEl = rootRef.current;
    if (rootEl) {
      rootEl.dataset.themeSwitching = 'true';
    }
    setWorldTheme(nextTheme);

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(WORLD_THEME_STORAGE_KEY, nextTheme);
      } catch {
        // 忽略儲存空間存取限制
      }
      try {
        const url = new URL(window.location.href);
        if (nextTheme === 'castlevania') {
          url.searchParams.set('theme', 'castlevania');
        } else {
          url.searchParams.delete('theme');
        }
        const nextUrl = `${url.pathname}${url.search}`;
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // 忽略歷史紀錄更新異常
      }
      if (rootEl) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            delete rootEl.dataset.themeSwitching;
          });
        });
      }
    }
  }, []);

  return {
    rootRef,
    worldTheme,
    isCastle: worldTheme === 'castlevania',
    handleChangeWorldTheme,
  };
}
