import test from 'node:test';
import assert from 'node:assert/strict';
import { MOENV_AIR_AREAS } from './air-area-map';
import { SOURCES_AND_PLANTS } from './dataset';
import { splitForecastContentByDate } from './forecast-dates';
import { parseSandstormImpactAreas } from './moenv-normalizer';
import {
  attributeCountyWeather,
  parseAreaMentions,
  parseForecastSignals,
  selectLocalWindStations,
  summarizeNationalSignals,
  summarizeSynopticWind,
} from './regional-attribution';
import type { PollutantReading, StationMeta } from './types';

// 環境部 AQF_P_01 2026-12-24 10:30 發布之原文全文與同日沙塵公告
const REAL_FORECAST = `發布：2026-12-24 10:30（臺北）

今（24）日環境風場為東北東風至偏東風，中南部風速較弱，污染物易累積。依10時監測結果，宜蘭、花東空品區及澎湖為「良好」等級；北部、竹苗、中部、雲嘉南空品區及馬祖、金門為「普通」等級；高屏空品區為「橘色提醒」等級。
依監測資料及氣象署24日10時氣象資料顯示：24日環境風場為東北東風至偏東風，西半部位於弱風區，污染物稍易累積；清晨中南部地區有局部霧或低雲影響能見度。宜蘭、花東空品區為「良好」等級；北部、竹苗、中部、雲嘉南、高屏空品區及金門、澎湖為「普通」等級；馬祖為「橘色提醒」等級。
24日上半天竹苗、宜蘭、花東空品區及澎湖為「良好」等級；北部、中部、雲嘉南、高屏空品區及馬祖、金門為「普通」等級。24日下半天宜蘭、花東空品區為「良好」等級；北部、竹苗、中部、雲嘉南、高屏空品區及金門、澎湖為「普通」等級；馬祖為「橘色提醒」等級。
25日強烈大陸冷氣團或寒流南下，環境風場轉為東北風，東北風可能挾帶微量境外污染物移入，中南部污染物稍易累積；彰化以南沿海地區風速較強，可能引發地表揚塵現象影響空氣品質及能見度。宜蘭、花東空品區為「良好」等級；北部、竹苗、中部、雲嘉南、高屏空品區及馬祖、金門、澎湖為「普通」等級。
26日強烈大陸冷氣團或寒流影響，環境風場仍為東北風，東北風可能持續挾帶微量境外污染物移入，中南部污染物稍易累積；彰化以南沿海地區風速較強，可能引發地表揚塵現象影響空氣品質及能見度。花東空品區為「良好」等級；北部、竹苗、中部、高屏、宜蘭空品區及馬祖、金門、澎湖為「普通」等級，北部零星地區及離島短時間可能達橘色提醒等級；雲嘉南空品區為「橘色提醒」等級。
27日強烈大陸冷氣團或寒流影響，環境風場持續為東北風，迎風面擴散條件良好，中南部位於下風處，污染物稍易累積。竹苗、宜蘭、花東空品區及澎湖為「良好」等級；北部、中部、雲嘉南、高屏空品區及馬祖、金門為「普通」等級。未來一週，24日環境風場為東北東風至偏東風，西半部位於弱風區，污染物稍易累積；25日至27日環境風場為東北風，中南部污染物稍易累積，惟25日至26日東北風可能挾帶微量境外污染物移入，彰化以南沿海地區風速較強，可能引發地表揚塵現象影響空氣品質及能見度；28日至29日環境風場為偏東風，西半部位於背風側，污染物稍易累積。空氣品質受氣象條件影響大，有其不確定性，請隨時留意最新空氣品質資訊。

沙塵公告： 115年12月25日10時前沙塵對臺灣無顯著影響。`;
const REAL_BY_DATE = splitForecastContentByDate(REAL_FORECAST, '2026-12-24T02:30:00.000Z');

function makeReading(overrides: Partial<PollutantReading> = {}): PollutantReading {
  return { aqi: 42, pm25: 11, pm10: 24, o3: 32, no2: 10, so2: 1.8, co: 0.3, wd: 45, ws: 2.5, ...overrides };
}

function wind(wd: number, ws: number): PollutantReading {
  return makeReading({ wd, ws });
}

/** 摘要成「類別」或「類別?」（? 代表 hedged） */
function summarize(text: string) {
  const { national, byArea } = parseForecastSignals(text);
  const brief = (list: typeof national = []) => list.map((s) => `${s.kind}${s.hedged ? '?' : ''}`);
  return {
    national: brief(national),
    area: (name: (typeof MOENV_AIR_AREAS)[number]) => brief(byArea[name]),
    areas: MOENV_AIR_AREAS.filter((a) => byArea[a]?.length),
  };
}

test('真實原文 25 日：境外留在全臺概況，累積與揚塵只綁點名地區', () => {
  const day = REAL_BY_DATE['2026-12-25'];
  const result = summarize(day);
  assert.deepEqual(result.national, ['external?']);
  for (const area of ['中部', '雲嘉南', '高屏'] as const) {
    assert.deepEqual(result.area(area), ['accumulation?', 'surface_dust?'], area);
  }
  assert.deepEqual(result.areas, ['中部', '雲嘉南', '高屏']);

  const dustCounties = [
    '基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣',
    '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣',
    '臺東縣', '澎湖縣', '金門縣', '連江縣',
  ].filter((countyName) =>
    attributeCountyWeather({ countyName, reading: makeReading(), forecastText: day }).signals.some(
      (s) => s.kind === 'surface_dust'
    )
  );
  assert.deepEqual(dustCounties, ['彰化縣', '雲林縣', '嘉義縣', '臺南市', '高雄市', '屏東縣']);
});

test('真實原文 27 日沒有境外、28 日西半部五區為累積', () => {
  const day27 = summarize(REAL_BY_DATE['2026-12-27']);
  assert.deepEqual(day27.national, ['dispersed']);
  for (const area of MOENV_AIR_AREAS) {
    assert.equal(day27.area(area).some((k) => k.startsWith('external')), false, area);
  }
  const day28 = summarize(REAL_BY_DATE['2026-12-28']);
  assert.deepEqual(day28.areas, ['北部', '竹苗', '中部', '雲嘉南', '高屏']);
  for (const area of day28.areas) assert.deepEqual(day28.area(area), ['accumulation?']);
});

test('地區綁定：不跨段繼承、大尺度主詞歸零、只寫背風側不綁地區', () => {
  const inherited = summarize('中南部風速較弱，污染物易累積。');
  assert.deepEqual(inherited.areas, ['中部', '雲嘉南', '高屏']);
  for (const text of [
    '中南部風速較弱；污染物易累積。',
    '中南部風速較弱，東北風挾帶污染物易累積。',
    '背風側污染物易累積。',
    '中部風速較弱，下風處污染物易累積。',
    '全臺擴散條件不佳。',
    '北部風速較弱，其他地區污染物易累積。',
  ]) {
    const result = summarize(text);
    assert.deepEqual(result.areas, [], text);
    assert.deepEqual(result.national, ['accumulation'], text);
  }
  assert.deepEqual(summarize('北部擴散良好、中南部易累積。').area('北部'), ['dispersed']);
  assert.deepEqual(summarize('高屏空品區為「良好」等級。').areas, []);
});

test('否定、減弱與解除不產生訊號；冷氣團南下與雨量累積不誤判', () => {
  for (const text of [
    '境外影響減弱。',
    '無境外污染。',
    '北部受境外污染影響，但逐漸減弱。',
    '北部境外影響已解除。',
    '強烈大陸冷氣團或寒流南下。',
    '中南部污染物不易累積。',
    '北部累積雨量偏高。',
  ]) {
    const { national, areas } = summarize(text);
    assert.deepEqual([national, areas], [[], []], text);
  }
  assert.deepEqual(summarize('北部擴散條件轉佳。').area('北部'), ['dispersed']);
  assert.deepEqual(summarize('北部擴散條件由佳轉差。').area('北部'), ['accumulation']);
  assert.deepEqual(summarize('未來境外污染物將影響北部。').area('北部'), ['external']);
  assert.deepEqual(summarize('雲林沿海恐有河川揚塵。').area('雲嘉南'), ['surface_dust?']);
});

test('parseAreaMentions 支援常見寫法，不把「東北部」當成北部', () => {
  const counties = (text: string) => parseAreaMentions(text).mentions.flatMap((m) => m.counties);
  assert.deepEqual(counties('東北部'), ['宜蘭縣']);
  assert.deepEqual(counties('桃竹苗'), ['桃園市', '新竹市', '新竹縣', '苗栗縣']);
  assert.deepEqual(counties('嘉南'), ['嘉義市', '嘉義縣', '臺南市']);
  assert.deepEqual(counties('台中市'), ['臺中市']);
  assert.deepEqual(counties('彰化以南沿海'), [
    '彰化縣', '雲林縣', '嘉義縣', '臺南市', '高雄市', '屏東縣',
  ]);
  assert.deepEqual(counties('中國大陸東北部'), []);
  assert.deepEqual(counties('臺灣東部海面'), []);
});

test('同區同類去重保留較早原文，較晚敘述只補上未涵蓋的縣市', () => {
  const { byArea } = parseForecastSignals('彰化縣污染物易累積。中部污染物稍易累積。');
  assert.deepEqual(
    byArea['中部']?.map((s) => [s.hedged, s.counties]),
    [
      [false, ['彰化縣']],
      [true, ['臺中市', '南投縣']],
    ]
  );
});

test('summarizeSynopticWind 依角度、站數、一致度與弱風判定風型', () => {
  const anchors = (a: PollutantReading, b: PollutantReading, c: PollutantReading, d?: PollutantReading) => ({
    富貴角: a, 馬祖: b, 馬公: c, ...(d ? { 恆春: d } : {}),
  });
  const same = (wd: number, ws = 4) =>
    summarizeSynopticWind(anchors(wind(wd, ws), wind(wd, ws), wind(wd, ws)));
  for (const [wd, type] of [
    [339, 'unclear'], [340, 'northeasterly'], [64, 'northeasterly'], [65, 'easterly'],
    [114, 'easterly'], [115, 'unclear'], [180, 'southwesterly'], [259, 'southwesterly'], [260, 'unclear'],
  ] as const) {
    assert.equal(same(wd).type, type, String(wd));
  }
  assert.equal(same(20, 1.5).type, 'weak');

  const twoStations = summarizeSynopticWind({ 富貴角: wind(20, 4), 馬祖: wind(20, 4) });
  assert.deepEqual([twoStations.type, twoStations.direction], ['unclear', null]);
  const scattered = summarizeSynopticWind(anchors(wind(0, 4), wind(120, 4), wind(240, 4)));
  assert.deepEqual([scattered.type, scattered.direction], ['unclear', null]);

  // 缺值與接近靜風的測站不納入方向
  const filtered = summarizeSynopticWind(
    anchors(wind(20, 4), wind(20, 4), wind(20, 4), wind(200, 0.3))
  );
  assert.deepEqual(filtered.anchorStations, ['富貴角', '馬祖', '馬公']);
  assert.equal(filtered.type, 'northeasterly');
  const missing = summarizeSynopticWind(
    anchors(wind(20, 4), wind(20, 4), makeReading({ wd: 0, ws: 0, missing: ['wd', 'ws'] }))
  );
  assert.equal(missing.type, 'unclear');
});

test('實測累積需要 AQI 偏高、弱風且至少 2 個有效風速測站', () => {
  const observe = (aqi: number, speeds: number[]) =>
    attributeCountyWeather({
      countyName: '高雄市',
      reading: makeReading({ aqi, ws: speeds[0] }),
      stations: speeds.map((ws, i) => ({ name: `測站${i}`, reading: makeReading({ ws }) })),
    }).signals;
  assert.deepEqual(observe(80, [1.2, 1.6]), [
    { kind: 'accumulation', source: 'observed', hedged: false, sourceText: '' },
  ]);
  assert.deepEqual(observe(80, [1.2]), []);
  assert.deepEqual(observe(40, [1.2, 1.6]), []);
  assert.deepEqual(observe(80, [2.0, 2.0]), []);
});

test('矛盾只針對語氣肯定的預報', () => {
  const check = (forecastText: string, aqi: number, ws: number) =>
    attributeCountyWeather({ countyName: '高雄市', reading: makeReading({ aqi, ws }), forecastText });
  assert.equal(check('高屏污染物易累積。', 40, 3.5).check, 'conflict');
  assert.equal(check('高屏污染物易累積。', 40, 2.5).check, 'match');
  assert.equal(check('高屏污染物稍易累積。', 40, 3.5).check, 'match');
  assert.equal(check('高屏受境外污染影響。', 40, 1).check, 'conflict');
  assert.equal(check('高屏擴散條件良好。', 101, 2.5).check, 'conflict');
  assert.equal(check('高屏擴散條件良好。', 100, 2.5).check, 'match');
  assert.deepEqual(check('高屏受境外污染影響。', 40, 1).signals, []);
  assert.equal(check('', 80, 2.5).check, 'insufficient');
  assert.equal(
    attributeCountyWeather({
      countyName: '高雄市',
      reading: makeReading({ aqi: 0, missing: ['aqi'] }),
      forecastText: '高屏受境外污染影響。',
    }).check,
    'insufficient'
  );
});

test('上風區佐證只在偏北風型且平均 PM2.5 ≥ 20 時列入 basis', () => {
  const basis = (type: 'northeasterly' | 'easterly', pm25: number) =>
    attributeCountyWeather({
      countyName: '臺南市',
      reading: makeReading({ aqi: 80 }),
      synopticWind: { type, direction: 30, consistency: 0.9, anchorStations: [] },
      counties: {
        臺中市: makeReading({ pm25 }),
        南投縣: makeReading({ pm25: 0, missing: ['pm25'] }),
      },
    }).basis.some((b) => b.includes('上風處的中部'));
  assert.equal(basis('northeasterly', 20), true);
  assert.equal(basis('northeasterly', 19.9), false);
  assert.equal(basis('easterly', 40), false);
});

test('summarizeNationalSignals 保留「可能」，原文有「微量」才寫微量', () => {
  const summary = (text: string) => summarizeNationalSignals(parseForecastSignals(text).national);
  assert.equal(
    summary('環境風場轉為東北風，東北風可能挾帶微量境外污染物移入。'),
    '全臺概況：預報提到可能有微量境外污染移入。'
  );
  assert.equal(summary('東北風可能挾帶境外污染物移入。'), '全臺概況：預報提到可能有境外污染移入。');
  assert.equal(summary('東北風挾帶境外污染物移入。'), '全臺概況：預報提到有境外污染移入。');
  // 只談迎風面的敘述不得寫成全臺都不錯
  assert.equal(summary('迎風面擴散條件良好。'), '全臺概況：預報提到迎風面擴散條件不錯。');
  assert.equal(summary('中南部污染物稍易累積。'), null);
  assert.equal(summary(''), null);
});

test('只有背景站的縣市清單與測站主檔一致', () => {
  const byCounty = new Map<string, StationMeta[]>();
  for (const station of SOURCES_AND_PLANTS.stations) {
    byCounty.set(station.county, [...(byCounty.get(station.county) ?? []), station]);
  }
  for (const [county, stations] of byCounty) {
    const selected = selectLocalWindStations(
      county,
      stations.map(({ name, type }) => ({ name, type, reading: makeReading() }))
    );
    assert.ok(selected.length > 0, `${county} 沒有可用的風速測站`);
    const onlyBackground = stations.every((s) => s.type === 'background');
    assert.equal(selected.some((s) => s.type === 'background'), onlyBackground, county);
  }
});

test('查看歷史日期時，依據文字用「當時」而非「目前」', () => {
  const { basis } = attributeCountyWeather({
    countyName: '高雄市',
    reading: makeReading({ aqi: 0, missing: ['aqi'] }),
    isPast: true,
  });
  assert.ok(basis.includes('當時沒有 AQI 觀測，無法核對預報'));
});

// --- 任務 001 修正單：解析 ----------------------------------------------------

const WEST_AREAS = ['北部', '竹苗', '中部', '雲嘉南', '高屏'] as const;
const CENTRAL_SOUTH_AREAS = ['中部', '雲嘉南', '高屏'] as const;

/** 比對完整結果：未列出的空品區必須沒有訊號 */
function assertSignals(
  text: string,
  expected: { national?: string[]; areas?: Partial<Record<(typeof MOENV_AIR_AREAS)[number], string[]>> }
) {
  const result = summarize(text);
  assert.deepEqual(result.national, expected.national ?? [], `全臺：${text}`);
  for (const area of MOENV_AIR_AREAS) {
    assert.deepEqual(result.area(area), expected.areas?.[area] ?? [], `${area}：${text}`);
  }
}

const each = (names: readonly (typeof MOENV_AIR_AREAS)[number][], kinds: string[]) =>
  Object.fromEntries(names.map((name) => [name, kinds]));

test('修正 1：「不容易、不易」對累積與同義詞一律視為否定', () => {
  const text = '北部擴散條件良好，污染物不容易累積。';
  assertSignals(text, { areas: { 北部: ['dispersed'] } });
  assert.equal(
    attributeCountyWeather({
      countyName: '臺北市',
      reading: makeReading({ aqi: 40, ws: 3 }),
      forecastText: text,
    }).check,
    'match'
  );
  for (const word of ['累積', '滯留', '堆積', '蓄積', '聚集', '積聚']) {
    assertSignals(`北部污染物不易${word}。`, {});
    assertSignals(`北部污染物不容易${word}。`, {});
    assertSignals(`北部污染物易${word}。`, { areas: { 北部: ['accumulation'] } });
  }
});

test('修正 2：「臺灣本島北部」只有北部，沙塵公告同樣適用', () => {
  assertSignals('境外沙塵將影響臺灣本島北部。', { areas: { 北部: ['external'] } });
  assertSignals('臺灣本島西半部風速較弱，污染物稍易累積。', {
    areas: each(WEST_AREAS, ['accumulation?']),
  });
  assert.deepEqual(parseSandstormImpactAreas('境外沙塵將影響臺灣本島北部。'), ['北部']);
  assert.deepEqual(parseSandstormImpactAreas('沙塵將影響臺灣本島西半部。'), [...WEST_AREAS]);
  assert.equal(parseSandstormImpactAreas('沙塵將影響臺灣本島。').length, 7);
});

test('修正 3：等級播報子句不建立地區', () => {
  for (const level of ['空品區為「普通」等級', '空氣品質良好', '為橘色提醒至紅色警示等級']) {
    assertSignals(`北部及竹苗${level}，午後臭氧濃度可能上升。`, { national: ['ozone?'] });
  }
  // 播報沒有點名地區時，不影響前面已點名的地區
  assertSignals('中南部擴散條件不佳，空氣品質達橘色提醒等級，午後臭氧濃度上升。', {
    areas: each(CENTRAL_SOUTH_AREAS, ['accumulation', 'ozone']),
  });
});

test('修正 4：有提到臭氧時以臭氧的語氣與否定為準，否則才用光化作用', () => {
  const lead = '西半部地區受光化作用影響';
  assertSignals(`${lead}，午後臭氧濃度可能上升。`, { areas: each(WEST_AREAS, ['ozone?']) });
  assertSignals(`${lead}，午後臭氧濃度未明顯上升。`, {});
  assertSignals(`${lead}。`, { areas: each(WEST_AREAS, ['ozone']) });
});

test('修正 5：跨子句的「影響有限」只撤回境外', () => {
  for (const limit of ['有限', '不大', '輕微', '不明顯']) {
    assertSignals(`北部受境外污染物影響，惟影響${limit}。`, {});
    assertSignals(`北部受境外污染物影響${limit}。`, {});
    assertSignals(`北部受境外污染物影響，污染物稍易累積，惟影響${limit}。`, {
      areas: { 北部: ['accumulation?'] },
    });
  }
  assertSignals('北部受境外污染物影響，惟對中部影響有限。', { areas: { 北部: ['external'] } });
});

test('修正 6：西部「甲至乙」補上中間縣市，日期的「至」不受影響', () => {
  const counties = (text: string) => parseAreaMentions(text).mentions.flatMap((m) => m.counties);
  const coast = ['彰化縣', '雲林縣', '嘉義縣', '臺南市'];
  assert.deepEqual(counties('彰化至臺南沿海地區'), coast);
  assert.deepEqual(counties('臺南到彰化沿海地區'), coast);
  assert.deepEqual(counties('彰化至雲嘉南地區'), [
    '彰化縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市',
  ]);
  assert.deepEqual(counties('北部至宜蘭'), ['基隆市', '臺北市', '新北市', '桃園市', '宜蘭縣']);
  assertSignals('彰化至臺南沿海地區風速較強，可能引發地表揚塵現象。', {
    areas: each(['中部', '雲嘉南'], ['surface_dust?']),
  });
  assertSignals('北部至中部地區擴散條件良好。', {
    areas: each(['北部', '竹苗', '中部'], ['dispersed']),
  });
  assertSignals('25日至26日中南部污染物易累積。', {
    areas: each(CENTRAL_SOUTH_AREAS, ['accumulation']),
  });
});

test('修正 7：後句另有主詞時不撤回；寫明類別時只撤回該類', () => {
  for (const tail of ['午後降雨趨緩', '氣溫回升趨緩', '風速減弱', '境外影響減弱']) {
    assertSignals(`西半部污染物易累積，${tail}。`, { areas: each(WEST_AREAS, ['accumulation']) });
  }
  assertSignals('西半部污染物易累積，午後逐漸趨緩。', {});
  assertSignals('西半部污染物易累積，累積情形午後趨緩。', {});
  // 沒點名地區的「境外影響已減弱」撤回前面各句的境外敘述
  assertSignals('北部受境外污染物影響，污染物易累積；境外影響已減弱。', {
    areas: { 北部: ['accumulation'] },
  });
});

test('修正 8：「擴散條件多為良好」不是等級播報', () => {
  assertSignals('北部及東半部擴散條件多為良好。', {
    areas: each(['北部', '宜蘭', '花東'], ['dispersed']),
  });
  assertSignals('高屏空品區擴散條件為良好。', { areas: { 高屏: ['dispersed'] } });
});

test('修正 9：「受偏東風影響」不清除已點名的地區，大尺度天氣當主詞時才清除', () => {
  assertSignals('中南部位於背風側，受偏東風影響，污染物易累積。', {
    areas: each(CENTRAL_SOUTH_AREAS, ['accumulation']),
  });
  for (const subject of ['環境風場為偏東風', '東北季風挾帶水氣']) {
    assertSignals(`中南部位於背風側，${subject}，污染物易累積。`, { national: ['accumulation'] });
  }
});

test('修正 10：「另有」未點名地區時回到全臺概況，「輕微」為保留語氣', () => {
  assertSignals('且中南部位於弱風尾流區，夜間至凌晨污染物易累積，另有輕微境外污染移入。', {
    national: ['external?'],
    areas: each(CENTRAL_SOUTH_AREAS, ['accumulation']),
  });
  assertSignals('中南部污染物易累積，另有北部受境外污染影響。', {
    areas: { ...each(CENTRAL_SOUTH_AREAS, ['accumulation']), 北部: ['external'] },
  });
});

// --- 任務 001 修正單：實測核對 --------------------------------------------------

test('修正 11：門檻以未四捨五入的平均風速比較，顯示才取一位小數', () => {
  const run = (aqi: number, speeds: number[], forecastText = '') =>
    attributeCountyWeather({
      countyName: '高雄市',
      reading: makeReading({ aqi }),
      stations: speeds.map((ws, i) => ({ name: `測站${i}`, reading: makeReading({ ws }) })),
      forecastText,
    });
  assert.deepEqual(run(80, [1.9, 2.0]).signals.map((s) => s.source), ['observed']);
  assert.ok(run(80, [1.2, 1.3, 1.3]).basis.some((b) => b.includes('平均風速只有 1.3 m/s')));
  assert.equal(run(45, [2.9, 3.0], '高屏污染物易累積。').check, 'match');
  // 2.9＋3.0＋3.1 的浮點誤差不得影響「達 3.0」的判斷
  assert.equal(run(45, [2.9, 3.0, 3.1], '高屏污染物易累積。').check, 'conflict');
});

test('修正 12、13：弱風寫「多數」，上風區不加「也」', () => {
  const run = (type: 'weak' | 'northeasterly') =>
    attributeCountyWeather({
      countyName: '高雄市',
      reading: makeReading({ aqi: 75, pm25: 5 }),
      synopticWind: { type, direction: null, consistency: null, anchorStations: [] },
      counties: { 雲林縣: makeReading({ pm25: 22 }), 臺南市: makeReading({ pm25: 23 }) },
    }).basis;
  assert.ok(run('weak').includes('多數背景測站的風偏弱'));
  assert.ok(run('northeasterly').includes('上風處的雲嘉南目前細懸浮微粒偏高'));
});

test('修正 14：風速缺值時累積類預報不可比對', () => {
  const check = (forecastText: string) =>
    attributeCountyWeather({
      countyName: '高雄市',
      reading: makeReading({ aqi: 75, ws: 0, missing: ['ws'] }),
      forecastText,
    }).check;
  assert.equal(check('高屏污染物易累積。'), 'insufficient');
  assert.equal(check('高屏受境外污染影響，污染物易累積。'), 'match');
});

// --- 真實原文（蒐集於 .docs/tasks/001-regional-attribution/_raw/review2/grok.md）--------

const REAL_TEXTS = {
  // https://news.pchome.com.tw/living/airquality/20260706/index-78330740331156275009.html（新聞轉述）
  '2026-07-06':
    '依監測資料及氣象署6日10時氣象資料顯示：6日環境風場為東南風至西南風，迎風面擴散條件佳，北部位於下風處，污染物稍易累積，午後高溫炎熱，受光化作用影響，臭氧濃度稍易上升。竹苗、中部、雲嘉南、高屏、宜蘭、花東空品區及馬祖、金門、澎湖為「良好」等級；北部空品區為「普通」等級。未來一週，6日至8日環境風場為西南風至偏東風，中部以北位於下風處，污染物稍易累積，午後高溫炎熱，臭氧濃度稍易上升；9日至11日颱風及其外圍環流影響，環境風場為偏東風至東北風，全臺降雨機率提升，空氣品質逐漸轉好。',
  // https://enews.moenv.gov.tw/Page/3B3C62C78849F32F/b9405348-5ad4-4b38-9bb9-b64778b17aef
  '2024-05-10':
    '受前幾日臭氧累積影響，全臺空品多為橘色提醒等級，今(10)日東北季風減弱，環境風場轉為偏東風，位於中央山脈背風面的西半部地區污染物持續累積，午後受光化作用影響，臭氧濃度易上升，空氣品質達橘色提醒至紅色警示等級，預報明(11)日，西半部地區風速微弱，擴散條件不佳的情況下，空氣品質可能達橘色提醒至紅色警示等級，請多留意空氣品質變化。環境部表示，今(10)日環境風場偏東風，西半部風速較弱加上臭氧累積影響，西半部零星測站臭氧小時濃度達90~100 ppb，空氣品質達橘色提醒至紅色警示等級。',
  // https://enews.moenv.gov.tw/Page/3B3C62C78849F32F/302d125a-7793-48b6-a1df-362b3dc72621
  '2024-03-15':
    '今(15)日臺灣天氣穩定及偏東風影響，日夜溫差大，空氣中相對濕度增加，西半部地區有局部霧或低雲影響能見度低，加上出現逆溫現象，造成水平及垂直擴散條件不佳，導致位於中央山脈背風面的西半部地區污染物持續累積，午後並受光化作用影響，臭氧濃度易上升，空氣品質達橘色提醒至紅色警示等級，預報16~17日，西半部地區持續水平及垂直擴散條件不佳，空氣品質仍差，請多留意空氣品質變化。',
  // https://enews.moenv.gov.tw/page/3b3c62c78849f32f/4f124617-23f9-48b4-92fd-006a1fef22d0
  '2019-11-02':
    '至於未來一周空氣品質部分，環保署說，本周至下周空氣品質持續受到東北風挾帶境外污染移入影響，且中南部位於弱風尾流區，夜間至凌晨污染物易累積，且午後受光化作用影響易導致臭氧濃度上升，須留意擴散不良致空氣品質不佳，另有輕微境外污染移入，空氣品質多為橘色提醒等級，提醒家中有幼兒、婦女或長者等敏感族群的民眾，應加強個人防護，以維護個人健康。',
  // https://enews.moenv.gov.tw/moenv-news/zh-tw/News/14463
  '2026-11-09':
    '受東北季風影響，今(9)日彰化至雲嘉南地區因風速增強導致地表發生揚塵，影響空氣品質。最新監測數據顯示，雲嘉南部分地區今日上午風速達8至10 m/s，造成河川揚塵，13時麥寮站懸浮微粒(PM10)小時濃度達428 μg/m3，其後濃度已呈下降趨勢。惟依據中央氣象署預測，今日午後至10日中午前風速仍強，可能超過11 m/s，仍有再度發生揚塵的可能；預計11日白天起風速逐漸減弱，空氣品質可望逐步改善。',
  // https://enews.moenv.gov.tw/page/3b3c62c78849f32f/9f465f0d-188d-4bdd-82c1-c696e2ec52f8
  '2018-05-03':
    '依據環保署最新監測資料，今(3)日凌晨隨東北季風帶來境外污染，污染物隨風向南移動，濃度由北而南逐漸降低；隨著鋒面通過與東北季風持續吹送，擴散條件轉好，境外傳送來的污染物影響持續減緩，各地空氣品質逐漸恢復東北季風影響型態，環保署解除本次境外污染提醒。',
} as const;

test('真實原文 2026-07-06：北部午後臭氧，中部以北稍易累積，迎風面只進全臺概況', () => {
  const byDate = splitForecastContentByDate(REAL_TEXTS['2026-07-06'], '2026-07-06T03:10:03.000Z');
  const north = each(['北部', '竹苗', '中部'], ['accumulation?', 'ozone?']);
  assertSignals(byDate['2026-07-06'], { national: ['dispersed'], areas: north });
  assertSignals(byDate['2026-07-08'], { areas: north });
  assertSignals(byDate['2026-07-09'], {});
});

test('真實原文 2024-05-10、2024-03-15：背風面的西半部累積與午後臭氧', () => {
  assertSignals(REAL_TEXTS['2024-05-10'], {
    national: ['ozone'],
    areas: each(WEST_AREAS, ['accumulation', 'ozone']),
  });
  assertSignals(REAL_TEXTS['2024-03-15'], {
    areas: each(WEST_AREAS, ['fog?', 'accumulation', 'ozone']),
  });
});

test('真實原文 2019-11-02：境外只進全臺概況，中南部累積與臭氧', () => {
  assertSignals(REAL_TEXTS['2019-11-02'], {
    national: ['external'],
    areas: each(CENTRAL_SOUTH_AREAS, ['accumulation', 'ozone']),
  });
});

test('真實原文 2026-11-09：彰化至雲嘉南揚塵，未點名的「可能再度揚塵」進全臺概況', () => {
  assertSignals(REAL_TEXTS['2026-11-09'], {
    national: ['surface_dust?'],
    areas: each(['中部', '雲嘉南'], ['surface_dust']),
  });
});

test('真實原文 2018-05-03：境外影響減緩並解除，只留下擴散轉好', () => {
  assertSignals(REAL_TEXTS['2018-05-03'], { national: ['dispersed'] });
});

const REAL_SANDSTORM_NOTICES = {
  // https://enews.moenv.gov.tw/page/3b3c62c78849f32f/d7a4cef9-6bac-413b-91db-5ad861fa0d8e
  '2021-04-16':
    '根據最新觀測資料、中央氣象局氣象預報及空氣品質模式模擬資料，中國華北地區昨(15)日至今持續出現大範圍沙塵，受到高壓系統移動影響，沙塵逐漸向東及向南傳輸。環保署研判，中國沙塵17日晚間將伴隨東北季風影響臺灣空氣品質，全臺多為橘色提醒等級，西半部局部地區短時間達紅色警示等級；18日白天起中部以北地區空氣品質漸趨好轉，南部地區位於下風處，風速較弱，仍須留意污染物累積情形。',
  // https://enews.moenv.gov.tw/page/3b3c62c78849f32f/81155b7f-5fe7-4bc5-86c8-5e69b3be2d01
  '2025-11-24':
    '環境部根據最新觀測資料、中央氣象署氣象預報及空氣品質模式模擬資料，內蒙古地區於今(24)日出現沙塵現象，山東半島至上海一帶出現霾害現象，研判明(25)日東北季風伴隨境外霾害及沙塵影響臺灣空氣品質，全臺多為橘色提醒等級，呼籲民眾多搭乘大眾運輸工具，減少污染排放，請留意空氣品質變化。',
  // https://enews.moenv.gov.tw/Page/3B3C62C78849F32F/8b26e875-f385-456e-afff-d68378e37643
  '2001-04-10':
    '根據綜觀氣象條件分析，目前影響內蒙地區沙塵暴天氣雖有減弱，但自昨(9)日到今日再度受到另一波冷空氣影響，內蒙古西、中部地區再次出現揚沙、沙塵天氣。目前台灣地區空氣品質並未受到影響，各地區空氣品質維持良好至普通等級。',
  // https://enews.moenv.gov.tw/page/3b3c62c78849f32f/e2ca6d83-73c2-49a4-999a-5846d36f5e4f
  '2001-04-11':
    '目前台灣地區空氣品質並未受到沙塵暴影響，各地區空氣品質仍維持良好至普通等級。昨(十)日至今日華南地區持續有顯著降水現象，根據氣象局預測，今日台灣地區受到鋒面影響，各地區為有陣雨天氣，因此，研判台灣地區空氣品質明(十二)日受四月七日至十日大陸發生強沙塵暴影響程度有限。',
  // https://enews.moenv.gov.tw/page/3b3c62c78849f32f/8b71a03b-5598-4af3-8fa4-59ce192be2c8
  '2010-03-23':
    '隨著沙塵逐漸遠離，各地空氣品質逐漸恢復正常，環保署解除本次沙塵警示。環保署指出，根據觀測資料及模式模擬結果，由於本次鋒面伴隨水氣較多，降雨可望降低沙塵濃度，評估對空氣品質影響不大。',
  // https://enews.moenv.gov.tw/page/3b3c62c78849f32f/991413ec-cd5a-41e8-86df-f2df421dd197
  '2012-04-01':
    '今（4月1日）日白天起氣溫逐漸回升，伴隨冷空氣影響台灣之空氣污染物及沙塵漸趨緩和，下午起各地空氣品質逐漸恢復一般狀態，環保署解除本次沙塵警訊。環保署指出，3月31日至4月1日期間，台灣空氣品質受境外空氣污染物及沙塵影響情形輕微，3月31日共17測站懸浮微粒小時濃度超過150微克/立方公尺，隨著冷氣團強度減弱，依4月1日上午10時監測資料顯示，僅有6站濃度超過150微克/立方公尺，下午起空氣品質持續恢復一般狀態。',
  // https://enews.moenv.gov.tw/page/3b3c62c78849f32f/6a7b46ea-720b-45f0-b181-6457d5f59bbb
  '2009-12-27':
    '環保署表示，本次受到中國大陸華北24日發生沙塵暴，強風揚起的沙塵影響範圍集中在韓國及日本，僅有微量沙塵傳送到我國。環保署表示，中國大陸沙塵對台灣的影響常出現在冬、春季，以3月至4月最為頻繁。該署在每年11月至隔年5月進行大陸沙塵追蹤及預報，搭配該署空氣品質自動監測站，提供多項最新空氣品質訊息。',
} as const;

test('真實沙塵公告：2021-04-16、2025-11-24 影響全臺，其餘不生效', () => {
  for (const date of ['2021-04-16', '2025-11-24'] as const) {
    assert.deepEqual(parseSandstormImpactAreas(REAL_SANDSTORM_NOTICES[date]), [...MOENV_AIR_AREAS], date);
  }
  for (const date of ['2001-04-10', '2001-04-11', '2010-03-23', '2012-04-01'] as const) {
    assert.deepEqual(parseSandstormImpactAreas(REAL_SANDSTORM_NOTICES[date]), [], date);
  }
});

test('真實沙塵公告 2009-12-27：季節常態說明不得當成受影響', () => {
  assert.deepEqual(parseSandstormImpactAreas(REAL_SANDSTORM_NOTICES['2009-12-27']), []);
});
