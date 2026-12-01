# Step 5：臺灣各縣市環團空污與護樹倡議事件時間軸

> **目前狀態**：**已完成並升級至 Schema v2.0**（資料檔位於 `public/data/events/advocacy_events.json` 共 52 筆跨 12 縣市與 22 個真實環團／護樹團體；純邏輯與單元測試位於 `lib/advocacy.ts` 與 `lib/advocacy.test.ts`；連結查核與每週採集程式位於 `scripts/verify-advocacy-links.mjs` 與 `scripts/scout-advocacy-news.mjs`；介面元件位於 `components/AdvocacyChroniclePanel.tsx`，完整支援「暖光紙雕」與「惡靈風」雙主題）。
> **中立與真實連結鐵則**：本模組旨在將「歷史空品曲線」與「公民社會公共討論」並置對照，**絕不代表任何政黨、政治人物或環保團體立場**；**嚴禁模型或協作者憑空推估新聞文章 ID 網址**，所有來源連結均須遵循雙層 `linkVerified` 查證機制。

---

## 1. 功能定位與整合位置

本功能整合於 `/air` 頂部第三主分頁**「首長任期與事件編年史」**（`components/AirQualityAtlas.tsx` 內採統一高對比凹槽子分頁列 `VolumeSubTabs` 切換「跨屆任期地圖對決」、「歷年年度趨勢」與「環團發聲與空品編年史」，支援 `?tab=terms&sub=chronicle` 網址同步），涵蓋全臺 12 個重點縣市快選（臺中市、高雄市、臺北市、新北市、基隆市、桃園市、彰化縣、雲林縣、嘉義市、臺南市、屏東縣、花蓮縣）與 2014–2026 跨三屆任期時間軸。

---

## 2. 雙層新聞來源查證與「禁止憑空推估文章 ID」鐵則

### 2.1 禁止憑空推估新聞文章 ID 網址
- **強制禁令**：嚴禁未經實測便猜測特定新聞編號網址（如 `e-info.org.tw/node/112299`、`news.pts.org.tw/article/335449`、`cna.com.tw/news/.../201712170123.aspx` 等），避免讀者點開出現無關新聞或 404 頁面傷害公信力。
- **雙層標記（`linkVerified: boolean`）**：
  1. `linkVerified: true`（**實測直連驗證**）：僅限已經實際開啟或通過 `npm run verify:links` 驗證 **HTTP 200 且網頁 `<title>` 吻合 `verifyKeywords`** 之單篇公開新聞網址。介面顯示綠色護盾（`ShieldCheck`）、`實測直連驗證` 徽章與「開啟原始新聞查證」連結。
  2. `linkVerified: false`（**媒體站內檢索**）：尚未逐篇人工補錄直連網址之歷史紀錄，一律採 `buildMediaSearchUrl(event)` 鎖定公信媒體（`site:e-info.org.tw OR site:news.pts.org.tw OR site:coolloud.org.tw OR site:cna.com.tw`）加上年份、縣市與事件關鍵詞。介面以溫和檢索風格（`Search`）呈現 `媒體站內檢索` 徽章與「檢索原始公開報導」按鈕，誠實揭露不誤導。

### 2.2 自動化連結查核工具（`scripts/verify-advocacy-links.mjs`）
- 透過 `npm run verify:links` 執行（零第三方相依）：
  - 掃描 `public/data/events/advocacy_events.json` 全數條目。
  - 若發現 `linkVerified: false` 夾帶疑似單篇新聞 ID 網址，立即報錯失敗（exit code 1）。
  - 針對所有 `linkVerified: true` 條目發起實際 HTTP GET 請求，驗證狀態碼為 `200` 且 `<title>` 包含至少一個 `verifyKeywords` 關鍵詞；任一異常即中止回報。

---

## 3. 事件收錄規模與環團（含護樹團體）完整涵蓋

- **事件規模**：收錄 2015–2026 年共 **52 筆**真實事件，橫跨 **12 縣市**與三屆法定任期（`2014-2018`、`2018-2022`、`2022-2026`）。
- **納入都市綠肺與護樹聯盟**：完整收錄 `台灣護樹團體聯盟`、`松菸護樹志工團`（含 2015 松菸護樹保衛都市綠肺行動、2017–2025 臺中反空污遊行與中火環評跨界聯名行動、2025 協和四接場外行動等），並完整涵蓋反空污健康聯盟（台灣健康空氣行動聯盟、南部反空污大聯盟、爭好氣聯盟、高雄健康空氣行動聯盟、要健康婆婆媽媽團、彰化縣醫療界聯盟）及全國與在地指標環團（主婦聯盟環境保護基金會／台中分會、地球公民基金會、綠色公民行動聯盟、台灣水資源保育聯盟、彰化縣環境保護聯盟、台灣環境保護聯盟、看守台灣協會、台灣蠻野心足生態協會、環境權保障基金會、雲林淺海養殖協會、屏東環境保護聯盟、台南社區大學環境行動小組、守護外木山行動小組）。
- **環團下拉選單升級**：依事件數由高到低排序（同數依中文排序）並於每個選項明確標註筆數（例如 `台灣護樹團體聯盟（5 筆）`）。

---

## 4. 每週公開新聞自動採集與人工審核機制

- **每週自動化工作流程（`.github/workflows/weekly-advocacy-scout.yml`）**：
  - 排程於每週一臺灣時間上午 09:00（UTC `0 1 * * 1`）自動執行，亦支援 `workflow_dispatch` 手動觸發。
  - 先執行 `npm run verify:links` 確保現有編年史零假連結。
  - 再執行 `node scripts/scout-advocacy-news.mjs --out scout-report.md`，向 Google News 臺灣繁體中文 RSS（針對「反空污 遊行」、「環團 空污 記者會」、「中火 環團」、「興達電廠 環團」、「台灣護樹團體聯盟 空污 OR 護樹」、「六輕 空污 環團」）與環境資訊中心公開 RSS 抓取最新新聞，並與現有事件檔去重。
  - 最後由 `actions/github-script@v7` 建立或更新附有 `advocacy-scout` 標籤的 GitHub Issue，附上結構化 JSON 草案供維護者人工查核補登；**嚴格禁止自動 commit 或覆寫 `public/data/events/advocacy_events.json`**。

---

## 5. 驗收條件
1. 預設載入時政黨色帶為「關閉」狀態，且頁尾與面板內皆清楚載明中立與雙層查證免責聲明。
2. 單元測試驗證 `advocacy_events.json` 至少收錄 45 筆以上事件、涵蓋 12 縣市與 21 個以上真實環團（含護樹團體），每筆皆具合法日期、`臺` 字正規化縣市名、正確選前 90 天標記、`linkVerified` 布林值與 `verifyKeywords`，且零猜測式文章 ID 網址。
3. `npm run verify:links`、單元測試、`npm run build` 與 `npm run lint` 均全數通過。
