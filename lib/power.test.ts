import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyFromLive,
  buildEnergySlicesFromHour,
  comparePowerYears,
  computeDuckCurveMetrics,
  describeReserveBadge,
  generatePlainLanguageGridInsight,
  getCountyRenewableColor,
  getCountyRenewableRankings,
  getCountyRenewablesForYear,
  getFacilityBaselineMW,
  getFacilityDynamicState,
  getReserveLightMeta,
  POWER_ENERGY_META,
} from './power';
import {
  POWER_DAILY_20261201,
  POWER_HISTORY_MIX,
  POWER_LIVE_DATA,
  resolveDataUrl,
} from './dataset';
import { getTaiwanMapGeometry } from './map-geometry';

const ALL_22_COUNTIES = getTaiwanMapGeometry().counties.map((c) => c.name);

test('《島嶼電流》即時示範資料包含 8 大能源別與 21 座代表電力設施', () => {
  assert.equal(POWER_LIVE_DATA.energyMix.length, 8);
  assert.equal(POWER_LIVE_DATA.facilities.length, 21);
  assert.ok(POWER_LIVE_DATA.totalGenerationMW > 25000);
  assert.ok(POWER_LIVE_DATA.reserveMarginPct >= 10);
  const categories = new Set(POWER_LIVE_DATA.facilities.map((f) => f.category));
  assert.ok(categories.has('wind'));
  assert.ok(categories.has('solar'));
  assert.ok(categories.has('hydro_pumped'));
  assert.ok(categories.has('gas'));
  assert.ok(categories.has('coal'));
  assert.ok(categories.has('nuclear'));
  assert.ok(categories.has('storage'));
});

test('備轉容量率燈號分級遵循台電標準（綠 / 黃 / 橘 / 紅）', () => {
  assert.equal(getReserveLightMeta(12.8).status, 'green');
  assert.equal(getReserveLightMeta(10.0).status, 'green');
  assert.equal(getReserveLightMeta(8.4).status, 'yellow');
  assert.equal(getReserveLightMeta(6.0).status, 'yellow');
  assert.equal(getReserveLightMeta(4.5).status, 'orange');
  assert.equal(getReserveLightMeta(2.1).status, 'red');
});

test('24 小時鴨子曲線正確呈現午間光電削峰與傍晚日落淨負載爬坡', () => {
  assert.equal(POWER_DAILY_20261201.hours.length, 24);
  const metrics = computeDuckCurveMetrics(POWER_DAILY_20261201.hours);
  assert.equal(metrics.points.length, 24);
  assert.ok(metrics.peakSolarMW >= 6000, '午間太陽能應超過 6,000 MW');
  assert.ok(
    ['11', '12', '13'].includes(metrics.peakSolarHour),
    `光電尖峰時段應落在正午前後，實得 ${metrics.peakSolarHour}`
  );
  assert.ok(metrics.eveningRampMW >= 5000, '日落傍晚淨負載爬坡量應顯著（>= 5,000 MW）');

  const h13 = POWER_DAILY_20261201.hours.find((h) => h.hour === '13')!;
  const h18 = POWER_DAILY_20261201.hours.find((h) => h.hour === '18')!;
  const h03 = POWER_DAILY_20261201.hours.find((h) => h.hour === '03')!;

  assert.equal(h13.pumpedMode, 'charging');
  assert.equal(h18.pumpedMode, 'discharging');
  assert.ok(h18.solarMW < 100);
  assert.ok(h18.gasMW > h13.gasMW + 3500);

  const slices13 = buildEnergySlicesFromHour(h13);
  const pctSum = slices13.slices.reduce((sum, s) => sum + s.pct, 0);
  assert.ok(pctSum >= 99.5 && pctSum <= 100.5);

  assert.ok(generatePlainLanguageGridInsight(h13).includes('太陽能'));
  assert.ok(generatePlainLanguageGridInsight(h18).includes('鴨子曲線'));
  assert.ok(generatePlainLanguageGridInsight(h03).includes('低谷'));
});

test('設施動態狀態隨小時變動（光電亮度、風機轉速與核電除役歸零）', () => {
  const solarFacility = POWER_LIVE_DATA.facilities.find((f) => f.category === 'solar')!;
  const windFacility = POWER_LIVE_DATA.facilities.find((f) => f.category === 'wind')!;
  const nuclearFacility = POWER_LIVE_DATA.facilities.find((f) => f.category === 'nuclear')!;

  const h13 = POWER_DAILY_20261201.hours.find((h) => h.hour === '13')!;
  const h18 = POWER_DAILY_20261201.hours.find((h) => h.hour === '18')!;

  const solarNoon = getFacilityDynamicState(solarFacility, h13);
  const solarEvening = getFacilityDynamicState(solarFacility, h18);
  assert.ok(solarNoon.solarGlowIntensity > 0.8);
  assert.ok(solarNoon.currentMW > solarEvening.currentMW);
  assert.ok(solarEvening.solarGlowIntensity < 0.05);

  const windState = getFacilityDynamicState(windFacility, h18);
  assert.ok(windState.windSpinSeconds >= 1.6 && windState.windSpinSeconds <= 5.2);

  const nuclearState = getFacilityDynamicState(nuclearFacility, h13);
  assert.equal(nuclearState.currentMW, 0);
  assert.equal(nuclearState.loadPct, 0);
  assert.ok(nuclearState.statusLabel.includes('除役'));
});

test('2014–2026 能源轉型比較與 22 縣市再生能源分布完整正規化為「臺」字', () => {
  const cmp = comparePowerYears(POWER_HISTORY_MIX, 2014, 2026);
  assert.ok(cmp);
  assert.ok(cmp.coalDeltaPct < 0, '燃煤占比應由 2014 往 2026 顯著下降');
  assert.ok(cmp.renewableDeltaPct > 10, '再生能源占比應大幅提升');
  assert.ok(cmp.carbonDeltaKg < 0, '電力排碳係數應下降');
  assert.ok(cmp.renewableGrowthRatio > 5);

  const counties2014 = getCountyRenewablesForYear(POWER_HISTORY_MIX, 2014);
  const counties2020 = getCountyRenewablesForYear(POWER_HISTORY_MIX, 2020);
  const counties2026 = getCountyRenewablesForYear(POWER_HISTORY_MIX, 2026);

  for (const county of ALL_22_COUNTIES) {
    assert.ok(counties2014[county], `2014 缺少縣市：${county}`);
    assert.ok(counties2020[county], `2020 缺少縣市：${county}`);
    assert.ok(counties2026[county], `2026 缺少縣市：${county}`);
    assert.ok(
      counties2020[county].totalMW >= counties2014[county].totalMW &&
        counties2020[county].totalMW <= counties2026[county].totalMW,
      `${county} 2020 內插應介於 2014 與 2026 之間`
    );
  }

  const rankings2026 = getCountyRenewableRankings(POWER_HISTORY_MIX, 2026);
  assert.equal(rankings2026.length, 22);
  assert.ok(rankings2026[0].totalMW >= rankings2026[1].totalMW);

  assert.notEqual(
    getCountyRenewableColor(4000, 'papercraft'),
    getCountyRenewableColor(4000, 'castlevania')
  );
  assert.notEqual(
    getCountyRenewableColor(4000, 'storybook'),
    getCountyRenewableColor(4000, 'castlevania')
  );
  assert.notEqual(
    getCountyRenewableColor(4000, 'storybook'),
    getCountyRenewableColor(4000, 'papercraft')
  );
  assert.notEqual(
    getCountyRenewableColor(4000, 'wuxia'),
    getCountyRenewableColor(4000, 'castlevania')
  );
  assert.notEqual(
    getCountyRenewableColor(4000, 'wuxia'),
    getCountyRenewableColor(4000, 'papercraft')
  );
  assert.notEqual(
    getCountyRenewableColor(4000, 'xianxia'),
    getCountyRenewableColor(4000, 'papercraft')
  );
  assert.notEqual(
    getCountyRenewableColor(4000, 'xianxia'),
    getCountyRenewableColor(4000, 'wuxia')
  );

  // 仙俠御劍 8 大能源別專屬標籤與色票皆應完整定義
  for (const meta of Object.values(POWER_ENERGY_META)) {
    assert.ok(meta.xianxiaLabel.trim().length >= 3, `${meta.id} 應具仙俠專屬名稱`);
    assert.match(meta.xianxiaColor, /^#[0-9A-Fa-f]{6}$/, `${meta.id} 應具合法 Hex 色碼`);
  }
  assert.equal(POWER_ENERGY_META.coal.xianxiaLabel, '青銅煉丹八卦爐');
  assert.equal(POWER_ENERGY_META.wind.xianxiaLabel, '碧玉風靈轉輪');
  assert.equal(POWER_ENERGY_META.solar.xianxiaLabel, '聚靈金陣');
});

test('編年史事件包含火力電廠連動 /air 縣市與電力資料網址安全解析', () => {
  assert.ok(POWER_HISTORY_MIX.unitEvents.length >= 14);
  const linkedAirEvents = POWER_HISTORY_MIX.unitEvents.filter((e) => Boolean(e.airCounty));
  assert.ok(linkedAirEvents.length >= 4, '應至少有 4 筆火力機組事件可連動至 /air');
  assert.equal(
    resolveDataUrl('power/live.json', 'https://air-data.chronicle.tw/data/'),
    'https://air-data.chronicle.tw/data/power/live.json'
  );
});

test('即時模式以同一份檔案的能源別出力為基準，不會把設施出力重複縮放', () => {
  const h13 = POWER_DAILY_20261201.hours.find((h) => h.hour === '13')!;
  const live = {
    dataMode: 'live' as const,
    energyMix: POWER_LIVE_DATA.energyMix.map((s) => (s.id === 'coal' ? { ...s, mw: 6863 } : s)),
  };
  const taichung = {
    ...POWER_LIVE_DATA.facilities.find((f) => f.id === 'coal-taichung')!,
    capacityMW: 7113,
    currentMW: 5104,
  };
  const baseline = getFacilityBaselineMW(live);
  assert.equal(getFacilityDynamicState(taichung, { ...h13, coalMW: 6863 }, baseline).currentMW, 5104);
  assert.equal(getFacilityDynamicState(taichung, { ...h13, coalMW: 3431.5 }, baseline).currentMW, 2552);
  assert.equal(getFacilityBaselineMW(POWER_LIVE_DATA).coal, 9760);
});

test('供電燈號只用於台電公布值，推估與缺值不給燈號，示範資料另行標示', () => {
  const rec = { reserveMarginPct: 15.9 };
  const official = describeReserveBadge({ ...rec, reserveMarginSource: 'forecast_peak' }, 'live');
  assert.equal(official.light?.status, 'green');
  assert.match(official.sourceNote, /今日尖峰/);

  const estimated = describeReserveBadge({ ...rec, reserveMarginSource: 'estimated' }, 'live');
  assert.equal(estimated.light, null);
  assert.match(estimated.label, /推估/);

  const none = describeReserveBadge({ ...rec, reserveMarginSource: 'unavailable' }, 'live');
  assert.equal(none.light, null);
  assert.equal(none.valueText, null);

  assert.match(describeReserveBadge(rec, 'live').sourceNote, /沒有記錄/);
  assert.match(describeReserveBadge(rec, 'seed').label, /^示範/);
});

test('逐時檔讀不到時，只以即時資料組成一個時段，不混用示範日', () => {
  const live = { ...POWER_LIVE_DATA, dataMode: 'live' as const, lastUpdated: '2026-12-26T09:00:00+08:00' };
  const daily = buildDailyFromLive(live);
  assert.equal(daily.dataMode, 'live');
  assert.equal(daily.date, '2026-12-26');
  assert.deepEqual(daily.hours.map((h) => h.hour), ['09']);
  assert.equal(daily.hours[0].gasMW, live.energyMix.find((s) => s.id === 'gas')?.mw);
});
