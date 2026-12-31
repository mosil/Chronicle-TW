import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import PowerAtlas from '@/components/PowerAtlas';

const SITE_URL = 'https://chronicle.tw';
const PAGE_URL = `${SITE_URL}/power`;
const PAGE_TITLE = '島嶼電流 — 臺灣電力結構、日夜鴨子曲線與能源轉型立體圖譜';
const PAGE_DESCRIPTION =
  '《島嶼編年史》VOL. 02《島嶼電流》正式上線：支援五種世界觀主題，以離線立體紙雕地圖呈現全臺即時發電量、備轉容量燈號、24 小時日夜鴨子曲線、2014–2026 能源轉型雙時空拉簾、機組除役商轉編年史，以及 16 座直讀電廠歷史出力堆疊面積圖與容量因數分析。';

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    '島嶼電流',
    '臺灣即時發電量',
    '臺灣能源結構',
    '日夜鴨子曲線',
    '備轉容量率',
    '離岸風電',
    '太陽光電',
    '電力排碳係數',
    '能源轉型',
    '機組除役編年史',
    'Chronicle-TW',
  ],
  alternates: {
    canonical: PAGE_URL,
  },
  openGraph: {
    title: `${PAGE_TITLE} | 島嶼編年史`,
    description: PAGE_DESCRIPTION,
    url: PAGE_URL,
    siteName: '島嶼編年史（Chronicle-TW）',
    locale: 'zh_TW',
    type: 'website',
    // 固定用主網域的完整網址：相對路徑會套用環境變數的網域，填錯時分享圖就會破圖
    images: [
      {
        url: `${SITE_URL}/og-power.png`,
        width: 1376,
        height: 768,
        alt: '島嶼電流 — 臺灣電力結構與能源轉型立體紙雕圖譜封面',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${PAGE_TITLE} | 島嶼編年史`,
    description: PAGE_DESCRIPTION,
    images: [`${SITE_URL}/og-power.png`],
  },
};

const POWER_STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': `${PAGE_URL}#webapp`,
      name: '島嶼電流（Chronicle-TW VOL. 02）',
      alternateName: '臺灣電力結構與能源轉型立體圖譜',
      url: PAGE_URL,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web',
      inLanguage: 'zh-Hant-TW',
      isAccessibleForFree: true,
      description: PAGE_DESCRIPTION,
      image: `${SITE_URL}/og-power.png`,
      isPartOf: {
        '@id': `${SITE_URL}/#website`,
      },
      featureList: [
        '全臺即時發電量、備轉容量率燈號與 8 大能源別占比手札',
        '24 小時日夜鴨子曲線與動態立體紙雕風光水火電廠地圖',
        '2014–2026 能源轉型雙時空拉簾、堆疊面積圖與電力排碳係數曲線',
        '22 縣市再生能源裝置容量排行榜與機組除役／商轉編年史',
        '16 座台電直讀電廠歷史出力堆疊面積圖、容量因數統計與雙端縮圖區間分析',
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${PAGE_URL}#dataset`,
      name: '臺灣電力發電結構、日夜鴨子曲線與 2014–2026 能源轉型資料集',
      description:
        '參考台灣電力公司即時各機組發電量開放資料與經濟部能源署能源統計年報，彙整全臺 8 大能源別即時配比、24 小時鴨子曲線、22 縣市再生能源分布、電力排碳係數與機組除役／新商轉紀錄。',
      url: PAGE_URL,
      inLanguage: 'zh-Hant-TW',
      license: 'https://data.gov.tw/license',
      isAccessibleForFree: true,
      temporalCoverage: '2014/2026',
      spatialCoverage: {
        '@type': 'Place',
        name: '臺灣',
      },
      creator: {
        '@type': 'Organization',
        name: 'Chronicle-TW Open Source Project',
        url: 'https://github.com/mosil/Chronicle-TW',
      },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${PAGE_URL}#breadcrumb`,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '島嶼編年史',
          item: `${SITE_URL}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: '島嶼電流',
          item: PAGE_URL,
        },
      ],
    },
  ],
};

const SAFE_POWER_JSON_LD = JSON.stringify(POWER_STRUCTURED_DATA).replace(/</g, '\\u003c');

function PowerAtlasFallback() {
  return (
    <div className="walnut-desk-surface flex min-h-screen items-center justify-center px-6 text-[#FAF0DD]">
      <div className="text-center">
        <p className="font-serif text-xl font-bold text-[#F9EBD2]">島嶼電流</p>
        <p className="mt-2 text-sm text-[#D5C3AA]">正在載入臺灣電力結構與日夜鴨子曲線立體圖譜…</p>
      </div>
    </div>
  );
}

export default function PowerPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: SAFE_POWER_JSON_LD }}
      />
      <Suspense fallback={<PowerAtlasFallback />}>
        <PowerAtlas />
      </Suspense>
    </>
  );
}
