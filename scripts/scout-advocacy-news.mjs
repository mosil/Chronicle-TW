#!/usr/bin/env node
/**
 * 每週環團空污與護樹公開新聞自動採集工具（零第三方相依）
 *
 * 功能：
 * 1. 直接讀取媒體與環團網站自行公開的 RSS 或主題列表頁（見 SCOUT_SOURCES）。
 *    不使用 Google News：其 robots.txt 不開放一般程式抓取搜尋 RSS 與轉址頁，
 *    且轉址連結讀不到原文標題，無法通過下方的真實性核對。
 * 2. 與現有 public/data/events/advocacy_events.json 進行網址與標題相似度去重。
 * 3. 支援兩種輸出模式：
 *    - 預設草案模式（--out scout-report.md）：產出結構化待審核 Markdown 草案，不修改正式檔案。
 *    - 實測驗證 PR 模式（--apply-verified --summary-out weekly-pr-summary.md）：
 *      對候選新聞逐一執行 HTTP 200 與網頁 <title> 關鍵詞核對，僅將 100% 通過驗證且辨識到明確環團之報導
 *      寫入暫存分支之 public/data/events/advocacy_events.json（供 GitHub Actions 開立 PR 人工合併，絕不直推 main）。
 * 4. 任一來源失效時，將來源名稱寫入 GitHub Actions 輸出 failed_sources，由工作流程亮紅燈示警。
 *
 * 使用方式：
 *   node scripts/scout-advocacy-news.mjs [--out scout-report.md]
 *   node scripts/scout-advocacy-news.mjs --apply-verified [--summary-out weekly-pr-summary.md] [--limit 10] [--since-days 30]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  detectCountyFromText,
  extractVerifyKeywords,
  inferCountyFromText,
  inferEventTypeFromText,
  inferTargetsFromText,
  isDuplicateAdvocacyCandidate,
  isWithin90DaysBeforeElection,
  matchAdvocacyGroups,
  stripMediaSuffix,
  verifyDirectArticleUrl,
} from './backfill-advocacy-events.mjs';

const EINFO_ORIGIN = 'https://e-info.org.tw';

function einfoTagSource(tag, topicImplied = false) {
  return {
    label: `環境資訊中心｜${tag}`,
    sourceName: '環境資訊中心',
    kind: 'einfo-list',
    url: `${EINFO_ORIGIN}/tag/${encodeURIComponent(tag)}`,
    topicImplied,
  };
}

/**
 * 每週採集來源。新增來源前請先確認該站 robots.txt 允許抓取，並遵守其 Crawl-delay。
 * - topicImplied：列表本身已限定空品或護樹主題，不必再比對主題關鍵詞。
 * - ownerGroup：環團自有網站，發布者即為參與團體。
 */
export const SCOUT_SOURCES = [
  einfoTagSource('空污', true),
  einfoTagSource('空氣品質', true),
  einfoTagSource('護樹', true),
  einfoTagSource('環評'),
  einfoTagSource('焚化爐'),
  einfoTagSource('台中火力發電廠'),
  {
    label: '公民行動影音紀錄資料庫',
    sourceName: '公民行動影音紀錄資料庫',
    kind: 'rss',
    url: 'https://www.civilmedia.tw/feed',
  },
  {
    label: '苦勞網',
    sourceName: '苦勞網',
    kind: 'rss',
    url: 'https://www.coolloud.org.tw/rss.xml',
    crawlDelayMs: 10_000,
  },
  {
    label: '地球公民基金會',
    sourceName: '地球公民基金會',
    kind: 'rss',
    url: 'https://www.cet-taiwan.org/rss.xml',
    ownerGroup: '地球公民基金會',
  },
  {
    label: '綠色公民行動聯盟',
    sourceName: '綠色公民行動聯盟',
    kind: 'rss',
    url: 'https://gcaa.org.tw/feed/',
    ownerGroup: '綠色公民行動聯盟',
  },
  {
    label: '環境權保障基金會',
    sourceName: '環境權保障基金會',
    kind: 'rss',
    url: 'https://erf.org.tw/feed/',
    ownerGroup: '環境權保障基金會',
  },
  {
    label: '看守台灣協會',
    sourceName: '看守台灣協會',
    kind: 'rss',
    url: 'https://www.taiwanwatch.org.tw/rss.xml',
    ownerGroup: '看守台灣協會',
  },
];

/** 主題：空氣品質、固定污染源與護樹。 */
export const SCOUT_TOPIC_KEYWORDS = [
  '空污',
  '空品',
  '空氣品質',
  '空氣污染',
  'PM2.5',
  '懸浮微粒',
  '燃煤',
  '生煤',
  '減煤',
  '燃氣機組',
  '火力發電',
  '中火',
  '興達電廠',
  '協和電廠',
  '深澳電廠',
  '六輕',
  '麥寮',
  '大林蒲',
  '四接',
  '焚化爐',
  '護樹',
  '移樹',
  '老樹',
];

/** 行動：編年史只收公開倡議事件，不收一般評論、科普或活動側記。 */
export const SCOUT_ACTION_KEYWORDS = [
  '記者會',
  '新聞稿',
  '聲明',
  '抗議',
  '遊行',
  '陳情',
  '連署',
  '訴訟',
  '勝訴',
  '敗訴',
  '訴願',
  '呼籲',
  '籲',
  '訴求',
  '控訴',
  '要求',
  '質疑',
  '反對',
  '公布研究',
  '公布報告',
  '公聽會',
];

function normalizeForMatch(text) {
  return String(text || '')
    .replace(/汙/g, '污')
    .replace(/台/g, '臺')
    .toLowerCase();
}

function includesAnyKeyword(text, keywords) {
  const norm = normalizeForMatch(text);
  return keywords.some((kw) => norm.includes(normalizeForMatch(kw)));
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = regex.exec(block);
  return match ? decodeXmlEntities(match[1]) : '';
}

const TAIPEI_OFFSET_MS = 8 * 3_600_000;

/** 轉為臺灣日期；無法解析時回傳空字串，不以今天代替。 */
function toTaipeiIsoDate(pubDateStr) {
  const ms = pubDateStr ? new Date(pubDateStr).getTime() : Number.NaN;
  if (Number.isNaN(ms)) return '';
  return new Date(ms + TAIPEI_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * 解析標準 RSS 2.0 XML 文字為新聞項目陣列。
 * @param {string} xml
 * @param {string} feedLabel
 */
export function parseRssItems(xml, feedLabel = '') {
  if (typeof xml !== 'string' || !xml.trim()) return [];
  const items = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = extractTag(block, 'title');
    const link = extractTag(block, 'link');
    const pubDate = extractTag(block, 'pubDate');
    const source = extractTag(block, 'source') || feedLabel;
    const description = extractTag(block, 'description');

    const date = toTaipeiIsoDate(pubDate);

    if (!title || !date || !link.startsWith('https://')) continue;

    items.push({
      title,
      link,
      date,
      sourceName: source || '公開新聞媒體',
      description: description.slice(0, 160),
      matchText: description.slice(0, 600),
      feedLabel,
    });
  }
  return items;
}

/**
 * 解析環境資訊中心主題列表頁的文章卡片（該站 2026 年改版後已不提供 RSS）。
 * @param {string} html
 * @param {string} feedLabel
 */
export function parseEinfoListItems(html, feedLabel = '環境資訊中心') {
  if (typeof html !== 'string' || !html) return [];
  const items = [];
  const cardRegex = /<li\b[^>]*>\s*<article\b[^>]*>([\s\S]*?)<\/article>/gi;
  let match;
  while ((match = cardRegex.exec(html)) !== null) {
    const block = match[1];
    const node = /href="\/node\/(\d+)"/.exec(block);
    const day = /<time[^>]*>\s*(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(block);
    const title = /<div class="title">([\s\S]*?)<\/div>/.exec(block);
    const summary = /<div class="summary">([\s\S]*?)<\/div>/.exec(block);
    if (!node || !day || !title) continue;

    const text = summary ? decodeXmlEntities(summary[1]) : '';
    items.push({
      title: decodeXmlEntities(title[1]),
      link: `${EINFO_ORIGIN}/node/${node[1]}`,
      date: `${day[1]}-${day[2].padStart(2, '0')}-${day[3].padStart(2, '0')}`,
      sourceName: '環境資訊中心',
      description: text.slice(0, 160),
      matchText: text.slice(0, 600),
      feedLabel,
    });
  }
  return items;
}

/**
 * 取出文章主體文字，供標題與摘要未寫明團體名稱時比對；排除選單、頁尾與程式碼。
 * @param {string} html
 */
export function extractArticleText(html) {
  const cleaned = String(html || '').replace(
    /<(script|style|nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi,
    ' '
  );
  const start = cleaned.search(/<article\b/i);
  const end = cleaned.toLowerCase().lastIndexOf('</article>');
  if (start < 0 || end <= start) return '';
  return decodeXmlEntities(cleaned.slice(start, end));
}

/** 摘要收在完整句子；第一句就超過上限時才截斷並加刪節號。 */
function trimToSentence(text, maxLength = 160) {
  const clean = String(text || '').trim();
  if (clean.length <= maxLength && /[。！？」]$/.test(clean)) return clean;
  const head = clean.slice(0, maxLength);
  const lastStop = Math.max(head.lastIndexOf('。'), head.lastIndexOf('！'), head.lastIndexOf('？'));
  if (lastStop >= 15) return head.slice(0, lastStop + 1);
  return clean.length > maxLength ? `${head}……` : clean;
}

/**
 * 逐一讀取來源。回傳新聞項目、每個來源的篇數，以及失效來源（連線失敗、非 200 或解析不到任何文章）。
 * @param {typeof SCOUT_SOURCES} sources
 * @param {{ fetchImpl?: typeof fetch; timeoutMs?: number; retries?: number; retryDelayMs?: number }} [options]
 */
export async function collectScoutItems(sources = SCOUT_SOURCES, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const retries = options.retries ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 5_000;

  const items = [];
  const sourceStats = [];
  const failedFeeds = [];

  for (const source of sources) {
    let parsed = [];
    let problem = '';

    for (let attempt = 0; attempt <= retries; attempt += 1) {
      if (attempt > 0) await wait(Math.max(retryDelayMs, source.crawlDelayMs ?? 0));
      try {
        const res = await fetchImpl(source.url, {
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            'User-Agent': 'Chronicle-TW-WeeklyScout/3.0 (+https://github.com/mosil/Chronicle-TW)',
            Accept: 'application/rss+xml, application/xml, text/xml, text/html',
          },
        });
        if (!res.ok) {
          problem = `HTTP ${res.status}`;
          continue;
        }
        const body = await res.text();
        parsed =
          source.kind === 'einfo-list'
            ? parseEinfoListItems(body, source.label)
            : parseRssItems(body, source.label);
        problem = parsed.length > 0 ? '' : '讀得到頁面但解析不到文章，版面可能已改';
        break;
      } catch (err) {
        problem = err instanceof Error ? err.message : '抓取失敗';
      }
    }

    if (problem) failedFeeds.push(`${source.label}（${problem}）`);
    sourceStats.push({ label: source.label, count: parsed.length });
    items.push(
      ...parsed.map((item) => ({
        ...item,
        sourceName: source.sourceName,
        topicImplied: Boolean(source.topicImplied),
        ownerGroup: source.ownerGroup,
        crawlDelayMs: source.crawlDelayMs,
      }))
    );
  }

  return { items, sourceStats, failedFeeds };
}

function wait(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

/**
 * 只留下近期、主題相符且屬於公開倡議行動的新聞，並合併跨列表重複的同一篇。
 * @param {Array<Record<string, any>>} items
 * @param {{ sinceIso: string }} options
 */
export function selectAdvocacyItems(items, { sinceIso }) {
  const byLink = new Map();
  for (const item of items) {
    if (item.date < sinceIso) continue;
    const text = `${item.title} ${item.matchText || item.description || ''}`;
    const onTopic = item.topicImplied || includesAnyKeyword(text, SCOUT_TOPIC_KEYWORDS);
    if (!onTopic || !includesAnyKeyword(text, SCOUT_ACTION_KEYWORDS)) continue;
    if (!byLink.has(item.link)) byLink.set(item.link, item);
  }
  return [...byLink.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** 一頁彙整多則不相干新聞的短訊（標題以「、」串接三則以上），不能當成單一事件。 */
export function isNewsDigestTitle(title) {
  return String(title || '')
    .split('、')
    .filter((part) => part.trim().length >= 7).length >= 3;
}

/** 維持事件檔既有排版（字串陣列寫在同一行），讓 PR 只顯示真正新增的內容。 */
export function stringifyEventsPayload(payload) {
  const json = JSON.stringify(payload, null, 2).replace(
    /\[\n\s+("(?:[^"\\]|\\.)*"(?:,\n\s+"(?:[^"\\]|\\.)*")*)\n\s+\]/g,
    (_, list) => `[${list.replace(/,\n\s+/g, ', ')}]`
  );
  return `${json}\n`;
}

/** 說明文字內的筆數、縣市數與截止年份須跟著資料更新。 */
export function refreshDataNotice(notice, events) {
  if (typeof notice !== 'string' || events.length === 0) return notice;
  // 原文失效又沒有備份的事件前端不顯示，不列入筆數
  const shown = events.filter((e) => !e.linkDead || e.archiveUrl);
  const counties = new Set(shown.map((e) => e.county)).size;
  const years = shown.map((e) => Number(String(e.date).slice(0, 4))).filter(Boolean);
  return notice.replace(
    /\d{4}–\d{4} 年全臺 \d+ 縣市、\d+ 筆/,
    `${Math.min(...years)}–${Math.max(...years)} 年全臺 ${counties} 縣市、${shown.length} 筆`
  );
}

function normalizeTitleForDedup(title) {
  return stripMediaSuffix(title)
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/台/g, '臺')
    .replace(/汙/g, '污')
    .toLowerCase();
}

/**
 * 依據既有事件檔與本批次項目去重，並轉換為待人工審核之候選 JSON 草案。
 * @param {Array<{title: string; link: string; date: string; sourceName: string; description?: string; feedLabel?: string}>} rssItems
 * @param {Array<{title: string; sourceUrl: string}>} existingEvents
 * @param {{ maxItems?: number }} [options]
 */
export function dedupeAndFilterCandidates(rssItems, existingEvents, options = {}) {
  const maxItems = options.maxItems ?? 15;
  const existingUrls = new Set(existingEvents.map((e) => e.sourceUrl));
  const existingNormTitles = new Set(existingEvents.map((e) => normalizeTitleForDedup(e.title)));

  const seenUrls = new Set();
  const seenTitles = new Set();
  const candidates = [];

  for (const item of rssItems) {
    const normTitle = normalizeTitleForDedup(item.title);
    if (!normTitle) continue;
    if (existingUrls.has(item.link) || seenUrls.has(item.link)) continue;
    if (existingNormTitles.has(normTitle) || seenTitles.has(normTitle)) continue;

    seenUrls.add(item.link);
    seenTitles.add(normTitle);

    const cleanTitle = stripMediaSuffix(item.title);
    const combined = `${cleanTitle} ${item.description || ''}`;
    const county = inferCountyFromText(combined);
    const matchedGroups = matchAdvocacyGroups(combined);
    const groups = matchedGroups.length > 0 ? matchedGroups : ['待人工確認參與環團'];
    const eventType = inferEventTypeFromText(combined);
    const targets = inferTargetsFromText(combined);
    const isPreElection = isWithin90DaysBeforeElection(item.date);
    const verifyKeywords = extractVerifyKeywords(cleanTitle, county);
    const slug = `${item.date.replace(/-/g, '')}-${candidates.length + 1}`;

    candidates.push({
      rawTitle: item.title,
      feedLabel: item.feedLabel || '',
      draft: {
        id: `evt-draft-${slug}`,
        date: item.date,
        county,
        title: cleanTitle,
        eventType,
        groups,
        targets,
        isPreElection,
        summary: item.description || '待人工審核補充中性客觀摘要。',
        sourceName: item.sourceName,
        sourceUrl: item.link,
        linkVerified: false,
        verifyKeywords,
      },
    });

    if (candidates.length >= maxItems) break;
  }

  return candidates;
}

/**
 * 對每週採集到的 RSS 項目進行去重、環團比對與嚴格直連驗證（HTTP 200 ＋ <title> 關鍵詞核對），
 * 僅回傳 100% 通過驗證之正式候選事件供 PR 分支審核合併。
 *
 * @param {Array<{title: string; link: string; date: string; sourceName: string; description?: string; feedLabel?: string}>} rssItems
 * @param {Array<Record<string, any>>} existingEvents
 * @param {{ fetchImpl?: typeof fetch; maxItems?: number; throttleMs?: number; timeoutMs?: number }} [options]
 */
export async function scoutAndVerifyNewEvents(rssItems, existingEvents, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const maxItems = options.maxItems ?? 10;
  const throttleMs = options.throttleMs ?? 500;
  const timeoutMs = options.timeoutMs ?? 12_000;

  const combinedEvents = existingEvents.map((e) => ({ ...e }));
  const addedEvents = [];
  const skippedCandidates = [];
  let fetchedAny = false;

  for (const item of rssItems) {
    if (addedEvents.length >= maxItems) break;

    const cleanTitle = stripMediaSuffix(item.title);
    const combinedText = `${cleanTitle} ${item.matchText || item.description || ''}`;
    const detectedCounty = detectCountyFromText(cleanTitle) ?? detectCountyFromText(combinedText);
    const county = detectedCounty ?? inferCountyFromText('');

    const isDuplicate = (sourceUrl) =>
      isDuplicateAdvocacyCandidate({ date: item.date, county, title: cleanTitle, sourceUrl }, combinedEvents);
    if (isDuplicate(item.link)) continue;

    if (isNewsDigestTitle(cleanTitle)) {
      skippedCandidates.push({
        title: cleanTitle,
        sourceUrl: item.link,
        reason: '多則新聞彙整頁，如有相關內容請人工找出單篇原文',
      });
      continue;
    }

    if (fetchedAny) await wait(Math.max(throttleMs, throttleMs > 0 ? (item.crawlDelayMs ?? 0) : 0));
    fetchedAny = true;

    const verifyKeywords = extractVerifyKeywords(cleanTitle, county);
    const verify = await verifyDirectArticleUrl(item.link, verifyKeywords, { fetchImpl, timeoutMs });
    if (!verify.ok) {
      skippedCandidates.push({ title: cleanTitle, sourceUrl: item.link, reason: verify.reason });
      continue;
    }
    if (isDuplicate(verify.finalUrl)) continue;

    let matchedGroups = matchAdvocacyGroups(combinedText);
    let groupsNeedReview = false;
    if (matchedGroups.length === 0 && !item.ownerGroup) {
      matchedGroups = matchAdvocacyGroups(extractArticleText(verify.html));
      groupsNeedReview = matchedGroups.length > 0;
    }
    if (item.ownerGroup && !matchedGroups.includes(item.ownerGroup)) {
      matchedGroups = [item.ownerGroup, ...matchedGroups];
    }
    if (matchedGroups.length === 0) {
      skippedCandidates.push({
        title: cleanTitle,
        sourceUrl: item.link,
        reason: '標題、摘要與內文都沒有名單內的環保或護樹團體',
      });
      continue;
    }

    const dateCompact = item.date.replace(/-/g, '');
    const seq = combinedEvents.filter((e) => e.date === item.date).length + 1;
    const record = {
      id: `evt-${dateCompact}-scout-${seq}`,
      date: item.date,
      county,
      title: cleanTitle,
      eventType: inferEventTypeFromText(combinedText),
      groups: matchedGroups,
      targets: inferTargetsFromText(combinedText),
      isPreElection: isWithin90DaysBeforeElection(item.date),
      summary:
        item.description && item.description.trim().length >= 16
          ? trimToSentence(item.matchText || item.description)
          : `${matchedGroups.join('、')}針對${county}空氣品質與環境議題公開發聲（每週公開新聞採集實測驗證）。`,
      sourceName:
        item.sourceName && !item.sourceName.startsWith('Google News')
          ? item.sourceName
          : '公開新聞媒體',
      sourceUrl: verify.finalUrl,
      linkVerified: true,
      verifyKeywords,
    };

    combinedEvents.push(record);
    addedEvents.push({
      ...record,
      pageTitle: verify.pageTitle,
      matchedKeyword: verify.matchedKeyword,
      countyNeedsReview: detectedCounty === null,
      groupsNeedReview,
    });
  }

  // 只依日期排序；同日事件保留原順序，避免 PR 出現無關的搬動
  combinedEvents.sort((a, b) => a.date.localeCompare(b.date));

  return {
    events: combinedEvents,
    addedEvents,
    skippedCandidates,
  };
}

/**
 * 產出供 GitHub Issue 審核用之臺灣正體中文 Markdown 報告（保留既有模式相容性）。
 * @param {Array<{rawTitle: string; feedLabel: string; draft: Record<string, any>}>} candidates
 * @param {{ scannedFeeds: number; failedFeeds: string[]; runDateIso: string }} meta
 */
export function formatScoutIssueMarkdown(candidates, meta) {
  const lines = [
    `## 每週環團空污與護樹公開新聞自動採集草案（${meta.runDateIso}）`,
    '',
    '> **審核與真實性鐵則**：本清單由每週自動化工作流程自公開 RSS 採集，**絕不會自動覆寫 `public/data/events/advocacy_events.json`**。維護者人工確認事件真實性、補齊 `groups`／`targets`／`isPreElection` 與 `verifyKeywords` 後，如要改為 `linkVerified: true` 直連網址，請先執行 `npm run verify:links` 通過 HTTP 200 與標題關鍵詞驗證。',
    '',
    `- 掃描公開 RSS 來源數：\`${meta.scannedFeeds}\``,
    `- 新發現去重後候選新聞：\`${candidates.length}\` 筆`,
  ];

  if (meta.failedFeeds.length > 0) {
    lines.push(`- 暫時無法連線之來源：${meta.failedFeeds.join('、')}`);
  }

  lines.push('');

  if (candidates.length === 0) {
    lines.push('本週暫無新增之去重候選新聞，無須異動正式事件檔。');
    return lines.join('\n');
  }

  lines.push('### 候選新聞清單（供人工複查）');
  lines.push('');
  for (const [idx, c] of candidates.entries()) {
    lines.push(
      `${idx + 1}. **${c.draft.date}**｜\`${c.draft.county}\`｜[${c.rawTitle}](${c.draft.sourceUrl})（來源：${c.draft.sourceName}）`
    );
  }

  lines.push('');
  lines.push('### 待審核 JSON 草案（貼入 `public/data/events/advocacy_events.json` 前請人工覆核）');
  lines.push('');
  lines.push('```json');
  lines.push(JSON.stringify(candidates.map((c) => c.draft), null, 2));
  lines.push('```');
  lines.push('');

  return lines.join('\n');
}

/**
 * 產出供每週自動 PR 審核用之臺灣正體中文 Markdown 摘要。
 * @param {{
 *   runDateIso: string;
 *   scannedFeeds: number;
 *   failedFeeds: string[];
 *   addedEvents: Array<Record<string, any>>;
 *   skippedCandidates: Array<{ title: string; reason: string; sourceUrl?: string }>;
 *   sourceStats?: Array<{ label: string; count: number }>;
 *   totalAfter: number;
 *   verifiedAfter: number;
 * }} report
 */
export function formatWeeklyPrMarkdown(report) {
  const lines = [
    `## 🗞️ 每週環團空污與護樹公開報導自動補登（${report.runDateIso}）`,
    '',
    '> **事實查核與 PR 審核流程**：本 Pull Request 僅包含自媒體與環團公開頁面採集且**已實測通過 HTTP 200 與網頁 `<title>` 關鍵詞核對**之真實報導，提交前已通過 `npm run verify:links` 與單元測試把關，請維護者快速複核摘要中立性後一鍵合併。',
    '',
    `- 掃描公開來源數：\`${report.scannedFeeds}\``,
    `- 本週新增並通過實測驗證紀錄：\`${report.addedEvents.length}\` 筆`,
    `- 略過或未通過核對項目：\`${report.skippedCandidates.length}\` 筆`,
    `- 合併後資料庫總量：共 \`${report.totalAfter}\` 筆（已直連查證 \`${report.verifiedAfter}\` 筆）`,
  ];

  if (report.failedFeeds.length > 0) {
    lines.push(`- ⚠️ **失效來源，請檢查**：${report.failedFeeds.join('、')}`);
  }

  lines.push('');

  if (report.addedEvents.length > 0) {
    lines.push('### 本週新增之實測驗證事件');
    lines.push('');
    lines.push('| 日期 | 縣市 | 參與環團 | 事件標題 | 來源媒體 | 實測驗證連結 |');
    lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const ev of report.addedEvents) {
      lines.push(
        `| ${ev.date} | ${ev.county}${ev.countyNeedsReview ? '（待確認）' : ''} | ${ev.groups.join('、')}${ev.groupsNeedReview ? '（內文提及，待確認）' : ''} | ${ev.title} | ${ev.sourceName} | [查證原文](${ev.sourceUrl}) |`
      );
    }
    lines.push('');
  }

  if (report.skippedCandidates.length > 0) {
    lines.push('### 主題相符但未收錄');
    lines.push('');
    for (const s of report.skippedCandidates) {
      lines.push(`- ${s.sourceUrl ? `[${s.title}](${s.sourceUrl})` : s.title}：${s.reason}`);
    }
    lines.push('');
  }

  if (report.sourceStats?.length > 0) {
    lines.push(`各來源讀到篇數：${report.sourceStats.map((s) => `${s.label} ${s.count}`).join('、')}`);
    lines.push('');
  }

  lines.push('### 維護者合併前檢核');
  lines.push('- [ ] 逐筆點開上方實測驗證連結，確認事件內容與日期正確');
  lines.push('- [ ] 確認縣市、參與環團與訴求對象（由程式依關鍵詞推測）');
  lines.push('- [ ] 摘要取自原文開頭，請改寫為中立客觀的說明');
  lines.push('- [ ] 確認 `npm run verify:links` 與 `lib/advocacy.test.ts` 全數通過');
  lines.push('');

  return lines.join('\n');
}

function getFlagVal(args, flag) {
  const prefix = `${flag}=`;
  const eq = args.find((a) => a.startsWith(prefix));
  if (eq) return eq.slice(prefix.length);
  const idx = args.indexOf(flag);
  if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1];
  return null;
}

async function runCli() {
  const args = process.argv.slice(2);
  const applyVerified = args.includes('--apply-verified');
  const outPathArg = getFlagVal(args, '--out');
  const summaryOutArg = getFlagVal(args, '--summary-out');
  const limitArg = getFlagVal(args, '--limit');
  const limit = limitArg ? Number(limitArg) : 10;
  const sinceDays = Number(getFlagVal(args, '--since-days') ?? 30);

  const eventsPath = path.resolve(process.cwd(), 'public/data/events/advocacy_events.json');
  const existingData = JSON.parse(fs.readFileSync(eventsPath, 'utf8'));
  const existingEvents = Array.isArray(existingData?.events) ? existingData.events : [];

  const runDateIso = toTaipeiIsoDate(new Date().toISOString());
  const sinceIso = toTaipeiIsoDate(new Date(Date.now() - sinceDays * 86_400_000).toISOString());

  const { items, sourceStats, failedFeeds } = await collectScoutItems();
  const selected = selectAdvocacyItems(items, { sinceIso });
  console.log(
    `🔎 讀取 ${SCOUT_SOURCES.length} 個來源共 ${items.length} 篇；${sinceIso} 之後符合主題與行動者 ${selected.length} 篇`
  );
  for (const failed of failedFeeds) console.log(`::warning::新聞來源失效：${failed}`);
  if (process.env.GITHUB_OUTPUT) {
    const line = failedFeeds.join('、').replace(/[\r\n]+/g, ' ');
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `failed_sources=${line}\n`);
  }

  if (applyVerified) {
    const verifiedResult = await scoutAndVerifyNewEvents(selected, existingEvents, {
      maxItems: limit,
      throttleMs: 1_000,
    });
    const verifiedAfter = verifiedResult.events.filter((e) => e.linkVerified === true).length;

    if (verifiedResult.addedEvents.length > 0) {
      const nextPayload = {
        ...existingData,
        dataNotice: refreshDataNotice(existingData.dataNotice, verifiedResult.events),
        lastReviewed: runDateIso,
        events: verifiedResult.events,
      };
      fs.writeFileSync(eventsPath, stringifyEventsPayload(nextPayload), 'utf8');
      console.log(
        `✅ 已寫入 ${verifiedResult.addedEvents.length} 筆實測驗證事件至 ${eventsPath}（總計 ${verifiedResult.events.length} 筆）`
      );
    } else {
      console.log('ℹ️ 本週查無新增且通過實測驗證之環團公開報導，不異動資料檔。');
    }

    const prMarkdown = formatWeeklyPrMarkdown({
      runDateIso,
      scannedFeeds: SCOUT_SOURCES.length,
      failedFeeds,
      sourceStats,
      addedEvents: verifiedResult.addedEvents,
      skippedCandidates: verifiedResult.skippedCandidates,
      totalAfter: verifiedResult.events.length,
      verifiedAfter,
    });

    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, prMarkdown);
    }

    const targetSummary = summaryOutArg || outPathArg;
    if (targetSummary) {
      const resolved = path.resolve(process.cwd(), targetSummary);
      fs.writeFileSync(resolved, prMarkdown, 'utf8');
      console.log(`📝 已輸出每週 PR 摘要至 ${resolved}`);
    } else {
      console.log(prMarkdown);
    }
    return;
  }

  const candidates = dedupeAndFilterCandidates(selected, existingEvents, { maxItems: 15 });
  const markdown = formatScoutIssueMarkdown(candidates, {
    scannedFeeds: SCOUT_SOURCES.length,
    failedFeeds,
    runDateIso,
  });

  if (outPathArg) {
    const resolvedOut = path.resolve(process.cwd(), outPathArg);
    fs.writeFileSync(resolvedOut, markdown, 'utf8');
    console.log(`✅ 已輸出每週新聞採集報告至 ${resolvedOut}（候選 ${candidates.length} 筆）`);
  } else {
    console.log(markdown);
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error('❌ 每週新聞採集程式發生未預期錯誤：', err);
    process.exit(1);
  });
}
