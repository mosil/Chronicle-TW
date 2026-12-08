'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  BookOpen,
  Check,
  ChevronDown,
  Ghost,
  Library,
  ScrollText,
  Sparkles,
  Type,
  Wind,
  Zap,
} from 'lucide-react';
import { useFontScale } from '@/hooks/useFontScale';
import { FONT_SCALE_OPTIONS } from '@/lib/preferences';
import type { WorldThemeId } from '@/lib/types';

export type ChronicleRouteId = 'home' | 'air' | 'power';

export interface ChronicleVolumeItem {
  id: Exclude<ChronicleRouteId, 'home'>;
  volumeCode: string;
  title: string;
  subtitle: string;
  href: string;
  icon: typeof Wind;
}

/**
 * 未來新增 VOL. 03、VOL. 04 等專冊時，只需在此陣列新增一筆設定即可自動納入全站書目下拉切換器
 */
export const CHRONICLE_VOLUMES: ChronicleVolumeItem[] = [
  {
    id: 'air',
    volumeCode: 'VOL. 01',
    title: '島嶼氣息',
    subtitle: '好空氣分數、雙時空拉簾與電廠減煤對照',
    href: '/air',
    icon: Wind,
  },
  {
    id: 'power',
    volumeCode: 'VOL. 02',
    title: '島嶼電流',
    subtitle: '即時備轉燈號、鴨子曲線與 13 年轉型',
    href: '/power',
    icon: Zap,
  },
];

const THEME_OPTIONS: ReadonlyArray<{
  id: WorldThemeId;
  label: string;
  icon: typeof ScrollText;
}> = [
  { id: 'papercraft', label: '立體紙雕', icon: ScrollText },
  { id: 'castlevania', label: '惡靈古堡', icon: Ghost },
  { id: 'storybook', label: '童話繪本', icon: Sparkles },
];

interface ChronicleHeaderProps {
  activeRoute: ChronicleRouteId;
  worldTheme: WorldThemeId;
  onChangeWorldTheme: (nextTheme: WorldThemeId) => void;
  rightSlot?: React.ReactNode;
}

export default function ChronicleHeader({
  activeRoute,
  worldTheme,
  onChangeWorldTheme,
  rightSlot,
}: ChronicleHeaderProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const { fontScale, setFontScale, cycleFontScale } = useFontScale();
  const activeFontOption =
    FONT_SCALE_OPTIONS.find((opt) => opt.id === fontScale) ?? FONT_SCALE_OPTIONS[0];
  const [iconStage, setIconStage] = useState<'primary' | 'fallback' | 'lucide'>('primary');
  const [menuOpen, setMenuOpen] = useState(false);

  const switcherRef = useRef<HTMLDivElement | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuListRef = useRef<HTMLDivElement | null>(null);

  const activeVolume = CHRONICLE_VOLUMES.find((v) => v.id === activeRoute) ?? null;
  const ActiveVolumeIcon = activeVolume ? activeVolume.icon : Library;

  const iconSrc = iconStage === 'primary' ? '/chronicle-icon.png' : '/app-icon.jpg';

  // 點擊外部或按下 Escape 關閉書目下拉選單
  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (switcherRef.current && target && !switcherRef.current.contains(target)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        triggerBtnRef.current?.focus();
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const items = menuListRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
        if (!items || items.length === 0) return;
        event.preventDefault();
        const activeIdx = Array.from(items).findIndex((el) => el === document.activeElement);
        const nextIdx =
          event.key === 'ArrowDown'
            ? (activeIdx + 1) % items.length
            : (activeIdx - 1 + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header
      data-testid="chronicle-family-header"
      className="sticky top-0 z-40 border-b border-[#533D2B] bg-[#231912] shadow-[0_6px_22px_rgba(8,4,2,0.5)] castle:border-[#5D4937] castle:bg-[#110D1B] castle:shadow-[0_6px_26px_rgba(0,0,0,0.75)] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB]/96 storybook:shadow-[0_4px_18px_rgba(78,62,50,0.12)] storybook:backdrop-blur-xs"
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 sm:px-6 lg:flex-nowrap lg:py-2.5">
        {/* 左側麵包屑導覽：[品牌縮圖] 島嶼編年史 / [書目下拉切換器] */}
        <nav
          aria-label="島嶼編年史書目麵包屑"
          data-testid="family-header-nav"
          className="flex min-w-0 items-center gap-1.5 sm:gap-2.5"
        >
          <Link
            href="/"
            data-testid="family-brand-link"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg py-1 font-serif text-base font-bold tracking-wide text-[#F9EBD2] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B85B] whitespace-nowrap shrink-0 sm:text-lg castle:text-[#F6E8CC] castle:hover:text-white castle:focus-visible:outline-[#E5C17B] storybook:text-[#3D2E25] storybook:hover:text-[#1F1611] storybook:focus-visible:outline-[#4E6B58]"
          >
            {iconStage !== 'lucide' ? (
              <span className="relative inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 overflow-hidden rounded-lg border border-[#E2B765]/75 bg-[#2A1D14] shadow-[0_2px_6px_rgba(0,0,0,0.42)] castle:border-[#C9A66B]/80 castle:bg-[#1B152A] storybook:border-[#FDF9F0] storybook:bg-[#DCE8EE] storybook:ring-1 storybook:ring-[#7A5C48]/35 storybook:shadow-[0_2px_6px_rgba(78,62,50,0.16)]">
                <Image
                  src={iconSrc}
                  alt="島嶼編年史品牌圖示"
                  width={32}
                  height={32}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setIconStage((prev) => (prev === 'primary' ? 'fallback' : 'lucide'))
                  }
                  className="h-full w-full object-cover"
                  data-testid="header-brand-icon"
                />
              </span>
            ) : isCastle ? (
              <Ghost className="h-5 w-5 text-[#D8B878]" aria-hidden="true" />
            ) : isStorybook ? (
              <Sparkles className="h-5 w-5 text-[#E06B53]" aria-hidden="true" />
            ) : (
              <BookOpen className="h-5 w-5 text-[#E6B85C]" aria-hidden="true" />
            )}
            <span>島嶼編年史</span>
          </Link>

          <span
            aria-hidden="true"
            className="select-none font-mono text-sm font-light text-[#8D745B] castle:text-[#665682] storybook:text-[#9A8575]"
          >
            /
          </span>

          {/* 書目下拉切換器（Volume Switcher） */}
          <div ref={switcherRef} className="relative min-w-0">
            <button
              ref={triggerBtnRef}
              type="button"
              id="volume-switcher-button"
              data-testid="volume-switcher-trigger"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-controls="volume-switcher-menu"
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B85B] whitespace-nowrap sm:px-3 castle:focus-visible:outline-[#E5C17B] storybook:focus-visible:outline-[#4E6B58] ${
                menuOpen
                  ? 'border-[#E6BC6A] bg-[#3B2A1C] text-[#FFFDF8] shadow-[0_2px_10px_rgba(0,0,0,0.38)] castle:border-[#E5C17B] castle:bg-[#2E2048] castle:text-[#FFF7E6] storybook:border-[#4E6B58] storybook:bg-[#E7F1E9] storybook:text-[#2A4D38] storybook:shadow-[0_2px_8px_rgba(78,62,50,0.14)]'
                  : 'border-[#6E533B]/85 bg-[#312217] text-[#F9EBD2] hover:border-[#D4A75A] hover:bg-[#3C2B1D] hover:text-white castle:border-[#5D4C7A] castle:bg-[#1E1730] castle:text-[#F5E6C8] castle:hover:border-[#C9A66B] castle:hover:bg-[#291F40] storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8] storybook:text-[#3D2E25] storybook:hover:border-[#7A5C48] storybook:hover:bg-[#ECE1CC]'
              }`}
            >
              <ActiveVolumeIcon
                className="h-4 w-4 shrink-0 text-[#F2C66D] castle:text-[#E5C17B] storybook:text-[#4E6B58]"
                aria-hidden="true"
              />
              {activeVolume ? (
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span className="hidden font-mono text-[0.8125rem] font-semibold tracking-wider text-[#E6BC6A] sm:inline castle:text-[#D8B878] storybook:text-[#7A5C48]">
                    {activeVolume.volumeCode}
                  </span>
                  <span className="truncate">{activeVolume.title}</span>
                </span>
              ) : (
                <span>系列目錄</span>
              )}
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#DEC397] transition-transform duration-150 castle:text-[#D1C2E6] storybook:text-[#635044] ${
                  menuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {/* 浮起式書冊目錄彈出選單（暖光厚卡紙 / 惡靈風黑曜石 / 童話繪本奶油水粉紙） */}
            {menuOpen ? (
              <div
                ref={menuListRef}
                id="volume-switcher-menu"
                role="menu"
                aria-labelledby="volume-switcher-button"
                data-testid="volume-switcher-menu"
                className="absolute left-0 top-full z-50 mt-2 w-[300px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-[#C6A770] bg-[#FBF5E8] text-[#2B1F16] shadow-[0_18px_42px_rgba(12,7,3,0.52)] sm:w-[340px] castle:border-[#B89962] castle:bg-[#181226] castle:text-[#F0E8D8] castle:shadow-[0_20px_48px_rgba(0,0,0,0.78)] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] storybook:shadow-[0_14px_34px_rgba(78,62,50,0.18)]"
              >
                <div className="border-b border-[#DFCEB2] bg-[#F3E9D4] px-3.5 py-2 castle:border-[#392D52] castle:bg-[#120D1E] storybook:border-[#DFD2BE] storybook:bg-[#F2E9D8]">
                  <p className="text-[0.8125rem] font-bold tracking-wider text-[#73573A] castle:text-[#D8B878] storybook:text-[#635044]">
                    《島嶼編年史》專冊目錄
                  </p>
                </div>

                <div className="p-1.5 space-y-1">
                  {CHRONICLE_VOLUMES.map((vol) => {
                    const VolIcon = vol.icon;
                    const isCurrent = activeRoute === vol.id;
                    return (
                      <Link
                        key={vol.id}
                        href={vol.href}
                        role="menuitem"
                        aria-current={isCurrent ? 'page' : undefined}
                        data-testid={`volume-menu-item-${vol.id}`}
                        onClick={() => setMenuOpen(false)}
                        className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#A67428] castle:focus-visible:outline-[#E5C17B] storybook:focus-visible:outline-[#4E6B58] ${
                          isCurrent
                            ? 'border-[#C69B4D] bg-[#EFE3CA] text-[#24180F] castle:border-[#C9A66B] castle:bg-[#2C1F45] castle:text-[#FFF7E6] storybook:border-[#6F8E78] storybook:bg-[#E7F1E9] storybook:text-[#2A4D38]'
                            : 'border-transparent text-[#35261A] hover:bg-[#F3EADB] castle:text-[#E6DCF3] castle:hover:bg-[#231A38] storybook:text-[#3D2E25] storybook:hover:bg-[#F2E9D8]'
                        }`}
                      >
                        <span
                          className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                            isCurrent
                              ? 'border-[#B88435] bg-[#2D1F14] text-[#F7CA6E] castle:border-[#E5C17B] castle:bg-[#3F2C63] castle:text-[#FFE3A3] storybook:border-[#FDF9F0] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0]'
                              : 'border-[#D7C5A5] bg-[#FFFBF2] text-[#7A5934] castle:border-[#493B66] castle:bg-[#1E1730] castle:text-[#D8B878] storybook:border-[#D5C7B4] storybook:bg-[#FDF9F0] storybook:text-[#6F8E78]'
                          }`}
                        >
                          <VolIcon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1 text-left">
                          <span className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-serif text-[0.9375rem] font-bold">
                              <span className="font-mono text-[0.8125rem] font-semibold text-[#8A6434] castle:text-[#E5C17B] storybook:text-[#7A5C48]">
                                {vol.volumeCode}
                              </span>
                              <span>{vol.title}</span>
                            </span>
                            {isCurrent ? (
                              <span className="inline-flex items-center gap-1 text-[0.8125rem] font-bold text-[#7C531D] castle:text-[#F5D68E] storybook:text-[#3A5A46]">
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>閱讀中</span>
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-[0.8125rem] leading-snug text-[#5B4938] castle:text-[#C5B8DC] storybook:text-[#635044]">
                            {vol.subtitle}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>

                <div className="border-t border-[#DFCEB2] bg-[#F5ECDB] p-1.5 castle:border-[#392D52] castle:bg-[#130E20] storybook:border-[#DFD2BE] storybook:bg-[#F2E9D8]">
                  <Link
                    href="/"
                    role="menuitem"
                    aria-current={activeRoute === 'home' ? 'page' : undefined}
                    data-testid="volume-menu-item-home"
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#A67428] castle:focus-visible:outline-[#E5C17B] storybook:focus-visible:outline-[#4E6B58] ${
                      activeRoute === 'home'
                        ? 'bg-[#E9DAC0] text-[#24180F] castle:bg-[#2C1F45] castle:text-[#FFF7E6] storybook:bg-[#E7F1E9] storybook:text-[#2A4D38]'
                        : 'text-[#4B3624] hover:bg-[#EDE0C8] hover:text-[#1F150D] castle:text-[#DCD1EE] castle:hover:bg-[#221A36] castle:hover:text-white storybook:text-[#3D2E25] storybook:hover:bg-[#E9DEC9]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <BookOpen
                        className="h-4 w-4 text-[#8A6434] castle:text-[#E5C17B] storybook:text-[#4E6B58]"
                        aria-hidden="true"
                      />
                      <span>返回《島嶼編年史》總書架</span>
                    </span>
                    {activeRoute === 'home' ? (
                      <Check
                        className="h-4 w-4 text-[#7C531D] castle:text-[#F5D68E] storybook:text-[#3A5A46]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
        </nav>

        {/* 右側長者友善字級切換鈕 + 三世界觀切換器 + 選配專頁按鈕 */}
        <div className="flex max-w-full flex-wrap items-center gap-1.5 sm:gap-2 lg:flex-nowrap lg:shrink-0">
          {/* 字級切換：寬螢幕顯示三段（標準 / 大字 / 特大），窄螢幕顯示精巧循環鈕 */}
          <div
            data-testid="font-scale-switcher"
            role="group"
            aria-label="調整全站字級大小"
            className="inline-flex items-center rounded-xl border border-[#5E4632] bg-[#1A120C] p-0.5 castle:border-[#5D4C7A] castle:bg-[#191326] storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8]"
          >
            <button
              type="button"
              onClick={cycleFontScale}
              data-testid="font-scale-cycle-btn"
              aria-label={`目前字級：${activeFontOption.label}，點擊切換字級`}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 py-1 text-[0.8125rem] font-semibold text-[#F9EBD2] transition-colors hover:bg-[#312217] whitespace-nowrap shrink-0 xl:hidden castle:text-[#F6E2B3] castle:hover:bg-[#2B1F44] storybook:text-[#3D2E25] storybook:hover:bg-[#E6DAC4]"
            >
              <Type
                className="h-3.5 w-3.5 shrink-0 text-[#E6BC6A] castle:text-[#D8B878] storybook:text-[#4E6B58]"
                aria-hidden="true"
              />
              <span>{activeFontOption.label}</span>
            </button>
            <div className="hidden items-center xl:inline-flex">
              {FONT_SCALE_OPTIONS.map((opt) => {
                const isSelected = fontScale === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFontScale(opt.id)}
                    aria-pressed={isSelected}
                    data-testid={`font-scale-btn-${opt.id}`}
                    className={`min-h-[38px] rounded-lg border px-2 py-1 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? isCastle
                          ? 'border-[#C9A66B]/80 bg-[#3A2857] text-[#F6E2B3] shadow-xs'
                          : isStorybook
                            ? 'border-[#4E6B58] bg-[#4E6B58] text-[#FDF9F0] shadow-xs'
                            : 'border-transparent bg-gradient-to-b from-[#E7BC66] to-[#B88332] text-[#24160B] shadow-xs'
                        : isCastle
                          ? 'border-transparent text-[#C7B9DD] hover:text-[#FFF7E6]'
                          : isStorybook
                            ? 'border-transparent text-[#635044] hover:bg-[#E7DCC7] hover:text-[#3D2E25]'
                            : 'border-transparent text-[#D9C7AE] hover:text-[#FFFDF8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 三世界觀切換器（立體紙雕 / 惡靈古堡 / 童話繪本） */}
          <div
            data-testid="world-theme-switcher"
            role="radiogroup"
            aria-label="切換世界觀主題"
            className="inline-flex items-center rounded-xl border border-[#5E4632] bg-[#1A120C] p-0.5 castle:border-[#5D4C7A] castle:bg-[#191326] storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8]"
          >
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = worldTheme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-testid={`theme-btn-${option.id}`}
                  onClick={() => onChangeWorldTheme(option.id)}
                  className={`inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1 rounded-lg border px-2 py-1 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E5B85B] storybook:focus-visible:outline-[#4E6B58] ${
                    isSelected
                      ? option.id === 'castlevania'
                        ? 'border-[#C9A66B]/80 bg-[#3A2857] text-[#F6E2B3] shadow-xs'
                        : option.id === 'storybook'
                          ? 'border-[#FDF9F0] bg-[#E06B53] text-[#FDF9F0] shadow-[0_2px_6px_rgba(224,107,83,0.32)]'
                          : 'border-transparent bg-gradient-to-b from-[#E7BC66] to-[#B88332] text-[#24160B] shadow-xs'
                      : isCastle
                        ? 'border-transparent text-[#C7B9DD] hover:text-[#FFF7E6]'
                        : isStorybook
                          ? 'border-transparent text-[#5B483D] hover:bg-[#E7DCC7] hover:text-[#3D2E25]'
                          : 'border-transparent text-[#D9C7AE] hover:text-[#FFFDF8]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          {rightSlot}
        </div>
      </div>
    </header>
  );
}
