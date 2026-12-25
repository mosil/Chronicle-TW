# AGENTS.md — 《島嶼編年史（Chronicle-TW）》跨模型開發協作準則

本檔案為所有開啟本專案之 AI 開發助理（Gemini、Claude、Codex、Cursor 等）與工程師的共同最高指導原則。開始檢視或修改任何程式碼前，請先閱讀本指南並嚴格遵守。

---

## 1. 專案定位與實際目錄結構

- **系列名稱**：《島嶼編年史（Chronicle-TW）》— 臺灣公共數據立體書視覺化系列
  - `/`：系列總入口《島嶼編年史》（書冊櫥窗）
  - `/air`：VOL. 01《島嶼氣息》— 臺灣空品立體紙雕視覺化與時空比對平台（完整上線）
  - `/power`：VOL. 02《島嶼電流》— 臺灣電力結構、日夜鴨子曲線與能源轉型立體圖譜（完整上線）
- **核心架構**：Next.js 15（App Router，純靜態匯出 `output: 'export'` ＋ `images: { unoptimized: true }`）+ React 19 + TypeScript 5.9 + Tailwind CSS v4 + `taiwan-atlas` + `d3-geo` + `topojson-client` + `roughjs` + `lucide-react`
- **套件鎖定檔**：`bun.lock`（亦相容 Node.js >= 20 與 npm 指令）
- **重要目錄對照（本專案「沒有 `src/` 目錄」）**：
  - `app/`：Next.js 多專頁路由進入點（`layout.tsx`、`page.tsx`、`air/page.tsx`、`power/page.tsx`、`globals.css`）
  - `components/`：共用麵包屑書目導覽列（`ChronicleHeader.tsx`，含三段長者友善字級切換器與資料驅動世界觀下拉畫廊選單）、高對比凹槽托盤子分頁列（`VolumeSubTabs.tsx`）、漸進式收合說明元件（`ExpandableNote.tsx`）、系列首頁與全域持久三段式 3D 翻書轉場（`ChronicleHomeHub.tsx`、`BookFlipProvider.tsx`、`BookFlipTransition.tsx`）、主題專屬插畫（`StorybookIllustrations.tsx`、`WuxiaIllustrations.tsx`、`XianxiaIllustrations.tsx`）、《島嶼電流》三主分頁互動元件（`PowerAtlas.tsx`、`PowerTaiwanMap.tsx`、`DuckCurveChart.tsx`、`PowerTransitionPanel.tsx`、`PowerChroniclePanel.tsx`），以及《島嶼氣息》全部互動 UI 元件（三主分頁、立體紙雕地圖與動靜分離銳利向量點擊縣市居中放大聚焦、拉簾對比、任期對決、歷年年度趨勢、電廠減煤疊加、偵探面板、公式手札彈出視窗）
  - `hooks/`：共用 React Hooks（`useWorldTheme.ts`、`useFontScale.ts`、`use-mobile.ts`）
  - `lib/`：純 TypeScript 邏輯（`types.ts`、`themes.ts`、`themeCovers.ts`、`bookFlip.ts`、`preferences.ts`、`shareCodec.ts`、`air-quality.ts`、`healthMetrics.ts`、`analytics.ts`、`yearlyTrends.ts`、`powerPlantHistory.ts`、`power.ts`、`advocacy.ts`、`map-geometry.ts`、`dataset.ts`）與 `*.test.ts` 單元測試
  - `public/`：品牌與五世界觀動態封面／分享圖（`og-chronicle*.png`、`og-cover.jpg`、`og-air-*.png`、`og-power*.png`、`chronicle-icon.png`、`app-icon.jpg`）、`robots.txt`、`sitemap.xml`，以及 `public/data/` 靜態預聚合 JSON（`index.json`、`daily/`、`aggregates/`、`factors/`、`events/`、`power/`）
  - `scripts/`：離線資料建置、官方歷年 CSV 清洗轉檔、真實連結查核、每週新聞採集與歷史回補升級程式（`build-seed-data.mjs`、`build-terms-data.mjs`、`import-moenv-history.mjs`、`air-history-tables.mjs`、`air-history-stats.mjs`、`import-power-history.mjs`、`verify-advocacy-links.mjs`、`scout-advocacy-news.mjs`、`backfill-advocacy-events.mjs`）
  - `workers/air-cron/`：獨立純 Cloudflare Workers 定期排程子專案（同步環境部空品與台電即時電力雙管線，採獨立錯誤隔離；含 `wrangler.toml`、`wrangler.toml.example`、`src/index.ts`；已於根目錄 `tsconfig.json` `exclude` 隔離，不影響 Next.js 建置）
  - `docs/spec/`：分階段與分主題之完整系統規格書（含 `seo.md` 長期 SEO 規範與 `accessibility.md` 長期無障礙／長者友善／低認知負荷規範）
  - `.agents/skills/env-check/SKILL.md`：跨電腦安全透明環境檢查指南

---

## 2. 不可違反的強制鐵則

1. **語言規範（最高優先）**：
   - 全站介面文案、註解、規格書、說明手冊與回覆內容，一律使用**臺灣正體中文慣用詞**（如：技術架構、目前、彈出視窗、側邊面板、醒目顯示、滑鼠移至、載入、快取、預設、檔案、介面、連結／網址、元件、專案、拉簾）。
   - 嚴禁夾雜中國大陸用語。
   - 縣市名稱一律以「**臺**」字正規化（臺北市、臺中市、臺南市、臺東縣）。
2. **禁止更換底圖引擎與靜態匯出設定**：
   - 必須持續使用本機離線 `taiwan-atlas` + `d3-geo` + `topojson-client` + `roughjs` 繪製立體紙雕向量地圖；**嚴禁**改用 Leaflet、Google Maps 圖磚底圖，亦不可於前端即時向外部網址抓取 TopoJSON。
   - 必須維持 `next.config.ts` 之 `output: 'export'`、`images: { unoptimized: true }`，以及 `app/layout.tsx` 採用標準 Google Fonts `<link>`（禁止改回 `next/font/google`，避免 Cloudflare Pages 建置中文字型切片失敗）。
3. **保護已完成階段功能（變更前須確認）**：
   - 全階段功能（Step 1 立體紙雕地圖與「動靜分離」GPU 420ms 轉場 ➔ 靜止寫入真實 SVG `viewBox` 銳利向量重繪之點擊縣市平滑居中放大聚焦、行動輕量化零閃爍、Map Bottom HUD 底部摘要條與可點擊動態角色／測站／電廠詳情氣泡卡、Step 2 任期對決與成因偵探、Step 2.5 生活體感首頁、Step 3 純 Cloudflare 排程與歷史 CSV 轉檔、防快取 `{ cache: 'no-store' }` 與自動鎖定最新觀測時間／誠實標示 `seed` vs `live`、Step 4 雙世界觀主題與生態／靈體特效、Step 5 環團空污事件編年史、Step 5.5 歷年年度趨勢複合圖、Step 6 火力電廠減煤與煤質改善對照、Step 7 VOL. 02《島嶼電流》全臺電力結構與能源轉型立體圖譜、Step 8 即時電力 R2 排程與能源署轉檔、全域持久 FLIP 三段式精裝立體書 3D 翻書轉場、麵包屑書目下拉切換器、WCAG AA+ 高對比凹槽子分頁列、長者友善三段字級切換與 ADHD／閱讀障礙低認知負荷精簡文案／漸進收合、拉簾時間控制卡防溢出與自動換行小時列，以及個人偏好 `localStorage` 持久化與純前端 Hash `#v=` 精簡分享碼機制）皆已完成並通過測試。
   - **未經使用者明確同意，禁止擅自刪除、簡化或更動已完成階段的核心互動、視覺紙雕風格、全域 `BookFlipProvider` 零切片 FLIP 翻書轉場、動靜分離銳利向量點擊縣市平滑居中放大聚焦（轉場中以 GPU `translate3d/scale` 420ms 鎖定 60fps、靜止瞬間寫入真實 `viewBox` 並釋放 `transform: none` 與 `will-change: auto` 實現 100% 原生銳利向量重繪；維持 55%–65% 主角比例、非選中 `0.26` 退淡、主角特效與風場保證、底部 HUD 摘要條、動態角色／測站／電廠可點擊詳情氣泡卡及四種還原操作）、全站長者友善字級切換（`標準`/`大字`/`特大` 僅存 `localStorage`）與 `ExpandableNote` 漸進式收合、防快取 `{ cache: 'no-store' }` 自動鎖定最新觀測時間與誠實 `示範觀測基準`／`今日即時觀測` 標示、高對比凹槽子分頁規格、導覽列零垂直捲軸防呆、拉簾卡片防溢出排版守則、純淨網址與純前端 `#v=` URL-safe Base64 分享碼規範（不進伺服器、不影響 SEO、排除 `theme`/`palette`/`fontScale`、載入還原後以 `history.replaceState` 自動清回乾淨路徑）或舊版 querystring 分享網址向下相容性**。
4. **多專頁 SEO 與無障礙／長者友善／低認知負荷強制檢核（與 `seo.md` 同等級）**：
   - 往後**每新增任何新路由、新專題分冊或縣市登陸頁時，必須先查閱 `docs/spec/seo.md`**，完整設定該頁專屬 `metadata`、`alternates.canonical`、OpenGraph 圖卡、安全跳脫之 Schema.org JSON-LD（含 `BreadcrumbList`）並同步更新 `public/sitemap.xml`。
   - 往後**每新增或改寫任何元件、版面與文案時，必須先查閱 `docs/spec/accessibility.md`**，嚴守 `rem` 基準字級底線（內文 15–16px、次要標籤最低 13px，禁用 `text-[10px]`/`text-[11px]`）、支援 `標準`/`大字`/`特大`（125% 零破版與零水平捲軸）、結論先行精簡文案、長文改採 `ExpandableNote` 漸進收合、全面靠左對齊（禁用 `text-justify`）且禁用中文 `italic`。
5. **雙軌授權與開源資安**：
   - 本專案原始碼採 **MIT License**；新增任何相依套件前須確認授權與 MIT 相容（MIT、ISC、Apache-2.0、BSD），禁止引入 GPL 套件。
   - 政府開放資料須註明出處並遵守「政府資料開放授權條款-第 1 版 (OGDL 1.0)」。
   - **嚴禁**在程式碼、設定檔（含 `workers/air-cron/wrangler.toml`）、規格書或 Git 提交紀錄中寫入任何真實 `account_id`、API Key、私鑰或機密憑證；範例設定一律僅放置於 `.env.example`（留空或假字串）。
6. **禁止模型憑空推估新聞文章 ID 網址（事實查核鐵則）**：
   - 編輯或新增 `public/data/events/advocacy_events.json` 時，**嚴禁憑空推測單篇新聞編號網址**（如 `/node/112299`、`/article/335449`、`/.../201712170123.aspx`）。
   - 凡未經實測 HTTP 200 與標題關鍵詞比對之事件，一律須標記 `linkVerified: false` 並採用 `buildMediaSearchUrl()` 媒體站內檢索連結；僅於通過 `npm run verify:links` 驗證後方可標註 `linkVerified: true`。
   - `.github/workflows/advocacy-backfill-pr.yml` 與 `.github/workflows/weekly-advocacy-scout.yml` 僅能於暫存分支上寫入「已實測通過 HTTP 200 與網頁 `<title>` 核對」之紀錄，並於通過 `npm run verify:links` 與單元測試後開立 Pull Request 供維護者人工合併，**嚴禁自動直推 `main` 分支**。
7. **環境操作透明原則**：
   - 協助開發者於新電腦檢查或建立開發環境時，必須先執行純唯讀檢查並列出完整計畫，**未經使用者明確確認前不得自動安裝套件或修改系統設定**。
8. **驗證紀律**：
   - 若涉及邏輯或介面變更，送出前須執行連結查核（`npm run verify:links`）、單元測試（`npx --yes tsx --test lib/*.test.ts` 或對應 `bun test`）、型別與靜態匯出建置（`npm run build` / `bun run build`，確認 `out/` 順利產出）與程式碼規範檢查（`npm run lint`）。

---

## 3. 依任務快速查閱索引

| 任務類型 | 請優先查閱之規格檔案 |
| :--- | :--- |
| 了解系列全貌、多專頁架構、用語對照與進度總覽 | `docs/spec/README.md` |
| 新增路由、專冊、縣市頁或檢查 Metadata／JSON-LD／Canonical | `docs/spec/seo.md` |
| 長者友善大字級系統、ADHD／閱讀障礙精簡文案與無障礙檢核 | `docs/spec/accessibility.md` |
| 查閱 JSON 資料格式（含 Step 6 電廠減煤與 Step 7 電力資料）與健康換算公式 | `docs/spec/data-schema.md` |
| 維運熱／冷索引分層、雙時間戳記新鮮度監控與自動巡檢排程 | `docs/spec/data-freshness-and-tiering.md` |
| 維運空品成因預報、CEMS 煙囪雙聚合與三層歸因引擎 | `docs/spec/air-attribution-and-cems.md` |
| 維護預設主題 A（復古木桌立體書紙雕） | `docs/spec/themes/01-papercraft.md` |
| 維護主題 B（惡靈風・暗黑古堡古墓） | `docs/spec/themes/02-castlevania.md` |
| 維護主題 C（童話繪本・2D 霧面水粉插畫與繪本小精靈） | `docs/spec/theme-storybook.md` |
| 維護主題 D（水墨江湖・宋明宣紙青綠山水與世界觀下拉畫廊選單） | `docs/spec/theme-wuxia.md` |
| 維護主題 E（仙俠御劍・青黛玄天雲海與碧玉浮空仙山） | `docs/spec/theme-xianxia.md` |
| 檢視已完成之 Step 1 / Step 2 / Step 2.5 規格 | `docs/spec/steps/step-1-core-map.md`、`step-2-terms-detective.md`、`step-2.5-home-ux.md` |
| 維運 Step 3（純 Cloudflare Workers 排程、R2 與歷年 CSV 轉檔） | `docs/spec/steps/step-3-etl-cloudflare.md` |
| 維運 Step 4（多世界觀主題引擎與生態／靈體特效） | `docs/spec/steps/step-4-world-themes.md` |
| 維運 Step 5 / Step 5.5 / Step 6（環團編年史、年度趨勢、電廠減煤對照） | `docs/spec/steps/step-5-advocacy-events.md`、`step-5.5-yearly-trends.md`、`step-6-power-air-impact.md` |
| 維運 Step 7（VOL. 02《島嶼電流》）與 Step 8（即時電力 R2 排程與能源署轉檔） | `docs/spec/steps/step-7-island-power.md`、`step-8-power-etl.md` |
| 維運底部短訊列（島嶼短訊）與短訊資料格式 | `docs/spec/news-ticker.md` |
| 新電腦環境檢查與安全啟動 | `.agents/skills/env-check/SKILL.md` |
