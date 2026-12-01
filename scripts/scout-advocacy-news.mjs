#!/usr/bin/env node
/**
 * 每週環團空污與護樹公開新聞自動採集工具（零第三方相依）
 *
 * 功能：
 * 1. 抓取 Google News 臺灣繁體中文 RSS（針對反空污、中火、興達、六輕、護樹聯盟等關鍵詞）
 *    與環境資訊中心（e-info.org.tw）公開 RSS。
 * 2. 與現有 public/data/events/advocacy_events.json 進行標題相似度與網址去重。
 * 3. 將尚未收錄之候選新聞整理為結構化 JSON 草案（預設 linkVerified: false，待人工審核後補登）
 *    並輸出 Markdown 報告供 GitHub Actions 自動建立或更新 Issue（絕不自動覆寫正式 JSON）。
 *
 * 使用方式：
 *   node scripts/scout-advocacy-news.mjs [--out scout-report.md] [--days 14]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCOUT_SEARCH_QUERIES = [
  '反空污 遊行',
  '環團 空污 記者會',
  '中火 環團',
  '興達電廠 環團',
  '台灣護樹團體聯盟 空污 OR 護樹',
  '六輕 空污 環團',
];

export const SCOUT_RSS_FEEDS = [
  ...SCOUT_SEARCH_QUERIES.map((query) => ({
    label: `Google News｜${query}`,
    query,
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`,
  })),
  {
    label: '環境資訊中心 RSS',
    query: 'e-info',
    url: 'https://e-info.org.tw/rss.xml',
  },
];

const RELEVANT_EINFO_KEYWORDS = [
  '空污',
  '空汙',
  '空品',
  'PM2.5',
  '中火',
  '興達',
  '六輕',
  '麥寮',
  '協和',
  '四接',
  '焚化爐',
  '護樹',
  '環團',
  '環評',
  '燃煤',
  '大林蒲',
];

const COUNTY_KEYWORDS = [
  '臺北市',
  '新北市',
  '基隆市',
  '桃園市',
  '新竹市',
  '新竹縣',
  '苗栗縣',
  '臺中市',
  '彰化縣',
  '南投縣',
  '雲林縣',
  '嘉義市',
  '嘉義縣',
  '臺南市',
  '高雄市',
  '屏東縣',
  '宜蘭縣',
  '花蓮縣',
  '臺東縣',
  '澎湖縣',
  '金門縣',
  '連江縣',
];

const KNOWN_NGO_NAMES = [
  '台灣護樹團體聯盟',
  '松菸護樹志工團',
  '台灣健康空氣行動聯盟',
  '南部反空污大聯盟',
  '爭好氣聯盟',
  '高雄健康空氣行動聯盟',
  '要健康婆婆媽媽團',
  '彰化縣醫療界聯盟',
  '主婦聯盟環境保護基金會台中分會',
  '主婦聯盟環境保護基金會',
  '地球公民基金會',
  '綠色公民行動聯盟',
  '台灣水資源保育聯盟',
  '彰化縣環境保護聯盟',
  '台灣環境保護聯盟',
  '看守台灣協會',
  '台灣蠻野心足生態協會',
  '環境權保障基金會',
  '雲林淺海養殖協會',
  '屏東環境保護聯盟',
  '台南社區大學環境行動小組',
  '守護外木山行動小組',
];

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

function toIsoDate(pubDateStr) {
  if (!pubDateStr) return new Date().toISOString().slice(0, 10);
  const dt = new Date(pubDateStr);
  if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
  return dt.toISOString().slice(0, 10);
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

    if (!title || !link || !link.startsWith('https://')) continue;

    // 環境資訊中心全站 RSS 僅保留空品、電廠、環評與護樹相關主題
    if (feedLabel.includes('環境資訊中心')) {
      const combined = `${title} ${description}`.replace(/汙/g, '污');
      const relevant = RELEVANT_EINFO_KEYWORDS.some((kw) =>
        combined.toLowerCase().includes(kw.toLowerCase())
      );
      if (!relevant) continue;
    }

    items.push({
      title,
      link,
      date: toIsoDate(pubDate),
      sourceName: source || '公開新聞媒體',
      description: description.slice(0, 160),
      feedLabel,
    });
  }
  return items;
}

function normalizeTitleForDedup(title) {
  return String(title || '')
    .replace(/\s*[-–—|｜]\s*[^-–—|｜]{2,20}$/, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/台/g, '臺')
    .replace(/汙/g, '污')
    .toLowerCase();
}

function inferCountyFromText(text) {
  const norm = String(text || '').replace(/台/g, '臺');
  for (const county of COUNTY_KEYWORDS) {
    const short = county.replace(/[市縣]$/, '');
    if (norm.includes(county) || norm.includes(short)) {
      return county;
    }
  }
  if (norm.includes('中火')) return '臺中市';
  if (norm.includes('興達') || norm.includes('大林蒲')) return '高雄市';
  if (norm.includes('六輕') || norm.includes('麥寮')) return '雲林縣';
  if (norm.includes('協和') || norm.includes('四接') || norm.includes('外木山')) return '基隆市';
  if (norm.includes('松菸')) return '臺北市';
  return '臺北市';
}

function inferGroupsFromText(text) {
  const matched = KNOWN_NGO_NAMES.filter((name) => String(text || '').includes(name));
  return matched.length > 0 ? matched : ['待人工確認參與環團'];
}

function inferEventTypeFromText(text) {
  if (/遊行|抗議|靜坐|集會|陳情/.test(text)) return 'protest';
  if (/環評|公聽會|初審|環差|說明會/.test(text)) return 'hearing';
  return 'press';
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

    const combined = `${item.title} ${item.description || ''}`;
    const county = inferCountyFromText(combined);
    const groups = inferGroupsFromText(combined);
    const eventType = inferEventTypeFromText(combined);
    const slug = `${item.date.replace(/-/g, '')}-${candidates.length + 1}`;

    candidates.push({
      rawTitle: item.title,
      feedLabel: item.feedLabel || '',
      draft: {
        id: `evt-draft-${slug}`,
        date: item.date,
        county,
        title: item.title.replace(/\s*[-–—|｜]\s*[^-–—|｜]{2,20}$/, '').trim(),
        eventType,
        groups,
        targets: ['central_gov'],
        isPreElection: false,
        summary: item.description || '待人工審核補充中性客觀摘要。',
        sourceName: item.sourceName,
        sourceUrl: item.link,
        linkVerified: false,
        verifyKeywords: [county.replace(/[市縣]$/, ''), '空污'],
      },
    });

    if (candidates.length >= maxItems) break;
  }

  return candidates;
}

/**
 * 產出供 GitHub Issue 審核用之臺灣正體中文 Markdown 報告。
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

async function runCli() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const outPath = outIdx >= 0 && args[outIdx + 1] ? path.resolve(process.cwd(), args[outIdx + 1]) : null;
  const eventsPath = path.resolve(process.cwd(), 'public/data/events/advocacy_events.json');

  const existingData = JSON.parse(fs.readFileSync(eventsPath, 'utf8'));
  const existingEvents = Array.isArray(existingData?.events) ? existingData.events : [];

  const allItems = [];
  const failedFeeds = [];

  for (const feed of SCOUT_RSS_FEEDS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(feed.url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Chronicle-TW-WeeklyScout/1.0 (+https://github.com/mosil/Chronicle-TW)',
          Accept: 'application/rss+xml, application/xml, text/xml',
        },
      });
      if (!res.ok) {
        failedFeeds.push(`${feed.label} (HTTP ${res.status})`);
        continue;
      }
      const xml = await res.text();
      const parsed = parseRssItems(xml, feed.label);
      allItems.push(...parsed);
    } catch (err) {
      failedFeeds.push(`${feed.label} (${err instanceof Error ? err.message : '抓取失敗'})`);
    } finally {
      clearTimeout(timer);
    }
  }

  const candidates = dedupeAndFilterCandidates(allItems, existingEvents, { maxItems: 15 });
  const runDateIso = new Date().toISOString().slice(0, 10);
  const markdown = formatScoutIssueMarkdown(candidates, {
    scannedFeeds: SCOUT_RSS_FEEDS.length,
    failedFeeds,
    runDateIso,
  });

  if (outPath) {
    fs.writeFileSync(outPath, markdown, 'utf8');
    console.log(`✅ 已輸出每週新聞採集報告至 ${outPath}（候選 ${candidates.length} 筆）`);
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
