/**
 * 監測讀數的缺測判讀（零相依純函式）。
 *
 * 日檔為相容既有格式，缺測的數值填 0，另以 `missing` 列出測項。
 * 畫面與統計一律透過這裡取值，不要直接讀 `reading[key]`，否則會把缺測當成空氣很好。
 */
import type {
  DailyAirQualityFile,
  HourSnapshot,
  PollutantReading,
  ReadingMetricKey,
} from './types';
import { MIN_DIRECTIONAL_WIND_SPEED } from './wind';

/** 取得實測值；缺測、無讀數或非有限數值時為 null */
export function readMetric(
  reading: PollutantReading | null | undefined,
  key: ReadingMetricKey
): number | null {
  if (!reading || reading.missing?.includes(key)) return null;
  const value = reading[key];
  return Number.isFinite(value) ? value : null;
}

/** 靜風：全縣或該站風速低於可判定風向的下限，且沒有代表風向（以 0 儲存） */
export function isCalmWind(reading: PollutantReading | null | undefined): boolean {
  const ws = readMetric(reading, 'ws');
  return ws !== null && ws < MIN_DIRECTIONAL_WIND_SPEED && readMetric(reading, 'wd') === 0;
}

/** 可採用的風向（風的來向）；缺測或靜風時為 null，不得當成北風 */
export function readWindDirection(reading: PollutantReading | null | undefined): number | null {
  return isCalmWind(reading) ? null : readMetric(reading, 'wd');
}

/** 排程從這個時段起才會在日檔標記缺測（臺灣時間） */
const MISSING_MARKERS_SINCE = { date: '2026-12-25', hour: '20' } as const;

const LEGACY_ZERO_METRICS: readonly ReadingMetricKey[] = [
  'aqi',
  'pm25',
  'pm10',
  'o3',
  'no2',
  'so2',
  'co',
];

function hasMissingMarkers(date: string, hour: string): boolean {
  if (date !== MISSING_MARKERS_SINCE.date) return date > MISSING_MARKERS_SINCE.date;
  return hour >= MISSING_MARKERS_SINCE.hour;
}

function markZeros(readings: Record<string, PollutantReading>): Record<string, PollutantReading> {
  return Object.fromEntries(
    Object.entries(readings).map(([name, reading]) => {
      const zeros = LEGACY_ZERO_METRICS.filter(
        (key) => reading[key] === 0 && !reading.missing?.includes(key)
      );
      return [
        name,
        zeros.length > 0
          ? { ...reading, missing: [...(reading.missing ?? []), ...zeros] }
          : reading,
      ];
    })
  );
}

/**
 * 補上舊日檔的缺測標記。舊檔沒有標記，無法分辨 0 是實測還是缺測，
 * 沿用月結統計的規則，一律視為缺測。只改記憶體中的副本，不改寫來源檔。
 */
export function markLegacyMissing(daily: DailyAirQualityFile): DailyAirQualityFile {
  const hours = Object.entries(daily.hours);
  if (hours.every(([hour]) => hasMissingMarkers(daily.date, hour))) return daily;
  return {
    ...daily,
    hours: Object.fromEntries(
      hours.map(([hour, snapshot]): [string, HourSnapshot] => [
        hour,
        hasMissingMarkers(daily.date, hour)
          ? snapshot
          : {
              ...snapshot,
              counties: markZeros(snapshot.counties ?? {}),
              stations: markZeros(snapshot.stations ?? {}),
            },
      ])
    ),
  };
}
