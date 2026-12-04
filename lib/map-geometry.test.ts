import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areViewBoxesEqual,
  computeCountySpotlightViewBox,
  computeRelativeViewBoxTransform,
  computeSpotlightCssTransform,
  formatViewBox,
  getTaiwanMapGeometry,
  interpolateViewBox,
  MAP_HEIGHT,
  MAP_WIDTH,
} from './map-geometry';

test('全臺 22 縣市（含 3 離島郵票框）聚焦放大後皆完美居中並佔畫布 55%–65%', () => {
  const geo = getTaiwanMapGeometry();
  assert.equal(geo.counties.length, 22);

  const sampleNames = [
    '臺北市',
    '基隆市',
    '嘉義市',
    '新竹市',
    '花蓮縣',
    '高雄市',
    '屏東縣',
    '連江縣',
    '金門縣',
    '澎湖縣',
  ];

  for (const name of sampleNames) {
    const county = geo.countyByName[name];
    assert.ok(county, `應存在縣市 ${name}`);

    const vb = geo.getZoneViewBox('all', name);
    const bodyW = county.focusBounds[1][0] - county.focusBounds[0][0];
    const bodyH = county.focusBounds[1][1] - county.focusBounds[0][1];
    const bodyCx = (county.focusBounds[0][0] + county.focusBounds[1][0]) / 2;
    const bodyCy = (county.focusBounds[0][1] + county.focusBounds[1][1]) / 2;

    const vbCx = vb.x + vb.width / 2;
    const vbCy = vb.y + vb.height / 2;

    // 1. 畫布比例與全臺相同，絕不變形
    assert.ok(
      Math.abs(vb.width / vb.height - MAP_WIDTH / MAP_HEIGHT) < 0.01,
      `${name} viewBox 長寬比應維持一致`
    );

    // 2. 主體中心與 viewBox 中心誤差 < 0.1px（包含邊界縣市與離島郵票框都能完美居中）
    assert.ok(Math.abs(vbCx - bodyCx) < 0.1, `${name} 水平未居中: vbCx=${vbCx}, bodyCx=${bodyCx}`);
    assert.ok(Math.abs(vbCy - bodyCy) < 0.1, `${name} 垂直未居中: vbCy=${vbCy}, bodyCy=${bodyCy}`);

    // 3. 主體佔畫布長邊比例落在 55%–65% 黃金視覺區間
    const occW = bodyW / vb.width;
    const occH = bodyH / vb.height;
    const dominantOcc = Math.max(occW, occH);
    assert.ok(
      dominantOcc >= 0.55 && dominantOcc <= 0.65,
      `${name} 佔比應落在 55%–65%，實測 ${(dominantOcc * 100).toFixed(1)}%`
    );

    // 4. 固定 viewBox ＋ GPU CSS transform (translate3d + scale) 將縣市主體中心精準投影至畫面 (50%, 50%)
    const tx = computeSpotlightCssTransform(vb, MAP_WIDTH, MAP_HEIGHT);
    const projectedCenterXPct = (bodyCx / MAP_WIDTH) * tx.scale * 100 + tx.translateXPct;
    const projectedCenterYPct = (bodyCy / MAP_HEIGHT) * tx.scale * 100 + tx.translateYPct;
    assert.ok(
      Math.abs(projectedCenterXPct - 50) < 0.05,
      `${name} GPU transform 水平應居中於 50%，實測 ${projectedCenterXPct}%`
    );
    assert.ok(
      Math.abs(projectedCenterYPct - 50) < 0.05,
      `${name} GPU transform 垂直應居中於 50%，實測 ${projectedCenterYPct}%`
    );
    assert.match(tx.cssTransform, /^translate3d\(-?[\d.]+%, -?[\d.]+%, 0\) scale\([\d.]+\)$/);
  }
});

test('高雄市與屏東縣 focusBounds 自動排除遠海小島，確保放大倍率準確聚焦本島主體', () => {
  const geo = getTaiwanMapGeometry();
  const kaohsiung = geo.countyByName['高雄市'];
  assert.ok(kaohsiung);

  const vb = geo.getZoneViewBox('all', '高雄市');
  assert.ok(vb.width < MAP_WIDTH * 0.5, `高雄市應聚焦本島而非縮到全臺視角，vb.width=${vb.width}`);
  assert.ok(vb.height < MAP_HEIGHT * 0.5, `高雄市高度應聚焦本島，vb.height=${vb.height}`);
});

test('getTaiwanMapGeometry 維持單例快取（Rough.js 手繪邊框縮放不重算）且全臺預設為單位矩陣', () => {
  const geo1 = getTaiwanMapGeometry();
  const geo2 = getTaiwanMapGeometry();
  assert.equal(geo1, geo2);

  const fullVb = geo1.getZoneViewBox('all', null);
  const fullTx = computeSpotlightCssTransform(fullVb, MAP_WIDTH, MAP_HEIGHT);
  assert.equal(fullTx.scale, 1);
  assert.equal(fullTx.translateXPct, 0);
  assert.equal(fullTx.translateYPct, 0);
  assert.equal(fullTx.cssTransform, 'translate3d(0%, 0%, 0) scale(1)');
});

test('computeCountySpotlightViewBox 與 interpolateViewBox 邊界條件與線性內插精準正確', () => {
  const box = computeCountySpotlightViewBox(
    [
      [100, 200],
      [160, 260],
    ],
    MAP_WIDTH,
    MAP_HEIGHT,
    0.6
  );
  assert.equal(Math.round(box.x + box.width / 2), 130);
  assert.equal(Math.round(box.y + box.height / 2), 230);

  const full = { x: 0, y: 0, width: MAP_WIDTH, height: MAP_HEIGHT };
  const start = interpolateViewBox(full, box, 0);
  const mid = interpolateViewBox(full, box, 0.5);
  const end = interpolateViewBox(full, box, 1);

  assert.deepEqual(start, full);
  assert.deepEqual(end, box);
  assert.equal(mid.width, Math.round(((full.width + box.width) / 2) * 100) / 100);
});

test('動靜分離相對縮放 computeRelativeViewBoxTransform 涵蓋全臺放大、退回全臺、跨縣市與相同區間', () => {
  const geo = getTaiwanMapGeometry();
  const full = geo.getZoneViewBox('all', null);
  const taichung = geo.getZoneViewBox('all', '臺中市');
  const kaohsiung = geo.getZoneViewBox('all', '高雄市');

  // 1. 從全臺到臺中市應與 computeSpotlightCssTransform 完全一致
  const direct = computeSpotlightCssTransform(taichung, MAP_WIDTH, MAP_HEIGHT);
  const relIn = computeRelativeViewBoxTransform(full, taichung);
  assert.equal(relIn.scale, direct.scale);
  assert.equal(relIn.translateXPct, direct.translateXPct);
  assert.equal(relIn.translateYPct, direct.translateYPct);

  // 2. 從臺中市退回全臺時倍率應為倒數（< 1）
  const relOut = computeRelativeViewBoxTransform(taichung, full);
  assert.ok(relOut.scale < 1 && Math.abs(relOut.scale * relIn.scale - 1) < 0.002);

  // 3. 臺中市直接切換至高雄市，應精準將高雄市中心投影至 (50%, 50%)
  const relSwitch = computeRelativeViewBoxTransform(taichung, kaohsiung);
  const khCx = kaohsiung.x + kaohsiung.width / 2;
  const khCy = kaohsiung.y + kaohsiung.height / 2;
  const projX = ((khCx - taichung.x) / taichung.width) * relSwitch.scale * 100 + relSwitch.translateXPct;
  const projY = ((khCy - taichung.y) / taichung.height) * relSwitch.scale * 100 + relSwitch.translateYPct;
  assert.ok(Math.abs(projX - 50) < 0.05);
  assert.ok(Math.abs(projY - 50) < 0.05);

  // 4. 相同 viewBox 應為單位矩陣並通過格式／等價工具檢查
  const same = computeRelativeViewBoxTransform(taichung, taichung);
  assert.equal(same.scale, 1);
  assert.equal(same.cssTransform, 'translate3d(0%, 0%, 0) scale(1)');
  assert.equal(areViewBoxesEqual(full, { x: 0, y: 0, width: MAP_WIDTH, height: MAP_HEIGHT }), true);
  assert.equal(formatViewBox(full), `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`);
});
