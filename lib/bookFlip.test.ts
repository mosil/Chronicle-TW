import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOK_CARD_CTA_LABEL,
  BOOK_FLIP_NAVIGATE_DELAY_MS,
  BOOK_FLIP_SAFETY_TIMEOUT_MS,
  BOOK_LIFT_DURATION_MS,
  BOOK_OPEN_TO_CURTAIN_MS,
  BOOK_REVEAL_FADE_MS,
  BOOK_REVEAL_SETTLE_MS,
  canReleaseBookCurtain,
  CHRONICLE_BOOK_VOLUMES,
  computeBookFlipStageGeometry,
  getBookVolumeSpec,
  normalizeRoutePath,
  prefersReducedMotion,
  resolveBookFlipCover,
  resolveBookNavigationAction,
  shouldInterceptBookClick,
} from './bookFlip';

test('書冊卡片按鈕文案統一精簡為「翻開」且涵蓋 VOL. 01 與 VOL. 02', () => {
  assert.equal(BOOK_CARD_CTA_LABEL, '翻開');
  assert.equal(CHRONICLE_BOOK_VOLUMES.length, 2);

  const air = getBookVolumeSpec('air');
  const power = getBookVolumeSpec('power');

  assert.equal(air.href, '/air');
  assert.equal(air.ctaLabel, '翻開');
  assert.equal(air.titlePageHeading, 'VOL. 01｜島嶼氣息');

  assert.equal(power.href, '/power');
  assert.equal(power.ctaLabel, '翻開');
  assert.equal(power.titlePageHeading, 'VOL. 02｜島嶼電流');
});

test('三段式全域翻書轉場時序與安全保底超時皆符合規範', () => {
  assert.equal(BOOK_LIFT_DURATION_MS, 260);
  assert.equal(BOOK_OPEN_TO_CURTAIN_MS, 460);
  assert.equal(BOOK_FLIP_NAVIGATE_DELAY_MS, BOOK_LIFT_DURATION_MS + BOOK_OPEN_TO_CURTAIN_MS);
  assert.ok(BOOK_REVEAL_SETTLE_MS >= 60 && BOOK_REVEAL_SETTLE_MS <= 140);
  assert.ok(BOOK_REVEAL_FADE_MS >= 260 && BOOK_REVEAL_FADE_MS <= 400);
  assert.equal(BOOK_FLIP_SAFETY_TIMEOUT_MS, 4000);
});

test('computeBookFlipStageGeometry 精準計算原位 FLIP 位移與縮放比例並安全處理缺值', () => {
  const viewport = { width: 1440, height: 900 };
  const leftCardRect = { left: 60, top: 460, width: 640, height: 420 };
  const rightCardRect = { left: 740, top: 460, width: 640, height: 420 };

  const leftGeo = computeBookFlipStageGeometry(leftCardRect, viewport);
  const rightGeo = computeBookFlipStageGeometry(rightCardRect, viewport);

  // 左側書卡原點應在視窗中心左側（initialX < 0），右側書卡在右側（initialX > 0）
  assert.ok(leftGeo.initialX < 0);
  assert.ok(rightGeo.initialX > 0);
  assert.equal(leftGeo.initialX, -rightGeo.initialX);
  assert.ok(leftGeo.targetWidth >= 256 && leftGeo.targetWidth <= 380);
  assert.ok(leftGeo.targetHeight >= 300 && leftGeo.targetHeight <= 430);
  assert.ok(leftGeo.initialScaleX > 0.45 && leftGeo.initialScaleX <= 2.1);
  assert.ok(leftGeo.initialScaleY > 0.45 && leftGeo.initialScaleY <= 2.1);

  // 無 originRect 時安全退回居中微微下移起手位置
  const fallbackGeo = computeBookFlipStageGeometry(null, viewport);
  assert.equal(fallbackGeo.initialX, 0);
  assert.ok(fallbackGeo.initialY > 0);
});

test('normalizeRoutePath 與 canReleaseBookCurtain 僅於滿版扉頁且目標路由就緒時解除遮罩', () => {
  assert.equal(normalizeRoutePath('/air/'), '/air');
  assert.equal(normalizeRoutePath('/power?foo=1#v=abc'), '/power');
  assert.equal(normalizeRoutePath('/'), '/');
  assert.equal(normalizeRoutePath(null), '/');

  // 尚未進入 curtain 階段時，絕不提前釋放
  assert.equal(
    canReleaseBookCurtain({ phase: 'lifting', currentPathname: '/air', targetHref: '/air' }),
    false
  );
  assert.equal(
    canReleaseBookCurtain({ phase: 'opening', currentPathname: '/air', targetHref: '/air' }),
    false
  );

  // 仍在首頁 / 時，即使已進入 curtain 也不得釋放（杜絕切頁前露底切片感）
  assert.equal(
    canReleaseBookCurtain({ phase: 'curtain', currentPathname: '/', targetHref: '/air' }),
    false
  );

  // 目標頁真正掛載（含靜態匯出尾斜線 /air/）後，才允許柔和淡出揭曉
  assert.equal(
    canReleaseBookCurtain({ phase: 'curtain', currentPathname: '/air', targetHref: '/air' }),
    true
  );
  assert.equal(
    canReleaseBookCurtain({ phase: 'curtain', currentPathname: '/air/', targetHref: '/air' }),
    true
  );
  assert.equal(
    canReleaseBookCurtain({ phase: 'curtain', currentPathname: '/power/', targetHref: '/power' }),
    true
  );
});

test('shouldInterceptBookClick 僅攔截無修飾鍵左鍵，保留 Cmd/Ctrl 與中鍵另開新分頁', () => {
  assert.equal(shouldInterceptBookClick({ button: 0 }), true);
  assert.equal(shouldInterceptBookClick({}), true);

  assert.equal(shouldInterceptBookClick({ button: 0, metaKey: true }), false);
  assert.equal(shouldInterceptBookClick({ button: 0, ctrlKey: true }), false);
  assert.equal(shouldInterceptBookClick({ button: 0, shiftKey: true }), false);
  assert.equal(shouldInterceptBookClick({ button: 0, altKey: true }), false);
  assert.equal(shouldInterceptBookClick({ button: 1 }), false);
  assert.equal(shouldInterceptBookClick({ button: 2 }), false);
  assert.equal(shouldInterceptBookClick({ button: 0, defaultPrevented: true }), false);
});

test('prefersReducedMotion 正確偵測系統減少動態效果設定並相容 SSR', () => {
  assert.equal(prefersReducedMotion(null), false);
  assert.equal(
    prefersReducedMotion({ matchMedia: () => ({ matches: true }) }),
    true
  );
  assert.equal(
    prefersReducedMotion({ matchMedia: () => ({ matches: false }) }),
    false
  );
});

test('resolveBookNavigationAction 完整涵蓋原生、防重複點擊、減少動態與 3D 翻書四種情境', () => {
  assert.equal(
    resolveBookNavigationAction({
      event: { button: 0, ctrlKey: true },
      isFlipping: false,
      reducedMotion: false,
    }),
    'native'
  );

  assert.equal(
    resolveBookNavigationAction({
      event: { button: 1 },
      isFlipping: true,
      reducedMotion: false,
    }),
    'native'
  );

  assert.equal(
    resolveBookNavigationAction({
      event: { button: 0 },
      isFlipping: true,
      reducedMotion: false,
    }),
    'ignore'
  );

  assert.equal(
    resolveBookNavigationAction({
      event: { button: 0 },
      isFlipping: false,
      reducedMotion: true,
    }),
    'instant'
  );

  assert.equal(
    resolveBookNavigationAction({
      event: { button: 0 },
      isFlipping: false,
      reducedMotion: false,
    }),
    'animate'
  );
});

test('3D 翻書轉場依目前世界觀主題傳遞一致封面並保留 papercraft 安全降級', () => {
  const airPaper = getBookVolumeSpec('air', 'papercraft');
  assert.equal(airPaper.coverSrc, '/og-cover.jpg');
  assert.equal(airPaper.fallbackCoverSrc, '/og-cover.jpg');

  const airCastle = getBookVolumeSpec('air', 'castlevania');
  assert.equal(airCastle.coverSrc, '/og-air-castlevania.png');
  assert.equal(airCastle.fallbackCoverSrc, '/og-cover.jpg');
  assert.ok(airCastle.coverAlt.includes('惡靈古堡'));

  const airStory = getBookVolumeSpec('air', 'storybook');
  assert.equal(airStory.coverSrc, '/og-air-storybook.png');
  assert.equal(airStory.fallbackCoverSrc, '/og-cover.jpg');
  assert.ok(airStory.coverAlt.includes('童話繪本'));

  const powerCastle = getBookVolumeSpec('power', 'castlevania');
  assert.equal(powerCastle.coverSrc, '/og-power-castlevania.png');
  assert.equal(powerCastle.fallbackCoverSrc, '/og-power.png');

  const powerStory = getBookVolumeSpec('power', 'storybook');
  assert.equal(powerStory.coverSrc, '/og-power-storybook.png');
  assert.equal(powerStory.fallbackCoverSrc, '/og-power.png');

  const airWuxia = getBookVolumeSpec('air', 'wuxia');
  assert.equal(airWuxia.coverSrc, '/og-air-wuxia.png');
  assert.equal(airWuxia.fallbackCoverSrc, '/og-cover.jpg');
  assert.ok(airWuxia.coverAlt.includes('水墨江湖'));

  const powerWuxia = getBookVolumeSpec('power', 'wuxia');
  assert.equal(powerWuxia.coverSrc, '/og-power-wuxia.png');
  assert.equal(powerWuxia.fallbackCoverSrc, '/og-power.png');
  assert.ok(powerWuxia.coverAlt.includes('水墨江湖'));

  const airXianxia = getBookVolumeSpec('air', 'xianxia');
  assert.equal(airXianxia.coverSrc, '/og-air-xianxia.png');
  assert.equal(airXianxia.fallbackCoverSrc, '/og-cover.jpg');
  assert.ok(airXianxia.coverAlt.includes('仙俠'));

  const powerXianxia = getBookVolumeSpec('power', 'xianxia');
  assert.equal(powerXianxia.coverSrc, '/og-power-xianxia.png');
  assert.equal(powerXianxia.fallbackCoverSrc, '/og-power.png');
  assert.ok(powerXianxia.coverAlt.includes('仙俠'));

  // 未知主題安全降級回傳暖光紙雕預設封面
  const unknownPower = resolveBookFlipCover('power', 'unknown-mode');
  assert.equal(unknownPower.src, '/og-power.png');
  assert.equal(unknownPower.fallbackSrc, '/og-power.png');
});
