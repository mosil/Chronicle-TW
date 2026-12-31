import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import AirQualityAtlas from '@/components/AirQualityAtlas';

const SITE_URL = 'https://chronicle.tw';
const PAGE_URL = `${SITE_URL}/air`;
const PAGE_TITLE = '島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台';
const PAGE_DESCRIPTION =
  '結合多層立體書紙雕工藝美學與環境數據科學的臺灣 22 縣市空氣品質互動地圖，支援立體紙雕、惡靈古堡、童話繪本、水墨江湖與仙俠御劍五種世界觀主題，提供今日空氣手札、好空氣分數、加拿大 AQHI、雙時空拉簾比對、固定污染源監測摘要、火力電廠減煤對照、首長任期空品比較、歷年年度趨勢與環團事件編年史。';

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    '島嶼氣息',
    '臺灣空氣品質地圖',
    'PM2.5',
    'AQI',
    'AQHI',
    '好空氣分數',
    '等效吸菸支數',
    '火力電廠減煤',
    '中火用煤量',
    '立體紙雕地圖',
    '首長任期空品比較',
    '環團空污編年史',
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
        url: `${SITE_URL}/og-cover.jpg`,
        width: 1200,
        height: 630,
        alt: '島嶼氣息 — 復古木桌立體書紙雕臺灣空氣品質視覺化地圖封面',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${PAGE_TITLE} | 島嶼編年史`,
    description: PAGE_DESCRIPTION,
    images: [`${SITE_URL}/og-cover.jpg`],
  },
};

const AIR_STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': `${PAGE_URL}#webapp`,
      name: '島嶼氣息（Chronicle-TW VOL. 01）',
      alternateName: PAGE_TITLE,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'All',
      browserRequirements: 'Requires JavaScript and SVG support',
      inLanguage: 'zh-Hant-TW',
      url: PAGE_URL,
      image: `${SITE_URL}/og-cover.jpg`,
      description: PAGE_DESCRIPTION,
      license: 'https://opensource.org/licenses/MIT',
      isAccessibleForFree: true,
      author: {
        '@type': 'Organization',
        name: 'Chronicle-TW Contributors',
        url: 'https://github.com/mosil/Chronicle-TW',
      },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'TWD',
      },
    },
    {
      '@type': 'Dataset',
      '@id': `${PAGE_URL}#dataset`,
      name: '臺灣 22 縣市空氣品質多時空、歷年趨勢與主要火力電廠減煤對照資料集',
      description:
        '整合中華民國環境部空氣品質監測網（aqx_p_432 即時測站、歷年統計與 TEDS 13.0 排放清冊，另搭配即時固定污染源煙囪 aqx_p_187 與廢氣燃燒塔 aqx_p_493 監測摘要作為今日輔助佐證）、台灣電力公司各機組即時發電量與歷年用煤減排公開統計，以及公開查證之環團空污倡議編年史。',
      url: PAGE_URL,
      inLanguage: 'zh-Hant-TW',
      license: 'https://data.gov.tw/license',
      isAccessibleForFree: true,
      temporalCoverage: '2008/2026',
      spatialCoverage: {
        '@type': 'Place',
        name: '臺灣（22 縣市）',
      },
      creator: {
        '@type': 'Organization',
        name: 'Chronicle-TW Open Source Project',
        url: 'https://github.com/mosil/Chronicle-TW',
      },
      variableMeasured: [
        'AQI 空氣品質指標',
        'PM2.5 細懸浮微粒 (μg/m³)',
        'PM10 懸浮微粒 (μg/m³)',
        'O3 臭氧 (ppb)',
        'NO2 二氧化氮 (ppb)',
        'SO2 二氧化硫 (ppb)',
        'CO 一氧化碳 (ppm)',
        'AQHI 加拿大官方健康風險指標',
        '火力發電廠年度用煤量 (萬公噸)',
      ],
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
          name: '島嶼氣息',
          item: PAGE_URL,
        },
      ],
    },
  ],
};

const SAFE_AIR_JSON_LD = JSON.stringify(AIR_STRUCTURED_DATA).replace(/</g, '\\u003c');

function AtlasLoadingFallback() {
  return (
    <div className="walnut-desk-surface flex min-h-screen items-center justify-center px-6 text-[#FAF0DD]">
      <div className="text-center">
        <p className="font-serif text-xl font-bold text-[#F9EBD2]">島嶼氣息</p>
        <p className="mt-2 text-sm text-[#D5C3AA]">正在暖光木桌上展開臺灣立體書紙雕地圖與空品圖資…</p>
      </div>
    </div>
  );
}

export default function AirPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: SAFE_AIR_JSON_LD }}
      />
      <Suspense fallback={<AtlasLoadingFallback />}>
        <AirQualityAtlas />
      </Suspense>
    </>
  );
}
