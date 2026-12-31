import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addUtcDays,
  buildPowerHistoryDataset,
  computeNiceYAxisMax,
  computePowerHistoryView,
  diffUtcDaysInclusive,
  getTaiwanElapsedHoursForDate,
  listMonthsInRange,
  normalizeHistoryPlantSelection,
  resolveEffectiveResolution,
  resolveHistoryDateRange,
  splitContiguousRuns,
} from './power-history-view';
import type { PowerDailyFile } from './power';
import type { PowerMonthlyDailyAggregateFile } from './power-history';

test('normalizeHistoryPlantSelection 過濾白名單、去重、上限 8 座並強制 __all__ 互斥', () => {
  assert.deepEqual(normalizeHistoryPlantSelection([]), ['__all__']);
  assert.deepEqual(normalizeHistoryPlantSelection(['invalid-plant']), ['__all__']);
  assert.deepEqual(normalizeHistoryPlantSelection(['__all__', 'coal-taichung']), ['__all__']);
  assert.deepEqual(
    normalizeHistoryPlantSelection(['coal-taichung', 'coal-taichung', 'gas-datan', 'bogus']),
    ['coal-taichung', 'gas-datan']
  );

  const many = [
    'coal-taichung',
    'coal-linkou',
    'coal-mailiao',
    'gas-datan',
    'gas-tongxiao',
    'gas-hsinta',
    'thermal-dalin',
    'thermal-hsiehho',
    'gas-nanpu',
    'coal-hoping',
  ];
  assert.equal(normalizeHistoryPlantSelection(many).length, 8);
});

test('純 UTC 曆日與區間解析處理 24h/7d/90d/custom 反轉與邊界夾限', () => {
  assert.equal(addUtcDays('2026-03-01', -1), '2026-02-28');
  assert.equal(diffUtcDaysInclusive('2026-11-27', '2026-12-31'), 35);
  assert.deepEqual(listMonthsInRange('2026-11-27', '2027-02-03'), [
    '2026-11',
    '2026-12',
    '2027-01',
    '2027-02',
  ]);

  const r24 = resolveHistoryDateRange({
    preset: '24h',
    firstDate: '2026-11-27',
    lastDate: '2026-12-31',
  });
  assert.deepEqual(r24, { startDate: '2026-12-30', endDate: '2026-12-31', spanDays: 2, wasClamped: false });

  const reversed = resolveHistoryDateRange({
    preset: 'custom',
    customStart: '2026-12-20',
    customEnd: '2026-12-10',
    firstDate: '2026-11-27',
    lastDate: '2026-12-31',
  });
  assert.deepEqual(reversed, { startDate: '2026-12-10', endDate: '2026-12-20', spanDays: 11, wasClamped: false });

  const clamped = resolveHistoryDateRange({
    preset: '90d',
    firstDate: '2026-12-01',
    lastDate: '2026-12-31',
  });
  assert.equal(clamped?.startDate, '2026-12-01');
  assert.equal(clamped?.wasClamped, true);
});

test('resolveEffectiveResolution 自動分流與手動逐時超過 14 天降級提示', () => {
  assert.equal(resolveEffectiveResolution('auto', 3, true).effective, 'hourly');
  assert.equal(resolveEffectiveResolution('auto', 3, false).effective, 'daily');
  assert.equal(resolveEffectiveResolution('auto', 30, true).effective, 'daily');
  assert.equal(resolveEffectiveResolution('auto', 200, true).effective, 'monthly');

  const forcedTooLong = resolveEffectiveResolution('hourly', 15, true);
  assert.equal(forcedTooLong.effective, 'daily');
  assert.ok(forcedTooLong.notice?.includes('14'));
});

test('成對排除未知容量防止容量因數超過 100%，並能偵測中途容量變動（即使首尾相同）', () => {
  const monthFile: PowerMonthlyDailyAggregateFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    month: '2026-12',
    updatedAt: '2026-12-04T00:00:00.000Z',
    days: {
      '2026-12-01': {
        'gas-datan': {
          capacityMW: 1000,
          validHours: 24,
          maxHourlyMW: 600,
          zeroOutputHours: 0,
          sumMWhByFuel: { gas: 12000 },
          avgMWByFuel: { gas: 500 },
        },
      },
      '2026-12-02': {
        'gas-datan': {
          // 中途容量升為 1200 MW，但隔日又回到 1000 MW
          capacityMW: 1200,
          unratedUnits: 1,
          validHours: 24,
          maxHourlyMW: 600,
          zeroOutputHours: 0,
          sumMWhByFuel: { gas: 14400 },
          avgMWByFuel: { gas: 600 },
        },
      },
      '2026-12-03': {
        'gas-datan': {
          // 未知容量日（capacityMW = 0）但有出力：應成對排除於容量因數分母與分子之外
          capacityMW: 0,
          validHours: 24,
          maxHourlyMW: 900,
          zeroOutputHours: 0,
          sumMWhByFuel: { gas: 21600 },
          avgMWByFuel: { gas: 900 },
        },
      },
      '2026-12-04': {
        __all__: {
          capacityMW: 59000,
          validHours: 10, // 以全臺 __all__ 代表 live 末日系統已觀測時數
          maxHourlyMW: 30000,
          zeroOutputHours: 0,
          sumMWhByFuel: { gas: 300000 },
          avgMWByFuel: { gas: 30000 },
        },
        'gas-datan': {
          capacityMW: 1000,
          validHours: 10,
          maxHourlyMW: 500,
          zeroOutputHours: 0,
          sumMWhByFuel: { gas: 5000 },
          avgMWByFuel: { gas: 500 },
        },
      },
    },
  };

  const ds = buildPowerHistoryDataset({
    selectedPlants: ['gas-datan'],
    startDate: '2026-12-01',
    endDate: '2026-12-04',
    preset: 'custom',
    displayMode: 'stack_fuel',
    requestedResolution: 'daily',
    monthlyFiles: new Map([['2026-12', monthFile]]),
    dailyFiles: new Map(),
    indexLastDate: '2026-12-04',
    indexLastUpdatedAt: '2026-12-04T01:15:00.000Z', // 臺灣時間 2026-12-04 09:15 → 預期 10 小時
    dataMode: 'live',
  });

  const view = computePowerHistoryView(ds);
  assert.equal(view.kpi.capacityMW, 1000);
  assert.equal(view.kpi.minCapacityMW, 1000);
  assert.equal(view.kpi.maxCapacityMW, 1200);
  assert.equal(view.kpi.hasCapacityChange, true, '首尾相同但中途變更仍須標示');
  assert.equal(view.kpi.unratedUnits, 1);

  // 分子：12000 + 14400 + 5000 = 31400；分母：1000*24 + 1200*24 + 1000*10 = 62800 → 50.0%
  assert.equal(view.kpi.capacityFactorPct, 50);
  assert.equal(view.kpi.excludedUnknownCapacityHours, 24);
  assert.equal(view.kpi.isDailyCapacityEstimate, true);

  // 預期時數：24 + 24 + 24 + 10 = 82（未把 live 末日未來 14 小時算缺測）
  assert.equal(view.kpi.expectedHours, 82);
  assert.equal(view.kpi.validHours, 82);
  assert.equal(view.kpi.coveragePct, 100);
  assert.equal(view.kpi.generationGWh, 53);
});

test('24h 滾動視窗固定分母 24，且缺小時保留 hasData=false', () => {
  const day1: PowerDailyFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-12-30',
    scenarioTitle: '',
    scenarioNote: '',
    hours: [
      {
        hour: '22',
        totalLoadMW: 1000,
        reserveMarginPct: 12,
        gasMW: 1000,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        totalInstalledMW: 2000,
      },
      {
        hour: '23',
        totalLoadMW: 900,
        reserveMarginPct: 12,
        gasMW: 900,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        totalInstalledMW: 2000,
      },
    ],
  };
  const day2: PowerDailyFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-12-31',
    scenarioTitle: '',
    scenarioNote: '',
    hours: [
      {
        hour: '01', // 刻意缺 00:00
        totalLoadMW: 800,
        reserveMarginPct: 12,
        gasMW: 800,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        totalInstalledMW: 2000,
      },
    ],
  };

  const ds = buildPowerHistoryDataset({
    selectedPlants: ['__all__'],
    startDate: '2026-12-30',
    endDate: '2026-12-31',
    preset: '24h',
    displayMode: 'stack_fuel',
    requestedResolution: 'auto',
    monthlyFiles: new Map(),
    dailyFiles: new Map([
      ['2026-12-30', day1],
      ['2026-12-31', day2],
    ]),
    indexLastDate: '2026-12-31',
    dataMode: 'live',
  });

  const view = computePowerHistoryView(ds);
  assert.equal(view.points.length, 24);
  assert.equal(view.kpi.expectedHours, 24);
  assert.equal(view.kpi.validHours, 3);
  assert.equal(view.kpi.isLowCoverage, true);
  assert.equal(view.kpi.isDailyCapacityEstimate, false);
  assert.equal(view.kpi.maxHourlyMW, 1000);
  const runs = splitContiguousRuns(view.points);
  assert.equal(runs.length, 2); // 22-23 與孤立 01
  assert.equal(runs[1].length, 1);
});

test('多廠模式嚴格依共同有效時段計算同時最高與零出力，非逐時不偽造加總', () => {
  const daily: PowerDailyFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-12-31',
    scenarioTitle: '',
    scenarioNote: '',
    hours: [
      {
        hour: '00',
        totalLoadMW: 1000,
        reserveMarginPct: 10,
        gasMW: 1000,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        plants: {
          'coal-linkou': { capMW: 2400, byFuel: { coal: 0 } },
          'coal-mailiao': { capMW: 1800, byFuel: { coal: 0 } },
        },
      },
      {
        hour: '01',
        totalLoadMW: 1000,
        reserveMarginPct: 10,
        gasMW: 1000,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        plants: {
          // 僅有單廠有效：不得納入共同最高出力或同時零出力
          'coal-linkou': { capMW: 2400, byFuel: { coal: 2000 } },
        },
      },
    ],
  };

  const dsHourly = buildPowerHistoryDataset({
    selectedPlants: ['coal-linkou', 'coal-mailiao'],
    startDate: '2026-12-31',
    endDate: '2026-12-31',
    preset: 'custom',
    displayMode: 'stack_plant',
    requestedResolution: 'hourly',
    monthlyFiles: new Map(),
    dailyFiles: new Map([['2026-12-31', daily]]),
    indexLastDate: '2026-12-31',
    dataMode: 'live',
  });
  const hourlyView = computePowerHistoryView(dsHourly);
  assert.equal(hourlyView.kpi.commonValidHours, 1);
  assert.equal(hourlyView.kpi.maxHourlyMW, 0);
  assert.equal(hourlyView.kpi.zeroOutputHours, 1);
  assert.equal(hourlyView.kpi.isPlantHoursUnit, true);

  // 非逐時模式不偽造同時最高或零出力
  const mFile: PowerMonthlyDailyAggregateFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    month: '2026-12',
    updatedAt: '2026-12-31T00:00:00.000Z',
    days: {
      '2026-12-31': {
        'coal-linkou': {
          capacityMW: 2400,
          validHours: 24,
          maxHourlyMW: 2000,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 24000 },
          avgMWByFuel: { coal: 1000 },
        },
        'coal-mailiao': {
          capacityMW: 1800,
          validHours: 24,
          maxHourlyMW: 1500,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 18000 },
          avgMWByFuel: { coal: 750 },
        },
      },
    },
  };
  const dsDaily = buildPowerHistoryDataset({
    selectedPlants: ['coal-linkou', 'coal-mailiao'],
    startDate: '2026-12-31',
    endDate: '2026-12-31',
    preset: 'custom',
    displayMode: 'stack_plant',
    requestedResolution: 'daily',
    monthlyFiles: new Map([['2026-12', mFile]]),
    dailyFiles: new Map(),
    indexLastDate: '2026-12-31',
    dataMode: 'live',
  });
  const dailyView = computePowerHistoryView(dsDaily);
  assert.equal(dailyView.kpi.maxHourlyMW, null);
  assert.equal(dailyView.kpi.zeroOutputHours, null);
  assert.equal(dailyView.kpi.hourlyMetricsExact, false);
  assert.ok(dailyView.kpi.multiPlantNotice);
});

test('Brush 切片跨月中時自動重建月邊界桶，且零出力點 sharePct 維持空物件', () => {
  const m11: PowerMonthlyDailyAggregateFile = {
    schemaVersion: '1.0',
    dataMode: 'seed',
    month: '2026-11',
    updatedAt: '2026-12-02T00:00:00.000Z',
    days: {
      '2026-11-29': {
        'coal-taichung': {
          capacityMW: 7000,
          validHours: 24,
          maxHourlyMW: 5000,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 72000 },
          avgMWByFuel: { coal: 3000 },
        },
      },
      '2026-11-30': {
        'coal-taichung': {
          capacityMW: 7000,
          validHours: 24,
          maxHourlyMW: 5000,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 96000 },
          avgMWByFuel: { coal: 4000 },
        },
      },
    },
  };
  const m12: PowerMonthlyDailyAggregateFile = {
    schemaVersion: '1.0',
    dataMode: 'seed',
    month: '2026-12',
    updatedAt: '2026-12-02T00:00:00.000Z',
    days: {
      '2026-12-01': {
        'coal-taichung': {
          capacityMW: 7000,
          validHours: 24,
          maxHourlyMW: 0,
          zeroOutputHours: 24,
          sumMWhByFuel: { coal: 0 },
          avgMWByFuel: { coal: 0 },
        },
      },
    },
  };

  const ds = buildPowerHistoryDataset({
    selectedPlants: ['coal-taichung'],
    startDate: '2026-11-29',
    endDate: '2026-12-01',
    preset: 'custom',
    displayMode: 'share_pct',
    requestedResolution: 'monthly',
    monthlyFiles: new Map([
      ['2026-11', m11],
      ['2026-12', m12],
    ]),
    dailyFiles: new Map(),
    indexLastDate: '2026-12-01',
    dataMode: 'seed',
  });

  // 切片排除 11-29，只留 11-30 與 12-01
  const view = computePowerHistoryView(ds, { startIdx: 1, endIdx: 2 });
  assert.equal(view.points.length, 2);
  assert.equal(view.points[0].month, '2026-11');
  assert.equal(view.points[0].isPartialBucket, true);
  assert.equal(view.points[0].totalMW, 4000);
  assert.equal(view.points[1].totalMW, 0);
  assert.deepEqual(view.points[1].bySeriesSharePct, {});
  assert.equal(view.kpi.generationGWh, 96);

  const axis = computeNiceYAxisMax(6237.9);
  assert.ok(axis.max >= 6237.9 * 1.1);
  assert.ok(axis.ticks.length >= 4);
});

test('H1/H2/M5/M6 回歸測試：末日單廠或全臺缺測不假冒 100%、多廠部分缺測斷段且不補零占比、unratedUnits 同點加總、24h 回推提示', () => {
  // H1: 臺灣時間 2026-12-31 11:15 → 預期 12 小時；即使 __all__ 與單廠皆只存到 2 小時，涵蓋率仍誠實為 2/12 = 16.7%
  assert.equal(getTaiwanElapsedHoursForDate('2026-12-31T03:15:00.000Z', '2026-12-31'), 12);
  assert.equal(getTaiwanElapsedHoursForDate('2026-12-30T15:00:00.000Z', '2026-12-31'), null);
  assert.equal(getTaiwanElapsedHoursForDate('invalid', '2026-12-31'), null);

  const h1Month: PowerMonthlyDailyAggregateFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    month: '2026-12',
    updatedAt: '2026-12-31T03:15:00.000Z',
    days: {
      '2026-12-31': {
        __all__: {
          capacityMW: 59000,
          validHours: 2, // 模擬排程中斷 10 小時，絕不可讓涵蓋率變成 100%
          maxHourlyMW: 30000,
          zeroOutputHours: 0,
          sumMWhByFuel: { gas: 60000 },
          avgMWByFuel: { gas: 30000 },
        },
        'coal-taichung': {
          capacityMW: 7000,
          validHours: 2,
          maxHourlyMW: 4000,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 8000 },
          avgMWByFuel: { coal: 4000 },
        },
      },
    },
  };
  const h1View = computePowerHistoryView(
    buildPowerHistoryDataset({
      selectedPlants: ['coal-taichung'],
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      preset: 'custom',
      displayMode: 'stack_fuel',
      requestedResolution: 'daily',
      monthlyFiles: new Map([['2026-12', h1Month]]),
      dailyFiles: new Map(),
      indexLastDate: '2026-12-31',
      indexLastUpdatedAt: '2026-12-31T03:15:00.000Z',
      dataMode: 'live',
    })
  );
  assert.equal(h1View.kpi.expectedHours, 12);
  assert.equal(h1View.kpi.validHours, 2);
  assert.equal(h1View.kpi.coveragePct, 16.7);

  // __all__ 自身也應為 2/12 = 16.7%
  const h1AllView = computePowerHistoryView(
    buildPowerHistoryDataset({
      selectedPlants: ['__all__'],
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      preset: 'custom',
      displayMode: 'stack_fuel',
      requestedResolution: 'daily',
      monthlyFiles: new Map([['2026-12', h1Month]]),
      dailyFiles: new Map(),
      indexLastDate: '2026-12-31',
      indexLastUpdatedAt: '2026-12-31T03:15:00.000Z',
      dataMode: 'live',
    })
  );
  assert.equal(h1AllView.kpi.expectedHours, 12);
  assert.equal(h1AllView.kpi.coveragePct, 16.7);

  // H2 + M6: 多廠中間小時缺一廠應標記 isPartialEntity=true、hasCompleteData=false、占比留空且完整區段斷開；
  // 同時 unratedUnits 應於同一小時先加總（1 + 2 = 3）
  const h2Daily: PowerDailyFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-12-30',
    scenarioTitle: '',
    scenarioNote: '',
    hours: [
      {
        hour: '00',
        totalLoadMW: 1000,
        reserveMarginPct: 10,
        gasMW: 1000,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        plants: {
          'coal-taichung': { capMW: 7000, unratedUnits: 1, byFuel: { coal: 3000 } },
          'gas-datan': { capMW: 6000, unratedUnits: 2, byFuel: { gas: 2000 } },
        },
      },
      {
        hour: '01',
        totalLoadMW: 1000,
        reserveMarginPct: 10,
        gasMW: 1000,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        plants: {
          // 僅臺中電廠有效，大潭電廠缺測
          'coal-taichung': { capMW: 7000, byFuel: { coal: 3000 } },
        },
      },
      {
        hour: '02',
        totalLoadMW: 1000,
        reserveMarginPct: 10,
        gasMW: 1000,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        plants: {
          'coal-taichung': { capMW: 7000, byFuel: { coal: 3000 } },
          'gas-datan': { capMW: 6000, byFuel: { gas: 2000 } },
        },
      },
    ],
  };

  // M5: indexLastDate=2026-12-31 但只有 2026-12-30 日檔 -> 24h 應產生回推提示
  const h2Ds = buildPowerHistoryDataset({
    selectedPlants: ['coal-taichung', 'gas-datan'],
    startDate: '2026-12-30',
    endDate: '2026-12-31',
    preset: '24h',
    displayMode: 'share_pct',
    requestedResolution: 'auto',
    monthlyFiles: new Map(),
    dailyFiles: new Map([['2026-12-30', h2Daily]]),
    indexLastDate: '2026-12-31',
    dataMode: 'live',
  });
  assert.ok(h2Ds.fallbackToDailyNotice?.includes('2026-12-31'));

  const h2View = computePowerHistoryView(h2Ds);
  assert.equal(h2View.kpi.unratedUnits, 3, '同小時未公告容量機組應加總為 3');

  const p01 = h2View.points.find((p) => p.hour === '01');
  assert.ok(p01);
  assert.equal(p01.hasData, true);
  assert.equal(p01.hasCompleteData, false);
  assert.equal(p01.isPartialEntity, true);
  assert.deepEqual(p01.bySeriesSharePct, {}, '部分缺測點不可偽造 100% 占比');

  const completeRuns = splitContiguousRuns(h2View.points, (p) => p.hasCompleteData);
  assert.equal(completeRuns.length, 2, '部分缺測必須斷開完整堆疊面積段');
});

test('第二輪回歸：逐時與自動解析度 live 末日尾端缺測仍納入分母，月模式單日缺測不誤判為部分電廠缺測', () => {
  // H1 逐時與自動模式：臺灣時間 2026-12-31 11:15（UTC 03:15），僅存 00、01 時資料 → 預期 12 小時，涵蓋率 16.7%
  const partialLiveDaily: PowerDailyFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-12-31',
    scenarioTitle: '',
    scenarioNote: '',
    hours: [
      {
        hour: '00',
        totalLoadMW: 1000,
        reserveMarginPct: 12,
        gasMW: 1000,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        totalInstalledMW: 2000,
      },
      {
        hour: '01',
        totalLoadMW: 1000,
        reserveMarginPct: 12,
        gasMW: 1000,
        coalMW: 0,
        solarMW: 0,
        windMW: 0,
        hydroPumpedMW: 0,
        nuclearMW: 0,
        cogenMW: 0,
        storageMW: 0,
        pumpedMode: 'standby',
        totalInstalledMW: 2000,
      },
    ],
  };

  for (const res of ['hourly', 'auto'] as const) {
    const view = computePowerHistoryView(
      buildPowerHistoryDataset({
        selectedPlants: ['__all__'],
        startDate: '2026-12-31',
        endDate: '2026-12-31',
        preset: 'custom',
        displayMode: 'stack_fuel',
        requestedResolution: res,
        monthlyFiles: new Map(),
        dailyFiles: new Map([['2026-12-31', partialLiveDaily]]),
        indexLastDate: '2026-12-31',
        indexLastUpdatedAt: '2026-12-31T03:15:00.000Z',
        dataMode: 'live',
      })
    );
    assert.equal(view.points.length, 12, `${res} 模式應展開 00–11 共 12 格`);
    assert.equal(view.kpi.validHours, 2);
    assert.equal(view.kpi.expectedHours, 12);
    assert.equal(view.kpi.coveragePct, 16.7, `${res} 模式絕不可誤判 100%`);
  }

  // H2 月模式：全臺 2026-12 僅缺 1 天（12-02），但 12-01 有資料 → 應屬完整實體（isPartialEntity=false），涵蓋率 24/48 = 50%
  const gapMonth: PowerMonthlyDailyAggregateFile = {
    schemaVersion: '1.0',
    dataMode: 'seed',
    month: '2026-12',
    updatedAt: '2026-12-31T00:00:00.000Z',
    days: {
      '2026-12-01': {
        __all__: {
          capacityMW: 59000,
          validHours: 24,
          maxHourlyMW: 30000,
          zeroOutputHours: 0,
          sumMWhByFuel: { gas: 720000 },
          avgMWByFuel: { gas: 30000 },
        },
      },
    },
  };
  const monthView = computePowerHistoryView(
    buildPowerHistoryDataset({
      selectedPlants: ['__all__'],
      startDate: '2026-12-01',
      endDate: '2026-12-02',
      preset: 'custom',
      displayMode: 'stack_fuel',
      requestedResolution: 'monthly',
      monthlyFiles: new Map([['2026-12', gapMonth]]),
      dailyFiles: new Map(),
      indexLastDate: '2026-12-02',
      dataMode: 'seed',
    })
  );
  assert.equal(monthView.points.length, 1);
  assert.equal(monthView.points[0].hasCompleteData, true);
  assert.equal(monthView.points[0].isPartialEntity, false);
  assert.equal(monthView.kpi.validHours, 24);
  assert.equal(monthView.kpi.expectedHours, 48);
  assert.equal(monthView.kpi.coveragePct, 50);

  // H1 補充：來源時間落後（臺灣 10:55 → elapsed=11），但日檔已存在 00–11 時（12 筆有效）時，不可截掉 11 時資料
  const twelveHourDaily: PowerDailyFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    date: '2026-12-31',
    scenarioTitle: '',
    scenarioNote: '',
    hours: Array.from({ length: 12 }, (_, idx) => ({
      hour: String(idx).padStart(2, '0'),
      totalLoadMW: 1000,
      reserveMarginPct: 12,
      gasMW: 1000,
      coalMW: 0,
      solarMW: 0,
      windMW: 0,
      hydroPumpedMW: 0,
      nuclearMW: 0,
      cogenMW: 0,
      storageMW: 0,
      pumpedMode: 'standby' as const,
      totalInstalledMW: 2000,
    })),
  };
  const laggingView = computePowerHistoryView(
    buildPowerHistoryDataset({
      selectedPlants: ['__all__'],
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      preset: 'custom',
      displayMode: 'stack_fuel',
      requestedResolution: 'hourly',
      monthlyFiles: new Map(),
      dailyFiles: new Map([['2026-12-31', twelveHourDaily]]),
      indexLastDate: '2026-12-31',
      indexLastUpdatedAt: '2026-12-31T02:55:00.000Z', // 臺灣 10:55
      dataMode: 'live',
    })
  );
  assert.equal(laggingView.points.length, 12, '來源時間落後不可截掉已存在的 11:00 觀測');
  assert.equal(laggingView.kpi.validHours, 12);
  assert.equal(laggingView.kpi.expectedHours, 12);
  assert.equal(laggingView.kpi.coveragePct, 100);

  // H1 日彙整補充：臺灣時間 10:55（elapsed=11），全臺已有 12 小時、臺中電廠僅 11 小時 → 臺中涵蓋率必須為 11/12 = 91.7%（不受選取範圍影響）
  const laggingMonth: PowerMonthlyDailyAggregateFile = {
    schemaVersion: '1.0',
    dataMode: 'live',
    month: '2026-12',
    updatedAt: '2026-12-31T02:55:00.000Z',
    days: {
      '2026-12-31': {
        __all__: {
          capacityMW: 59000,
          validHours: 12,
          maxHourlyMW: 30000,
          zeroOutputHours: 0,
          sumMWhByFuel: { gas: 360000 },
          avgMWByFuel: { gas: 30000 },
        },
        'coal-taichung': {
          capacityMW: 7000,
          validHours: 11,
          maxHourlyMW: 5000,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 44000 },
          avgMWByFuel: { coal: 4000 },
        },
      },
    },
  };
  const laggingPlantDaily = computePowerHistoryView(
    buildPowerHistoryDataset({
      selectedPlants: ['coal-taichung'],
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      preset: 'custom',
      displayMode: 'stack_fuel',
      requestedResolution: 'daily',
      monthlyFiles: new Map([['2026-12', laggingMonth]]),
      dailyFiles: new Map(),
      indexLastDate: '2026-12-31',
      indexLastUpdatedAt: '2026-12-31T02:55:00.000Z',
      dataMode: 'live',
    })
  );
  assert.equal(laggingPlantDaily.kpi.validHours, 11);
  assert.equal(laggingPlantDaily.kpi.expectedHours, 12);
  assert.equal(laggingPlantDaily.kpi.coveragePct, 91.7);
});
