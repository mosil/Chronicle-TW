# 《島嶼編年史（Chronicle-TW）》長期 SEO 與搜尋能見度規範書

> **定位與強制原則**：本檔案為《島嶼編年史》全站與未來各分冊專頁（`VOL. 01 島嶼氣息`、`VOL. 02 島嶼電流` 及後續公共數據專題）的長期 SEO 基準文件。**往後每新增任何新路由、新縣市專頁或新主題分冊時，開發者與 AI 助理皆須先行對照本文件完成 Metadata、Canonical、JSON-LD 與 Sitemap 檢查。**
> **語言規範**：所有標題、描述、結構化資料與社群分享文案一律採用**臺灣正體中文慣用詞**，並以「臺」字正規化縣市名稱。

---

## 1. 全站網址與多專頁架構規範

| 路由路徑 | 專冊定位 | 建議 `<title>` 格式 | 專屬社群封面（OG Image） | 備註 |
| :--- | :--- | :--- | :--- | :--- |
| `/` | 系列總入口《島嶼編年史》 | `島嶼編年史（Chronicle-TW）— 臺灣公共數據立體書視覺化系列` | `/og-chronicle.png`（1200×630） | 主品牌入口與書冊櫥窗 |
| `/air` | VOL. 01《島嶼氣息》 | `島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台 \| 島嶼編年史（Chronicle-TW）` | `/og-cover.jpg`（1200×630） | 承載三主分頁與 Step 6 電廠減煤 |
| `/power` | VOL. 02《島嶼電流》 | `島嶼電流 — 臺灣電力結構、日夜鴨子曲線與能源轉型立體圖譜 \| 島嶼編年史（Chronicle-TW）` | `/og-power.png`（1200×630） | 正式上線三主分頁電力立體圖譜 |
| `/air/[county]`（規劃中） | 22 縣市空品獨立登陸頁 | `臺中市空氣品質即時與歷年趨勢（含中火減煤對照） \| 島嶼氣息` | `/og-cover.jpg`（未來可擴充縣市圖卡） | 第二波靜態預渲染長尾流量頁 |

### 品牌圖示與 Favicon 規範
- 全站預設 Favicon 與 Apple Touch Icon 採用 `public/chronicle-icon.png`（胡桃木立體書縮圖），並保留 `public/app-icon.jpg` 作為備援。
- `app/layout.tsx` 維持 `metadataBase` 預設回退至 `https://chronicle.tw`（可由 `NEXT_PUBLIC_SITE_URL` 覆寫），確保靜態匯出（`output: 'export'`）時所有 OG 圖片路徑皆自動解析為完整絕對網址。

---

## 2. 網域整合、Canonical 與 301 轉址策略

為避免 `chronicle.tw` 與各專題子網域之間產生重複內容（Duplicate Content）分散搜尋權重，統一採用「**主網域路徑收斂**」原則：

1. **主標準網址（Canonical Host）**：一律以 `https://chronicle.tw` 為唯一標準主網域：
   - 首頁 Canonical：`https://chronicle.tw/`
   - 空品專頁 Canonical：`https://chronicle.tw/air`
   - 電力專頁 Canonical：`https://chronicle.tw/power`
2. **舊子網域 301 永久轉址規則（於 Cloudflare Redirect Rules 設定）**：
   - `https://air.chronicle.tw/*` → `301` 轉址至 `https://chronicle.tw/air$1`（保留完整查詢參數如 `?tab=terms&sub=trends&county=臺中市` 與 `?theme=castlevania`）。
   - `https://power.chronicle.tw/*` → `301` 轉址至 `https://chronicle.tw/power$1`。
   - `https://www.chronicle.tw/*` → `301` 轉址至 `https://chronicle.tw/$1`。
3. **純淨網址、個人偏好隔離與純前端 Hash `#v=` 分享碼規範**：
   - **日常瀏覽 100% 純淨路徑**：個人視覺偏好（`theme`、`palette`、地圖圖層開關、`rpgSubtitle`）全面改存 `localStorage` 跨頁記憶，日常探索狀態改由 React 狀態與 `sessionStorage` 暫存；跨頁連結與導覽列一律使用純淨路徑（`/`、`/air`、`/power`），**平時絕不出現 `?` 查詢參數或 `#` 雜湊片段**。
   - **純前端 Hash `#v=` 精簡壓縮分享碼（零 querystring、不進伺服器、零 SEO 干擾）**：僅當使用者點擊「複製分享連結」（或由 `/power` 機組編年史一鍵跨冊跳轉至 `/air` 指定縣市趨勢）時，由 `lib/shareCodec.ts` 將比對狀態濃縮為短鍵物件（嚴格排除個人偏好 `theme` 與 `palette`），以支援 UTF-8 正體中文之 **URL-safe Base64**（僅含 `[A-Za-z0-9-_]`，無 `+`、`/`、`=` 或 `%E8%87%BA` 亂碼）組裝為 `https://chronicle.tw/air#v=<精簡編碼>` 或 `https://chronicle.tw/power#v=<精簡編碼>`。由於 `#fragment` 不會送往伺服器，亦不會被搜尋引擎視為重複網址，徹底杜絕索引污染。
   - **落地自動還原與清理（向下相容舊版 querystring）**：訪客開啟含 `#v=` 之分享連結（或舊版 `?tab=...`、`?theme=...` 連結）進入時，前端於初次掛載立即解析還原該比對視圖（遇損毀、超長或非法欄位值安全忽略並回退預設值），隨即呼叫 `window.history.replaceState(null, '', window.location.pathname)` 將網址列靜默整理回純淨 Canonical 路徑（不新增返回紀錄）。
   - 資料儲存子網域 `https://air-data.chronicle.tw` 僅供靜態 JSON 讀取，不納入 `sitemap.xml`，並於回應標頭或獨立 `robots.txt` 避免被當成一般網頁索引。

---

## 3. Schema.org 結構化資料（JSON-LD）藍圖

各頁面均以內嵌 `<script type="application/ld+json">` 輸出結構化資料，並強制以 `.replace(/</g, '\\u003c')` 安全跳脫，避免腳本標籤意外截斷：

| 頁面 | 已實作／規劃之 Schema 類型 | 核心欄位要求 |
| :--- | :--- | :--- |
| `/`（已上線） | `WebSite` + `CollectionPage` + `BreadcrumbList` | 宣告主站名稱、語言 `zh-Hant-TW`、出版者組織、`hasPart` 連結 `/air` 與 `/power` |
| `/air`（已上線） | `WebApplication` + `Dataset` + `BreadcrumbList` | 標註 `MIT` 程式碼授權、`OGDL 1.0` 資料授權、`temporalCoverage: 2008/2026`、9 項觀測指標（含火力電廠年度用煤量） |
| `/power`（已上線） | `WebApplication` + `Dataset` + `BreadcrumbList` | 標註所屬 `WebSite`、4 大互動功能清單、台電與經濟部能源署公開資料集（`temporalCoverage: 2014/2026`）與兩層麵包屑路徑 |
| `/air/[county]`（第二波） | `Place` + `Dataset` + `FAQPage` + `BreadcrumbList` | 針對「臺中市 PM2.5 近年改善多少？」「中火減煤與空品關聯為何？」等常見問題提供客觀數據摘要 |

---

## 4. 第二波擴充路線圖：`/air/[county]` 22 縣市靜態登陸頁

由於本專案採用 Next.js `output: 'export'` 純靜態匯出，極適合透過 `generateStaticParams()` 預先產生全臺 22 縣市專屬靜態頁面（零伺服器運算成本，Cloudflare Pages 邊緣快取秒開）：

1. **網址設計（英文拼音代碼，避免中文編碼過長）**：
   - 例：`/air/taipei`（臺北市）、`/air/taichung`（臺中市）、`/air/kaohsiung`（高雄市）、`/air/yunlin`（雲林縣）等 22 頁。
2. **每頁專屬長尾關鍵字佈局**：
   - 標題涵蓋「`[縣市名]空氣品質`、`PM2.5 歷年趨勢`、`好空氣分數`」，若屬主要火力電廠所在縣市（臺中、高雄、雲林、新北）自動帶入「`電廠減煤與空品對照`」。
3. **內容差異化防重複原則**：
   - 每頁須在靜態 HTML（SSR/SSG）中直接輸出該縣市近十年 PM2.5 均值、TEDS 13.0 點／線／面源比例、鄰近電廠減煤數據與代表事件摘要，確保搜尋引擎爬蟲無需等待客戶端互動即可讀到完整在地資訊。
   - 頁面底部提供「相鄰縣市空品比對」與「返回全臺地圖」內部連結，強化網站內鏈結構。

---

## 5. Core Web Vitals、靜態匯出效能與上線檢核表

### 5.1 技術效能守則
- **LCP（最大內容繪製）**：封面大圖（`/og-chronicle.png`、`/og-power.png`）於上方主視覺區塊加註 `priority`，避免延遲載入；字型採標準 Google Fonts `<link>` 搭配 `preconnect` 與 `display=swap`，並備妥臺灣系統字型（`"PingFang TC", "Microsoft JhengHei"`）防止排版閃爍。
- **CLS（累計版面位移）**：所有圖片均固定 `aspect-[16/9]` 或明確 `width / height`；導覽列嚴格禁用垂直捲軸（`overflow-y-hidden`）；縣市提示卡採固定高度容器（Zero-CLS）。
- **靜態匯出相容性**：嚴格維持 `next.config.ts` 之 `output: 'export'` 與 `images: { unoptimized: true }`，確保每次建置皆於 `out/` 產出獨立靜態 HTML（`index.html`、`air.html`、`power.html`）。

### 5.2 新頁面上線前強制檢核清單
- [ ] 已於該頁 `page.tsx` 設定專屬 `metadata`（`title`、`description`、`alternates.canonical`、`openGraph`、`twitter`）。
- [ ] `openGraph.images` 與 `twitter.images` 對應檔案確實存在於 `public/`，且解析度為 `1200×630`（或等比橫幅）。
- [ ] 已嵌入安全跳脫（`.replace(/</g, '\\u003c')`）之 Schema.org JSON-LD，且包含正確 `BreadcrumbList`。
- [ ] 已將新路由加入 `public/sitemap.xml`，並確認 `public/robots.txt` 指向 `https://chronicle.tw/sitemap.xml`。
- [ ] 已於 Cloudflare Pages 上線後，透過 **Google Search Console** 提交 Sitemap、驗證 **Rich Results Test**（複合式搜尋結果測試）與 **OpenGraph 社群預覽檢查**（Facebook / LINE / X）。
