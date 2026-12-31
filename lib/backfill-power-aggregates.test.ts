import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  parseBackfillPowerArgs,
  runPowerBackfill,
} from '../scripts/backfill-power-aggregates';
import type { PowerDailyFile } from './power';
import {
  POWER_HISTORY_ALL_KEY,
  type PowerHistoryIndexFile,
  type PowerMonthlyDailyAggregateFile,
} from './power-history';

function makeDaily(
  date: string,
  dataMode: 'live' | 'seed' = 'live',
  withPlant = false
): PowerDailyFile {
  return {
    schemaVersion: '1.0',
    dataMode,
    date,
    scenarioTitle: `${date} 電力紀錄`,
    scenarioNote: 'test',
    hours: [
      {
        hour: '10',
        totalLoadMW: 30000,
        reserveMarginPct: 12,
        gasMW: 14000,
        coalMW: 10000,
        solarMW: 3000,
        windMW: 2000,
        hydroPumpedMW: 500,
        nuclearMW: 0,
        cogenMW: 400,
        storageMW: 100,
        pumpedMode: 'standby',
        totalInstalledMW: 55000,
        ...(withPlant
          ? { plants: { 'coal-taichung': { capMW: 7078, byFuel: { coal: 3100, gas: 1900 } } } }
          : {}),
      },
      {
        hour: '13',
        totalLoadMW: 34000,
        reserveMarginPct: 11,
        gasMW: 15000,
        coalMW: 10500,
        solarMW: 5500,
        windMW: 2100,
        hydroPumpedMW: 600,
        nuclearMW: 0,
        cogenMW: 400,
        storageMW: 200,
        pumpedMode: 'standby',
        totalInstalledMW: 55000,
      },
    ],
  };
}

async function withTempDir(fn: (dir: string) => Promise<void>) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'chronicle-power-backfill-'));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test('parseBackfillPowerArgs 驗證互斥輸入、資安協定與合法日曆日期', () => {
  assert.throws(() => parseBackfillPowerArgs([]), /擇一提供/);
  assert.throws(() => parseBackfillPowerArgs(['--output-dir', '--dry-run']), /缺少參數值/);
  assert.throws(
    () => parseBackfillPowerArgs(['--input-dir', 'a', '--base-url', 'https://example.com']),
    /擇一提供/
  );
  assert.throws(
    () =>
      parseBackfillPowerArgs([
        '--base-url',
        'http://example.com/data',
        '--from',
        '2026-12-01',
        '--to',
        '2026-12-02',
      ]),
    /僅允許 https/
  );
  assert.throws(
    () =>
      parseBackfillPowerArgs([
        '--base-url',
        'file:///tmp/data',
        '--from',
        '2026-12-01',
        '--to',
        '2026-12-02',
      ]),
    /僅允許 https/
  );
  assert.throws(
    () =>
      parseBackfillPowerArgs([
        '--base-url',
        'https://air-data.chronicle.tw/data',
        '--from',
        '2026-02-30',
        '--to',
        '2026-03-01',
      ]),
    /無效的 --from/
  );
  const parsed = parseBackfillPowerArgs([
    '--base-url',
    'https://air-data.chronicle.tw/data/',
    '--from',
    '2026-12-01',
    '--to',
    '2026-12-02',
    '--dry-run',
  ]);
  assert.equal(parsed.baseUrl, 'https://air-data.chronicle.tw/data');
  assert.equal(parsed.dryRun, true);
});

test('runPowerBackfill 本機模式跨月回補並支援 --dry-run 不寫檔', async () => {
  await withTempDir(async (tmp) => {
    const inDir = path.join(tmp, 'in');
    const outDir = path.join(tmp, 'out');
    await fs.mkdir(inDir, { recursive: true });
    await fs.writeFile(path.join(inDir, '2026-11-30.json'), JSON.stringify(makeDaily('2026-11-30')));
    await fs.writeFile(
      path.join(inDir, '2026-12-01.json'),
      JSON.stringify(makeDaily('2026-12-01', 'live', true))
    );
    // seed 檔預設應被略過；不合法檔名應記入 skippedInvalid
    await fs.writeFile(
      path.join(inDir, '2026-12-02.json'),
      JSON.stringify(makeDaily('2026-12-02', 'seed'))
    );
    await fs.writeFile(path.join(inDir, 'bad-name.json'), '{}');

    const dryReport = await runPowerBackfill({
      inputDir: inDir,
      outputDir: outDir,
      allowSeed: false,
      overwriteExisting: false,
      ignoreFetchErrors: false,
      concurrency: 4,
      timeoutMs: 5000,
      dryRun: true,
    });
    assert.deepEqual(dryReport.processedDates, ['2026-11-30', '2026-12-01']);
    assert.equal(dryReport.skippedModeMismatch.length, 1);
    assert.equal(dryReport.skippedInvalid.some((x) => x.date === 'bad-name.json'), true);
    await assert.rejects(() => fs.stat(path.join(outDir, 'index.json')));

    const realReport = await runPowerBackfill({
      inputDir: inDir,
      outputDir: outDir,
      allowSeed: false,
      overwriteExisting: false,
      ignoreFetchErrors: false,
      concurrency: 4,
      timeoutMs: 5000,
      dryRun: false,
    });
    assert.deepEqual(realReport.monthsWritten, ['2026-11', '2026-12']);

    const decAgg = JSON.parse(
      await fs.readFile(path.join(outDir, 'aggregates/daily/2026-12.json'), 'utf8')
    ) as PowerMonthlyDailyAggregateFile;
    assert.equal(decAgg.days['2026-12-01']['coal-taichung'].sumMWhByFuel.coal, 3100);
    assert.ok(decAgg.days['2026-12-01'][POWER_HISTORY_ALL_KEY]);

    const idx = JSON.parse(
      await fs.readFile(path.join(outDir, 'index.json'), 'utf8')
    ) as PowerHistoryIndexFile;
    assert.equal(idx.firstDate, '2026-11-30');
    assert.equal(idx.lastDate, '2026-12-01');
    assert.equal(idx.lastUpdated, '2026-12-01T13:00:00+08:00');
  });
});

test('runPowerBackfill 保護既有單廠紀錄、嚴禁混源並拒絕損毀既有檔', async () => {
  await withTempDir(async (tmp) => {
    const inDir = path.join(tmp, 'in');
    const outDir = path.join(tmp, 'out');
    await fs.mkdir(inDir, { recursive: true });
    await fs.mkdir(path.join(outDir, 'aggregates/daily'), { recursive: true });
    // 不含 plants 的舊日檔
    await fs.writeFile(path.join(inDir, '2026-12-01.json'), JSON.stringify(makeDaily('2026-12-01')));

    const existingMonth: PowerMonthlyDailyAggregateFile = {
      schemaVersion: '1.0',
      dataMode: 'live',
      month: '2026-12',
      updatedAt: '2026-12-01T06:00:00.000Z',
      days: {
        '2026-12-01': {
          [POWER_HISTORY_ALL_KEY]: {
            capacityMW: 55000,
            validHours: 1,
            maxHourlyMW: 20000,
            zeroOutputHours: 0,
            sumMWhByFuel: { gas: 10000 },
            avgMWByFuel: { gas: 10000 },
          },
          'coal-taichung': {
            capacityMW: 7078,
            validHours: 5,
            maxHourlyMW: 5000,
            zeroOutputHours: 0,
            sumMWhByFuel: { coal: 15500, gas: 9500 },
            avgMWByFuel: { coal: 3100, gas: 1900 },
          },
        },
      },
    };
    const monthPath = path.join(outDir, 'aggregates/daily/2026-12.json');
    await fs.writeFile(monthPath, JSON.stringify(existingMonth));

    // 預設保留既有 coal-taichung
    await runPowerBackfill({
      inputDir: inDir,
      outputDir: outDir,
      allowSeed: false,
      overwriteExisting: false,
      ignoreFetchErrors: false,
      concurrency: 4,
      timeoutMs: 5000,
      dryRun: false,
    });
    const preserved = JSON.parse(await fs.readFile(monthPath, 'utf8')) as PowerMonthlyDailyAggregateFile;
    assert.ok(preserved.days['2026-12-01']['coal-taichung']);
    assert.equal(preserved.days['2026-12-01'][POWER_HISTORY_ALL_KEY].validHours, 2);

    // 嚴禁混源：既有為 live，不可用 --allow-seed 寫入
    await fs.writeFile(
      path.join(inDir, '2026-12-01.json'),
      JSON.stringify(makeDaily('2026-12-01', 'seed'))
    );
    await assert.rejects(
      () =>
        runPowerBackfill({
          inputDir: inDir,
          outputDir: outDir,
          allowSeed: true,
          overwriteExisting: false,
          ignoreFetchErrors: false,
          concurrency: 4,
          timeoutMs: 5000,
          dryRun: false,
        }),
      /嚴禁混源/
    );

    // 既有損毀月檔直接中止
    await fs.writeFile(path.join(inDir, '2026-12-01.json'), JSON.stringify(makeDaily('2026-12-01')));
    await fs.writeFile(monthPath, '{}');
    await assert.rejects(
      () =>
        runPowerBackfill({
          inputDir: inDir,
          outputDir: outDir,
          allowSeed: false,
          overwriteExisting: false,
          ignoreFetchErrors: false,
          concurrency: 4,
          timeoutMs: 5000,
          dryRun: false,
        }),
      /未通過 schema 驗證/
    );
  });
});

test('runPowerBackfill 遠端模式保留雙時間戳記、處理 404 與 500 錯誤及零有效日檔防呆', async () => {
  await withTempDir(async (tmp) => {
    const originalFetch = globalThis.fetch;
    const outDir = path.join(tmp, 'out');
    const existingIndex: PowerHistoryIndexFile = {
      schemaVersion: '1.0',
      dataMode: 'live',
      lastUpdated: '2026-12-03T18:00:00+08:00',
      fetchedAt: '2026-12-03T10:15:00.000Z',
      sourceUpdatedAt: '2026-12-03T10:10:00.000Z',
      firstDate: '2026-12-03',
      lastDate: '2026-12-03',
      recentDates: ['2026-12-03'],
      months: ['2026-12'],
      plants: [],
    };

    try {
      // 1. 正常合併 + 404 跳過 + 保留既有 fetchedAt/sourceUpdatedAt 且 lastUpdated 不倒退
      globalThis.fetch = (async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith('/power/daily/2026-12-01.json')) {
          return new Response(JSON.stringify(makeDaily('2026-12-01')), { status: 200 });
        }
        if (url.endsWith('/power/daily/2026-12-02.json')) {
          return new Response('Not Found', { status: 404 });
        }
        if (url.endsWith('/power/index.json')) {
          return new Response(JSON.stringify(existingIndex), { status: 200 });
        }
        return new Response('Not Found', { status: 404 });
      }) as typeof fetch;

      const okReport = await runPowerBackfill({
        baseUrl: 'https://air-data.chronicle.tw/data',
        from: '2026-12-01',
        to: '2026-12-02',
        outputDir: outDir,
        allowSeed: false,
        overwriteExisting: false,
        ignoreFetchErrors: false,
        concurrency: 2,
        timeoutMs: 5000,
        dryRun: false,
      });
      assert.deepEqual(okReport.processedDates, ['2026-12-01']);
      assert.deepEqual(okReport.notFoundDates, ['2026-12-02']);

      const savedIdx = JSON.parse(
        await fs.readFile(path.join(outDir, 'index.json'), 'utf8')
      ) as PowerHistoryIndexFile;
      assert.equal(savedIdx.fetchedAt, '2026-12-03T10:15:00.000Z');
      assert.equal(savedIdx.sourceUpdatedAt, '2026-12-03T10:10:00.000Z');
      assert.equal(savedIdx.lastUpdated, '2026-12-03T18:00:00+08:00');
      assert.equal(savedIdx.firstDate, '2026-12-01');
      assert.equal(savedIdx.lastDate, '2026-12-03');

      // 2. 遇 500 預設中止，--ignore-fetch-errors 才續跑
      globalThis.fetch = (async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith('/power/daily/2026-12-01.json')) {
          return new Response(JSON.stringify(makeDaily('2026-12-01')), { status: 200 });
        }
        if (url.endsWith('/power/daily/2026-12-02.json')) {
          return new Response('Server Error', { status: 500 });
        }
        return new Response('Not Found', { status: 404 });
      }) as typeof fetch;

      await assert.rejects(
        () =>
          runPowerBackfill({
            baseUrl: 'https://air-data.chronicle.tw/data',
            from: '2026-12-01',
            to: '2026-12-02',
            outputDir: path.join(tmp, 'out2'),
            allowSeed: false,
            overwriteExisting: false,
            ignoreFetchErrors: false,
            concurrency: 2,
            timeoutMs: 5000,
            dryRun: true,
          }),
        /非 404 失敗/
      );

      const errOkReport = await runPowerBackfill({
        baseUrl: 'https://air-data.chronicle.tw/data',
        from: '2026-12-01',
        to: '2026-12-02',
        outputDir: path.join(tmp, 'out2'),
        allowSeed: false,
        overwriteExisting: false,
        ignoreFetchErrors: true,
        concurrency: 2,
        timeoutMs: 5000,
        dryRun: true,
      });
      assert.equal(errOkReport.fetchErrors.length, 1);

      // 3. 全 404（零有效日檔）必須中止
      globalThis.fetch = (async () => new Response('Not Found', { status: 404 })) as typeof fetch;
      await assert.rejects(
        () =>
          runPowerBackfill({
            baseUrl: 'https://air-data.chronicle.tw/data',
            from: '2026-12-01',
            to: '2026-12-02',
            outputDir: path.join(tmp, 'out3'),
            allowSeed: false,
            overwriteExisting: false,
            ignoreFetchErrors: false,
            concurrency: 2,
            timeoutMs: 5000,
            dryRun: true,
          }),
        /找不到任何符合條件/
      );

      // 4. 遇 302 重新導向必須視為非 404 錯誤拒絕
      globalThis.fetch = (async () =>
        new Response('', { status: 302, headers: { location: 'http://evil.example/x.json' } })) as typeof fetch;
      await assert.rejects(
        () =>
          runPowerBackfill({
            baseUrl: 'https://air-data.chronicle.tw/data',
            from: '2026-12-01',
            to: '2026-12-01',
            outputDir: path.join(tmp, 'out4'),
            allowSeed: false,
            overwriteExisting: false,
            ignoreFetchErrors: false,
            concurrency: 2,
            timeoutMs: 5000,
            dryRun: true,
          }),
        /禁止未驗證重新導向/
      );

      // 5. 同月多日累積進既有索引，且 fetchedAt: null / sourceUpdatedAt: null 必須原樣保留
      const nullTsIndex: PowerHistoryIndexFile = {
        schemaVersion: '1.0',
        dataMode: 'live',
        lastUpdated: '2026-12-01T08:00:00+08:00',
        fetchedAt: null,
        sourceUpdatedAt: null,
        firstDate: '2026-12-01',
        lastDate: '2026-12-01',
        recentDates: ['2026-12-01'],
        months: ['2026-12'],
        plants: [],
      };
      globalThis.fetch = (async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith('/power/daily/2026-12-01.json')) {
          return new Response(JSON.stringify(makeDaily('2026-12-01', 'live', true)), { status: 200 });
        }
        if (url.endsWith('/power/daily/2026-12-02.json')) {
          return new Response(JSON.stringify(makeDaily('2026-12-02', 'live', false)), { status: 200 });
        }
        if (url.endsWith('/power/index.json')) {
          return new Response(JSON.stringify(nullTsIndex), { status: 200 });
        }
        return new Response('Not Found', { status: 404 });
      }) as typeof fetch;

      const multiOut = path.join(tmp, 'out5');
      await runPowerBackfill({
        baseUrl: 'https://air-data.chronicle.tw/data',
        from: '2026-12-01',
        to: '2026-12-02',
        outputDir: multiOut,
        allowSeed: false,
        overwriteExisting: false,
        ignoreFetchErrors: false,
        concurrency: 2,
        timeoutMs: 5000,
        dryRun: false,
      });
      const multiIdx = JSON.parse(
        await fs.readFile(path.join(multiOut, 'index.json'), 'utf8')
      ) as PowerHistoryIndexFile;
      assert.equal(multiIdx.fetchedAt, null);
      assert.equal(multiIdx.sourceUpdatedAt, null);
      assert.deepEqual(multiIdx.recentDates, ['2026-12-01', '2026-12-02']);
      assert.deepEqual(multiIdx.months, ['2026-12']);
      assert.equal(multiIdx.lastDate, '2026-12-02');
      assert.deepEqual(
        multiIdx.plants.find((p) => p.id === 'coal-taichung')?.fuels,
        ['coal', 'gas']
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
