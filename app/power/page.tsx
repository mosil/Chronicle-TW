import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import PowerGridPreview from '@/components/PowerGridPreview';

const SITE_URL = 'https://chronicle.tw';
const PAGE_URL = `${SITE_URL}/power`;
const PAGE_TITLE = '島嶼電流 — 臺灣能源發電結構與轉型時間軸（預覽版）';
const PAGE_DESCRIPTION =
  '《島嶼編年史》VOL. 02 能源專冊預覽版：整理臺灣燃煤、燃氣、核能、風力、太陽能、水力與儲能發電結構比例，對照全臺 7 座主要火力電廠規模，並預告跨年度能源轉型拉簾與日夜鴨子曲線模組。';

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    '島嶼電流',
    '臺灣即時發電量',
    '臺灣能源結構',
    '燃煤發電占比',
    '燃氣發電',
    '再生能源',
    '太陽光電鴨子曲線',
    '火力發電廠',
    '能源轉型',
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
    images: [
      {
        url: '/og-power.png',
        width: 1200,
        height: 630,
        alt: '島嶼電流 — 臺灣能源電流地圖與發電結構視覺化封面',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${PAGE_TITLE} | 島嶼編年史`,
    description: PAGE_DESCRIPTION,
    images: ['/og-power.png'],
  },
};

const POWER_STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': `${PAGE_URL}#webpage`,
      name: '島嶼電流（Chronicle-TW VOL. 02 預覽版）',
      url: PAGE_URL,
      inLanguage: 'zh-Hant-TW',
      description: PAGE_DESCRIPTION,
      primaryImageOfPage: `${SITE_URL}/og-power.png`,
      isPartOf: {
        '@id': `${SITE_URL}/#website`,
      },
    },
    {
      '@type': 'Dataset',
      '@id': `${PAGE_URL}#dataset`,
      name: '臺灣電力發電結構比例與主要火力電廠概覽資料集',
      description:
        '彙整台灣電力公司公開各機組發電量分類占比（燃氣、燃煤、太陽能、風力、水力、儲能與核能）及全臺 7 座主要火力發電廠裝置容量與轉型進程。',
      url: PAGE_URL,
      inLanguage: 'zh-Hant-TW',
      license: 'https://data.gov.tw/license',
      isAccessibleForFree: true,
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

function PowerPreviewFallback() {
  return (
    <div className="walnut-desk-surface flex min-h-screen items-center justify-center px-6 text-[#FAF0DD]">
      <div className="text-center">
        <p className="font-serif text-xl font-bold text-[#F9EBD2]">島嶼電流</p>
        <p className="mt-2 text-sm text-[#D5C3AA]">正在載入臺灣能源發電結構與電廠總覽…</p>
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
      <Suspense fallback={<PowerPreviewFallback />}>
        <PowerGridPreview />
      </Suspense>
    </>
  );
}
