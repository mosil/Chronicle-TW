'use client';

import React from 'react';
import type { PlantSmokeDynamics, WuxiaAirSpriteTier } from '@/lib/themes';
import type { FacilityStatus, PowerEnergyCategory, PumpedHydroMode } from '@/lib/power';

/**
 * 水墨江湖（wuxia）全頁固定宣紙氛圍大底圖（零動態、零濾鏡、pointer-events: none）：
 * - 底部超輕量宋畫多層淡墨遠山剪影與宣紙嵐氣（opacity 0.10–0.12）
 * - 左上與右下邊緣斜出細緻墨竹葉剪影，營造古畫手卷空間感且絕不干擾前景閱讀與行動效能
 */
export function WuxiaScrollBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
      data-testid="wuxia-scroll-backdrop"
    >
      {/* 左上角斜出淡墨竹枝與修長竹葉剪影 */}
      <svg
        viewBox="0 0 280 250"
        className="absolute -left-2 -top-2 h-48 w-56 opacity-[0.11] sm:h-60 sm:w-72"
        preserveAspectRatio="xMinYMin meet"
      >
        {/* 主竹竿（帶竹節斷頓筆意） */}
        <path
          d="M 18 -6 Q 36 48 56 108 M 57 113 Q 72 152 86 196"
          fill="none"
          stroke="#1F2426"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line x1="51" y1="110" x2="63" y2="108" stroke="#1F2426" strokeWidth="2.4" strokeLinecap="round" />
        {/* 細斜竹枝 */}
        <path
          d="M 42 68 Q 92 60 148 76 M 66 136 Q 112 128 160 144 M 26 24 Q 76 14 128 24"
          fill="none"
          stroke="#2A3033"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* 撇捺水墨竹葉群（上枝） */}
        <path d="M 86 18 C 114 8 142 12 162 22 C 138 24 112 24 86 18 Z" fill="#1F2426" />
        <path d="M 108 20 C 128 32 146 48 156 64 C 134 52 118 38 108 20 Z" fill="#3A4745" />
        <path d="M 62 22 C 82 36 96 54 104 72 C 84 58 70 42 62 22 Z" fill="#4D7A6E" opacity="0.82" />
        {/* 中枝修長竹葉 */}
        <path d="M 96 66 C 130 50 166 52 196 64 C 164 68 128 70 96 66 Z" fill="#1F2426" />
        <path d="M 122 70 C 154 76 182 92 204 112 C 174 100 144 88 122 70 Z" fill="#2A3033" />
        <path d="M 142 74 C 156 96 164 118 166 140 C 152 120 144 98 142 74 Z" fill="#4D7A6E" opacity="0.78" />
        <path d="M 76 72 C 92 94 102 116 106 138 C 90 118 80 96 76 72 Z" fill="#3A4745" />
        {/* 下枝疏竹葉 */}
        <path d="M 106 132 C 138 124 170 128 196 142 C 166 142 134 140 106 132 Z" fill="#2A3033" />
        <path d="M 124 138 C 142 158 152 180 156 202 C 138 184 128 162 124 138 Z" fill="#4D7A6E" opacity="0.72" />
        <path d="M 62 146 C 42 166 24 188 12 212 C 32 194 48 172 62 146 Z" fill="#3A4745" opacity="0.85" />
      </svg>

      {/* 右下角呼應淡墨竹影 */}
      <svg
        viewBox="0 0 280 240"
        className="absolute -bottom-2 -right-2 h-44 w-56 opacity-[0.10] sm:h-56 sm:w-72"
        preserveAspectRatio="xMaxYMax meet"
      >
        <path
          d="M 264 246 Q 244 192 224 134 M 222 128 Q 208 88 194 46"
          fill="none"
          stroke="#1F2426"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line x1="216" y1="131" x2="229" y2="133" stroke="#1F2426" strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M 234 168 Q 186 160 134 172 M 212 104 Q 168 96 124 110"
          fill="none"
          stroke="#2A3033"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path d="M 190 162 C 154 148 118 150 88 164 C 122 166 156 168 190 162 Z" fill="#1F2426" />
        <path d="M 164 168 C 134 180 108 198 88 218 C 118 206 144 190 164 168 Z" fill="#3A4745" />
        <path d="M 176 102 C 142 90 110 94 82 108 C 114 110 146 108 176 102 Z" fill="#2A3033" />
        <path d="M 152 106 C 134 126 124 148 118 170 C 136 152 146 130 152 106 Z" fill="#4D7A6E" opacity="0.78" />
        <path d="M 200 72 C 180 54 162 34 150 14 C 172 30 188 50 200 72 Z" fill="#4D7A6E" opacity="0.72" />
      </svg>

      {/* 頁面底部宋畫多層淡墨遠山剪影與宣紙雲嵐 */}
      <svg
        viewBox="0 0 1440 240"
        className="absolute inset-x-0 bottom-0 h-44 w-full opacity-[0.11] sm:h-56"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="wx-bg-mtn-far" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#5B7B8C" stopOpacity="0.65" />
            <stop offset="72%" stopColor="#8D989C" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#E9E1D2" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="wx-bg-mtn-mid" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3D645B" stopOpacity="0.75" />
            <stop offset="76%" stopColor="#5B7B8C" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#E9E1D2" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="wx-bg-mtn-near" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1F2426" stopOpacity="0.72" />
            <stop offset="68%" stopColor="#4A5357" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#E9E1D2" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* 最遠層淡墨山巒 */}
        <path
          d="M 0 176 Q 110 108 232 138 Q 348 76 476 124 Q 612 58 756 116 Q 902 68 1044 122 Q 1188 74 1318 118 Q 1386 102 1440 124 L 1440 240 L 0 240 Z"
          fill="url(#wx-bg-mtn-far)"
        />
        {/* 中景石綠花青疊嶂 */}
        <path
          d="M 0 194 Q 148 134 294 166 Q 430 112 582 158 Q 736 102 894 152 Q 1054 114 1212 160 Q 1336 132 1440 162 L 1440 240 L 0 240 Z"
          fill="url(#wx-bg-mtn-mid)"
        />
        {/* 近景低伏墨崗與山腰白霧留白 */}
        <path
          d="M 0 214 Q 190 172 376 198 Q 560 162 744 196 Q 942 164 1140 198 Q 1300 176 1440 198 L 1440 240 L 0 240 Z"
          fill="url(#wx-bg-mtn-near)"
        />
      </svg>
    </div>
  );
}

/**
 * 水墨江湖（wuxia）地圖四角古典墨線回紋／折角書角裝飾（零濾鏡純向量）
 */
export function WuxiaScrollCornerFretwork({
  mapWidth,
  mapHeight,
}: {
  mapWidth: number;
  mapHeight: number;
}) {
  const corners = [
    { tx: 14, ty: 14, sx: 1, sy: 1 },
    { tx: mapWidth - 14, ty: 14, sx: -1, sy: 1 },
    { tx: 14, ty: mapHeight - 14, sx: 1, sy: -1 },
    { tx: mapWidth - 14, ty: mapHeight - 14, sx: -1, sy: -1 },
  ];
  return (
    <g className="pointer-events-none" opacity="0.82" aria-hidden="true">
      {corners.map((corner, idx) => (
        <g
          key={idx}
          transform={`translate(${corner.tx}, ${corner.ty}) scale(${corner.sx}, ${corner.sy})`}
        >
          {/* 外粗折角墨線 */}
          <path
            d="M 0 24 L 0 0 L 24 0"
            fill="none"
            stroke="#2A3033"
            strokeWidth="1.75"
            strokeLinecap="square"
          />
          {/* 內細古典回紋曲折 */}
          <path
            d="M 4 17 L 4 4 L 17 4 M 4 11 L 9 11 L 9 7 L 13 7"
            fill="none"
            stroke="#6E7470"
            strokeWidth="0.9"
            strokeLinecap="square"
          />
        </g>
      ))}
    </g>
  );
}

/**
 * 水墨江湖（wuxia）中央山脈山腰留白雲嵐帶（襯托青綠潑墨群峰層次）
 */
export function WuxiaMountainMistBands({ mapId }: { mapId: string }) {
  return (
    <g className="pointer-events-none" aria-hidden="true">
      <path
        d="M 358 248 Q 394 236 430 244 Q 450 249 468 242"
        fill="none"
        stroke={`url(#${mapId}-wx-mist-band)`}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M 332 362 Q 368 349 406 358 Q 428 363 446 355"
        fill="none"
        stroke={`url(#${mapId}-wx-mist-band)`}
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M 318 476 Q 350 466 382 473 Q 402 478 418 471"
        fill="none"
        stroke={`url(#${mapId}-wx-mist-band)`}
        strokeWidth="8.5"
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * 水墨江湖（wuxia）宋明宣紙輕量 SVG 共用 <defs>：
 * - 宣紙微黃漸層底色 (#F7F3E8 -> #E4DAC7) 與古宣紙邊緣淡墨暈邊
 * - 宋畫古典水波紋 <pattern>（零 feTurbulence、零逐路徑重濾鏡，行動端縮放 60fps 零閃爍）
 * - 6 級空品與電力縣市「內濃外淡」青綠／礦物水墨暈染徑向漸層
 * - 青綠潑墨疊嶂（深石綠 #24423C ＋ 石綠 #4D7A6E ＋ 花青 #5B7B8C）與山腰白霧漸層
 */
export function WuxiaMapDefs({ mapId }: { mapId: string }) {
  return (
    <>
      {/* 宋明古宣紙畫卷底色 */}
      <radialGradient id={`${mapId}-wx-paper`} cx="46%" cy="38%" r="78%">
        <stop offset="0%" stopColor="#F7F3E8" />
        <stop offset="58%" stopColor="#EFE8DA" />
        <stop offset="100%" stopColor="#E3D9C6" />
      </radialGradient>

      {/* 宣紙畫卷四周淡墨暈邊 */}
      <radialGradient id={`${mapId}-wx-edge-wash`} cx="50%" cy="48%" r="68%">
        <stop offset="68%" stopColor="#F3EEE3" stopOpacity="0" />
        <stop offset="92%" stopColor="#7C8583" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#2A3033" stopOpacity="0.16" />
      </radialGradient>

      {/* 縣市內濃外淡墨韻疊層（輕量徑向漸層，零 feTurbulence 濾鏡） */}
      <radialGradient id={`${mapId}-wx-wash`} cx="48%" cy="46%" r="64%">
        <stop offset="0%" stopColor="#1C2A27" stopOpacity="0.15" />
        <stop offset="56%" stopColor="#1C2A27" stopOpacity="0.02" />
        <stop offset="100%" stopColor="#F6F2E8" stopOpacity="0.34" />
      </radialGradient>

      {/* 6 級空品青綠／礦物「內濃外淡」水墨暈染填色（僅於藝術水墨色階使用） */}
      <radialGradient id={`${mapId}-wx-air-0`} cx="48%" cy="46%" r="66%">
        <stop offset="0%" stopColor="#4F7E70" />
        <stop offset="62%" stopColor="#6F9A8B" />
        <stop offset="100%" stopColor="#A9C1B6" />
      </radialGradient>
      <radialGradient id={`${mapId}-wx-air-1`} cx="48%" cy="46%" r="66%">
        <stop offset="0%" stopColor="#C1A55D" />
        <stop offset="62%" stopColor="#D5BD7E" />
        <stop offset="100%" stopColor="#E7D8B2" />
      </radialGradient>
      <radialGradient id={`${mapId}-wx-air-2`} cx="48%" cy="46%" r="66%">
        <stop offset="0%" stopColor="#B8713C" />
        <stop offset="62%" stopColor="#CE8C57" />
        <stop offset="100%" stopColor="#E1B58F" />
      </radialGradient>
      <radialGradient id={`${mapId}-wx-air-3`} cx="48%" cy="46%" r="66%">
        <stop offset="0%" stopColor="#9C2C21" />
        <stop offset="62%" stopColor="#B83B2E" />
        <stop offset="100%" stopColor="#D47469" />
      </radialGradient>
      <radialGradient id={`${mapId}-wx-air-4`} cx="48%" cy="46%" r="66%">
        <stop offset="0%" stopColor="#56394C" />
        <stop offset="62%" stopColor="#6F4E62" />
        <stop offset="100%" stopColor="#9B7E8F" />
      </radialGradient>
      <radialGradient id={`${mapId}-wx-air-5`} cx="48%" cy="46%" r="66%">
        <stop offset="0%" stopColor="#282022" />
        <stop offset="62%" stopColor="#3E3336" />
        <stop offset="100%" stopColor="#6B5E61" />
      </radialGradient>

      {/* /power 預設水墨島嶼宣紙淡青底暈 */}
      <radialGradient id={`${mapId}-wx-pwr-land`} cx="48%" cy="46%" r="66%">
        <stop offset="0%" stopColor="#DDD5C3" />
        <stop offset="64%" stopColor="#EAE2D2" />
        <stop offset="100%" stopColor="#F3EDE0" />
      </radialGradient>

      {/* 青綠潑墨山脈疊嶂（石綠＋花青） */}
      <linearGradient id={`${mapId}-wx-ridge`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#3E6E62" stopOpacity="0.72" />
        <stop offset="52%" stopColor="#527789" stopOpacity="0.54" />
        <stop offset="100%" stopColor="#8D989C" stopOpacity="0.26" />
      </linearGradient>

      {/* 次層深青綠疊嶂 */}
      <linearGradient id={`${mapId}-wx-ridge-deep`} x1="12%" y1="0%" x2="88%" y2="100%">
        <stop offset="0%" stopColor="#1F3E38" stopOpacity="0.74" />
        <stop offset="55%" stopColor="#3A665C" stopOpacity="0.48" />
        <stop offset="100%" stopColor="#5B7B8C" stopOpacity="0.22" />
      </linearGradient>

      {/* 山腰宣紙白霧漸層帶 */}
      <linearGradient id={`${mapId}-wx-mist-band`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#F6F2E8" stopOpacity="0" />
        <stop offset="28%" stopColor="#F6F2E8" stopOpacity="0.78" />
        <stop offset="72%" stopColor="#F6F2E8" stopOpacity="0.74" />
        <stop offset="100%" stopColor="#F6F2E8" stopOpacity="0" />
      </linearGradient>

      {/* 宋畫古典細膩淡墨水波紋（海域留白專用，零重濾鏡） */}
      <pattern
        id={`${mapId}-wx-song-waves`}
        width="52"
        height="26"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M 0 13 Q 13 7.5 26 13 T 52 13"
          fill="none"
          stroke="#6A767A"
          strokeWidth="0.6"
          opacity="0.14"
        />
        <path
          d="M 6 17.5 Q 16 13.5 26 17.5 M 32 17.5 Q 42 13.5 52 17.5"
          fill="none"
          stroke="#8D989C"
          strokeWidth="0.45"
          opacity="0.12"
        />
        <path
          d="M 13 25 Q 26 19.5 39 25"
          fill="none"
          stroke="#5B7B8C"
          strokeWidth="0.5"
          opacity="0.11"
        />
      </pattern>

      {/* 單層極輕量宣紙長纖維紋理（純向量細線，絕不使用 feTurbulence） */}
      <pattern
        id={`${mapId}-wx-paper-grain`}
        width="32"
        height="32"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M 2 7 Q 10 6.2 18 7.2 M 14 21 Q 22 20.4 30 21.3"
          fill="none"
          stroke="#4A5357"
          strokeWidth="0.38"
          opacity="0.065"
        />
        <path
          d="M 6 27 Q 12 26.5 19 27.1"
          fill="none"
          stroke="#8D989C"
          strokeWidth="0.32"
          opacity="0.06"
        />
        <circle cx="8" cy="14" r="0.55" fill="#4A5357" opacity="0.05" />
        <circle cx="25" cy="11" r="0.5" fill="#B5A894" opacity="0.12" />
      </pattern>

      {/* 淡墨霧暈（無高斯模糊濾鏡，純徑向漸層） */}
      <radialGradient id={`${mapId}-wx-mist-halo`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#4A5357" stopOpacity="0.34" />
        <stop offset="62%" stopColor="#8D989C" stopOpacity="0.14" />
        <stop offset="100%" stopColor="#8D989C" stopOpacity="0" />
      </radialGradient>

      {/* 曦光暖赭淡暈（供太陽能觀日臺使用，低彩度無霓虹） */}
      <radialGradient id={`${mapId}-wx-sun-wash`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#C99B49" stopOpacity="0.48" />
        <stop offset="62%" stopColor="#D5BD7E" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#D5BD7E" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

/**
 * 遠景淡墨雲嵐與留白水波（模擬古畫卷四周留白意境）
 */
export function WuxiaInkMistClouds() {
  return (
    <g className="pointer-events-none" opacity="0.45" aria-hidden="true">
      {/* 右上淡墨山嵐捲雲 */}
      <path
        d="M 412 72 Q 432 61 452 69 Q 468 62 486 73 Q 466 80 444 77 Q 426 81 412 72 Z"
        fill="#8D989C"
        opacity="0.36"
      />
      <path
        d="M 420 79 Q 446 74 474 80"
        fill="none"
        stroke="#5B7B8C"
        strokeWidth="0.9"
        strokeDasharray="10 4 4 3"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* 右中遠海枯筆飛白雲煙 */}
      <path
        d="M 484 214 Q 505 204 528 212 Q 542 208 552 216 Q 530 223 508 219 Q 492 222 484 214 Z"
        fill="#8D989C"
        opacity="0.3"
      />
      {/* 左下海峽淡墨煙嵐 */}
      <path
        d="M 146 474 Q 168 463 190 471 Q 204 467 216 476 Q 194 483 170 480 Q 154 482 146 474 Z"
        fill="#8D989C"
        opacity="0.28"
      />
    </g>
  );
}

/**
 * 畫卷留白邊角之古典直式硃砂閒章（如「島嶼氣息」、「島嶼電流」），
 * 嚴格置於遠離屏東本島、離島框、司南羅盤與底部 HUD 之微縮留白處
 */
export function WuxiaCornerSeal({
  mapWidth,
  mapHeight,
  text = '島嶼畫卷',
}: {
  mapWidth: number;
  mapHeight: number;
  text?: string;
}) {
  const chars = Array.from(text).slice(0, 4);
  const displayChars = chars.length === 4 ? chars : ['島', '嶼', '畫', '卷'];
  return (
    <g
      className="pointer-events-none"
      transform={`translate(${mapWidth - 42}, ${mapHeight - 102})`}
      opacity="0.88"
      aria-hidden="true"
      data-testid="wuxia-vertical-leisure-seal"
    >
      {/* 手工印泥底色與細微殘缺邊緣 */}
      <rect
        x="0"
        y="0"
        width="22"
        height="68"
        rx="1.2"
        fill="#B83B2E"
        stroke="#8C261C"
        strokeWidth="1.2"
      />
      {/* 內層白文雙細框 */}
      <rect
        x="2.2"
        y="2.2"
        width="17.6"
        height="63.6"
        rx="0.6"
        fill="none"
        stroke="#FAF5EA"
        strokeWidth="0.75"
        strokeOpacity="0.82"
      />
      {/* 手工石刻斑駁微點 */}
      <circle cx="3.2" cy="18" r="0.65" fill="#F3EEE3" opacity="0.45" />
      <circle cx="19" cy="46" r="0.7" fill="#F3EEE3" opacity="0.4" />
      <circle cx="17.5" cy="11" r="0.55" fill="#F3EEE3" opacity="0.35" />
      {displayChars.map((ch, idx) => (
        <text
          key={`${ch}-${idx}`}
          x="11"
          y={15 + idx * 14.5}
          textAnchor="middle"
          fontSize="10.2"
          fontWeight="700"
          fontFamily="var(--font-wuxia-kai)"
          fill="#FAF5EA"
        >
          {ch}
        </text>
      ))}
    </g>
  );
}

/**
 * `/air` 水墨江湖四級空品角色與墨霧意象：
 * - good（清新）：竹笠飛燕／竹林獨行俠（戴斗笠俠影＋掠空水墨飛燕＋石綠竹葉）
 * - moderate（普通）：紙扇過客（墨衣旅人輕搖宣紙摺扇）
 * - sensitive（留意）：掩袖旅人（寬袖掩口避薄煙之江湖行者）
 * - unhealthy（警示）：烏雲墨霧＋硃砂「毒瘴」方印
 */
export function WuxiaAirSprite({
  tier,
  mistHaloId,
}: {
  tier: WuxiaAirSpriteTier;
  mistHaloId: string;
}) {
  return (
    <g className="wuxia-swallow-drift" data-testid={`wuxia-air-sprite-${tier}`}>
      {/* 宣紙柔和淡墨接地暈 */}
      <ellipse cx="0" cy="11.5" rx="10" ry="2.8" fill="#4A5357" opacity="0.16" />

      {tier === 'good' ? (
        /* 清新：竹笠飛燕／竹林獨行俠 */
        <g>
          {/* 襯底宣紙留白圓暈（確保在彩色縣市上清晰可辨） */}
          <circle cx="0" cy="-1" r="11.2" fill="#F3EEE3" fillOpacity="0.86" stroke="#4D7A6E" strokeWidth="0.85" strokeDasharray="3 2" />
          {/* 石綠竹葉雙撇 */}
          <path
            d="M -9.2 7.2 Q -7.2 1.2 -5.5 -3.5"
            fill="none"
            stroke="#4D7A6E"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          <path d="M -6.8 0.6 C -11 -1.8 -12.6 -0.2 -8.2 2.4 Z" fill="#4D7A6E" />
          <path d="M -5.8 -2.8 C -9.6 -6.2 -11 -4.4 -6.8 -1.4 Z" fill="#5B7B8C" />

          {/* 獨行俠墨色披風與竹斗笠 */}
          <path
            d="M -5.5 8.8 C -5.2 2.8 -3.2 -0.5 0 -0.8 C 3.2 -0.5 5.4 3 5.8 8.8 Z"
            fill="#1F2426"
            stroke="#F3EEE3"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <path
            d="M -2.2 1.5 L 1.6 8.2"
            stroke="#4D7A6E"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          {/* 寬簷竹笠（濃墨笠緣與枯筆紋理） */}
          <path
            d="M -9.8 -2.3 Q 0 -8.8 9.8 -2.3 Q 0 -0.1 -9.8 -2.3 Z"
            fill="#D8C8A4"
            stroke="#1C2124"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d="M -6.2 -2.6 Q 0 -6.2 6.2 -2.6" fill="none" stroke="#7A6540" strokeWidth="0.75" />
          <path d="M -8.6 -2.2 Q 0 -0.8 8.6 -2.2" fill="none" stroke="#1C2124" strokeWidth="0.65" opacity="0.75" />

          {/* 掠空水墨飛燕（俐落焦墨撇鋒） */}
          <g transform="translate(8.4, -8.8)">
            <path
              d="M -5.8 2.0 Q -1.6 -3.0 0.5 -0.4 Q 3.0 -3.4 7.0 -0.8 Q 2.6 0.8 0.4 1.3 Q -1.6 0.9 -5.8 2.0 Z"
              fill="#1C2124"
            />
            <path d="M -2.8 1.4 L -6.2 3.5 M -1.0 1.5 L -3.6 4.2" stroke="#1C2124" strokeWidth="0.95" strokeLinecap="round" />
          </g>
        </g>
      ) : tier === 'moderate' ? (
        /* 普通：紙扇過客 */
        <g>
          <circle cx="0" cy="-1" r="11" fill="#F3EEE3" fillOpacity="0.86" stroke="#5B7B8C" strokeWidth="0.85" strokeDasharray="3 2" />
          {/* 寬袍長衫 */}
          <path
            d="M -6.2 8.8 C -5.6 2.5 -3.6 -0.8 0 -1 C 3.6 -0.8 5.6 2.5 6.2 8.8 Z"
            fill="#4A5357"
            stroke="#F3EEE3"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
          {/* 素雅墨髮書生頭與束冠 */}
          <circle cx="0" cy="-4.6" r="3.4" fill="#F3EEE3" stroke="#1F2426" strokeWidth="0.95" />
          <path d="M -3.2 -5.4 Q 0 -9 3.2 -5.4 Z" fill="#1F2426" />
          <rect x="-1.4" y="-9.2" width="2.8" height="1.8" rx="0.6" fill="#5B7B8C" />
          {/* 手持展開宣紙摺扇 */}
          <g transform="translate(6.6, 1.2) rotate(-18)">
            <path
              d="M 0 3.2 L -5.6 -3.2 A 8 8 0 0 1 5.6 -3.2 Z"
              fill="#F6F2E8"
              stroke="#1F2426"
              strokeWidth="0.95"
              strokeLinejoin="round"
            />
            <path d="M -3.8 -1.4 Q 0 -3.2 3.8 -1.4" fill="none" stroke="#4D7A6E" strokeWidth="1" />
            <line x1="0" y1="3.2" x2="-2.2" y2="-2.4" stroke="#8D989C" strokeWidth="0.55" />
            <line x1="0" y1="3.2" x2="2.2" y2="-2.4" stroke="#8D989C" strokeWidth="0.55" />
          </g>
        </g>
      ) : tier === 'sensitive' ? (
        /* 留意：掩袖旅人 */
        <g>
          <circle cx="0" cy="-1" r="11.2" fill="#F3EEE3" fillOpacity="0.88" stroke="#A67648" strokeWidth="0.9" strokeDasharray="3 2" />
          {/* 飄來之淡墨薄煙 */}
          <path
            d="M -12.5 -2.2 Q -8.8 -5 -5.4 -2.8 Q -8.2 -0.2 -12.5 -2.2 Z"
            fill="#8D989C"
            opacity="0.68"
          />
          <path
            d="M -11.5 2.4 Q -7.8 0.4 -4.8 2.2"
            fill="none"
            stroke="#8D989C"
            strokeWidth="1"
            strokeLinecap="round"
          />
          {/* 墨衣旅人與高舉掩口寬袖 */}
          <path
            d="M -5.8 8.8 C -5.2 2.4 -3.2 -0.8 0.4 -0.8 C 4 -0.8 5.8 2.6 6.2 8.8 Z"
            fill="#3C4549"
            stroke="#F3EEE3"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <circle cx="0.4" cy="-4.6" r="3.4" fill="#F3EEE3" stroke="#1F2426" strokeWidth="0.95" />
          <path d="M -2.8 -5.4 Q 0.4 -8.8 3.6 -5.4 Z" fill="#1F2426" />
          {/* 寬袖掩鼻弧筆 */}
          <path
            d="M 4.4 1.6 C 3.2 -2.6 -0.8 -4.4 -4.6 -2.6 C -4.2 0.2 -1.2 1.8 3.6 2.8 Z"
            fill="#5B7B8C"
            stroke="#1F2426"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* 右側微點赭色提醒印記 */}
          <circle cx="8.6" cy="-6.8" r="2" fill="#CE8C57" stroke="#F3EEE3" strokeWidth="0.8" />
        </g>
      ) : (
        /* 警示：烏雲墨霧＋硃砂「毒瘴」方印 */
        <g>
          {/* 濃墨暈染底暈 */}
          <circle cx="-1" cy="-1" r="14" fill={`url(#${mistHaloId})`} />
          {/* 翻湧烏雲墨霧 */}
          <path
            d="M -11.8 4.4 C -14 1.8 -12.8 -3 -8.8 -4 C -7.4 -8.2 -1.8 -9.4 2.2 -7 C 6.2 -7.6 9.8 -4.2 8.8 -0.2 C 11 2.4 8.6 6.8 4.8 7 L -8.6 7 C -10.8 6.8 -12.4 5.6 -11.8 4.4 Z"
            fill="#2A3134"
            stroke="#F3EEE3"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M -8.6 2.2 C -6.4 -0.4 -2 -0.8 0.8 1.2 C 3.4 -0.4 6.6 0.6 7.4 3.4"
            fill="none"
            stroke="#8D989C"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          {/* 枯筆飛白墨霧絲 */}
          <path
            d="M -13.5 8.5 Q -6 6.8 1 8.8 T 12 7.8"
            fill="none"
            stroke="#4A5357"
            strokeWidth="1"
            strokeDasharray="5 2.5"
            strokeLinecap="round"
          />
          {/* 古典銳角雙框硃砂「毒瘴」小方印 */}
          <g transform="translate(3.2, -13.2)">
            <rect
              x="0"
              y="0"
              width="13.4"
              height="13.4"
              rx="0.8"
              fill="#B83B2E"
              stroke="#8C261C"
              strokeWidth="0.95"
            />
            <rect
              x="1.4"
              y="1.4"
              width="10.6"
              height="10.6"
              rx="0.4"
              fill="none"
              stroke="#FAF5EA"
              strokeWidth="0.6"
              strokeOpacity="0.85"
            />
            <text
              x="6.7"
              y="6.0"
              textAnchor="middle"
              fontSize="5.2"
              fontWeight="700"
              fontFamily="var(--font-wuxia-kai)"
              fill="#FAF5EA"
            >
              毒
            </text>
            <text
              x="6.7"
              y="11.2"
              textAnchor="middle"
              fontSize="5.2"
              fontWeight="700"
              fontFamily="var(--font-wuxia-kai)"
              fill="#FAF5EA"
            >
              瘴
            </text>
          </g>
        </g>
      )}
    </g>
  );
}

/**
 * `/air` 火力電廠：江湖鑄劍打鐵坊（飛簷黑瓦＋爐火微赤＋淡墨炊煙）
 */
export function WuxiaForgeWorkshop({
  fuel,
  smokeDynamics,
  isFocused = false,
  isHighLoad = false,
}: {
  fuel: '燃煤' | '燃氣' | '煤氣混燒';
  smokeDynamics: PlantSmokeDynamics;
  isFocused?: boolean;
  isHighLoad?: boolean;
}) {
  const roofColor = fuel === '燃氣' ? '#3E5B6B' : fuel === '煤氣混燒' ? '#4A5357' : '#252B2E';
  const hearthColor = fuel === '燃氣' ? '#5B7B8C' : '#B83B2E';
  return (
    <g>
      <ellipse cx="0" cy="7.4" rx="11.5" ry="3" fill="#1F2426" opacity="0.16" />
      {/* 淡墨炊煙緩升 */}
      <g transform={`scale(${smokeDynamics.plumeScale})`} opacity={smokeDynamics.smokeOpacity}>
        <path
          d="M 4.4 -10.5 Q 2.2 -14 5.4 -17.5 Q 8.4 -20.5 6.4 -24"
          fill="none"
          stroke={isHighLoad ? '#2E3436' : '#4A5357'}
          strokeWidth={isHighLoad ? '2.4' : '2.1'}
          strokeLinecap="round"
          strokeDasharray="6 3"
          className="wuxia-ink-smoke"
          style={{ animationDuration: `${smokeDynamics.durationSec}s` }}
        />
        <circle
          cx="7.4"
          cy="-16.5"
          r={isHighLoad ? '2.7' : '2.4'}
          fill="#8D989C"
          opacity="0.55"
          className="wuxia-ink-smoke"
          style={{ animationDuration: `${smokeDynamics.durationSec}s`, animationDelay: '-1.2s' }}
        />
        {isHighLoad && (
          <circle
            cx="5.6"
            cy="-13.5"
            r="1.3"
            fill={hearthColor}
            opacity="0.88"
            className="wuxia-ink-smoke"
            style={{ animationDuration: `${smokeDynamics.durationSec}s`, animationDelay: '-0.6s' }}
          />
        )}
      </g>
      {/* 磚石煙囪 */}
      <rect
        x="2.8"
        y="-10.5"
        width="3.6"
        height="7.5"
        rx="0.8"
        fill="#4A5357"
        stroke="#F3EEE3"
        strokeWidth="0.9"
      />
      {/* 白灰坊牆與木柱 */}
      <rect
        x="-8.2"
        y="-2.2"
        width="16.4"
        height="9"
        rx="1.2"
        fill="#F3EEE3"
        stroke={isFocused ? '#B83B2E' : '#1F2426'}
        strokeWidth={isFocused ? '1.6' : '1.1'}
      />
      {/* 飛簷翹角焦墨黑瓦屋頂（強化水墨頓筆飛簷） */}
      <path
        d="M -12.2 -1.6 Q -6.4 -4.8 0 -8.8 Q 6.4 -4.8 12.2 -1.6 Q 5.6 -2.6 0 -2.4 Q -5.6 -2.6 -12.2 -1.6 Z"
        fill={roofColor}
        stroke="#1C2124"
        strokeWidth="0.95"
        strokeLinejoin="round"
      />
      <path d="M -8.5 -3.6 Q 0 -6.4 8.5 -3.6" fill="none" stroke="#F3EEE3" strokeWidth="0.55" opacity="0.62" />
      {/* 鑄劍爐口微赤火光（啞光硃砂，零霓虹） */}
      <path
        d="M -4.2 6.8 L -4.2 2.4 A 2.6 2.6 0 0 1 1 2.4 L 1 6.8 Z"
        fill={hearthColor}
        stroke="#1C2124"
        strokeWidth="0.8"
      />
      {/* 門側鐵砧小剪影 */}
      <path d="M 3 5.2 L 6.4 5.2 L 5.6 6.8 L 3.5 6.8 Z" fill="#1C2124" />
    </g>
  );
}

/**
 * `/air` 水墨版微縮地標（北部青綠寶塔 / 中部古風帆布風車 / 高雄水墨扁舟）
 */
export function WuxiaMiniatureLandmark({
  kind,
  windmillDurationSec,
}: {
  kind: 'taipei101' | 'windmill' | 'harbor';
  windmillDurationSec: number;
}) {
  if (kind === 'taipei101') {
    /* 青綠寶塔（呼應水墨封面北部古塔意象） */
    return (
      <g>
        <ellipse cx="0" cy="4.2" rx="8.5" ry="2.4" fill="#1F2426" opacity="0.16" />
        {/* 三層青綠塔身與飛簷 */}
        <rect x="-4.2" y="-5.5" width="8.4" height="8.5" fill="#F3EEE3" stroke="#1F2426" strokeWidth="0.95" />
        <path d="M -7.4 -5 Q 0 -9.4 7.4 -5 Z" fill="#4D7A6E" stroke="#1F2426" strokeWidth="0.85" />
        <rect x="-3.1" y="-13" width="6.2" height="5.8" fill="#F3EEE3" stroke="#1F2426" strokeWidth="0.9" />
        <path d="M -6 -12.6 Q 0 -16.8 6 -12.6 Z" fill="#5B7B8C" stroke="#1F2426" strokeWidth="0.85" />
        <rect x="-2" y="-19.5" width="4" height="4.8" fill="#F3EEE3" stroke="#1F2426" strokeWidth="0.85" />
        <path d="M -4.6 -19.2 Q 0 -24.2 4.6 -19.2 Z" fill="#4D7A6E" stroke="#1F2426" strokeWidth="0.85" />
        {/* 塔剎硃砂頂點 */}
        <line x1="0" y1="-24" x2="0" y2="-28.8" stroke="#1F2426" strokeWidth="1.1" />
        <circle cx="0" cy="-29.2" r="1.6" fill="#B83B2E" />
      </g>
    );
  }
  if (kind === 'windmill') {
    /* 古風木構風帆風車 */
    return (
      <g>
        <ellipse cx="0" cy="4.4" rx="7.5" ry="2.2" fill="#1F2426" opacity="0.16" />
        <path
          d="M -3.8 3.6 L -1.8 -13.5 L 1.8 -13.5 L 3.8 3.6 Z"
          fill="#E9E1D2"
          stroke="#1F2426"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <line x1="-2.4" y1="-4.5" x2="2.4" y2="-4.5" stroke="#4A5357" strokeWidth="0.7" />
        <g transform="translate(0, -13.2)">
          <g className="paper-windmill-spin" style={{ animationDuration: `${windmillDurationSec}s` }}>
            {[0, 90, 180, 270].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <line x1="0" y1="0" x2="0" y2="-11.5" stroke="#1F2426" strokeWidth="0.95" />
                <path
                  d="M 0.4 -2.2 L 4.2 -3.6 L 3.6 -10.8 L 0.4 -10.5 Z"
                  fill="#F6F2E8"
                  stroke="#4A5357"
                  strokeWidth="0.75"
                />
              </g>
            ))}
          </g>
          <circle cx="0" cy="0" r="1.7" fill="#B83B2E" stroke="#F3EEE3" strokeWidth="0.6" />
        </g>
      </g>
    );
  }
  /* 高雄港水墨扁舟 */
  return (
    <g className="paper-ferry-bob">
      <ellipse cx="0" cy="4.5" rx="9" ry="2" fill="#5B7B8C" opacity="0.2" />
      <path
        d="M -9.2 0.8 Q 0 5.2 9.2 0.8 Q 6.4 3.4 -6.4 3.4 Z"
        fill="#1F2426"
        stroke="#F3EEE3"
        strokeWidth="0.7"
      />
      {/* 竹篷船艙 */}
      <path
        d="M -4.2 1.2 Q -0.5 -3.6 3.8 1.2 Z"
        fill="#E9E1D2"
        stroke="#1F2426"
        strokeWidth="0.85"
      />
      <circle cx="-5.8" cy="0.2" r="1.1" fill="#B83B2E" />
    </g>
  );
}

/**
 * `/power` 水墨江湖專屬純 SVG 電力設施插畫：
 * - wind: 古風風帆風車（木構骨架＋宣紙布帆）
 * - hydro_pumped: 古風木水車（山溪水輪＋青瓦亭屋）
 * - coal / gas / cogen: 江湖鑄劍打鐵坊（飛簷黑瓦＋微煙墨縷）
 * - storage: 青綠寶塔（三層石綠飛簷＋硃砂塔尖）
 * - solar: 曦光觀日臺（宣紙日輪＋飛簷亭臺）
 * - nuclear: 封印石閣塔（靜止古碑閣＋硃砂封印點）
 */
export function WuxiaPowerFacilityIcon({
  category,
  status,
  windSpinSeconds,
  solarGlowIntensity,
  pumpedMode,
  sunWashId,
  selected = false,
}: {
  category: PowerEnergyCategory;
  status: FacilityStatus;
  windSpinSeconds: number;
  solarGlowIntensity: number;
  pumpedMode?: PumpedHydroMode;
  sunWashId: string;
  selected?: boolean;
}) {
  const strokeMain = selected ? '#B83B2E' : '#1F2426';
  const strokeW = selected ? '1.45' : '1.05';

  if (category === 'wind') {
    return (
      <g>
        <ellipse cx="0" cy="8.5" rx="8.5" ry="2.5" fill="#1F2426" opacity="0.16" />
        {/* 木架高塔 */}
        <path
          d="M -4.4 7.6 L -1.9 -10 L 1.9 -10 L 4.4 7.6 Z"
          fill="#F3EEE3"
          stroke={strokeMain}
          strokeWidth={strokeW}
          strokeLinejoin="round"
        />
        <line x1="-3.1" y1="1.2" x2="3.1" y2="1.2" stroke="#4A5357" strokeWidth="0.75" />
        <line x1="-2.5" y1="-4.2" x2="2.5" y2="-4.2" stroke="#4A5357" strokeWidth="0.75" />
        {/* 旋轉古風帆布葉片 */}
        <g transform="translate(0, -10.2)">
          <g
            className="paper-windmill-spin"
            style={{
              animationDuration: `${Math.max(1.8, windSpinSeconds)}s`,
            }}
          >
            {[0, 90, 180, 270].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <line x1="0" y1="0" x2="0" y2="-12.5" stroke="#1F2426" strokeWidth="1" />
                <path
                  d="M 0.5 -2.4 L 4.8 -3.8 L 4.1 -11.6 L 0.5 -11.2 Z"
                  fill="#F6F2E8"
                  stroke="#4D7A6E"
                  strokeWidth="0.85"
                />
              </g>
            ))}
          </g>
          <circle cx="0" cy="0" r="1.9" fill="#B83B2E" stroke="#F3EEE3" strokeWidth="0.7" />
        </g>
      </g>
    );
  }

  if (category === 'hydro_pumped') {
    const wheelStroke =
      pumpedMode === 'charging' ? '#5B7B8C' : pumpedMode === 'discharging' ? '#B83B2E' : '#4D7A6E';
    return (
      <g>
        <ellipse cx="0" cy="8.5" rx="11" ry="2.8" fill="#5B7B8C" opacity="0.2" />
        {/* 水濱亭屋 */}
        <rect
          x="-8.8"
          y="-2"
          width="12.6"
          height="9"
          rx="1"
          fill="#F3EEE3"
          stroke={strokeMain}
          strokeWidth={strokeW}
        />
        <path
          d="M -10.8 -1.2 Q -2.5 -8.5 5.8 -1.2 Q 0.5 -2.5 -2.5 -2.5 Q -5.5 -2.5 -10.8 -1.2 Z"
          fill="#5B7B8C"
          stroke="#1F2426"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <rect x="-4.4" y="1.6" width="3.4" height="5.4" fill="#4A5357" />
        {/* 古風旋轉木水車輪 */}
        <g transform="translate(6.6, 2.2)">
          <g className="paper-windmill-spin" style={{ animationDuration: '5.6s' }}>
            <circle cx="0" cy="0" r="5.6" fill="none" stroke={wheelStroke} strokeWidth="1.7" />
            <circle cx="0" cy="0" r="3.2" fill="none" stroke="#4A5357" strokeWidth="0.8" />
            {[0, 45, 90, 135].map((deg) => (
              <line
                key={deg}
                x1="-5.6"
                y1="0"
                x2="5.6"
                y2="0"
                transform={`rotate(${deg})`}
                stroke="#1F2426"
                strokeWidth="0.9"
              />
            ))}
          </g>
          <circle cx="0" cy="0" r="1.6" fill="#F3EEE3" stroke="#1F2426" strokeWidth="0.7" />
        </g>
      </g>
    );
  }

  if (category === 'storage') {
    /* 青綠寶塔（儲能樞紐） */
    return (
      <g>
        <ellipse cx="0" cy="8.2" rx="8.5" ry="2.4" fill="#1F2426" opacity="0.16" />
        <rect x="-5" y="-0.2" width="10" height="7.6" fill="#F3EEE3" stroke={strokeMain} strokeWidth={strokeW} />
        <path d="M -8.4 0.2 Q 0 -4.8 8.4 0.2 Z" fill="#4D7A6E" stroke="#1F2426" strokeWidth="0.9" />
        <rect x="-3.6" y="-7.6" width="7.2" height="5.8" fill="#F3EEE3" stroke={strokeMain} strokeWidth="0.95" />
        <path d="M -6.8 -7.2 Q 0 -12 6.8 -7.2 Z" fill="#5B7B8C" stroke="#1F2426" strokeWidth="0.9" />
        <path d="M -4.8 -12.6 Q 0 -17.4 4.8 -12.6 Z" fill="#4D7A6E" stroke="#1F2426" strokeWidth="0.85" />
        <line x1="0" y1="-17" x2="0" y2="-21.4" stroke="#1F2426" strokeWidth="1.1" />
        <circle cx="0" cy="-21.8" r="1.7" fill="#B83B2E" />
      </g>
    );
  }

  if (category === 'solar') {
    /* 曦光觀日臺 */
    return (
      <g>
        {solarGlowIntensity > 0.08 ? (
          <circle
            cx="0"
            cy="-5.5"
            r={11 + solarGlowIntensity * 6}
            fill={`url(#${sunWashId})`}
            opacity={0.45 + solarGlowIntensity * 0.45}
          />
        ) : null}
        <ellipse cx="0" cy="8.2" rx="10" ry="2.6" fill="#1F2426" opacity="0.16" />
        {/* 宣紙淡金日輪 */}
        <circle
          cx="0"
          cy="-9.5"
          r="4.2"
          fill={solarGlowIntensity > 0.12 ? '#C99B49' : '#B5AC9B'}
          stroke="#1F2426"
          strokeWidth="0.85"
        />
        {/* 觀日亭臺與斜檐光板 */}
        <rect
          x="-8"
          y="-0.8"
          width="16"
          height="8"
          rx="1"
          fill="#F3EEE3"
          stroke={strokeMain}
          strokeWidth={strokeW}
        />
        <path
          d="M -10.5 -0.2 Q 0 -6.4 10.5 -0.2 Z"
          fill="#5B7B8C"
          stroke="#1F2426"
          strokeWidth="0.95"
          strokeLinejoin="round"
        />
        <line x1="-4.5" y1="-2.2" x2="4.5" y2="-2.2" stroke="#F3EEE3" strokeWidth="0.7" opacity="0.8" />
        <rect x="-2.2" y="2.2" width="4.4" height="5" fill="#4D7A6E" />
      </g>
    );
  }

  if (category === 'nuclear' || status === 'decommissioned') {
    /* 封印石閣塔 */
    return (
      <g opacity="0.82">
        <ellipse cx="0" cy="7.8" rx="8.5" ry="2.4" fill="#1F2426" opacity="0.14" />
        <rect
          x="-6.4"
          y="-4"
          width="12.8"
          height="11"
          rx="1.2"
          fill="#E5DED0"
          stroke="#4A5357"
          strokeWidth="1.1"
          strokeDasharray="2.5 1.5"
        />
        <path d="M -8.6 -3.4 Q 0 -10.2 8.6 -3.4 Z" fill="#6E777B" stroke="#1F2426" strokeWidth="0.9" />
        <rect x="-2.8" y="-0.6" width="5.6" height="5.6" rx="0.8" fill="none" stroke="#B83B2E" strokeWidth="1" />
        <line x1="-1.8" y1="2.2" x2="1.8" y2="2.2" stroke="#B83B2E" strokeWidth="1" />
      </g>
    );
  }

  /* coal / gas / cogen -> 江湖鑄劍打鐵坊 / 花青丹氣爐 */
  const roofFill = category === 'gas' ? '#48687A' : category === 'cogen' ? '#6D5B47' : '#252B2E';
  const furnaceFill = category === 'gas' ? '#5B7B8C' : '#B83B2E';
  return (
    <g>
      <ellipse cx="0" cy="8.2" rx="11" ry="2.8" fill="#1F2426" opacity="0.16" />
      {/* 淡墨煙縷 */}
      <path
        d="M 4.6 -10 Q 2.4 -13.6 5.6 -16.8 Q 8.4 -19.5 6.4 -22.8"
        fill="none"
        stroke="#4A5357"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeDasharray="5 3"
        className="wuxia-ink-smoke"
      />
      <rect x="2.8" y="-10" width="3.6" height="7.5" rx="0.8" fill="#4A5357" stroke="#F3EEE3" strokeWidth="0.85" />
      <rect
        x="-8.2"
        y="-2"
        width="16.4"
        height="9.2"
        rx="1.2"
        fill="#F3EEE3"
        stroke={strokeMain}
        strokeWidth={strokeW}
      />
      <path
        d="M -11.2 -1 Q -6 -4.6 0 -8.2 Q 6 -4.6 11.2 -1 Q 5.2 -2.2 0 -2.2 Q -5.2 -2.2 -11.2 -1 Z"
        fill={roofFill}
        stroke="#F3EEE3"
        strokeWidth="0.85"
        strokeLinejoin="round"
      />
      <path
        d="M -4.2 7.2 L -4.2 2.6 A 2.6 2.6 0 0 1 1 2.6 L 1 7.2 Z"
        fill={furnaceFill}
        stroke="#1F2426"
        strokeWidth="0.7"
      />
      <path d="M 3 5.4 L 6.2 5.4 L 5.4 7.2 L 3.6 7.2 Z" fill="#1F2426" />
    </g>
  );
}
