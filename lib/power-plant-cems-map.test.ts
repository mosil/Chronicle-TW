import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POWER_PLANT_CEMS_MAP,
  classifyCemsIndustry,
  getPowerPlantCemsMapping,
  matchCemsRecordToPlant,
  resolvePlantIdAlias,
} from './power-plant-cems-map';

test('POWER_PLANT_CEMS_MAP 完整涵蓋專案 /air 與 /power 主力火力電廠與主要民營燃氣電廠', () => {
  const ids = new Set(POWER_PLANT_CEMS_MAP.map((p) => p.id));
  for (const required of [
    'taichung',
    'hsinta',
    'linkou',
    'datan',
    'tongxiao',
    'dalin',
    'mailiao',
    'hsiehho',
    'nanpu',
    'hoping',
    'everpower',
    'hsintao',
    'kuokuang',
    'chiahui',
    'sunba',
    'starbuck',
    'hsingneng',
  ]) {
    assert.ok(ids.has(required), `缺少電廠對照 ID: ${required}`);
  }

  assert.equal(resolvePlantIdAlias('coal-taichung'), 'taichung');
  assert.equal(resolvePlantIdAlias('gas-hsinta'), 'hsinta');
  assert.equal(resolvePlantIdAlias('coal-linkou'), 'linkou');
  assert.equal(resolvePlantIdAlias('gas-datan'), 'datan');
  assert.equal(resolvePlantIdAlias('gas-tongxiao'), 'tongxiao');
  assert.equal(resolvePlantIdAlias('coal-mailiao'), 'mailiao');
  assert.equal(getPowerPlantCemsMapping('coal-taichung')?.county, '臺中市');
});

test('matchCemsRecordToPlant 以縣市＋管制編號前綴或公司簡稱精準對照，並防止跨縣市誤配', () => {
  const taichungByAbbr = matchCemsRecordToPlant({
    county: '台中市環保局',
    abbr: '台灣電力股份有限公司台中發電廠',
    cno: 'L0299999',
  });
  assert.equal(taichungByAbbr?.id, 'taichung');

  const taichungByCno = matchCemsRecordToPlant({
    county: '臺中市',
    abbr: '台電公司',
    cno: 'L0200476',
  });
  assert.equal(taichungByCno?.id, 'taichung');

  const hsinta = matchCemsRecordToPlant({
    county: '高雄市',
    abbr: '興達發電廠',
    cno: 'S2700229',
  });
  assert.equal(hsinta?.id, 'hsinta');

  const mailiao = matchCemsRecordToPlant({
    county: '雲林縣',
    abbr: '麥寮汽電股份有限公司',
    cno: 'P5801727',
  });
  assert.equal(mailiao?.id, 'mailiao');

  const sunba = matchCemsRecordToPlant({
    county: '台南市',
    abbr: '森霸電力股份有限公司豐德發電廠',
    cno: 'R9300592',
  });
  assert.equal(sunba?.id, 'sunba');

  // 縣市不符時不得跨縣市誤配
  const wrongCounty = matchCemsRecordToPlant({
    county: '臺北市',
    abbr: '台中發電廠',
    cno: 'A0100001',
  });
  assert.equal(wrongCounty, null);
});

test('classifyCemsIndustry 正確區分發電業、焚化爐與鋼鐵石化水泥一般工業', () => {
  assert.equal(classifyCemsIndustry('台灣電力股份有限公司台中發電廠', 'L0200476', 'taichung'), 'power');
  assert.equal(classifyCemsIndustry('麥寮汽電股份有限公司'), 'power');
  assert.equal(classifyCemsIndustry('嘉惠電力股份有限公司'), 'power');

  assert.equal(classifyCemsIndustry('臺北市政府環境保護局木柵垃圾焚化廠'), 'incinerator');
  assert.equal(classifyCemsIndustry('臺中市后里資源回收廠'), 'incinerator');
  assert.equal(classifyCemsIndustry('高雄仁武垃圾資源回收廠'), 'incinerator');

  assert.equal(classifyCemsIndustry('中國鋼鐵股份有限公司'), 'industry');
  assert.equal(classifyCemsIndustry('台灣塑膠工業股份有限公司麥寮廠'), 'industry');
  assert.equal(classifyCemsIndustry('台灣水泥股份有限公司和平廠'), 'industry');
  assert.equal(classifyCemsIndustry('中龍鋼鐵股份有限公司'), 'industry');
});
