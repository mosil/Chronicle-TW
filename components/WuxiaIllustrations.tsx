'use client';

import React from 'react';
import type { PlantSmokeDynamics, WuxiaAirSpriteTier } from '@/lib/themes';
import type { FacilityStatus, PowerEnergyCategory, PumpedHydroMode } from '@/lib/power';

/**
 * 水墨江湖（wuxia）宋明宣紙輕量 SVG 共用 <defs>：
 * - 宣紙微黃漸層底色 (#F3EEE3 -> #E9E1D2)
 * - 單層極輕量宣紙纖維 <pattern>（零 feTurbulence、零逐路徑重濾鏡，行動端縮放 60fps 零閃爍）
 * - 青綠潑墨疊嶂（石綠 #4D7A6E ＋ 花青 #5B7B8C ＋ 淡墨 #8D989C）漸層
 * - 嚴禁霓虹發光與 3D 塑膠高光
 */
export function WuxiaMapDefs({ mapId }: { mapId: string }) {
  return (
    <>
      {/* 宋明古宣紙畫卷底色 */}
      <radialGradient id={`${mapId}-wx-paper`} cx="46%" cy="38%" r="78%">
        <stop offset="0%" stopColor="#F6F2E8" />
        <stop offset="58%" stopColor="#F0E9DC" />
        <stop offset="100%" stopColor="#E6DDD0" />
      </radialGradient>

      {/* 青綠潑墨山脈疊嶂（石綠＋花青） */}
      <linearGradient id={`${mapId}-wx-ridge`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#4D7A6E" stopOpacity="0.62" />
        <stop offset="52%" stopColor="#5B7B8C" stopOpacity="0.46" />
        <stop offset="100%" stopColor="#8D989C" stopOpacity="0.26" />
      </linearGradient>

      {/* 次層遠山淡墨嵐氣 */}
      <linearGradient id={`${mapId}-wx-ridge-deep`} x1="15%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stopColor="#2F4944" stopOpacity="0.54" />
        <stop offset="65%" stopColor="#4D7A6E" stopOpacity="0.34" />
        <stop offset="100%" stopColor="#8D989C" stopOpacity="0.18" />
      </linearGradient>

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
        <stop offset="0%" stopColor="#4A5357" stopOpacity="0.32" />
        <stop offset="62%" stopColor="#8D989C" stopOpacity="0.12" />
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
 * 畫卷右下角古典硃砂落款方印（嚴格置於遠離屏東本島、離島框與底部 HUD 之微縮邊角）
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
  const topLine = text.slice(0, 2) || '島嶼';
  const bottomLine = text.slice(2, 4) || '畫卷';
  return (
    <g
      className="pointer-events-none"
      transform={`translate(${mapWidth - 46}, ${mapHeight - 54})`}
      opacity="0.82"
      aria-hidden="true"
    >
      <rect
        x="0"
        y="0"
        width="26"
        height="26"
        rx="2"
        fill="#B83B2E"
        fillOpacity="0.1"
        stroke="#B83B2E"
        strokeWidth="1.5"
      />
      <rect
        x="2.2"
        y="2.2"
        width="21.6"
        height="21.6"
        rx="1"
        fill="none"
        stroke="#B83B2E"
        strokeWidth="0.6"
        strokeOpacity="0.65"
      />
      <text
        x="13"
        y="12.2"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="var(--font-serif)"
        fill="#B83B2E"
        letterSpacing="1"
      >
        {topLine}
      </text>
      <text
        x="13"
        y="21.8"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="var(--font-serif)"
        fill="#B83B2E"
        letterSpacing="1"
      >
        {bottomLine}
      </text>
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
          {/* 寬簷竹笠 */}
          <path
            d="M -9.2 -2.4 Q 0 -8.2 9.2 -2.4 Q 0 -0.4 -9.2 -2.4 Z"
            fill="#D8C8A4"
            stroke="#1F2426"
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          <path d="M -5.5 -2.6 Q 0 -5.6 5.5 -2.6" fill="none" stroke="#8C764D" strokeWidth="0.7" />

          {/* 掠空水墨飛燕 */}
          <g transform="translate(8.4, -8.4)">
            <path
              d="M -5 1.8 Q -1.5 -2.4 0.4 -0.4 Q 2.6 -3 6.2 -0.8 Q 2.4 0.6 0.4 1.2 Q -1.4 0.8 -5 1.8 Z"
              fill="#1F2426"
            />
            <path d="M -2.8 1.4 L -5.6 3.2 M -1.2 1.5 L -3.2 3.8" stroke="#1F2426" strokeWidth="0.85" strokeLinecap="round" />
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
          {/* 古典硃砂「毒瘴」小方印 */}
          <g transform="translate(3.4, -12.6)">
            <rect
              x="0"
              y="0"
              width="12.6"
              height="12.6"
              rx="1.4"
              fill="#B83B2E"
              stroke="#F3EEE3"
              strokeWidth="1"
            />
            <text
              x="6.3"
              y="5.6"
              textAnchor="middle"
              fontSize="5.2"
              fontWeight="700"
              fontFamily="var(--font-serif)"
              fill="#F3EEE3"
            >
              毒
            </text>
            <text
              x="6.3"
              y="10.9"
              textAnchor="middle"
              fontSize="5.2"
              fontWeight="700"
              fontFamily="var(--font-serif)"
              fill="#F3EEE3"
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
      {/* 飛簷翹角黑瓦屋頂 */}
      <path
        d="M -11.2 -1.2 Q -6 -4.6 0 -8.2 Q 6 -4.6 11.2 -1.2 Q 5.2 -2.4 0 -2.4 Q -5.2 -2.4 -11.2 -1.2 Z"
        fill={roofColor}
        stroke="#F3EEE3"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* 鑄劍爐口微赤火光（啞光硃砂，零霓虹） */}
      <path
        d="M -4.2 6.8 L -4.2 2.4 A 2.6 2.6 0 0 1 1 2.4 L 1 6.8 Z"
        fill={hearthColor}
        stroke="#1F2426"
        strokeWidth="0.7"
      />
      {/* 門側鐵砧小剪影 */}
      <path d="M 3 5.2 L 6.2 5.2 L 5.4 6.8 L 3.6 6.8 Z" fill="#1F2426" />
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
