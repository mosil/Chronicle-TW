import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendCacheBuster,
  checkSourceFreshness,
  planIssueAction,
  runFreshnessCheck,
  type SourceCheckReport,
} from './check-freshness';

const NOW = new Date('2026-04-15T12:00:00.000Z');

describe('checkSourceFreshness & runFreshnessCheck 端點健康與歸因檢查', () => {
  it('appendCacheBuster 會正確附加 _ts 查詢參數防止 CDN 舊快取誤判', () => {
    assert.equal(
      appendCacheBuster('https://air-data.chronicle.tw/data/index.json', 1700000000000),
      'https://air-data.chronicle.tw/data/index.json?_ts=1700000000000'
    );
    assert.equal(
      appendCacheBuster('https://example.test/index.json?foo=1', 123),
      'https://example.test/index.json?foo=1&_ts=123'
    );
  });

  it('空品與電力皆在 180 分鐘 SLA 內時，overallHealthy 為 true', async () => {
    const mockFetch = (async (url: string | URL) => {
      const target = String(url);
      if (target.includes('index.json')) {
        return new Response(
          JSON.stringify({
            schemaVersion: 2,
            dataMode: 'live',
            fetchedAt: '2026-04-15T11:30:00.000Z',
            sourceUpdatedAt: '2026-04-15T11:00:00.000Z',
            lastUpdated: '2026-04-15T11:00:00.000Z',
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          dataMode: 'live',
          fetchedAt: '2026-04-15T11:50:00.000Z',
          sourceUpdatedAt: '2026-04-15T11:40:00.000Z',
          updatedAt: '2026-04-15T11:40:00.000Z',
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const report = await runFreshnessCheck({ now: NOW, fetchImpl: mockFetch });
    assert.equal(report.overallHealthy, true);
    assert.equal(report.sources.air.ok, true);
    assert.equal(report.sources.air.status, 'fresh');
    assert.equal(report.sources.power.ok, true);
    assert.equal(report.sources.power.status, 'fresh');
  });

  it('能準確區分官方來源端延遲（official_source）與排程未執行（worker_pipeline）', async () => {
    const officialDelayed = await checkSourceFreshness({
      source: 'air',
      url: 'https://example.test/index.json',
      now: NOW,
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            fetchedAt: '2026-04-15T11:45:00.000Z',
            sourceUpdatedAt: '2026-04-15T07:00:00.000Z',
          }),
          { status: 200 }
        )) as typeof fetch,
    });
    assert.equal(officialDelayed.ok, false);
    assert.equal(officialDelayed.cause, 'official_source');
    assert.ok(officialDelayed.suggestedActions.some((s) => s.includes('環境部')));

    const workerStale = await checkSourceFreshness({
      source: 'power',
      url: 'https://example.test/live.json',
      now: NOW,
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            fetchedAt: '2026-04-15T06:00:00.000Z',
            sourceUpdatedAt: '2026-04-15T05:50:00.000Z',
          }),
          { status: 200 }
        )) as typeof fetch,
    });
    assert.equal(workerStale.ok, false);
    assert.equal(workerStale.cause, 'worker_pipeline');
    assert.ok(workerStale.suggestedActions.some((s) => s.includes('Observability')));
  });

  it('遇到 HTTP 500 或無效 JSON 時回報結構化異常', async () => {
    const httpErr = await checkSourceFreshness({
      source: 'air',
      url: 'https://example.test/index.json',
      now: NOW,
      fetchImpl: (async () => new Response('Server Error', { status: 500 })) as typeof fetch,
    });
    assert.equal(httpErr.ok, false);
    assert.equal(httpErr.status, 'fetch_error');
    assert.equal(httpErr.httpStatus, 500);

    const invalidJson = await checkSourceFreshness({
      source: 'power',
      url: 'https://example.test/live.json',
      now: NOW,
      fetchImpl: (async () => new Response('{broken', { status: 200 })) as typeof fetch,
    });
    assert.equal(invalidJson.ok, false);
    assert.equal(invalidJson.status, 'invalid_json');
  });

  it('--simulate-stale 模式會回報模擬過期且不打網路', async () => {
    let called = false;
    const report = await runFreshnessCheck({
      now: NOW,
      simulateStale: true,
      fetchImpl: (async () => {
        called = true;
        throw new Error('should not fetch in simulateStale');
      }) as typeof fetch,
    });
    assert.equal(called, false);
    assert.equal(report.overallHealthy, false);
    assert.equal(report.simulateStale, true);
    assert.ok(report.sources.air.summary.includes('模擬演練'));
  });
});

describe('planIssueAction 零洗版 GitHub Issue 狀態機', () => {
  const staleAirReport: SourceCheckReport = {
    source: 'air',
    label: '環境部空氣品質管線（VOL. 01《島嶼氣息》）',
    url: 'https://air-data.chronicle.tw/data/index.json',
    ok: false,
    httpStatus: 200,
    status: 'stale',
    cause: 'worker_pipeline',
    fetchedAt: '2026-04-15T06:00:00.000Z',
    sourceUpdatedAt: '2026-04-15T05:00:00.000Z',
    legacyUpdatedAt: '2026-04-15T05:00:00.000Z',
    ageMinutes: 360,
    displayDateTime: '2026-04-15 13:00',
    summary: '資料更新暫時中斷（已逾 6 小時）',
    detail: '排程管線未如期寫入最新檔案',
    errorMessage: null,
    suggestedActions: ['檢查 Cloudflare Observability'],
  };

  const healthyAirReport: SourceCheckReport = {
    ...staleAirReport,
    ok: true,
    status: 'fresh',
    cause: 'none',
    ageMinutes: 15,
    summary: '即時觀測資料正常',
    suggestedActions: [],
  };

  it('異常且無開啟中 Issue → 建立 1 張帶 ops:freshness 與 source:air 標籤的 Issue', () => {
    const plan = planIssueAction({
      report: staleAirReport,
      checkedAt: '2026-04-15T12:00:00.000Z',
      checkedAtTaipei: '2026-04-15 20:00',
      simulateStale: false,
      existingIssue: null,
    });
    assert.equal(plan.type, 'create');
    if (plan.type === 'create') {
      assert.deepEqual(plan.labels, ['ops:freshness', 'source:air']);
      assert.ok(plan.body.includes('fetchedAt'));
      assert.ok(plan.body.includes('Observability'));
    }
  });

  it('異常且已有開啟中 Issue 但未滿 12 小時 → noop 不洗版', () => {
    const plan = planIssueAction({
      report: staleAirReport,
      checkedAt: '2026-04-15T16:00:00.000Z',
      checkedAtTaipei: '2026-04-16 00:00',
      simulateStale: false,
      existingIssue: {
        number: 42,
        createdAt: '2026-04-15T12:00:00.000Z',
        commentBodies: [],
      },
    });
    assert.equal(plan.type, 'noop');
  });

  it('持續異常跨過 12h / 24h / 48h 時各補發 1 則帶隱藏標記留言，重複巡檢不洗版', () => {
    const at13h = planIssueAction({
      report: staleAirReport,
      checkedAt: '2026-04-16T01:00:00.000Z',
      checkedAtTaipei: '2026-04-16 09:00',
      simulateStale: false,
      existingIssue: {
        number: 42,
        createdAt: '2026-04-15T12:00:00.000Z',
        commentBodies: [],
      },
    });
    assert.equal(at13h.type, 'comment_milestone');
    if (at13h.type === 'comment_milestone') {
      assert.equal(at13h.milestoneHours, 12);
      assert.ok(at13h.body.includes('<!-- milestone:12h -->'));
    }

    // 同一門檻已有標記，不重複留言
    const at17hAgain = planIssueAction({
      report: staleAirReport,
      checkedAt: '2026-04-16T05:00:00.000Z',
      checkedAtTaipei: '2026-04-16 13:00',
      simulateStale: false,
      existingIssue: {
        number: 42,
        createdAt: '2026-04-15T12:00:00.000Z',
        commentBodies: ['<!-- milestone:12h -->\n已提醒過'],
      },
    });
    assert.equal(at17hAgain.type, 'noop');

    // 跨過 24h 觸發 24h 留言
    const at25h = planIssueAction({
      report: staleAirReport,
      checkedAt: '2026-04-16T13:00:00.000Z',
      checkedAtTaipei: '2026-04-16 21:00',
      simulateStale: false,
      existingIssue: {
        number: 42,
        createdAt: '2026-04-15T12:00:00.000Z',
        commentBodies: ['<!-- milestone:12h -->\n已提醒過'],
      },
    });
    assert.equal(at25h.type, 'comment_milestone');
    if (at25h.type === 'comment_milestone') {
      assert.equal(at25h.milestoneHours, 24);
      assert.ok(at25h.body.includes('<!-- milestone:24h -->'));
    }
  });

  it('管線恢復健康且存在開啟中 Issue → 自動留言總中斷時間並結案', () => {
    const plan = planIssueAction({
      report: healthyAirReport,
      checkedAt: '2026-04-15T18:30:00.000Z',
      checkedAtTaipei: '2026-04-16 02:30',
      simulateStale: false,
      existingIssue: {
        number: 42,
        createdAt: '2026-04-15T12:00:00.000Z',
        commentBodies: [],
      },
    });
    assert.equal(plan.type, 'close_recovered');
    if (plan.type === 'close_recovered') {
      assert.equal(plan.issueNumber, 42);
      assert.ok(plan.body.includes('6.5 小時'));
      assert.ok(plan.body.includes('自動結案'));
    }
  });
});
