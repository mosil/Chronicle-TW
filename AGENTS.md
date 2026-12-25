# AGENTS.md — 《島嶼編年史（Chronicle-TW）》跨模型開發協作準則

本檔案為所有開啟本專案之 AI 開發助理（Gemini、Claude、Codex、Cursor 等）與工程師的共同最高指導原則。開始檢視或修改任何程式碼前，請先閱讀本指南並嚴格遵守。

---

## 1. 專案定位與實際目錄結構

- **系列名稱**：《島嶼編年史（Chronicle-TW）》— 臺灣公共數據立體書視覺化系列
  - `/`：系列總入口《島嶼編年史》（書冊櫥窗）
  - `/air`：VOL. 01《島嶼氣息》— 臺灣空品立體紙雕視覺化與時空比對平台（已上線）
  - `/power`：VOL. 02《島嶼電流》— 臺灣電力結構、日夜鴨子曲線與能源轉型立體圖譜（已上線）
- **核心架構**：Next.js 15（App Router，純靜態匯出 `output: 'export'` ＋ `images: { unoptimized: true }`）+ React 19 + TypeScript 5.9 + Tailwind CSS v4 + `taiwan-atlas` + `d3-geo` + `topojson-client` + `roughjs` + `lucide-react`
- **開發環境**建議使用 Node.js 22.x（Wrangler 至少需 22.12.0）與 Bun 1.5.0。根目錄用 `bun.lock`，Worker 另用 `package-lock.json`。
- **重要入口**（完整清單見 [規格總覽](docs/spec/README.md)）
  - `app/` 放三條路由、根版面與全域樣式。Next.js 根目錄沒有 `src/`。
  - `components/` 從 `ChronicleHomeHub.tsx`、`AirQualityAtlas.tsx`、`PowerAtlas.tsx` 進入，兩冊共用 `ChronicleHeader.tsx`、`DataFreshnessBadge.tsx` 與全站 `NewsTicker.tsx`。
  - `hooks/` 管理主題、字級、行動版與新任期進度。`lib/` 負責資料讀取、統計、歸因、地圖、分享碼及單元測試。
  - `public/` 放圖像、網站地圖與 `data/` 內建資料。`scripts/` 負責 CSV／ODS 匯入、年報核對、測站日資料接續、電力轉檔、巡檢與新聞查核。
  - `workers/air-cron/src/index.ts` 是排程入口。Worker 有獨立套件與型別設定，共用根目錄部分 `lib/`、`scripts/` 模組。
  - `.github/workflows/` 放品質檢查、巡檢、新聞維護與選用部署流程。`docs/spec/` 放規格，`.agents/skills/env-check/SKILL.md` 說明環境檢查。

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
   - **未經使用者明確同意，禁止擅自刪除、簡化或更動任何已完成階段的核心互動、紙雕風格與下列功能。** 驗證結果以對應提交的 CI 紀錄為準。
   - Step 1 保留立體紙雕地圖、單時／並排／拉簾比較、行動版輕量化與零閃爍要求與四種還原操作。點擊縣市須平滑置中放大。動靜分離轉場以 GPU `translate3d/scale` 執行 420ms，目標每秒 60 個影格。靜止後寫入實際 SVG `viewBox`，設 `transform: none`、`will-change: auto`，以原生向量銳利重繪。維持主角占比 55%–65%、未選縣市透明度 0.26、主角特效與風場、底部 HUD 摘要條，以及動態角色／測站／電廠可點擊的詳情氣泡卡。
   - Step 2、2.5、5、5.5、6 保留任期空品比較、官方歷年資料重算與完整度檢查、新任期累積進度、生活體感首頁、天氣卡、分區預報歸因、縣市向量風向、成因偵探、環團事件編年史、歷年年度趨勢複合圖、電廠減煤與煤質改善對照。
   - Step 3、7、8 保留 Cloudflare 排程、歷史 CSV／ODS 轉檔、分層索引、資料巡檢、電力結構與能源轉型立體圖譜、即時電力 R2 同步及能源署轉檔。每小時分開處理空品、電力、預報與固定污染源監測。每月彙整測站日資料並更新索引。
   - 即時資料保留 `{ cache: 'no-store' }`。空品頁無傳入分享狀態且使用者尚未自行選時才自動選最新觀測。電力頁載入 `live` 快照後，若連結未指定小時且日檔有資料，就選最後一個時段。必須如實區分 `seed` 與 `live`，保留「示範觀測基準」「今日即時觀測」、來源更新時間、同步時間、延遲原因與備援提示。
   - Step 4 保留五種主題、生態／靈體等特效、全域 `BookFlipProvider` 跨頁持續的零切片三段式 FLIP 立體翻書轉場、麵包屑書目與主題下拉選單、WCAG AA 以上（正文與關鍵狀態 AAA）高對比凹槽子分頁、島嶼短訊、導覽列零垂直捲軸、拉簾時間卡防溢出與小時列自動換行。
   - 保留長者友善三段字級（標準／大字／特大）、ADHD 與閱讀障礙友善的精簡文案及 `ExpandableNote` 漸進收合。個人偏好存 `localStorage`，字級僅存於此。日常網址保持純淨。純前端 `#v=` 分享碼採 URL-safe Base64，不送至伺服器、不影響 SEO，排除 `theme`、`palette`、`fontScale` 等偏好。須相容舊版查詢參數，還原後以 `history.replaceState` 清回乾淨路徑。
4. **多專頁 SEO 與無障礙／長者友善／低認知負荷強制檢核（與 `seo.md` 同等級）**：
   - 往後**每新增任何新路由、新專題分冊或縣市登陸頁時，必須先查閱 `docs/spec/seo.md`**，完整設定該頁專屬 `metadata`、`alternates.canonical`、OpenGraph 圖卡、安全跳脫之 Schema.org JSON-LD（含 `BreadcrumbList`）並同步更新 `public/sitemap.xml`。
   - 往後**每新增或改寫任何元件、版面與文案時，必須先查閱 `docs/spec/accessibility.md`**，嚴守 `rem` 基準字級底線（內文 15–16px、次要標籤最低 13px，禁用 `text-[10px]`/`text-[11px]`）、支援 `標準`/`大字`/`特大`（125% 零破版與零水平捲軸）、結論先行精簡文案、長文改採 `ExpandableNote` 漸進收合、全面靠左對齊（禁用 `text-justify`）且禁用中文 `italic`。
5. **雙軌授權與開源資安**：
   - 本專案原始碼採 **MIT License**；新增任何相依套件前須確認授權與 MIT 相容（MIT、ISC、Apache-2.0、BSD），禁止引入 GPL 套件。
   - 政府開放資料須註明出處並遵守「政府資料開放授權條款-第 1 版 (OGDL 1.0)」。
   - **嚴禁**在程式碼、設定檔（含 `workers/air-cron/wrangler.toml`）、規格書或 Git 提交紀錄中寫入任何真實 `account_id`、API Key、私鑰或機密憑證；前端環境變數範例僅放在 `.env.example`，Worker 設定範例僅放在 `workers/air-cron/wrangler.toml.example`。機密欄位只能留空或用假字串。Worker 本機機密放在未納入版控的 `workers/air-cron/.dev.vars`，正式環境使用 Worker Secret。
6. **禁止模型憑空推估新聞文章 ID 網址（事實查核鐵則）**：
   - 編輯或新增 `public/data/events/advocacy_events.json` 時，**嚴禁憑空推測單篇新聞編號網址**（如 `/node/112299`、`/article/335449`、`/.../201712170123.aspx`）。
   - 候選直連須實測取得 HTTP 200，且網頁 `<title>` 須符合至少一個關鍵詞。任一條件未達成，一律標記 `linkVerified: false`，以 `buildMediaSearchUrl()` 產生限定可信媒體網域的 Google 搜尋連結。
   - `npm run verify:links` 略過未驗證與已失效原文的網路請求。候選直連必須先另行通過上述實測，才能在暫存資料標為 `true`。**只有再通過 `npm run verify:links` 才可提交已驗證標記。** 原文失效須保留原查核紀錄，標記 `linkDead: true`，改連 `archiveUrl`，無備份則隱藏。
   - `.github/workflows/advocacy-backfill-pr.yml` 與 `.github/workflows/weekly-advocacy-scout.yml` 只能在暫存分支新增或升級已實測通過 HTTP 200 與標題核對的報導。失效連結、備份及短訊異動同樣限暫存分支。必須通過 `npm run verify:links` 與單元測試，才可建立或更新 PR 供維護者人工合併。**嚴禁自動直推 `main` 分支**。
7. **環境操作透明原則**：
   - 協助開發者於新電腦檢查或建立開發環境時，必須先執行純唯讀檢查並列出完整計畫，**未經使用者明確確認前不得自動安裝套件或修改系統設定**。
8. **驗證紀律**：
   - 涉及邏輯或介面變更，送出前必須執行 `npm run verify:links`、`npm run lint`，並完成 `.github/workflows/ci-quality.yml` 的全部檢查。
   - 根目錄依 `bun install --frozen-lockfile` 安裝後，執行 `npx --no-install tsx --test lib/*.test.ts workers/air-cron/src/index.test.ts scripts/check-freshness.test.ts` 與 `npx --no-install tsc --noEmit`。
   - 在 `workers/air-cron/` 執行 `npm ci --ignore-scripts`、`npm run typecheck`。回到根目錄執行 `npm run build`，必須確認 `out/index.html`、`out/air.html`、`out/power.html` 均已產出。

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
| 維護預設主題 A（立體紙雕） | `docs/spec/themes/01-papercraft.md` |
| 維護主題 B（惡靈古堡） | `docs/spec/themes/02-castlevania.md` |
| 維護主題 C（童話繪本・2D 霧面水粉插畫與繪本小精靈） | `docs/spec/theme-storybook.md` |
| 維護主題 D（水墨江湖・宋明宣紙青綠山水與世界觀下拉畫廊選單） | `docs/spec/theme-wuxia.md` |
| 維護主題 E（仙俠御劍・青黛玄天雲海與碧玉浮空仙山） | `docs/spec/theme-xianxia.md` |
| 檢視已完成之 Step 1 / Step 2 / Step 2.5 規格 | `docs/spec/steps/step-1-core-map.md`、`step-2-terms-detective.md`、`step-2.5-home-ux.md` |
| 維運 Step 3（純 Cloudflare Workers 排程、R2 與歷年 CSV／ODS 轉檔） | `docs/spec/steps/step-3-etl-cloudflare.md` |
| 維運 Step 4（多世界觀主題引擎與生態／靈體特效） | `docs/spec/steps/step-4-world-themes.md` |
| 維運 Step 5 / Step 5.5 / Step 6（環團編年史、年度趨勢、電廠減煤對照） | `docs/spec/steps/step-5-advocacy-events.md`、`step-5.5-yearly-trends.md`、`step-6-power-air-impact.md` |
| 維運 Step 7（VOL. 02《島嶼電流》）與 Step 8（即時電力 R2 排程與能源署轉檔） | `docs/spec/steps/step-7-island-power.md`、`step-8-power-etl.md` |
| 維運底部短訊列（島嶼短訊）與短訊資料格式 | `docs/spec/news-ticker.md` |
| 新電腦環境檢查與安全啟動 | `.agents/skills/env-check/SKILL.md` |
