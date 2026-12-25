import test from 'node:test';
import assert from 'node:assert/strict';
import { splitForecastContentByDate, toTaipeiDate } from './forecast-dates';

const DEC30 = '2026-12-30T02:30:00.000Z';

// 節錄自環境部 AQF_P_01 2026-12-24 10:30 發布之原文
const REAL_CONTENT = [
  '今（24）日環境風場為東北東風至偏東風，中南部風速較弱，污染物易累積。',
  '依監測資料及氣象署24日10時氣象資料顯示：24日環境風場為東北東風至偏東風，西半部位於弱風區，污染物稍易累積；清晨中南部地區有局部霧或低雲影響能見度。',
  '25日強烈大陸冷氣團或寒流南下，環境風場轉為東北風，東北風可能挾帶微量境外污染物移入，中南部污染物稍易累積；彰化以南沿海地區風速較強，可能引發地表揚塵現象影響空氣品質及能見度。',
  '27日強烈大陸冷氣團或寒流影響，環境風場持續為東北風，迎風面擴散條件良好，中南部位於下風處，污染物稍易累積。未來一週，24日環境風場為東北東風至偏東風；25日至27日環境風場為東北風，中南部污染物稍易累積，惟25日至26日東北風可能挾帶微量境外污染物移入；28日至29日環境風場為偏東風，西半部位於背風側，污染物稍易累積。',
].join('\n');
const PUBLISHED_AT = '2026-12-24T02:30:00.000Z';

test('splitForecastContentByDate 將多日原文拆到各自日期，不互相污染', () => {
  const byDate = splitForecastContentByDate(REAL_CONTENT, PUBLISHED_AT);
  assert.deepEqual(Object.keys(byDate), [
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
    '2026-12-28',
    '2026-12-29',
  ]);
  assert.ok(byDate['2026-12-24'].includes('低雲'));
  assert.equal(byDate['2026-12-24'].includes('境外'), false);
  assert.ok(byDate['2026-12-25'].includes('境外污染物移入'));
  assert.equal(byDate['2026-12-25'].includes('低雲'), false);
  assert.equal(byDate['2026-12-27'].includes('境外'), false);
  assert.ok(byDate['2026-12-29'].includes('背風側'));
});

test('splitForecastContentByDate 正確跨月跨年，並支援頓號並列與相對日期', () => {
  const byDate = splitForecastContentByDate(
    '明日風速增強。31日至2日擴散條件較差。3、4日轉為偏東風。',
    '2026-12-30T02:30:00.000Z'
  );
  assert.deepEqual(Object.keys(byDate), [
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
    '2027-01-04',
  ]);
  assert.ok(byDate['2026-12-31'].includes('風速增強'));
  assert.ok(byDate['2027-01-04'].includes('偏東風'));
});

test('splitForecastContentByDate 不把「未來3日」當成 3 日，無日期文字只歸發布日', () => {
  const byDate = splitForecastContentByDate('未來3日擴散條件較差，3日內請留意。', PUBLISHED_AT);
  assert.deepEqual(Object.keys(byDate), ['2026-12-24']);
  assert.deepEqual(splitForecastContentByDate('擴散條件較差。', null), {});
});

test('toTaipeiDate 以臺北時區換日', () => {
  assert.equal(toTaipeiDate('2026-12-24T16:00:00.000Z'), '2026-12-25');
  assert.equal(toTaipeiDate('不是時間'), null);
});

test('splitForecastContentByDate 支援寫出月份、民國年與「今（24）日至26日」，區間中間日期都有敘述', () => {
  const crossYear = splitForecastContentByDate('12月31日至1月2日西半部擴散不佳。', DEC30);
  assert.deepEqual(crossYear, {
    '2026-12-31': '西半部擴散不佳。',
    '2027-01-01': '西半部擴散不佳。',
    '2027-01-02': '西半部擴散不佳。',
  });
  assert.deepEqual(
    splitForecastContentByDate('今（24）日至26日環境風場為東北風', PUBLISHED_AT),
    {
      '2026-12-24': '環境風場為東北風',
      '2026-12-25': '環境風場為東北風',
      '2026-12-26': '環境風場為東北風',
    }
  );
  assert.deepEqual(splitForecastContentByDate('115年12月25日風速偏弱。', PUBLISHED_AT), {
    '2026-12-25': '風速偏弱。',
  });
  assert.deepEqual(
    Object.keys(splitForecastContentByDate('24日晚間至26日清晨受鋒面影響。', PUBLISHED_AT)),
    ['2026-12-24', '2026-12-25', '2026-12-26']
  );
});

test('splitForecastContentByDate 不誤判「午後天氣」，也不漏掉「目前25日」', () => {
  assert.deepEqual(
    splitForecastContentByDate('25日白天晴，午後天氣轉差，風速偏弱。', PUBLISHED_AT),
    { '2026-12-25': '白天晴，午後天氣轉差，風速偏弱。' }
  );
  const current = splitForecastContentByDate(
    '24日擴散良好。目前25日環境風場為東北風。',
    PUBLISHED_AT
  );
  assert.equal(current['2026-12-25'], '環境風場為東北風。');
  assert.equal(current['2026-12-24'].includes('東北風'), false);
});

test('splitForecastContentByDate 捨棄無法解析的日期，文末通用聲明不歸給任何日期', () => {
  assert.deepEqual(
    splitForecastContentByDate('25日擴散良好。32日擴散不佳。26日有雨。', PUBLISHED_AT),
    { '2026-12-25': '擴散良好。', '2026-12-26': '有雨。' }
  );
  const byDate = splitForecastContentByDate(
    '28日至29日污染物稍易累積。空氣品質受氣象條件影響大，有其不確定性，請隨時留意最新空氣品質資訊。',
    PUBLISHED_AT
  );
  assert.deepEqual(byDate, {
    '2026-12-28': '污染物稍易累積。',
    '2026-12-29': '污染物稍易累積。',
  });
});
