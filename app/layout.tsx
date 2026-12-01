import type { Metadata } from 'next';
import { Noto_Serif_TC, Noto_Sans_TC, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const notoSerifTC = Noto_Serif_TC({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-serif-tc',
  display: 'swap',
});

const notoSansTC = Noto_Sans_TC({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-sans-tc',
  display: 'swap',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono-data',
  display: 'swap',
});

function resolveMetadataBase(): URL {
  const candidates = [process.env.NEXT_PUBLIC_SITE_URL, process.env.APP_URL];
  for (const raw of candidates) {
    if (raw && /^https?:\/\//i.test(raw)) {
      try {
        return new URL(raw);
      } catch {
        // 忽略格式不符之網址並續用預設值
      }
    }
  }
  return new URL('https://air.chronicle.tw');
}

const SITE_URL = 'https://air.chronicle.tw';
const SITE_TITLE = '島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台';
const SITE_DESCRIPTION =
  '結合多層立體紙雕工藝美學與環境數據科學的臺灣空氣品質互動地圖，提供今日空氣手札、好空氣分數、加拿大 AQHI、暖光紙雕與惡靈風雙世界觀主題、雙時空拉簾比對、首長任期對決、歷年年度趨勢與環團事件編年史。';

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: SITE_TITLE,
    template: '%s | 島嶼氣息（Chronicle-TW）',
  },
  description: SITE_DESCRIPTION,
  applicationName: '島嶼氣息（Chronicle-TW）',
  keywords: [
    '臺灣空氣品質',
    '臺灣空品地圖',
    'PM2.5',
    'AQI',
    'AQHI',
    '好空氣分數',
    '等效吸菸支數',
    '立體紙雕地圖',
    '空品歷史趨勢',
    '首長任期空品對決',
    '環團空污編年史',
    'Chronicle-TW',
    '島嶼氣息',
  ],
  authors: [{ name: 'Chronicle-TW Contributors', url: 'https://github.com/mosil/Chronicle-TW' }],
  creator: 'Chronicle-TW',
  publisher: 'Chronicle-TW',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: '/app-icon.jpg', type: 'image/jpeg' },
      { url: '/app-icon.png', type: 'image/png' },
    ],
    shortcut: '/app-icon.jpg',
    apple: '/apple-icon.png',
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: '島嶼氣息（Chronicle-TW）',
    locale: 'zh_TW',
    type: 'website',
    images: [
      {
        url: '/og-cover.jpg',
        width: 1200,
        height: 630,
        alt: '島嶼氣息 — 復古木桌立體書紙雕臺灣空氣品質視覺化地圖封面',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/og-cover.jpg'],
  },
};

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#webapp`,
      name: '島嶼氣息（Chronicle-TW）',
      alternateName: '臺灣空品立體紙雕視覺化與時空比對平台',
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'All',
      browserRequirements: 'Requires JavaScript and SVG support',
      inLanguage: 'zh-Hant-TW',
      url: SITE_URL,
      image: `${SITE_URL}/og-cover.jpg`,
      description: SITE_DESCRIPTION,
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
      '@id': `${SITE_URL}/#dataset`,
      name: '臺灣 22 縣市空氣品質多時空與歷年年度預聚合資料集',
      description:
        '整合中華民國環境部空氣品質監測網（aqx_p_432、歷年統計與 TEDS 13.0 排放清冊）、台灣電力公司各機組即時發電量與公開查證之環團空污倡議編年史。',
      url: SITE_URL,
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
      ],
    },
  ],
};

// 安全跳脫字元以避免內嵌 JSON-LD 出現非預期腳本截斷
const SAFE_JSON_LD = JSON.stringify(STRUCTURED_DATA).replace(/</g, '\\u003c');

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-Hant"
      className={`${notoSerifTC.variable} ${notoSansTC.variable} ${jetBrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#FAF6EE] text-[#2C2825] font-sans antialiased selection:bg-[#3E6B5C]/20 selection:text-[#2C2825]"
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: SAFE_JSON_LD }}
        />
        {children}
      </body>
    </html>
  );
}
