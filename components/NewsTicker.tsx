'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquareText, Pause, Play, X } from 'lucide-react';
import { readUserPreferences, WORLD_THEME_CHANGE_EVENT } from '@/lib/preferences';
import {
  formatTickerDate,
  parseTickerPayload,
  selectTickerItems,
  shuffleTickerItems,
  TICKER_DATA_URL,
  TICKER_HIDDEN_STORAGE_KEY,
  TICKER_ITEM_DURATION_MS,
  TICKER_REFRESH_MS,
  type TickerItem,
} from '@/lib/ticker';
import type { WorldThemeId } from '@/lib/types';

const BAR_CLASS =
  'border-t border-[#C79A4B]/60 bg-[#2A1D13] text-[#FBEBCB] castle:border-[#B89962]/65 castle:bg-[#171126] castle:text-[#F0E8D8] storybook:border-[#C9B9A6] storybook:bg-[#FDF5E4] storybook:text-[#3D2E25] wuxia:border-[#2A3033]/60 wuxia:bg-[#F3EEE3] wuxia:text-[#1F2426] xianxia:border-[#D8B872]/60 xianxia:bg-[#0F2230] xianxia:text-[#EFF6F6]';
const MUTED_CLASS =
  'text-[#E2C796] castle:text-[#D2C7E0] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]';
const BUTTON_CLASS =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-current/10 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current';

function readHidden(): boolean {
  try {
    return window.localStorage.getItem(TICKER_HIDDEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHidden(hidden: boolean): void {
  try {
    if (hidden) window.localStorage.setItem(TICKER_HIDDEN_STORAGE_KEY, '1');
    else window.localStorage.removeItem(TICKER_HIDDEN_STORAGE_KEY);
  } catch {
    // 無痕視窗無法儲存時，只在這次瀏覽生效
  }
}

/** 固定在畫面底部的短訊列：一次一則、隨機輪播，可暫停或關閉。 */
export default function NewsTicker() {
  const [items, setItems] = useState<TickerItem[]>([]);
  const [index, setIndex] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [paused, setPaused] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [worldTheme, setWorldTheme] = useState<WorldThemeId>('papercraft');
  const currentIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const syncTheme = () => setWorldTheme(readUserPreferences().theme);
    const rafId = window.requestAnimationFrame(() => {
      syncTheme();
      setHidden(readHidden());
    });
    window.addEventListener(WORLD_THEME_CHANGE_EVENT, syncTheme);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener(WORLD_THEME_CHANGE_EVENT, syncTheme);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(TICKER_DATA_URL, { cache: 'no-store' });
        if (!res.ok) return;
        const next = selectTickerItems(parseTickerPayload(await res.json()), Date.now());
        if (cancelled) return;
        setItems(shuffleTickerItems(next, Math.random, currentIdRef.current));
        setIndex(0);
      } catch {
        // 讀取失敗時保留現有短訊；首次就失敗則不顯示
      }
    };
    void load();
    const timer = window.setInterval(load, TICKER_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const current = items[index];
  const stopped = paused || engaged || hidden;

  useEffect(() => {
    currentIdRef.current = current?.id;
  }, [current?.id]);

  useEffect(() => {
    if (stopped || items.length < 2) return;
    const timer = window.setTimeout(() => {
      if (index + 1 < items.length) {
        setIndex(index + 1);
      } else {
        setItems(shuffleTickerItems(items, Math.random, items[index]?.id));
        setIndex(0);
      }
    }, TICKER_ITEM_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [index, items, stopped]);

  const toggleHidden = useCallback((next: boolean) => {
    setHidden(next);
    setEngaged(false);
    writeHidden(next);
  }, []);

  if (!current) return null;

  if (hidden) {
    return (
      <div data-world-theme={worldTheme}>
        <button
          type="button"
          onClick={() => toggleHidden(false)}
          className={`fixed bottom-3 right-3 z-30 inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold shadow-md ${BAR_CLASS}`}
        >
          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
          顯示短訊
        </button>
      </div>
    );
  }

  const meta = [current.sourceName, formatTickerDate(current.date)].filter(Boolean).join('・');
  const body = (
    <>
      <span className="line-clamp-2 text-[0.9375rem] leading-snug sm:line-clamp-1">{current.text}</span>
      <span className={`block shrink-0 text-[0.8125rem] leading-snug ${MUTED_CLASS}`}>{meta}</span>
    </>
  );
  const bodyClass =
    'news-ticker-item flex min-w-0 flex-1 flex-col justify-center py-1.5 text-left sm:flex-row sm:items-center sm:justify-start sm:gap-3';

  return (
    <div data-world-theme={worldTheme}>
      {/* 預留與短訊列等高的空間，避免蓋住頁尾 */}
      <div className="h-[5rem] sm:h-12" aria-hidden="true" />
      <section
        aria-label="島嶼短訊"
        data-testid="news-ticker"
        className={`fixed inset-x-0 bottom-0 z-30 h-[5rem] sm:h-12 ${BAR_CLASS}`}
        onMouseEnter={() => setEngaged(true)}
        onMouseLeave={() => setEngaged(false)}
        onFocus={() => setEngaged(true)}
        onBlur={() => setEngaged(false)}
      >
        <div className="mx-auto flex h-full max-w-[1440px] items-center gap-2 overflow-hidden pl-4 pr-1 sm:gap-4 sm:px-6">
          <span className={`hidden shrink-0 items-center gap-1.5 text-sm font-bold sm:inline-flex ${MUTED_CLASS}`}>
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            島嶼短訊
          </span>
          {current.sourceUrl ? (
            <a
              key={current.id}
              href={current.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${bodyClass} hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current`}
            >
              {body}
            </a>
          ) : (
            <p key={current.id} className={bodyClass}>
              {body}
            </p>
          )}
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              className={BUTTON_CLASS}
              onClick={() => setPaused((prev) => !prev)}
              aria-label={paused ? '繼續輪播短訊' : '暫停輪播短訊'}
            >
              {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
            </button>
            <button
              type="button"
              className={BUTTON_CLASS}
              onClick={() => toggleHidden(true)}
              aria-label="關閉短訊列"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
