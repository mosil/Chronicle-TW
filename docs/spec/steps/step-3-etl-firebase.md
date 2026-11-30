# Step 3：歷史 CSV 轉檔程式與 Firebase Functions v2 自動排程

> **目前狀態**：**待實作**（前置資料規格與前端 `dataMode: "seed" | "live"` 介面均已就緒）。
> **開源資安鐵則**：任何 API Key、Firebase 服務帳號金鑰或 Cloudflare R2 存取金鑰，**嚴禁**寫入程式碼、範例或 Git 提交紀錄，僅可透過環境變數與雲端 Secret Manager 管理。

---

## 1. 階段目標

將平台從內建示範資料（`dataMode: "seed"`）升級為「**歷史完整可回溯 ＋ 每小時全自動更新**」的真實開放資料系統（`dataMode: "live"`），同時維持「前端純讀靜態預聚合 JSON、零冷啟動等待」的極致瀏覽效能。

---

## 2. 離線歷史 CSV 批次轉檔程式（`scripts/etl-historical.mjs`）

### 2.1 輸入資料來源（放置於本機 `.gitignore` 排除之 `raw_data/`）
- 環境部空氣品質監測網 2014/12/25 – 2026 歷年逐時與月報 CSV 檔案。
- 環境部 TEDS 13.0 縣市點／線／面源排放統計表。

### 2.2 轉檔清洗與產出規格
1. **縣市名稱正規化**：統一將「台」字轉為「臺」（臺北市、臺中市、臺南市、臺東縣）。
2. **無效值清洗**：剔除 `-999`、`ND`、`x`、空白、負值與檢修標記；單站缺值時不計入分母，保留真實有效測站平均。
3. **跨屆任期聚合**：
   - 依三屆法定執政起迄日（2014/12/25、2018/12/25、2022/12/25）與特殊補選子區間，計算 22 縣市與全國／空品區基準之 `pm25`、`aqi`、`o3`、`no2` 全年均值、秋冬均值（10–3 月）、1–12 月月均值及 `AQI > 100`、`AQI > 150` 超標天數。
   - 產出完全相容 `lib/types.ts` 之 `terms_monthly.json`。
4. **代表歷史事件日快照**：可將關鍵空污事件日之逐時資料轉為 `daily/YYYY-MM-DD.json` 並更新 `index.json` 的 `availableDates` 與 `bookmarks`。

---

## 3. Firebase Functions v2 自動排程（`functions/`）

### 3.1 每小時空品與電廠排程（`syncHourlyAirQuality`）
- **排程頻率**：`15 * * * *`（每小時整點後第 15 分鐘執行，對應環境部資料公布時差，時區 `Asia/Taipei`）。
- **資料抓取**：
  - 呼叫環境部開放平臺 `aqx_p_432` 即時空品 API（金鑰存於 Firebase Secret `MOENV_API_KEY`）。
  - 呼叫台灣電力公司免金鑰開放資料 `https://www.taipower.com.tw/d006/loadGraph/loadGraph/data/genary.json`（或 `d006001/001.json` 對應端點）計算林口、大潭、通霄、台中、麥寮、興達、大林 7 座火力電廠即時運轉負載百分比。
- **聚合與寫入**：
  - 讀取當日 `daily/YYYY-MM-DD.json`（若無則初始化），合併最新小時快照後寫回。
  - 同步更新 `index.json`（設定 `dataMode: "live"`、`lastUpdated` 與最新有效小時陣列）。
  - 設定合理 HTTP 快取標頭（`index.json` 短快取 5 分鐘；過去日期 `daily/*.json` 長快取 24 小時）。

### 3.2 每月任期彙整排程（`syncMonthlyTerms`）
- **排程頻率**：每月 1 日凌晨執行，將上月完整逐時資料彙整回寫至 `aggregates/terms_monthly.json`，保持當屆任期資料持續最新。

---

## 4. 儲存後端雙軌支援（Firebase Storage ＋ 可選切換 Cloudflare R2）

為兼顧快速上線與長期零流量費彈性，排程寫入層須採**抽象儲存介面（Storage Adapter）**設計：

| 儲存選項 | 適用情境 | 必要設定（僅透過環境變數設定） |
| :--- | :--- | :--- |
| **Firebase Storage（預設）** | 與 Firebase Functions v2 同生態系整合最快 | `DATA_STORAGE_PROVIDER="firebase"`、`FIREBASE_STORAGE_BUCKET` |
| **Cloudflare R2（可選切換）** | 高瀏覽量時享有零出口流量費（Zero Egress）與全球 CDN | `DATA_STORAGE_PROVIDER="r2"`、`R2_ACCOUNT_ID`、`R2_BUCKET_NAME`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_PUBLIC_BASE_URL` |

### 前端無縫切換機制
- 前端 `lib/dataset.ts` 讀取選配公開環境變數 `NEXT_PUBLIC_DATA_BASE_URL`：
  - 未設定時：自動使用專案內建 `public/data/` 示範資料（開箱即用，免任何 API Key）。
  - 已設定為 Firebase Storage 或 Cloudflare R2 公開網址時：自動改向遠端靜態 JSON 端點載入，並於頂部狀態條自動切換為「**即時資料已同步**」。

---

## 5. 驗收條件
1. 歷史 CSV 轉檔輸出可通過既有的 `lib/analytics.test.ts` 與 `lib/healthMetrics.test.ts` 結構檢查。
2. 原始資料含無效值（`-999`、`ND`）或 API 短暫逾時時，排程具備重試與安全降級機制，不覆寫損毀既有的有效 `index.json`。
3. 所有真實金鑰皆排除於版控之外，`.env.example` 僅保留空欄位說明。
