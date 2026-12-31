import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTaipowerPlantFuel,
  isValidPowerHistoryIndexFile,
  isValidPowerMonthlyAggregateFile,
  matchPowerHistoryPlant,
  mergeDayAggregatePreservingPlants,
  mergePowerHistoryIndex,
  mergePowerMonthlyAggregate,
  pickLaterIsoTimestamp,
  POWER_HISTORY_ALL_KEY,
  POWER_HISTORY_PLANTS,
  summarizePowerDailyForAggregate,
} from './power-history';

test('POWER_HISTORY_PLANTS 收錄 16 座直讀電廠且 id 唯一', () => {
  assert.equal(POWER_HISTORY_PLANTS.length, 16);
  const ids = new Set(POWER_HISTORY_PLANTS.map((p) => p.id));
  assert.equal(ids.size, 16);
  for (const p of POWER_HISTORY_PLANTS) {
    assert.equal(p.directMeasured, true);
    assert.equal(p.name.includes('台'), false, `名稱應使用「臺」字：${p.name}`);
    assert.equal(p.county.startsWith('台'), false, `縣市應使用「臺」字：${p.county}`);
  }
});

test('classifyTaipowerPlantFuel 獨立辨識 oil、排除抽蓄負載並避免核能備用燃油誤歸核能', () => {
  assert.deepEqual(classifyTaipowerPlantFuel('燃煤(Coal)', '台中#1'), {
    fuel: 'coal',
    isLoad: false,
  });
  assert.deepEqual(classifyTaipowerPlantFuel('燃氣(LNG)', '台中新燃氣#1'), {
    fuel: 'gas',
    isLoad: false,
  });
  assert.deepEqual(classifyTaipowerPlantFuel('輕油(Diesel)', '台中輕油#1'), {
    fuel: 'oil',
    isLoad: false,
  });
  assert.deepEqual(classifyTaipowerPlantFuel('燃油(Oil)', '協和#3'), {
    fuel: 'oil',
    isLoad: false,
  });
  // 核二、核三備用燃料油氣渦輪必須歸入 oil，不可誤歸 nuclear
  assert.deepEqual(classifyTaipowerPlantFuel('燃料油(Fuel Oil)', '核二氣渦輪'), {
    fuel: 'oil',
    isLoad: false,
  });
  assert.deepEqual(classifyTaipowerPlantFuel('核能(Nuclear)', '核三#2'), {
    fuel: 'nuclear',
    isLoad: false,
  });
  // 儲能欄位下的明潭／大觀二抽蓄須歸回 hydro_pumped
  assert.deepEqual(classifyTaipowerPlantFuel('儲能(Energy Storage)', '明潭#1'), {
    fuel: 'hydro_pumped',
    isLoad: false,
  });
  // 抽蓄與儲能負載標記為 isLoad
  assert.deepEqual(classifyTaipowerPlantFuel('抽蓄負載(Pumping Load)', '明潭抽水'), {
    fuel: 'hydro_pumped',
    isLoad: true,
  });
  assert.deepEqual(classifyTaipowerPlantFuel('儲能負載(Storage Load)', '龍潭電池'), {
    fuel: 'storage',
    isLoad: true,
  });
});

test('matchPowerHistoryPlant 正確配對混合燃料火力電廠且擋掉同名不同能源', () => {
  assert.equal(matchPowerHistoryPlant('台中#1', 'coal')?.id, 'coal-taichung');
  assert.equal(matchPowerHistoryPlant('臺中新燃氣#1', 'gas')?.id, 'coal-taichung');
  assert.equal(matchPowerHistoryPlant('台中輕油#2', 'oil')?.id, 'coal-taichung');
  // 同名但不同能源（風力／太陽能）絕不可配進臺中火力電廠
  assert.equal(matchPowerHistoryPlant('台中港風力', 'wind'), undefined);
  assert.equal(matchPowerHistoryPlant('台中光電', 'solar'), undefined);
  // 核二備用燃油氣渦輪不可配進 nuclear-npp2
  assert.equal(matchPowerHistoryPlant('核二氣渦輪', 'oil'), undefined);
  assert.equal(matchPowerHistoryPlant('核二#1', 'nuclear')?.id, 'nuclear-npp2');
  // 補齊之 4 座主力火力電廠
  assert.equal(matchPowerHistoryPlant('大林#1', 'coal')?.id, 'thermal-dalin');
  assert.equal(matchPowerHistoryPlant('協和#3', 'oil')?.id, 'thermal-hsiehho');
  assert.equal(matchPowerHistoryPlant('南部#1', 'gas')?.id, 'gas-nanpu');
  assert.equal(matchPowerHistoryPlant('和平#1', 'coal')?.id, 'coal-hoping');
  // 區域推估風光儲能不進入直讀清單
  assert.equal(matchPowerHistoryPlant('彰化離岸一期', 'wind'), undefined);
  assert.equal(matchPowerHistoryPlant('臺南七股光電', 'solar'), undefined);
  assert.equal(matchPowerHistoryPlant('龍潭電池儲能', 'storage'), undefined);
  // 水力嚴格限定「大觀二」與「德基」，排除大觀一與大甲溪其他廠
  assert.equal(matchPowerHistoryPlant('大觀一#1', 'hydro_pumped'), undefined);
  assert.equal(matchPowerHistoryPlant('大觀二#1', 'hydro_pumped')?.id, 'hydro-daguan');
  assert.equal(matchPowerHistoryPlant('青山#1', 'hydro_pumped'), undefined);
  assert.equal(matchPowerHistoryPlant('谷關#3', 'hydro_pumped'), undefined);
  assert.equal(matchPowerHistoryPlant('德基#1', 'hydro_pumped')?.id, 'hydro-deji');
});

test('summarizePowerDailyForAggregate 正確區分零出力與缺測並計算日均與峰值', () => {
  const agg = summarizePowerDailyForAggregate(
    {
      date: '2026-12-31',
      hours: [
        {
          gasMW: 10000,
          coalMW: 8000,
          solarMW: 0,
          windMW: 2000,
          hydroPumpedMW: 500,
          nuclearMW: 0,
          cogenMW: 900,
          storageMW: 100,
          totalInstalledMW: 55000,
          plants: {
            'coal-taichung': { capMW: 7078, unratedUnits: 1, byFuel: { coal: 3000, gas: 2000, oil: 0 } },
            'nuclear-npp3': { capMW: 1902, byFuel: { nuclear: 0 } },
            // 空燃料物件不應被計入 validHours 或 zeroOutputHours
            'coal-linkou': { capMW: 2400, byFuel: {} },
            // 全無效數值不應被計入 validHours 或 zeroOutputHours
            'gas-datan': { capMW: 7220, byFuel: { gas: Number.NaN } },
          },
        },
        {
          gasMW: 12000,
          coalMW: 8500,
          solarMW: 4000,
          windMW: 1800,
          hydroPumpedMW: 700,
          nuclearMW: 0,
          cogenMW: 900,
          storageMW: 200,
          totalInstalledMW: 55200,
          plants: {
            // 模擬臺中電廠此小時升載；核三此小時「缺測」（未出現鍵）
            'coal-taichung': { capMW: 7078, byFuel: { coal: 3500, gas: 2500, oil: 100 } },
          },
        },
        {
          gasMW: 11000,
          coalMW: 8200,
          solarMW: 1000,
          windMW: 2200,
          hydroPumpedMW: 600,
          nuclearMW: 0,
          cogenMW: 900,
          storageMW: 150,
          totalInstalledMW: 55200,
          plants: {
            'coal-taichung': { capMW: 7078, byFuel: { coal: 0, gas: 0, oil: 0 } },
            'nuclear-npp3': { capMW: 1902, byFuel: { nuclear: 0 } },
          },
        },
      ],
    },
    54000
  );

  // 全臺 __all__
  const all = agg[POWER_HISTORY_ALL_KEY];
  assert.ok(all);
  assert.equal(all.capacityMW, 55200);
  assert.equal(all.validHours, 3);
  assert.equal(all.maxHourlyMW, 28100);
  assert.equal(all.zeroOutputHours, 0);
  assert.equal(all.sumMWhByFuel.gas, 33000);
  assert.equal(all.avgMWByFuel.gas, 11000);

  // 臺中電廠（3 小時皆有效，最後一小時為 0 出力，且帶出最大 unratedUnits=1）
  const tc = agg['coal-taichung'];
  assert.ok(tc);
  assert.equal(tc.capacityMW, 7078);
  assert.equal(tc.unratedUnits, 1);
  assert.equal(tc.validHours, 3);
  assert.equal(tc.maxHourlyMW, 6100);
  assert.equal(tc.zeroOutputHours, 1);
  assert.equal(tc.sumMWhByFuel.coal, 6500);
  assert.equal(tc.sumMWhByFuel.gas, 4500);
  assert.equal(tc.sumMWhByFuel.oil, 100);
  assert.equal(tc.avgMWByFuel.coal, 2166.7);

  // 空燃料物件與全無效數值不得產生有效紀錄
  assert.equal(agg['coal-linkou'], undefined);
  assert.equal(agg['gas-datan'], undefined);

  // 核三廠（僅 2 小時有出現，缺測小時不計入 validHours 亦不計入 zeroOutputHours）
  const npp3 = agg['nuclear-npp3'];
  assert.ok(npp3);
  assert.equal(npp3.validHours, 2);
  assert.equal(npp3.zeroOutputHours, 2);
  assert.equal(npp3.maxHourlyMW, 0);
});

test('mergePowerMonthlyAggregate 同日覆寫冪等、跨月過濾且按日期排序', () => {
  const sampleAgg = {
    [POWER_HISTORY_ALL_KEY]: {
      capacityMW: 55000,
      validHours: 1,
      maxHourlyMW: 30000,
      zeroOutputHours: 0,
      sumMWhByFuel: { gas: 15000 },
      avgMWByFuel: { gas: 15000 },
    },
  };
  const first = mergePowerMonthlyAggregate(null, {
    month: '2026-12',
    dateStr: '2026-12-05',
    dayAgg: sampleAgg,
    updatedAt: '2026-12-05T01:15:00.000Z',
  });
  const second = mergePowerMonthlyAggregate(
    {
      ...first,
      days: {
        ...first.days,
        // 混入跨月鍵應自動忽略
        '2026-11-30': sampleAgg,
      },
    },
    {
      month: '2026-12',
      dateStr: '2026-12-02',
      dayAgg: sampleAgg,
      updatedAt: '2026-12-02T01:15:00.000Z',
    }
  );
  assert.deepEqual(Object.keys(second.days), ['2026-12-02', '2026-12-05']);

  // 同日重算覆寫保持冪等
  const updatedAgg = {
    [POWER_HISTORY_ALL_KEY]: { ...sampleAgg[POWER_HISTORY_ALL_KEY], validHours: 2 },
  };
  const third = mergePowerMonthlyAggregate(second, {
    month: '2026-12',
    dateStr: '2026-12-02',
    dayAgg: updatedAgg,
    updatedAt: '2026-12-02T02:15:00.000Z',
  });
  assert.deepEqual(Object.keys(third.days), ['2026-12-02', '2026-12-05']);
  assert.equal(third.days['2026-12-02'][POWER_HISTORY_ALL_KEY].validHours, 2);
});

test('mergePowerHistoryIndex 維護 90 天滾動視窗、邊界日期與電廠燃料聯集', () => {
  const existingDates = Array.from({ length: 90 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 8, 1 + i));
    return day.toISOString().slice(0, 10);
  });
  const existing = {
    schemaVersion: '1.0' as const,
    dataMode: 'live' as const,
    lastUpdated: '2026-11-29T23:00:00+08:00',
    firstDate: existingDates[0],
    lastDate: existingDates[existingDates.length - 1],
    recentDates: existingDates,
    months: ['2026-09', '2026-10', '2026-11'],
    plants: [
      {
        id: 'coal-taichung',
        name: '臺中電廠',
        shortName: '臺中電廠',
        county: '臺中市',
        fuels: ['coal' as const],
        directMeasured: true as const,
        firstMeasuredDate: '2026-10-15',
        airLinkCounty: '臺中市',
      },
    ],
  };

  const merged = mergePowerHistoryIndex(existing, {
    dateStr: '2026-11-30',
    month: '2026-11',
    lastUpdated: '2026-11-30T13:00:00+08:00',
    fetchedAt: '2026-11-30T05:15:00.000Z',
    sourceUpdatedAt: '2026-11-30T05:10:00.000Z',
    dayAgg: {
      'coal-taichung': {
        capacityMW: 7078,
        validHours: 1,
        maxHourlyMW: 5000,
        zeroOutputHours: 0,
        sumMWhByFuel: { coal: 3000, gas: 2000 },
        avgMWByFuel: { coal: 3000, gas: 2000 },
      },
    },
  });

  assert.equal(merged.recentDates.length, 90);
  assert.equal(merged.recentDates[0], existingDates[1]);
  assert.equal(merged.recentDates[89], '2026-11-30');
  assert.equal(merged.firstDate, existingDates[0]);
  assert.equal(merged.lastDate, '2026-11-30');
  assert.deepEqual(merged.months, ['2026-09', '2026-10', '2026-11']);
  assert.equal(merged.plants.length, 16);

  const tc = merged.plants.find((p) => p.id === 'coal-taichung');
  assert.ok(tc);
  assert.deepEqual(tc.fuels, ['coal', 'gas']);
  assert.equal(tc.firstMeasuredDate, '2026-10-15');
});

test('summarizePowerDailyForAggregate 全臺 8 類皆為無效讀值時不輸出 __all__ 且不計為零出力', () => {
  const agg = summarizePowerDailyForAggregate({
    date: '2026-12-31',
    hours: [
      {
        gasMW: Number.NaN,
        coalMW: Number.NaN,
        solarMW: Number.NaN,
        windMW: Number.NaN,
        hydroPumpedMW: Number.NaN,
        nuclearMW: Number.NaN,
        cogenMW: Number.NaN,
        storageMW: Number.NaN,
      },
    ],
  });
  assert.equal(agg[POWER_HISTORY_ALL_KEY], undefined);
});

test('深度 schema 驗證器擋掉損毀單廠物件、非法燃料鍵與無效索引內容', () => {
  const validAgg = {
    schemaVersion: '1.0',
    dataMode: 'live',
    month: '2026-12',
    updatedAt: '2026-12-01T05:15:00.000Z',
    days: {
      '2026-12-01': {
        'coal-taichung': {
          capacityMW: 7078,
          validHours: 2,
          maxHourlyMW: 5000,
          zeroOutputHours: 0,
          sumMWhByFuel: { coal: 6000 },
          avgMWByFuel: { coal: 3000 },
        },
      },
    },
  };
  assert.equal(isValidPowerMonthlyAggregateFile(validAgg, '2026-12'), true);
  assert.equal(isValidPowerMonthlyAggregateFile({ ...validAgg, month: '2026-13' }), false);
  assert.equal(isValidPowerMonthlyAggregateFile({ ...validAgg, updatedAt: 'Dec 31, 2026' }, '2026-12'), false);
  assert.equal(isValidPowerMonthlyAggregateFile({ ...validAgg, updatedAt: '2026-02-30T10:00:00Z' }, '2026-12'), false);
  assert.equal(isValidPowerMonthlyAggregateFile({ ...validAgg, updatedAt: 'not-a-date' }, '2026-12'), false);
  assert.equal(
    isValidPowerMonthlyAggregateFile(
      {
        ...validAgg,
        days: { '2026-12-01': { 'coal-taichung': { capacityMW: 100 } } },
      },
      '2026-12'
    ),
    false
  );
  assert.equal(
    isValidPowerMonthlyAggregateFile(
      {
        ...validAgg,
        days: {
          '2026-12-01': {
            'coal-taichung': {
              capacityMW: 7078,
              validHours: 1,
              maxHourlyMW: 5000,
              zeroOutputHours: 0,
              sumMWhByFuel: { invalid_fuel: 100 },
              avgMWByFuel: { coal: 100 },
            },
          },
        },
      },
      '2026-12'
    ),
    false
  );

  const validIdx = {
    schemaVersion: '1.0',
    dataMode: 'live',
    lastUpdated: '2026-12-01T13:00:00+08:00',
    fetchedAt: null,
    sourceUpdatedAt: null,
    firstDate: '2026-12-01',
    lastDate: '2026-12-02',
    recentDates: ['2026-12-01', '2026-12-02'],
    months: ['2026-12'],
    plants: [
      {
        id: 'coal-taichung',
        name: '臺中電廠',
        shortName: '臺中電廠',
        county: '臺中市',
        fuels: ['coal'],
        directMeasured: true,
      },
    ],
  };
  assert.equal(isValidPowerHistoryIndexFile(validIdx), true);
  assert.equal(isValidPowerHistoryIndexFile({ ...validIdx, months: ['2026-13'] }), false);
  assert.equal(isValidPowerHistoryIndexFile({ ...validIdx, lastUpdated: 'Dec 31, 2026' }), false);
  assert.equal(isValidPowerHistoryIndexFile({ ...validIdx, firstDate: '2026-12-05' }), false);
  assert.equal(isValidPowerHistoryIndexFile({ ...validIdx, recentDates: ['2026-02-30'] }), false);
  assert.equal(isValidPowerHistoryIndexFile({ ...validIdx, plants: [{}] }), false);
});

test('mergeDayAggregatePreservingPlants 預設保留較完整 validHours 且 pickLaterIsoTimestamp 拒絕雙無效時間', () => {
  const existing = {
    'coal-taichung': {
      capacityMW: 7078,
      validHours: 5,
      maxHourlyMW: 5500,
      zeroOutputHours: 0,
      sumMWhByFuel: { coal: 15000 },
      avgMWByFuel: { coal: 3000 },
    },
  };
  const shorterIncoming = {
    'coal-taichung': {
      capacityMW: 7078,
      validHours: 2,
      maxHourlyMW: 4000,
      zeroOutputHours: 0,
      sumMWhByFuel: { coal: 6000 },
      avgMWByFuel: { coal: 3000 },
    },
    'gas-datan': {
      capacityMW: 7220,
      validHours: 2,
      maxHourlyMW: 5000,
      zeroOutputHours: 0,
      sumMWhByFuel: { gas: 8000 },
      avgMWByFuel: { gas: 4000 },
    },
  };
  const merged = mergeDayAggregatePreservingPlants(existing, shorterIncoming, false);
  assert.equal(merged['coal-taichung'].validHours, 5);
  assert.equal(merged['gas-datan'].validHours, 2);

  const overwritten = mergeDayAggregatePreservingPlants(existing, shorterIncoming, true);
  assert.equal(overwritten['coal-taichung'].validHours, 2);

  assert.equal(
    pickLaterIsoTimestamp('2026-12-01T12:00:00+08:00', '2026-12-01T09:00:00+08:00'),
    '2026-12-01T12:00:00+08:00'
  );
  assert.equal(
    pickLaterIsoTimestamp('bad-ts', '2026-12-01T09:00:00+08:00'),
    '2026-12-01T09:00:00+08:00'
  );
  assert.equal(
    pickLaterIsoTimestamp('Dec 31, 2026', '2026-12-01T09:00:00+08:00'),
    '2026-12-01T09:00:00+08:00'
  );
  assert.throws(() => pickLaterIsoTimestamp('Dec 31, 2026', 'bad-b'), /無效的 ISO/);
  assert.throws(() => pickLaterIsoTimestamp('bad-a', 'bad-b'), /無效的 ISO/);
});
