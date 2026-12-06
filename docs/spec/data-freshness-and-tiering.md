# 《島嶼編年史（Chronicle-TW）》熱／冷索引分層、雙時間戳記新鮮度監控與自動化巡檢規格書

> **文件地位**：資料管線與可觀測性永久規格書（對應 `lib/freshness.ts`、`lib/index-tiering.ts`、`workers/air-cron/`、`components/DataFreshnessBadge.tsx` 與 `.github/workflows/freshness-monitor.yml`）。
> **相容原則**：全站所有靜態 JSON 結構均採「**只增不改（Additive-only）**」原則，保留既有 `lastUpdated` 與 `availableDates` 欄位，確保線上零中斷。

---

## 1. 熱／冷索引分層架構（Hot / Cold Index Tiering）

隨著每日空品逐時資料累積，單一 `data/index.json` 會逐年膨脹，拖慢前端首次載入與 Cloudflare Workers 寫入成本。本規格將索引正式切分為「熱索引」與「按年冷索引」兩層：

### 1.1 檔案結構與權責

| 檔案路徑 | 層級 | 內容與範圍 | `Cache-Control` 策略 |
| :--- | :--- | :--- | :--- |
| `data/index.json` | **熱索引（Hot）** | 僅保留近 **90 天（`hotWindowDays: 90`）** 滾動日期清單，體積長期壓低於 `< 10KB`；新增 `schemaVersion: 2`、`hotWindowDays`、`availableYears`、`fetchedAt`、`sourceUpdatedAt` | `public, max-age=300, stale-while-revalidate=60` |
| `data/index/YYYY.json` | **冷索引（Cold，單一真理來源）** | 儲存該年度完整 `availableDates` 清單（`schemaVersion: 2`、`year`、`updatedAt`、`availableDates`）；涵蓋當年與歷年所有日期 | 當年度：`public, max-age=1800`<br>歷史年度：`public, max-age=86400` |
| `data/power/live.json` | **即時電力快照** | 保留原有 `energyMix`、`facilities`、`lastUpdated`，新增 `fetchedAt` 與 `sourceUpdatedAt` | `public, max-age=300, stale-while-revalidate=60` |

### 1.2 跨年 90 天滾動視窗規則

- 由 `lib/index-tiering.ts` 提供唯一純函式計算：
  - `computeHotWindowCutoffDate(referenceDate, 90)`：採純 UTC 日曆運算，含起迄共 90 天（例如基準日 `2026-01-15` 對應起始日 `2025-10-18`）。
  - `getPreviousYearNeededForHotWindow(referenceDate, 90)`：每年 1–3 月跨年時自動偵測需額外讀取 `data/index/(YYYY-1).json`，合併尾端日期後再依 90 天視窗裁剪寫入 `data/index.json`，避免年初索引突然只剩幾天。
  - `availableYears` 一律去重並採**由新到舊**排序（例如 `[2026, 2025]`）。
- **Workers 寫入流程**（`workers/air-cron/src/index.ts`）：
  1. 每小時空品同步（`runHourlySync`）與每月彙整（`runMonthlyRollup`）均會先讀取並合併寫入當年度 `data/index/YYYY.json`。
  2. 接著依當日是否跨越 90 天年界，必要時讀取前一年 `data/index/(YYYY-1).json`，組裝並寫入輕量熱索引 `data/index.json`。
- **前端按需懶載入**（`lib/dataset.ts`）：
  - 首次載入僅讀取 `data/index.json`，不下載歷史年份檔案。
  - 使用者於時間選擇器切換歷史年份時，透過 `fetchYearlyIndex(year)` 懶載入 `data/index/YYYY.json`，具備記憶體 `Map` 快取與併發 Promise 去重（in-flight deduplication）；若該年份檔案回傳 404，安全降級不拋錯。
  - **純淨網址鐵則**：切換年份絕不新增網址列 querystring。

### 1.3 既有 R2 冪等遷移腳本

- 路徑：`scripts/migrate-index-tiering.ts`
- 支援參數：
  - `--dry-run`：僅試算並列印各年度檔案日數、位元組大小與 `index.json < 10KB` 檢核結果，不寫入檔案。
  - `--input <path|url>`：指定既有 `index.json` 檔案路徑或遠端網址（預設 `public/data/index.json`）。
  - `--output-dir <dir>`：指定輸出根目錄（預設 `public/data`）。
- 支援重複執行（冪等），輸出完成後印出各檔案摘要並驗證熱索引低於 10KB。

---

## 2. 雙時間戳記與資料新鮮度分級（`lib/freshness.ts`）

### 2.1 雙時間戳記定義與 `+08:00` 嚴格解析

為了區分「**官方來源尚未更新**」與「**我方排程管線異常**」，空品（`index.json`）與電力（`power/live.json`）全面寫入雙時間戳記：

- `fetchedAt`（UTC ISO 8601）：Cloudflare Workers 實際成功抓取並寫入 R2 的時間。
- `sourceUpdatedAt`（UTC ISO 8601 或 `null`）：
  - **空品（環境部 `aqx_p_432`）**：掃描全部有效測站紀錄，取最新一筆合法 `publishtime` 經 `parseTaipeiTimeToIso()` 轉換為 UTC ISO。
  - **電力（台電 `d006001/001.json`）**：擷取頂層官方更新時間欄位（依序嘗試 `""`、`datetime`、`UpdateTime`、`updateTime`、`time`），經 `parseTaipeiTimeToIso()` 轉換為 UTC ISO；若解析失敗則安全寫入 `null`，絕不中斷寫檔。
- **時區隔離原則**：`parseTaipeiTimeToIso()` 對於無時區後綴之時間字串（如 `2026/12/06 10:00:00`、`2026-12-06 10:00`），一律嚴格以 `UTC+8`（臺北時間）計算並轉為 UTC ISO，完全不依賴瀏覽器、Workers 或 GitHub Actions 之本機時區。

### 2.2 四級新鮮度狀態與根因歸屬

由 `evaluateFreshness()` 統一判定（前端 `<DataFreshnessBadge />` 與自動化巡檢共用）：

| 狀態（`status`） | 條件（預設前端閾值） | 根因（`cause`） | 高齡友善範例結論 |
| :--- | :--- | :--- | :--- |
| **`fresh`（綠燈）** | 有效資料年齡 `≤ 120` 分鐘 | `none` | `資料最新・10:00 更新` |
| **`delayed`（黃燈）** | `120 <` 年齡 `≤ 360` 分鐘 | `official_source` 或 `worker_pipeline` | `環境部已 3 小時未更新・顯示 07:00 紀錄`／`資料同步延遲 3 小時・顯示 07:00 紀錄` |
| **`stale`（紅燈）** | 年齡 `> 360` 分鐘（自動化巡檢採 `> 180` 分鐘 SLA） | `official_source` 或 `worker_pipeline` | 同上，搭配醒目提示與圖示 |
| **`fallback`（灰燈）** | 遠端 R2 連線失敗、自動降級內建基準 | `network_fallback` | `暫時改用離線基準・顯示 14:00 紀錄` |

- **時鐘偏移防護**：年齡一律採 `Math.max(0, nowMs - ts)` 計算，避免使用者系統時間偏慢導致負數。
- **向下相容**：若遠端檔案尚未升級雙時間戳記，自動退回既有 `lastUpdated`（`legacyUpdatedAt`）計算。
- **根因判定規則**：當資料逾時時，若 `fetchedAt` 仍在新鮮視窗內（代表 Workers 正常執行），歸因為 `official_source`；否則歸因為 `worker_pipeline`。

---

## 3. 前端新鮮度顯示元件（`components/DataFreshnessBadge.tsx`）

- 嚴守無障礙規範：`role="status"`、`aria-live="polite"`、色彩＋圖示＋文字三者並用（色盲友善）。
- 全面支援全站三段字級（`標準` / `大字` / `特大` 125%）與雙世界觀主題（暖光紙雕 ⇄ 惡靈風）。
- 誠實區分本機示範模式（`dataMode === 'seed'`）與遠端即時模式（`dataMode === 'live'`）：
  - 本機示範模式明確標示「擬真示範資料模式」且不誤報紅燈警報。
  - 遠端連線失敗降級時顯示灰燈 `fallback`；資料延遲或逾時時以結論先行短句明確告知長輩目前看到的是幾點的紀錄。

---

## 4. 每 4 小時自動化新鮮度巡檢與零洗版告警（WP4）

### 4.1 巡檢程式（`scripts/check-freshness.ts`）

- 獨立檢查兩條資料管線（加上伺服器端防快取查詢參數 `?_ts=<timestamp>`，此參數僅限後端巡檢腳本使用，前端絕不帶入）：
  - `air`：`https://air-data.chronicle.tw/data/index.json`
  - `power`：`https://air-data.chronicle.tw/data/power/live.json`
- 驗證項目：HTTP 200、合法 JSON 結構、經 `evaluateFreshness(..., { delayedMinutes: 180, staleMinutes: 180 })` 確認資料年齡 `≤ 180` 分鐘（3 小時 SLA）。
- 支援 `--simulate-stale`（演練用，可透過 `workflow_dispatch` 手動驗證告警與復原流程）與 `--output <jsonPath>` 輸出結構化診斷報告（含 `fetchedAt`、`sourceUpdatedAt`、`ageMinutes`、`cause`、`suggestedActions`）。

### 4.2 GitHub Actions 零洗版狀態機（`.github/workflows/freshness-monitor.yml`）

- **排程**：`cron: '30 */4 * * *'` ＋ `workflow_dispatch`（含可選 `simulate_stale` 布林開關）。
- **最小權限原則**：`permissions: { issues: write, contents: read }`。
- **依資料源獨立追蹤**（標籤：`ops:freshness` ＋ `source:air` 或 `source:power`）：
  1. **首次異常（無開啟中 Issue）**：建立唯一 1 則 Issue，附上時間戳記診斷表、根因判定與 Cloudflare Observability 排查步驟。
  2. **持續異常（已有開啟中 Issue）**：**絕不重複開新 Issue**；僅在累計中斷時間跨越 `12h`、`24h`、`48h` 里程碑時各留言更新 1 次（以隱藏標記 `<!-- milestone:12h -->` 防重）。
  3. **恢復正常（已有開啟中 Issue）**：自動留言記錄復原時間與總中斷時長，隨即關閉該 Issue。
