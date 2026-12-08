import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_TAIWAN_COUNTIES,
  COUNTY_TO_MOENV_AREA,
  MOENV_AIR_AREAS,
  MOENV_AREA_TO_COUNTIES,
  getCountiesInMoenvArea,
  getMoenvAreaForCounty,
  normalizeMoenvAreaName,
  normalizeTaiwanCounty,
} from './air-area-map';

test('22 縣市與 10 大環境部空品區為完全雙射覆蓋', () => {
  assert.equal(ALL_TAIWAN_COUNTIES.length, 22);
  assert.equal(MOENV_AIR_AREAS.length, 10);

  const covered = new Set<string>();
  for (const area of MOENV_AIR_AREAS) {
    const counties = MOENV_AREA_TO_COUNTIES[area];
    assert.ok(counties.length >= 1, `空品區 ${area} 至少應涵蓋 1 個縣市`);
    for (const c of counties) {
      assert.equal(COUNTY_TO_MOENV_AREA[c], area);
      covered.add(c);
    }
  }
  assert.equal(covered.size, 22);
});

test('normalizeTaiwanCounty 支援臺／台容錯、環保局尾綴與馬祖別名', () => {
  assert.equal(normalizeTaiwanCounty('台中市'), '臺中市');
  assert.equal(normalizeTaiwanCounty('台北市政府環境保護局'), '臺北市');
  assert.equal(normalizeTaiwanCounty('台南市環保局'), '臺南市');
  assert.equal(normalizeTaiwanCounty('台東縣'), '臺東縣');
  assert.equal(normalizeTaiwanCounty('雲林縣環境保護局'), '雲林縣');
  assert.equal(normalizeTaiwanCounty('馬祖'), '連江縣');
  assert.equal(normalizeTaiwanCounty(''), null);
  assert.equal(normalizeTaiwanCounty('未知縣市'), null);
});

test('getMoenvAreaForCounty 與 normalizeMoenvAreaName 正確映射 10 大空品區', () => {
  assert.equal(getMoenvAreaForCounty('台北市'), '北部');
  assert.equal(getMoenvAreaForCounty('宜蘭縣'), '宜蘭');
  assert.equal(getMoenvAreaForCounty('新竹縣'), '竹苗');
  assert.equal(getMoenvAreaForCounty('台中市'), '中部');
  assert.equal(getMoenvAreaForCounty('台南市'), '雲嘉南');
  assert.equal(getMoenvAreaForCounty('高雄市'), '高屏');
  assert.equal(getMoenvAreaForCounty('花蓮縣'), '花東');
  assert.equal(getMoenvAreaForCounty('連江縣'), '馬祖');
  assert.equal(getMoenvAreaForCounty('金門縣'), '金門');
  assert.equal(getMoenvAreaForCounty('澎湖縣'), '澎湖');

  assert.equal(normalizeMoenvAreaName('中部空品區'), '中部');
  assert.equal(normalizeMoenvAreaName('雲嘉南地區'), '雲嘉南');
  assert.equal(normalizeMoenvAreaName('連江縣'), '馬祖');
  assert.deepEqual(getCountiesInMoenvArea('高屏'), ['高雄市', '屏東縣']);
});
