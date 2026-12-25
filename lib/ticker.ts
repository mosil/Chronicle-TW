/** 底部短訊列（島嶼短訊）資料解析與輪播順序；規格見 docs/spec/news-ticker.md */

export type TickerItemKind = 'news' | 'data' | 'chat';

export interface TickerItem {
  id: string;
  kind: TickerItemKind;
  text: string;
  /** YYYY-MM-DD */
  date: string;
  sourceName: string;
  /** 原文連結；程式產生的數據短訊與閒聊可為 null */
  sourceUrl: string | null;
}

export const TICKER_DATA_URL = '/data/ticker.json';
export const TICKER_MAX_ITEMS = 50;
/** 超過這個天數的短訊不再播放，避免把舊消息當成近況 */
export const TICKER_MAX_AGE_DAYS = 45;
export const TICKER_ITEM_DURATION_MS = 8_000;
export const TICKER_REFRESH_MS = 30 * 60 * 1000;
export const TICKER_HIDDEN_STORAGE_KEY = 'chronicle-tw-ticker-hidden-v1';

const VALID_KINDS = new Set<TickerItemKind>(['news', 'data', 'chat']);
const DAY_MS = 86_400_000;

function toHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** 逐則檢查欄位，不合格的直接略過，不影響其他短訊。 */
export function parseTickerPayload(raw: unknown): TickerItem[] {
  const items = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const result: TickerItem[] = [];
  for (const entry of items) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const text = typeof item.text === 'string' ? item.text.trim() : '';
    const date = typeof item.date === 'string' ? item.date : '';
    const kind = item.kind as TickerItemKind;
    if (!id || seen.has(id) || !text || !VALID_KINDS.has(kind)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) continue;
    // 原文失效時改連備份；沒有備份的新聞短訊不播
    const sourceUrl = toHttpsUrl(item.linkDead === true ? item.archiveUrl : item.sourceUrl);
    // 新聞短訊一定要能點回原文
    if (kind === 'news' && !sourceUrl) continue;
    seen.add(id);
    result.push({
      id,
      kind,
      text,
      date,
      sourceName: typeof item.sourceName === 'string' ? item.sourceName.trim() : '',
      sourceUrl,
    });
  }
  return result;
}

/** 留下仍在期限內的短訊，新的優先，最多 50 則。 */
export function selectTickerItems(items: TickerItem[], nowMs: number): TickerItem[] {
  return items
    .filter((item) => nowMs - Date.parse(item.date) <= TICKER_MAX_AGE_DAYS * DAY_MS)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, TICKER_MAX_ITEMS);
}

/** 隨機排序；avoidFirstId 用來避免換輪時同一則連播兩次。 */
export function shuffleTickerItems(
  items: TickerItem[],
  random: () => number = Math.random,
  avoidFirstId?: string
): TickerItem[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  if (next.length > 1 && next[0].id === avoidFirstId) {
    [next[0], next[1]] = [next[1], next[0]];
  }
  return next;
}

export function formatTickerDate(date: string): string {
  const [, month, day] = date.split('-');
  return `${Number(month)}/${Number(day)}`;
}
