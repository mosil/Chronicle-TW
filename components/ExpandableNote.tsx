'use client';

import React, { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface ExpandableNoteProps {
  /** 預設展開前顯示之 1 句精要摘要（選填） */
  summary?: React.ReactNode;
  /** 展開按鈕文字，預設「展開詳細說明」 */
  expandLabel?: string;
  /** 收合按鈕文字，預設「收合詳細說明」 */
  collapseLabel?: string;
  /** 收合區內之進階說明內容 */
  children: React.ReactNode;
  /** 外層容器補充樣式 */
  className?: string;
  /** 展開內容區塊樣式 */
  contentClassName?: string;
  /** 測試識別碼 */
  testId?: string;
  /** 是否預設展開（預設 false，落實低認知負荷漸進式揭露） */
  defaultOpen?: boolean;
}

/**
 * ADHD／閱讀障礙友善漸進式收合說明元件（Progressive Disclosure）：
 * 凡超過 2 行的專業解釋或聲明，預設只呈現 1 句核心重點，其餘收入可展開區塊。
 */
export default function ExpandableNote({
  summary,
  expandLabel = '展開詳細說明',
  collapseLabel = '收合詳細說明',
  children,
  className = '',
  contentClassName = '',
  testId,
  defaultOpen = false,
}: ExpandableNoteProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div className={`text-left ${className}`} data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        {summary ? (
          <div className="min-w-0 flex-1 text-[0.9375rem] leading-relaxed tracking-[0.02em] text-[#4F4336] castle:text-[#CFC6DE] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
            {summary}
          </div>
        ) : null}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          data-testid={testId ? `${testId}-toggle` : undefined}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D4C3A5] bg-[#FFFBF2] px-2.5 py-1 text-sm font-semibold text-[#6E481A] transition-colors hover:border-[#B88B44] hover:bg-[#F5EBD6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A264] castle:border-[#4D3F6B] castle:bg-[#211936] castle:text-[#E8C984] castle:hover:border-[#B89962] castle:hover:bg-[#2C2147] storybook:border-[#C9B9A6] storybook:bg-[#FAF5EB] storybook:text-[#355E47] storybook:hover:border-[#8FA996] storybook:hover:bg-[#EAF1EC] storybook:focus-visible:outline-[#4E6B58] wuxia:border-[#C5BBA8] wuxia:bg-[#F7F3EA] wuxia:text-[#2D574C] wuxia:hover:border-[#4D7A6E] wuxia:hover:bg-[#EBE5D6] wuxia:focus-visible:outline-[#B83B2E] xianxia:border-[#D8B872]/55 xianxia:bg-[#173040] xianxia:text-[#F2C96B] xianxia:hover:border-[#F2C96B] xianxia:hover:bg-[#1F3F52] xianxia:focus-visible:outline-[#F2C96B]"
        >
          <span>{open ? collapseLabel : expandLabel}</span>
          {open ? (
            <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>

      {open ? (
        <div
          id={panelId}
          data-testid={testId ? `${testId}-content` : undefined}
          className={`mt-2.5 rounded-lg border border-[#E2D4BC] bg-[#FBF6EB] p-3.5 text-left text-[0.9375rem] leading-relaxed tracking-[0.02em] text-[#3B3026] castle:border-[#3D3156] castle:bg-[#19132A] castle:text-[#DDD4EB] storybook:border-[#D9CCB7] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#122532] xianxia:text-[#E5F2F3] ${contentClassName}`}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
