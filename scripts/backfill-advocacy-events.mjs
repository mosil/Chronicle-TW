#!/usr/bin/env node
/**
 * 環團空污與護樹事件編年史：全雲端歷史回補與現有連結直連升級工具（零第三方相依）
 *
 * 雙模式運作（嚴禁憑空猜測任何新聞文章編號 ID，僅接受實測通過 HTTP 200 與網頁標題驗證之真實網址）：
 *
 * 模式一（--mode=upgrade）：
 *   掃描 public/data/events/advocacy_events.json 中所有 linkVerified === false 之事件，
 *   透過 Google News 繁體中文臺灣版 RSS 查詢事件日期前後之真實新聞報導，
 *   逐一實測 HTTP 200 與網頁 <title> 關鍵字核對；僅 100% 通過時才升級為 linkVerified: true。
 *
 * 模式二（--mode=backfill --year=YYYY）：
 *   依指定年份透過 Google News 臺灣繁體中文 RSS（含 after:/before: 與 site:e-info.org.tw）
 *   回補該年度公開報導，自動去重、以「臺」字正規化縣市、比對 22 個環團／護樹團體名單、
 *   推論訴求對象與精準選前 90 天標記，且僅寫入實測通過 HTTP 200 與標題核對之真實紀錄。
 *
 * 使用方式：
 *   node scripts/backfill-advocacy-events.mjs --mode=upgrade [--limit=15] [--summary-out=backfill-pr-summary.md]
 *   node scripts/backfill-advocacy-events.mjs --mode=backfill --year=2024 [--limit=15] [--summary-out=backfill-pr-summary.md]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractHtmlTitle,
  isGuessedArticleIdUrl,
  verifyTitleAgainstKeywords,
} from './verify-advocacy-links.mjs';
import { parseRssItems } from './scout-advocacy-news.mjs';

export const TAIWAN_ELECTION_DATES = [
  { date: '2016-01-16', label: '2016 總統及立委選舉' },
  { date: '2018-11-24', label: '2018 九合一地方選舉' },
  { date: '2020-01-11', label: '2020 總統及立委選舉' },
  { date: '2022-11-26', label: '2022 九合一地方選舉' },
  { date: '2024-01-13', label: '2024 總統及立委選舉' },
  { date: '2026-11-28', label: '2026 九合一地方選舉' },
];

export const CANONICAL_COUNTIES = [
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

export const NGO_MATCH_RULES = [
  { name: '台灣護樹團體聯盟', aliases: ['台灣護樹團體聯盟', '臺灣護樹團體聯盟', '護樹聯盟', '護樹團體聯盟'] },
  { name: '松菸護樹志工團', aliases: ['松菸護樹志工團', '松菸護樹'] },
  { name: '台灣健康空氣行動聯盟', aliases: ['台灣健康空氣行動聯盟', '臺灣健康空氣行動聯盟', '台健空盟', '健康空氣行動聯盟'] },
  { name: '南部反空污大聯盟', aliases: ['南部反空污大聯盟', '南部反空汙大聯盟', '南部反空污', '南部反空汙'] },
  { name: '爭好氣聯盟', aliases: ['爭好氣聯盟', '爭好氣'] },
  { name: '高雄健康空氣行動聯盟', aliases: ['高雄健康空氣行動聯盟', '高健空盟'] },
  { name: '要健康婆婆媽媽團', aliases: ['要健康婆婆媽媽團', '要健康婆婆媽媽'] },
  { name: '彰化縣醫療界聯盟', aliases: ['彰化縣醫療界聯盟', '彰化醫界聯盟'] },
  { name: '主婦聯盟環境保護基金會台中分會', aliases: ['主婦聯盟環境保護基金會台中分會', '主婦聯盟台中分會', '主婦聯盟臺中分會'] },
  { name: '主婦聯盟環境保護基金會', aliases: ['主婦聯盟環境保護基金會', '主婦聯盟'] },
  { name: '地球公民基金會', aliases: ['地球公民基金會', '地球公民'] },
  { name: '綠色公民行動聯盟', aliases: ['綠色公民行動聯盟', '綠盟'] },
  { name: '台灣水資源保育聯盟', aliases: ['台灣水資源保育聯盟', '臺灣水資源保育聯盟', '水資源保育聯盟'] },
  { name: '彰化縣環境保護聯盟', aliases: ['彰化縣環境保護聯盟', '彰化環盟'] },
  { name: '台灣環境保護聯盟', aliases: ['台灣環境保護聯盟', '臺灣環境保護聯盟'] },
  { name: '看守台灣協會', aliases: ['看守台灣協會', '看守臺灣協會'] },
  { name: '台灣蠻野心足生態協會', aliases: ['台灣蠻野心足生態協會', '蠻野心足生態協會', '蠻野心足'] },
  { name: '環境權保障基金會', aliases: ['環境權保障基金會', '環權會'] },
  { name: '雲林淺海養殖協會', aliases: ['雲林淺海養殖協會'] },
  { name: '屏東環境保護聯盟', aliases: ['屏東環境保護聯盟', '屏東環盟'] },
  { name: '台南社區大學環境行動小組', aliases: ['台南社區大學環境行動小組', '臺南社區大學環境行動小組', '台南社大'] },
  { name: '守護外木山行動小組', aliases: ['守護外木山行動小組', '守護外木山'] },
];

const BACKFILL_TOPIC_QUERIES = [
  '反空污 遊行 環團',
  '空污 記者會 環團',
  '中火 環團 空污',
  '興達電廠 OR 大林蒲 環團 空污',
  '六輕 OR 麥寮 環團 空污',
  '台灣護樹團體聯盟 OR 松菸護樹 護樹',
  '協和四接 OR 深澳電廠 OR 藻礁 環團 環評',
  'site:e-info.org.tw 空污 OR 護樹 OR 中火 OR 興達',
];

const CORE_AIR_OR_TREE_KEYWORDS = [
  '空污',
  '空汙',
  '空品',
  '空氣',
  'PM2.5',
  '反空污',
  '護樹',
  '中火',
  '興達',
  '六輕',
  '麥寮',
  '大林蒲',
  '協和',
  '四接',
  '深澳',
  '焚化爐',
  '燃煤',
  '生煤',
  '環評',
  '藻礁',
  '亞泥',
  '環團',
  '遊行',
];

function sleep(ms) {
  if (!ms || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseIsoUtcMs(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!match) return Number.NaN;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return Number.NaN;
  }
  return dt.getTime();
}

function shiftIsoDate(dateStr, offsetDays) {
  const ms = parseIsoUtcMs(dateStr);
  if (Number.isNaN(ms)) return dateStr;
  return new Date(ms + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

/**
 * 判斷指定日期（YYYY-MM-DD）是否落在最近一次臺灣大型選舉投票日前 90 天內（含投票日當日）。
 * @param {string} dateStr
 * @returns {boolean}
 */
export function isWithin90DaysBeforeElection(dateStr) {
  const eventMs = parseIsoUtcMs(dateStr);
  if (Number.isNaN(eventMs)) return false;
  const DAY_MS = 86_400_000;
  for (const el of TAIWAN_ELECTION_DATES) {
    const elMs = parseIsoUtcMs(el.date);
    if (elMs >= eventMs) {
      const days = Math.round((elMs - eventMs) / DAY_MS);
      return days >= 0 && days <= 90;
    }
  }
  return false;
}

/**
 * 將縣市名稱統一以「臺」字正規化。
 * @param {string} name
 * @returns {string}
 */
export function normalizeCounty(name) {
  return String(name || '').trim().replace(/^台/, '臺');
}

/**
 * 從文字中辨識縣市；沒有任何線索時回傳 null，供呼叫端標示「待人工確認」。
 * @param {string} text
 * @returns {string | null}
 */
export function detectCountyFromText(text) {
  const norm = String(text || '').replace(/台/g, '臺');
  for (const county of CANONICAL_COUNTIES) {
    const short = county.replace(/[市縣]$/, '');
    if (norm.includes(county) || norm.includes(short)) {
      return county;
    }
  }
  if (norm.includes('中火') || norm.includes('大肚') || norm.includes('龍井')) return '臺中市';
  if (norm.includes('興達') || norm.includes('大林蒲') || norm.includes('小港') || norm.includes('林園')) {
    return '高雄市';
  }
  if (norm.includes('六輕') || norm.includes('麥寮') || norm.includes('斗六')) return '雲林縣';
  if (norm.includes('協和') || norm.includes('四接') || norm.includes('外木山')) return '基隆市';
  if (norm.includes('深澳') || norm.includes('林口電廠')) return '新北市';
  if (norm.includes('藻礁') || norm.includes('觀塘') || norm.includes('大潭')) return '桃園市';
  if (norm.includes('松菸') || norm.includes('大巨蛋')) return '臺北市';
  if (norm.includes('亞泥') || norm.includes('和平電廠')) return '花蓮縣';
  if (norm.includes('台化') || norm.includes('臺化')) return '彰化縣';
  return null;
}

/**
 * 從新聞標題與內文推論正規化（臺字開頭）縣市名稱；查無線索時預設臺北市。
 * @param {string} text
 * @returns {string}
 */
export function inferCountyFromText(text) {
  return detectCountyFromText(text) ?? '臺北市';
}

/**
 * 比對新聞文本中出現之臺灣環保與護樹團體名單（含簡稱與別名）。
 * @param {string} text
 * @returns {string[]}
 */
export function matchAdvocacyGroups(text) {
  const source = String(text || '');
  const matched = [];
  for (const rule of NGO_MATCH_RULES) {
    if (rule.aliases.some((alias) => source.includes(alias))) {
      if (!matched.includes(rule.name)) {
        matched.push(rule.name);
      }
    }
  }
  // 若同時比對到主婦聯盟台中分會與總會，若文中未獨立提總會則保留分會避免重複膨脹
  if (
    matched.includes('主婦聯盟環境保護基金會台中分會') &&
    matched.includes('主婦聯盟環境保護基金會') &&
    !source.includes('主婦聯盟環境保護基金會台北') &&
    !source.includes('主婦聯盟總會')
  ) {
    return matched.filter((g) => g !== '主婦聯盟環境保護基金會');
  }
  return matched;
}

/**
 * 依據標題與摘要推論訴求對象 targets（至少回傳一個合法值）。
 * @param {string} text
 * @returns {Array<'local_gov' | 'central_gov' | 'facility' | 'candidates'>}
 */
export function inferTargetsFromText(text) {
  const t = String(text || '');
  const targets = [];
  if (/市府|縣府|市長|縣長|議會|自治條例|地方政府|都審|移樹/.test(t)) {
    targets.push('local_gov');
  }
  if (/環境部|環保署|經濟部|行政院|立法院|中央|環評|部會|能源署/.test(t)) {
    targets.push('central_gov');
  }
  if (/台電|中火|興達|六輕|台塑|中油|中鋼|大林|林口|麥寮|協和|四接|焚化爐|亞泥|大巨蛋|台化/.test(t)) {
    targets.push('facility');
  }
  if (/候選人|總統大選|市長選戰|政見|選前|藍綠白/.test(t)) {
    targets.push('candidates');
  }
  return targets.length > 0 ? targets : ['central_gov'];
}

/**
 * 推論事件類型（protest / hearing / press）。
 * @param {string} text
 * @returns {'protest' | 'press' | 'hearing'}
 */
export function inferEventTypeFromText(text) {
  const t = String(text || '');
  if (/遊行|抗議|靜坐|集會|陳情|抗爭|怒吼|場外行動/.test(t)) return 'protest';
  if (/環評|公聽會|初審|環差|審查會|說明會/.test(t)) return 'hearing';
  return 'press';
}

export function stripMediaSuffix(title) {
  return String(title || '')
    .replace(/\s*[-–—|｜]\s*[^-–—|｜]{2,26}$/, '')
    .trim();
}

export function normalizeTitleForDedup(title) {
  return stripMediaSuffix(title)
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/台/g, '臺')
    .replace(/汙/g, '污')
    .toLowerCase();
}

function buildCharBigrams(normStr) {
  const set = new Set();
  for (let i = 0; i < normStr.length - 1; i += 1) {
    set.add(normStr.slice(i, i + 2));
  }
  return set;
}

function computeTitleSimilarity(a, b) {
  const na = normalizeTitleForDedup(a);
  const nb = normalizeTitleForDedup(b);
  if (!na || !nb) return 0;
  if (na === nb || na.includes(nb) || nb.includes(na)) return 1;
  const ba = buildCharBigrams(na);
  const bb = buildCharBigrams(nb);
  if (ba.size === 0 || bb.size === 0) return 0;
  let inter = 0;
  for (const gram of ba) {
    if (bb.has(gram)) inter += 1;
  }
  return inter / Math.min(ba.size, bb.size);
}

/**
 * 判斷候選新聞是否與現有事件清單重複（網址相同、標題正規化相同，或同縣市相近日期高相似度標題）。
 * @param {{ date: string; county: string; title: string; sourceUrl: string }} candidate
 * @param {Array<{ date: string; county: string; title: string; sourceUrl: string }>} existingEvents
 * @returns {boolean}
 */
export function isDuplicateAdvocacyCandidate(candidate, existingEvents) {
  const candUrl = String(candidate.sourceUrl || '').trim();
  const candNorm = normalizeTitleForDedup(candidate.title);
  const candCounty = normalizeCounty(candidate.county);
  const candMs = parseIsoUtcMs(candidate.date);

  for (const ev of existingEvents) {
    if (candUrl && ev.sourceUrl === candUrl) return true;
    const evNorm = normalizeTitleForDedup(ev.title);
    if (candNorm && evNorm && candNorm === evNorm) return true;

    const evMs = parseIsoUtcMs(ev.date);
    const sameCounty = normalizeCounty(ev.county) === candCounty;
    const withinWindow =
      !Number.isNaN(candMs) &&
      !Number.isNaN(evMs) &&
      Math.abs(candMs - evMs) <= 7 * 86_400_000;

    if (sameCounty && withinWindow && computeTitleSimilarity(candidate.title, ev.title) >= 0.45) {
      return true;
    }
  }
  return false;
}

/**
 * 從事件標題與主題擷取至少 2 組可供 <title> 驗證的精準關鍵詞。
 * @param {string} title
 * @param {string} county
 * @returns {string[]}
 */
export function extractVerifyKeywords(title, county) {
  const cleanTitle = stripMediaSuffix(title);
  const norm = cleanTitle.replace(/汙/g, '污').replace(/台/g, '臺');
  const keywords = [];

  for (const kw of CORE_AIR_OR_TREE_KEYWORDS) {
    const normKw = kw.replace(/汙/g, '污').replace(/台/g, '臺');
    if (norm.toLowerCase().includes(normKw.toLowerCase()) && !keywords.includes(kw)) {
      keywords.push(kw);
    }
    if (keywords.length >= 3) break;
  }

  const shortCounty = normalizeCounty(county).replace(/[市縣]$/, '');
  if (shortCounty && norm.includes(shortCounty) && !keywords.includes(shortCounty)) {
    keywords.push(shortCounty);
  }

  if (keywords.length < 2) {
    const fallbackToken = cleanTitle.slice(0, 6).trim();
    if (fallbackToken && !keywords.includes(fallbackToken)) {
      keywords.push(fallbackToken);
    }
  }
  if (keywords.length < 2) {
    keywords.push('空污');
  }
  return keywords.slice(0, 4);
}

/**
 * 嚴格實測單篇新聞網址：必須為 https://、實際 HTTP 狀態碼 200，
 * 且網頁 <title> 命中 verifyKeywords（且不得停留在無實質標題的 Google News 跳轉殼頁）。
 * @param {string} url
 * @param {string[] | undefined} verifyKeywords
 * @param {{ fetchImpl?: typeof fetch; timeoutMs?: number }} [options]
 */
export async function verifyDirectArticleUrl(url, verifyKeywords, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 12_000;

  let parsed;
  try {
    parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return { ok: false, reason: '非 https:// 協定', finalUrl: url, pageTitle: '' };
    }
  } catch {
    return { ok: false, reason: '網址格式無效', finalUrl: url, pageTitle: '' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Chronicle-TW-BackfillVerifier/1.0 (+https://github.com/mosil/Chronicle-TW)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    const finalUrl = res.url && res.url.startsWith('https://') ? res.url : url;

    if (res.status !== 200) {
      return {
        ok: false,
        reason: `HTTP 狀態碼非 200（實際為 ${res.status}）`,
        finalUrl,
        pageTitle: '',
      };
    }

    const html = await res.text();
    const pageTitle = extractHtmlTitle(html);
    if (!pageTitle || /^google\s*news$/i.test(pageTitle.trim())) {
      return {
        ok: false,
        reason: '無法取得有效新聞網頁標題（或為跳轉殼頁）',
        finalUrl,
        pageTitle,
      };
    }

    const check = verifyTitleAgainstKeywords(pageTitle, verifyKeywords);
    if (!check.matched) {
      return {
        ok: false,
        reason: `網頁標題與事件關鍵詞不符（標題：「${pageTitle}」）`,
        finalUrl,
        pageTitle,
      };
    }

    // 若最終落地頁仍指向 Google Search 檢索頁，不可升級為單篇直連
    try {
      const finalHost = new URL(finalUrl).hostname.toLowerCase();
      if (finalHost === 'www.google.com' || finalHost === 'google.com' || finalHost === 'news.google.com') {
        return {
          ok: false,
          reason: '落地頁仍為 Google 跳轉或檢索網址，非媒體原始單篇新聞頁',
          finalUrl,
          pageTitle,
        };
      }
    } catch {
      return { ok: false, reason: '落地網址格式無效', finalUrl, pageTitle };
    }

    return {
      ok: true,
      reason: `通過 HTTP 200 與標題關鍵詞「${check.matchedKeyword}」核對`,
      finalUrl,
      pageTitle,
      matchedKeyword: check.matchedKeyword,
      html,
    };
  } catch (err) {
    return {
      ok: false,
      reason: `抓取網址失敗：${err instanceof Error ? err.message : String(err)}`,
      finalUrl: url,
      pageTitle: '',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function buildGoogleNewsRssUrl(query) {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;
}

async function fetchRssXml(url, fetchImpl, timeoutMs = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Chronicle-TW-Backfill/1.0 (+https://github.com/mosil/Chronicle-TW)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });
    if (!res.ok) return { ok: false, status: res.status, xml: '' };
    const xml = await res.text();
    return { ok: true, status: res.status, xml };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      xml: '',
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 模式一（upgrade）：掃描所有 linkVerified: false 的事件，透過 Google News 臺灣繁體中文 RSS
 * 查詢日期前後真實單篇報導，嚴格通過 HTTP 200 ＋ <title> 關鍵詞核對後才升級為 linkVerified: true。
 * 失敗時完整保留原檢索連結與 linkVerified: false。
 *
 * @param {Array<Record<string, any>>} events
 * @param {{ fetchImpl?: typeof fetch; limit?: number; throttleMs?: number; timeoutMs?: number }} [options]
 */
export async function upgradeUnverifiedEvents(events, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const limit = Number.isFinite(options.limit) && options.limit > 0 ? options.limit : 15;
  const throttleMs = options.throttleMs ?? 650;
  const timeoutMs = options.timeoutMs ?? 12_000;

  const updatedEvents = events.map((ev) => ({ ...ev }));
  const upgraded = [];
  const skipped = [];

  let processedCount = 0;

  for (let idx = 0; idx < updatedEvents.length; idx += 1) {
    const ev = updatedEvents[idx];
    if (ev.linkVerified === true) continue;
    if (processedCount >= limit) break;
    processedCount += 1;

    const afterDate = shiftIsoDate(ev.date, -10);
    const beforeDate = shiftIsoDate(ev.date, 14);
    const keywords =
      Array.isArray(ev.verifyKeywords) && ev.verifyKeywords.length > 0
        ? ev.verifyKeywords.slice(0, 3).join(' ')
        : stripMediaSuffix(ev.title).slice(0, 16);
    const query = `${ev.county} ${keywords} after:${afterDate} before:${beforeDate}`;
    const rssUrl = buildGoogleNewsRssUrl(query);

    const rssRes = await fetchRssXml(rssUrl, fetchImpl, timeoutMs);
    await sleep(throttleMs);

    if (!rssRes.ok) {
      skipped.push({
        id: ev.id,
        title: ev.title,
        reason: `RSS 查詢失敗（HTTP ${rssRes.status || '網路逾時'}）`,
      });
      continue;
    }

    const items = parseRssItems(rssRes.xml, `Google News｜${ev.id}`).slice(0, 5);
    if (items.length === 0) {
      skipped.push({
        id: ev.id,
        title: ev.title,
        reason: '查無日期區間內相符之公開新聞項目',
      });
      continue;
    }

    let matchedUpgrade = null;
    let lastReason = '候選連結未通過標題核對';

    for (const item of items) {
      const check = await verifyDirectArticleUrl(item.link, ev.verifyKeywords, {
        fetchImpl,
        timeoutMs,
      });
      await sleep(Math.min(throttleMs, 400));

      if (check.ok) {
        matchedUpgrade = {
          finalUrl: check.finalUrl,
          pageTitle: check.pageTitle,
          sourceName: item.sourceName && !item.sourceName.startsWith('Google News')
            ? item.sourceName
            : ev.sourceName.replace(/檢索$/, '').trim() || '公開新聞媒體',
          matchedKeyword: check.matchedKeyword,
        };
        break;
      }
      lastReason = check.reason;
    }

    if (matchedUpgrade) {
      updatedEvents[idx] = {
        ...ev,
        sourceUrl: matchedUpgrade.finalUrl,
        sourceName: matchedUpgrade.sourceName,
        linkVerified: true,
      };
      upgraded.push({
        id: ev.id,
        date: ev.date,
        county: ev.county,
        title: ev.title,
        sourceName: matchedUpgrade.sourceName,
        sourceUrl: matchedUpgrade.finalUrl,
        pageTitle: matchedUpgrade.pageTitle,
        matchedKeyword: matchedUpgrade.matchedKeyword,
      });
    } else {
      // 安全保留原檢索連結與 linkVerified: false，絕不寫入未驗證網址
      if (isGuessedArticleIdUrl(ev.sourceUrl)) {
        skipped.push({
          id: ev.id,
          title: ev.title,
          reason: `安全保留（${lastReason}）`,
        });
      } else {
        skipped.push({
          id: ev.id,
          title: ev.title,
          reason: lastReason,
        });
      }
    }
  }

  return {
    mode: 'upgrade',
    events: updatedEvents,
    processedCount,
    upgraded,
    skipped,
  };
}

/**
 * 模式二（backfill）：依指定年份透過 Google News RSS（含日期區間與環境資訊中心檢索）
 * 挖掘該年度尚未收錄之環團／護樹新聞，自動去重、推論縣市／環團／訴求對象／選前 90 天，
 * 僅在實測通過 HTTP 200 與網頁標題核對後才正式納入並標註 linkVerified: true。
 *
 * @param {Array<Record<string, any>>} existingEvents
 * @param {number} year
 * @param {{ fetchImpl?: typeof fetch; limit?: number; throttleMs?: number; timeoutMs?: number; queries?: string[] }} [options]
 */
export async function backfillYearEvents(existingEvents, year, options = {}) {
  const numericYear = Number(year);
  if (!Number.isInteger(numericYear) || numericYear < 2014 || numericYear > 2026) {
    throw new Error(`無效的回補年份：${year}（僅支援 2014～2026）`);
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const limit = Number.isFinite(options.limit) && options.limit > 0 ? options.limit : 15;
  const throttleMs = options.throttleMs ?? 650;
  const timeoutMs = options.timeoutMs ?? 12_000;
  const queries = Array.isArray(options.queries) && options.queries.length > 0
    ? options.queries
    : BACKFILL_TOPIC_QUERIES;

  const afterDate = `${numericYear}-01-01`;
  const beforeDate = `${numericYear}-12-31`;
  const combinedEvents = existingEvents.map((ev) => ({ ...ev }));
  const added = [];
  const rejected = [];
  const failedQueries = [];

  for (const baseQuery of queries) {
    if (added.length >= limit) break;

    const fullQuery = `${baseQuery} after:${afterDate} before:${beforeDate}`;
    const rssUrl = buildGoogleNewsRssUrl(fullQuery);
    const rssRes = await fetchRssXml(rssUrl, fetchImpl, timeoutMs);
    await sleep(throttleMs);

    if (!rssRes.ok) {
      failedQueries.push(`${baseQuery} (HTTP ${rssRes.status || '逾時'})`);
      continue;
    }

    const items = parseRssItems(rssRes.xml, `Google News｜${baseQuery}`);

    for (const item of items) {
      if (added.length >= limit) break;

      // 確認發佈日期屬於目標年份
      if (!item.date || !item.date.startsWith(`${numericYear}-`)) continue;

      const cleanTitle = stripMediaSuffix(item.title);
      const combinedText = `${cleanTitle} ${item.description || ''}`;
      const county = inferCountyFromText(combinedText);
      const matchedGroups = matchAdvocacyGroups(combinedText);

      // 歷史回補嚴格要求至少能辨識出 1 個明確環團／護樹團體，避免收錄無關新聞
      if (matchedGroups.length === 0) {
        rejected.push({ title: cleanTitle, reason: '未比對到明確環保或護樹團體名稱' });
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
      await sleep(Math.min(throttleMs, 400));

      if (!verify.ok) {
        rejected.push({ title: cleanTitle, reason: verify.reason });
        continue;
      }

      // 落地網址也必須再次去重
      if (
        isDuplicateAdvocacyCandidate(
          { date: item.date, county, title: cleanTitle, sourceUrl: verify.finalUrl },
          combinedEvents
        )
      ) {
        continue;
      }

      const eventType = inferEventTypeFromText(combinedText);
      const targets = inferTargetsFromText(combinedText);
      const isPreElection = isWithin90DaysBeforeElection(item.date);
      const dateCompact = item.date.replace(/-/g, '');
      const seq = combinedEvents.filter((e) => e.date === item.date).length + 1;
      const id = `evt-${dateCompact}-backfill-${seq}`;

      const newRecord = {
        id,
        date: item.date,
        county,
        title: cleanTitle,
        eventType,
        groups: matchedGroups,
        targets,
        isPreElection,
        summary:
          item.description && item.description.trim().length >= 16
            ? item.description.trim()
            : `${matchedGroups.join('、')}針對${county}空氣品質與環境議題公開發聲（由公開新聞報導回補查證）。`,
        sourceName:
          item.sourceName && !item.sourceName.startsWith('Google News')
            ? item.sourceName
            : '公開新聞媒體',
        sourceUrl: verify.finalUrl,
        linkVerified: true,
        verifyKeywords,
      };

      combinedEvents.push(newRecord);
      added.push({
        ...newRecord,
        pageTitle: verify.pageTitle,
        matchedKeyword: verify.matchedKeyword,
      });
    }
  }

  combinedEvents.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  return {
    mode: 'backfill',
    year: numericYear,
    events: combinedEvents,
    added,
    rejected,
    failedQueries,
  };
}

/**
 * 產生臺灣正體中文 Pull Request 審查摘要與逐筆事件對照表。
 * @param {{
 *   mode: 'upgrade' | 'backfill';
 *   runDateIso: string;
 *   year?: number;
 *   processedCount?: number;
 *   upgraded?: Array<Record<string, any>>;
 *   skipped?: Array<Record<string, any>>;
 *   added?: Array<Record<string, any>>;
 *   rejected?: Array<Record<string, any>>;
 *   failedQueries?: string[];
 *   totalAfter: number;
 *   verifiedAfter: number;
 * }} report
 * @returns {string}
 */
export function formatBackfillPrMarkdown(report) {
  const isUpgrade = report.mode === 'upgrade';
  const lines = [
    isUpgrade
      ? `## 🔗 環團編年史現有紀錄直連升級（${report.runDateIso}）`
      : `## 📚 環團編年史 ${report.year} 年度歷史事件自動回補（${report.runDateIso}）`,
    '',
    '> **事實查核與零猜測聲明**：本 Pull Request 僅收錄透過公開 RSS 取得並**實測通過 HTTP 200 與網頁 `<title>` 關鍵詞核對**之真實單篇新聞連結，且合併前已自動執行 `npm run verify:links` 與單元測試把關；未通過驗證之項目均已安全略過或維持原站內檢索連結。',
    '',
  ];

  if (isUpgrade) {
    const upgraded = report.upgraded ?? [];
    const skipped = report.skipped ?? [];
    lines.push(`- 執行模式：現有紀錄直連升級（\`upgrade\`）`);
    lines.push(`- 本次掃描待查證事件：\`${report.processedCount ?? 0}\` 筆`);
    lines.push(`- 成功升級為「實測直連驗證（\`linkVerified: true\`）」：\`${upgraded.length}\` 筆`);
    lines.push(`- 維持原檢索連結（未通過或查無直連）：\`${skipped.length}\` 筆`);
    lines.push(`- 更新後資料庫總量：共 \`${report.totalAfter}\` 筆（已直連查證 \`${report.verifiedAfter}\` 筆）`);
    lines.push('');

    if (upgraded.length > 0) {
      lines.push('### 本次升級之實測直連紀錄');
      lines.push('');
      lines.push('| 日期 | 縣市 | 事件標題 | 來源媒體 | 實測驗證連結 |');
      lines.push('| :--- | :--- | :--- | :--- | :--- |');
      for (const item of upgraded) {
        lines.push(
          `| ${item.date} | ${item.county} | ${item.title} | ${item.sourceName} | [查證原文](${item.sourceUrl}) |`
        );
      }
      lines.push('');
    }
  } else {
    const added = report.added ?? [];
    const rejected = report.rejected ?? [];
    lines.push(`- 執行模式：指定年份歷史回補（\`backfill\`，目標年份 \`${report.year}\`）`);
    lines.push(`- 本次新增並通過直連驗證紀錄：\`${added.length}\` 筆`);
    lines.push(`- 未通過標題核對或略過項目：\`${rejected.length}\` 筆`);
    lines.push(`- 更新後資料庫總量：共 \`${report.totalAfter}\` 筆（已直連查證 \`${report.verifiedAfter}\` 筆）`);
    if (report.failedQueries && report.failedQueries.length > 0) {
      lines.push(`- 暫時逾時之查詢：${report.failedQueries.join('、')}`);
    }
    lines.push('');

    if (added.length > 0) {
      lines.push('### 本次新增並通過查證之歷史紀錄');
      lines.push('');
      lines.push('| 日期 | 縣市 | 參與環團 | 事件標題 | 來源媒體 | 實測驗證連結 |');
      lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
      for (const item of added) {
        lines.push(
          `| ${item.date} | ${item.county} | ${item.groups.join('、')} | ${item.title} | ${item.sourceName} | [查證原文](${item.sourceUrl}) |`
        );
      }
      lines.push('');
    }
  }

  lines.push('### 維護者合併前快速檢核');
  lines.push('- [ ] 逐筆點開上方實測連結，確認報導日期與事件內容無誤');
  lines.push('- [ ] 確認事件摘要維持中立客觀語氣，未夾雜主觀評論');
  lines.push('- [ ] 確認 CI 內 `npm run verify:links` 與 `lib/advocacy.test.ts` 全數通過');
  lines.push('');

  return lines.join('\n');
}

function getArgValue(args, flag) {
  const prefix = `${flag}=`;
  const eqMatch = args.find((a) => a.startsWith(prefix));
  if (eqMatch) return eqMatch.slice(prefix.length);
  const idx = args.indexOf(flag);
  if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return null;
}

async function runCli() {
  const args = process.argv.slice(2);
  const mode = getArgValue(args, '--mode') || 'upgrade';
  const yearRaw = getArgValue(args, '--year');
  const limitRaw = getArgValue(args, '--limit');
  const summaryOut = getArgValue(args, '--summary-out');
  const fileArg = getArgValue(args, '--file');
  const dryRun = args.includes('--dry-run');

  const limit = limitRaw ? Number(limitRaw) : 15;
  const targetFile = fileArg
    ? path.resolve(process.cwd(), fileArg)
    : path.resolve(process.cwd(), 'public/data/events/advocacy_events.json');

  const raw = fs.readFileSync(targetFile, 'utf8');
  const data = JSON.parse(raw);
  const existingEvents = Array.isArray(data?.events) ? data.events : [];
  const runDateIso = new Date().toISOString().slice(0, 10);

  let result;
  let changedCount = 0;

  if (mode === 'upgrade') {
    console.log(`🔗 啟動現有紀錄直連升級模式（單次上限 ${limit} 筆）...`);
    result = await upgradeUnverifiedEvents(existingEvents, { limit });
    changedCount = result.upgraded.length;
    console.log(
      `📊 直連升級完成：掃描 ${result.processedCount} 筆｜成功升級 ${result.upgraded.length} 筆｜維持檢索連結 ${result.skipped.length} 筆`
    );
  } else if (mode === 'backfill') {
    const year = Number(yearRaw || '2024');
    console.log(`📚 啟動 ${year} 年度歷史回補模式（單次上限 ${limit} 筆）...`);
    result = await backfillYearEvents(existingEvents, year, { limit });
    changedCount = result.added.length;
    console.log(
      `📊 ${year} 年回補完成：新增實測通過 ${result.added.length} 筆｜略過／未通過 ${result.rejected.length} 筆`
    );
  } else {
    throw new Error(`不支援的模式：${mode}（請使用 --mode=upgrade 或 --mode=backfill）`);
  }

  const verifiedAfter = result.events.filter((e) => e.linkVerified === true).length;
  const markdown = formatBackfillPrMarkdown({
    ...result,
    runDateIso,
    totalAfter: result.events.length,
    verifiedAfter,
  });

  if (changedCount > 0 && !dryRun) {
    const nextPayload = {
      ...data,
      lastReviewed: runDateIso,
      events: result.events,
    };
    fs.writeFileSync(targetFile, `${JSON.stringify(nextPayload, null, 2)}\n`, 'utf8');
    console.log(`✅ 已寫入更新後之 ${targetFile}（共 ${result.events.length} 筆，已直連查證 ${verifiedAfter} 筆）`);
  } else if (changedCount === 0) {
    console.log('ℹ️ 本次無任何通過實測驗證之新增或升級項目，維持原資料檔不變。');
  } else {
    console.log('ℹ️ Dry-run 模式，未覆寫資料檔。');
  }

  if (summaryOut) {
    const resolvedOut = path.resolve(process.cwd(), summaryOut);
    fs.writeFileSync(resolvedOut, markdown, 'utf8');
    console.log(`📝 已輸出審查摘要至 ${resolvedOut}`);
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error('❌ 環團編年史回補／升級程式發生錯誤：', err);
    process.exit(1);
  });
}
