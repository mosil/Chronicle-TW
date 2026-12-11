import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getFallbackCoverAsset,
  getThemeCoverAsset,
  getThemeCovers,
  getVolumeCoverForTheme,
  getVolumeCoverSlot,
  THEME_COVERS,
  type ThemeCoverSlot,
} from './themeCovers';

const ALL_SLOTS: ThemeCoverSlot[] = ['chronicleHero', 'airCover', 'powerCover'];

test('五種世界觀各自對應正確的 3 張封面圖檔路徑與臺灣正體中文 alt 替代文字', () => {
  assert.equal(THEME_COVERS.papercraft.chronicleHero.src, '/og-chronicle.png');
  assert.equal(THEME_COVERS.papercraft.airCover.src, '/og-cover.jpg');
  assert.equal(THEME_COVERS.papercraft.powerCover.src, '/og-power.png');

  assert.equal(THEME_COVERS.castlevania.chronicleHero.src, '/og-chronicle-castlevania.png');
  assert.equal(THEME_COVERS.castlevania.airCover.src, '/og-air-castlevania.png');
  assert.equal(THEME_COVERS.castlevania.powerCover.src, '/og-power-castlevania.png');

  assert.equal(THEME_COVERS.storybook.chronicleHero.src, '/og-chronicle-storybook.png');
  assert.equal(THEME_COVERS.storybook.airCover.src, '/og-air-storybook.png');
  assert.equal(THEME_COVERS.storybook.powerCover.src, '/og-power-storybook.png');

  assert.equal(THEME_COVERS.wuxia.chronicleHero.src, '/og-chronicle-wuxia.png');
  assert.equal(THEME_COVERS.wuxia.airCover.src, '/og-air-wuxia.png');
  assert.equal(THEME_COVERS.wuxia.powerCover.src, '/og-power-wuxia.png');

  assert.equal(THEME_COVERS.xianxia.chronicleHero.src, '/og-chronicle-xianxia.png');
  assert.equal(THEME_COVERS.xianxia.airCover.src, '/og-air-xianxia.png');
  assert.equal(THEME_COVERS.xianxia.powerCover.src, '/og-power-xianxia.png');

  for (const theme of ['papercraft', 'castlevania', 'storybook', 'wuxia', 'xianxia'] as const) {
    const set = getThemeCovers(theme);
    for (const slot of ALL_SLOTS) {
      const asset = getThemeCoverAsset(theme, slot);
      assert.equal(asset.src, set[slot].src);
      assert.ok(asset.alt.trim().length >= 12, `${theme}.${slot} alt 文字不可過短`);
      assert.ok(asset.alt.includes('臺灣'), `${theme}.${slot} alt 應使用正體「臺」字`);
      const diskPath = path.join(process.cwd(), 'public', asset.src.replace(/^\//, ''));
      assert.equal(
        fs.existsSync(diskPath),
        true,
        `封面實體檔案應存在於 public/：${asset.src}`
      );
    }
  }
});

test('未知、空值或異常主題識別碼安全降級回傳暖光紙雕預設封面', () => {
  for (const invalid of [undefined, null, '', 'unknown-theme', 'dark', 'neon']) {
    const covers = getThemeCovers(invalid);
    assert.deepEqual(covers, THEME_COVERS.papercraft);
    assert.equal(getThemeCoverAsset(invalid, 'chronicleHero').src, '/og-chronicle.png');
    assert.equal(getThemeCoverAsset(invalid, 'airCover').src, '/og-cover.jpg');
    assert.equal(getThemeCoverAsset(invalid, 'powerCover').src, '/og-power.png');
  }

  // 向下相容舊版 ghost、ink 與 immortal 別名；其餘未支援字串皆安全降級至 papercraft
  assert.equal(getThemeCoverAsset('ghost', 'chronicleHero').src, '/og-chronicle-castlevania.png');
  assert.equal(getThemeCoverAsset('ink', 'chronicleHero').src, '/og-chronicle-wuxia.png');
  assert.equal(getThemeCoverAsset('immortal', 'chronicleHero').src, '/og-chronicle-xianxia.png');
  assert.equal(getThemeCoverAsset('fairy', 'powerCover').src, '/og-power.png');
});

test('破圖安全降級基準與專冊封面槽位映射皆維持一致', () => {
  assert.equal(getFallbackCoverAsset('chronicleHero').src, '/og-chronicle.png');
  assert.equal(getFallbackCoverAsset('airCover').src, '/og-cover.jpg');
  assert.equal(getFallbackCoverAsset('powerCover').src, '/og-power.png');

  assert.equal(getVolumeCoverSlot('air'), 'airCover');
  assert.equal(getVolumeCoverSlot('power'), 'powerCover');

  const castleAir = getVolumeCoverForTheme('air', 'castlevania');
  assert.equal(castleAir.src, '/og-air-castlevania.png');
  assert.equal(castleAir.fallbackSrc, '/og-cover.jpg');

  const storyPower = getVolumeCoverForTheme('power', 'storybook');
  assert.equal(storyPower.src, '/og-power-storybook.png');
  assert.equal(storyPower.fallbackSrc, '/og-power.png');

  const wuxiaAir = getVolumeCoverForTheme('air', 'wuxia');
  assert.equal(wuxiaAir.src, '/og-air-wuxia.png');
  assert.equal(wuxiaAir.fallbackSrc, '/og-cover.jpg');

  const wuxiaPower = getVolumeCoverForTheme('power', 'wuxia');
  assert.equal(wuxiaPower.src, '/og-power-wuxia.png');
  assert.equal(wuxiaPower.fallbackSrc, '/og-power.png');

  const xianxiaAir = getVolumeCoverForTheme('air', 'xianxia');
  assert.equal(xianxiaAir.src, '/og-air-xianxia.png');
  assert.equal(xianxiaAir.fallbackSrc, '/og-cover.jpg');

  const xianxiaPower = getVolumeCoverForTheme('power', 'xianxia');
  assert.equal(xianxiaPower.src, '/og-power-xianxia.png');
  assert.equal(xianxiaPower.fallbackSrc, '/og-power.png');
});
