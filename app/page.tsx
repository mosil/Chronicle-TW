import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import ChronicleHomeHub from '@/components/ChronicleHomeHub';

const SITE_URL = 'https://chronicle.tw';

export const metadata: Metadata = {
  title: {
    absolute: '島嶼編年史（Chronicle-TW）— 臺灣公共數據立體書視覺化系列',
  },
  description:
    '以立體書紙雕美學與立體紙雕、惡靈古堡、童話繪本、水墨江湖、仙俠御劍五種世界觀，記錄臺灣空氣品質（VOL. 01《島嶼氣息》）與能源電力結構（VOL. 02《島嶼電流》）的開源互動圖誌平台。',
  alternates: {
    canonical: `${SITE_URL}/`,
  },
  openGraph: {
    title: '島嶼編年史（Chronicle-TW）— 臺灣公共數據立體書視覺化系列',
    description:
      '打開胡桃木桌上的臺灣立體書：探索《島嶼氣息》22 縣市空品與減煤編年史，以及《島嶼電流》即時發電結構、能源轉型與電廠歷史出力分析。',
    url: `${SITE_URL}/`,
    siteName: '島嶼編年史（Chronicle-TW）',
    locale: 'zh_TW',
    type: 'website',
    // 固定用主網域的完整網址：相對路徑會套用環境變數的網域，填錯時分享圖就會破圖
    images: [
      {
        url: `${SITE_URL}/og-chronicle.png`,
        width: 1376,
        height: 768,
        alt: '島嶼編年史 — 攤開的立體書臺灣視覺化系列入口封面',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '島嶼編年史（Chronicle-TW）— 臺灣公共數據立體書視覺化系列',
    description:
      '開源臺灣公共數據立體書圖誌（五種世界觀）：VOL. 01《島嶼氣息》與 VOL. 02《島嶼電流》。',
    images: [`${SITE_URL}/og-chronicle.png`],
  },
};

const HOME_STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: '島嶼編年史（Chronicle-TW）',
      alternateName: 'Chronicle-TW 臺灣公共數據立體書視覺化系列',
      url: `${SITE_URL}/`,
      inLanguage: 'zh-Hant-TW',
      description:
        '以立體書紙雕工藝美學與客觀公開數據，記錄臺灣空氣品質、能源電力結構與環境治理演變的開源互動圖誌平台。',
      publisher: {
        '@type': 'Organization',
        name: 'Chronicle-TW Contributors',
        url: 'https://github.com/mosil/Chronicle-TW',
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/chronicle-icon.png`,
        },
      },
    },
    {
      '@type': 'CollectionPage',
      '@id': `${SITE_URL}/#collection`,
      name: '島嶼編年史書冊總覽',
      url: `${SITE_URL}/`,
      isPartOf: { '@id': `${SITE_URL}/#website` },
      inLanguage: 'zh-Hant-TW',
      primaryImageOfPage: `${SITE_URL}/og-chronicle.png`,
      hasPart: [
        {
          '@type': 'WebApplication',
          '@id': `${SITE_URL}/air#webapp`,
          name: 'VOL. 01 島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台',
          url: `${SITE_URL}/air`,
          image: `${SITE_URL}/og-cover.jpg`,
        },
        {
          '@type': 'WebApplication',
          '@id': `${SITE_URL}/power#webapp`,
          name: 'VOL. 02 島嶼電流 — 臺灣電力結構、日夜鴨子曲線與能源轉型立體圖譜',
          url: `${SITE_URL}/power`,
          image: `${SITE_URL}/og-power.png`,
        },
      ],
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${SITE_URL}/#breadcrumb`,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '島嶼編年史',
          item: `${SITE_URL}/`,
        },
      ],
    },
  ],
};

const SAFE_HOME_JSON_LD = JSON.stringify(HOME_STRUCTURED_DATA).replace(/</g, '\\u003c');

function HomeHubFallback() {
  return (
    <div className="walnut-desk-surface flex min-h-screen items-center justify-center px-6 text-[#FAF0DD]">
      <div className="text-center">
        <p className="font-serif text-xl font-bold text-[#F9EBD2]">島嶼編年史</p>
        <p className="mt-2 text-sm text-[#D5C3AA]">正在暖光木桌上攤開臺灣立體書圖誌系列…</p>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: SAFE_HOME_JSON_LD }}
      />
      <Suspense fallback={<HomeHubFallback />}>
        <ChronicleHomeHub />
      </Suspense>
    </>
  );
}
