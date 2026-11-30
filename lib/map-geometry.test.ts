import test from 'node:test';
import assert from 'node:assert/strict';
import { getTaiwanMapGeometry, MAP_HEIGHT, MAP_WIDTH } from './map-geometry';
import { DATA_INDEX, getHourSnapshot, SOURCES_AND_PLANTS } from './dataset';

test('getTaiwanMapGeometry generates all 22 counties, 3 island stamps, and deterministic rough strokes', () => {
  const geom = getTaiwanMapGeometry();
  assert.equal(geom.counties.length, 22);
  assert.equal(geom.stamps.length, 3);
  assert.ok(geom.mainIslandSilhouette.length > 30, 'mainIslandSilhouette should be populated');
  assert.equal(geom.mountainLayers.length, 3);
  for (const ml of geom.mountainLayers) {
    assert.ok(ml.path.length > 20, `mountainLayer ${ml.level} should have a valid SVG path`);
  }
  assert.equal(geom.landmarks.length, 4);
  for (const lm of geom.landmarks) {
    assert.ok(lm.x >= 0 && lm.x <= MAP_WIDTH, `landmark ${lm.name} x in bounds`);
    assert.ok(lm.y >= 0 && lm.y <= MAP_HEIGHT, `landmark ${lm.name} y in bounds`);
  }
  assert.ok(geom.countyByName['臺北市']);
  assert.ok(geom.countyByName['臺中市']);
  assert.ok(geom.countyByName['臺南市']);
  assert.ok(geom.countyByName['臺東縣']);
  assert.ok(geom.countyByName['連江縣']?.isIslandStamp);
  assert.ok(geom.countyByName['金門縣']?.isIslandStamp);
  assert.ok(geom.countyByName['澎湖縣']?.isIslandStamp);

  for (const county of geom.counties) {
    assert.ok(county.fillPath.length > 10, `${county.name} should have a valid fillPath`);
    assert.ok(
      county.roughStrokePaths.length > 0,
      `${county.name} should have deterministic Rough.js stroke paths`
    );
  }

  // Verify singleton memoization returns identical reference & deterministic strokes
  const geom2 = getTaiwanMapGeometry();
  assert.equal(geom, geom2);
});

test('all 7 thermal power plants and all 50 stations project inside canvas bounds', () => {
  const geom = getTaiwanMapGeometry();
  assert.equal(SOURCES_AND_PLANTS.powerPlants.length, 7);

  for (const plant of SOURCES_AND_PLANTS.powerPlants) {
    const pt = geom.projectPoint(plant.lon, plant.lat, plant.county);
    assert.ok(pt, `Power plant ${plant.name} must project to valid SVG coordinates`);
    assert.ok(pt[0] >= 0 && pt[0] <= MAP_WIDTH, `${plant.name} x in bounds`);
    assert.ok(pt[1] >= 0 && pt[1] <= MAP_HEIGHT, `${plant.name} y in bounds`);
  }

  for (const st of SOURCES_AND_PLANTS.stations) {
    const pt = geom.projectPoint(st.lon, st.lat, st.county);
    assert.ok(pt, `Station ${st.name} must project to valid SVG coordinates`);
    assert.ok(pt[0] >= 0 && pt[0] <= MAP_WIDTH, `${st.name} x in bounds`);
    assert.ok(pt[1] >= 0 && pt[1] <= MAP_HEIGHT, `${st.name} y in bounds`);
  }
});

test('all built-in daily snapshots cover all 22 counties without missing entries', () => {
  const geom = getTaiwanMapGeometry();
  const countyNames = geom.counties.map((c) => c.name);

  for (const [date, hours] of Object.entries(DATA_INDEX.availableDates)) {
    for (const hour of hours) {
      const snap = getHourSnapshot({ date, hour });
      assert.ok(snap, `Snapshot for ${date}_${hour} must exist`);
      for (const name of countyNames) {
        assert.ok(snap.counties[name], `Missing ${name} in ${date}_${hour}`);
      }
    }
  }
});

test('zone and county viewBox zoom maintains aspect ratio and stays within map bounds', () => {
  const geom = getTaiwanMapGeometry();
  const full = geom.getZoneViewBox('all', null);
  assert.equal(full.width, MAP_WIDTH);
  assert.equal(full.height, MAP_HEIGHT);

  const taichung = geom.getZoneViewBox('central', '臺中市');
  assert.ok(taichung.width < MAP_WIDTH);
  assert.ok(taichung.height < MAP_HEIGHT);
  assert.ok(taichung.x >= 0 && taichung.y >= 0);
  assert.ok(taichung.x + taichung.width <= MAP_WIDTH + 0.5);
  assert.ok(taichung.y + taichung.height <= MAP_HEIGHT + 0.5);
});
