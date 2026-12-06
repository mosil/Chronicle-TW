import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  evaluateFreshness,
  formatTaipeiDisplayTime,
  type FreshnessCause,
  type FreshnessEvaluation,
  type FreshnessStatus,
} from '../lib/freshness';

export type MonitorSourceId = 'air' | 'power';

export const DEFAULT_MONITOR_URLS: Record<MonitorSourceId, string> = {
  air: 'https://air-data.chronicle.tw/data/index.json',
  power: 'https://air-data.chronicle.tw/data/power/live.json',
};

export const SLA_MINUTES = 180;
export const MILESTONE_HOURS = [12, 24, 48] as const;

export interface SourceCheckReport {
  source: MonitorSourceId;
  label: string;
  url: string;
  ok: boolean;
  httpStatus: number | null;
  status: FreshnessStatus | 'fetch_error' | 'invalid_json';
  cause: FreshnessCause | 'http_error' | 'invalid_json';
  fetchedAt: string | null;
  sourceUpdatedAt: string | null;
  legacyUpdatedAt: string | null;
  ageMinutes: number | null;
  displayDateTime: string;
  summary: string;
  detail: string;
  errorMessage: string | null;
  suggestedActions: string[];
}

export interface FreshnessCheckReport {
  checkedAt: string;
  checkedAtTaipei: string;
  slaMinutes: number;
  simulateStale: boolean;
  overallHealthy: boolean;
  sources: Record<MonitorSourceId, SourceCheckReport>;
}

export interface ExistingIssueSummary {
  number: number;
  createdAt: string;
  commentBodies: string[];
}

export type IssueActionPlan =
  | { type: 'noop'; reason: string }
  | { type: 'create'; title: string; body: string; labels: string[] }
  | { type: 'comment_milestone'; issueNumber: number; milestoneHours: number; body: string }
  | { type: 'close_recovered'; issueNumber: number; body: string };

const SOURCE_LABELS: Record<MonitorSourceId, string> = {
  air: '環境部空氣品質管線（VOL. 01《島嶼氣息》）',
  power: '台電即時電力管線（VOL. 02《島嶼電流》）',
};

export function appendCacheBuster(url: string, nowMs: number): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_ts=${nowMs}`;
}

function buildSuggestedActions(
  source: MonitorSourceId,
  status: SourceCheckReport['status'],
  cause: SourceCheckReport['cause']
): string[] {
  const pipelineName = source === 'air' ? '環境部空品排程（air-cron）' : '台電電力排程（power-cron）';
  if (status === 'fetch_error') {
    return [
      '檢查 Cloudflare R2 公開網域 `air-data.chronicle.tw` 與 DNS / SSL 狀態。',
      `前往 Cloudflare Dashboard → Workers & Pages → Observability 檢視 ${pipelineName} 最近執行紀錄。`,
      '確認 CDN 快取規則未回傳異常錯誤頁或觸發存取限制。',
    ];
  }
  if (status === 'invalid_json') {
    return [
      `檢查 ${pipelineName} 寫入 R2 的 JSON 產出格式是否中斷或受損。`,
      '從本機或 Cloudflare Workers 手動重跑一次同步作業覆寫正確檔案。',
    ];
  }
  if (cause === 'official_source') {
    return [
      source === 'air'
        ? '確認環境部資料開放平臺（MOENV）API 發布時間是否暫時停滯或維護中。'
        : '確認台電即時發電 JSON 來源（taipower.com.tw）是否暫停更新。',
      '此狀態表示 Cloudflare Workers 排程本身運作正常，待官方來源恢復更新後將自動結案。',
    ];
  }
  return [
    `前往 Cloudflare Dashboard → Workers & Pages → Observability 檢查 ${pipelineName} 的 Cron Trigger 是否如期觸發。`,
    '檢查 Workers Secrets（例如 MOENV API Key 或 R2 綁定權限）是否過期或逾時。',
    '必要時透過 `npx wrangler triggers deploy` 或手動執行測試觸發排程恢復更新。',
  ];
}

function extractLegacyUpdatedAt(
  source: MonitorSourceId,
  payload: Record<string, unknown>
): string | null {
  if (source === 'air') {
    return typeof payload.lastUpdated === 'string' ? payload.lastUpdated : null;
  }
  if (typeof payload.updatedAt === 'string') return payload.updatedAt;
  if (typeof payload.lastUpdated === 'string') return payload.lastUpdated;
  return null;
}

export async function checkSourceFreshness(params: {
  source: MonitorSourceId;
  url: string;
  now?: Date;
  simulateStale?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<SourceCheckReport> {
  const now = params.now ?? new Date();
  const label = SOURCE_LABELS[params.source];
  const fetchFn = params.fetchImpl ?? globalThis.fetch;

  if (params.simulateStale) {
    const simulatedDate = new Date(now.getTime() - 240 * 60_000).toISOString();
    const evalResult: FreshnessEvaluation = evaluateFreshness({
      source: params.source,
      fetchedAt: simulatedDate,
      sourceUpdatedAt: simulatedDate,
      nowMs: now.getTime(),
      thresholds: { delayedMinutes: SLA_MINUTES, staleMinutes: SLA_MINUTES },
    });
    return {
      source: params.source,
      label,
      url: params.url,
      ok: false,
      httpStatus: 200,
      status: evalResult.status,
      cause: evalResult.cause,
      fetchedAt: evalResult.fetchedAt,
      sourceUpdatedAt: evalResult.sourceUpdatedAt,
      legacyUpdatedAt: simulatedDate,
      ageMinutes: evalResult.ageMinutes,
      displayDateTime: evalResult.displayDateTime ?? '無法取得',
      summary: `[模擬演練] ${evalResult.badgeText}`,
      detail: '本次由手動觸發 `--simulate-stale` 演練模式產生，用以驗證告警開單與歸因流程。',
      errorMessage: null,
      suggestedActions: buildSuggestedActions(params.source, evalResult.status, evalResult.cause),
    };
  }

  const requestUrl = appendCacheBuster(params.url, now.getTime());
  let response: Response;
  try {
    response = await fetchFn(requestUrl, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      source: params.source,
      label,
      url: params.url,
      ok: false,
      httpStatus: null,
      status: 'fetch_error',
      cause: 'http_error',
      fetchedAt: null,
      sourceUpdatedAt: null,
      legacyUpdatedAt: null,
      ageMinutes: null,
      displayDateTime: '無法取得',
      summary: '無法連線至公開資料端點',
      detail: `抓取 ${params.url} 時發生網路錯誤：${msg}`,
      errorMessage: msg,
      suggestedActions: buildSuggestedActions(params.source, 'fetch_error', 'http_error'),
    };
  }

  if (!response.ok) {
    const msg = `HTTP ${response.status} ${response.statusText}`.trim();
    return {
      source: params.source,
      label,
      url: params.url,
      ok: false,
      httpStatus: response.status,
      status: 'fetch_error',
      cause: 'http_error',
      fetchedAt: null,
      sourceUpdatedAt: null,
      legacyUpdatedAt: null,
      ageMinutes: null,
      displayDateTime: '無法取得',
      summary: `公開資料端點回傳異常（HTTP ${response.status}）`,
      detail: `端點 ${params.url} 未回傳 HTTP 200。`,
      errorMessage: msg,
      suggestedActions: buildSuggestedActions(params.source, 'fetch_error', 'http_error'),
    };
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      source: params.source,
      label,
      url: params.url,
      ok: false,
      httpStatus: response.status,
      status: 'invalid_json',
      cause: 'invalid_json',
      fetchedAt: null,
      sourceUpdatedAt: null,
      legacyUpdatedAt: null,
      ageMinutes: null,
      displayDateTime: '格式損毀',
      summary: '公開資料端點回傳無效 JSON',
      detail: `解析 ${params.url} JSON 失敗：${msg}`,
      errorMessage: msg,
      suggestedActions: buildSuggestedActions(params.source, 'invalid_json', 'invalid_json'),
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      source: params.source,
      label,
      url: params.url,
      ok: false,
      httpStatus: response.status,
      status: 'invalid_json',
      cause: 'invalid_json',
      fetchedAt: null,
      sourceUpdatedAt: null,
      legacyUpdatedAt: null,
      ageMinutes: null,
      displayDateTime: '格式損毀',
      summary: '公開資料根節點不是有效 JSON 物件',
      detail: `端點 ${params.url} 回傳了非物件結構。`,
      errorMessage: 'JSON root is not an object',
      suggestedActions: buildSuggestedActions(params.source, 'invalid_json', 'invalid_json'),
    };
  }

  const record = parsed as Record<string, unknown>;
  const fetchedAt = typeof record.fetchedAt === 'string' ? record.fetchedAt : null;
  const sourceUpdatedAt =
    typeof record.sourceUpdatedAt === 'string' ? record.sourceUpdatedAt : null;
  const legacyUpdatedAt = extractLegacyUpdatedAt(params.source, record);

  const evalResult = evaluateFreshness({
    source: params.source,
    fetchedAt,
    sourceUpdatedAt,
    legacyUpdatedAt,
    nowMs: now.getTime(),
    isSeedMode: record.dataMode === 'seed',
    thresholds: {
      delayedMinutes: SLA_MINUTES,
      staleMinutes: SLA_MINUTES,
    },
  });

  const ok = evalResult.status === 'fresh';

  return {
    source: params.source,
    label,
    url: params.url,
    ok,
    httpStatus: response.status,
    status: evalResult.status,
    cause: evalResult.cause,
    fetchedAt: evalResult.fetchedAt,
    sourceUpdatedAt: evalResult.sourceUpdatedAt,
    legacyUpdatedAt,
    ageMinutes: evalResult.ageMinutes,
    displayDateTime: evalResult.displayDateTime ?? '無法取得',
    summary: evalResult.badgeText,
    detail: evalResult.detailText,
    errorMessage: null,
    suggestedActions: ok
      ? []
      : buildSuggestedActions(params.source, evalResult.status, evalResult.cause),
  };
}

export async function runFreshnessCheck(options?: {
  airUrl?: string;
  powerUrl?: string;
  now?: Date;
  simulateStale?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<FreshnessCheckReport> {
  const now = options?.now ?? new Date();
  const simulateStale = Boolean(options?.simulateStale);
  const [air, power] = await Promise.all([
    checkSourceFreshness({
      source: 'air',
      url: options?.airUrl ?? DEFAULT_MONITOR_URLS.air,
      now,
      simulateStale,
      fetchImpl: options?.fetchImpl,
    }),
    checkSourceFreshness({
      source: 'power',
      url: options?.powerUrl ?? DEFAULT_MONITOR_URLS.power,
      now,
      simulateStale,
      fetchImpl: options?.fetchImpl,
    }),
  ]);

  return {
    checkedAt: now.toISOString(),
    checkedAtTaipei: formatTaipeiDisplayTime(now.toISOString(), 'datetime') ?? now.toISOString(),
    slaMinutes: SLA_MINUTES,
    simulateStale,
    overallHealthy: air.ok && power.ok,
    sources: { air, power },
  };
}

function formatCauseLabel(cause: SourceCheckReport['cause']): string {
  switch (cause) {
    case 'official_source':
      return '官方來源端暫時延遲（Workers 排程正常）';
    case 'worker_pipeline':
      return '排程管線未如期更新（Cloudflare Workers 疑似異常）';
    case 'network_fallback':
      return '目前降級為內建離線示範資料基準';
    case 'http_error':
      return '端點連線或 HTTP 狀態異常';
    case 'invalid_json':
      return '端點回傳 JSON 格式異常';
    default:
      return '正常';
  }
}

export function renderIssueTitle(report: SourceCheckReport, simulateStale: boolean): string {
  const prefix = simulateStale ? '[演練] ' : '';
  const name = report.source === 'air' ? '環境部空品管線' : '台電即時電力管線';
  return `${prefix}[資料新鮮度告警] ${name}：${report.summary}`;
}

export function renderIssueBody(
  report: SourceCheckReport,
  checkedAtTaipei: string,
  simulateStale: boolean
): string {
  const ageText =
    report.ageMinutes !== null ? `${report.ageMinutes} 分鐘（SLA：${SLA_MINUTES} 分鐘）` : '無法計算';
  const actionsList = report.suggestedActions.map((step, idx) => `${idx + 1}. ${step}`).join('\n');

  return [
    `## 自動巡檢偵測到資料新鮮度異常${simulateStale ? '（手動模擬演練）' : ''}`,
    '',
    `- **受影響管線**：${report.label}`,
    `- **巡檢時間（臺北）**：${checkedAtTaipei}`,
    `- **摘要結論**：${report.summary}`,
    `- **詳細說明**：${report.detail}`,
    '',
    '### 診斷欄位明細',
    '',
    '| 檢核項目 | 數值 |',
    '| :--- | :--- |',
    `| 端點網址 | ${report.url} |`,
    `| HTTP 狀態 | ${report.httpStatus ?? '無回應'} |`,
    `| 判定狀態 (\`status\`) | \`${report.status}\` |`,
    `| 責任歸因 (\`cause\`) | ${formatCauseLabel(report.cause)} (\`${report.cause}\`) |`,
    `| 排程最新抓取時間 (\`fetchedAt\`) | \`${report.fetchedAt ?? '無'}\` |`,
    `| 官方來源發布時間 (\`sourceUpdatedAt\`) | \`${report.sourceUpdatedAt ?? '無'}\` |`,
    `| 舊版相容欄位 (\`lastUpdated\` / \`updatedAt\`) | \`${report.legacyUpdatedAt ?? '無'}\` |`,
    `| 資料距今延遲 (\`ageMinutes\`) | ${ageText} |`,
    report.errorMessage ? `| 錯誤訊息 | \`${report.errorMessage}\` |` : null,
    '',
    '### 建議排查步驟（Cloudflare Observability）',
    '',
    actionsList,
    '',
    '> 此單由 `.github/workflows/freshness-monitor.yml` 每 4 小時自動維護；異常期間採零洗版策略（僅於跨過 12h／24h／48h 門檻時補發進度留言），待管線恢復新鮮後將自動留言並結案。',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

export function renderMilestoneComment(
  report: SourceCheckReport,
  milestoneHours: number,
  checkedAtTaipei: string
): string {
  return [
    `<!-- milestone:${milestoneHours}h -->`,
    `### 持續異常提醒（已持續超過 ${milestoneHours} 小時）`,
    '',
    `- **巡檢時間（臺北）**：${checkedAtTaipei}`,
    `- **目前狀態**：\`${report.status}\`（歸因：${formatCauseLabel(report.cause)}）`,
    `- **最新 \`fetchedAt\`**：\`${report.fetchedAt ?? '無'}\``,
    `- **最新 \`sourceUpdatedAt\`**：\`${report.sourceUpdatedAt ?? '無'}\``,
    `- **距今延遲**：${report.ageMinutes !== null ? `${report.ageMinutes} 分鐘` : '無法計算'}`,
  ].join('\n');
}

export function renderRecoveryComment(
  report: SourceCheckReport,
  checkedAtTaipei: string,
  outageHours: number
): string {
  const durationLabel =
    outageHours < 1
      ? `${Math.max(1, Math.round(outageHours * 60))} 分鐘`
      : `${outageHours.toFixed(1)} 小時`;

  return [
    '### 自動巡檢確認已恢復正常，系統自動結案',
    '',
    `- **恢復確認時間（臺北）**：${checkedAtTaipei}`,
    `- **本次異常總持續時間**：約 ${durationLabel}`,
    `- **最新 \`fetchedAt\`**：\`${report.fetchedAt ?? '無'}\``,
    `- **最新 \`sourceUpdatedAt\`**：\`${report.sourceUpdatedAt ?? '無'}\``,
    `- **距今延遲**：${report.ageMinutes !== null ? `${report.ageMinutes} 分鐘` : '0 分鐘'}`,
  ].join('\n');
}

/**
 * 零洗版 GitHub Issue 狀態機純邏輯：
 * - 異常且無開啟中 Issue → 建立 1 張新單（標籤 ops:freshness + source:<air|power>）
 * - 異常且已有開啟中 Issue → 絕不重複開單；僅於跨過 12h / 24h / 48h 且尚未留言該標記時補發 1 則進度留言
 * - 恢復健康且已有開啟中 Issue → 留言恢復時間與總中斷時長並自動結案
 * - 健康且無開啟中 Issue → 不動作
 */
export function planIssueAction(params: {
  report: SourceCheckReport;
  checkedAt: string;
  checkedAtTaipei: string;
  simulateStale: boolean;
  existingIssue: ExistingIssueSummary | null;
}): IssueActionPlan {
  const { report, checkedAt, checkedAtTaipei, simulateStale, existingIssue } = params;
  const labels = ['ops:freshness', `source:${report.source}`];

  if (report.ok) {
    if (!existingIssue) {
      return { type: 'noop', reason: 'healthy_no_open_issue' };
    }
    const createdMs = Date.parse(existingIssue.createdAt);
    const nowMs = Date.parse(checkedAt);
    const outageHours =
      Number.isFinite(createdMs) && Number.isFinite(nowMs)
        ? Math.max(0, (nowMs - createdMs) / 3_600_000)
        : 0;
    return {
      type: 'close_recovered',
      issueNumber: existingIssue.number,
      body: renderRecoveryComment(report, checkedAtTaipei, outageHours),
    };
  }

  if (!existingIssue) {
    return {
      type: 'create',
      title: renderIssueTitle(report, simulateStale),
      body: renderIssueBody(report, checkedAtTaipei, simulateStale),
      labels,
    };
  }

  const createdMs = Date.parse(existingIssue.createdAt);
  const nowMs = Date.parse(checkedAt);
  const elapsedHours =
    Number.isFinite(createdMs) && Number.isFinite(nowMs)
      ? Math.max(0, (nowMs - createdMs) / 3_600_000)
      : 0;

  // 找出目前跨過但尚未留下對應標記的最高門檻（一次最多留 1 則，避免跨多門檻洗版）
  let pendingMilestone: number | null = null;
  for (const hours of MILESTONE_HOURS) {
    const marker = `<!-- milestone:${hours}h -->`;
    const alreadyCommented = existingIssue.commentBodies.some((body) => body.includes(marker));
    if (elapsedHours >= hours && !alreadyCommented) {
      pendingMilestone = hours;
    }
  }

  if (pendingMilestone !== null) {
    return {
      type: 'comment_milestone',
      issueNumber: existingIssue.number,
      milestoneHours: pendingMilestone,
      body: renderMilestoneComment(report, pendingMilestone, checkedAtTaipei),
    };
  }

  return { type: 'noop', reason: 'already_tracked_no_new_milestone' };
}

function parseCliArgs(argv: string[]) {
  let simulateStale = false;
  let outputPath: string | null = null;
  let airUrl = DEFAULT_MONITOR_URLS.air;
  let powerUrl = DEFAULT_MONITOR_URLS.power;
  let noFailExit = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--simulate-stale') {
      simulateStale = true;
    } else if (arg === '--no-fail-exit') {
      noFailExit = true;
    } else if (arg === '--output' && argv[i + 1]) {
      outputPath = argv[++i];
    } else if (arg === '--air-url' && argv[i + 1]) {
      airUrl = argv[++i];
    } else if (arg === '--power-url' && argv[i + 1]) {
      powerUrl = argv[++i];
    }
  }

  return { simulateStale, outputPath, airUrl, powerUrl, noFailExit };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const report = await runFreshnessCheck({
    airUrl: args.airUrl,
    powerUrl: args.powerUrl,
    simulateStale: args.simulateStale,
  });

  const serialized = JSON.stringify(report, null, 2);
  if (args.outputPath) {
    writeFileSync(args.outputPath, `${serialized}\n`, 'utf8');
  }
  console.log(serialized);

  if (!report.overallHealthy && !args.noFailExit) {
    process.exitCode = 1;
  }
}

const isDirectEntry =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  main().catch((err) => {
    console.error('[check-freshness] 執行失敗：', err);
    process.exitCode = 1;
  });
}
