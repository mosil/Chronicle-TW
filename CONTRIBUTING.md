# 《島嶼編年史（Chronicle-TW）》開源貢獻指南

歡迎協助改善《島嶼氣息》與《島嶼電流》的資料、介面、插畫與無障礙設計，也歡迎補登倡議事件與短訊。

## 1. 本機開發環境安全檢查

1. 先讀 [環境檢查指南](.agents/skills/env-check/SKILL.md) 與 [協作準則](AGENTS.md)。使用 AI 助理時，必須先做唯讀檢查，經你明確同意才能安裝或啟動。
2. 建議使用 Node.js 22.x（Wrangler 至少需 22.12.0）與 Bun 1.5.0。根目錄依 `bun.lock` 安裝，Worker 另用 npm。
   ```bash
   bun install --frozen-lockfile
   bun run dev
   ```
   前端也可用 `npm install`、`npm run dev`，但 npm 不讀取 `bun.lock`。
3. 開啟 [本機首頁](http://localhost:3000) 即可免金鑰瀏覽兩冊。任期與年度空品由環境部歷年資料重算。內建逐時空品、減煤與電力資料供示範，含推估與內插值。即時資料與當日預報另由遠端提供。

## 2. 語言、程式風格與底圖鐵則

1. 介面、文件、程式碼註解、提交訊息與 PR 描述一律使用臺灣正體中文慣用詞。使用正式縣市名稱，臺北市、臺中市、臺南市、臺東縣一律用「臺」。
2. 紙雕底圖固定使用本機 `taiwan-atlas`、`d3-geo`、`topojson-client` 與 `roughjs`。禁止改用 Leaflet、Google Maps 等外部圖磚或即時下載底圖。
3. 調整介面或文案前必須先讀[無障礙規範](docs/spec/accessibility.md)。立體紙雕、惡靈古堡、童話繪本、水墨江湖、仙俠御劍都要在手機與桌面檢查標準、大字、特大三段字級。確認對比、鍵盤操作、標籤避讓與說明收合。導覽列不得出現垂直捲軸，頁面不得水平溢出。
4. 原始碼採 MIT。新增套件前必須確認授權相容（MIT、ISC、Apache-2.0、BSD），禁止引入 GPL 套件。
5. **`workers/air-cron/wrangler.toml` 已納入版控。嚴禁將真實金鑰、帳號識別碼、R2 存取金鑰或個人憑證寫入程式碼、版控設定檔或提交紀錄。** 前端公開設定放在 `.env.local`。Worker 本機機密只放在 `workers/air-cron/.dev.vars`，正式環境的 `MOENV_API_KEY` 用 Cloudflare Worker Secret 設定。R2 使用 `AIR_DATA` 綁定。
6. 新增路由前必須先讀 [SEO 規範](docs/spec/seo.md)，同步設定專屬 metadata、標準網址、分享圖、安全跳脫的 JSON-LD（含麵包屑）與網站地圖。

## 3. 資料勘誤與環團事件投稿之事實查核門檻

### 3.1 空品、任期、電力或短訊資料勘誤

請用[資料勘誤範本](.github/ISSUE_TEMPLATE/data-correction.md) 開立 Issue。須列出專冊、分頁、縣市或設施、日期或任期、目前與正確數值或文字。**必須附可公開查證的官方原始網址**，如環境部、政府資料開放平臺、中選會、台電或能源署。短訊另附原文。範本沒有電力與短訊的勾選項目，請直接寫明。

### 3.2 環團空污發聲／抗議事件補登

- 依[事件範本](.github/ISSUE_TEMPLATE/advocacy-event.md) 開立 Issue。必填日期（`YYYY-MM-DD`）、正式縣市名稱、標題、行動類型、參與團體、訴求對象、中性摘要、來源名稱及公開新聞或官方新聞稿的 HTTPS 原始網址。
- 摘要只寫時間、地點、事實與訴求，不得加入主觀政治評論、謾罵或未查證的臆測。
- 直接修改 `public/data/events/advocacy_events.json` 時，須符合 `lib/types.ts` 的 `AdvocacyEventRecord`，補齊 `id`、`sourceName`、`isPreElection` 與 `linkVerified`。行動類型限 `protest`、`press`、`hearing`，訴求對象限 `local_gov`、`central_gov`、`facility`、`candidates`。
- **嚴禁推測文章網址。** 未驗證時設 `linkVerified: false`，用 `buildMediaSearchUrl()` 產生限定可信媒體網域的搜尋連結。候選直連須先實測 HTTP 200 且網頁標題符合關鍵詞，才能在暫存資料標為 `true`。提交前必須再通過 `npm run verify:links`。
- 原文失效時保留查核紀錄，標記 `linkDead: true`。有 Wayback Machine 備份（`https://web.archive.org/web/…`）就填 `archiveUrl`，沒有備份則隱藏事件。

### 3.3 全雲端歷史回補、直連升級與每週自動 PR 審核流程

- [手動回補](.github/workflows/advocacy-backfill-pr.yml) 可選 `upgrade` 查核既有搜尋連結，或 `backfill` 依年份補登報導。
- [每週一採集](.github/workflows/weekly-advocacy-scout.yml) 會查核倡議報導，並檢查既有事件與短訊的原文、失效狀態和備份。短訊內容由人工整理。新增報導必須通過 HTTP 200 與標題核對。兩流程有異動時，須通過連結查核及相關單元測試，只能從暫存分支建立或更新 PR，交由維護者人工複核合併。嚴禁自動直推 `main`。
- 自動建立 PR 需在 GitHub 的 Settings → Actions → General → Workflow permissions 啟用 `Allow GitHub Actions to create and approve pull requests`。

## 4. 提交 Pull Request 前的驗證清單

請從功能分支向 `main` 提出 PR。`main` 禁止刪除與強制覆蓋，必要檢查通過才能合併，管理者可略過。推送至 `main` 後，Cloudflare Pages 與 Workers Builds 各自自動部署。

送出前必須在根目錄完成下列檢查。前兩項須另外執行，其餘與 [CI](.github/workflows/ci-quality.yml) 一致。

```bash
npm run verify:links
npm run lint
npx --no-install tsx --test lib/*.test.ts workers/air-cron/src/index.test.ts scripts/check-freshness.test.ts
npx --no-install tsc --noEmit
(cd workers/air-cron && npm ci --ignore-scripts && npm run typecheck)
npm run build
test -f out/index.html && test -f out/air.html && test -f out/power.html
```

## 5. 雙軌授權同意聲明

提交程式碼、文件與原創向量插畫，即同意依 [MIT License](LICENSE) 釋出。引用政府開放資料須依「政府資料開放授權條款-第 1 版（OGDL 1.0）」標明來源。
