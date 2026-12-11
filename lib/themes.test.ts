import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASTLEVANIA_MIASMA_SCALE,
  classifyAirSpirit,
  computePlantSmokeDynamics,
  computeWindmillDurationSec,
  getPapercraftEcologyLabel,
  getRpgAqhiSubtitle,
  getRpgLevelSubtitle,
  getRpgScoreSubtitle,
  getStorybookAirSpriteLabel,
  getStorybookAirSpriteTier,
  getThemePollutantFill,
  getWuxiaAirSpriteLabel,
  getWuxiaAirSpriteTier,
  getWuxiaLevelSubtitle,
  getXianxiaAirSpriteLabel,
  getXianxiaAirSpriteTier,
  getXianxiaLevelSubtitle,
  resolveWorldTheme,
  selectRepresentativeSpirits,
  STORYBOOK_GOUACHE_SCALE,
  WORLD_THEME_LIST,
  WORLD_THEMES,
  WUXIA_INK_SCALE,
  XIANXIA_CELESTIAL_SCALE,
  type SpiritCandidate,
} from './themes';
import {
  getPollutantColor,
  parseUrlState,
  serializeUrlState,
  type AppUrlState,
} from './air-quality';
import { getCitizenMapVisual, getGoodAirScoreColor } from './healthMetrics';

test('resolveWorldTheme defaults safely to papercraft and accepts all 5 world themes & aliases', () => {
  assert.equal(resolveWorldTheme(undefined), 'papercraft');
  assert.equal(resolveWorldTheme(null), 'papercraft');
  assert.equal(resolveWorldTheme(''), 'papercraft');
  assert.equal(resolveWorldTheme('unknown'), 'papercraft');
  assert.equal(resolveWorldTheme('papercraft'), 'papercraft');
  assert.equal(resolveWorldTheme('castlevania'), 'castlevania');
  assert.equal(resolveWorldTheme('ghost'), 'castlevania');
  assert.equal(resolveWorldTheme('storybook'), 'storybook');
  assert.equal(resolveWorldTheme('fairytale'), 'storybook');
  assert.equal(resolveWorldTheme('wuxia'), 'wuxia');
  assert.equal(resolveWorldTheme('ink'), 'wuxia');
  assert.equal(resolveWorldTheme('xianxia'), 'xianxia');
  assert.equal(resolveWorldTheme('immortal'), 'xianxia');
  assert.equal(WORLD_THEME_LIST.length, 5);
  assert.equal(WORLD_THEMES.castlevania.label, '惡靈風');
  assert.equal(WORLD_THEMES.castlevania.shortLabel, '惡靈古堡');
  assert.equal(WORLD_THEMES.storybook.label, '童話繪本');
  assert.equal(WORLD_THEMES.storybook.shortLabel, '童話繪本');
  assert.equal(WORLD_THEMES.wuxia.label, '水墨江湖');
  assert.equal(WORLD_THEMES.wuxia.shortLabel, '水墨江湖');
  assert.equal(WORLD_THEMES.xianxia.label, '仙俠風');
  assert.equal(WORLD_THEMES.xianxia.shortLabel, '仙俠御劍');
  assert.deepEqual(WORLD_THEMES.xianxia.swatches, ['#0F1D28', '#47B89B', '#F2C96B']);
  assert.equal(WORLD_THEMES.xianxia.galleryTagline, '青黛玄天・碧玉流金');
  assert.equal(WORLD_THEMES.castlevania.layerLabels.spirits, '靈體特效');
  assert.equal(WORLD_THEMES.papercraft.layerLabels.spirits, '紙雕生態特效');
  assert.equal(WORLD_THEMES.storybook.layerLabels.spirits, '繪本小精靈');
  assert.equal(WORLD_THEMES.wuxia.layerLabels.spirits, '俠影飛燕墨霧');
  assert.equal(WORLD_THEMES.xianxia.layerLabels.spirits, '仙鶴道童靈符');

  // 世界觀下拉畫廊資料契約：每筆皆具 3 顆合法 Hex 色票與精簡短語（實詞 <= 8 字）
  for (const theme of WORLD_THEME_LIST) {
    assert.equal(theme.swatches.length, 3, `${theme.id} 必須提供 3 顆色票圓點`);
    for (const hex of theme.swatches) {
      assert.match(hex, /^#[0-9A-Fa-f]{6}$/, `${theme.id} 色票格式應為 6 碼 Hex：${hex}`);
    }
    const cleanWordCount = theme.galleryTagline.replace(/[・\s]/g, '').length;
    assert.ok(
      cleanWordCount >= 4 && cleanWordCount <= 8,
      `${theme.id} 畫廊短語應控制在 8 字以內，實得：${theme.galleryTagline}`
    );
  }
});

test('Xianxia celestial jade-gold palette, official override & 4-tier spirit classification work accurately', () => {
  assert.deepEqual(WORLD_THEMES.xianxia.artisticScale, XIANXIA_CELESTIAL_SCALE);
  assert.equal(getThemePollutantFill(0, 'watercolor', 'xianxia'), '#47B89B');
  assert.equal(getThemePollutantFill(1, 'watercolor', 'xianxia'), '#D8BA68');
  assert.equal(getThemePollutantFill(3, 'watercolor', 'xianxia'), '#CC4B52');
  assert.equal(getThemePollutantFill(5, 'watercolor', 'xianxia'), '#522B78');
  // Official MOENV palette must remain identical under xianxia theme
  assert.equal(getPollutantColor('aqi', 35, 'official', 'xianxia'), '#00E800');
  assert.equal(getPollutantColor('aqi', 165, 'official', 'xianxia'), '#FF0000');

  assert.equal(getXianxiaAirSpriteTier({ aqi: 30, goodAirScore: 90, aqhi: 2.1, levelIndex: 0 }), 'good');
  assert.equal(getXianxiaAirSpriteTier({ aqi: 70, goodAirScore: 67, aqhi: 4.8, levelIndex: 1 }), 'moderate');
  assert.equal(getXianxiaAirSpriteTier({ aqi: 120, goodAirScore: 52, aqhi: 6.4, levelIndex: 2 }), 'sensitive');
  assert.equal(getXianxiaAirSpriteTier({ aqi: 175, goodAirScore: 32, aqhi: 8.9, levelIndex: 3 }), 'unhealthy');

  assert.equal(getXianxiaAirSpriteLabel('good'), '御劍白鶴・靈氣充盈');
  assert.equal(getXianxiaAirSpriteLabel('moderate'), '祥雲道童・清雲舒朗');
  assert.equal(getXianxiaAirSpriteLabel('sensitive'), '掩面丹師・薄雲留意');
  assert.equal(getXianxiaAirSpriteLabel('unhealthy'), '雷霧劫雲・赤金靈符');
  assert.equal(getXianxiaLevelSubtitle(0), '靈氣充盈');
  assert.equal(getXianxiaLevelSubtitle(3), '丹火劫霧');
});

test('Wuxia Xuan-paper mineral palette, official override & 4-tier wuxia sprite classification work accurately', () => {
  assert.deepEqual(WORLD_THEMES.wuxia.artisticScale, WUXIA_INK_SCALE);
  assert.equal(getThemePollutantFill(0, 'watercolor', 'wuxia'), '#6F9A8B');
  assert.equal(getThemePollutantFill(3, 'watercolor', 'wuxia'), '#B83B2E');
  assert.equal(getThemePollutantFill(5, 'watercolor', 'wuxia'), '#3E3336');
  // Official MOENV palette must remain identical under wuxia theme
  assert.equal(getPollutantColor('aqi', 35, 'official', 'wuxia'), '#00E800');
  assert.equal(getPollutantColor('aqi', 165, 'official', 'wuxia'), '#FF0000');

  assert.equal(getWuxiaAirSpriteTier({ aqi: 32, goodAirScore: 88, aqhi: 2.3, levelIndex: 0 }), 'good');
  assert.equal(getWuxiaAirSpriteTier({ aqi: 74, goodAirScore: 66, aqhi: 4.9, levelIndex: 1 }), 'moderate');
  assert.equal(getWuxiaAirSpriteTier({ aqi: 122, goodAirScore: 51, aqhi: 6.5, levelIndex: 2 }), 'sensitive');
  assert.equal(getWuxiaAirSpriteTier({ aqi: 172, goodAirScore: 34, aqhi: 8.8, levelIndex: 3 }), 'unhealthy');

  assert.equal(getWuxiaAirSpriteLabel('good'), '竹笠飛燕・清風拂林');
  assert.equal(getWuxiaAirSpriteLabel('moderate'), '紙扇過客・雲淡風輕');
  assert.equal(getWuxiaAirSpriteLabel('sensitive'), '掩袖旅人・薄煙留意');
  assert.equal(getWuxiaAirSpriteLabel('unhealthy'), '墨霧毒瘴・高污警示');
  assert.equal(getWuxiaLevelSubtitle(0), '清風拂林');
  assert.equal(getWuxiaLevelSubtitle(3), '墨霧毒瘴');
});

test('Storybook mineral gouache palette & 4-tier chibi sprite classification work accurately', () => {
  assert.deepEqual(WORLD_THEMES.storybook.artisticScale, STORYBOOK_GOUACHE_SCALE);
  assert.equal(getThemePollutantFill(0, 'watercolor', 'storybook'), '#84B38E');
  assert.equal(getThemePollutantFill(3, 'watercolor', 'storybook'), '#DF6D56');
  // Official MOENV palette must remain identical under storybook theme
  assert.equal(getPollutantColor('aqi', 35, 'official', 'storybook'), '#00E800');
  assert.equal(getPollutantColor('aqi', 165, 'official', 'storybook'), '#FF0000');

  assert.equal(getStorybookAirSpriteTier({ aqi: 36, goodAirScore: 86, aqhi: 2.5, levelIndex: 0 }), 'good');
  assert.equal(getStorybookAirSpriteTier({ aqi: 72, goodAirScore: 66, aqhi: 4.8, levelIndex: 1 }), 'moderate');
  assert.equal(getStorybookAirSpriteTier({ aqi: 118, goodAirScore: 52, aqhi: 6.4, levelIndex: 2 }), 'sensitive');
  assert.equal(getStorybookAirSpriteTier({ aqi: 168, goodAirScore: 36, aqhi: 8.6, levelIndex: 3 }), 'unhealthy');

  assert.equal(getStorybookAirSpriteLabel('good'), '雲朵小精靈・空氣清新');
  assert.equal(getStorybookAirSpriteLabel('moderate'), '風車小精靈・微風漫步');
  assert.equal(getStorybookAirSpriteLabel('sensitive'), '薄霧小精靈・敏感留意');
  assert.equal(getStorybookAirSpriteLabel('unhealthy'), '提燈小霧怪・空污警戒');
});

test('Castlevania miasma palette matches exact 6-tier dark-parchment hex codes and preserves official override', () => {
  assert.deepEqual(WORLD_THEMES.castlevania.artisticScale, [
    '#3C9D78',
    '#C9B14C',
    '#D96B38',
    '#B8293D',
    '#8B42D6',
    '#46185C',
  ]);
  assert.equal(getThemePollutantFill(0, 'watercolor', 'castlevania'), '#3C9D78');
  assert.equal(getThemePollutantFill(3, 'watercolor', 'castlevania'), '#B8293D');
  assert.equal(getThemePollutantFill(4, 'watercolor', 'castlevania'), '#8B42D6');
  assert.equal(getThemePollutantFill(5, 'watercolor', 'castlevania'), '#46185C');

  // Official MOENV palette must remain 100% identical even when Castlevania theme is active
  assert.equal(getPollutantColor('aqi', 35, 'official', 'castlevania'), '#00E800');
  assert.equal(getPollutantColor('aqi', 165, 'official', 'castlevania'), '#FF0000');
  assert.equal(getPollutantColor('aqi', 165, 'watercolor', 'castlevania'), CASTLEVANIA_MIASMA_SCALE[3]);
  assert.equal(getPollutantColor('aqi', 165, 'watercolor', 'papercraft'), '#C95A49');
});

test('Citizen health visuals adapt cleanly to Castlevania theme while keeping scientific scores exact', () => {
  const highPolluted = {
    aqi: 142,
    pm25: 52,
    pm10: 95,
    o3: 74,
    no2: 32,
    so2: 7,
    co: 0.7,
    wd: 35,
    ws: 2.1,
  };
  const paperVis = getCitizenMapVisual('高雄市', highPolluted, 'score', 'jogging', 'watercolor', 'papercraft');
  const castleVis = getCitizenMapVisual('高雄市', highPolluted, 'score', 'jogging', 'watercolor', 'castlevania');

  // Same exact numeric value & level index, distinct theme fill
  assert.equal(paperVis.valueText, castleVis.valueText);
  assert.equal(paperVis.levelIndex, castleVis.levelIndex);
  assert.notEqual(paperVis.fill, castleVis.fill);
  assert.equal(getGoodAirScoreColor(95, 'watercolor', 'castlevania').fill, '#3C9D78');
  assert.equal(getGoodAirScoreColor(40, 'watercolor', 'castlevania').fill, '#B8293D');
});

test('RPG grimoire flavor subtitles map all tiers in authentic Taiwan Traditional Chinese', () => {
  assert.equal(getRpgLevelSubtitle(0), '聖域清明');
  assert.equal(getRpgLevelSubtitle(1), '薄霧微起');
  assert.equal(getRpgLevelSubtitle(2), '魔瘴警訊');
  assert.equal(getRpgLevelSubtitle(3), '血月紅害');
  assert.equal(getRpgLevelSubtitle(4), '死靈紫爆');
  assert.equal(getRpgLevelSubtitle(5), '深淵黑瘴');

  assert.equal(getRpgScoreSubtitle(94), '聖域清明');
  assert.equal(getRpgScoreSubtitle(64), '薄霧微起');
  assert.equal(getRpgScoreSubtitle(50), '魔瘴警訊');
  assert.equal(getRpgScoreSubtitle(35), '血月紅害');
  assert.equal(getRpgScoreSubtitle(20), '死靈紫爆');
  assert.equal(getRpgAqhiSubtitle(8.2), '血月紅害');
});

test('classifyAirSpirit separates clean cute-ghost, moderate null, and multi-tier fierce-wraith accurately', () => {
  const cleanEast = classifyAirSpirit({ goodAirScore: 88, aqhi: 2.4, aqi: 32, levelIndex: 0 });
  assert.equal(cleanEast?.kind, 'cute-ghost');
  assert.equal(cleanEast?.label, '可愛幽靈棲息');

  const moderateMid = classifyAirSpirit({ goodAirScore: 65, aqhi: 5.1, aqi: 72, levelIndex: 1 });
  assert.equal(moderateMid, null);

  const orangeAlert = classifyAirSpirit({ goodAirScore: 52, aqhi: 6.8, aqi: 122, levelIndex: 2 });
  assert.equal(orangeAlert?.kind, 'fierce-wraith');
  assert.equal(orangeAlert?.severity, 1);

  const redAlert = classifyAirSpirit({ goodAirScore: 38, aqhi: 8.4, aqi: 162, levelIndex: 3 });
  assert.equal(redAlert?.kind, 'fierce-wraith');
  assert.equal(redAlert?.severity, 2);

  const purpleAlert = classifyAirSpirit({ goodAirScore: 22, aqhi: 10.2, aqi: 215, levelIndex: 4 });
  assert.equal(purpleAlert?.kind, 'fierce-wraith');
  assert.equal(purpleAlert?.severity, 3);

  // 聚焦主角模式（forceForFocus: true）：即使處於普通帶，也必定呈現對應動畫而非 null
  const focusedFair = classifyAirSpirit({
    goodAirScore: 66,
    aqhi: 4.8,
    aqi: 68,
    levelIndex: 1,
    forceForFocus: true,
  });
  assert.equal(focusedFair?.kind, 'cute-ghost');

  const focusedHighModerate = classifyAirSpirit({
    goodAirScore: 61,
    aqhi: 6.0,
    aqi: 92,
    levelIndex: 1,
    forceForFocus: true,
  });
  assert.equal(focusedHighModerate?.kind, 'fierce-wraith');
});

test('selectRepresentativeSpirits spaces spirits cleanly and always preserves hovered/focused county', () => {
  const candidates: SpiritCandidate[] = [
    {
      countyName: '花蓮縣',
      zone: 'east',
      x: 430,
      y: 350,
      status: { kind: 'cute-ghost', severity: 1, label: '可愛幽靈棲息' },
      priorityScore: 92,
    },
    {
      countyName: '臺東縣',
      zone: 'east',
      x: 395,
      y: 480,
      status: { kind: 'cute-ghost', severity: 1, label: '可愛幽靈棲息' },
      priorityScore: 88,
    },
    {
      countyName: '高雄市',
      zone: 'kaoping',
      x: 292,
      y: 525,
      status: { kind: 'fierce-wraith', severity: 2, label: '血月怨靈警戒' },
      priorityScore: 180,
    },
    {
      countyName: '屏東縣',
      zone: 'kaoping',
      x: 310,
      y: 540, // Very close to 高雄市 (< 56px)
      status: { kind: 'fierce-wraith', severity: 1, label: '魔瘴惡靈出沒' },
      priorityScore: 140,
    },
  ];

  const defaultPicked = selectRepresentativeSpirits(candidates, null, null, 7, 56);
  assert.equal(defaultPicked.some((s) => s.countyName === '高雄市'), true);
  assert.equal(defaultPicked.some((s) => s.countyName === '屏東縣'), false); // Decluttered due to proximity
  assert.equal(defaultPicked.some((s) => s.countyName === '花蓮縣'), true);

  // When hovering 屏東縣, it MUST be included immediately
  const hoveredPicked = selectRepresentativeSpirits(candidates, '屏東縣', null, 7, 56);
  assert.equal(hoveredPicked.some((s) => s.countyName === '屏東縣'), true);
});

test('URL share serialization omits theme & palette while parseUrlState stays backward-compatible with legacy ?theme=', () => {
  const availableDates = { '2025-12-10': ['06', '18'] };
  const defaults: AppUrlState = {
    theme: 'papercraft',
    tab: 'home',
    mode: 'single',
    metric: 'aqi',
    palette: 'watercolor',
    timeA: { date: '2025-12-10', hour: '18' },
    timeB: { date: '2025-12-10', hour: '06' },
    zone: 'all',
    county: null,
  };

  const castlevaniaState: AppUrlState = {
    ...defaults,
    theme: 'castlevania',
    palette: 'official',
    tab: 'params',
    mode: 'swipe',
    metric: 'pm25',
    county: '高雄市',
  };

  // Share links MUST exclude personal preferences (theme / palette)
  const qs = serializeUrlState(castlevaniaState);
  assert.doesNotMatch(qs, /theme=/);
  assert.doesNotMatch(qs, /palette=/);

  const parsed = parseUrlState(new URLSearchParams(qs), availableDates, defaults);
  assert.equal(parsed.theme, 'papercraft');
  assert.equal(parsed.palette, 'watercolor');
  assert.equal(parsed.tab, 'params');
  assert.equal(parsed.mode, 'swipe');
  assert.equal(parsed.metric, 'pm25');
  assert.equal(parsed.county, '高雄市');

  // Legacy shared URLs containing ?theme=castlevania or ?theme=ghost remain backward-compatible
  const parsedLegacyCastlevania = parseUrlState(
    new URLSearchParams('theme=castlevania&tab=params&county=高雄市'),
    availableDates,
    defaults
  );
  assert.equal(parsedLegacyCastlevania.theme, 'castlevania');
  assert.equal(parsedLegacyCastlevania.county, '高雄市');

  const parsedGhostAlias = parseUrlState(
    new URLSearchParams('theme=ghost&tab=home&county=花蓮縣'),
    availableDates,
    defaults
  );
  assert.equal(parsedGhostAlias.theme, 'castlevania');
  assert.equal(parsedGhostAlias.county, '花蓮縣');

  // Default state omits theme & palette cleanly
  const defaultQs = serializeUrlState(defaults);
  assert.doesNotMatch(defaultQs, /theme=/);
  assert.doesNotMatch(defaultQs, /palette=/);
  const parsedDefault = parseUrlState(new URLSearchParams(defaultQs), availableDates, defaults);
  assert.equal(parsedDefault.theme, 'papercraft');
});

test('papercraft ecology labels, windmill wind-speed duration, and plant smoke dynamics scale monotonically', () => {
  assert.equal(
    getPapercraftEcologyLabel({ kind: 'cute-ghost', severity: 1, label: '可愛幽靈棲息' }),
    '紙鶴滑翔・空氣清新'
  );
  assert.equal(
    getPapercraftEcologyLabel({ kind: 'fierce-wraith', severity: 1, label: '魔瘴惡靈出沒' }),
    '霧霾紙雲・空污提醒'
  );
  assert.equal(
    getPapercraftEcologyLabel({ kind: 'fierce-wraith', severity: 2, label: '血月怨靈警戒' }),
    '厚重霧霾・紅害警戒'
  );
  assert.equal(
    getPapercraftEcologyLabel({ kind: 'fierce-wraith', severity: 3, label: '深淵惡靈盤踞' }),
    '濃重霾雲・紫爆警戒'
  );

  // Stronger wind speed => shorter (faster) rotation cycle; stagnant wind => slow cycle
  const calmSec = computeWindmillDurationSec(0.3);
  const breezeSec = computeWindmillDurationSec(2.8);
  const monsoonSec = computeWindmillDurationSec(8.5);
  assert.equal(calmSec, 16);
  assert.ok(breezeSec < calmSec && breezeSec > monsoonSec);
  assert.ok(monsoonSec >= 1.6 && monsoonSec <= 2.2);

  // Higher power plant load => larger plume, faster smoke cycle, more amber embers
  const lowLoad = computePlantSmokeDynamics(30);
  const highLoad = computePlantSmokeDynamics(92);
  assert.ok(highLoad.plumeScale > lowLoad.plumeScale);
  assert.ok(highLoad.durationSec < lowLoad.durationSec);
  assert.equal(lowLoad.emberCount, 1);
  assert.equal(highLoad.emberCount, 3);
  assert.ok(highLoad.smokeOpacity > lowLoad.smokeOpacity);
});

