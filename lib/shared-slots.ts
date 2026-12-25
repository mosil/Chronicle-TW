import { getLatestAvailableSlot, getPreviousAvailableSlot } from './dataset';
import { getYearFromIsoDate } from './index-tiering';
import type { SharedSlots } from './shareCodec';
import type { TimeSlot } from './types';

function hasSlot(availableDates: Record<string, string[]>, slot: TimeSlot): boolean {
  return availableDates[slot.date]?.includes(slot.hour) ?? false;
}

/** 索引查不到時，需要另外載入的年度 */
export function getYearsToLoad(
  shared: SharedSlots,
  availableDates: Record<string, string[]>
): number[] {
  const years = [shared.timeA, shared.timeB].flatMap((slot) => {
    const year = slot && !hasSlot(availableDates, slot) ? getYearFromIsoDate(slot.date) : null;
    return year === null ? [] : [year];
  });
  return [...new Set(years)];
}

export interface ResolvedSharedSlots {
  timeA: TimeSlot;
  timeB: TimeSlot;
  /** 連結指定、但查無資料而改用其他時段者，畫面須告知使用者 */
  notFound: TimeSlot[];
}

/** 以完整索引還原分享時段；查無資料時改用最新時段並列入 notFound。索引全空時為 null。 */
export function resolveSharedSlots(
  shared: SharedSlots,
  availableDates: Record<string, string[]>
): ResolvedSharedSlots | null {
  const latest = getLatestAvailableSlot(availableDates);
  if (!latest) return null;
  const found = (slot: TimeSlot | null): TimeSlot | null =>
    slot && hasSlot(availableDates, slot) ? slot : null;
  const timeA = found(shared.timeA) ?? latest;
  return {
    timeA,
    timeB: found(shared.timeB) ?? getPreviousAvailableSlot(availableDates, timeA),
    notFound: [shared.timeA, shared.timeB].filter(
      (slot): slot is TimeSlot => slot !== null && !hasSlot(availableDates, slot)
    ),
  };
}
