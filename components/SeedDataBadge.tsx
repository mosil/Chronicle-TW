import React from 'react';

/** 標示目前畫面上的歷年統計為示範資料，避免讀者誤認為官方數字。 */
export default function SeedDataBadge({ label = '示範資料' }: { label?: string }) {
  return (
    <span
      data-testid="seed-data-badge"
      title="這些數字由程式產生，用來展示功能，不是環境部的統計結果。"
      className="inline-flex shrink-0 items-center rounded-md border border-[#B3833A] bg-[#FBF0D6] px-2 py-0.5 font-sans text-[0.8125rem] font-semibold whitespace-nowrap text-[#5C3A0C] castle:border-[#C9A66B]/70 castle:bg-[#2C2042] castle:text-[#F4D99B] xianxia:border-[#D8B872]/80 xianxia:bg-[#1A3342] xianxia:text-[#F7E3AA]"
    >
      {label}
    </span>
  );
}
