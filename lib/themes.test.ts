import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASTLEVANIA_MIASMA_SCALE,
  getRpgAqhiSubtitle,
  getRpgLevelSubtitle,
  getRpgScoreSubtitle,
  getThemePollutantFill,
  resolveWorldTheme,
  WORLD_THEMES,
} from './themes';
import {
  getPollutantColor,
  parseUrlState,
  serializeUrlState,
  type AppUrlState,
} from './air-quality';
import { getCitizenMapVisual, getGoodAirScoreColor } from './healthMetrics';

test('resolveWorldTheme defaults safely to papercraft and accepts castlevania', () => {
  assert.equal(resolveWorldTheme(undefined), 'papercraft');
  assert.equal(resolveWorldTheme(null), 'papercraft');
  assert.equal(resolveWorldTheme(''), 'papercraft');
  assert.equal(resolveWorldTheme('unknown'), 'papercraft');
  assert.equal(resolveWorldTheme('papercraft'), 'papercraft');
  assert.equal(resolveWorldTheme('castlevania'), 'castlevania');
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

test('URL serialization & parsing roundtrips ?theme=castlevania without losing tab, county, or time', () => {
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
    tab: 'params',
    mode: 'swipe',
    metric: 'pm25',
    county: '高雄市',
  };

  const qs = serializeUrlState(castlevaniaState);
  assert.match(qs, /theme=castlevania/);

  const parsed = parseUrlState(new URLSearchParams(qs), availableDates, defaults);
  assert.equal(parsed.theme, 'castlevania');
  assert.equal(parsed.tab, 'params');
  assert.equal(parsed.mode, 'swipe');
  assert.equal(parsed.metric, 'pm25');
  assert.equal(parsed.county, '高雄市');

  // Default papercraft omits ?theme= to stay clean and backward-compatible
  const defaultQs = serializeUrlState(defaults);
  assert.doesNotMatch(defaultQs, /theme=/);
  const parsedDefault = parseUrlState(new URLSearchParams(defaultQs), availableDates, defaults);
  assert.equal(parsedDefault.theme, 'papercraft');
});
