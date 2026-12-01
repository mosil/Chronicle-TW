'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { BookOpen, Ghost, ScrollText, Wind, Zap } from 'lucide-react';
import type { WorldThemeId } from '@/lib/types';

export type ChronicleRouteId = 'home' | 'air' | 'power';

interface ChronicleHeaderProps {
  activeRoute: ChronicleRouteId;
  worldTheme: WorldThemeId;
  onChangeWorldTheme: (nextTheme: WorldThemeId) => void;
  rightSlot?: React.ReactNode;
}

const FAMILY_NAV_ITEMS: {
  id: ChronicleRouteId;
  href: string;
  label: string;
  icon: typeof BookOpen;
}[] = [
  { id: 'home', href: '/', label: '島嶼編年史', icon: BookOpen },
  { id: 'air', href: '/air', label: '島嶼氣息', icon: Wind },
  { id: 'power', href: '/power', label: '島嶼電流', icon: Zap },
];

export default function ChronicleHeader({
  activeRoute,
  worldTheme,
  onChangeWorldTheme,
  rightSlot,
}: ChronicleHeaderProps) {
  const isCastle = worldTheme === 'castlevania';
  const [iconStage, setIconStage] = useState<'primary' | 'fallback' | 'lucide'>('primary');

  const buildThemedHref = (baseHref: string) =>
    isCastle ? `${baseHref}?theme=castlevania` : baseHref;

  const iconSrc = iconStage === 'primary' ? '/chronicle-icon.png' : '/app-icon.jpg';

  return (
    <header
      data-testid="chronicle-family-header"
      className="sticky top-0 z-40 border-b border-[#533D2B] bg-[#231912] shadow-[0_6px_22px_rgba(8,4,2,0.5)] castle:border-[#5D4937] castle:bg-[#110D1B] castle:shadow-[0_6px_26px_rgba(0,0,0,0.75)]"
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1.5 sm:px-6 lg:flex-nowrap lg:gap-4 xl:gap-6 lg:py-0">
        {/* 左側品牌區：主品牌縮圖 (/chronicle-icon.png -> /app-icon.jpg) + 島嶼編年史 */}
        <Link
          href={buildThemedHref('/')}
          data-testid="family-brand-link"
          className="inline-flex items-center gap-2 py-1.5 font-serif text-lg font-bold tracking-wide text-[#F9EBD2] whitespace-nowrap shrink-0 lg:py-2.5 castle:text-[#F5E6C8]"
        >
          {iconStage !== 'lucide' ? (
            <span className="relative inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 overflow-hidden rounded-lg border border-[#E2B765]/75 bg-[#2A1D14] shadow-[0_2px_6px_rgba(0,0,0,0.42)] castle:border-[#C9A66B]/80 castle:bg-[#1B152A]">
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
          ) : (
            <BookOpen className="h-5 w-5 text-[#E6B85C]" aria-hidden="true" />
          )}
          <span>島嶼編年史</span>
        </Link>

        {/* 中央家族主入口：島嶼編年史 (/)、島嶼氣息 (/air)、島嶼電流 (/power)，嚴禁直向捲軸 */}
        <nav
          aria-label="島嶼編年史系列導覽"
          data-testid="family-header-nav"
          className="order-3 flex w-full items-center justify-center gap-4 overflow-x-auto overflow-y-hidden no-scrollbar border-t border-[#4B3727]/65 px-1 text-sm font-medium sm:gap-6 lg:order-none lg:w-auto lg:flex-1 lg:border-t-0 lg:px-1.5 lg:gap-6 xl:gap-8 castle:border-[#392C4F]"
        >
          {FAMILY_NAV_ITEMS.map(({ id, href, label, icon: Icon }) => {
            const active = activeRoute === id;
            return (
              <Link
                key={id}
                href={buildThemedHref(href)}
                aria-current={active ? 'page' : undefined}
                data-testid={`family-nav-${id}`}
                className={`relative inline-flex items-center gap-1.5 py-2.5 whitespace-nowrap shrink-0 transition-colors lg:py-3.5 ${
                  active
                    ? 'font-bold text-[#FBE6BA] castle:text-[#F5E1B0]'
                    : 'text-[#C6B39A] hover:text-[#F9EBD2] castle:text-[#B5A7CC] castle:hover:text-[#F3E9D8]'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active
                      ? 'text-[#F5C76B] castle:text-[#E5C17B]'
                      : 'text-[#A69177] castle:text-[#8E7FA8]'
                  }`}
                  aria-hidden="true"
                />
                <span>{label}</span>
                {active ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-[#C5923F] via-[#FCE19C] to-[#C5923F] castle:from-[#9E7E4E] castle:via-[#F2DFAF] castle:to-[#9E7E4E]"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* 右側雙世界觀切換鈕 + 選配專頁按鈕 */}
        <div className="flex items-center gap-2 shrink-0 py-1 lg:py-2">
          <div
            data-testid="world-theme-switcher"
            role="group"
            aria-label="切換世界觀主題"
            className="inline-flex items-center rounded-lg border border-[#5E4632] bg-[#1A120C] p-0.5 castle:border-[#5D4C7A] castle:bg-[#191326]"
          >
            <button
              type="button"
              onClick={() => onChangeWorldTheme('papercraft')}
              aria-pressed={!isCastle}
              data-testid="theme-btn-papercraft"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                !isCastle
                  ? 'border-transparent bg-gradient-to-b from-[#E7BC66] to-[#B88332] text-[#24160B] shadow-xs'
                  : 'border-transparent text-[#B5A7CC] hover:text-[#F5E6C8]'
              }`}
            >
              <ScrollText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>暖光紙雕</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeWorldTheme('castlevania')}
              aria-pressed={isCastle}
              data-testid="theme-btn-castlevania"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isCastle
                  ? 'border-[#C9A66B]/80 bg-[#3A2857] text-[#F6E2B3] shadow-xs'
                  : 'border-transparent text-[#C6B39A] hover:text-[#F9EBD2]'
              }`}
            >
              <Ghost className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>惡靈風</span>
            </button>
          </div>

          {rightSlot}
        </div>
      </div>
    </header>
  );
}
