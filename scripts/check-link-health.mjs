#!/usr/bin/env node
/**
 * 新聞連結健康檢查：找出已經打不開的原文，改標示網頁備份。
 *
 * - 只有「確定失效」才標 linkDead：HTTP 404／410、網域不存在，或標題已變成無關內容。
 * - 403、429、5xx、逾時可能只是暫時或擋機器人，只回報，不標失效。
 * - 失效且沒有備份網址的事件與短訊，前端不顯示；資料保留在檔案裡，原文恢復後會自動解除。
 *
 * 使用方式：
 *   node scripts/check-link-health.mjs [--apply]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractHtmlTitle, verifyTitleAgainstKeywords } from './verify-advocacy-links.mjs';
import { refreshDataNotice, stringifyEventsPayload } from './scout-advocacy-news.mjs';

export const EVENTS_FILE = 'public/data/events/advocacy_events.json';
export const TICKER_FILE = 'public/data/ticker.json';
const USER_AGENT = 'Chronicle-TW-LinkVerifier/2.0 (+https://github.com/mosil/Chronicle-TW)';
const GONE_STATUS = new Set([404, 410]);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 檢查單一網址。
 * @param {string} url
 * @param {{ keywords?: string[]; fetchImpl?: typeof fetch; retryDelayMs?: number; timeoutMs?: number }} [options]
 * @returns {Promise<{ state: 'ok' | 'dead' | 'unsure'; reason: string }>}
 */
export async function checkLink(url, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  let last = { state: 'unsure', reason: '未檢查' };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) await wait(options.retryDelayMs ?? 3000);
    try {
      const res = await fetchImpl(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      });
      if (GONE_STATUS.has(res.status)) {
        last = { state: 'dead', reason: `HTTP ${res.status}` };
        continue;
      }
      if (res.status !== 200) {
        last = { state: 'unsure', reason: `HTTP ${res.status}` };
        continue;
      }
      if (!options.keywords?.length) return { state: 'ok', reason: '' };
      const title = extractHtmlTitle(await res.text());
      // 沒有標題多半是擋機器人的空白頁，不能當成失效
      if (!title) {
        last = { state: 'unsure', reason: '讀不到網頁標題' };
        continue;
      }
      if (verifyTitleAgainstKeywords(title, options.keywords).matched) return { state: 'ok', reason: '' };
      last = { state: 'dead', reason: `標題已變成「${title}」` };
    } catch (err) {
      const code = err?.cause?.code ?? err?.code;
      last =
        code === 'ENOTFOUND'
          ? { state: 'dead', reason: '網域不存在' }
          : { state: 'unsure', reason: err instanceof Error ? err.message : String(err) };
    }
  }
  return last;
}

/** 查詢 Wayback Machine 最近一份備份；查不到或被限流回傳 null。 */
export async function findArchiveUrl(url, fetchImpl = globalThis.fetch) {
  try {
    const res = await fetchImpl(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(20_000),
      headers: { 'User-Agent': USER_AGENT },
    });
    if (res.status !== 200) return null;
    const closest = (await res.json())?.archived_snapshots?.closest;
    if (!closest?.available || closest.status !== '200') return null;
    return String(closest.url).replace(/^http:/, 'https:');
  } catch {
    return null;
  }
}

/**
 * 檢查並就地更新一批紀錄的 linkDead／archiveUrl。
 * @param {Array<Record<string, any>>} records
 * @param {{ fetchImpl?: typeof fetch; retryDelayMs?: number; concurrency?: number }} [options]
 */
export async function refreshLinkHealth(records, options = {}) {
  const report = { checked: 0, dead: [], recovered: [], unsure: [] };
  const queue = records.filter((r) => r.sourceUrl && r.linkVerified !== false);
  const worker = async () => {
    for (let rec = queue.shift(); rec; rec = queue.shift()) {
      const result = await checkLink(rec.sourceUrl, { ...options, keywords: rec.verifyKeywords });
      report.checked += 1;
      if (result.state === 'ok') {
        if (rec.linkDead) report.recovered.push({ id: rec.id });
        delete rec.linkDead;
      } else if (result.state === 'dead') {
        rec.linkDead = true;
        if (!rec.archiveUrl) {
          const archive = await findArchiveUrl(rec.sourceUrl, options.fetchImpl);
          if (archive) rec.archiveUrl = archive;
        }
        report.dead.push({ id: rec.id, reason: result.reason, archiveUrl: rec.archiveUrl ?? null });
      } else {
        report.unsure.push({ id: rec.id, reason: result.reason });
      }
    }
  };
  await Promise.all(Array.from({ length: options.concurrency ?? 6 }, worker));
  return report;
}

async function runCli() {
  const apply = process.argv.includes('--apply');
  const events = JSON.parse(fs.readFileSync(EVENTS_FILE, 'utf8'));
  const ticker = JSON.parse(fs.readFileSync(TICKER_FILE, 'utf8'));
  const [eventReport, tickerReport] = await Promise.all([
    refreshLinkHealth(events.events),
    refreshLinkHealth(ticker.items),
  ]);
  for (const [label, report] of [
    ['編年史', eventReport],
    ['短訊', tickerReport],
  ]) {
    console.log(
      `${label}：檢查 ${report.checked} 個連結，失效 ${report.dead.length}、恢復 ${report.recovered.length}、暫時無法確認 ${report.unsure.length}`
    );
    for (const d of report.dead) {
      console.log(`  失效 [${d.id}] ${d.reason}；${d.archiveUrl ? `改用備份 ${d.archiveUrl}` : '沒有備份，不顯示'}`);
    }
    for (const u of report.unsure) console.log(`  待確認 [${u.id}] ${u.reason}`);
  }
  const changed = (r) => r.dead.length + r.recovered.length > 0;
  if (apply && changed(eventReport)) {
    events.dataNotice = refreshDataNotice(events.dataNotice, events.events);
    fs.writeFileSync(EVENTS_FILE, stringifyEventsPayload(events), 'utf8');
  }
  if (apply && changed(tickerReport)) {
    fs.writeFileSync(TICKER_FILE, `${JSON.stringify(ticker, null, 2)}\n`, 'utf8');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((err) => {
    console.error('連結健康檢查失敗：', err);
    process.exit(1);
  });
}
