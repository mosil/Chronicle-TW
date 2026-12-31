# 《島嶼編年史（Chronicle-TW）》長期 SEO 與搜尋能見度規範書

> 新增路由、縣市專頁或專題分冊前，**必須依本規範檢查 Metadata、Canonical、JSON-LD 與 Sitemap**。
> **語言規範**：所有標題、描述、結構化資料與社群分享文案一律採用**臺灣正體中文慣用詞**，並以「臺」字正規化縣市名稱。

---

## 1. 全站網址與多專頁架構規範

| 路由路徑 | 專冊定位 | 建議 `<title>` 格式 | 專屬社群封面（OG Image） | 備註 |
| :--- | :--- | :--- | :--- | :--- |
| `/` | 系列總入口《島嶼編年史》 | `島嶼編年史（Chronicle-TW）— 臺灣公共數據立體書視覺化系列` | `/og-chronicle.png`（1376×768） | 主品牌入口與書冊櫥窗 |
| `/air` | VOL. 01《島嶼氣息》 | `島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台 \| 島嶼編年史（Chronicle-TW）` | `/og-cover.jpg`（1200×630） | 承載三主分頁與 Step 6 電廠減煤 |
| `/power` | VOL. 02《島嶼電流》 | `島嶼電流 — 臺灣電力結構、日夜鴨子曲線與能源轉型立體圖譜 \| 島嶼編年史（Chronicle-TW）` | `/og-power.png`（1376×768） | 正式上線四主分頁電力立體圖譜（含歷史出力分析） |
| `/air/[county]`（規劃中） | 縣市空品獨立登陸頁 | `臺中市空氣品質即時與歷年趨勢（含中火減煤對照） \| 島嶼氣息` | `/og-cover.jpg`（未來可擴充縣市圖卡） | 第二波靜態預渲染長尾流量頁 |

三頁 OG 的分享圖一律寫主網域完整網址，宣告尺寸與實際圖檔相同。**不可改回相對路徑**，否則會套用 `metadataBase` 的網域，環境變數填錯時分享圖就會破圖。三頁均已完整呈現已上線之兩冊內容與五種世界觀主題。

### 品牌圖示與 Favicon 規範
- `app/layout.tsx` 指定 `/chronicle-icon.png` 為網站與 Apple 觸控圖示，另保留 `/app-icon.jpg` 備援。App Router 另有 `app/icon.png`（192×192）及 `app/apple-icon.png`（180×180），實際輸出須查建置結果。
- `metadataBase` 依序採用有效的 `NEXT_PUBLIC_SITE_URL`、`APP_URL`，最後用 `https://chronicle.tw`。它負責解析相對網址，各頁標準網址與分享圖固定使用主網域。

---

## 2. 網域整合、Canonical 與 301 轉址策略

1. **唯一標準主網域為 `https://chronicle.tw`**。首頁、空品、電力的 Canonical 依序為 `https://chronicle.tw/`、`https://chronicle.tw/air`、`https://chronicle.tw/power`。
2. **舊子網域須以 301 永久轉址**。以下是 Cloudflare Redirect Rules 的驗收目標，實際設定須另行核對。保留完整查詢參數，子路徑前只留一道斜線。

   | 舊網域 | 根路徑 `/` | 子路徑 `/x` | 含查詢參數 |
   | --- | --- | --- | --- |
   | `air.chronicle.tw` | `/air` | `/air/x` | `/?tab=terms&sub=trends` → `/air?tab=terms&sub=trends` |
   | `power.chronicle.tw` | `/power` | `/power/x` | `/?hour=09` → `/power?hour=09` |
   | `www.chronicle.tw` | `/` | `/x` | `/air?theme=castlevania` → `/air?theme=castlevania` |

   目標路徑均接在標準主網域後。`/x` 僅示意路徑保留方式。
3. **純淨網址、個人偏好隔離與純前端 Hash `#v=` 分享碼規範**
   - 日常導覽一律使用 `/`、`/air`、`/power`，嚴禁附加查詢參數或雜湊片段。探索狀態存於 React 與 `sessionStorage`。主題、色階、字級、圖層與 `rpgSubtitle` 存於 `localStorage`，嚴禁寫入分享碼。
   - 僅複製分享連結或從電力設施詳情卡、機組事件前往指定縣市空品趨勢時，才使用 `#v=`。`lib/shareCodec.ts` 以 UTF-8 和 URL-safe Base64 編碼，限英數、`-`、`_`，最長 512 字元。片段不傳至伺服器，不列入標準網址或網站地圖。
   - 產生分享碼時依分頁限制欄位。解碼器目前仍可能還原其他分頁的合法欄位。空品可帶縣市、時段、指標或任期等，不含自選月份清單。空品時段先保留原值，等遠端索引（必要時加上該年度索引）載入後再驗證。查無資料時改用最新時段並提示。電力即時頁可帶小時與縣市，轉型頁可帶兩個年份，不含觀測日期或機組事件篩選條件。
   - 載入時依序採用有效分享碼、舊版查詢參數、工作階段狀態、預設值。忽略損毀、超長或分頁無效的分享碼，其他非法欄位採預設值。保留舊版主題與色階參數相容性。還原後必須以 `history.replaceState` 清除查詢參數及片段，不新增返回紀錄。
   - `https://air-data.chronicle.tw` 僅供讀取靜態 JSON，不得列入 `sitemap.xml`。須以回應標頭或獨立 `robots.txt` 避免被當成一般網頁索引。

---

## 3. Schema.org 結構化資料（JSON-LD）藍圖

各頁面均以內嵌 `<script type="application/ld+json">` 輸出結構化資料，並強制以 `.replace(/</g, '\\u003c')` 安全跳脫，避免腳本標籤意外截斷：

| 頁面 | 已實作／規劃之 Schema 類型 | 核心欄位要求 |
| :--- | :--- | :--- |
| `/`（已上線） | `WebSite` + `CollectionPage` + `BreadcrumbList` | 宣告主站名稱、語言 `zh-Hant-TW`、出版者組織、`hasPart` 連結 `/air` 與 `/power` |
| `/air`（已上線） | `WebApplication` + `Dataset` + `BreadcrumbList` | 標註 `MIT` 程式碼授權、`OGDL 1.0` 資料授權、`temporalCoverage: 2008/2026`、9 項指標（含火力電廠年度用煤量） |
| `/power`（已上線） | `WebApplication` + `Dataset` + `BreadcrumbList` | 標註所屬 `WebSite`、5 大互動功能清單（含 16 座直讀電廠歷史出力分析）、台電與經濟部能源署公開資料集（`temporalCoverage: 2014/2026`）與兩層麵包屑路徑 |
| `/air/[county]`（規劃中） | `Place` + `Dataset` + `FAQPage` + `BreadcrumbList` | 針對「臺中市 PM2.5 近年改善多少？」「中火減煤與空品關聯為何？」等常見問題提供客觀數據摘要 |

`temporalCoverage` 表示整體資料集範圍。內建年度空品為 2008–2025，任期統計至 2025-12-31，示範逐日空品至 2026-11-30。減煤與能源轉型為 2014–2026 示範對照，2026 年含推估值。即時觀測以各自的來源時間為準。

---

## 4. 第二波擴充路線圖：`/air/[county]` 縣市靜態登陸頁

縣市專頁仍在規劃中。須維持 `output: 'export'`，以 `generateStaticParams()` 預先產生各縣市頁面。

1. **網址設計（英文拼音代碼，避免中文編碼過長）**：
   - 例：`/air/taipei`（臺北市）、`/air/taichung`（臺中市）、`/air/kaohsiung`（高雄市）、`/air/yunlin`（雲林縣）等。
2. **每頁專屬長尾關鍵字佈局**：
   - 標題涵蓋「`[縣市名]空氣品質`、`PM2.5 歷年趨勢`、`好空氣分數`」，若屬主要火力電廠所在縣市（臺中、高雄、雲林、新北）自動帶入「`電廠減煤與空品對照`」。
3. **內容差異化防重複原則**：
   - 每頁須在靜態 HTML（SSG）中直接輸出該縣市近十年 PM2.5 均值、TEDS 13.0 點／線／面源比例、鄰近電廠減煤數據與代表事件摘要，確保搜尋引擎爬蟲無需等待客戶端互動即可讀到完整在地資訊。
   - 頁面底部提供「相鄰縣市空品比對」與「返回全臺地圖」內部連結，強化網站內鏈結構。

---

## 5. Core Web Vitals、靜態匯出效能與上線檢核表

### 5.1 技術效能守則
- **LCP（最大內容繪製）**。首頁主圖加上 `priority`，其他封面依位置決定，目前第二冊封面未加。字型須用標準 Google Fonts `<link>`、`preconnect`、`display=swap`，備用字型為 PingFang TC 與 Microsoft JhengHei。
- **CLS（累計版面位移）**。圖片容器須預留比例或尺寸。首頁主圖依斷點採 16:10、16:9 或自動比例（最小高度 400px）。縣市比較卡最小高度 68px，可隨內容增高。實際位移須量測。導覽列嚴禁出現垂直捲軸。
- **靜態匯出相容性**：嚴格維持 `next.config.ts` 之 `output: 'export'` 與 `images: { unoptimized: true }`，確保每次建置皆於 `out/` 產出獨立靜態 HTML（`index.html`、`air.html`、`power.html`）。

### 5.2 新頁面上線前強制檢核清單
- [ ] 已於該頁 `page.tsx` 設定專屬 `metadata`（`title`、`description`、`alternates.canonical`、`openGraph`、`twitter`）。
- [ ] `openGraph.images` 與 `twitter.images` 對應檔案確實存在於 `public/`，新圖須為 `1200×630` 或等比橫幅。核對實際像素、比例、社群裁切與 metadata 宣告，逐項記錄現有差異。
- [ ] 已嵌入安全跳脫（`.replace(/</g, '\\u003c')`）之 Schema.org JSON-LD，且包含正確 `BreadcrumbList`。
- [ ] 已將新路由加入 `public/sitemap.xml`，並確認 `public/robots.txt` 指向 `https://chronicle.tw/sitemap.xml`。
- [ ] 已於 Cloudflare Pages 上線後，透過 **Google Search Console** 提交 Sitemap、驗證 **Rich Results Test**（複合式搜尋結果測試）與 **OpenGraph 社群預覽檢查**（Facebook / LINE / X）。
