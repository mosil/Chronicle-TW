'use client';

import React from 'react';

export interface VolumeSubTabItem<T extends string = string> {
  id: T;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  testId?: string;
}

interface VolumeSubTabsProps<T extends string> {
  ariaLabel: string;
  tabs: ReadonlyArray<VolumeSubTabItem<T>>;
  activeTab: T;
  onSelectTab: (id: T) => void;
  navTestId?: string;
  barTestId?: string;
  leftMeta?: React.ReactNode;
  rightMeta?: React.ReactNode;
}

/**
 * 專冊統一高對比凹槽托盤子分頁列（WCAG AA+）
 * - `/air`《島嶼氣息》與 `/power`《島嶼電流》共用同一元件，確保視覺與無障礙對比 100% 一致
 * - 嚴格採單一文字標籤，杜絕行動／桌面雙標籤重複顯示問題
 * - 嚴格套用 `overflow-y-hidden` 零垂直捲軸防呆
 */
export default function VolumeSubTabs<T extends string>({
  ariaLabel,
  tabs,
  activeTab,
  onSelectTab,
  navTestId,
  barTestId,
  leftMeta,
  rightMeta,
}: VolumeSubTabsProps<T>) {
  return (
    <div
      data-testid={barTestId}
      className="border-b border-[#4E3928]/85 bg-[#2A1E15]/95 castle:border-[#3A2D52] castle:bg-[#161124]/95 storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8]/95 wuxia:border-[#C5BBA8] wuxia:bg-[#EBE4D6]/96 xianxia:border-[#D8B872]/35 xianxia:bg-[#10212D]/96"
    >
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-3 py-2 sm:px-6">
        {leftMeta ? (
          <div className="hidden items-center gap-2 whitespace-nowrap shrink-0 lg:flex">
            {leftMeta}
          </div>
        ) : null}

        {/* 內凹質感托盤（Recessed Tray）＋ 高對比象牙厚卡紙／古堡亮金／童話森林綠／水墨硃砂／仙俠碧玉流金選中狀態 */}
        <div className="flex min-w-0 flex-1 justify-start sm:justify-center">
          <nav
            role="tablist"
            aria-label={ariaLabel}
            data-testid={navTestId}
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto overflow-y-hidden no-scrollbar rounded-xl border border-[#C6A770]/35 bg-[#1C140F]/90 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.48)] castle:border-[#B89962]/40 castle:bg-[#100C1A]/92 castle:shadow-[inset_0_2px_8px_rgba(0,0,0,0.68)] storybook:border-[#C9B9A6] storybook:bg-[#E7DEC9]/90 storybook:shadow-[inset_0_1px_4px_rgba(78,62,50,0.12)] wuxia:border-[#C5BBA8] wuxia:bg-[#E1D9C8]/92 wuxia:shadow-[inset_0_1px_3px_rgba(31,36,38,0.1)] xianxia:border-[#D8B872]/45 xianxia:bg-[#0B1721]/92 xianxia:shadow-[inset_0_2px_8px_rgba(0,0,0,0.62)]"
          >
            {tabs.map(({ id, label, icon: Icon, testId }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={testId}
                  onClick={() => onSelectTab(id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold whitespace-nowrap shrink-0 transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F2C66D] sm:px-4 sm:text-[0.9375rem] castle:focus-visible:outline-[#E5C17B] storybook:focus-visible:outline-[#4E6B58] wuxia:focus-visible:outline-[#B83B2E] xianxia:focus-visible:outline-[#F2C96B] ${
                    active
                      ? 'border-[#D4A75A]/90 bg-[#F7F0E2] text-[#2B1F16] shadow-[0_2px_8px_rgba(0,0,0,0.36)] castle:border-[#E8C984] castle:bg-[#F3E5C8] castle:text-[#1B122B] castle:shadow-[0_2px_10px_rgba(0,0,0,0.55)] storybook:border-[#4E6B58] storybook:bg-[#FAF5EB] storybook:text-[#2A4D38] storybook:shadow-[0_2px_8px_rgba(78,62,50,0.14)] wuxia:border-[#B83B2E] wuxia:bg-[#F7F3EA] wuxia:text-[#1F2426] wuxia:shadow-[0_2px_6px_rgba(31,36,38,0.12)] xianxia:border-[#F2C96B] xianxia:bg-[#1E4654] xianxia:text-[#EFF6F6] xianxia:shadow-[0_2px_10px_rgba(4,12,18,0.55)]'
                      : 'border-transparent bg-transparent text-[#E6DAC6] hover:bg-[#2F2218]/85 hover:text-[#FFFDF8] castle:text-[#E2D9EE] castle:hover:bg-[#241B38]/90 castle:hover:text-[#FFF7E6] storybook:text-[#5B483D] storybook:hover:bg-[#FAF5EB]/75 storybook:hover:text-[#3D2E25] wuxia:text-[#3A4347] wuxia:hover:bg-[#F7F3EA]/75 wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:bg-[#163040]/90 xianxia:hover:text-[#EFF6F6]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-[#8F6020] castle:text-[#5B3D1A] storybook:text-[#4E6B58] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]'
                        : 'text-[#DFC597] castle:text-[#D5B77B] storybook:text-[#7A5C48] wuxia:text-[#4D7A6E] xianxia:text-[#47B89B]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {rightMeta ? (
          <div className="hidden items-center gap-1.5 whitespace-nowrap shrink-0 xl:flex">
            {rightMeta}
          </div>
        ) : null}
      </div>
    </div>
  );
}
