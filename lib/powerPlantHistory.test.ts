import test from 'node:test';
import assert from 'node:assert/strict';
import { POWER_PLANT_HISTORY_DATA } from './dataset';
import {
  buildCountyCoalOverlaySeries,
  getHostPlantsForCounty,
  getNearbyHistoryPlantForCounty,
  MILESTONE_CATEGORY_META,
  summarizePlantCoalReduction,
} from './powerPlantHistory';

test('power_plant_history.json covers all 5 major thermal coal plants with 2014-2026 records', () => {
  const ids = POWER_PLANT_HISTORY_DATA.plants.map((p) => p.id);
  assert.deepEqual(ids, ['taichung', 'hsinta', 'dalin', 'linkou', 'mailiao']);
  for (const plant of POWER_PLANT_HISTORY_DATA.plants) {
    assert.ok(plant.years.length >= 13, `${plant.name} should have 2014-2026 records`);
    assert.ok(plant.milestones.length >= 3, `${plant.name} should have categorized milestones`);
    for (const ms of plant.milestones) {
      assert.ok(
        ms.category in MILESTONE_CATEGORY_META,
        `Milestone category ${ms.category} must be valid`
      );
    }
  }
});

test('summarizePlantCoalReduction accurately captures Taichung 2014 peak (~1839 Mt) and cumulative reduction', () => {
  const taichung = POWER_PLANT_HISTORY_DATA.plants.find((p) => p.id === 'taichung');
  assert.ok(taichung);
  const summary = summarizePlantCoalReduction(taichung);
  assert.equal(summary.peakYear, 2014);
  assert.equal(summary.peakCoalMt, 1839);
  assert.ok(summary.latestCoalMt < 1200);
  assert.ok(summary.coalDeltaMt < -600);
  assert.ok(summary.coalReductionPct > 35);
  assert.ok(summary.emissionReductionPct !== null && summary.emissionReductionPct > 70);
});

test('getHostPlantsForCounty normalizes 台 to 臺 and exposes both Kaohsiung coal plants', () => {
  const taichungHosts = getHostPlantsForCounty(POWER_PLANT_HISTORY_DATA, '台中市');
  assert.equal(taichungHosts.length, 1);
  assert.equal(taichungHosts[0].id, 'taichung');

  const kaohsiungHosts = getHostPlantsForCounty(POWER_PLANT_HISTORY_DATA, '高雄市');
  assert.deepEqual(
    kaohsiungHosts.map((p) => p.id),
    ['hsinta', 'dalin']
  );

  const taitungHosts = getHostPlantsForCounty(POWER_PLANT_HISTORY_DATA, '臺東縣');
  assert.equal(taitungHosts.length, 0);
});

test('getNearbyHistoryPlantForCounty resolves affected counties and buildCountyCoalOverlaySeries handles pre-2014 nulls', () => {
  const changhuaMatch = getNearbyHistoryPlantForCounty(POWER_PLANT_HISTORY_DATA, '彰化縣');
  assert.ok(changhuaMatch);
  assert.equal(changhuaMatch.plant.id, 'taichung');
  assert.equal(changhuaMatch.isLocalHost, false);

  const visibleYears = [2010, 2012, 2014, 2019, 2025];
  const overlay = buildCountyCoalOverlaySeries(
    POWER_PLANT_HISTORY_DATA,
    '臺中市',
    visibleYears
  );
  assert.ok(overlay);
  assert.equal(overlay.points[0].coalMt, null);
  assert.equal(overlay.points[2].coalMt, 1839);
  assert.equal(overlay.points[3].milestones.length, 1);
  assert.equal(overlay.points[3].milestones[0].category, 'coal_cut');
  assert.ok(overlay.coalYMax >= 2000);
});
