import type { Metadata } from 'next';
import BookFlipProvider from '@/components/BookFlipProvider';
import NewsTicker from '@/components/NewsTicker';
import './globals.css';

const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=LXGW+WenKai+TC:wght@400;700&family=Noto+Sans+TC:wght@400;500;600;700&family=Noto+Serif+TC:wght@500;600;700&display=swap';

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
  return new URL('https://chronicle.tw');
}

const SITE_URL = 'https://chronicle.tw';
const SITE_TITLE = '島嶼編年史（Chronicle-TW）— 臺灣公共數據立體書視覺化系列';
const SITE_DESCRIPTION =
  '以立體書紙雕工藝美學與客觀環境科學，記錄臺灣空氣品質、能源轉型與城市變遷的開源互動圖誌平台。收錄 VOL. 01《島嶼氣息》與 VOL. 02《島嶼電流》。';

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: SITE_TITLE,
    template: '%s | 島嶼編年史（Chronicle-TW）',
  },
  description: SITE_DESCRIPTION,
  applicationName: '島嶼編年史（Chronicle-TW）',
  keywords: [
    '島嶼編年史',
    'Chronicle-TW',
    '臺灣公共數據視覺化',
    '島嶼氣息',
    '島嶼電流',
    '臺灣空氣品質地圖',
    '臺灣即時發電量',
    '立體書紙雕地圖',
    'PM2.5',
    '能源轉型',
  ],
  authors: [{ name: 'Chronicle-TW Contributors', url: 'https://github.com/mosil/Chronicle-TW' }],
  creator: 'Chronicle-TW',
  publisher: 'Chronicle-TW',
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
      { url: '/chronicle-icon.png', type: 'image/png' },
      { url: '/app-icon.jpg', type: 'image/jpeg' },
    ],
    shortcut: '/chronicle-icon.png',
    apple: '/chronicle-icon.png',
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: '島嶼編年史（Chronicle-TW）',
    locale: 'zh_TW',
    type: 'website',
    // 固定用主網域的完整網址：相對路徑會套用環境變數的網域，填錯時分享圖就會破圖
    images: [
      {
        url: `${SITE_URL}/og-chronicle.png`,
        width: 1376,
        height: 768,
        alt: '島嶼編年史 — 復古胡桃木桌上攤開的立體書紙雕臺灣圖誌封面',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [`${SITE_URL}/og-chronicle.png`],
  },
};

const FONT_SCALE_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem('chronicle-tw-user-prefs-v1');if(!raw)return;var p=JSON.parse(raw);var s=p&&p.fontScale;if(s==='large'||s==='xlarge'||s==='normal'){document.documentElement.dataset.fontScale=s;}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
        <script dangerouslySetInnerHTML={{ __html: FONT_SCALE_INIT_SCRIPT }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#FAF6EE] text-[#2C2825] font-sans antialiased selection:bg-[#3E6B5C]/20 selection:text-[#2C2825]"
      >
        <BookFlipProvider>{children}</BookFlipProvider>
        <NewsTicker />
      </body>
    </html>
  );
}
