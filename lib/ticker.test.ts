import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  formatTickerDate,
  parseTickerPayload,
  selectTickerItems,
  shuffleTickerItems,
  TICKER_MAX_ITEMS,
  type TickerItem,
} from './ticker';

const item = (id: string, date = '2026-12-20'): TickerItem => ({
  id,
  kind: 'news',
  text: `短訊 ${id}`,
  date,
  sourceName: '測試',
  sourceUrl: 'https://example.com/',
});

test('正式 ticker.json 每則都合格、不超過 50 則且文字精簡', () => {
  const raw = JSON.parse(fs.readFileSync('public/data/ticker.json', 'utf8'));
  const parsed = parseTickerPayload(raw);
  assert.ok(parsed.length > 0);
  assert.equal(parsed.length, raw.items.length);
  assert.ok(parsed.length <= TICKER_MAX_ITEMS);
  for (const entry of parsed) assert.ok([...entry.text].length <= 40, entry.text);
});

test('parseTickerPayload 略過格式錯誤、重複與非 https 連結的短訊', () => {
  const good = item('ok');
  const parsed = parseTickerPayload({
    items: [
      good,
      { ...good },
      { ...item('js'), sourceUrl: 'javascript:alert(1)' },
      { ...item('http'), sourceUrl: 'http://example.com/' },
      { ...item('date'), date: '12/20' },
      { ...item('empty'), text: ' ' },
      { ...item('kind'), kind: 'ad' },
      { ...item('data'), kind: 'data', sourceUrl: null },
      null,
    ],
  });
  assert.deepEqual(parsed.map((entry) => entry.id), ['ok', 'data']);
  assert.deepEqual(parseTickerPayload(null), []);
  assert.deepEqual(parseTickerPayload({ items: 'x' }), []);
});

test('selectTickerItems 去掉過舊短訊並限制 50 則', () => {
  const now = Date.parse('2026-12-25T00:00:00Z');
  const many = Array.from({ length: 60 }, (_, i) => item(`n${i}`));
  assert.equal(selectTickerItems(many, now).length, 50);
  assert.deepEqual(
    selectTickerItems([item('old', '2026-10-01'), item('new', '2026-12-24')], now).map((entry) => entry.id),
    ['new']
  );
});

test('shuffleTickerItems 不遺漏短訊，且不讓同一則連播', () => {
  const list = [item('a'), item('b'), item('c')];
  const shuffled = shuffleTickerItems(list, () => 0.999, 'a');
  assert.notEqual(shuffled[0].id, 'a');
  assert.deepEqual(shuffled.map((entry) => entry.id).sort(), ['a', 'b', 'c']);
  assert.equal(formatTickerDate('2026-12-05'), '12/5');
});

test('短訊原文失效時改連備份，沒有備份的新聞不播', () => {
  const base = { kind: 'news', text: '測試', date: '2026-12-25', sourceName: '媒體' };
  const items = parseTickerPayload({
    items: [
      { ...base, id: 'a', sourceUrl: 'https://news.test/a', linkDead: true },
      {
        ...base,
        id: 'b',
        sourceUrl: 'https://news.test/b',
        linkDead: true,
        archiveUrl: 'https://web.archive.org/web/20260101000000/https://news.test/b',
      },
      { ...base, id: 'c', sourceUrl: 'https://news.test/c' },
    ],
  });
  assert.deepEqual(
    items.map((i) => [i.id, i.sourceUrl]),
    [
      ['b', 'https://web.archive.org/web/20260101000000/https://news.test/b'],
      ['c', 'https://news.test/c'],
    ]
  );
});
