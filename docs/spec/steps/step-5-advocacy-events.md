# Step 5：臺灣各縣市環團空污與護樹倡議事件時間軸

> **目前狀態**：已支援五種主題、歷史回補與每週採集。事件以 `public/data/events/advocacy_events.json`（Schema 2.0）為準。
>
> **中立與真實連結鐵則**：空品曲線與公民倡議僅供對照，絕不代表任何政黨、政治人物或環保團體立場。嚴禁憑空推估新聞文章 ID 網址，所有來源均須遵守雙層查證規則。

---

## 1. 功能定位與整合位置

在 `/air` 的「首長任期與事件編年史」，用三個按鈕切換「跨屆任期地圖對決」、「歷年年度趨勢」與「環團發聲與空品編年史」。子檢視與縣市存入 `sessionStorage`，分享使用 `#v=`。舊連結 `?tab=terms&sub=chronicle` 仍可還原。

`components/AdvocacyChroniclePanel.tsx` 提供 14 個縣市快選按鈕。下拉選單列出任期資料檔的全部縣市，兩者都可能包含尚無事件的縣市。面板直接讀取內建事件與任期月報，`fetchAdvocacyEvents()` 尚未串接此面板。

### 1.1 資料庫透明覆蓋統計條（五種主題）

- `lib/advocacy.ts` 的 `validateAdvocacyEvent()` 與 `resolveEventSource()` 先排除格式錯誤、原文失效且沒有備份的紀錄。`computeAdvocacyCoverageStats()` 再統計全臺可顯示的事件，不受下方篩選影響。
- 統計條顯示公開紀錄總數、`linkVerified: true` 筆數及縣市名稱正規化後的相異縣市數。已查證但改連備份的事件仍計入已查證筆數。
- 「發現遺漏？附新聞連結協助補登」開啟預填縣市與查核欄位的 GitHub Issue。該縣市尚無紀錄且未套用篩選時，空白區也提供補登連結。

---

## 2. 雙層新聞來源查證與「禁止憑空推估文章 ID」鐵則

### 2.1 禁止憑空推估新聞文章 ID 網址

嚴禁猜測單篇新聞網址。`sourceUrl` 必須使用 HTTPS，`linkVerified` 必須是布林值。

1. **實測直連驗證**（`true`）：僅限原文回傳 HTTP 200、網頁 `<title>` 符合至少一個關鍵詞，且通過 `npm run verify:links` 的單篇報導。
2. **媒體站內檢索**（`false`）：未驗證者一律用 `buildMediaSearchUrl(event)` 限定可信媒體，搭配年份、縣市及 `verifyKeywords` 前三個關鍵詞。無關鍵詞時取標題前 18 字。

### 2.2 原文失效時的處理

- `npm run check:links` 只檢查。每週流程執行 `node scripts/check-link-health.mjs --apply`，複查事件與短訊的來源，略過 `linkVerified: false`。
- 僅 HTTP 404／410、網域不存在或標題已無關時標記 `linkDead: true`。403、429、5xx、逾時或讀不到標題只回報，不標失效。沒有設定 `verifyKeywords` 的項目不核對標題，HTTP 200 即視為可用。
- 原文失效時改連 `archiveUrl` 的 Wayback Machine 備份。事件顯示「原文已失效，改連備份」。沒有備份的事件與新聞短訊不顯示，資料不得刪除。原文恢復後解除失效標記。

### 2.3 自動化連結查核工具（`scripts/verify-advocacy-links.mjs`）

`npm run verify:links` 逐筆檢查事件的查證標記與網址。未驗證卻含疑似單篇新聞 ID 的網址一律報錯。程式彙整所有錯誤後以狀態碼 1 結束。

- 已驗證直連須以 HTTP GET 取得 200 並核對標題。`verifyKeywords` 為空或未提供時用內建關鍵詞。比對不分大小寫，視「臺／台」、「污／汙」為相同。
- 已標失效的直連只列警告，交由連結健康檢查複查。`--offline` 略過即時請求，不能據此升級為已驗證直連。

---

## 3. 事件收錄規模與環團（含護樹團體）完整涵蓋

- **團體選單**：依目前縣市的 `groups` 名稱統計次數，無資料才列全臺統計。各選項標示次數，由多到少排列，同數依繁體中文排序。不同名稱可能是同一團體的別名。
- **時間軸**：自 2014 年起並列倡議事件與逐月 PM2.5 或 AQI > 100 等效天數。縣市與全臺每月各須至少有 20 個 PM2.5 有效觀測日，且兩邊的兩項數值都齊全才顯示。事件當月沒有空品統計時，不顯示對照，也不得用其他月份頂替。
- **任期比較**：以 2018、2022、2026 年的 12 月 25 日分屆。發聲次數計入該任期所有符合篩選的事件。每百個不良空品日的發聲密度只取空品資料截止日以前（含當日）的事件數，除以同期不良天數再乘 100。分母為 0 時不計算。
- **2026–2030 新任期**：自 2026-12-25 起以斜紋區標示，先留一年，隨最新觀測逐年延長至 2030-12-24。顯示事件與最新觀測位置，不畫空品曲線。空品與密度欄須寫「資料累積中」或「暫不計算」，不得填 0。

---

## 4. 全雲端歷史回補、直連升級與每週自動開 PR 審核流程

### 4.1 歷史回補與現有連結直連升級程式（`scripts/backfill-advocacy-events.mjs`）

歷史查詢使用 Google News 臺灣繁體中文 RSS。嚴禁猜測文章編號，僅能納入通過 HTTP 200 與標題核對的原文。

- `--mode=upgrade` 查詢未驗證事件，以事件日前 10 天及後 14 天設定 `after:`、`before:`。查證失敗須保留檢索連結。
- `--mode=backfill --year=YYYY` 接受 2014–2026 年。依指定年份設定 `after:YYYY-01-01 before:YYYY-12-31`，依序查詢八組主題，達上限即停。僅一組限定 `site:e-info.org.tw`。程式排除重複報導、正規化縣市名稱、比對團體並推定訴求對象。事件當日至下一個列入計算的投票日相隔 0–90 天（含投票日）時，標為選前事件。

### 4.2 全雲端自動開 PR 工作流程（絕不直推 `main`）

兩個流程都須有資料異動，通過 `npm run verify:links` 與指定單元測試，才可推送暫存分支、建立或更新 PR，交由維護者人工合併。歷史回補與直連升級的 PR 須逐筆列出日期、縣市、標題、來源與原文連結，供人工核對。嚴禁自動直推 `main` 或建立空白 PR。

1. **手動回補**（`.github/workflows/advocacy-backfill-pr.yml`）：以 `workflow_dispatch` 指定 `mode`、`year`、`limit`。事件檔有變動時執行 `npx --no-install tsx --test lib/advocacy.test.ts`。
2. **每週採集**（`.github/workflows/weekly-advocacy-scout.yml`）：
   - 每週一臺灣時間 09:00（UTC `0 1 * * 1`）或手動執行 `node scripts/scout-advocacy-news.mjs --apply-verified --limit 10`，每次最多新增 10 筆。
   - 依 `SCOUT_SOURCES` 讀取環境資訊中心列表、公民行動影音紀錄資料庫及環境權保障基金會 RSS。每週採集不使用 Google News，不繞過網站驗證。新增來源前須確認 `robots.txt` 並遵守 `Crawl-delay`。
   - 篩選近 30 天與空品、固定污染源或護樹有關的公開倡議，略過多則新聞彙整頁。僅在內文找到團體時，PR 標示「內文提及，待確認」。
   - 接著檢查既有連結。事件檔或 `public/data/ticker.json` 任一有變動，即使只變更連結狀態，也須執行 `npx --no-install tsx --test lib/advocacy.test.ts lib/ticker.test.ts` 並依上述規則送審。
   - 來源重試仍失敗或解析不到文章時，其他來源仍可送審。最後由獨立示警工作列出異常來源並回報失敗。
3. **GitHub 權限**：在 `Settings → Actions → General → Workflow permissions` 啟用 `Allow GitHub Actions to create and approve pull requests`。

---

## 5. 驗收條件

1. 政黨色帶預設關閉。統計條在五種主題下皆須清晰可讀，不得重複放置補登按鈕或造成水平溢出。
2. 單元測試須涵蓋覆蓋統計、選前 90 天、環團與護樹團體比對、去重、連結失效與恢復、歷史回補及每週採集的 PR 驗證流程。標題不符或 HTTP 錯誤時必須拒絕升級直連。
3. `npm run verify:links`、全站單元測試、`npm run build` 與 `npm run lint` 均須通過。
