'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cleanBrowserUrlQuery,
  readUserPreferences,
  writeUserPreferences,
} from '@/lib/preferences';
import { isValidWorldThemeToken, resolveWorldTheme } from '@/lib/themes';
import type { WorldThemeId } from '@/lib/types';

export interface UseWorldThemeOptions {
  /**
   * 頁面掛載後若網址列帶有舊版 ?theme= 參數，是否自動於套用後整理回乾淨路徑。
   * 預設為 true（如首頁 /）；若該頁會一併解析其他分享參數（如 /power），可設為 false 交由主頁統一清理。
   */
  cleanLegacyQueryOnMount?: boolean;
}

/**
 * 全站共用的五世界觀主題 Hook（papercraft / castlevania / storybook / wuxia / xianxia）：
 * - 個人主題偏好一律儲存於 localStorage，絕不寫入網址列（維持乾淨路徑 /、/air、/power）
 * - 掛載時安全讀取 localStorage，避免 SSR Hydration 差異
 * - 向下相容舊版帶 ?theme=castlevania|ghost|storybook|wuxia|xianxia 之分享網址：套用並寫入偏好後隨即清理網址列
 */
export function useWorldTheme(options: UseWorldThemeOptions = {}) {
  const { cleanLegacyQueryOnMount = true } = options;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [worldTheme, setWorldTheme] = useState<WorldThemeId>('papercraft');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;

    const params = new URLSearchParams(window.location.search);
    const rawParam = params.get('theme');
    const hasLegacyThemeParam = isValidWorldThemeToken(rawParam);

    if (hasLegacyThemeParam) {
      const resolved = resolveWorldTheme(rawParam);
      writeUserPreferences({ theme: resolved });
      rafId = window.requestAnimationFrame(() => {
        setWorldTheme(resolved);
      });
      if (cleanLegacyQueryOnMount) {
        cleanBrowserUrlQuery(window);
      }
    } else {
      const prefs = readUserPreferences();
      if (prefs.theme !== 'papercraft') {
        rafId = window.requestAnimationFrame(() => {
          setWorldTheme(prefs.theme);
        });
      }
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [cleanLegacyQueryOnMount]);

  const handleChangeWorldTheme = useCallback((nextTheme: WorldThemeId) => {
    const rootEl = rootRef.current;
    if (rootEl) {
      rootEl.dataset.themeSwitching = 'true';
    }
    setWorldTheme(nextTheme);
    writeUserPreferences({ theme: nextTheme });

    if (typeof window !== 'undefined' && rootEl) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          delete rootEl.dataset.themeSwitching;
        });
      });
    }
  }, []);

  return {
    rootRef,
    worldTheme,
    isCastle: worldTheme === 'castlevania',
    isStorybook: worldTheme === 'storybook',
    isWuxia: worldTheme === 'wuxia',
    isXianxia: worldTheme === 'xianxia',
    handleChangeWorldTheme,
  };
}
