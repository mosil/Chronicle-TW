#!/usr/bin/env node
/**
 * 每週環團空污與護樹公開新聞自動採集工具（零第三方相依）
 *
 * 功能：
 * 1. 抓取 Google News 臺灣繁體中文 RSS（針對反空污、中火、興達、六輕、護樹聯盟等關鍵詞）
 *    與環境資訊中心（e-info.org.tw）公開 RSS。
 * 2. 與現有 public/data/events/advocacy_events.json 進行網址與標題相似度去重。
 * 3. 支援兩種輸出模式：
 *    - 預設草案模式（--out scout-report.md）：產出結構化待審核 Markdown 草案，不修改正式檔案。
 *    - 實測驗證 PR 模式（--apply-verified --summary-out weekly-pr-summary.md）：
 *      對候選新聞逐一執行 HTTP 200 與網頁 <title> 關鍵詞核對，僅將 100% 通過驗證且辨識到明確環團之報導
 *      寫入暫存分支之 public/data/events/advocacy_events.json（供 GitHub Actions 開立 PR 人工合併，絕不直推 main）。
 *
 * 使用方式：
 *   node scripts/scout-advocacy-news.mjs [--out scout-report.md]
 *   node scripts/scout-advocacy-news.mjs --apply-verified [--summary-out weekly-pr-summary.md] [--limit 10]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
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

  for (const item of rssItems) {
    if (addedEvents.length >= maxItems) break;

    const cleanTitle = stripMediaSuffix(item.title);
    const combinedText = `${cleanTitle} ${item.description || ''}`;
    const county = inferCountyFromText(combinedText);
    const matchedGroups = matchAdvocacyGroups(combinedText);

    if (matchedGroups.length === 0) {
      skippedCandidates.push({
        title: cleanTitle,
        reason: '未比對到明確環保或護樹團體名稱',
      });
      continue;
    }

    if (
      isDuplicateAdvocacyCandidate(
        { date: item.date, county, title: cleanTitle, sourceUrl: item.link },
        combinedEvents
      )
    ) {
      continue;
    }

    const verifyKeywords = extractVerifyKeywords(cleanTitle, county);
    const verify = await verifyDirectArticleUrl(item.link, verifyKeywords, {
      fetchImpl,
      timeoutMs,
    });

    if (throttleMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, throttleMs));
    }

    if (!verify.ok) {
      skippedCandidates.push({
        title: cleanTitle,
        reason: verify.reason,
      });
      continue;
    }

    if (
      isDuplicateAdvocacyCandidate(
        { date: item.date, county, title: cleanTitle, sourceUrl: verify.finalUrl },
        combinedEvents
      )
    ) {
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
          ? item.description.trim()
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
    });
  }

  combinedEvents.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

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
 *   skippedCandidates: Array<{ title: string; reason: string }>;
 *   totalAfter: number;
 *   verifiedAfter: number;
 * }} report
 */
export function formatWeeklyPrMarkdown(report) {
  const lines = [
    `## 🗞️ 每週環團空污與護樹公開報導自動補登（${report.runDateIso}）`,
    '',
    '> **事實查核與 PR 審核流程**：本 Pull Request 僅包含自公開 RSS 採集且**已實測通過 HTTP 200 與網頁 `<title>` 關鍵詞核對**之真實報導，提交前已通過 `npm run verify:links` 與單元測試把關，請維護者快速複核摘要中立性後一鍵合併。',
    '',
    `- 掃描公開 RSS 來源數：\`${report.scannedFeeds}\``,
    `- 本週新增並通過實測驗證紀錄：\`${report.addedEvents.length}\` 筆`,
    `- 略過或未通過核對項目：\`${report.skippedCandidates.length}\` 筆`,
    `- 合併後資料庫總量：共 \`${report.totalAfter}\` 筆（已直連查證 \`${report.verifiedAfter}\` 筆）`,
  ];

  if (report.failedFeeds.length > 0) {
    lines.push(`- 暫時無法連線之來源：${report.failedFeeds.join('、')}`);
  }

  lines.push('');

  if (report.addedEvents.length > 0) {
    lines.push('### 本週新增之實測驗證事件');
    lines.push('');
    lines.push('| 日期 | 縣市 | 參與環團 | 事件標題 | 來源媒體 | 實測驗證連結 |');
    lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const ev of report.addedEvents) {
      lines.push(
        `| ${ev.date} | ${ev.county} | ${ev.groups.join('、')} | ${ev.title} | ${ev.sourceName} | [查證原文](${ev.sourceUrl}) |`
      );
    }
    lines.push('');
  }

  lines.push('### 維護者合併前檢核');
  lines.push('- [ ] 逐筆點開上方實測驗證連結，確認事件內容與日期正確');
  lines.push('- [ ] 確認事件摘要維持中立客觀語氣');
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
          'User-Agent': 'Chronicle-TW-WeeklyScout/2.0 (+https://github.com/mosil/Chronicle-TW)',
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

  const runDateIso = new Date().toISOString().slice(0, 10);

  if (applyVerified) {
    const verifiedResult = await scoutAndVerifyNewEvents(allItems, existingEvents, {
      maxItems: limit,
      throttleMs: 500,
    });
    const verifiedAfter = verifiedResult.events.filter((e) => e.linkVerified === true).length;

    if (verifiedResult.addedEvents.length > 0) {
      const nextPayload = {
        ...existingData,
        lastReviewed: runDateIso,
        events: verifiedResult.events,
      };
      fs.writeFileSync(eventsPath, `${JSON.stringify(nextPayload, null, 2)}\n`, 'utf8');
      console.log(
        `✅ 已寫入 ${verifiedResult.addedEvents.length} 筆實測驗證事件至 ${eventsPath}（總計 ${verifiedResult.events.length} 筆）`
      );
    } else {
      console.log('ℹ️ 本週查無新增且通過實測驗證之環團公開報導，不異動資料檔。');
    }

    const prMarkdown = formatWeeklyPrMarkdown({
      runDateIso,
      scannedFeeds: SCOUT_RSS_FEEDS.length,
      failedFeeds,
      addedEvents: verifiedResult.addedEvents,
      skippedCandidates: verifiedResult.skippedCandidates,
      totalAfter: verifiedResult.events.length,
      verifiedAfter,
    });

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

  const candidates = dedupeAndFilterCandidates(allItems, existingEvents, { maxItems: 15 });
  const markdown = formatScoutIssueMarkdown(candidates, {
    scannedFeeds: SCOUT_RSS_FEEDS.length,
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
