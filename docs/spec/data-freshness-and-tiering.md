# 《島嶼編年史（Chronicle-TW）》熱／冷索引分層、雙時間戳記新鮮度監控與自動化巡檢規格書

全站靜態 JSON 必須遵守「只增不改」原則，保留既有 `lastUpdated` 與 `availableDates`，讓舊版程式能持續讀取。

## 1. 熱／冷索引分層架構（Hot / Cold Index Tiering）

空品頁先讀熱索引。切換年份時按需讀取冷索引。即時模式下，`useCurrentTermProgress` 也會主動讀取新任期開始至最新索引年份的冷索引。

### 1.1 檔案結構與權責

| 檔案路徑 | 層級 | 內容與範圍 | `Cache-Control` 策略 |
| :--- | :--- | :--- | :--- |
| `data/index.json` | **熱索引（Hot）** | 正式資料採 90 日滾動視窗，目標小於 10 KB。內建 `seed` 保留全部示範日。欄位見[資料規格 §2.1](data-schema.md) | `public, max-age=300, stale-while-revalidate=60` |
| `data/index/YYYY.json` | **年度冷索引** | `schemaVersion: 2`、`year`、`updatedAt`、該年完整 `availableDates` | 當年度 `public, max-age=1800`，歷年 `public, max-age=86400` |
| `data/power/live.json` | **即時電力快照** | `energyMix`、`facilities`、`lastUpdated`、`fetchedAt`、`sourceUpdatedAt` 等 | `public, max-age=300, stale-while-revalidate=60` |

表列快取設定由 Worker 寫入 R2。前端讀取熱索引與電力快照時一律用 `cache: 'no-store'`。

### 1.2 跨年 90 天滾動視窗規則

`lib/index-tiering.ts` 以 UTC 日曆計算起日，保留基準日往前 89 天起的日期。例如基準日為 2026-01-15，起日為 2025-10-18。`availableYears` 去重後由新到舊排列。

`workers/air-cron/src/index.ts` 先合併目標年度的既有日期與新增時段，寫入冷索引，再合併熱索引。視窗跨年且前一年並非本次更新的年度時，另讀前一年的冷索引，一起裁剪。

- 每小時第 15 分，`runHourlySync` 以最新發布時間的臺北日期為基準，更新該年度。無法解析時改用排程日期。
- 每月 1 日臺北時間 09:30，`runMonthlyRollup` 彙整上月測站日統計，將讀到的有效日檔快取延長至 604800 秒。有可合併日期時，更新上月所屬年度的冷索引（1 月處理前一年 12 月），以排程當日重建熱索引。任期與年度統計另由匯入腳本重算。
- 切換年份時，`lib/dataset.ts` 的 `fetchYearlyIndex(year)` 依來源和年份共用進行中的請求及記憶體快取。404、網路錯誤或缺少基本欄位時回傳的 `null` 也會快取。目前沒有檢查年份是否相符。`AirQualityAtlas` 會標記該年已載入，同一頁面不再自動重試。切換年份絕不在網址新增查詢參數。

### 1.3 既有 R2 冪等遷移腳本

`scripts/migrate-index-tiering.ts` 只在本機產生檔案，不上傳 R2。重跑會合併既有日期。要保留歷史時段，須先將完整冷索引放在輸出目錄的 `index/` 下。

- `--input` 接受本機路徑或遠端網址，預設 `public/data/index.json`。`--output-dir` 預設 `public/data`。
- `--window-days` 預設 90 天，`--reference-date` 預設用合併後的最新日期。
- `--dry-run` 只試算，不寫檔。報告列出日數、位元組數及熱索引是否小於 10,240 位元組。超過目標不會阻止正式寫檔。

## 2. 雙時間戳記與資料新鮮度分級（`lib/freshness.ts`）

### 2.1 雙時間戳記定義與 `+08:00` 嚴格解析

空品熱索引與電力快照都記錄兩個時間。

- `fetchedAt` 是排程事件的 `scheduledTime`，無法據此得知寫入完成時間。月結重建熱索引時也會更新此欄，沿用既有 `sourceUpdatedAt`。
- `sourceUpdatedAt` 是來源發布時間。空品在篩選測站前，從所有回傳紀錄取最新可解析的發布時間（`publishtime`、`PublishTime`、`publish_time`）。台電 `d006001/001.json` 依序取第一個可解析的頂層欄位（空字串鍵、`datetime`、`Datetime`、`DateTime`、`UpdateTime`、`updateTime`、`time`、`updatedAt`）。無法解析就寫入 `null`，絕不中斷寫檔。

`parseTaipeiTimeToIso()` 依明示時區換算成 UTC ISO 8601。沒有時區的日期時間一律視為臺北時間（UTC+8），不依賴執行環境的時區。

### 2.2 四級新鮮度狀態與根因歸屬

前端與巡檢共用 `evaluateFreshness()`。顯示時間依序取有效的 `sourceUpdatedAt`、`fetchedAt`、`legacyUpdatedAt`，換成臺北時間。前端與空品巡檢用 `lastUpdated` 作為舊欄位。電力巡檢優先取字串型別的 `updatedAt`，其次取 `lastUpdated`。

距今分鐘數為 `floor(max(0, nowMs - ts) / 60000)`。雙時間都有效時，以距今較久者分級。只有一個有效時就用該時間，兩者都無效才用舊欄位。

| 狀態 | 前端判定 | 原因 |
| :--- | :--- | :--- |
| `fallback` 灰燈 | `isFallback` 為真，優先於時間判定 | `network_fallback` |
| `fresh` 綠燈 | ≤ 120 分鐘 | `none` |
| `delayed` 黃燈 | > 120 且 ≤ 360 分鐘 | 依時間推斷 |
| `stale` 紅燈 | > 360 分鐘，或所有時間均無效 | 依時間推斷，無有效時間時為 `worker_pipeline` |

資料逾時後，若 `fetchedAt` 仍在新鮮度門檻內而來源已過期，判為 `official_source`，其餘為 `worker_pipeline`。這是排查線索，仍須核對排程紀錄。

## 3. 前端新鮮度顯示元件（`components/DataFreshnessBadge.tsx`）

- 嚴守無障礙規範，並用色彩、圖示、文字、`role="status"` 與 `aria-live="polite"`。支援標準、大字、特大，以及立體紙雕、惡靈古堡、童話繪本、水墨江湖、仙俠御劍。
- `seed` 且未啟用備援時顯示「擬真示範資料模式」。遠端索引或快照讀取失敗改用內建資料時顯示灰燈。只有備援、延遲、過舊時才顯示提醒橫幅。

## 4. 每 4 小時自動化新鮮度巡檢與零洗版告警（WP4）

### 4.1 巡檢程式（`scripts/check-freshness.ts`）

- 獨立檢查兩條資料管線（加上伺服器端防快取查詢參數 `?_ts=<timestamp>`，此參數僅限後端巡檢腳本使用，前端絕不帶入）：
  - `air`：`https://air-data.chronicle.tw/data/index.json`
  - `power`：`https://air-data.chronicle.tw/data/power/live.json`
- 檢查 HTTP 成功回應（2xx）、JSON 根節點為物件且非陣列，以及時間新鮮度，不逐欄驗證資料格式。延遲與過舊門檻均設為 180 分鐘，只有 `fresh` 通過。
- `--air-url`、`--power-url` 可指定來源。`--output` 寫出 JSON 診斷報告。`--no-fail-exit` 讓巡檢發現異常時仍能繼續處理 Issue。`--simulate-stale` 跳過連線，將兩個來源的雙時間都設為 240 分鐘前。

### 4.2 GitHub Actions 零洗版狀態機（`.github/workflows/freshness-monitor.yml`）

- **排程**：`cron: '30 */4 * * *'` ＋ `workflow_dispatch`（含可選 `simulate_stale` 布林開關）。
- **手動演練會操作正式儲存庫的 Issue**。`simulate_stale` 與正式巡檢共用來源標籤，可能建立或更新同一張 Issue。後續正常巡檢確認恢復時會自動結案。
- **最小權限原則**：`permissions: { issues: write, contents: read }`。
- **依資料源獨立追蹤**（標籤：`ops:freshness` ＋ `source:air` 或 `source:power`）：
  1. **首次異常（無開啟中 Issue）**：建立唯一 1 則 Issue，附上時間戳記診斷表、根因判定與 Cloudflare Observability 排查步驟。
  2. **持續異常（已有開啟中 Issue）**：**絕不重複開新 Issue**。從開單起算 12、24、48 小時，各提醒一次。每次巡檢只留言提醒已達且尚未提醒的最高門檻，以隱藏標記避免重複。
  3. **恢復正常（已有開啟中 Issue）**：自動留言記錄復原時間與從開單到確認復原的時間，隨即關閉該 Issue。
