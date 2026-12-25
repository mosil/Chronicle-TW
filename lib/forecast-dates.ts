/**
 * 空品預報原文依日期拆分（零環境相依純函式）。
 *
 * AQF_P_01 的 Content 一篇會涵蓋發布日起一週內多天（例：「25日…。26日…。28日至29日…」），
 * 若整篇拿來抽標籤，後幾天的天氣會被誤當成今天的成因。
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 將時間戳記換算為臺北日期 YYYY-MM-DD；無效時回傳 null。 */
export function toTaipeiDate(time: string | number | null | undefined): string | null {
  if (time === null || time === undefined || time === '') return null;
  const ms = typeof time === 'number' ? time : Date.parse(time);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + TAIPEI_OFFSET_MS).toISOString().slice(0, 10);
}

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 將「25日」對應到最接近發布日的日期（前 3 日至後 14 日內），可正確跨月、跨年。 */
function resolveDayOfMonth(day: number, publishDate: string): string | null {
  for (let offset = 0; offset <= 14; offset += 1) {
    const date = shiftDate(publishDate, offset);
    if (Number(date.slice(8)) === day) return date;
  }
  for (let offset = -1; offset >= -3; offset -= 1) {
    const date = shiftDate(publishDate, offset);
    if (Number(date.slice(8)) === day) return date;
  }
  return null;
}

/** 從 `from` 起（含當日）往後或往前找第一個「日」相符的日期，用於省略月份的區間端點。 */
function findDayFrom(day: number, from: string, step: 1 | -1): string | null {
  for (let i = 0; i <= 31; i += 1) {
    const date = shiftDate(from, i * step);
    if (Number(date.slice(8)) === day) return date;
  }
  return null;
}

function toCalendarDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

/** 寫出月份的日期；年份可為民國年或西元年，省略時取最接近發布日的年份。 */
function resolveMonthDay(
  year: number | null,
  month: number,
  day: number,
  publishDate: string
): string | null {
  if (year !== null) return toCalendarDate(year < 1000 ? year + 1911 : year, month, day);
  const publishYear = Number(publishDate.slice(0, 4));
  const distance = (date: string) => Math.abs(Date.parse(date) - Date.parse(publishDate));
  let best: string | null = null;
  for (const y of [publishYear, publishYear + 1, publishYear - 1]) {
    const date = toCalendarDate(y, month, day);
    if (date && (!best || distance(date) < distance(best))) best = date;
  }
  return best;
}

const RELATIVE_DAY_OFFSET: Record<string, number> = { 昨: -1, 今: 0, 明: 1, 後: 2 };
const MAX_RANGE_DAYS = 31;

// --- 日期標記文法 -----------------------------------------------------------
const RANGE_SEP = '[至到~～\\-－–—]';
const LIST_SEP = '[、及與和]';
const PAREN_DAY = '[（(]\\s*\\d{1,2}\\s*[）)]';
// 「午後天氣」「鋒面過後天氣」的「後天」不是日期
const REL_CHAR = '(?:[昨今明]|(?<![午過之以隨雨夜晨然最])後(?!天氣(?!溫)))';
const REL_DAY = `${REL_CHAR}(?:${PAREN_DAY})?[兩二]?[日天]`;
const NUM_DAY = '(?:(?:\\d{3,4}年)?\\d{1,2}月)?\\d{1,2}日';
// 只能出現在連接詞之前：「25至27日」「今（24）、明（25）日」「今明兩日」
const LOOSE_DAY =
  `(?:${REL_CHAR}${PAREN_DAY}|今(?=${LIST_SEP}?明)` + `|(?:(?:\\d{3,4}年)?\\d{1,2}月)?\\d{1,2})`;
// 日期與連接詞之間可省略的附註與時段：「25日（星期五）至」「24日晚間至」「24日起至」
const NOTE = '(?:[（(][^（）()]{1,8}[）)])?';
const TIME_OF_DAY =
  '(?:凌晨|清晨|上午|中午|下午|傍晚|晚間|晚上|夜間|入夜|白天|上半天|下半天|\\d{1,2}時)?起?';
const DATE_EXPR =
  `(?:(?:(?:${REL_DAY}|${NUM_DAY})${NOTE}${TIME_OF_DAY}|${LOOSE_DAY})` +
  `\\s*(?:${RANGE_SEP}|${LIST_SEP}|(?<=今)(?=明))\\s*)*` +
  `(?:${REL_DAY}|${NUM_DAY})${NOTE}`;
// 天數用法（「未來3日」「連續2至3日」「3日內」）；「目前25日」「10時前25日」「附近25日」仍是日期
const DAY_COUNT =
  `(?:未來|連續|(?<!附)近|這|(?<![目時日以])前)\\d{1,2}(?:${RANGE_SEP}\\d{1,2})?[日天]` +
  `|\\d{1,2}(?:${RANGE_SEP}\\d{1,2})?日(?=內(?!陸)|平均|數(?![值個處次]))`;
const DATE_MARKER_RE = new RegExp(
  `(?<count>${DAY_COUNT})|(?<week>未來一[週周])|(?<![\\dA-Za-z.])(?<expr>${DATE_EXPR})`,
  'g'
);
const DATE_ITEM_RE = new RegExp(
  `(?<sep>${RANGE_SEP})?\\s*` +
    `(?:(?<rel>${REL_CHAR})(?:[（(]\\s*(?<relDay>\\d{1,2})\\s*[）)])?[兩二]?[日天]?` +
    `|(?:(?:(?<year>\\d{3,4})年)?(?<month>\\d{1,2})月)?(?<day>\\d{1,2})日?)${NOTE}${TIME_OF_DAY}`,
  'g'
);

interface DateItem {
  isRangeEnd: boolean;
  relative: string | null;
  year: number | null;
  month: number | null;
  day: number | null;
}

function resolveItem(item: DateItem, publishDate: string): string | null {
  if (item.day !== null && item.month !== null) {
    return resolveMonthDay(item.year, item.month, item.day, publishDate);
  }
  if (item.day !== null) return resolveDayOfMonth(item.day, publishDate);
  return item.relative ? shiftDate(publishDate, RELATIVE_DAY_OFFSET[item.relative]) : null;
}

/** 將一段日期標記解析為日期清單；任何一個端點無法解析時整段視為無效。 */
function resolveDateExpression(expr: string, publishDate: string): string[] {
  const items: DateItem[] = Array.from(expr.matchAll(DATE_ITEM_RE)).map(({ groups = {} }) => ({
    isRangeEnd: Boolean(groups.sep),
    relative: groups.rel ?? null,
    year: groups.year ? Number(groups.year) : null,
    month: groups.month ? Number(groups.month) : null,
    day: groups.day || groups.relDay ? Number(groups.day ?? groups.relDay) : null,
  }));

  const dates = new Set<string>();
  let previous: string | null = null;
  let previousHasMonth = false;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const next = items[i + 1];
    const omitsMonth = item.day !== null && item.month === null && item.relative === null;
    let date: string | null;
    if (omitsMonth && previous && (item.isRangeEnd || previousHasMonth)) {
      date = findDayFrom(item.day!, previous, 1);
    } else if (omitsMonth && next?.isRangeEnd && next.month !== null) {
      const end = resolveItem(next, publishDate);
      date = end ? findDayFrom(item.day!, end, -1) : null;
    } else {
      date = resolveItem(item, publishDate);
    }
    if (!date) return [];
    if (item.isRangeEnd && previous) {
      const span = (Date.parse(date) - Date.parse(previous)) / DAY_MS;
      if (span < 0 || span > MAX_RANGE_DAYS) return [];
      for (let d = previous; d <= date; d = shiftDate(d, 1)) dates.add(d);
    } else {
      dates.add(date);
    }
    previousHasMonth = item.month !== null || (omitsMonth && previousHasMonth);
    previous = date;
  }
  return Array.from(dates);
}

// 文末通用聲明不是任何一天的天氣敘述
const GENERAL_DISCLAIMER_RE =
  /(?:空氣品質受氣象條件影響|(?:預報)?有其不確定性|請隨時留意最新)[^。\n]*。?/g;

/**
 * 將預報原文拆成「日期 → 當日敘述」。
 * - 日期標記之後的文字屬於該日期，直到下一個日期標記或換行為止。
 * - 沒有日期的文字（含「未來一週」總論）只歸給發布日，不延用到後續日期。
 * - 日期無法解析時（例：32日），其後文字捨棄，不併入前一天。
 */
export function splitForecastContentByDate(
  content: string,
  publishedAt: string | null | undefined
): Record<string, string> {
  const publishDate = toTaipeiDate(publishedAt);
  if (!publishDate || !content) return {};

  const parts = new Map<string, string[]>();
  const add = (dates: readonly string[], text: string) => {
    const cleaned = text
      .trim()
      .replace(/^[，,、：:\s]+/, '')
      .replace(/[，,、]\s*(?:惟|但|而)?$/, '');
    if (!/[\u4e00-\u9fff]/.test(cleaned) || /^未來一[週周]$/.test(cleaned)) return;
    for (const date of dates) {
      const list = parts.get(date) ?? [];
      list.push(cleaned);
      parts.set(date, list);
    }
  };

  for (const paragraph of content.replace(GENERAL_DISCLAIMER_RE, '').split(/\r?\n/)) {
    let dates: string[] = [publishDate];
    let cursor = 0;
    for (const match of paragraph.matchAll(DATE_MARKER_RE)) {
      if (match.groups?.count) continue;
      add(dates, paragraph.slice(cursor, match.index));
      if (match.groups?.week) {
        dates = [publishDate];
        cursor = match.index;
      } else {
        dates = resolveDateExpression(match[0], publishDate);
        cursor = match.index + match[0].length;
      }
    }
    add(dates, paragraph.slice(cursor));
  }

  return Object.fromEntries(
    Array.from(parts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => [date, list.join('\n')])
  );
}
