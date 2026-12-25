---
name: env-check
description: >-
  檢查《島嶼編年史（Chronicle-TW）》開發環境。先做唯讀檢查，列出完整計畫，經使用者明確同意後才可安裝、測試或啟動。
---

# 《島嶼編年史（Chronicle-TW）》跨電腦安全透明環境檢查指南

本指南是純文字，不含隱藏程式或背景安裝流程。所有操作一律先唯讀回報，再徵詢同意。

## 階段一：純唯讀環境檢查（不修改任何檔案、不連網、不安裝）

只能先在專案根目錄執行以下唯讀指令，並以表格回報結果。

### 1. 檢查執行環境（Node.js、npm 與 Bun）
```bash
node -v 2>/dev/null || echo "Node.js 未安裝"
npm -v 2>/dev/null || echo "npm 未安裝"
bun -v 2>/dev/null || echo "Bun 未安裝（選配，但專案備有 bun.lock）"
```
前端可用 Bun 或 Node.js 搭配 npm。完整開發建議用 Node.js 22.x（Wrangler 至少需 22.12.0）及 CI 指定的 Bun 1.5.0。

### 2. 檢查專案套件清單與 `node_modules/` 安裝狀態
```bash
for f in package.json bun.lock workers/air-cron/package.json workers/air-cron/package-lock.json workers/air-cron/tsconfig.json; do
  test -f "$f" && echo "存在 $f" || echo "缺少 $f"
done
for d in node_modules workers/air-cron/node_modules; do
  test -d "$d" && echo "存在 $d" || echo "缺少 $d"
done
```

只瀏覽前端不必安裝 Worker 套件。目錄存在不代表套件齊全。

### 3. 檢查環境變數範本與本機設定檔（僅檢查欄位名稱，絕不印出金鑰內容）
```bash
test -f .env.example && echo ".env.example 存在" || echo "缺少 .env.example"
test -f .env.local && echo ".env.local 已存在" || echo "使用內建資料可省略 .env.local"
test -f workers/air-cron/.dev.vars && echo "Worker 本機設定已存在" || echo "未建立 Worker 本機設定"
grep -E '^[A-Z0-9_]+=' .env.example | cut -d= -f1
```

嚴禁印出 `.env`、`.env.local` 或 `.dev.vars` 的內容。

### 4. 檢查內建資料是否齊全（免金鑰）

`lib/dataset.ts` 在建置時直接匯入第一組檔案，缺少時須先回報。

```bash
for f in index.json factors/sources_and_plants.json factors/power_plant_history.json \
  aggregates/terms_monthly.json aggregates/yearly_trends.json events/advocacy_events.json \
  daily/2025-12-10.json daily/2026-07-18.json daily/2026-11-30.json \
  power/live.json power/daily/2026-12-01.json power/history_mix.json; do
  test -f "public/data/$f" || echo "缺少建置必要檔案 $f"
done
for f in index/2025.json index/2026.json air/forecast.json ticker.json; do
  test -f "public/data/$f" || echo "缺少執行時讀取的資料 $f"
done
test -f public/data/air/cems-summary.json || echo "缺少示範監測摘要（畫面尚未串接）"
```

## 階段二：透明安裝與執行確認單（須經使用者明確同意才可執行）

必須先列出缺項、完整計畫、每條指令、執行目錄、連線與檔案異動，再停下來等待明確同意。

### 1. 預計安裝的公開開源套件說明

根目錄包含前端、開發、測試及工具套件。Bun 依 `bun.lock` 安裝，npm 依 `package.json` 解析，可能新增鎖定檔。Worker 另依 `workers/air-cron/package-lock.json` 安裝。完整清單與版本以各自的套件設定與鎖定檔為準。

### 2. 即將執行的確切指令（依本機已安裝之工具二選一）

- 前端優先用 `bun install --frozen-lockfile`、`bun run dev`。使用 npm 則執行 `npm install`、`npm run dev`。
- 快速抽查只涵蓋部分前端邏輯。安裝完成後可選用 `npx --no-install tsx --test lib/air-quality.test.ts lib/map-geometry.test.ts lib/analytics.test.ts lib/healthMetrics.test.ts`。
- 完整驗證依 `.github/workflows/ci-quality.yml` 執行。連結查核需對外連線，與 ESLint 同為專案另列的必要檢查。

```bash
npx --no-install tsx --test lib/*.test.ts workers/air-cron/src/index.test.ts scripts/check-freshness.test.ts
npx --no-install tsc --noEmit
(cd workers/air-cron && npm ci --ignore-scripts && npm run typecheck)
npm run build
test -f out/index.html && test -f out/air.html && test -f out/power.html
npm run verify:links
npm run lint
```

**未經使用者明確回覆「同意執行」前，嚴禁自動安裝、啟動、測試、建置或執行任何會寫入磁碟或連線的指令。**

## 三、絕不執行清單（安全承諾）

1. 嚴禁執行 `curl ... | sh`、`wget ... | bash` 或任何來源不明的線上安裝指令。
2. 嚴禁提升權限、執行 `sudo`、修改系統 PATH、防火牆或專案外的全域設定。
3. 操作範圍限於本專案。嚴禁存取專案外的個人檔案，包括家目錄、SSH 金鑰、瀏覽紀錄或其他專案資料。
4. 嚴禁讀取、印出或外傳任何金鑰與憑證，亦不得將環境設定傳送至外部伺服器。

## 四、跨電腦快速啟動指引

### 1. 開箱即用模式（內建資料，免金鑰）

啟動後從 `http://localhost:3000` 進入 `/air` 或 `/power`，不必建立 `.env.local`。空品第三分頁「首長任期與事件編年史」包含任期、年度趨勢與倡議事件。任期與年度空品由環境部歷年資料重算。內建逐時空品、預報、減煤與電力資料供示範，含年度推估與縣市裝置容量內插值。

### 2. 選配：讀取正式公開資料

- 前端預設用 `/data`。要讀取遠端空品與電力資料，才將 `.env.example` 複製成 `.env.local`，設定 `NEXT_PUBLIC_DATA_BASE_URL=https://air-data.chronicle.tw/data`。任期與年度空品仍在建置時匯入，短訊固定讀取同站 `/data/ticker.json`。
- 正式排程由 Cloudflare Workers 執行，透過 `AIR_DATA` 綁定 R2。`MOENV_API_KEY` 只供 Worker 使用，本機放在 `workers/air-cron/.dev.vars`，正式環境使用 Worker Secret。嚴禁加上 `NEXT_PUBLIC_` 前綴或寫入已納入版控的 `wrangler.toml`。
