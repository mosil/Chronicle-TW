'use client';

import React from 'react';
import type { PlantSmokeDynamics, XianxiaAirSpriteTier } from '@/lib/themes';
import type { FacilityStatus, PowerEnergyCategory, PumpedHydroMode } from '@/lib/power';

/**
 * 仙俠御劍（xianxia）青黛玄天輕量 SVG 共用 <defs>：
 * - 青黛玄天雲海深邃漸層底色 (#183040 -> #0F1D28)
 * - 單層極輕量星圖微點 <pattern>（零 feTurbulence、零高斯模糊重濾鏡，行動端縮放 60fps 零閃爍）
 * - 碧玉浮空仙山漸層（#47B89B -> #266564 -> #16323F）
 * - 克制型流金靈光與劫雲紫暈（嚴禁刺眼過曝霓虹干擾數據判讀）
 */
export function XianxiaMapDefs({ mapId }: { mapId: string }) {
  return (
    <>
      {/* 青黛玄天雲海漸層底色 */}
      <radialGradient id={`${mapId}-xx-sky`} cx="48%" cy="42%" r="76%">
        <stop offset="0%" stopColor="#1B3647" />
        <stop offset="56%" stopColor="#132635" />
        <stop offset="100%" stopColor="#0D1A24" />
      </radialGradient>

      {/* 碧玉浮空仙山漸層 */}
      <linearGradient id={`${mapId}-xx-ridge`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#47B89B" stopOpacity="0.68" />
        <stop offset="52%" stopColor="#266E68" stopOpacity="0.52" />
        <stop offset="100%" stopColor="#163544" stopOpacity="0.32" />
      </linearGradient>

      {/* 仙山深層青玉疊嶂 */}
      <linearGradient id={`${mapId}-xx-ridge-deep`} x1="15%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stopColor="#2B6B65" stopOpacity="0.58" />
        <stop offset="62%" stopColor="#193B4A" stopOpacity="0.44" />
        <stop offset="100%" stopColor="#0F1D28" stopOpacity="0.24" />
      </linearGradient>

      {/* 單層極輕量星軌微紋理（純向量微點與細線，絕不使用 feTurbulence） */}
      <pattern
        id={`${mapId}-xx-constellation`}
        width="64"
        height="64"
        patternUnits="userSpaceOnUse"
      >
        <circle cx="10" cy="14" r="0.7" fill="#F2C96B" opacity="0.22" />
        <circle cx="38" cy="22" r="0.6" fill="#B9D3D6" opacity="0.18" />
        <circle cx="52" cy="48" r="0.75" fill="#F2C96B" opacity="0.18" />
        <circle cx="18" cy="52" r="0.55" fill="#47B89B" opacity="0.2" />
        <path
          d="M 10 14 L 38 22 L 52 48"
          fill="none"
          stroke="#D8B872"
          strokeWidth="0.32"
          strokeDasharray="2 3"
          opacity="0.12"
        />
      </pattern>

      {/* 劫雲紫霧底暈（純徑向漸層，零 feGaussianBlur） */}
      <radialGradient id={`${mapId}-xx-tribulation-halo`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#8E5CC4" stopOpacity="0.45" />
        <stop offset="58%" stopColor="#5B337F" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#321A4C" stopOpacity="0" />
      </radialGradient>

      {/* 聚靈金陣柔光（克制亮度，絕不干擾文字） */}
      <radialGradient id={`${mapId}-xx-sun-wash`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#F2C96B" stopOpacity="0.42" />
        <stop offset="60%" stopColor="#D8B872" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#D8B872" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

/**
 * 遠景青黛祥雲與流金靈紋（靜謐點綴於海面留白，零高耗能濾鏡）
 */
export function XianxiaCelestialClouds() {
  return (
    <g className="pointer-events-none" opacity="0.58" aria-hidden="true">
      {/* 右上青玉祥雲 */}
      <path
        d="M 408 68 Q 426 57 446 65 Q 464 58 484 69 Q 465 77 442 74 Q 422 78 408 68 Z"
        fill="#244B5C"
        stroke="#D8B872"
        strokeWidth="0.65"
        strokeOpacity="0.42"
      />
      <path
        d="M 418 76 Q 446 70 476 76"
        fill="none"
        stroke="#47B89B"
        strokeWidth="0.85"
        strokeDasharray="10 4 4 3"
        strokeLinecap="round"
        opacity="0.5"
      />
      {/* 右側東海雲海靈紋 */}
      <path
        d="M 476 212 Q 498 201 522 209 Q 538 204 550 213 Q 528 220 504 217 Q 488 220 476 212 Z"
        fill="#214354"
        stroke="#47B89B"
        strokeWidth="0.6"
        strokeOpacity="0.4"
      />
      {/* 左下海峽祥雲 */}
      <path
        d="M 142 474 Q 166 462 190 470 Q 204 466 218 475 Q 194 482 168 479 Q 152 482 142 474 Z"
        fill="#214354"
        stroke="#D8B872"
        strokeWidth="0.6"
        strokeOpacity="0.38"
      />
      {/* 星辰連線微點 */}
      <g stroke="#D8B872" strokeWidth="0.45" opacity="0.35" fill="#F2C96B">
        <line x1="454" y1="126" x2="478" y2="112" strokeDasharray="2 2.5" />
        <line x1="478" y1="112" x2="504" y2="122" strokeDasharray="2 2.5" />
        <circle cx="454" cy="126" r="1.1" />
        <circle cx="478" cy="112" r="1.25" />
        <circle cx="504" cy="122" r="1" />
      </g>
    </g>
  );
}

/**
 * 海外三仙島（澎湖、金門、馬祖）八卦玉框
 * 以八邊倒角玉匣搭配古銅流金細框與角落八卦三爻微紋
 */
export function XianxiaBaguaStampFrame({
  x,
  y,
  width,
  height,
  isSelected = false,
  isHovered = false,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  isSelected?: boolean;
  isHovered?: boolean;
}) {
  const c = Math.min(11, width * 0.14, height * 0.14);
  const outerPoints = [
    `${x + c},${y}`,
    `${x + width - c},${y}`,
    `${x + width},${y + c}`,
    `${x + width},${y + height - c}`,
    `${x + width - c},${y + height}`,
    `${x + c},${y + height}`,
    `${x},${y + height - c}`,
    `${x},${y + c}`,
  ].join(' ');

  const pad = 3.2;
  const ic = Math.max(6, c - 1.5);
  const innerPoints = [
    `${x + pad + ic},${y + pad}`,
    `${x + width - pad - ic},${y + pad}`,
    `${x + width - pad},${y + pad + ic}`,
    `${x + width - pad},${y + height - pad - ic}`,
    `${x + width - pad - ic},${y + height - pad}`,
    `${x + pad + ic},${y + height - pad}`,
    `${x + pad},${y + height - pad - ic}`,
    `${x + pad},${y + pad + ic}`,
  ].join(' ');

  const strokeOuter = isSelected ? '#F2C96B' : isHovered ? '#47B89B' : '#D8B872';
  const strokeInner = isSelected ? '#47B89B' : '#47B89B';

  return (
    <g>
      <polygon
        points={outerPoints}
        fill="#132634"
        fillOpacity="0.9"
        stroke={strokeOuter}
        strokeWidth={isSelected ? 2 : isHovered ? 1.6 : 1.25}
      />
      <polygon
        points={innerPoints}
        fill="none"
        stroke={strokeInner}
        strokeWidth="0.75"
        strokeOpacity={isSelected ? 0.92 : 0.56}
        strokeDasharray="4 2.5"
      />
      {/* 上下微縮八卦三爻刻紋 */}
      <g stroke="#D8B872" strokeWidth="0.85" strokeLinecap="round" opacity="0.65">
        <line x1={x + width / 2 - 7} y1={y + 2} x2={x + width / 2 + 7} y2={y + 2} />
        <line x1={x + width / 2 - 7} y1={y + height - 2} x2={x + width / 2 - 1.5} y2={y + height - 2} />
        <line x1={x + width / 2 + 1.5} y1={y + height - 2} x2={x + width / 2 + 7} y2={y + height - 2} />
      </g>
    </g>
  );
}

/**
 * 中央山脈碧玉浮空仙山與金簷瓊樓微縮意象
 */
export function XianxiaImmortalPeaks({ mapId }: { mapId: string }) {
  return (
    <g className="pointer-events-none" aria-hidden="true">
      {/* 碧玉仙山山脊剪影（疊於中央山脈中段，輕透不遮蔽縣市邊界） */}
      <g transform="translate(344, 246)" opacity="0.82">
        {/* 浮雲基底 */}
        <path
          d="M -26 24 Q -14 17 0 21 Q 14 16 26 23 Q 12 28 -2 26 Q -16 29 -26 24 Z"
          fill="#B9D3D6"
          fillOpacity="0.22"
        />
        {/* 遠近三峰碧玉仙山 */}
        <path
          d="M -22 20 L -9 -4 L 2 20 Z"
          fill={`url(#${mapId}-xx-ridge)`}
          stroke="#47B89B"
          strokeWidth="0.7"
          strokeOpacity="0.65"
        />
        <path
          d="M -6 21 L 7 -15 L 21 21 Z"
          fill={`url(#${mapId}-xx-ridge)`}
          stroke="#D8B872"
          strokeWidth="0.75"
          strokeOpacity="0.72"
        />
        <path
          d="M 10 21 L 21 2 L 30 21 Z"
          fill={`url(#${mapId}-xx-ridge-deep)`}
          stroke="#47B89B"
          strokeWidth="0.65"
          strokeOpacity="0.55"
        />
        {/* 仙峰主巔之金簷瓊樓 */}
        <g transform="translate(7, -15.5)">
          <rect x="-4.2" y="-3.2" width="8.4" height="3.8" fill="#183040" stroke="#D8B872" strokeWidth="0.7" />
          <path
            d="M -6.8 -2.8 Q 0 -6.4 6.8 -2.8 Q 2.6 -3.5 0 -3.5 Q -2.6 -3.5 -6.8 -2.8 Z"
            fill="#F2C96B"
            stroke="#9C7A33"
            strokeWidth="0.55"
          />
          <rect x="-2.6" y="-7.2" width="5.2" height="2.8" fill="#183040" stroke="#D8B872" strokeWidth="0.6" />
          <path
            d="M -5.2 -6.8 Q 0 -10.5 5.2 -6.8 Z"
            fill="#F2C96B"
            stroke="#9C7A33"
            strokeWidth="0.55"
          />
          <circle cx="0" cy="-11.3" r="1.15" fill="#47B89B" stroke="#F2C96B" strokeWidth="0.55" />
        </g>
      </g>
    </g>
  );
}

/**
 * 畫幅右下角古銅流金八邊玉印落款（避開屏東與底部 HUD）
 */
export function XianxiaCornerEmblem({
  mapWidth,
  mapHeight,
  text = '仙島靈圖',
}: {
  mapWidth: number;
  mapHeight: number;
  text?: string;
}) {
  const topLine = text.slice(0, 2) || '仙島';
  const bottomLine = text.slice(2, 4) || '靈圖';
  return (
    <g
      className="pointer-events-none"
      transform={`translate(${mapWidth - 46}, ${mapHeight - 54})`}
      opacity="0.86"
      aria-hidden="true"
    >
      <polygon
        points="6,0 22,0 28,6 28,22 22,28 6,28 0,22 0,6"
        fill="#152936"
        fillOpacity="0.92"
        stroke="#D8B872"
        strokeWidth="1.25"
      />
      <polygon
        points="7.5,2.5 20.5,2.5 25.5,7.5 25.5,20.5 20.5,25.5 7.5,25.5 2.5,20.5 2.5,7.5"
        fill="none"
        stroke="#47B89B"
        strokeWidth="0.65"
        strokeOpacity="0.72"
      />
      <text
        x="14"
        y="12.8"
        textAnchor="middle"
        fontSize="8"
        fontWeight="700"
        fontFamily="var(--font-serif)"
        fill="#F2C96B"
        letterSpacing="1"
      >
        {topLine}
      </text>
      <text
        x="14"
        y="22"
        textAnchor="middle"
        fontSize="8"
        fontWeight="700"
        fontFamily="var(--font-serif)"
        fill="#EFF6F6"
        letterSpacing="1"
      >
        {bottomLine}
      </text>
    </g>
  );
}

/**
 * `/air` 仙俠御劍四級空品角色與靈霧意象：
 * - good（清新）：御劍白鶴／靈氣吐納小仙童（白鶴掠雲＋青金飛劍）
 * - moderate（普通）：乘祥雲小道童（青衣道童乘玉白祥雲）
 * - sensitive（留意）：薄雲掩面丹師（青灰道袍丹師掩袖避薄霧）
 * - unhealthy（警示）：暗紫劫雲雷霧＋赤金靈符警戒
 */
export function XianxiaAirSprite({
  tier,
  mistHaloId,
}: {
  tier: XianxiaAirSpriteTier;
  mistHaloId: string;
}) {
  return (
    <g className="xianxia-sprite-float" data-testid={`xianxia-air-sprite-${tier}`}>
      {/* 青黛柔和底影 */}
      <ellipse cx="0" cy="11.5" rx="10" ry="2.6" fill="#09131B" opacity="0.45" />

      {tier === 'good' ? (
        /* 清新：御劍白鶴／靈氣吐納 */
        <g>
          <circle
            cx="0"
            cy="-1"
            r="11.4"
            fill="#132735"
            fillOpacity="0.88"
            stroke="#47B89B"
            strokeWidth="1"
            strokeDasharray="3.2 2"
          />
          {/* 青金飛劍劍光 */}
          <path
            d="M -10.5 6.8 L 8.2 3.2 L 10.6 3.8 L 8 5.2 L -10.2 8.2 Z"
            fill="#F2C96B"
            stroke="#152936"
            strokeWidth="0.6"
          />
          <line x1="-11.5" y1="7.8" x2="-4.2" y2="6.4" stroke="#47B89B" strokeWidth="1.3" strokeLinecap="round" />
          {/* 展翅白鶴仙禽 */}
          <path
            d="M -8.6 -1.5 Q -3.5 -8.5 1.2 -2.6 Q 5.2 -7.4 9.2 -3.2 Q 4.8 -0.2 1.2 1.2 Q -3.2 0.8 -8.6 -1.5 Z"
            fill="#EFF6F6"
            stroke="#152936"
            strokeWidth="0.85"
            strokeLinejoin="round"
          />
          {/* 鶴首丹頂與修長玉頸 */}
          <path d="M 1.2 -1.2 Q 3.8 -5.4 6.6 -5.8" fill="none" stroke="#EFF6F6" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="6.8" cy="-6" r="1.2" fill="#E05A47" />
          <path d="M 7.8 -6 L 10.2 -5.4" stroke="#F2C96B" strokeWidth="0.9" strokeLinecap="round" />
          {/* 靈氣微珠 */}
          <circle cx="-6.8" cy="-7.2" r="1.4" fill="#47B89B" stroke="#EFF6F6" strokeWidth="0.5" />
        </g>
      ) : tier === 'moderate' ? (
        /* 普通：乘祥雲小道童 */
        <g>
          <circle
            cx="0"
            cy="-1"
            r="11.2"
            fill="#132735"
            fillOpacity="0.88"
            stroke="#D8B872"
            strokeWidth="0.95"
            strokeDasharray="3 2"
          />
          {/* 腳下玉白祥雲 */}
          <path
            d="M -9.2 6.8 C -10.2 4.6 -7.8 3.2 -5.4 3.8 C -3.8 1.8 1.2 1.6 3.2 3.6 C 6.2 3 9.4 4.6 8.6 7 C 7 8.4 -7.4 8.4 -9.2 6.8 Z"
            fill="#DCEAEA"
            stroke="#47B89B"
            strokeWidth="0.75"
          />
          {/* 小道童青玉道袍 */}
          <path
            d="M -5.2 4.6 C -4.6 0 -2.8 -2 0 -2 C 2.8 -2 4.6 0 5.2 4.6 Z"
            fill="#47B89B"
            stroke="#EFF6F6"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
          <path d="M -2.2 -0.6 L 2.2 4.2" stroke="#F2C96B" strokeWidth="0.9" />
          {/* 道童面龐與雙髻 */}
          <circle cx="0" cy="-5.2" r="3.2" fill="#F6E7D6" stroke="#152936" strokeWidth="0.8" />
          <circle cx="-2.6" cy="-7.6" r="1.35" fill="#182730" />
          <circle cx="2.6" cy="-7.6" r="1.35" fill="#182730" />
          <circle cx="0" cy="-8.2" r="0.95" fill="#F2C96B" />
        </g>
      ) : tier === 'sensitive' ? (
        /* 留意：薄雲掩面丹師 */
        <g>
          <circle
            cx="0"
            cy="-1"
            r="11.4"
            fill="#152836"
            fillOpacity="0.9"
            stroke="#E5A93C"
            strokeWidth="1"
            strokeDasharray="3 2"
          />
          {/* 飄來之薄霧靈塵 */}
          <path
            d="M -12.4 -1.8 Q -8.8 -4.8 -5.4 -2.4 Q -8.2 0.2 -12.4 -1.8 Z"
            fill="#D8B872"
            opacity="0.65"
          />
          <path
            d="M -11.4 2.6 Q -7.8 0.8 -4.8 2.4"
            fill="none"
            stroke="#B9D3D6"
            strokeWidth="0.95"
            strokeLinecap="round"
          />
          {/* 丹師深青道袍 */}
          <path
            d="M -5.6 8.6 C -5 2.4 -3.2 -0.8 0.4 -0.8 C 4 -0.8 5.8 2.6 6.2 8.6 Z"
            fill="#28586B"
            stroke="#D8B872"
            strokeWidth="0.85"
            strokeLinejoin="round"
          />
          <circle cx="0.4" cy="-4.6" r="3.2" fill="#F6E7D6" stroke="#152936" strokeWidth="0.85" />
          {/* 玉簪髮冠 */}
          <path d="M -2.6 -5.5 Q 0.4 -8.8 3.4 -5.5 Z" fill="#182730" />
          <line x1="-2.6" y1="-7.4" x2="3.4" y2="-7.4" stroke="#F2C96B" strokeWidth="0.9" />
          {/* 寬袖掩面 */}
          <path
            d="M 4.4 1.6 C 3.2 -2.4 -0.6 -4.2 -4.4 -2.6 C -4 0.2 -1 1.8 3.6 2.8 Z"
            fill="#47B89B"
            stroke="#EFF6F6"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
          {/* 右上琥珀留意光點 */}
          <circle cx="8.4" cy="-6.8" r="2.1" fill="#E5A93C" stroke="#152936" strokeWidth="0.8" />
        </g>
      ) : (
        /* 警示：暗紫劫雲雷霧＋赤金靈符警戒 */
        <g>
          {/* 劫雲暗紫底暈 */}
          <circle cx="-1" cy="-1" r="14.2" fill={`url(#${mistHaloId})`} />
          {/* 翻湧暗紫劫雲 */}
          <path
            d="M -11.6 3.8 C -13.8 1.4 -12.6 -3.2 -8.6 -4.2 C -7.2 -8.2 -1.8 -9.4 2.2 -7 C 6.2 -7.6 9.6 -4.2 8.6 -0.2 C 10.8 2.2 8.4 6.4 4.8 6.6 L -8.4 6.6 C -10.6 6.4 -12.2 5.2 -11.6 3.8 Z"
            fill="#3B235A"
            stroke="#D8B872"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* 劫雷金電 */}
          <path
            d="M -1.5 -1.4 L -4.2 3.2 L -1 3.2 L -3.2 8.6 L 2.8 2.2 L -0.4 2.2 L 1.6 -1.4 Z"
            fill="#F2C96B"
            stroke="#3B235A"
            strokeWidth="0.55"
            strokeLinejoin="round"
          />
          {/* 赤金靈符警戒牌 */}
          <g transform="translate(4.2, -13.4)" className="xianxia-talisman-glow">
            <rect
              x="0"
              y="0"
              width="10.4"
              height="15.2"
              rx="1.5"
              fill="#B93832"
              stroke="#F2C96B"
              strokeWidth="1.1"
            />
            <line x1="2.2" y1="2.6" x2="8.2" y2="2.6" stroke="#F2C96B" strokeWidth="0.8" />
            <text
              x="5.2"
              y="11"
              textAnchor="middle"
              fontSize="7.2"
              fontWeight="700"
              fontFamily="var(--font-serif)"
              fill="#F2C96B"
            >
              警
            </text>
            <line x1="2.6" y1="13" x2="7.8" y2="13" stroke="#F2C96B" strokeWidth="0.7" />
          </g>
        </g>
      )}
    </g>
  );
}

/**
 * `/air` 火力電廠：青銅煉丹八卦爐（三足古銅鼎爐＋八卦靈紋＋丹火與靈霧）
 */
export function XianxiaAlchemyFurnace({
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
  const flameColor = fuel === '燃氣' ? '#47B89B' : fuel === '煤氣混燒' ? '#F2C96B' : '#E05A47';
  const strokeMain = isFocused ? '#F2C96B' : '#D8B872';
  return (
    <g>
      <ellipse cx="0" cy="8.2" rx="10.8" ry="2.8" fill="#09131B" opacity="0.45" />
      {/* 爐煙緩升 */}
      <g transform={`scale(${smokeDynamics.plumeScale})`} opacity={smokeDynamics.smokeOpacity}>
        <path
          d="M 0 -10.2 Q -2.6 -14.2 1.2 -18 Q 4.4 -21 1.6 -24.6"
          fill="none"
          stroke={isHighLoad ? '#D8B872' : '#B9D3D6'}
          strokeWidth={isHighLoad ? '2.2' : '1.9'}
          strokeLinecap="round"
          strokeDasharray="5 3"
          className="wuxia-ink-smoke"
          style={{ animationDuration: `${smokeDynamics.durationSec}s` }}
        />
        <circle
          cx="2.8"
          cy="-16.5"
          r={isHighLoad ? '2.4' : '2.1'}
          fill="#8E5CC4"
          opacity="0.45"
          className="wuxia-ink-smoke"
          style={{ animationDuration: `${smokeDynamics.durationSec}s`, animationDelay: '-1.1s' }}
        />
        {isHighLoad && (
          <circle
            cx="-1.4"
            cy="-13.6"
            r="1.35"
            fill={flameColor}
            opacity="0.9"
            className="wuxia-ink-smoke"
            style={{ animationDuration: `${smokeDynamics.durationSec}s`, animationDelay: '-0.5s' }}
          />
        )}
      </g>
      {/* 三足青銅鼎腳 */}
      <path
        d="M -6.2 4.8 L -7.8 8.2 M 6.2 4.8 L 7.8 8.2 M 0 5.6 L 0 8.5"
        stroke="#D8B872"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      {/* 鼎耳 */}
      <path
        d="M -8 -2.8 C -10.8 -3.4 -10.8 1.2 -7.6 1.4 M 8 -2.8 C 10.8 -3.4 10.8 1.2 7.6 1.4"
        fill="none"
        stroke={strokeMain}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* 青銅爐身 */}
      <path
        d="M -8.4 -3.2 C -8.6 3.6 -5.2 6.4 0 6.4 C 5.2 6.4 8.6 3.6 8.4 -3.2 Z"
        fill="#2C3D42"
        stroke={strokeMain}
        strokeWidth={isFocused ? '1.65' : '1.15'}
        strokeLinejoin="round"
      />
      {/* 爐蓋與寶頂 */}
      <path
        d="M -7.6 -3.2 Q 0 -9.2 7.6 -3.2 Z"
        fill="#4A5D57"
        stroke={strokeMain}
        strokeWidth="1.05"
      />
      <circle cx="0" cy="-9.2" r="1.6" fill="#F2C96B" stroke="#152936" strokeWidth="0.6" />
      {/* 爐腹八卦靈火心 */}
      <circle cx="0" cy="1.6" r="3.1" fill="#152936" stroke="#D8B872" strokeWidth="0.85" />
      <circle cx="0" cy="1.6" r="1.75" fill={flameColor} />
    </g>
  );
}

/**
 * `/air` 仙俠御劍微縮地標（北部金簷仙閣寶塔 / 中部碧玉風靈轉輪 / 高雄靈舟雲舫）
 */
export function XianxiaMiniatureLandmark({
  kind,
  windmillDurationSec,
}: {
  kind: 'taipei101' | 'windmill' | 'harbor';
  windmillDurationSec: number;
}) {
  if (kind === 'taipei101') {
    /* 金簷仙閣寶塔 */
    return (
      <g>
        <ellipse cx="0" cy="4.4" rx="8.6" ry="2.4" fill="#09131B" opacity="0.45" />
        <rect x="-4.4" y="-5.6" width="8.8" height="8.6" fill="#183040" stroke="#D8B872" strokeWidth="0.95" />
        <path d="M -7.8 -5 Q 0 -9.4 7.8 -5 Z" fill="#F2C96B" stroke="#8C6B28" strokeWidth="0.75" />
        <rect x="-3.2" y="-13.2" width="6.4" height="5.8" fill="#1C3A4A" stroke="#D8B872" strokeWidth="0.9" />
        <path d="M -6.2 -12.6 Q 0 -16.8 6.2 -12.6 Z" fill="#47B89B" stroke="#D8B872" strokeWidth="0.75" />
        <rect x="-2.1" y="-19.6" width="4.2" height="4.8" fill="#183040" stroke="#D8B872" strokeWidth="0.85" />
        <path d="M -4.8 -19.2 Q 0 -24.2 4.8 -19.2 Z" fill="#F2C96B" stroke="#8C6B28" strokeWidth="0.7" />
        <line x1="0" y1="-24" x2="0" y2="-28.8" stroke="#F2C96B" strokeWidth="1.1" />
        <circle cx="0" cy="-29.2" r="1.7" fill="#47B89B" stroke="#EFF6F6" strokeWidth="0.55" />
      </g>
    );
  }
  if (kind === 'windmill') {
    /* 碧玉風靈轉輪 */
    return (
      <g>
        <ellipse cx="0" cy="4.6" rx="7.6" ry="2.2" fill="#09131B" opacity="0.45" />
        <path
          d="M -3.4 3.8 L -1.6 -13.6 L 1.6 -13.6 L 3.4 3.8 Z"
          fill="#1B3C49"
          stroke="#D8B872"
          strokeWidth="0.95"
          strokeLinejoin="round"
        />
        <g transform="translate(0, -13.4)">
          <g className="paper-windmill-spin" style={{ animationDuration: `${windmillDurationSec}s` }}>
            {[0, 90, 180, 270].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <path
                  d="M 0 0 Q 3.6 -4.5 1.2 -11.5 Q -1.2 -6.2 0 0 Z"
                  fill="#47B89B"
                  stroke="#EFF6F6"
                  strokeWidth="0.7"
                />
              </g>
            ))}
          </g>
          <circle cx="0" cy="0" r="2" fill="#F2C96B" stroke="#152936" strokeWidth="0.7" />
        </g>
      </g>
    );
  }
  /* 高雄港靈舟雲舫 */
  return (
    <g className="paper-ferry-bob">
      <ellipse cx="0" cy="4.6" rx="9.2" ry="2.1" fill="#47B89B" opacity="0.22" />
      <path
        d="M -9.6 0.6 Q 0 5.4 9.6 0.6 Q 6.4 3.4 -6.4 3.4 Z"
        fill="#1B3B48"
        stroke="#D8B872"
        strokeWidth="0.9"
      />
      <path
        d="M -4.2 1.1 Q -0.4 -3.8 3.8 1.1 Z"
        fill="#47B89B"
        stroke="#F2C96B"
        strokeWidth="0.8"
      />
      <circle cx="-6" cy="0" r="1.2" fill="#F2C96B" />
    </g>
  );
}

/**
 * `/power` 仙俠御劍專屬純 SVG 電力設施插畫：
 * - wind: 碧玉風靈轉輪（玉柱＋碧玉流金風輪）
 * - solar: 聚靈金陣（八角流金符陣光盤）
 * - hydro_pumped: 靈泉瀑布仙塔（玉潭瀑流＋金簷亭塔＋碧玉水靈輪）
 * - storage: 玄玉蓄靈仙塔（三層青玉流金寶塔）
 * - coal / gas / cogen: 青銅煉丹八卦爐
 * - nuclear / decommissioned: 封印太極石塔
 */
export function XianxiaPowerFacilityIcon({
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
  const strokeMain = selected ? '#F2C96B' : '#D8B872';
  const strokeW = selected ? '1.5' : '1.05';

  if (category === 'wind') {
    return (
      <g>
        <ellipse cx="0" cy="8.5" rx="8.6" ry="2.5" fill="#09131B" opacity="0.45" />
        {/* 碧玉法柱 */}
        <path
          d="M -3.8 7.8 L -1.7 -10.2 L 1.7 -10.2 L 3.8 7.8 Z"
          fill="#1A3A47"
          stroke={strokeMain}
          strokeWidth={strokeW}
          strokeLinejoin="round"
        />
        <line x1="-2.6" y1="1.2" x2="2.6" y2="1.2" stroke="#47B89B" strokeWidth="0.8" />
        <line x1="-2.1" y1="-4.4" x2="2.1" y2="-4.4" stroke="#47B89B" strokeWidth="0.8" />
        {/* 碧玉風靈轉輪 */}
        <g transform="translate(0, -10.4)">
          <g
            className="paper-windmill-spin"
            style={{
              animationDuration: `${Math.max(1.8, windSpinSeconds)}s`,
            }}
          >
            <circle cx="0" cy="0" r="8.2" fill="none" stroke="#D8B872" strokeWidth="0.7" strokeDasharray="3 2.5" opacity="0.7" />
            {[0, 90, 180, 270].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <path
                  d="M 0 0 Q 4.4 -4.8 1.4 -12.4 Q -1.4 -6.6 0 0 Z"
                  fill="#47B89B"
                  stroke="#EFF6F6"
                  strokeWidth="0.75"
                />
              </g>
            ))}
          </g>
          <circle cx="0" cy="0" r="2.2" fill="#F2C96B" stroke="#152936" strokeWidth="0.75" />
        </g>
      </g>
    );
  }

  if (category === 'solar') {
    /* 聚靈金陣（八角流金靈陣盤） */
    return (
      <g>
        {solarGlowIntensity > 0.08 ? (
          <circle
            cx="0"
            cy="-2"
            r={11.5 + solarGlowIntensity * 5.5}
            fill={`url(#${sunWashId})`}
            opacity={0.42 + solarGlowIntensity * 0.4}
          />
        ) : null}
        <ellipse cx="0" cy="8.4" rx="10" ry="2.6" fill="#09131B" opacity="0.45" />
        {/* 聚靈八角金陣盤 */}
        <g transform="translate(0, -1.8)">
          <polygon
            points="0,-10.5 7.4,-7.4 10.5,0 7.4,7.4 0,10.5 -7.4,7.4 -10.5,0 -7.4,-7.4"
            fill="#162E3C"
            stroke={solarGlowIntensity > 0.12 ? '#F2C96B' : '#B9D3D6'}
            strokeWidth={selected ? '1.5' : '1.15'}
          />
          <polygon
            points="0,-6.8 6,3.4 -6,3.4"
            fill="none"
            stroke="#F2C96B"
            strokeWidth="0.9"
            opacity="0.9"
          />
          <polygon
            points="0,6.8 6,-3.4 -6,-3.4"
            fill="none"
            stroke="#47B89B"
            strokeWidth="0.85"
            opacity="0.85"
          />
          <circle
            cx="0"
            cy="0"
            r="3"
            fill={solarGlowIntensity > 0.12 ? '#F2C96B' : '#7C9AA0'}
            stroke="#152936"
            strokeWidth="0.75"
          />
        </g>
      </g>
    );
  }

  if (category === 'hydro_pumped') {
    /* 靈泉瀑布仙塔 */
    const wheelStroke =
      pumpedMode === 'charging' ? '#64B6C9' : pumpedMode === 'discharging' ? '#F2C96B' : '#47B89B';
    return (
      <g>
        <ellipse cx="0" cy="8.5" rx="11.2" ry="2.8" fill="#47B89B" opacity="0.24" />
        {/* 靈泉飛瀑仙閣 */}
        <rect
          x="-8.6"
          y="-2.4"
          width="12.2"
          height="9.4"
          rx="1.2"
          fill="#173240"
          stroke={strokeMain}
          strokeWidth={strokeW}
        />
        <path
          d="M -10.8 -1.6 Q -2.5 -8.8 5.8 -1.6 Q 0.4 -2.8 -2.5 -2.8 Q -5.4 -2.8 -10.8 -1.6 Z"
          fill="#F2C96B"
          stroke="#8C6B28"
          strokeWidth="0.75"
          strokeLinejoin="round"
        />
        {/* 飛瀑玉泉 */}
        <path
          d="M -4.2 0.4 L -4.2 7 M -2 0.4 L -2 7"
          stroke="#64B6C9"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* 旋轉靈泉水輪 */}
        <g transform="translate(6.6, 2.2)">
          <g className="paper-windmill-spin" style={{ animationDuration: '5.4s' }}>
            <circle cx="0" cy="0" r="5.6" fill="none" stroke={wheelStroke} strokeWidth="1.7" />
            <circle cx="0" cy="0" r="3" fill="none" stroke="#D8B872" strokeWidth="0.75" />
            {[0, 45, 90, 135].map((deg) => (
              <line
                key={deg}
                x1="-5.6"
                y1="0"
                x2="5.6"
                y2="0"
                transform={`rotate(${deg})`}
                stroke="#EFF6F6"
                strokeWidth="0.8"
              />
            ))}
          </g>
          <circle cx="0" cy="0" r="1.6" fill="#F2C96B" stroke="#152936" strokeWidth="0.65" />
        </g>
      </g>
    );
  }

  if (category === 'storage') {
    /* 玄玉蓄靈仙塔 */
    return (
      <g>
        <ellipse cx="0" cy="8.4" rx="8.6" ry="2.4" fill="#09131B" opacity="0.45" />
        <rect x="-5" y="-0.4" width="10" height="7.8" fill="#173240" stroke={strokeMain} strokeWidth={strokeW} />
        <path d="M -8.6 0 Q 0 -4.8 8.6 0 Z" fill="#47B89B" stroke="#D8B872" strokeWidth="0.8" />
        <rect x="-3.6" y="-7.6" width="7.2" height="5.8" fill="#1D3E4D" stroke={strokeMain} strokeWidth="0.95" />
        <path d="M -6.8 -7.2 Q 0 -12 6.8 -7.2 Z" fill="#F2C96B" stroke="#8C6B28" strokeWidth="0.75" />
        <path d="M -4.8 -12.6 Q 0 -17.4 4.8 -12.6 Z" fill="#47B89B" stroke="#D8B872" strokeWidth="0.75" />
        <line x1="0" y1="-17" x2="0" y2="-21.4" stroke="#F2C96B" strokeWidth="1.1" />
        <circle cx="0" cy="-21.8" r="1.8" fill="#F2C96B" stroke="#152936" strokeWidth="0.6" />
      </g>
    );
  }

  if (category === 'nuclear' || status === 'decommissioned') {
    /* 封印太極石塔 */
    return (
      <g opacity="0.86">
        <ellipse cx="0" cy="7.8" rx="8.6" ry="2.4" fill="#09131B" opacity="0.4" />
        <rect
          x="-6.4"
          y="-4"
          width="12.8"
          height="11"
          rx="1.2"
          fill="#1B2A36"
          stroke="#9FA6C4"
          strokeWidth="1.1"
          strokeDasharray="2.5 1.5"
        />
        <path d="M -8.8 -3.4 Q 0 -10.2 8.8 -3.4 Z" fill="#324152" stroke="#D8B872" strokeWidth="0.85" />
        {/* 封印太極圓印 */}
        <circle cx="0" cy="1.8" r="3.4" fill="#152936" stroke="#D8B872" strokeWidth="0.95" />
        <path d="M 0 -1.6 A 3.4 3.4 0 0 1 0 5.2 A 1.7 1.7 0 0 1 0 1.8 A 1.7 1.7 0 0 0 0 -1.6 Z" fill="#B58CE2" />
        <circle cx="0" cy="0.1" r="0.65" fill="#152936" />
        <circle cx="0" cy="3.5" r="0.65" fill="#D8B872" />
      </g>
    );
  }

  /* coal / gas / cogen -> 青銅煉丹八卦爐 */
  const flameColor = category === 'gas' ? '#47B89B' : category === 'cogen' ? '#F2C96B' : '#E05A47';
  return (
    <g>
      <ellipse cx="0" cy="8.4" rx="10.8" ry="2.8" fill="#09131B" opacity="0.45" />
      {/* 爐煙緩升 */}
      <path
        d="M 0 -9.8 Q -2.2 -13.6 1.2 -16.8 Q 4.2 -19.6 1.6 -23"
        fill="none"
        stroke="#B9D3D6"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray="5 3"
        className="wuxia-ink-smoke"
      />
      <path
        d="M -6 5 L -7.6 8.2 M 6 5 L 7.6 8.2 M 0 5.8 L 0 8.5"
        stroke="#D8B872"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      <path
        d="M -7.8 -2.6 C -10.4 -3.2 -10.4 1.2 -7.4 1.4 M 7.8 -2.6 C 10.4 -3.2 10.4 1.2 7.4 1.4"
        fill="none"
        stroke={strokeMain}
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M -8.2 -3 C -8.4 3.6 -5 6.4 0 6.4 C 5 6.4 8.4 3.6 8.2 -3 Z"
        fill="#2C3D42"
        stroke={strokeMain}
        strokeWidth={strokeW}
        strokeLinejoin="round"
      />
      <path d="M -7.4 -3 Q 0 -8.8 7.4 -3 Z" fill="#4A5D57" stroke={strokeMain} strokeWidth="1" />
      <circle cx="0" cy="-8.8" r="1.5" fill="#F2C96B" stroke="#152936" strokeWidth="0.6" />
      <circle cx="0" cy="1.8" r="3" fill="#152936" stroke="#D8B872" strokeWidth="0.85" />
      <circle cx="0" cy="1.8" r="1.7" fill={flameColor} />
    </g>
  );
}
