# Step 3：純 Cloudflare 定期資料排程、歷年 CSV 轉檔與開源發布

> **目前狀態**：**已完成**（前端 `NEXT_PUBLIC_DATA_BASE_URL` 抽離、環境部歷年 CSV 清洗轉檔程式、獨立 `workers/air-cron/` Cloudflare Workers 排程、完整 SEO／JSON-LD 與 MIT 開源發布全套檔案均已就緒）。
> **開源資安鐵則**：任何 `MOENV_API_KEY`、Cloudflare `account_id` 或 R2 存取金鑰，**嚴禁**寫入程式碼、範例檔或 Git 提交紀錄；所有機密一律透過 `wrangler secret put` 與被 `.gitignore` 排除之本機設定管理。

---

## 1. 純 Cloudflare 零維運架構總覽

為達成極致低成本、高可用性與零出口流量費（Zero Egress），本平台正式環境採用純 Cloudflare 無伺服器架構：

| 層級 | 採用服務 | 職責與快取策略 |
| :--- | :--- | :--- |
| **前端靜態網站** | **Cloudflare Pages**（`https://air.chronicle.tw`） | 託管 Next.js 靜態介面；環境變數設定 `NEXT_PUBLIC_DATA_BASE_URL=https://air-data.chronicle.tw/data` 即可無縫切換真實資料 |
| **靜態資料儲存** | **Cloudflare R2**（`https://air-data.chronicle.tw/data/`） | 存放所有預聚合靜態 JSON（`index.json`、`daily/`、`aggregates/`、`factors/`、`events/`），全球 CDN 邊緣快取且免出口流量費 |
| **定時同步排程** | **Cloudflare Workers Cron**（`workers/air-cron/`） | 獨立 TypeScript 子專案（已於根目錄 `tsconfig.json` `exclude` 隔離，絕不影響 Next.js 建置） |
| **離線歷史轉檔** | **Node.js 批次轉檔程式**（`scripts/import-moenv-history.mjs`） | 讀取本機 `raw_data/` 之環境部歷年逐時 CSV，產出 R2-ready 靜態 JSON |

---

## 2. 前端資料來源無痛切換（`lib/dataset.ts`）

- 統一透過 `DATA_BASE_URL = process.env.NEXT_PUBLIC_DATA_BASE_URL || '/data'` 與 `resolveDataUrl()` 組合靜態 JSON 網址，內建路徑穿越防呆檢查。
- 本機開發與內建預覽預設讀取 `public/data/`（`dataMode: "seed"`），頂部狀態條顯示「**🧪 擬真示範資料模式**」；當 `NEXT_PUBLIC_DATA_BASE_URL` 指向 Cloudflare R2 公開網址時，自動於背景同步遠端 `index.json`（`dataMode: "live"`），頂部狀態條即時切換為「**🟢 即時資料已同步**」。

---

## 3. 環境部歷年資料匯入（`scripts/import-moenv-history.mjs`）

### 3.1 執行方式
```bash
# 1. 到環境部空氣品質監測網「歷年監測資料」下載各年壓縮檔，解開後放進 raw_data/<年>/（已被 .gitignore 排除）
# 2. 更新網站內建的彙整檔
node scripts/import-moenv-history.mjs --input raw_data --output public/data
```

- `--live <資料夾>`：併入從 R2 下載的 `aggregates/station_days/*.json`，只採用官方檔最後一天之後的日期。
- `--daily`：另外輸出 `daily/YYYY-MM-DD.json`。
- **不輸出 `index.json`**：該檔由 Worker 維護，覆蓋會弄丟即時資料的日期清單。
- 原始檔不放進儲存庫；網站只放計算後的統計並註明環境部。壓縮檔內的執行檔一律不執行。

### 3.2 讀檔規則（`scripts/air-history-tables.mjs`）
1. **格式**：2018 年起為 UTF-8 CSV；2009–2011 年為 Big5 CSV；2008、2012–2017 年讀 ODS（同名 XLS 內容相同，略過）。
2. **時制**：小時欄為 `1`–`24` 的舊檔往前移一小時，`1` 代表 00:00–00:59。
3. **無效值**：過濾 `#`、`*`、`x`、`A`、`-`、`NR`、`ND`、`-999`、空白與負值；「台」統一為「臺」。
4. **測站**：77 站的縣市與類型在 `scripts/air-history-stats.mjs` 的 `COUNTY_STATIONS`。查不到的測站直接報錯，不略過。

### 3.3 計算規則（`scripts/air-history-stats.mjs`，Worker 月結共用）
1. **日統計**：當日至少 16 小時有效；8 小時平均需超過 5 小時有效。
2. **日 AQI**：各污染物副指標取最大值，**所有年份都用 2025 年起的分段**，舊年份會比當年公布的數字高。不得以單一小時的數值判斷超標。
3. **縣市與全國平均**：只採一般測站，以測站日為單位合併。彰化縣的大城、員林不在下載檔內。
4. **任期**：只採從起始日連續有資料的整月，零星月份不納入，實際涵蓋日寫入 `dataEnd`。
5. **官方核對**：2016 年起逐年以全部測站和《空氣品質監測年報》比對，容許差距為 PM2.5、NO2 0.2、O3 平均 0.3、O3 8 小時 0.5、超標站日比率 1 個百分點。**任一項超過就不寫檔**。新增年份時把官方值補進 `OFFICIAL_ANNUAL`。

---

## 4. 純 Cloudflare Workers 定時排程（`workers/air-cron/`）

### 4.1 檔案結構與編譯隔離
- `workers/air-cron/package.json`、`workers/air-cron/tsconfig.json`：完全獨立之 Workers 專案設定。
- `workers/air-cron/wrangler.toml`（供 Cloudflare Workers Builds 連動 GitHub 全雲端部署）與 `wrangler.toml.example`：兩者皆已啟用 `[observability] enabled = true` 避免重新部署重置紀錄開關，且**嚴禁寫入真實 `account_id` 與 `MOENV_API_KEY` 金鑰**（金鑰一律於 Cloudflare 後台以加密 Secret 注入）。
- 根目錄 `tsconfig.json` 已加入 `"exclude": ["node_modules", "workers"]`，確保 Cloudflare Workers 型別完全不干擾 Next.js 建置。

### 4.2 雙重 Cron 排程與外部 API 解析防呆（`workers/air-cron/src/index.ts`）
1. **每小時排程（`15 * * * *`）**：
   - **環境部 `aqx_p_432` v2 雙格式與大小寫相容防呆**：以 `env.MOENV_API_KEY` 擷取（內建最多 **3 次重試**與逾時控制，僅允許白名單 HTTPS 主機）；解析層（`extractMoenvRecords`）同時相容**頂層陣列 `[...]`** 與 **物件包覆 `{ records: [...] }`** 兩種回應結構，欄位讀取（`pickMoenvField`）同步相容小寫與大寫寫法（如 `sitename`／`SiteName`、`county`／`County`、`pm2.5`／`PM2.5`、`wind_speed`／`WindSpeed`、`wind_direc`／`WindDirec`、`publishtime`／`PublishTime`）。
   - **台電 `d006001/001.json` 動態欄位解析與小計過濾**：免金鑰獨立 `try / catch` 擷取（台電短暫逾時時不阻斷環境部空品寫入 R2）。解析層（`parseTaipowerPlantLoads`）自動跳過含「小計／總計」字樣之彙總列，清除 HTML 標籤後動態偵測 `row[1]` 與 `row[2]` 哪一欄符合林口、大潭、通霄、台中、麥寮、興達、大林 7 座電廠關鍵字，並將其後方緊鄰兩欄依序解析為裝置容量（MW）與淨發電量（MW）。現行中文欄名物件格式與分類規則見 `step-8-power-etl.md`。
   - **寫入與紀錄透明度**：合併寫入 R2 的 `data/daily/YYYY-MM-DD.json`、`data/index.json`（`Cache-Control: public, max-age=300`）與 `data/factors/sources_and_plants.json`，並透過 `console.log` 明確印出環境部原始筆數、有效測站數、有效縣市數、成功配對台電電廠數與實際寫入的 R2 路徑。
   - **斷線與異常防呆**：若環境部 API 維護失敗、逾時或有效縣市數低於安全門檻（10 縣市），立即安全跳過，絕不覆寫壞檔亦不將空時段加入 `index.json`。
2. **每月 1 日排程（`30 1 1 * *`，臺灣時間 09:30）**：
   - 自動掃描上個月所有 `data/daily/YYYY-MM-*.json`，將已定案歷史日檔升級為 7 天長快取（`Cache-Control: public, max-age=604800`）。
   - 將上個月各測站換算成日統計，寫入 `data/aggregates/station_days/YYYY-MM.json`。整月覆寫，重跑結果相同。
   - **不更新任期與年度彙整**：單月資料無法正確併入多年平均，一律由匯入腳本合併歷年資料後重算，再隨網站部署（網站讀的是內建彙整檔）。
3. **安全唯讀健康檢查端點（`fetch()`）**：
   - 回傳 `{ service, status: "ok", hasApiKey: Boolean(env.MOENV_API_KEY), hasR2: Boolean(env.AIR_DATA), crons }`（標頭含 `Cache-Control: no-store`），供部署後一秒確認環境變數與 R2 綁定狀態，絕不外洩任何金鑰內容。

---

## 5. GitHub Actions 品質閘門與條件觸發部署規格

為節省 Cloudflare Pages 免費額度並確保正式站點零壞檔上線，專案採「**CI 品質把關與正式部署分離**」之條件觸發流程：

### 5.1 免費品質守門（`.github/workflows/ci-quality.yml`）
- **觸發條件**：`push` 至 `main`（忽略 `docs/**`、`*.md` 與 `LICENSE` 純文件異動），或對 `main` 開啟 `pull_request`（一律執行，因為 `main` 的保護規則要求這項檢查）。
- **執行內容**：設定 Node.js 22 與 Bun ➔ `bun install --frozen-lockfile` ➔ 執行全部單元測試（`lib/*.test.ts` 與 `workers/air-cron/src/index.test.ts`）➔ TypeScript 型別檢查（`npx tsc --noEmit`）➔ Worker 以 `package-lock.json` 安裝並檢查型別 ➔ 純靜態匯出建置驗證（`npm run build` 確認成功產出 `out/index.html`、`out/air.html`、`out/power.html`）。
- **供應鏈保護**：所有流程的 Actions 以 commit SHA 鎖定、Bun 與 `tsx` 固定版本、只執行鎖定檔裡的套件，不在執行時下載最新版。採集類流程拆成兩個 job：採集與驗證為唯讀，只有開 PR 的 job 有寫入權限，且只複製資料檔、不執行套件。更新由 `.github/dependabot.yml` 每週開 PR。
- **額度保護**：本工作流程**絕不觸發** Cloudflare Pages 部署，可於日常開發與 PR 審查期間免費重複把關。

### 5.2 條件觸發正式部署（`.github/workflows/release-deploy.yml`）
- **觸發條件**：僅於推送版本標籤 `tags: ['v*']`（如 `v1.0.0`），或由開發者於 GitHub Actions 介面手動點選 `workflow_dispatch` 時啟動。
- **兩階段嚴格把關**：
  1. `verify-before-deploy`：完整執行所有單元測試、型別檢查與 `npm run build` 靜態匯出驗證；**任一項失敗立即中止，絕不進入部署階段**。
  2. `trigger-cloudflare-pages`：於前階段全數通過後，透過環境變數讀取 GitHub Secret `CF_PAGES_DEPLOY_HOOK`，驗證為 `https://` 後以安全 `POST` 呼叫 Cloudflare Pages Deploy Hook（全程靜默不輸出 Hook 網址，杜絕機密外洩至建置紀錄）；若尚未設定 Secret，則輸出清楚的一次性設定指引。

### 5.3 Cloudflare Pages 與 Workers 路徑監看配合建議
- **Cloudflare Pages（前端靜態站）**：建議關閉 `main` 分支自動建置，統一交由 `release-deploy.yml` 驗證通過後透過 Deploy Hook 觸發正式部署。
- **Cloudflare Workers Builds（`workers/air-cron/`）**：根目錄設定為 `workers/air-cron`，並於 Build Watch Paths 限定監看 `workers/air-cron/**`，以及 Worker 引用的 `lib/**` 與 `scripts/air-history-stats.mjs`，前端異動才不會無謂觸發重建。

---

## 6. SEO、結構化資料與 MIT 開源發布合規

- **SEO 與社群分享**：詳見 `docs/spec/seo.md` 長期規範；已完成 `/`、`/air`、`/power` 專屬 `metadata`、安全跳脫 Schema.org JSON-LD（含 `BreadcrumbList`）、`public/robots.txt` 與 `public/sitemap.xml`。
- **MIT 開源發布檔案**：備妥根目錄 `LICENSE`、`CONTRIBUTING.md`、`.github/ISSUE_TEMPLATE/data-correction.md`、`.github/ISSUE_TEMPLATE/advocacy-event.md`，並強化 `.gitignore` 與 `.env.example` 確保零機密外洩。
