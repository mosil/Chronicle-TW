'use client';

import React from 'react';
import type { PlantSmokeDynamics, StorybookAirSpriteTier } from '@/lib/themes';
import type { FacilityStatus, PowerEnergyCategory, PumpedHydroMode } from '@/lib/power';

/**
 * 童話繪本（storybook）輕量 SVG 共用 <defs>：
 * - 單一極輕量紙張顆粒 <pattern>（零 feTurbulence、零逐路徑重濾鏡，行動端縮放 60fps 零閃爍）
 * - 四層空氣透視天空漸層、柔霧雲漸層、鼠尾草山丘漸層與提燈暖光漸層
 */
export function StorybookMapDefs({ mapId }: { mapId: string }) {
  return (
    <>
      {/* 遠景天空與海面：淡霧藍柔和漸層 */}
      <linearGradient id={`${mapId}-sb-sea`} x1="15%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stopColor="#E4EFF3" />
        <stop offset="52%" stopColor="#D3E3EA" />
        <stop offset="100%" stopColor="#BFD3DC" />
      </linearGradient>

      {/* 中央山脈水粉柔霧層次 */}
      <linearGradient id={`${mapId}-sb-ridge`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#8FA996" stopOpacity="0.62" />
        <stop offset="100%" stopColor="#6F8E78" stopOpacity="0.34" />
      </linearGradient>

      {/* 單一輕量紙張微細纖維顆粒（純圓點圖樣，絕不使用 feTurbulence） */}
      <pattern
        id={`${mapId}-sb-paper-grain`}
        width="24"
        height="24"
        patternUnits="userSpaceOnUse"
      >
        <circle cx="4" cy="5" r="0.65" fill="#7A5C48" opacity="0.06" />
        <circle cx="15" cy="9" r="0.55" fill="#FDF9F0" opacity="0.22" />
        <circle cx="9" cy="18" r="0.6" fill="#7A5C48" opacity="0.05" />
        <circle cx="21" cy="20" r="0.5" fill="#FDF9F0" opacity="0.18" />
        <path
          d="M 2 13 Q 6 12.2 10 13"
          fill="none"
          stroke="#7A5C48"
          strokeWidth="0.35"
          opacity="0.05"
        />
      </pattern>

      {/* 繪本暖光提燈／太陽柔光（純徑向漸層，零高斯模糊濾鏡） */}
      <radialGradient id={`${mapId}-sb-lantern-halo`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#F4B956" stopOpacity="0.72" />
        <stop offset="58%" stopColor="#E06B53" stopOpacity="0.24" />
        <stop offset="100%" stopColor="#E06B53" stopOpacity="0" />
      </radialGradient>

      <radialGradient id={`${mapId}-sb-sun-halo`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#F4B956" stopOpacity="0.68" />
        <stop offset="60%" stopColor="#F4B956" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#F4B956" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

/**
 * 遠景淡霧雲嵐（第一層空氣透視）
 */
export function StorybookDistantClouds() {
  return (
    <g className="pointer-events-none" opacity="0.62">
      <path
        d="M 420 68 C 426 59 440 58 446 65 C 454 61 466 64 469 72 C 474 74 474 80 468 81 L 418 81 C 412 80 413 71 420 68 Z"
        fill="#FDF9F0"
        opacity="0.72"
      />
      <path
        d="M 488 186 C 493 179 504 178 510 184 C 516 181 526 184 528 190 C 532 192 531 196 526 197 L 486 197 C 481 196 482 189 488 186 Z"
        fill="#FDF9F0"
        opacity="0.58"
      />
      <path
        d="M 164 468 C 170 460 182 460 188 466 C 195 462 206 465 209 472 C 213 474 212 479 207 480 L 161 480 C 156 479 157 471 164 468 Z"
        fill="#FDF9F0"
        opacity="0.52"
      />
    </g>
  );
}

/**
 * 第四層微前景：極輕柔邊角植物葉片剪影
 * 嚴格縮置於遠離金門、馬祖、澎湖郵票框與上下操作列之極小右側角落，且 pointer-events: none。
 */
export function StorybookCornerFoliage({
  mapWidth,
  mapHeight,
}: {
  mapWidth: number;
  mapHeight: number;
}) {
  return (
    <g className="pointer-events-none" opacity="0.52" aria-hidden="true">
      {/* 右上角極小柔葉（避開頂部操作列） */}
      <g transform={`translate(${mapWidth - 22}, 26)`}>
        <path
          d="M 16 -12 C 4 -8 -6 0 -10 12 C 0 8 10 1 16 -12 Z"
          fill="#6F8E78"
          stroke="#FDF9F0"
          strokeWidth="1"
        />
        <path
          d="M 18 2 C 8 2 0 8 -5 18 C 4 16 13 10 18 2 Z"
          fill="#8FA996"
          stroke="#FDF9F0"
          strokeWidth="0.9"
        />
      </g>

      {/* 右下角極小柔葉（避開底部 HUD 與屏東本島） */}
      <g transform={`translate(${mapWidth - 24}, ${mapHeight - 24})`}>
        <path
          d="M 18 14 C 6 10 -4 2 -10 -12 C 0 -8 10 2 18 14 Z"
          fill="#4E6B58"
          stroke="#FDF9F0"
          strokeWidth="1"
        />
        <path
          d="M 16 -2 C 6 -2 -2 -8 -8 -18 C 2 -16 10 -10 16 -2 Z"
          fill="#8FA996"
          stroke="#FDF9F0"
          strokeWidth="0.9"
        />
        <circle cx="-12" cy="-14" r="2.2" fill="#F4B956" stroke="#FDF9F0" strokeWidth="0.8" />
      </g>
    </g>
  );
}

/**
 * `/air` 童話繪本四級空品二頭身小精靈：
 * - 全數採奶油白不規則外框 (#FDF9F0)、豆豆眼 (#4A392E)、單筆弧形小嘴、柔和橢圓地面陰影
 * - 絕無粗黑外框 (#000000)、絕無塑膠高光、絕無重濾鏡
 */
export function StorybookAirSprite({
  tier,
  haloId,
}: {
  tier: StorybookAirSpriteTier;
  haloId: string;
}) {
  return (
    <g className="storybook-sprite-float" data-testid={`storybook-air-sprite-${tier}`}>
      {/* 柔和橢圓接地影 */}
      <ellipse cx="0" cy="11.5" rx="9.5" ry="3.2" fill="rgba(78, 62, 50, 0.18)" />

      {tier === 'good' ? (
        /* 良好：戴嫩綠葉帽的雲朵／蒲公英小精靈 ＋ 暖金微光點 */
        <g>
          {/* 柔和奶油白剪紙外輪廓 + 蓬鬆雲朵二頭身 */}
          <path
            d="M -8.5 3.5 C -11.5 1.5 -11 -4.2 -7 -6.2 C -5.5 -10.5 0 -11.8 4.2 -9.4 C 8.5 -9.6 11.4 -5.4 10 -1 C 11.8 2.4 9.2 6.8 5.4 7.2 C 3.4 9.2 -3.4 9.2 -5.4 7.2 C -7.8 7 -9.4 5.2 -8.5 3.5 Z"
            fill="#FAF5EB"
            stroke="#FDF9F0"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M -8.5 3.5 C -11.5 1.5 -11 -4.2 -7 -6.2 C -5.5 -10.5 0 -11.8 4.2 -9.4 C 8.5 -9.6 11.4 -5.4 10 -1 C 11.8 2.4 9.2 6.8 5.4 7.2 C 3.4 9.2 -3.4 9.2 -5.4 7.2 C -7.8 7 -9.4 5.2 -8.5 3.5 Z"
            fill="#FAF5EB"
            stroke="#7A5C48"
            strokeWidth="0.65"
            strokeOpacity="0.45"
          />
          {/* 嫩綠葉帽 */}
          <path
            d="M -6.2 -7.4 C -3 -12.6 4.8 -12.8 7.2 -7.2 C 3.6 -6.2 -2.6 -6.2 -6.2 -7.4 Z"
            fill="#84B38E"
            stroke="#FDF9F0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M 0.5 -11.4 Q 2.4 -14.8 5 -14.4"
            fill="none"
            stroke="#6F8E78"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          {/* 二頭身可愛豆豆眼、微紅臉頰與單筆微笑 */}
          <circle cx="-3.1" cy="-1.2" r="1.15" fill="#3D2E25" />
          <circle cx="3.1" cy="-1.2" r="1.15" fill="#3D2E25" />
          <ellipse cx="-5.4" cy="1.1" rx="1.7" ry="1.05" fill="#E8A28F" opacity="0.52" />
          <ellipse cx="5.4" cy="1.1" rx="1.7" ry="1.05" fill="#E8A28F" opacity="0.52" />
          <path
            d="M -1.7 1.3 Q 0 2.9 1.7 1.3"
            fill="none"
            stroke="#5C4638"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          {/* 2–3 顆暖金魔法微光點 */}
          <circle
            cx="-12"
            cy="-8.5"
            r="1.9"
            fill="#F4B956"
            stroke="#FDF9F0"
            strokeWidth="0.8"
            className="storybook-glint-twinkle"
          />
          <circle
            cx="12.5"
            cy="-6.5"
            r="1.6"
            fill="#F4B956"
            stroke="#FDF9F0"
            strokeWidth="0.7"
            className="storybook-glint-twinkle"
            style={{ animationDelay: '-1.1s' }}
          />
          <circle
            cx="9.8"
            cy="-12.5"
            r="1.2"
            fill="#F4B956"
            className="storybook-glint-twinkle"
            style={{ animationDelay: '-0.5s' }}
          />
        </g>
      ) : tier === 'moderate' ? (
        /* 普通：捧著淡天藍小風車的散步小精靈（奶油米小披風） */
        <g>
          {/* 奶油米小披風身體 */}
          <path
            d="M -6.8 0.5 C -8.6 4.8 -7.8 8.4 -4.5 8.8 L 4.5 8.8 C 7.8 8.4 8.6 4.8 6.8 0.5 Z"
            fill="#F2E9D8"
            stroke="#FDF9F0"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M -6.8 0.5 C -8.6 4.8 -7.8 8.4 -4.5 8.8 L 4.5 8.8 C 7.8 8.4 8.6 4.8 6.8 0.5 Z"
            fill="#EFE3CE"
            stroke="#7A5C48"
            strokeWidth="0.6"
            strokeOpacity="0.45"
          />
          {/* 圓圓大頭 */}
          <circle
            cx="0"
            cy="-3.6"
            r="6.6"
            fill="#FAF5EB"
            stroke="#FDF9F0"
            strokeWidth="2.2"
          />
          <circle
            cx="0"
            cy="-3.6"
            r="6.6"
            fill="#FAF5EB"
            stroke="#7A5C48"
            strokeWidth="0.6"
            strokeOpacity="0.42"
          />
          {/* 柔和鼠尾草小圓帽 */}
          <path
            d="M -5.8 -6.6 C -4 -11.4 4 -11.4 5.8 -6.6 C 2.5 -5.8 -2.5 -5.8 -5.8 -6.6 Z"
            fill="#8FA996"
            stroke="#FDF9F0"
            strokeWidth="1.1"
          />
          <circle cx="-2.4" cy="-3.4" r="1.05" fill="#3D2E25" />
          <circle cx="2.4" cy="-3.4" r="1.05" fill="#3D2E25" />
          <ellipse cx="-4.3" cy="-1.6" rx="1.4" ry="0.9" fill="#E8A28F" opacity="0.48" />
          <ellipse cx="4.3" cy="-1.6" rx="1.4" ry="0.9" fill="#E8A28F" opacity="0.48" />
          <path
            d="M -1.4 -1.4 Q 0 -0.2 1.4 -1.4"
            fill="none"
            stroke="#5C4638"
            strokeWidth="1.05"
            strokeLinecap="round"
          />
          {/* 手捧淡天藍小風車 */}
          <line
            x1="8.8"
            y1="6.5"
            x2="10.4"
            y2="-4.2"
            stroke="#7A5C48"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          <g transform="translate(10.4, -4.4)">
            <g className="paper-windmill-spin" style={{ animationDuration: '4.6s' }}>
              <path d="M 0 0 C -1.8 -3.8 1.4 -5.4 3.2 -3.2 Z" fill="#9BC3D6" stroke="#FDF9F0" strokeWidth="0.7" />
              <path d="M 0 0 C 3.8 -1.8 5.4 1.4 3.2 3.2 Z" fill="#BBD8E6" stroke="#FDF9F0" strokeWidth="0.7" />
              <path d="M 0 0 C 1.8 3.8 -1.4 5.4 -3.2 3.2 Z" fill="#9BC3D6" stroke="#FDF9F0" strokeWidth="0.7" />
              <path d="M 0 0 C -3.8 1.8 -5.4 -1.4 -3.2 -3.2 Z" fill="#BBD8E6" stroke="#FDF9F0" strokeWidth="0.7" />
            </g>
            <circle cx="0" cy="0" r="1.2" fill="#F4B956" stroke="#FDF9F0" strokeWidth="0.5" />
          </g>
        </g>
      ) : tier === 'sensitive' ? (
        /* 敏感提醒（橘警）：戴蜂蜜黃圍巾的薄霧小精靈 ＋ 柔霧小雲團 */
        <g>
          {/* 身側柔霧小雲團 */}
          <path
            d="M -13 4.2 C -14.8 1.8 -12.6 -1.2 -9.8 -0.8 C -8.6 -3.2 -5 -2.8 -4.4 -0.4 C -2.8 0.4 -2.8 4.4 -5.2 4.8 L -11.8 4.8 Z"
            fill="#DCE4E7"
            stroke="#FDF9F0"
            strokeWidth="1.2"
            opacity="0.92"
          />
          {/* 圓胖薄霧身體 */}
          <path
            d="M -7.5 1.8 C -9.2 -2 -7.4 -8.8 -0.2 -9.4 C 6.8 -9 8.8 -2 7.2 1.8 C 8.4 5.2 6.2 8.6 0 8.8 C -6.2 8.6 -8.4 5.2 -7.5 1.8 Z"
            fill="#E9EFEF"
            stroke="#FDF9F0"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M -7.5 1.8 C -9.2 -2 -7.4 -8.8 -0.2 -9.4 C 6.8 -9 8.8 -2 7.2 1.8 C 8.4 5.2 6.2 8.6 0 8.8 C -6.2 8.6 -8.4 5.2 -7.5 1.8 Z"
            fill="#E9EFEF"
            stroke="#7A5C48"
            strokeWidth="0.6"
            strokeOpacity="0.45"
          />
          {/* 蜂蜜黃暖圍巾 */}
          <path
            d="M -6.8 0.6 Q 0 3.2 6.8 0.6 L 6.2 3.6 Q 0 5.8 -6.2 3.6 Z"
            fill="#F4B956"
            stroke="#FDF9F0"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          <path
            d="M 2.8 2.8 L 6.4 8.2 L 3.4 9.1 L 0.6 3.8 Z"
            fill="#E8A43C"
            stroke="#FDF9F0"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* 溫柔叮嚀小表情 */}
          <circle cx="-2.6" cy="-3.2" r="1.1" fill="#3D2E25" />
          <circle cx="2.6" cy="-3.2" r="1.1" fill="#3D2E25" />
          <ellipse cx="-4.6" cy="-1.3" rx="1.4" ry="0.85" fill="#E8A28F" opacity="0.42" />
          <ellipse cx="4.6" cy="-1.3" rx="1.4" ry="0.85" fill="#E8A28F" opacity="0.42" />
          <path
            d="M -1.5 -0.8 Q 0 -1.6 1.5 -0.8"
            fill="none"
            stroke="#5C4638"
            strokeWidth="1.05"
            strokeLinecap="round"
          />
        </g>
      ) : (
        /* 紅害／紫爆警戒：舉著珊瑚橘紅發光小提燈的蓬鬆濃霧小怪（溫和繪本風、高辨識度提燈） */
        <g>
          {/* 提燈暖光柔暈（零濾鏡，純徑向漸層） */}
          <circle
            cx="11.2"
            cy="-1.8"
            r="12"
            fill={`url(#${haloId})`}
            className="storybook-lantern-pulse"
          />
          {/* 蓬鬆濃霧圓滾滾身軀 */}
          <path
            d="M -8.8 3.2 C -11.4 0.8 -10.8 -4.4 -7.2 -6.2 C -6.4 -10.4 -1 -11.6 2.8 -9.6 C 6.8 -10.2 10 -6.4 8.8 -2 C 10.6 1.6 8.4 7.2 4.6 8 C 2.2 9.4 -3.2 9.4 -5.4 8 C -8 7.4 -9.6 5.2 -8.8 3.2 Z"
            fill="#A8A1AE"
            stroke="#FDF9F0"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M -8.8 3.2 C -11.4 0.8 -10.8 -4.4 -7.2 -6.2 C -6.4 -10.4 -1 -11.6 2.8 -9.6 C 6.8 -10.2 10 -6.4 8.8 -2 C 10.6 1.6 8.4 7.2 4.6 8 C 2.2 9.4 -3.2 9.4 -5.4 8 C -8 7.4 -9.6 5.2 -8.8 3.2 Z"
            fill="#A8A1AE"
            stroke="#635044"
            strokeWidth="0.65"
            strokeOpacity="0.45"
          />
          {/* 頭頂兩撮呆萌絨毛 */}
          <path
            d="M -2.5 -10 C -3.8 -12.6 -1.2 -13.2 -0.2 -10.6 C 0.8 -13 3 -12.4 2 -9.8"
            fill="none"
            stroke="#FDF9F0"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* 圓滾滾臉龐：微蹙眉＋溫和提醒口型 */}
          <line x1="-4.4" y1="-4.5" x2="-1.8" y2="-3.5" stroke="#3D2E25" strokeWidth="1" strokeLinecap="round" />
          <line x1="4.4" y1="-4.5" x2="1.8" y2="-3.5" stroke="#3D2E25" strokeWidth="1" strokeLinecap="round" />
          <circle cx="-2.8" cy="-1.8" r="1.15" fill="#3D2E25" />
          <circle cx="2.8" cy="-1.8" r="1.15" fill="#3D2E25" />
          <ellipse cx="-5.2" cy="0.3" rx="1.6" ry="1" fill="#E06B53" opacity="0.38" />
          <ellipse cx="5.2" cy="0.3" rx="1.6" ry="1" fill="#E06B53" opacity="0.38" />
          <circle cx="0" cy="1.2" r="1.35" fill="#5C4638" />

          {/* 舉起的高辨識度珊瑚橘紅小提燈 */}
          <path
            d="M 6.8 1.2 Q 10.8 0.5 11.2 -5.8"
            fill="none"
            stroke="#7A5C48"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <g transform="translate(11.2, -1.8)">
            <rect
              x="-3.6"
              y="-3.6"
              width="7.2"
              height="7.6"
              rx="3"
              fill="#E06B53"
              stroke="#FDF9F0"
              strokeWidth="1.3"
            />
            <circle cx="0" cy="0.2" r="2.1" fill="#F4B956" className="storybook-lantern-pulse" />
            <circle cx="0" cy="0.2" r="1" fill="#FDF9F0" />
            <path d="M -2.6 -3.8 L 2.6 -3.8" stroke="#7A5C48" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </g>
      )}
    </g>
  );
}

/**
 * `/air` 火力電廠：圓胖暖木水粉工坊小屋 ＋ 輕柔水彩煙雲
 */
export function StorybookThermalWorkshop({
  fuel,
  smokeDynamics,
  isFocused = false,
}: {
  fuel: '燃煤' | '燃氣' | '煤氣混燒';
  smokeDynamics: PlantSmokeDynamics;
  isFocused?: boolean;
}) {
  const roofColor = fuel === '燃氣' ? '#6D9BB3' : fuel === '煤氣混燒' ? '#B97A57' : '#A6634C';
  return (
    <g>
      {/* 柔和落地陰影 */}
      <ellipse cx="0" cy="7.2" rx="11.5" ry="3.4" fill="rgba(78, 62, 50, 0.18)" />
      {/* 柔和煙囪水彩煙雲 */}
      <g transform={`scale(${smokeDynamics.plumeScale})`} opacity={smokeDynamics.smokeOpacity}>
        <circle
          cx="4.8"
          cy="-12.5"
          r="2.8"
          fill="#FAF5EB"
          stroke="#FDF9F0"
          strokeWidth="0.8"
          className="paper-chimney-smoke"
          style={{ animationDuration: `${smokeDynamics.durationSec}s` }}
        />
        <circle
          cx="7.8"
          cy="-17"
          r="3.6"
          fill="#E5E1D8"
          stroke="#FDF9F0"
          strokeWidth="0.7"
          className="paper-chimney-smoke"
          style={{ animationDuration: `${smokeDynamics.durationSec}s`, animationDelay: '-1.1s' }}
        />
      </g>
      {/* 矮圓暖木煙囪 */}
      <rect
        x="2.6"
        y="-10.5"
        width="4.2"
        height="7.5"
        rx="1.6"
        fill="#8E6C56"
        stroke="#FDF9F0"
        strokeWidth="1.2"
      />
      {/* 圓胖奶油工坊牆身 */}
      <rect
        x="-8.2"
        y="-2.4"
        width="16.4"
        height="9.2"
        rx="3.2"
        fill="#FAF5EB"
        stroke="#FDF9F0"
        strokeWidth={isFocused ? '2.2' : '1.6'}
      />
      <rect
        x="-8.2"
        y="-2.4"
        width="16.4"
        height="9.2"
        rx="3.2"
        fill="#F4EBD9"
        stroke="#7A5C48"
        strokeWidth="0.65"
        strokeOpacity="0.5"
      />
      {/* 圓角斜屋頂 */}
      <path
        d="M -10 -1.6 Q 0 -9.2 10 -1.6 Z"
        fill={roofColor}
        stroke="#FDF9F0"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* 暖金亮燈小圓窗與木門 */}
      <circle cx="-3.4" cy="2.2" r="2" fill="#F4B956" stroke="#7A5C48" strokeWidth="0.6" />
      <rect x="1.4" y="1.4" width="3.8" height="5.2" rx="1.8" fill="#8E6C56" />
    </g>
  );
}

/**
 * `/air` 繪本版微縮地標（臺北 101 繪本燈塔 / 中部草原風車 / 高雄木船）
 */
export function StorybookMiniatureLandmark({
  kind,
  windmillDurationSec,
}: {
  kind: 'taipei101' | 'windmill' | 'harbor';
  windmillDurationSec: number;
}) {
  if (kind === 'taipei101') {
    return (
      <g>
        <ellipse cx="0" cy="4" rx="8" ry="2.6" fill="rgba(78, 62, 50, 0.18)" />
        <path
          d="M -4.2 2.5 L -3.4 -6 L -4.4 -6.4 L -3 -14.5 L -3.8 -15 L -2.2 -22 L 0 -29.5 L 2.2 -22 L 3.8 -15 L 3 -14.5 L 4.4 -6.4 L 3.4 -6 L 4.2 2.5 Z"
          fill="#8FA996"
          stroke="#FDF9F0"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="0" cy="-29.5" r="2.2" fill="#F4B956" stroke="#FDF9F0" strokeWidth="0.8" />
        <rect x="-1.2" y="-12" width="2.4" height="3.2" rx="1" fill="#F4B956" />
      </g>
    );
  }
  if (kind === 'windmill') {
    return (
      <g>
        <ellipse cx="0" cy="4.2" rx="7.5" ry="2.4" fill="rgba(78, 62, 50, 0.18)" />
        <path
          d="M -3.8 3.5 L -2.4 -13.5 L 2.4 -13.5 L 3.8 3.5 Z"
          fill="#FAF5EB"
          stroke="#FDF9F0"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M -3.8 3.5 L -2.4 -13.5 L 2.4 -13.5 L 3.8 3.5 Z"
          fill="#FAF5EB"
          stroke="#7A5C48"
          strokeWidth="0.6"
          strokeOpacity="0.45"
        />
        <circle cx="0" cy="-13.5" r="2.8" fill="#E06B53" stroke="#FDF9F0" strokeWidth="1" />
        <g transform="translate(0, -13.5)">
          <g className="paper-windmill-spin" style={{ animationDuration: `${windmillDurationSec}s` }}>
            {[0, 120, 240].map((deg) => (
              <path
                key={deg}
                d="M 0 0 C -1.8 -4.5 -1.4 -10.8 0.4 -12.6 C 2 -10.8 1.6 -4.5 0 0 Z"
                transform={`rotate(${deg})`}
                fill="#9BC3D6"
                stroke="#FDF9F0"
                strokeWidth="1"
              />
            ))}
          </g>
          <circle cx="0" cy="0" r="1.5" fill="#F4B956" />
        </g>
      </g>
    );
  }
  // harbor boat
  return (
    <g className="paper-ferry-bob">
      <ellipse cx="0" cy="4.5" rx="9" ry="2.2" fill="rgba(78, 62, 50, 0.16)" />
      <path
        d="M -8 0.5 L 8 0.5 L 5.6 4.2 L -5.6 4.2 Z"
        fill="#E06B53"
        stroke="#FDF9F0"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="-4.5" y="-3.2" width="7.5" height="3.8" rx="1.4" fill="#FAF5EB" stroke="#FDF9F0" strokeWidth="1.1" />
      <circle cx="-1.2" cy="-1.3" r="1" fill="#F4B956" />
    </g>
  );
}

/**
 * `/power` 童話繪本純 SVG 電力設施插畫（圓潤繪本風車、向日葵太陽能小屋、暖木水粉工坊、淡藍水車與微光儲能燈塔）
 */
export function StorybookPowerFacilityIcon({
  category,
  status,
  windSpinSeconds,
  solarGlowIntensity,
  pumpedMode,
  sunHaloId,
  selected = false,
}: {
  category: PowerEnergyCategory;
  status: FacilityStatus;
  windSpinSeconds: number;
  solarGlowIntensity: number;
  pumpedMode?: PumpedHydroMode;
  sunHaloId: string;
  selected?: boolean;
}) {
  const outlineWidth = selected ? '2.4' : '1.7';

  if (category === 'wind') {
    return (
      <g>
        <ellipse cx="0" cy="8.5" rx="8.5" ry="2.8" fill="rgba(78, 62, 50, 0.18)" />
        {/* 圓潤繪本風車塔 */}
        <path
          d="M -4.5 7.5 L -2.6 -10 L 2.6 -10 L 4.5 7.5 Z"
          fill="#FAF5EB"
          stroke="#FDF9F0"
          strokeWidth={outlineWidth}
          strokeLinejoin="round"
        />
        <path
          d="M -4.5 7.5 L -2.6 -10 L 2.6 -10 L 4.5 7.5 Z"
          fill="#FAF5EB"
          stroke="#7A5C48"
          strokeWidth="0.65"
          strokeOpacity="0.48"
        />
        <path d="M -3.5 -9.5 Q 0 -13.5 3.5 -9.5 Z" fill="#E06B53" stroke="#FDF9F0" strokeWidth="1" />
        <rect x="-1.4" y="2.2" width="2.8" height="4.8" rx="1.4" fill="#8E6C56" />
        <g transform="translate(0, -10.5)">
          <g
            className="paper-windmill-spin"
            style={{
              animationDuration: `${Math.max(1.8, windSpinSeconds)}s`,
            }}
          >
            {[0, 120, 240].map((deg) => (
              <path
                key={deg}
                d="M 0 0 C -2.2 -5 -1.6 -11.5 0.5 -13.5 C 2.4 -11.5 1.8 -5 0 0 Z"
                transform={`rotate(${deg})`}
                fill="#8FB7A4"
                stroke="#FDF9F0"
                strokeWidth="1.1"
              />
            ))}
          </g>
          <circle cx="0" cy="0" r="2" fill="#F4B956" stroke="#FDF9F0" strokeWidth="0.8" />
        </g>
      </g>
    );
  }

  if (category === 'solar') {
    return (
      <g>
        {solarGlowIntensity > 0.08 ? (
          <circle
            cx="0"
            cy="-2"
            r={13 + solarGlowIntensity * 7}
            fill={`url(#${sunHaloId})`}
            opacity={0.4 + solarGlowIntensity * 0.5}
          />
        ) : null}
        <ellipse cx="0" cy="8.2" rx="10.5" ry="3.2" fill="rgba(78, 62, 50, 0.18)" />
        {/* 奶油色向日葵太陽能小屋 */}
        <rect
          x="-8"
          y="-1.5"
          width="16"
          height="8.8"
          rx="3"
          fill="#FAF5EB"
          stroke="#FDF9F0"
          strokeWidth={outlineWidth}
        />
        <rect
          x="-8"
          y="-1.5"
          width="16"
          height="8.8"
          rx="3"
          fill="#FAF5EB"
          stroke="#7A5C48"
          strokeWidth="0.65"
          strokeOpacity="0.45"
        />
        {/* 太陽能板藍灰屋頂 */}
        <path
          d="M -9.8 -0.8 Q 0 -8.8 9.8 -0.8 Z"
          fill="#6E99B4"
          stroke="#FDF9F0"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* 屋頂小向日葵裝飾 */}
        <g transform="translate(0, -8.2)">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <ellipse
              key={deg}
              cx="0"
              cy="-4.2"
              rx="1.5"
              ry="2.4"
              transform={`rotate(${deg})`}
              fill="#F4B956"
              stroke="#FDF9F0"
              strokeWidth="0.5"
            />
          ))}
          <circle cx="0" cy="0" r="2.6" fill="#7A5C48" />
        </g>
        <circle cx="-3.2" cy="2.6" r="1.8" fill="#F4B956" />
        <rect x="1.5" y="1.6" width="3.6" height="5.2" rx="1.6" fill="#8E6C56" />
      </g>
    );
  }

  if (category === 'hydro_pumped') {
    const wheelColor =
      pumpedMode === 'charging' ? '#70A8C8' : pumpedMode === 'discharging' ? '#F4B956' : '#8FA996';
    return (
      <g>
        <ellipse cx="0" cy="8.5" rx="11" ry="3.2" fill="rgba(78, 62, 50, 0.18)" />
        {/* 淡藍發光水車小屋 */}
        <rect
          x="-8.5"
          y="-2"
          width="13.5"
          height="9"
          rx="2.8"
          fill="#FAF5EB"
          stroke="#FDF9F0"
          strokeWidth={outlineWidth}
        />
        <path
          d="M -10 -1.2 Q -1.8 -8.8 6.4 -1.2 Z"
          fill="#6B9FC0"
          stroke="#FDF9F0"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="-2.4" cy="2.4" r="1.8" fill="#9FD0E8" stroke="#7A5C48" strokeWidth="0.5" />
        {/* 右側旋轉木水車 */}
        <g transform="translate(7.2, 2.5)">
          <g className="paper-windmill-spin" style={{ animationDuration: '5.5s' }}>
            <circle cx="0" cy="0" r="5" fill="none" stroke={wheelColor} strokeWidth="1.8" />
            <line x1="-5" y1="0" x2="5" y2="0" stroke="#7A5C48" strokeWidth="1.1" />
            <line x1="0" y1="-5" x2="0" y2="5" stroke="#7A5C48" strokeWidth="1.1" />
          </g>
          <circle cx="0" cy="0" r="1.6" fill="#FDF9F0" stroke="#7A5C48" strokeWidth="0.6" />
        </g>
      </g>
    );
  }

  if (category === 'storage') {
    return (
      <g>
        <circle cx="0" cy="-9.5" r="9.5" fill={`url(#${sunHaloId})`} className="storybook-lantern-pulse" />
        <ellipse cx="0" cy="8.2" rx="8" ry="2.8" fill="rgba(78, 62, 50, 0.18)" />
        {/* 微光儲能燈塔 */}
        <path
          d="M -5.4 7.4 L -3.8 -7.2 L 3.8 -7.2 L 5.4 7.4 Z"
          fill="#FAF5EB"
          stroke="#FDF9F0"
          strokeWidth={outlineWidth}
          strokeLinejoin="round"
        />
        <rect x="-4.4" y="-2.2" width="8.8" height="3.2" rx="1" fill="#84B38E" />
        <rect x="-3.4" y="-11.2" width="6.8" height="4.2" rx="1.8" fill="#F4B956" stroke="#FDF9F0" strokeWidth="1.1" />
        <path d="M -4.8 -11 Q 0 -15.6 4.8 -11 Z" fill="#6F8E78" stroke="#FDF9F0" strokeWidth="1.2" />
      </g>
    );
  }

  if (category === 'nuclear' || status === 'decommissioned') {
    return (
      <g opacity="0.82">
        <ellipse cx="0" cy="7.8" rx="8.5" ry="2.6" fill="rgba(78, 62, 50, 0.14)" />
        <rect
          x="-6.8"
          y="-4.5"
          width="13.6"
          height="11.5"
          rx="3"
          fill="#E5E1DE"
          stroke="#FDF9F0"
          strokeWidth="1.6"
        />
        <path
          d="M -8 -4 Q 0 -11 8 -4 Z"
          fill="#96899E"
          stroke="#FDF9F0"
          strokeWidth="1.3"
        />
        <circle cx="0" cy="1.2" r="2.6" fill="#FAF5EB" stroke="#7A5C48" strokeWidth="0.8" />
        <path d="M 0 1.2 L 0 -0.4 M 0 1.2 L 1.4 1.2" stroke="#7A5C48" strokeWidth="0.8" strokeLinecap="round" />
      </g>
    );
  }

  // coal / gas / cogen -> 圓胖水粉工坊小屋
  const workshopRoof = category === 'gas' ? '#6D9BB3' : category === 'cogen' ? '#C48A5A' : '#A6634C';
  return (
    <g>
      <ellipse cx="0" cy="8.2" rx="11" ry="3.2" fill="rgba(78, 62, 50, 0.18)" />
      {/* 輕柔水彩雲朵 */}
      <circle
        cx="5.2"
        cy="-12.2"
        r="2.8"
        fill="#FAF5EB"
        stroke="#FDF9F0"
        strokeWidth="0.7"
        className="paper-chimney-smoke"
        style={{ animationDuration: '3.6s' }}
      />
      <rect
        x="2.8"
        y="-10"
        width="4.2"
        height="7.5"
        rx="1.6"
        fill="#8E6C56"
        stroke="#FDF9F0"
        strokeWidth="1.2"
      />
      <rect
        x="-8.2"
        y="-2.2"
        width="16.4"
        height="9.4"
        rx="3.2"
        fill="#FAF5EB"
        stroke="#FDF9F0"
        strokeWidth={outlineWidth}
      />
      <rect
        x="-8.2"
        y="-2.2"
        width="16.4"
        height="9.4"
        rx="3.2"
        fill="#F4EBD9"
        stroke="#7A5C48"
        strokeWidth="0.65"
        strokeOpacity="0.48"
      />
      <path
        d="M -10 -1.4 Q 0 -9.2 10 -1.4 Z"
        fill={workshopRoof}
        stroke="#FDF9F0"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="-3.4" cy="2.5" r="2" fill="#F4B956" stroke="#7A5C48" strokeWidth="0.55" />
      <rect x="1.6" y="1.6" width="3.8" height="5.4" rx="1.8" fill="#8E6C56" />
    </g>
  );
}
