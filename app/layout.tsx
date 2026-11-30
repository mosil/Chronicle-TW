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
  const raw = process.env.APP_URL;
  if (raw && /^https?:\/\//i.test(raw)) {
    try {
      return new URL(raw);
    } catch {
      // Fallback to planned production domain
    }
  }
  return new URL('https://air.chronicle.tw');
}

const SITE_TITLE = '島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台';
const SITE_DESCRIPTION =
  '結合多層立體紙雕工藝美學與環境數據科學的臺灣空氣品質互動地圖，支援今日空氣手札、雙世界觀主題切換、單時探索、左右並排同步對比、拉簾滑桿比較與首長任期客觀對決。';

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: '島嶼氣息（Chronicle-TW）',
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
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
  '@type': 'WebApplication',
  name: '島嶼氣息（Chronicle-TW）',
  alternateName: '臺灣空品立體紙雕視覺化與時空比對平台',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'All',
  inLanguage: 'zh-Hant-TW',
  url: 'https://air.chronicle.tw',
  image: 'https://air.chronicle.tw/og-cover.jpg',
  description: SITE_DESCRIPTION,
  license: 'https://opensource.org/licenses/MIT',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'TWD',
  },
};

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
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
        {children}
      </body>
    </html>
  );
}
