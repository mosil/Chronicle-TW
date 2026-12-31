# Step 3：純 Cloudflare 定期資料排程、歷年 CSV／ODS 轉檔與開源發布

> **開源資安鐵則**　環境部 API 金鑰、Cloudflare 帳號識別碼與 R2 存取金鑰**嚴禁**寫入程式碼、範例檔或 Git 提交紀錄。正式機密一律用 `wrangler secret put` 寫入 Cloudflare 加密 Secret。本機只用 `.gitignore` 排除的私密設定檔。

---

## 1. 純 Cloudflare 架構總覽

- **Cloudflare Pages** 託管 Next.js 靜態匯出網站。系列首頁為 `https://chronicle.tw/`，空品專冊在 `/air`，電力專冊在 `/power`。
- **Cloudflare Workers** 定期擷取環境部與台電資料，寫入 **R2**。巡檢使用的資料基底網址為 `https://air-data.chronicle.tw/data`。
- **歷年空品統計** 由本機重算，隨網站部署。

---

## 2. 前端資料來源與切換範圍（`lib/dataset.ts`）

`NEXT_PUBLIC_DATA_BASE_URL` 預設為同站 `/data`。設定 R2 公開資料基底網址只影響按需讀取的檔案。`resolveDataUrl()` 會拒絕空路徑或含 `..` 的相對路徑。

| 載入方式 | 畫面使用的資料與更新方式 |
| --- | --- |
| 隨網站部署 | `public/data/` 下的任期、年度、倡議事件、代表測站、TEDS 占比與電廠歷史。電廠歷史為示範對照，2026 年為推估。 |
| 同站讀取 | 島嶼短訊固定讀 `/data/ticker.json`，不跟著基底網址切換。 |
| 空品按需讀取 | `index.json`、`index/YYYY.json`、`daily/YYYY-MM-DD.json` 與 `air/forecast.json`。近期索引失敗用內建索引，年度索引失敗回傳 `null`。日檔失敗只取同日快取或內建日檔。預報失敗不補示範。 |
| 電力按需讀取 | `power/live.json`、`power/daily/YYYY-MM-DD.json` 與 `power/history_mix.json`。前兩者由排程更新，歷年結構須另行匯入。讀取失敗時各自採內建示範資料，日檔固定備援為 2026-12-01。 |

- 本機空品日檔為情境示範。內建年度（2008–2025）與任期（統計至 2025-12-31）採環境部正式觀測。示範產生器 `scripts/build-terms-data.mjs` 不得覆寫正式彙整。
- 內建電力歷年結構為示範，2026 年為推估。縣市再生能源容量以 2014、2026 為端點，依全臺容量增幅比例 `t` 內插，風力用 `t^1.35`。匯入檔即使標為 `live`，也可能沿用既有縣市基準與機組事件。
- 空品近期索引、日檔、預報及電力即時摘要、日檔一律用 `{ cache: 'no-store' }`。狀態判斷見 [Step 2.5](step-2.5-home-ux.md)。電力摘要與日檔可能分別來自即時與示範資料。

---

## 3. 環境部歷年資料匯入（`scripts/import-moenv-history.mjs`）

### 3.1 執行方式
從環境部空氣品質監測網下載歷年監測資料，解壓縮至 `raw_data/<年>/`。**原始檔不得放進儲存庫，壓縮檔內的執行檔一律不執行。** 網站只放計算後的統計，須註明環境部。

**每次都從全部輸入重算，必須放齊 2008 年至今的檔案。** 缺少前幾屆任期會報錯，缺少的年度會從趨勢檔消失。在根目錄執行以下指令，更新 `aggregates/terms_monthly.json` 與 `aggregates/yearly_trends.json`。

```bash
node scripts/import-moenv-history.mjs --input raw_data --output public/data
```

- 省略 `--output` 時寫入 `dist-r2/data`。匯入程式**不輸出 `index.json`**，不得覆寫 Worker 維護的即時索引。
- `--live <資料夾>` 讀取從 R2 下載的 `aggregates/station_days/YYYY-MM.json`，只接續官方檔截止日之後的測站日統計。
- **使用 `--daily` 前須確認輸出位置。** 此選項另從原始表格產生 `daily/YYYY-MM-DD.json`，會覆寫同名示範日檔，且不重建索引。缺逐時 AQI 時用污染物分段線性內插推估，不能拿來判斷日超標。

### 3.2 讀檔規則（`scripts/air-history-tables.mjs`）
1. **原始格式**　2008、2012–2017 年為 ODS，2009–2011 年為 Big5 CSV，2018 年起為 UTF-8 CSV。只遞迴讀取 `.ods`、`.csv`，略過 XLS。CSV 先嘗試 UTF-8，失敗再用 Big5。
2. **時制**　寬表有測項欄且至少辨識出 12 個小時欄。有 `24` 欄時將 1–24 對應到 00–23 時，否則依 00–23 時解析。也支援每列一站一小時的長表。
3. **無效值**　略過空白、非有限數值、負值、`NR`、`ND`、含 `#`、`*`、`x`、`X`、`A` 的註記值，以及風向超過 360 或其他測項超過 2000 的數值。歷史匯入保留 0。
4. **測站**　站名與縣市開頭的「台」正規化為「臺」。略過崇倫、泰山。縣市取自原始欄位或測站對照表，查不到縣市即報錯。彙整時遇到未登錄於 `COUNTY_STATIONS` 的測站也會報錯。

### 3.3 計算規則（`scripts/air-history-stats.mjs`，Worker 月結共用）
1. **測站日統計**　各測項每天至少 16 小時有效。O3 與 CO 的日最大 8 小時平均只取當日連續 8 小時中至少 6 小時有效的區間。
2. **日 AQI**　各污染物依分段線性內插求副指標，取最大值後四捨五入。網站跨年統計一律用 2025 年起的分段。**不得用單一小時數值判斷超標。** 超標天數為超標站日數除以 AQI 有效站日數，再乘期間天數。
3. **平均與校正**　縣市、空品區與全國統計只合併一般測站的測站日。2014 年以前的 PM2.5 未經校正，不與 2014 年起的數值直接比較。
4. **任期**　從起日逐月檢查全臺一般站有紀錄的日期占比，分母只計當月落在任期內的天數。達 75% 才納入，首個不合格月即停止。`dataEnd` 記最後合格月份在任期內的末日，首月不合格即報錯。任期地圖比較把各月超標天數相加換算成年值，2 月按 28.25 天。
5. **逐月與年度**　`monthlySeries` 每月須有至少 20 天 PM2.5 有效，否則該月兩項數值均為 `null`。年度各測項每季有效站日須達該季天數乘當年站數的 75%。全國 PM2.5 年平均無效的年份不列入。
6. **年報核對**　只比對輸入資料與 `OFFICIAL_ANNUAL` 共有的年份（表列 2016–2025）。涵蓋各類測站，濃度取各合格站年平均的平均值。2025 年前用 `aqiLegacy`，2025 年起用 `aqi`。PM2.5、NO2、O3 平均、O3 日最大 8 小時平均的容許差距依序為 0.2、0.2、0.3、0.5，AQI > 100 站日比率為 1 個百分點。**任一項超出即不寫檔。** 表列以外的年份不核對，也不提醒，新增年份時必須先補入官方年報數值。

---

## 4. 純 Cloudflare Workers 定時排程（`workers/air-cron/`）

### 4.1 檔案結構與編譯隔離
- Worker 有獨立的 `package.json`、`tsconfig.json`。根目錄 TypeScript 設定排除 `workers/`，須另做 Worker 型別檢查。
- `wrangler.toml` 納入版控，與 `wrangler.toml.example` 均啟用執行紀錄。兩檔**嚴禁寫入真實帳號識別碼與金鑰**。正式環境以 Secret 注入 `MOENV_API_KEY`，本機使用 `workers/air-cron/.dev.vars`。

### 4.2 雙重 Cron 排程與外部 API 解析防呆（`workers/air-cron/src/index.ts`）

**每小時第 15 分（`15 * * * *`）** 執行四組同步，各自處理錯誤。未綁定 R2 `AIR_DATA` 時中止。只允許清單內的 HTTPS 主機。無環境部金鑰時仍可更新電力。以下路徑均相對於 R2 的 `data/`，快取時間以秒計，SWR 指 `stale-while-revalidate`。

| 同步項目 | 寫入條件與 R2 路徑 | 快取 |
| --- | --- | --- |
| 空品 | `aqx_p_432` 須有至少 10 個有效縣市。合併 `daily/YYYY-MM-DD.json`，更新觀測年度冷索引 `index/YYYY.json` 與近 90 天熱索引 `index.json`。取得電廠負載且既有因子檔含 `powerPlants` 陣列時，才更新 `factors/sources_and_plants.json` 的預設負載率。 | 日檔與因子檔 300，冷索引當年 1800、往年 86400，熱索引 300 加 SWR 60 |
| 電力 | 台電 `d006001/001.json` 總發電量須大於 0。寫入 `power/live.json`，依臺灣排程時段合併 `power/daily/YYYY-MM-DD.json`。 | 即時摘要 300 加 SWR 60，日檔 300 |
| 分區預報與沙塵 | `aqf_p_01` 有可辨識的預報紀錄或文字，或 `sandst_p_01` 有發布時間，才寫入 `air/forecast.json`。 | 1800 加 SWR 120 |
| 煙囪與廢氣燃燒塔 | 合併 `aqx_p_187` 與 `aqx_p_493`，來源時間有效才寫入 `air/cems-summary.json`（`schemaVersion: "1.1"`）。已以預設收合方式串接至成因偵探面板。煙囪每頁最多 1000 筆，最多五頁。 | 600 加 SWR 60 |

- **空品**　等待回應限時 15 秒，不含內容下載（台電相同），含首次請求最多嘗試三次。接受頂層陣列或 `records` 陣列，支援欄名大小寫差異。測站須有縣市、站名，且 AQI、PM2.5、PM10、O3 至少一項有效。擷取失敗、空資料或未達縣市門檻時，**絕不覆寫既有空品檔或新增空時段**。
- **時間**　空品先取所有回傳紀錄中最新可解析的發布時間，無法解析才以臺灣排程時間決定時段。`sourceUpdatedAt` 記來源時間，`fetchedAt` 記排程預定時間。執行紀錄列出處理筆數與寫入路徑。
- **台電**　兩冊共用發電資料，最多嘗試兩次，每次 12 秒。`parseTaipowerPowerSnapshot()` 可解析陣列或中文欄名物件，去除 HTML 並略過小計、合計與總計。`parseTaipowerPlantLoads()` 僅供舊呼叫端使用。擷取失敗不阻斷空品同步。部分代表設施依區域權重推估，缺資料時可能填 0。
- **負載與備轉推估**　優先採 `d006020/001.json`。負載缺值或不大於 0 時，以總發電量扣除抽蓄抽水與電池充電功率，最低為 0。備轉率缺值且 `裝置容量 > 負載 > 0` 時，推估為 `(裝置容量 × 0.82 − 負載) ÷ 負載 × 100%`，限制在 5.5% 至 28%，取小數一位。無法推估時填 10.5%。來源記在 `reserveMarginSource`。
- **部分資料**　預報、沙塵、煙囪與燃燒塔請求各限 8 秒。煙囪分頁失敗時停止翻頁，已取得的紀錄仍可參與彙整。未達表列條件時保留舊檔。

**每月 1 日臺灣時間 09:30（`30 1 1 * *`）** 執行月結。

1. 掃描上月空品日檔，無檔案就略過。有效日檔改用 604800 秒快取。
2. 只取已登錄測站，排除缺值與不大於 0 的數值，依第 3.3 節計算測站日統計。整月覆寫 `aggregates/station_days/YYYY-MM.json`，快取 3600 秒。
3. 有日期可合併時，更新上月所屬年度冷索引、熱索引與 `fetchedAt`。**任期與年度統計一律另由歷史匯入程式重算，再隨網站部署。**

**唯讀健康檢查**　`fetch()` 回傳 `service`、`status`、`hasApiKey`、`hasR2`、`pipelines` 與 `crons`，使用 `Cache-Control: no-store`，**絕不回傳金鑰內容**。只能確認設定。正式設定關閉 `workers_dev` 與 `preview_urls`，沒有預設公開或預覽網址。

---

## 5. GitHub Actions 品質閘門與條件觸發部署規格

**推送至 `main` 後，Cloudflare Pages 與 Workers Builds 分別自動部署。** GitHub 品質檢查與 Cloudflare 建置分開執行。`main` 禁止刪除及強制覆蓋，合併前須通過必要檢查，管理者可略過。

### 5.1 品質檢查（`.github/workflows/ci-quality.yml`）
- 送往 `main` 的 PR 一律檢查。推送至 `main` 時，若只改 `docs/**`、`**/*.md` 或 `LICENSE` 則略過。此流程**絕不觸發 Pages 部署**。
- 一般 CI 與第 5.2 節的發布流程共用 Node.js 22、`bun install --frozen-lockfile`、根目錄 `npx --no-install tsc --noEmit` 與 `npm run build`，並檢查 `out/index.html`、`out/air.html`、`out/power.html`。
- 一般 CI 執行 `npx --no-install tsx --test lib/*.test.ts workers/air-cron/src/index.test.ts scripts/check-freshness.test.ts`。另在 `workers/air-cron/` 執行 `npm ci --ignore-scripts`、`npm run typecheck`。
- **供應鏈保護**　各流程的 Actions 必須鎖定提交 SHA，Bun 與 `tsx` 固定版本，只執行鎖定檔中的套件，不得臨時下載最新版。採集與驗證為唯讀，只有開 PR 的工作可寫入，僅複製資料與摘要，不執行下載內容或套件。Dependabot 每週檢查更新。

### 5.2 條件觸發正式部署（`.github/workflows/release-deploy.yml`）
- 額外的 Pages 部署流程只在推送 `v*` 標籤或手動執行 `workflow_dispatch` 時啟動。GitHub 目前沒有版本標籤。
- `verify-before-deploy` 執行 `npx --no-install tsx --test lib/*.test.ts workers/air-cron/src/index.test.ts` 與上述共用檢查，未涵蓋新鮮度巡檢測試及 Worker 獨立型別檢查。**任一項失敗立即中止，絕不進入部署階段。**
- `trigger-cloudflare-pages` 從 GitHub Secret 讀取 `CF_PAGES_DEPLOY_HOOK`。未設定時只完成驗證並提示設定方式。網址必須以 `https://` 開頭，以 POST 觸發，僅接受 2xx 回應，**嚴禁輸出 Hook 網址**。此流程不部署 Worker。

### 5.3 Cloudflare Pages 與 Workers 路徑監看配合建議
- 若限制 Pages 監看範圍，須包含 `public/data/`。
- 若限制 Workers Builds 的監看路徑，須涵蓋 `workers/air-cron/**`、共用的 `lib/**` 與 `scripts/air-history-stats.mjs`。

---

## 6. SEO、結構化資料與 MIT 開源發布合規

- `/`、`/air`、`/power` 各有專屬 metadata、標準網址與安全跳脫的 JSON-LD（含 `BreadcrumbList`）。維護時依 [SEO 規格](../seo.md) 檢查 `public/robots.txt` 與 `public/sitemap.xml`。
- 原始碼採 MIT 授權。政府開放資料須註明來源並遵守 OGDL 1.0。參閱 `LICENSE`、`CONTRIBUTING.md` 與 `.github/ISSUE_TEMPLATE/` 的資料勘誤、倡議事件範本。
