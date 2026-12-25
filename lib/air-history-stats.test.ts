import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareWithOfficial,
  findContiguousEnd,
  HISTORY_STATIONS,
  normalizeStationName,
  summarizeStationDay,
  type StationDay,
  type StationMetricKey,
} from '../scripts/air-history-stats.mjs';
import { decodeCsvBuffer, parseOdsRows } from '../scripts/air-history-tables.mjs';
import { TERMS_AGGREGATE } from './dataset';

const EMPTY: Record<StationMetricKey, (number | null)[]> = {
  pm25: [],
  pm10: [],
  o3: [],
  no2: [],
  so2: [],
  co: [],
};
const allDay = (value: number) => Array<number>(24).fill(value);

test('日 AQI 用日平均與 8 小時平均判斷，單一小時偏高不算超標', () => {
  const spike = allDay(10);
  spike[18] = 60;
  assert.ok(summarizeStationDay({ ...EMPTY, pm25: spike }).aqi! <= 100);

  // PM2.5 日平均 32：2025 年標準超標，舊標準未超標
  const day = summarizeStationDay({ ...EMPTY, pm25: allDay(32) });
  assert.ok(day.aqi! > 100);
  assert.ok(day.aqiLegacy! <= 100);
  // 濃度無條件捨去到小數一位：30.49 → 30.4，仍為 100
  assert.equal(summarizeStationDay({ ...EMPTY, pm25: allDay(30.49) }).aqi, 100);
});

test('O3 每日最大 8 小時平均取當日最高的連續 8 小時', () => {
  const o3 = [...Array<number>(8).fill(20), ...Array<number>(8).fill(80), ...Array<number>(8).fill(20)];
  const day = summarizeStationDay({ ...EMPTY, o3 });
  assert.equal(day.o3Max8h, 80);
  assert.equal(day.o3, 40);
});

test('全部縣市都有一般測站，測站名稱統一為「臺」', () => {
  assert.equal(normalizeStationName(' 台南 '), '臺南');
  assert.equal(HISTORY_STATIONS.size, 77);
  const general = [...HISTORY_STATIONS.values()].filter((s) => s.isGeneral);
  assert.equal(new Set(general.map((s) => s.county)).size, 22);
});

test('任期只採從起始日連續有資料的整月，零星月份不納入', () => {
  const dates = new Set<string>();
  for (let ms = Date.UTC(2022, 11, 25); ms <= Date.UTC(2023, 1, 28); ms += 86_400_000) {
    dates.add(new Date(ms).toISOString().slice(0, 10));
  }
  for (let d = 1; d <= 24; d += 1) dates.add(`2026-12-${String(d).padStart(2, '0')}`);
  assert.equal(findContiguousEnd(dates, '2022-12-25', '2026-12-24'), '2023-02-28');
  assert.equal(findContiguousEnd(new Set(), '2022-12-25', '2026-12-24'), null);
});

test('和官方年報差距過大時判定不合格，年中才開始量測的測站不影響核對', () => {
  const makeDays = (station: string, firstMonth: number, o3: number): StationDay[] =>
    Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2021, 0, 1 + i)).toISOString().slice(0, 10))
      .filter((date) => Number(date.slice(5, 7)) >= firstMonth)
      .map((date) => ({ station, date, pm25: 15.9, o3, o3Max8h: 43.4, no2: 10.9, aqi: 60, aqiLegacy: 60 }));
  const checks = compareWithOfficial([...makeDays('前金', 1, 29.7), ...makeDays('三重', 8, 5)]);
  assert.equal(checks.find((c) => c.label === 'O3 平均')?.isOk, true);
  // 全年沒有超標日，和官方 9.16% 差距過大
  assert.equal(checks.find((c) => c.label.startsWith('AQI'))?.isOk, false);
});

test('讀得懂 Big5 CSV 與 ODS 試算表', () => {
  assert.equal(decodeCsvBuffer(Buffer.from([0xb4, 0xfa, 0xaf, 0xb8])), '測站');

  const xml =
    '<table:table-row><table:table-cell><text:p>測站</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"/></table:table-row>' +
    '<table:table-row ><table:table-cell office:date-value="2015-01-02T00:00:00"><text:p>1/2</text:p></table:table-cell><table:table-cell><text:p>12</text:p></table:table-cell></table:table-row>';
  assert.deepEqual(parseOdsRows(makeStoredZip('content.xml', xml)), [
    ['測站', '', ''],
    ['2015-01-02', '12'],
  ]);
});

test('最近一屆標明實際資料截止日，沒有把缺少的月份算進去', () => {
  const [first, , latest] = TERMS_AGGREGATE.termsMeta;
  assert.equal(first.dataEnd, first.end);
  assert.equal(latest.dataEnd, '2025-12-31');
});

/** 產生只含一個未壓縮檔案的最小 ZIP */
function makeStoredZip(name: string, text: string): Buffer {
  const nameBytes = Buffer.from(name);
  const data = Buffer.from(text);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + nameBytes.length + data.length, 16);
  return Buffer.concat([local, nameBytes, data, central, nameBytes, end]);
}
