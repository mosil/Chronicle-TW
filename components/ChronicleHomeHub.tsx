'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Factory,
  Layers,
  ShieldCheck,
  Sparkles,
  Wind,
  Zap,
} from 'lucide-react';
import ChronicleHeader from '@/components/ChronicleHeader';
import { useBookFlip } from '@/components/BookFlipProvider';
import ThemeCoverImage from '@/components/ThemeCoverImage';
import { WuxiaScrollBackdrop } from '@/components/WuxiaIllustrations';
import { useWorldTheme } from '@/hooks/useWorldTheme';
import {
  BOOK_CARD_CTA_LABEL,
  getBookVolumeSpec,
  type BookOriginRect,
  type BookVolumeId,
} from '@/lib/bookFlip';
import { WORLD_THEMES } from '@/lib/themes';

export default function ChronicleHomeHub() {
  const router = useRouter();
  const { rootRef, worldTheme, handleChangeWorldTheme } = useWorldTheme();
  const { hiddenCardId, startBookFlip } = useBookFlip();
  const airCardRef = useRef<HTMLElement | null>(null);
  const powerCardRef = useRef<HTMLElement | null>(null);

  const themeSpec = WORLD_THEMES[worldTheme];

  // 預先載入專冊路由，縮短翻書轉場銜接時間並避免白屏閃爍
  useEffect(() => {
    router.prefetch('/air');
    router.prefetch('/power');
  }, [router]);

  const prefetchVolume = useCallback(
    (volumeId: BookVolumeId) => {
      const spec = getBookVolumeSpec(volumeId);
      router.prefetch(spec.href);
    },
    [router]
  );

  const handleBookNavigate = useCallback(
    (
      volumeId: BookVolumeId,
      event: React.MouseEvent<HTMLAnchorElement>,
      source: 'card' | 'hero'
    ) => {
      const cardEl = volumeId === 'air' ? airCardRef.current : powerCardRef.current;
      const targetEl = source === 'card' && cardEl ? cardEl : event.currentTarget;
      const domRect = targetEl?.getBoundingClientRect();
      const originRect: BookOriginRect | null =
        domRect && domRect.width > 0 && domRect.height > 0
          ? {
              left: domRect.left,
              top: domRect.top,
              width: domRect.width,
              height: domRect.height,
            }
          : null;

      startBookFlip({
        volumeId,
        worldTheme,
        originRect,
        event,
      });
    },
    [startBookFlip, worldTheme]
  );

  return (
    <div
      ref={rootRef}
      data-world-theme={worldTheme}
      className={`relative min-h-screen ${themeSpec.surfaceClass} text-[#2C241D] castle:text-[#F0E8D8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]`}
    >
      {worldTheme === 'wuxia' ? <WuxiaScrollBackdrop /> : null}
      <ChronicleHeader
        activeRoute="home"
        worldTheme={worldTheme}
        onChangeWorldTheme={handleChangeWorldTheme}
      />

      <main className="relative z-10 mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8">
        {/* 系列封面大圖與專案理念橫幅 */}
        <section
          aria-label="島嶼編年史系列介紹"
          className="desk-cardstock overflow-hidden rounded-2xl"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* 左側：攤開的立體書臺灣大圖（固定比例防版面跳動 CLS = 0） */}
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1D140E] sm:aspect-[16/9] lg:col-span-7 lg:aspect-auto lg:min-h-[400px] castle:bg-[#0F0B18] storybook:bg-[#DCE8EE] wuxia:bg-[#E9E1D2] xianxia:bg-[#0F1D28]">
              <ThemeCoverImage
                worldTheme={worldTheme}
                slot="chronicleHero"
                priority
                sizes="(max-width: 1024px) 100vw, 60vw"
                imageClassName="object-cover"
                testId="chronicle-hero-image"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B120C]/75 via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-[#F7EFE0]/25 castle:from-[#0E0A18]/85 castle:lg:to-[#191426]/40 storybook:from-[#3D2E25]/45 storybook:via-transparent storybook:lg:to-[#FAF5EB]/25 wuxia:from-[#1F2426]/55 wuxia:via-transparent wuxia:lg:to-[#F3EEE3]/25 xianxia:from-[#0B1721]/82 xianxia:via-transparent xianxia:lg:to-[#152936]/38"
              />
              <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-[#F9EBD2]">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E2B765]/60 bg-[#231810]/85 px-2.5 py-1 font-mono text-[0.8125rem] font-semibold tracking-wider text-[#F8D68D] backdrop-blur-xs castle:border-[#C9A66B]/65 castle:bg-[#171126]/85 storybook:border-[#FDF9F0] storybook:bg-[#FAF5EB]/92 storybook:text-[#3D2E25] wuxia:rounded-[2px] wuxia:border-[#2A3033] wuxia:bg-[#F7F3EA]/96 wuxia:text-[#1F2426] xianxia:border-[#D8B872]/75 xianxia:bg-[#0F1E2A]/88 xianxia:text-[#F2C96B]">
                  <BookOpen className="h-4 w-4 wuxia:text-[#B83B2E] xianxia:text-[#47B89B]" aria-hidden="true" />
                  <span>CHRONICLE-TW · OPEN ATLAS</span>
                </span>
                <span className="rounded-md bg-[#1D140D]/80 px-2.5 py-1 text-[0.8125rem] text-[#EFE1CC] backdrop-blur-xs storybook:border storybook:border-[#FDF9F0] storybook:bg-[#FAF5EB]/92 storybook:text-[#4E3D31] wuxia:rounded-[2px] wuxia:border wuxia:border-[#2A3033]/75 wuxia:bg-[#F7F3EA]/96 wuxia:text-[#1F2426] xianxia:border xianxia:border-[#D8B872]/50 xianxia:bg-[#0F1E2A]/88 xianxia:text-[#EFF6F6]">
                  MIT 開源 × 政府開放資料
                </span>
              </div>
            </div>

            {/* 右側：系列宣言與主行動按鈕 */}
            <div className="flex flex-col justify-between p-6 text-left sm:p-8 lg:col-span-5">
              <div>
                <div className="wuxia-chop-seal-outline inline-flex items-center gap-1.5 rounded-md border border-[#C6A774]/60 bg-[#F2E5CC]/85 px-2.5 py-1 text-sm font-semibold text-[#6F4B18] castle:border-[#6B548A] castle:bg-[#241B38] castle:text-[#E8C984] storybook:border-[#8FA996] storybook:bg-[#EAF1EC] storybook:text-[#355440] xianxia:border-[#D8B872]/60 xianxia:bg-[#193544] xianxia:text-[#F2C96B]">
                  <Sparkles className="h-4 w-4 xianxia:text-[#47B89B]" aria-hidden="true" />
                  <span>臺灣公共數據立體紙雕圖誌</span>
                </div>

                <h1 className="mt-4 font-serif text-2xl font-bold leading-snug tracking-tight text-[#2E2015] sm:text-3xl [text-wrap:balance] castle:text-[#F7ECD6] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                  島嶼編年史 — 看見臺灣的呼吸與脈動
                </h1>

                <p className="mt-3 text-base leading-relaxed tracking-[0.02em] text-[#4E3E30] castle:text-[#DDD4EB] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
                  將環境與能源公開數據化為
                  <strong className="font-bold text-[#2E2015] castle:text-[#F6E2B3] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                    立體紙雕地圖
                  </strong>
                  ，3 秒掌握今日建議與長期軌跡。
                </p>

                <dl className="mt-5 grid grid-cols-3 gap-2 border-y border-[#DFD1B8] py-3.5 text-center castle:border-[#3D3152] storybook:border-[#D7C8B4] wuxia:border-[#CFC5B3] xianxia:border-[#2C5063]">
                  <div>
                    <dt className="text-[0.8125rem] text-[#6B5947] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">涵蓋範圍</dt>
                    <dd className="mt-0.5 whitespace-nowrap font-mono text-base font-bold text-[#332419] castle:text-[#F5EFE2] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                      22 縣市
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[0.8125rem] text-[#6B5947] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">世界觀風格</dt>
                    <dd className="mt-0.5 whitespace-nowrap font-mono text-base font-bold text-[#332419] castle:text-[#F5EFE2] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
                      5 大主題
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[0.8125rem] text-[#6B5947] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">資料原則</dt>
                    <dd className="mt-0.5 whitespace-nowrap font-mono text-base font-bold text-[#2E6B52] castle:text-[#6EE7B7] storybook:text-[#355E47] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
                      100%公開
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/air"
                  data-testid="hero-enter-air-btn"
                  onMouseEnter={() => prefetchVolume('air')}
                  onFocus={() => prefetchVolume('air')}
                  onClick={(e) => handleBookNavigate('air', e, 'hero')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C99B4E] bg-gradient-to-b from-[#493221] to-[#2E1E13] px-5 py-3 text-[0.9375rem] font-bold text-[#FCE9C3] shadow-[0_3px_12px_rgba(18,10,5,0.32)] transition-all hover:brightness-110 castle:border-[#C9A66B] castle:from-[#422D66] castle:to-[#281B40] castle:text-[#F8E4B6] storybook:border-[#FDF9F0] storybook:bg-none storybook:bg-[#C8533C] storybook:text-[#FDF9F0] storybook:shadow-[0_4px_12px_rgba(78,62,50,0.18)] storybook:hover:bg-[#B24631] wuxia:rounded-[3px] wuxia:border-[#1C2124] wuxia:bg-none wuxia:bg-[#1C2124] wuxia:text-[#F6F2E8] wuxia:shadow-[inset_0_-2.5px_0_#B83B2E] wuxia:hover:bg-[#2B3236] xianxia:border-[#D8B872] xianxia:from-[#215962] xianxia:to-[#153A44] xianxia:text-[#F7E3AA] xianxia:shadow-[0_4px_14px_rgba(4,12,18,0.45)]"
                >
                  <Wind className="h-4 w-4 text-[#F5C76B] storybook:text-[#FDF9F0] wuxia:text-[#F07D6C] xianxia:text-[#7CE0C3]" aria-hidden="true" />
                  <span>翻開《島嶼氣息》</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/power"
                  data-testid="hero-enter-power-btn"
                  onMouseEnter={() => prefetchVolume('power')}
                  onFocus={() => prefetchVolume('power')}
                  onClick={(e) => handleBookNavigate('power', e, 'hero')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBBBA0] bg-[#FFFBF2] px-4 py-3 text-[0.9375rem] font-semibold text-[#332419] transition-colors hover:bg-[#EFE5D3] castle:border-[#5D4C7A] castle:bg-[#1E172E] castle:text-[#E8DFF2] castle:hover:bg-[#2B2240] storybook:border-[#8FA996] storybook:bg-[#FAF5EB] storybook:text-[#2F4E3C] storybook:hover:bg-[#E7F0EA] wuxia:rounded-[3px] wuxia:border-[#2A3033] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#E9E1D2] xianxia:border-[#D8B872]/65 xianxia:bg-[#142936] xianxia:text-[#EFF6F6] xianxia:hover:bg-[#1C3848]"
                >
                  <Zap className="h-4 w-4 text-[#B45309] castle:text-[#F5C76B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]" aria-hidden="true" />
                  <span>翻開《島嶼電流》</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 立體精裝書架：兩冊主專題卡片 */}
        <section aria-label="立體精裝圖誌書架" className="mt-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2 text-left">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#FAF0DD] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] castle:text-[#F4E6CA] storybook:text-[#3D2E25] storybook:drop-shadow-none wuxia:text-[#1F2426] wuxia:drop-shadow-none xianxia:text-[#EFF6F6]">
                立體精裝書架 · 系列專冊
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#E3D3BC] castle:text-[#C8BCD9] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                點選任一冊即可翻開互動地圖，支援大字閱讀與五主題切換。
              </p>
            </div>
            <span className="font-mono text-sm text-[#D6C4AB] castle:text-[#B5A8C9] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              chronicle.tw · VOL. 01 – 02
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* VOL. 01 島嶼氣息 */}
            <article
              ref={airCardRef}
              data-testid="volume-card-air"
              data-book-hidden={hiddenCardId === 'air' ? 'true' : 'false'}
              onMouseEnter={() => prefetchVolume('air')}
              className={`desk-cardstock hardcover-book-card group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl ${
                hiddenCardId === 'air' ? 'pointer-events-none opacity-0' : ''
              }`}
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#1D140E] castle:bg-[#100C1A] storybook:bg-[#DCE8EE] wuxia:bg-[#E9E1D2] xianxia:bg-[#0F1D28]">
                <ThemeCoverImage
                  worldTheme={worldTheme}
                  slot="airCover"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  imageClassName="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  testId="volume-cover-air"
                />
                {/* 書脊左側精裝壓線微光提示 */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-[#18100A]/55 via-[#F6DC9F]/18 to-transparent castle:from-[#0A0614]/70 castle:via-[#C9A66B]/22 storybook:from-[#7A5C48]/35 storybook:via-[#FDF9F0]/35 wuxia:from-[#1F2426]/35 wuxia:via-[#F3EEE3]/35 xianxia:from-[#08131C]/72 xianxia:via-[#D8B872]/24"
                />
                <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
                  <span className="wuxia-chop-seal rounded-md border border-[#E2B765]/70 bg-[#231810]/88 px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-[#F8D68D] storybook:border-[#FDF9F0] storybook:bg-[#FAF5EB]/94 storybook:text-[#3D2E25] xianxia:border-[#D8B872]/80 xianxia:bg-[#0F1E2A]/90 xianxia:text-[#F2C96B]">
                    VOL. 01
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#5E9E6E]/70 bg-[#1B3A26]/90 px-2.5 py-1 text-sm font-semibold text-[#D1F5DC] storybook:border-[#FDF9F0] storybook:bg-[#4E6B58]/94 storybook:text-[#FDF9F0] wuxia:rounded-[2px] wuxia:border-[#2D574C] wuxia:bg-[#2F5349]/95 wuxia:text-[#FAF6EE] xianxia:border-[#47B89B]/75 xianxia:bg-[#133840]/92 xianxia:text-[#CCF5E8]">
                    <span className="h-2 w-2 rounded-full bg-[#4ADE80] storybook:bg-[#F4B956] wuxia:bg-[#A8D5C5] xianxia:bg-[#47B89B]" aria-hidden="true" />
                    現正上線
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5 text-left sm:p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-xl font-bold text-[#2E2015] castle:text-[#F5E6C8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                      《島嶼氣息》臺灣空品圖誌
                    </h3>
                    <span className="font-mono text-sm font-semibold text-[#8C5E22] castle:text-[#D8B878] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
                      /air
                    </span>
                  </div>

                  <p
                    data-testid="book-intro-air"
                    className="mt-2.5 text-base leading-relaxed tracking-[0.02em] text-[#4B3D30] castle:text-[#DDD4EB] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]"
                  >
                    3 秒看懂全臺空品。含好空氣分數、雙時空拉簾與電廠減煤對照。
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2 text-sm">
                    {[
                      '好空氣分數・AQHI',
                      '雙時空拉簾',
                      '電廠減煤對照',
                      '任期與事件編年史',
                    ].map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-[#D8C8AE] bg-[#FAF3E4] px-2.5 py-1 font-medium text-[#4B3A2C] castle:border-[#493B61] castle:bg-[#221A34] castle:text-[#DDD2EC] storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8] storybook:text-[#4E3D31] wuxia:rounded-[2px] wuxia:border-[#6E7470]/65 wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#193342] xianxia:text-[#DDEEEF]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E3D6C0] pt-4 castle:border-[#392D4F] storybook:border-[#D9CCB7] wuxia:border-[#6E7470]/50 xianxia:border-[#2A4C5E]">
                  <span className="text-sm text-[#6B5947] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                    22 縣市・50 座代表測站
                  </span>
                  <Link
                    href="/air"
                    data-testid="card-link-air"
                    aria-label="翻開 VOL. 01《島嶼氣息》"
                    onFocus={() => prefetchVolume('air')}
                    onClick={(e) => handleBookNavigate('air', e, 'card')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6A264] bg-[#352418] px-4 py-2 text-[0.9375rem] font-bold text-[#FCEAC6] transition-colors after:absolute after:inset-0 after:content-[''] group-hover:bg-[#493222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A264] castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:group-hover:bg-[#4A346E] storybook:border-[#FDF9F0] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:group-hover:bg-[#3D5746] wuxia:rounded-[3px] wuxia:border-[#1C2124] wuxia:bg-[#1C2124] wuxia:text-[#F6F2E8] wuxia:shadow-[inset_0_-2px_0_#B83B2E] wuxia:group-hover:bg-[#2B3236] xianxia:border-[#D8B872] xianxia:bg-[#1D4854] xianxia:text-[#F7E3AA] xianxia:group-hover:bg-[#255C6B] xianxia:focus-visible:outline-[#F2C96B]"
                  >
                    <span>{BOOK_CARD_CTA_LABEL}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </article>

            {/* VOL. 02 島嶼電流 */}
            <article
              ref={powerCardRef}
              data-testid="volume-card-power"
              data-book-hidden={hiddenCardId === 'power' ? 'true' : 'false'}
              onMouseEnter={() => prefetchVolume('power')}
              className={`desk-cardstock hardcover-book-card group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl ${
                hiddenCardId === 'power' ? 'pointer-events-none opacity-0' : ''
              }`}
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#1D140E] castle:bg-[#100C1A] storybook:bg-[#DCE8EE] wuxia:bg-[#E9E1D2] xianxia:bg-[#0F1D28]">
                <ThemeCoverImage
                  worldTheme={worldTheme}
                  slot="powerCover"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  imageClassName="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  testId="volume-cover-power"
                />
                {/* 書脊左側精裝壓線微光提示 */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-[#18100A]/55 via-[#F6DC9F]/18 to-transparent castle:from-[#0A0614]/70 castle:via-[#C9A66B]/22 storybook:from-[#7A5C48]/35 storybook:via-[#FDF9F0]/35 wuxia:from-[#1F2426]/35 wuxia:via-[#F3EEE3]/35 xianxia:from-[#08131C]/72 xianxia:via-[#D8B872]/24"
                />
                <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
                  <span className="wuxia-chop-seal rounded-md border border-[#E2B765]/70 bg-[#231810]/88 px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-[#F8D68D] storybook:border-[#FDF9F0] storybook:bg-[#FAF5EB]/94 storybook:text-[#3D2E25] xianxia:border-[#D8B872]/80 xianxia:bg-[#0F1E2A]/90 xianxia:text-[#F2C96B]">
                    VOL. 02
                  </span>
                  <span
                    data-testid="volume-card-power-status"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#5E9E6E]/70 bg-[#1B3A26]/90 px-2.5 py-1 text-sm font-semibold text-[#D1F5DC] storybook:border-[#FDF9F0] storybook:bg-[#4E6B58]/94 storybook:text-[#FDF9F0] wuxia:rounded-[2px] wuxia:border-[#2D574C] wuxia:bg-[#2F5349]/95 wuxia:text-[#FAF6EE] xianxia:border-[#47B89B]/75 xianxia:bg-[#133840]/92 xianxia:text-[#CCF5E8]"
                  >
                    <span className="h-2 w-2 rounded-full bg-[#4ADE80] storybook:bg-[#F4B956] wuxia:bg-[#A8D5C5] xianxia:bg-[#47B89B]" aria-hidden="true" />
                    現正上線
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5 text-left sm:p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-xl font-bold text-[#2E2015] castle:text-[#F5E6C8] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
                      《島嶼電流》臺灣電力圖誌
                    </h3>
                    <span className="font-mono text-sm font-semibold text-[#8C5E22] castle:text-[#D8B878] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
                      /power
                    </span>
                  </div>

                  <p
                    data-testid="book-intro-power"
                    className="mt-2.5 text-base leading-relaxed tracking-[0.02em] text-[#4B3D30] castle:text-[#DDD4EB] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]"
                  >
                    即時掌握全臺發電。含備轉燈號、日夜鴨子曲線與 13 年轉型對比。
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2 text-sm">
                    {[
                      '即時備轉燈號',
                      '24h 鴨子曲線',
                      '能源轉型拉簾',
                      '22 縣市綠能排行',
                    ].map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-[#D8C8AE] bg-[#FAF3E4] px-2.5 py-1 font-medium text-[#4B3A2C] castle:border-[#493B61] castle:bg-[#221A34] castle:text-[#DDD2EC] storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8] storybook:text-[#4E3D31] wuxia:rounded-[2px] wuxia:border-[#6E7470]/65 wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#193342] xianxia:text-[#DDEEEF]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E3D6C0] pt-4 castle:border-[#392D4F] storybook:border-[#D9CCB7] wuxia:border-[#6E7470]/50 xianxia:border-[#2A4C5E]">
                  <span className="text-sm text-[#6B5947] castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
                    8 大能源別・13 年轉型軌跡
                  </span>
                  <Link
                    href="/power"
                    data-testid="card-link-power"
                    aria-label="翻開 VOL. 02《島嶼電流》"
                    onFocus={() => prefetchVolume('power')}
                    onClick={(e) => handleBookNavigate('power', e, 'card')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6A264] bg-[#352418] px-4 py-2 text-[0.9375rem] font-bold text-[#FCEAC6] transition-colors after:absolute after:inset-0 after:content-[''] group-hover:bg-[#493222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A264] castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] castle:group-hover:bg-[#4A346E] storybook:border-[#FDF9F0] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] storybook:group-hover:bg-[#3D5746] wuxia:rounded-[3px] wuxia:border-[#1C2124] wuxia:bg-[#1C2124] wuxia:text-[#F6F2E8] wuxia:shadow-[inset_0_-2px_0_#B83B2E] wuxia:group-hover:bg-[#2B3236] xianxia:border-[#D8B872] xianxia:bg-[#1D4854] xianxia:text-[#F7E3AA] xianxia:group-hover:bg-[#255C6B] xianxia:focus-visible:outline-[#F2C96B]"
                  >
                    <span>{BOOK_CARD_CTA_LABEL}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* 跨專題設計原則小卡（3 欄精簡呈現） */}
        <section
          aria-label="島嶼編年史資料與視覺原則"
          className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3"
        >
          <div className="desk-cardstock rounded-xl p-5 text-left">
            <div className="flex items-center gap-2 font-serif text-base font-bold text-[#2E2015] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
              <Layers className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#47B89B]" aria-hidden="true" />
              <span>離線立體向量紙雕</span>
            </div>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-[#4F4033] castle:text-[#D2C7E0] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
              全向量離線繪製，支援立體紙雕、惡靈古堡、童話繪本、水墨江湖與仙俠御劍一鍵切換。
            </p>
          </div>

          <div className="desk-cardstock rounded-xl p-5 text-left">
            <div className="flex items-center gap-2 font-serif text-base font-bold text-[#2E2015] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
              <Factory className="h-4 w-4 text-[#8C5E22] castle:text-[#E5C17A] storybook:text-[#C8533C] wuxia:text-[#B83B2E] xianxia:text-[#F2C96B]" aria-hidden="true" />
              <span>空品與電力跨冊對照</span>
            </div>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-[#4F4033] castle:text-[#D2C7E0] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
              疊加電廠減煤與改氣歷程，串聯兩冊完整脈絡。
            </p>
          </div>

          <div className="desk-cardstock rounded-xl p-5 text-left">
            <div className="flex items-center gap-2 font-serif text-base font-bold text-[#2E2015] castle:text-[#F2D591] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#F2C96B]">
              <ShieldCheck className="h-4 w-4 text-[#2E6B52] castle:text-[#6EE7B7] storybook:text-[#355E47] wuxia:text-[#4D7A6E] xianxia:text-[#7CE0C3]" aria-hidden="true" />
              <span>中立客觀・開源透明</span>
            </div>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-[#4F4033] castle:text-[#D2C7E0] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#CBE0E3]">
              政府公開資料與公式皆附出處，MIT 開源可自由查證。
            </p>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mt-10 border-t border-[#4B3727]/80 bg-[#1E150F]/85 castle:border-[#493B61]/85 castle:bg-[#0D0A16]/92 storybook:border-[#C9B9A6] storybook:bg-[#F2E9D8]/92 wuxia:border-[#2A3033]/55 wuxia:bg-[#EFE8DA]/94 xianxia:border-[#D8B872]/40 xianxia:bg-[#0C1923]/94">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm text-[#D1BFA7] sm:px-6 castle:text-[#BEB2D1] storybook:text-[#635044] wuxia:text-[#3A4347] xianxia:text-[#B9D3D6]">
          <span>
            島嶼編年史（Chronicle-TW）· 臺灣公共數據立體紙雕圖誌
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/air" className="hover:text-[#FAF0DD] hover:underline storybook:hover:text-[#3D2E25] wuxia:hover:text-[#1F2426] xianxia:hover:text-[#EFF6F6]">
              VOL. 01 島嶼氣息
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/power" className="hover:text-[#FAF0DD] hover:underline storybook:hover:text-[#3D2E25] wuxia:hover:text-[#1F2426] xianxia:hover:text-[#EFF6F6]">
              VOL. 02 島嶼電流
            </Link>
            <span aria-hidden="true">·</span>
            <a
              href="https://github.com/mosil/Chronicle-TW"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#F4CF82] hover:underline castle:text-[#E8C984] storybook:font-semibold storybook:text-[#355E47] wuxia:font-semibold wuxia:text-[#B83B2E] xianxia:font-semibold xianxia:text-[#F2C96B]"
            >
              GitHub 開源（MIT）
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
