---
name: env-check
description: >-
  跨電腦安全透明環境檢查與啟動指南：協助開發者或 AI 助理於新電腦下載「島嶼氣息」專案後，先執行純唯讀檢查，再以透明確認單經使用者同意後安全安裝套件與啟動開發伺服器。
---

# 「島嶼氣息」跨電腦安全透明環境檢查 Skill

> **核心安全立場**：本檔案為純文字操作指南，**不包含任何隱藏執行程式或背景自動安裝流程**。所有動作皆採「先唯讀回報、後徵詢同意」兩階段模式，確保開發者在任何新電腦上都能完全掌控每一行執行的指令。

---

## 階段一：純唯讀環境檢查（不修改任何檔案、不連網、不安裝）

當使用者於新電腦要求檢查環境或準備啟動本專案時，AI 助理**只允許先執行以下唯讀偵測指令**，並將檢查結果彙整成清楚的表格回報給使用者：

### 1. 檢查執行環境（Node.js >= 20 或 Bun）
```bash
node -v 2>/dev/null || echo "Node.js 未安裝"
npm -v 2>/dev/null || echo "npm 未安裝"
bun -v 2>/dev/null || echo "Bun 未安裝（選配，但專案備有 bun.lock）"
```
- **檢查標準**：系統至少具備 `Node.js >= 20.x` 或 `Bun >= 1.1`。

### 2. 檢查專案套件清單與 `node_modules/` 安裝狀態
```bash
test -f package.json && echo "package.json 存在" || echo "缺少 package.json"
test -f bun.lock && echo "bun.lock 存在" || echo "缺少 bun.lock"
test -d node_modules && echo "node_modules 已存在" || echo "尚未安裝相依套件（缺少 node_modules）"
```

### 3. 檢查環境變數範本與本機設定檔（僅檢查欄位名稱，絕不印出金鑰內容）
```bash
test -f .env.example && echo ".env.example 存在" || echo "缺少 .env.example"
test -f .env.local && echo ".env.local 已存在（不顯示內容以保安全）" || echo ".env.local 尚未建立（純前端示範模式可省略）"
grep -E '^[A-Z0-9_]+=' .env.example | cut -d= -f1
```
- **安全提醒**：絕對不可使用 `cat .env` 或 `cat .env.local` 印出任何機密數值。

### 4. 檢查內建示範靜態資料是否齊全（免 API Key 開箱即用）
```bash
test -f public/data/index.json && echo "public/data/index.json 存在" || echo "缺少 index.json"
ls -1 public/data/daily public/data/aggregates public/data/factors 2>/dev/null
```
- **預期存在的示範檔案**：
  - `public/data/index.json`
  - `public/data/daily/2025-12-10.json`、`2026-07-18.json`、`2026-11-30.json`
  - `public/data/aggregates/terms_monthly.json`
  - `public/data/factors/sources_and_plants.json`

---

## 階段二：透明安裝與執行確認單（須經使用者明確同意才可執行）

完成階段一唯讀檢查後，若發現缺少相依套件或準備啟動開發伺服器，AI 助理必須**先向使用者呈報以下確認單，並停下來等待使用者明確點頭同意後，才可執行任何安裝或啟動指令**：

### 1. 預計安裝的公開開源套件說明
若缺少 `node_modules/`，安裝指令**只會依據本專案 `package.json` 與 `bun.lock`** 安裝已列明之公開開源前端套件（全數符合 MIT 相容授權），主要包含：
- 核心框架：`next`、`react`、`react-dom`、`typescript`
- 樣式與介面：`tailwindcss`、`@tailwindcss/postcss`、`tw-animate-css`、`clsx`、`tailwind-merge`、`class-variance-authority`、`lucide-react`、`motion`
- 地理投影與手繪紙雕：`taiwan-atlas`、`d3-geo`、`topojson-client`、`roughjs`（搭配 `@types/d3-geo`、`@types/topojson-client`）

### 2. 即將執行的確切指令（依本機已安裝之工具二選一）
- **若本機已安裝 Bun（優先對齊 `bun.lock`）**：
  1. 安裝相依套件：`bun install`
  2. 啟動本機開發伺服器：`bun run dev`（預設監聽 `http://localhost:3000`）
  3. 選配驗證測試：`npx --yes tsx --test lib/air-quality.test.ts lib/map-geometry.test.ts lib/analytics.test.ts lib/healthMetrics.test.ts`
- **若本機使用 Node.js / npm**：
  1. 安裝相依套件：`npm install`
  2. 啟動本機開發伺服器：`npm run dev`（預設監聽 `http://localhost:3000`）
  3. 選配驗證測試：`npx --yes tsx --test lib/air-quality.test.ts lib/map-geometry.test.ts lib/analytics.test.ts lib/healthMetrics.test.ts`

> **強制停頓閘門**：**未經使用者明確回覆「同意執行」前，嚴禁自動執行 `bun install`、`npm install`、`bun run dev`、`npm run dev` 或任何會變更磁碟與開啟網路連線的指令。**

---

## 三、絕不執行清單（安全承諾）

為確保任何開發者在個人或公司電腦上使用本 Skill 皆能百分百安心，本指南白紙黑字承諾以下四項**絕對禁止行為**：

1. **絕不執行遠端下載並直接執行的未知程式**：嚴禁執行 `curl ... | sh`、`wget ... | bash` 或任何來源不明之線上自動安裝指令。
2. **絕不修改作業系統全域設定或提權操作**：嚴禁執行 `sudo`、修改系統 PATH、變更作業系統防火牆、或寫入專案資料夾外之系統全域設定。
3. **絕不存取專案目錄以外的個人檔案**：所有唯讀檢查與操作範圍嚴格限定於目前「島嶼氣息」專案根目錄內，絕不讀取使用者家目錄、SSH 金鑰、瀏覽器紀錄或其他專案資料。
4. **絕不讀取或外傳任何 `.env` 金鑰與憑證**：絕不印出 `.env`、`.env.local`、Firebase 服務帳號金鑰或 Cloudflare R2 金鑰之實際內容，亦不將任何環境設定傳送至外部伺服器。

---

## 四、跨電腦快速啟動指引

### 1. 開箱即用模式（內建示範資料，完全不需要 API Key）
- 只要 `node_modules/` 安裝完成且 `public/data/` 示範檔案齊全，直接啟動開發伺服器即可瀏覽 `http://localhost:3000`。
- 系統會自動以 `dataMode: "seed"`（擬真示範資料模式）完整呈現三主分頁（今日空氣手札、專業參數與成因偵探、首長任期對決）、立體紙雕地圖、雙色階、拉簾對比與科學換算公式，**不需申請任何外部金鑰，也不必建立 `.env.local`**。

### 2. 選配：未來切換為真實開放資料（Step 3 啟用後）
待完成 Step 3 雲端排程部署後，若需讓本機前端改讀遠端即時靜態 JSON，僅需複製 `.env.example` 為本機未入版的 `.env.local`，並依需求填入對應欄位：
- **前端公開資料來源（選配）**：`NEXT_PUBLIC_DATA_BASE_URL`（指向 Firebase Storage 或 Cloudflare R2 公開靜態 JSON 根網址；留空則自動回退至本機 `public/data/`）。
- **雲端排程後端專用（僅部署 Firebase Functions 時設於雲端 Secret，切勿加 `NEXT_PUBLIC_` 前綴）**：
  - `MOENV_API_KEY`：環境部環境資料開放平臺 API 金鑰
  - `DATA_STORAGE_PROVIDER`：`firebase`（預設）或 `r2`
  - 若選擇 Cloudflare R2，另設 `R2_ACCOUNT_ID`、`R2_BUCKET_NAME`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_PUBLIC_BASE_URL`
