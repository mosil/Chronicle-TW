<div align="center">

<img src="public/og-chronicle.png" alt="島嶼編年史 — 復古胡桃木桌上攤開的立體書紙雕臺灣圖誌封面" width="960" />

<br />
<br />

<img src="public/chronicle-icon.png" alt="島嶼編年史品牌圖示" width="76" />

# 島嶼編年史（Chronicle-TW）— 臺灣公共數據立體書視覺化系列

**以多層立體書紙雕工藝美學與「暖光紙雕 ⇄ 惡靈風」雙世界觀引擎，記錄臺灣的空氣呼吸、能源脈動與環境治理軌跡。**

[![License: MIT](https://img.shields.io/badge/License-MIT-2E6B52.svg)](https://opensource.org/licenses/MIT)
[![Next.js](https://img.shields.io/badge/Next.js-15-1C1917.svg)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-純靜態匯出-F38020.svg)](https://pages.cloudflare.com/)

[系列入口 chronicle.tw](https://chronicle.tw/) · [VOL. 01 島嶼氣息 /air](https://chronicle.tw/air) · [VOL. 02 島嶼電流 /power](https://chronicle.tw/power) · [系統規格書總覽](docs/spec/README.md) · [跨模型協作準則](AGENTS.md)

</div>

---

## 系列書冊總覽

| 冊次 | 專冊名稱與路由 | 狀態 | 核心內容 |
| :--- | :--- | :--- | :--- |
| **系列首頁** | **《島嶼編年史》**（`/`） | **現正上線** | 立體書總目錄與雙主題跨冊切換入口 |
| **VOL. 01** | **《島嶼氣息》**（`/air`） | **現正上線** | 臺灣 22 縣市空品立體紙雕地圖、今日空氣手札、雙時空拉簾、污染成因偵探、火力電廠減煤對照、首長任期對決、歷年年度趨勢與環團事件編年史 |
| **VOL. 02** | **《島嶼電流》**（`/power`） | **現正上線** | 臺灣即時發電量與備轉容量燈號、動態風光水火紙雕地圖、24 小時日夜鴨子曲線、2014–2026 能源轉型雙時空拉簾、電力排碳係數、22 縣市綠電排行與機組除役商轉編年史 |

---

## 專案核心特色總覽

### 🌿 VOL. 01《島嶼氣息》— 民眾體感首頁（今日空氣手札）
- **4 合 1 直覺體感地圖**：隱藏艱澀化學名詞，直接切換「**好空氣分數（0–100 分）**」、「**加拿大官方 AQHI 多污染物健康風險（1–10+）**」、「**Berkeley Earth 等效吸菸支數**」與「**四大生活行動紅綠燈**」。
- **生活行動與白話翻譯**：針對「戶外慢跑、開窗通風、孩童與過敏族、戶外曬衣」提供綠／黃／紅明確行動指引與在地白話解讀。
- **三層式透明度**：頂部常駐資料狀態條、卡片內嵌來源註記，點擊即可開啟「資料來源與公式手札」彈出視窗，完整公開每項指標之科學出處與算式。

### 📜 暖光紙雕 ⇄ 👻 惡靈風雙世界觀主題（全站同步）
- **預設主題 — 暖光紙雕（`papercraft`）**：沉穩胡桃木桌舞台、暖黃桌燈光暈、厚磅水彩棉紙畫布、多層象牙立體書紙雕臺灣浮雕、折紙中央山脈、復古齒孔離島郵票與金色粒子風軌；並內建**「紙雕生態特效」動態圖層**（空氣清新區有立體摺紙白鶴／海鷗滑翔，空污警戒區則浮現戴口罩的立體霧霾紙雲，並連動風速風車、微縮地標暖燈、阿里山雲海與電廠棉絮煙霧）。
- **一鍵切換 — 惡靈風（`castlevania`）**：深淵黑曜石桌與冷冽血月暗角、哥德魔導書高對比介面、尖塔吸血鬼古堡主塔、中央山脈殘破古堡與古墓十字架、幽冥靈魂風軌、煉獄石造魔爐、離島石碑框與鍛鐵古銀拉簾，並內建**「靈體特效」動態圖層**與選配「**RPG 魔導書副標**」，全站跨 `/`、`/air`、`/power` 同步保留偏好。

### 🔬 專業參數、污染成因偵探與火力電廠減煤對照
- **7 項完整污染指標與三種時空模式**：涵蓋 `AQI`、`PM2.5`、`PM10`、`O3`、`NO2`、`SO2`、`CO`，搭配本機離線 `taiwan-atlas` + `d3-geo` + `topojson-client` + `roughjs` 固定 `seed` 向量繪製（零外部圖磚依賴），支援單時探索（含 2.5D 立體俯視）、左右並排同步對比與拉簾滑桿對比。
- **污染成因偵探與鄰近電廠減煤手札卡**：結合 **TEDS 13.0 點／線／面排放清冊比例**、**24 小時化學指紋曲線**、**背景站與境內測站對照**、**上風處電廠關聯研判**，並呈現鄰近主要火力電廠（台中、興達、大林、林口、麥寮）2014–2026 年度用煤減量與減煤降載／煤質改善／環保設備／以氣代煤里程碑，一鍵銜接至 `/power`《島嶼電流》。

### 🏛️ 首長任期與事件編年史（三大子檢視）
- **跨屆任期地圖對決**：2014–2026 跨三屆法定任期對照（歷年數字目前為示範資料），2026–2030 新任期先顯示累積進度，支援「民眾體感視角」與「專業統計視角」雙模式切換、全國 22 縣市與同空品區基準校正、季節同期對齊與補選／代理子區間年化統計。
- **歷年年度趨勢複合圖（含電廠用煤量次 Y 軸疊加）**：資料驅動動態年份軸（預設 `2014–2026`，可展開 `2008–2026` 並相容往前擴充與 `null` 缺值），提供 PM2.5／好空氣分數／不良空品天數／等效吸菸支數四大指標、雙國家 PM2.5 標準線（12.0／15.0 μg/m³）、電廠用煤曲線與分類里程碑疊加、純年份零人名中立設計與**一鍵匯出高解析 PNG 圖卡**。
- **環團發聲與空品編年史**：整合 2014–2026 臺灣各縣市環保團體發聲、遊行與公聽會事件，每筆強制檢附公開查證來源網址，自動對照事件當下 PM2.5 與全臺相對位置，並提供選前 90 天篩選、預設中性任期色帶與跨任期聲量密度對照表。

### ⚡ VOL. 02《島嶼電流》（`/power`）
- **即時電力手札與 24 小時日夜鴨子曲線**：以離線立體紙雕地圖呈現全臺 21 座代表電力設施（離岸風機轉速與光電陣列亮度隨小時動態聯動）、8 大能源別即時占比、台電備轉容量四色燈號、一句話白話解讀與 24 小時鴨子曲線輪播拉軸。
- **2014–2026 能源轉型雙時空對比與編年史**：提供任意兩年再生能源版圖拉簾／並排對比、發電結構堆疊面積圖、電力排碳係數曲線（`kg CO₂e/kWh`）、22 縣市綠電排行榜，以及 16 筆機組除役與商轉里程碑（火力電廠事件可一鍵連動 `/air` 檢視當地空品趨勢）。

---

## 本機快速啟動與跨電腦環境檢查

本專案內建完整之靜態預聚合擬真示範資料（`public/data/`），**免申請任何 API Key、免架設後端資料庫即可開箱即用**。

### 1. 本機快速啟動

支援 **Bun**（專案鎖定檔為 `bun.lock`）或 **Node.js >= 20（npm）**：

```bash
# 複製專案
git clone https://github.com/mosil/Chronicle-TW.git
cd Chronicle-TW

# 方式 A：使用 Bun（推薦）
bun install
bun run dev

# 方式 B：使用 npm
npm install
npm run dev
```

啟動後於瀏覽器開啟 `http://localhost:3000`（系列首頁）、`http://localhost:3000/air`（島嶼氣息）或 `http://localhost:3000/power`（島嶼電流）。

### 2. 測試、建置與程式碼檢查指令

```bash
# 執行全部純邏輯、公式、電廠減煤、島嶼電流與 Worker 單元測試（使用 Node 內建 node:test）
npx --yes tsx --test lib/*.test.ts workers/air-cron/src/index.test.ts

# 驗證 TypeScript 型別與 Next.js 純靜態匯出建置（產出 out/）
npm run build

# 執行 ESLint 程式碼品質檢查
npm run lint
```

### 3. 純 Cloudflare 正式部署架構（Pages ＋ R2 ＋ Workers Cron）

正式站點（`https://chronicle.tw`）採**純 Cloudflare 零出口流量費架構**，前端靜態匯出、資料儲存與定時排程完全解耦：

1. **建立 Cloudflare R2 儲存桶（`chronicle-tw-air-data`）**：綁定公開自訂網域 `https://air-data.chronicle.tw`（啟用 CORS 允許 `https://chronicle.tw` 讀取）。
2. **離線匯入環境部歷年 CSV（選配）**：將環境部歷年逐時 CSV 放進本機 `raw_data/` 後執行 `node scripts/import-moenv-history.mjs --input raw_data --output dist-r2/data`，將產出之 `daily/`、`aggregates/` 與 `index.json` 上傳至 R2 的 `data/` 路徑。
3. **部署定時排程 Worker（`workers/air-cron/`）**：支援 Cloudflare Workers Builds 連動 GitHub 全雲端自動部署（根目錄設為 `workers/air-cron`、路徑監看設定為 `workers/air-cron/**`，已啟用 `[observability]` 紀錄與唯讀健康檢查端點，並於 Cloudflare 後台以加密 Secret 注入 `MOENV_API_KEY`，不將任何金鑰或 `account_id` 寫入版控）。部署後每小時第 15 分（`15 * * * *`）同步環境部 `aqx_p_432` 與台電即時發電量，每月 1 日臺灣時間 09:30（`30 1 1 * *`）彙整上月資料。
4. **部署前端至 Cloudflare Pages**：建置指令 `npm run build`、輸出目錄 `out`；於環境變數設定 `NEXT_PUBLIC_SITE_URL="https://chronicle.tw"` 與 `NEXT_PUBLIC_DATA_BASE_URL="https://air-data.chronicle.tw/data"`，前端即自動切換為「**🟢 即時資料已同步**」。
5. **透過 Release Tag 或 GitHub Actions 手動觸發正式部署（品質把關 ＋ 條件部署）**：
   - 日常推送至 `main` 或建立 PR 時，`.github/workflows/ci-quality.yml` 會自動執行免費品質把關（單元測試、型別檢查與靜態匯出驗證），**不會消耗 Cloudflare Pages 建置額度**。
   - 於 Cloudflare Pages 建立 Deploy Hook 並存入 GitHub Repository Secret `CF_PAGES_DEPLOY_HOOK` 後，即可透過以下任一方式觸發正式部署（`.github/workflows/release-deploy.yml` 會先重跑完整測試與建置，全數通過才呼叫 Deploy Hook）：
     - **方式 A（版本標籤發布）**：`git tag v1.0.0 && git push origin v1.0.0`
     - **方式 B（網頁手動觸發）**：前往 GitHub 專案的 **Actions** ➔ 選取 **Release Deploy（條件觸發正式部署）** ➔ 點選 **Run workflow**。
6. **全雲端環團編年史歷史回補與每週新聞自動 PR（免本機執行）**：
   - 支援於 GitHub **Actions** 手動觸發 **Advocacy Chronicle Backfill & Link Upgrade PR**（`.github/workflows/advocacy-backfill-pr.yml`，可選 `upgrade` 現有連結直連升級或 `backfill` 指定年份歷史回補），以及每週一自動執行的 **Weekly Advocacy News Scout PR**（`.github/workflows/weekly-advocacy-scout.yml`）；兩者皆須通過 HTTP 200 與網頁 `<title>` 關鍵詞實測驗證、`npm run verify:links` 與單元測試後才開立審核用 Pull Request（無異動時不建立空白 PR）。
   - **初次啟用權限設定**：請前往 GitHub 專案的 **`Settings` ➔ `Actions` ➔ `General` ➔ `Workflow permissions`**，勾選 **`Allow GitHub Actions to create and approve pull requests`**。

### 4. 跨電腦協作與規格文件導覽

- **[`AGENTS.md`](AGENTS.md)**：跨模型最高協作準則（臺灣正體中文規範、離線紙雕底圖保護、靜態匯出規範與新增頁面強制 SEO 檢核）。
- **[`CONTRIBUTING.md`](CONTRIBUTING.md)**：社群開源貢獻流程與事實查核門檻。
- **[`docs/spec/seo.md`](docs/spec/seo.md)**：《島嶼編年史》長期 SEO 與多專頁搜尋能見度規範。
- **[`.agents/skills/env-check/SKILL.md`](.agents/skills/env-check/SKILL.md)**：安全透明的跨電腦唯讀環境檢查指南。

> 如需查閱完整系統規格、視覺設計與各階段開發紀錄，請見 [`docs/spec/README.md`](docs/spec/README.md)。

---

## 雙軌授權與中立科普免責聲明

### 雙軌授權（Dual-Track Licensing）

1. **程式碼與原創插畫 — MIT License**
   - 本專案所有原始碼、元件介面設計與原創視覺資產（包含封面圖、應用程式圖示、立體紙雕山脈、離島郵票與哥德紋章框、微縮地標、電廠圖示等）均採 **MIT License** 開放原始碼。
   - 本專案相依套件均符合 MIT 相容授權（MIT、ISC、Apache-2.0、BSD），不含具傳染性之 GPL 套件。
2. **政府公開資料與圖資 — 政府資料開放授權條款-第 1 版（OGDL 1.0）**
   - **環境部**：空氣品質即時與歷史監測資料、臺灣空氣污染物排放清冊（TEDS 13.0）。
   - **台灣電力公司**：各機組即時發電量、裝置容量與歷年環境保護報告書公開統計。
   - **內政部／社群向量圖資**：縣市行政區界圖資（透過 [`taiwan-atlas`](https://github.com/g0v/twgeojson) 離線向量化處理）。
   - 上述資料均依中華民國「**政府資料開放授權條款-第 1 版（Open Government Data License, version 1.0）**」使用並標明出處。

### 中立與科普免責聲明

- **民間非官方開源平台**：本專案為獨立公民科技與資料視覺化開源平台，非任何政府機關官方網站；所有空氣品質與發電數據均以環境部及台灣電力公司原始公告為準。
- **科普風險溝通參考，非醫療診斷**：平台呈現之好空氣分數、加拿大 AQHI 風險模型與 Berkeley Earth 等效吸菸支數，皆為大眾環境健康風險溝通之科普換算工具，**不構成個人醫療診斷或臨床建議**；呼吸道或心血管敏感族群請遵從專業醫師評估。
- **客觀資料對照與事實查核**：首長任期對決、火力電廠減煤對照與環團空污事件時間軸，僅彙整可公開查證之歷史數據並提供基準校正對照工具，**不代表任何政黨、政治人物或民間團體立場**。歡迎社群協助歷史資料勘誤或事件補登，提交時請務必檢附可公開查證之政府官方公告或新聞媒體原始網址。
