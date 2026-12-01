# 參與「島嶼氣息（Chronicle-TW）」開源貢獻指南

感謝你對「島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台」的關注與支持！無論是修正介面排版、補充歷史空品資料、檢舉統計勘誤，或是投稿補登臺灣各縣市環保團體空污倡議事件，我們都誠摯歡迎你的參與。

---

## 1. 本機開發環境安全檢查

開始撰寫程式碼前，建議先依照專案內建的安全唯讀檢查指引確認本機環境：

1. 請優先閱讀 [`.agents/skills/env-check/SKILL.md`](.agents/skills/env-check/SKILL.md) 與 [`AGENTS.md`](AGENTS.md)。
2. 支援 **Bun**（鎖定檔為 `bun.lock`）或 **Node.js >= 20（npm）**：
   ```bash
   bun install && bun run dev
   # 或使用 npm
   npm install && npm run dev
   ```
3. 啟動後不需任何 API Key，即可透過 `public/data/` 內建示範資料完整操作所有功能。

---

## 2. 語言、程式風格與底圖鐵則

1. **臺灣正體中文慣用詞（強制規範）**：
   - 所有介面文案、文件說明、程式碼註解、Commit 訊息與 Pull Request 描述，一律使用**臺灣正體中文慣用詞**（例如：技術架構、目前、彈出視窗、側邊面板、醒目顯示、滑鼠移至、載入、快取、預設、檔案、介面、連結／網址、元件、專案、拉簾）。
   - 縣市名稱一律以「**臺**」字正規化（臺北市、臺中市、臺南市、臺東縣）。
2. **維持本機離線紙雕底圖引擎**：
   - 地圖底層固定使用本機 `taiwan-atlas` + `d3-geo` + `topojson-client` + `roughjs` 繪製，請勿替換為外部圖磚服務（Leaflet、Google Maps 等）。
3. **雙主題視覺一致性**：
   - 凡新增或調整 UI 元件，請務必同時檢查 **「暖光紙雕（`papercraft`）」** 與 **「惡靈風（`castlevania`）」** 雙主題之色彩對比與版面排版，確保頂部導覽列不出現垂直捲軸且無水平溢出。
4. **相依套件授權相容性**：
   - 本專案原始碼採 **MIT License**，新增第三方套件前請確認其授權與 MIT 相容（MIT、ISC、Apache-2.0、BSD），禁止引入 GPL 套件。
5. **零機密外洩原則**：
   - **嚴禁**於程式碼、設定檔或 Git 提交紀錄中寫入任何真實 `MOENV_API_KEY`、Cloudflare `account_id`、R2 存取金鑰或個人憑證；本機設定請放置於已被 `.gitignore` 排除之 `.env.local` 或 `workers/air-cron/wrangler.toml`。

---

## 3. 資料勘誤與環團事件投稿之事實查核門檻

為維護本平台的長期中立性與公信力，社群提交任何歷史資料修正或環團事件補登時，必須嚴格遵守以下查核標準：

### 3.1 空品或任期資料勘誤
- 請使用 [資料勘誤回報範本](.github/ISSUE_TEMPLATE/data-correction.md) 開立 Issue。
- 須註明受影響縣市、日期／任期區間、目前顯示數值、正確數值，並**強制檢附環境部空氣品質監測網、政府開放資料平臺、中選會或台電之可公開查證官方原始網址**。

### 3.2 環團空污發聲／抗議事件補登
- 請使用 [環團事件補登範本](.github/ISSUE_TEMPLATE/advocacy-event.md) 開立 Issue，或直接修改 `public/data/events/advocacy_events.json` 提交 Pull Request。
- **強制必填欄位**：發生日期（`YYYY-MM-DD`）、正規化縣市名稱（以「臺」開頭）、事件標題、行動類型（`protest`／`press`／`hearing`）、參與環保團體名單、訴求對象（`local_gov`／`central_gov`／`facility`／`candidates`）、中性客觀摘要，以及**可公開查證之新聞媒體或官方新聞稿 `https://` 原始網址**。
- **語氣與中立要求**：摘要限以客觀事實描述訴求重點與時間地點，不得包含主觀政治評論、謾罵或未經查證之臆測。

### 3.3 全雲端歷史回補、直連升級與每週自動 PR 審核流程
- 維護者可於 GitHub **Actions** 手動執行 **Advocacy Chronicle Backfill & Link Upgrade PR**（`.github/workflows/advocacy-backfill-pr.yml`），選擇 `upgrade`（將現有 `linkVerified: false` 條目升級為實測直連）或 `backfill`（輸入指定年份自動回補公開報導）；系統僅於實測通過 HTTP 200 與網頁 `<title>` 關鍵詞核對，且通過 `npm run verify:links` 與單元測試後才開立 Pull Request 供人工複核合併。
- **GitHub Repository 權限提醒**：欲讓自動化工作流程能建立 Pull Request，請於 GitHub 專案的 **`Settings` ➔ `Actions` ➔ `General` ➔ `Workflow permissions`** 勾選 **`Allow GitHub Actions to create and approve pull requests`**。

---

## 4. 提交 Pull Request 前的驗證清單

送出 Pull Request 前，請於本機執行並確認以下檢查全數通過：

```bash
# 1. 執行環團編年史真實連結與零猜測 ID 查核
npm run verify:links

# 2. 執行全站純邏輯、公式與資料結構單元測試
npx --yes tsx --test lib/*.test.ts

# 3. 驗證 Next.js TypeScript 型別與正式環境建置
npm run build

# 4. 執行 ESLint 程式碼品質檢查
npm run lint
```

---

## 5. 雙軌授權同意聲明

凡提交至本專案之程式碼、文件與原創向量插畫貢獻，均視同同意依本專案根目錄之 **[MIT License](LICENSE)** 釋出；所引用之政府公開資料出處須遵守中華民國「**政府資料開放授權條款-第 1 版（OGDL 1.0）**」標明來源。
