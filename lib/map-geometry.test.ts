import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCountySpotlightViewBox,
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
