import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearYearlyIndexCache,
  fetchYearlyIndex,
  getAvailableDateMeta,
} from './dataset';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearYearlyIndexCache();
});

describe('fetchYearlyIndex 冷年度索引快取、去重與 404 防呆', () => {
  it('同年度重複請求只發出一次 fetch，且後續直接命中記憶體快取', async () => {
    let fetchCount = 0;
    let resolvePending: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      resolvePending = resolve;
    });

    globalThis.fetch = (async () => {
      fetchCount += 1;
      await gate;
      return new Response(
        JSON.stringify({
          schemaVersion: 2,
          year: 2025,
          availableDates: {
            '2025-12-01': ['08', '14'],
            '2025-12-31': ['23'],
          },
          dateCount: 2,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const p1 = fetchYearlyIndex(2025, 'https://example.test/data');
    const p2 = fetchYearlyIndex(2025, 'https://example.test/data');
    resolvePending!();
    const [r1, r2] = await Promise.all([p1, p2]);

    assert.equal(fetchCount, 1, '併發請求應透過 in-flight Promise 去重');
    assert.ok(r1);
    assert.equal(r1?.year, 2025);
    assert.deepEqual(r1, r2);

    const r3 = await fetchYearlyIndex(2025, 'https://example.test/data');
    assert.equal(fetchCount, 1, '後續請求應直接命中快取，不重打網路');
    assert.deepEqual(r3, r1);
  });

  it('遇到 404 或非法年份時安全回傳 null，不拋出未捕捉例外', async () => {
    globalThis.fetch = (async () =>
      new Response('Not Found', { status: 404 })) as typeof fetch;

    const missing = await fetchYearlyIndex(2019, 'https://example.test/data');
    assert.equal(missing, null);

    const invalidYear = await fetchYearlyIndex(1900, 'https://example.test/data');
    assert.equal(invalidYear, null);
  });
});

describe('getAvailableDateMeta 支援直接傳入合併後的 availableDates', () => {
  it('合併冷年度後可正確回傳排序後的跨年度日期清單', () => {
    const meta = getAvailableDateMeta({
      '2026-04-10': ['18'],
      '2025-12-20': ['08', '14'],
      '2026-01-05': ['09'],
    });
    assert.deepEqual(
      meta.map((m) => m.date),
      ['2025-12-20', '2026-01-05', '2026-04-10']
    );
    assert.equal(meta[0].label, '2025/12/20');
    assert.deepEqual(meta[0].hours, ['08', '14']);
  });
});
