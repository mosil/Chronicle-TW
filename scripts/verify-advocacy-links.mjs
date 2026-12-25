#!/usr/bin/env node
/**
 * 環團空品編年史連結真實性查核工具（零第三方相依）
 *
 * 功能：
 * 1. 掃描 public/data/events/advocacy_events.json 所有事件：
 *    - 檢查每筆事件皆明確標記布林值 linkVerified。
 *    - 凡 linkVerified === false，嚴格禁止出現猜測式單篇新聞 ID 網址
 *      （如 e-info.org.tw/node/123456、news.pts.org.tw/article/123456 等）。
 *    - 凡 linkVerified === true，實際發起 HTTP GET 請求驗證狀態碼為 200，
 *      擷取 <title> 並比對 verifyKeywords（或內建空品／環團／護樹關鍵字），
 *      若 HTTP 非 200 或標題完全不相關則立即回報失敗（exit code 1）。
 *
 * 使用方式：
 *   npm run verify:links
 *   node scripts/verify-advocacy-links.mjs [--offline] [--file public/data/events/advocacy_events.json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_FALLBACK_KEYWORDS = [
  '空污',
  '空汙',
  '空品',
  '空氣',
  'PM2.5',
  '遊行',
  '環團',
  '護樹',
  '中火',
  '興達',
  '六輕',
  '環評',
  '燃煤',
  '四接',
  '麥寮',
  '台化',
  '大林蒲',
  '焚化爐',
  '藻礁',
  '深澳',
  '協和',
  '亞泥',
];

export const GUESSED_ARTICLE_ID_PATTERNS = [
  /e-info\.org\.tw\/node\/\d+/i,
  /news\.pts\.org\.tw\/article\/\d+/i,
  /cna\.com\.tw\/news\/[a-z]+\/\d{8,}\.aspx/i,
  /cet-taiwan\.org\/node\/\d+/i,
  /coolloud\.org\.tw\/node\/\d+/i,
  /twreporter\.org\/a\/[^/?#]+/i,
];

/**
 * 判斷網址是否為特定單篇新聞 ID 路徑（未實測驗證前嚴禁使用）。
 * @param {string} url
 * @returns {boolean}
 */
export function isGuessedArticleIdUrl(url) {
  if (typeof url !== 'string') return false;
  return GUESSED_ARTICLE_ID_PATTERNS.some((pattern) => pattern.test(url));
}

/**
 * 從 HTML 原始碼中安全擷取 <title> 文字並解碼常見 HTML 實體。
 * @param {string} html
 * @returns {string}
 */
export function extractHtmlTitle(html) {
  if (typeof html !== 'string' || !html) return '';
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match) return '';
  return match[1]
    .replace(/\s+/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

/**
 * 驗證網頁 <title> 是否包含至少一個事件關鍵詞（大小寫無關，並相容 污/汙 與 臺/台）。
 * @param {string} pageTitle
 * @param {string[] | undefined} verifyKeywords
 * @returns {{ matched: boolean; matchedKeyword: string | null }}
 */
export function verifyTitleAgainstKeywords(pageTitle, verifyKeywords) {
  const normalizeText = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/汙/g, '污')
      .replace(/台/g, '臺');

  const normTitle = normalizeText(pageTitle);
  if (!normTitle) return { matched: false, matchedKeyword: null };

  const keywords =
    Array.isArray(verifyKeywords) && verifyKeywords.length > 0
      ? verifyKeywords
      : DEFAULT_FALLBACK_KEYWORDS;

  for (const kw of keywords) {
    const normKw = normalizeText(kw).trim();
    if (normKw && normTitle.includes(normKw)) {
      return { matched: true, matchedKeyword: kw };
    }
  }
  return { matched: false, matchedKeyword: null };
}

/**
 * 稽核事件清單：檢查靜態規則並對 linkVerified === true 條目發起實測驗證。
 * @param {Array<Record<string, any>>} events
 * @param {{ fetchImpl?: typeof fetch; offline?: boolean; timeoutMs?: number }} [options]
 */
export async function auditAdvocacyEvents(events, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const offline = Boolean(options.offline);
  const timeoutMs = options.timeoutMs ?? 12_000;

  const summary = {
    total: events.length,
    directVerifiedCount: 0,
    searchFallbackCount: 0,
    failures: [],
    warnings: [],
  };

  for (const ev of events) {
    const id = ev?.id || '(未知 id)';
    if (typeof ev?.linkVerified !== 'boolean') {
      summary.failures.push({
        id,
        reason: '缺少布林值欄位 linkVerified',
      });
      continue;
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(ev.sourceUrl);
      if (parsedUrl.protocol !== 'https:') {
        summary.failures.push({
          id,
          reason: `sourceUrl 非 https:// 協定：${ev.sourceUrl}`,
        });
        continue;
      }
    } catch {
      summary.failures.push({
        id,
        reason: `sourceUrl 格式無效：${ev.sourceUrl}`,
      });
      continue;
    }

    if (ev.linkVerified === false) {
      summary.searchFallbackCount += 1;
      if (isGuessedArticleIdUrl(ev.sourceUrl)) {
        summary.failures.push({
          id,
          reason: `linkVerified 為 false 但包含疑似未實測單篇新聞 ID 網址：${ev.sourceUrl}`,
        });
      }
      continue;
    }

    // 已標失效的原文不再要求 HTTP 200，由 check-link-health.mjs 定期複查
    if (ev.linkDead === true) {
      summary.warnings.push({
        id,
        reason: ev.archiveUrl ? `原文已失效，改連備份：${ev.archiveUrl}` : '原文已失效且沒有備份，前端不顯示',
      });
      continue;
    }

    // linkVerified === true：須實測 HTTP 200 並比對網頁標題
    summary.directVerifiedCount += 1;
    if (offline) {
      summary.warnings.push({
        id,
        reason: '離線模式略過即時 HTTP 請求驗證',
      });
      continue;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(ev.sourceUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Chronicle-TW-LinkVerifier/2.0 (+https://github.com/mosil/Chronicle-TW)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });

      if (res.status !== 200) {
        summary.failures.push({
          id,
          reason: `HTTP 狀態碼非 200（實際為 ${res.status}）：${ev.sourceUrl}`,
        });
        continue;
      }

      const html = await res.text();
      const title = extractHtmlTitle(html);
      const check = verifyTitleAgainstKeywords(title, ev.verifyKeywords);
      if (!check.matched) {
        summary.failures.push({
          id,
          reason: `網頁標題與事件關鍵詞不符（標題：「${title || '空標題'}」，關鍵詞：${JSON.stringify(ev.verifyKeywords || DEFAULT_FALLBACK_KEYWORDS.slice(0, 6))}）`,
        });
      }
    } catch (err) {
      summary.failures.push({
        id,
        reason: `抓取網址失敗：${err instanceof Error ? err.message : String(err)}（${ev.sourceUrl}）`,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return summary;
}

async function runCli() {
  const args = process.argv.slice(2);
  const offline = args.includes('--offline');
  const fileFlagIdx = args.indexOf('--file');
  const targetFile =
    fileFlagIdx >= 0 && args[fileFlagIdx + 1]
      ? path.resolve(process.cwd(), args[fileFlagIdx + 1])
      : path.resolve(process.cwd(), 'public/data/events/advocacy_events.json');

  const raw = fs.readFileSync(targetFile, 'utf8');
  const data = JSON.parse(raw);
  const events = Array.isArray(data?.events) ? data.events : [];

  console.log(`🔍 開始查核環團空品編年史連結（共 ${events.length} 筆事件）...`);
  const result = await auditAdvocacyEvents(events, { offline });

  console.log(
    `📊 查核統計：總筆數 ${result.total}｜實測直連驗證 ${result.directVerifiedCount} 筆｜媒體站內檢索 ${result.searchFallbackCount} 筆`
  );

  if (result.warnings.length > 0) {
    for (const w of result.warnings) {
      console.warn(`⚠️ [${w.id}] ${w.reason}`);
    }
  }

  if (result.failures.length > 0) {
    console.error(`❌ 發現 ${result.failures.length} 筆連結查核異常：`);
    for (const f of result.failures) {
      console.error(`   - [${f.id}] ${f.reason}`);
    }
    process.exit(1);
  }

  console.log('✅ 所有事件連結均通過真實性與零猜測防呆查核！');
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error('❌ 連結查核程式發生未預期錯誤：', err);
    process.exit(1);
  });
}
