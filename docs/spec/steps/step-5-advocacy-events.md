# Step 5：臺灣各縣市環團空污與護樹倡議事件時間軸

> **目前狀態**：**已完成並升級至 Schema v2.0 ＋ 全雲端自動回補／直連升級 PR 流程**（資料檔位於 `public/data/events/advocacy_events.json` 共 152 筆跨 14 縣市；純邏輯與單元測試位於 `lib/advocacy.ts` 與 `lib/advocacy.test.ts`；連結查核、每週採集與歷史回補升級程式位於 `scripts/verify-advocacy-links.mjs`、`scripts/scout-advocacy-news.mjs` 與 `scripts/backfill-advocacy-events.mjs`；介面元件位於 `components/AdvocacyChroniclePanel.tsx`，含頂部雙主題「資料庫透明覆蓋統計條」，完整支援「暖光紙雕」與「惡靈風」雙主題）。
> **中立與真實連結鐵則**：本模組旨在將「歷史空品曲線」與「公民社會公共討論」並置對照，**絕不代表任何政黨、政治人物或環保團體立場**；**嚴禁模型或協作者憑空推估新聞文章 ID 網址**，所有來源連結均須遵循雙層 `linkVerified` 查證機制。

---

## 1. 功能定位與整合位置

本功能整合於 `/air` 頂部第三主分頁**「首長任期與事件編年史」**（`components/AirQualityAtlas.tsx` 內採統一高對比凹槽子分頁列 `VolumeSubTabs` 切換「跨屆任期地圖對決」、「歷年年度趨勢」與「環團發聲與空品編年史」，支援 `?tab=terms&sub=chronicle` 網址同步），涵蓋全臺 14 個縣市快選（臺中市、高雄市、臺北市、新北市、基隆市、桃園市、彰化縣、南投縣、雲林縣、嘉義市、臺南市、屏東縣、花蓮縣、臺東縣）與 2014–2026 跨三屆任期時間軸。

### 1.1 資料庫透明覆蓋統計條（雙主題）
- 位於分頁三最上方（`data-testid="advocacy-coverage-bar"`），即時透過 `computeAdvocacyCoverageStats()` 顯示：`目前共收錄 XX 筆公開紀錄｜已直連查證 YY 筆｜涵蓋 ZZ 縣市`。
- 右側配置唯一之「**發現遺漏？附新聞連結協助補登**」按鈕，直接導向預填縣市與事實查核格式之 GitHub Issue 投稿頁，讓資料覆蓋率與查證進度完全公開透明。

---

## 2. 雙層新聞來源查證與「禁止憑空推估文章 ID」鐵則

### 2.1 禁止憑空推估新聞文章 ID 網址
- **強制禁令**：嚴禁未經實測便猜測特定新聞編號網址（如 `e-info.org.tw/node/112299`、`news.pts.org.tw/article/335449`、`cna.com.tw/news/.../201712170123.aspx` 等），避免讀者點開出現無關新聞或 404 頁面傷害公信力。
- **雙層標記（`linkVerified: boolean`）**：
  1. `linkVerified: true`（**實測直連驗證**）：僅限已經實際開啟或通過 `npm run verify:links` 驗證 **HTTP 200 且網頁 `<title>` 吻合 `verifyKeywords`** 之單篇公開新聞網址。介面顯示綠色護盾（`ShieldCheck`）、`實測直連驗證` 徽章與「開啟原始新聞查證」連結。
  2. `linkVerified: false`（**媒體站內檢索**）：尚未逐篇人工補錄直連網址之歷史紀錄，一律採 `buildMediaSearchUrl(event)` 鎖定公信媒體（`site:e-info.org.tw OR site:news.pts.org.tw OR site:coolloud.org.tw OR site:cna.com.tw`）加上年份、縣市與事件關鍵詞。介面以溫和檢索風格（`Search`）呈現 `媒體站內檢索` 徽章與「檢索原始公開報導」按鈕，誠實揭露不誤導。

### 2.2 原文失效時的處理
- 每週採集會執行 `scripts/check-link-health.mjs --apply`（本機可用 `npm run check:links` 只檢查不改檔），結果一併進入審核 PR。
- **確定失效**（HTTP 404／410、網域不存在、標題變成無關內容）才標 `linkDead: true`。403、429、5xx、逾時只列出，不標記，避免誤藏。
- 標為失效後：有 `archiveUrl`（Wayback Machine 備份）就改連備份，徽章寫「原文已失效，改連備份」；沒有備份就不顯示該事件。短訊同樣處理。
- 資料不刪除；原文恢復後自動解除標記。

### 2.3 自動化連結查核工具（`scripts/verify-advocacy-links.mjs`）
- 透過 `npm run verify:links` 執行（零第三方相依）：
  - 掃描 `public/data/events/advocacy_events.json` 全數條目。
  - 若發現 `linkVerified: false` 夾帶疑似單篇新聞 ID 網址，立即報錯失敗（exit code 1）。
  - 針對所有 `linkVerified: true` 條目發起實際 HTTP GET 請求，驗證狀態碼為 `200` 且 `<title>` 包含至少一個 `verifyKeywords` 關鍵詞；任一異常即中止回報。

---

## 3. 事件收錄規模與環團（含護樹團體）完整涵蓋

- **事件規模**：收錄 2015–2026 年共 **166 筆**，橫跨 **12 縣市**，全部打開原文核對過標題、日期與團體（`linkVerified: true`）。早期整理的 52 筆於 2026-12-25 逐筆查核：20 筆依原始報導改正，32 筆找不到同一場活動而移除；嘉義市、臺南市因此暫無資料。後續由每週採集 PR 持續擴充。
- **2026/12/25 起的事件歸入 `2026-2030`**：時間軸右側以斜紋區塊標示新任期，先留一年寬度，之後隨最新觀測逐年延長。只標最新觀測位置，不畫曲線；對照表寫「資料累積中／暫不計算」，不得寫 0。事件月份沒有歷年統計時不顯示空品對照，也不以其他月份頂替。
- **納入都市綠肺與護樹聯盟**：完整收錄 `台灣護樹團體聯盟`、`松菸護樹志工團`（含 2015 松菸護樹保衛都市綠肺行動、2017 臺中反空污遊行跨界聯名行動等），並完整涵蓋反空污健康聯盟（台灣健康空氣行動聯盟、南部反空污大聯盟、爭好氣聯盟、高雄健康空氣行動聯盟、要健康婆婆媽媽團、彰化縣醫療界聯盟）及全國與在地指標環團（主婦聯盟環境保護基金會／台中分會、地球公民基金會、綠色公民行動聯盟、台灣水資源保育聯盟、彰化縣環境保護聯盟、台灣環境保護聯盟、看守台灣協會、台灣蠻野心足生態協會、環境權保障基金會、雲林淺海養殖協會、守護外木山行動小組）。
- **環團下拉選單升級**：依事件數由高到低排序（同數依中文排序）並於每個選項明確標註筆數（例如 `台灣護樹團體聯盟（4 筆）`）。

---

## 4. 全雲端歷史回補、直連升級與每週自動開 PR 審核流程

### 4.1 歷史回補與現有連結直連升級程式（`scripts/backfill-advocacy-events.mjs`）
- 零第三方相依、內建請求節流延遲，僅透過公開 Google News 繁體中文臺灣版 RSS 抓取真實網址，**嚴禁憑空猜測文章編號**：
  - **模式一 `--mode=upgrade`（現有紀錄直連升級）**：掃描 `linkVerified: false` 事件，查詢日期前後公開新聞並逐筆實測 HTTP 200 ＋ 網頁 `<title>` 關鍵詞核對；僅 100% 通過才升級為 `linkVerified: true`，失敗時安全保留原檢索連結。
  - **模式二 `--mode=backfill --year=YYYY`（指定年份歷史回補）**：鎖定 `after:YYYY-01-01 before:YYYY-12-31` 與 `site:e-info.org.tw`，自動去重、以「臺」字正規化縣市、比對 22 個環團／護樹名單、推論訴求對象與精準選前 90 天標記，且僅納入通過 HTTP 200 與標題核對之紀錄。

### 4.2 全雲端自動開 PR 工作流程（絕不直推 `main`）
1. **手動觸發歷史回補與直連升級（`.github/workflows/advocacy-backfill-pr.yml`）**：
   - 支援 `workflow_dispatch` 輸入 `mode`（`upgrade`／`backfill`）、`year` 與 `limit`。
   - 若有實際資料異動，先通過 `npm run verify:links` 與 `npx --yes tsx --test lib/advocacy.test.ts` 把關，再自動推送暫存分支並建立／更新含逐筆查證對照表之 Pull Request；若無異動則直接略過，絕不開立空白 PR。
2. **每週公開新聞自動採集 PR（`.github/workflows/weekly-advocacy-scout.yml`）**：
   - 排程於每週一臺灣時間上午 09:00（UTC `0 1 * * 1`）自動執行，執行 `node scripts/scout-advocacy-news.mjs --apply-verified`。
   - **來源**：直接讀取媒體與環團網站自行公開的列表頁或 RSS（清單見程式內 `SCOUT_SOURCES`：環境資訊中心主題標籤、公民行動影音紀錄資料庫、環境權保障基金會）。苦勞網、地球公民基金會、綠色公民行動聯盟、看守台灣協會會擋下 GitHub 主機，2026-12-25 移出名單，不繞過其驗證。**不使用 Google News**：其 `robots.txt` 不開放一般程式抓取搜尋 RSS 與轉址頁，轉址連結也讀不到原文標題。新增來源前須確認該站 `robots.txt`，並遵守其 `Crawl-delay`。
   - **篩選**：近 30 天、主題（空品、固定污染源、護樹）與公開倡議行動皆須相符；標題與摘要沒有團體名稱時，再比對文章內文，並於 PR 標示「內文提及，待確認」。多則新聞彙整頁不自動收錄，列於「主題相符但未收錄」供人工挑選。
   - **示警**：任一來源重試後仍連線失敗，或讀得到頁面卻解析不到文章，PR 照常開立，工作流程最後以失敗結束，由 GitHub 通知維護者。
   - 僅針對通過 HTTP 200 與網頁標題核對之新報導執行 `npm run verify:links` 與單元測試後，自動開立或更新可一鍵合併之審核 PR（無新增時不建立空白 PR）。
3. **GitHub Repository 必要權限設定提醒**：
   - 欲啟用自動開立 Pull Request 功能，請前往 GitHub 專案的 **`Settings` ➔ `Actions` ➔ `General` ➔ `Workflow permissions`**，勾選 **`Allow GitHub Actions to create and approve pull requests`**。

---

## 5. 驗收條件
1. 預設載入時政黨色帶為「關閉」狀態，頂部「資料庫透明覆蓋統計條」於暖光紙雕與惡靈風雙主題下皆清晰可讀，且無重複補登按鈕或水平溢出。
2. 單元測試涵蓋 `computeAdvocacyCoverageStats`、選前 90 天精準判定、環團／護樹名單比對、去重邏輯、標題不符／HTTP 錯誤拒絕升級 `linkVerified: true`，以及歷史回補與每週 PR 驗證流程。
3. `npm run verify:links`、全站單元測試、`npm run build` 與 `npm run lint` 均全數通過。
