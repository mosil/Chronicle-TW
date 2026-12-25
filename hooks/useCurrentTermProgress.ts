import { useEffect, useMemo, useState } from 'react';
import {
  ACCUMULATING_TERM,
  computeCurrentTermProgress,
  type CurrentTermProgress,
} from '@/lib/currentTerm';
import { fetchYearlyIndex } from '@/lib/dataset';
import type { DataIndexFile } from '@/lib/types';

/**
 * 新任期累積進度。熱索引只留近 90 天，因此另讀各年度索引補齊任期開始以來的日期；
 * 示範模式沒有真實觀測，不讀取也不計數。
 */
export function useCurrentTermProgress(index: DataIndexFile): CurrentTermProgress {
  const { availableDates, lastUpdated } = index;
  const isLive = index.dataMode === 'live';
  const latestYear = Number(lastUpdated.slice(0, 4));
  const [yearly, setYearly] = useState<Record<string, string[]>[]>([]);

  useEffect(() => {
    if (!isLive) return;
    let cancelled = false;
    const startYear = Number(ACCUMULATING_TERM.start.slice(0, 4));
    const years = Array.from(
      { length: Math.max(0, latestYear - startYear + 1) },
      (_, i) => startYear + i
    );
    void Promise.all(years.map((year) => fetchYearlyIndex(year))).then((files) => {
      if (!cancelled) setYearly(files.flatMap((f) => (f ? [f.availableDates] : [])));
    });
    return () => {
      cancelled = true;
    };
  }, [isLive, latestYear]);

  return useMemo(
    () => (isLive ? computeCurrentTermProgress(availableDates, ...yearly) : computeCurrentTermProgress()),
    [isLive, availableDates, yearly]
  );
}
