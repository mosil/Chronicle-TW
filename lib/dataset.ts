import indexJson from '../public/data/index.json';
import factorsJson from '../public/data/factors/sources_and_plants.json';
import termsMonthlyJson from '../public/data/aggregates/terms_monthly.json';
import daily20251210 from '../public/data/daily/2025-12-10.json';
import daily20260718 from '../public/data/daily/2026-07-18.json';
import daily20261130 from '../public/data/daily/2026-11-30.json';
import type {
  DailyAirQualityFile,
  DataIndexFile,
  HourSnapshot,
  PollutantReading,
  SourcesAndPlantsFile,
  TermsAggregateFile,
  TimeSlot,
} from './types';
import { normalizeCountyName } from './air-quality';

export const DATA_INDEX = indexJson as DataIndexFile;
export const SOURCES_AND_PLANTS = factorsJson as SourcesAndPlantsFile;
export const TERMS_AGGREGATE = termsMonthlyJson as TermsAggregateFile;

const DAILY_MAP: Record<string, DailyAirQualityFile> = {
  '2025-12-10': daily20251210 as DailyAirQualityFile,
  '2026-07-18': daily20260718 as DailyAirQualityFile,
  '2026-11-30': daily20261130 as DailyAirQualityFile,
};

export function getDailyDataset(date: string): DailyAirQualityFile | null {
  return DAILY_MAP[date] ?? null;
}

export function getHourSnapshot(slot: TimeSlot): HourSnapshot | null {
  const daily = DAILY_MAP[slot.date];
  if (!daily) return null;
  return daily.hours[slot.hour] ?? null;
}

export function getCountyReading(
  snapshot: HourSnapshot | null,
  countyName: string
): PollutantReading | undefined {
  if (!snapshot) return undefined;
  const canonical = normalizeCountyName(countyName);
  return snapshot.counties[canonical];
}

export function getStationsForCounty(countyName: string) {
  const canonical = normalizeCountyName(countyName);
  return SOURCES_AND_PLANTS.stations.filter((st) => st.county === canonical);
}

export interface CountyHourlyPoint {
  hour: string;
  reading: PollutantReading;
}

export function getCountyHourlySeries(date: string, countyName: string): CountyHourlyPoint[] {
  const daily = DAILY_MAP[date];
  if (!daily) return [];
  const canonical = normalizeCountyName(countyName);
  return Object.entries(daily.hours)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([hour, snapshot]) => ({
      hour,
      reading: snapshot.counties[canonical],
    }))
    .filter((entry): entry is CountyHourlyPoint => Boolean(entry.reading));
}

export function getAvailableDateMeta(): {
  date: string;
  label: string;
  scenarioTitle: string;
  scenarioNote: string;
  hours: string[];
}[] {
  return Object.entries(DATA_INDEX.availableDates)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, hours]) => {
      const daily = DAILY_MAP[date];
      return {
        date,
        label: date.replace(/-/g, '/'),
        scenarioTitle: daily?.scenarioTitle ?? date,
        scenarioNote: daily?.scenarioNote ?? '',
        hours,
      };
    });
}
