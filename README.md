<div align="center">

<img src="public/og-cover.jpg" alt="島嶼氣息 — 復古木桌立體書紙雕臺灣空氣品質視覺化地圖封面" width="960" />

<br />
<br />

<img src="public/app-icon.png" alt="島嶼氣息應用程式圖示" width="76" />

# 島嶼氣息 — 臺灣空品立體紙雕視覺化與時空比對平台（Chronicle-TW）

**以多層立體書紙雕美學與雙世界觀視覺引擎，讓一般民眾三秒讀懂今日呼吸體感、專業研究者深入溯源空污成因，並以客觀基準檢視全臺跨屆施政軌跡。**

[![License: MIT](https://img.shields.io/badge/License-MIT-2E6B52.svg)](https://opensource.org/licenses/MIT)
[![Next.js](https://img.shields.io/badge/Next.js-15-1C1917.svg)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-靜態部署友善-F38020.svg)](https://pages.cloudflare.com/)

[系列入口 chronicle.tw](https://chronicle.tw) · [空品專站 air.chronicle.tw](https://air.chronicle.tw) · [系統規格書總覽](docs/spec/README.md) · [跨模型協作準則](AGENTS.md)

</div>

---

## 專案核心特色總覽

### 🌿 民眾體感首頁（今日空氣手札）
- **4 合 1 直覺體感地圖**：隱藏艱澀化學名詞，直接切換「**好空氣分數（0–100 分）**」、「**加拿大官方 AQHI 多污染物健康風險（1–10+）**」、「**Berkeley Earth 等效吸菸支數**」與「**四大生活行動紅綠燈**」。
- **生活行動與白話翻譯**：針對「戶外慢跑、開窗通風、孩童與過敏族、戶外曬衣」提供綠／黃／紅明確行動指引與在地白話解讀。
- **三層式透明度**：頂部常駐資料狀態條、卡片內嵌來源註記，點擊即可開啟「資料來源與公式手札」彈出視窗，完整公開每項指標之科學出處與算式。

### 📜 暖光紙雕 ⇄ 👻 惡靈風雙世界觀主題
- **預設主題 — 暖光紙雕（`papercraft`）**：沉穩胡桃木桌舞台、暖黃桌燈光暈、厚磅水彩棉紙畫布、多層象牙立體書紙雕臺灣浮雕、折紙中央山脈、復古齒孔離島郵票與金色粒子風軌；並內建對稱的**「紙雕生態特效」動態圖層**（空氣清新區有立體摺紙白鶴／海鷗滑翔與暖金微光光屑，空污警戒區則浮現戴口罩的立體霧霾紙雲；全臺微縮地標更結合風速驅動風車、台北 101 與高雄 85 大樓暖光窗燈、旗津渡輪海浪、阿里山飄移雲海與依運轉率伸縮之電廠棉絮煙霧）。
- **一鍵切換 — 惡靈風（`castlevania`）**：深淵黑曜石桌與冷冽血月暗角、哥德魔導書高對比介面、尖塔吸血鬼古堡主塔（盤旋小蝙蝠）、中央山脈殘破古堡與古墓十字架、幽冥靈魂風軌、古堡煉獄石造魔爐、離島古老墓園石碑框與鍛鐵古銀拉簾，並內建**「靈體特效」動態圖層**（空氣清新區出現微笑漂浮的可愛小幽靈、空污嚴重區出現紅眼怨靈盤踞）；同步提供選配的「**RPG 魔導書副標**」與一鍵切回「**環境部標準 AQI**」官方色階，支援 `?theme=castlevania` 與 `?theme=ghost` 網址分享。

### 🔬 專業參數與雙模式比對
- **7 項完整污染指標**：涵蓋 `AQI`、`PM2.5`、`PM10`、`O3`、`NO2`、`SO2`、`CO`，搭配本機離線 `taiwan-atlas` + `d3-geo` + `topojson-client` + `roughjs` 固定 `seed` 向量繪製（零外部圖磚依賴）。
- **三種時空探索模式**：支援「單時探索（含 24 小時有效時段動畫播放與 2.5D 立體俯視）」、「左右並排同步醒目顯示對比」與「拉簾式滑桿對比」，並具備有效時段防呆與完整 URL 狀態分享。
- **7 座火力電廠與污染成因偵探面板**：於地圖即時標示林口、大潭、通霄、台中、麥寮、興達、大林 7 座主要火力發電廠機組運轉率；點擊任一縣市即可展開偵探面板，整合 **TEDS 13.0 點／線／面排放清冊比例**、**24 小時化學指紋曲線（交通 NO2／CO 與燃煤 SO2）**、**富貴角／馬祖背景站與境內測站屬性對照**，以及**上風處電廠關聯研判**。

### 🏛️ 首長任期與事件編年史（三大子檢視）
- **跨屆任期地圖對決**：2014–2026 跨三屆法定任期對照，支援「民眾體感視角（好空氣分數與年累積等效吸菸支數）」與「專業統計視角」雙模式切換、全國 22 縣市與同空品區基準校正、季節同期對齊與補選／代理子區間年化統計。
- **歷年年度趨勢複合圖（Step 5.5）**：採資料驅動動態年份軸（預設 `2014–2026`，可一鍵展開 `2008–2026` 全部可用年份並相容未來往前擴充與 `null` 缺值），以漸層長條、平滑趨勢折線與頂部數值小卡呈現 PM2.5／好空氣分數／不良空品天數／等效吸菸支數四大年度指標；內建 2024 修訂現行 `12.0` 與舊制 `15.0 μg/m³` 雙國家標準虛線、全臺平均基準線、純年份零人名中立設計與**一鍵匯出高解析 PNG 圖卡**。
- **環團發聲與空品編年史（Step 5）**：整合 2014–2026 臺灣各縣市環保團體發聲、遊行與公聽會事件，每筆強制檢附公開查證來源網址，自動對照事件當下 PM2.5 與全臺相對位置，並提供選前 90 天篩選、預設中性任期色帶與跨任期聲量密度對照表。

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

啟動後於瀏覽器開啟 `http://localhost:3000` 即可瀏覽完整平台。

### 2. 測試、建置與程式碼檢查指令

```bash
# 執行全部純邏輯、公式與資料轉檔單元測試（47 項，使用 Node 內建 node:test）
npx --yes tsx --test lib/*.test.ts

# 驗證 TypeScript 型別與 Next.js 正式環境建置
npm run build

# 執行 ESLint 程式碼品質檢查
npm run lint
```

### 3. 純 Cloudflare 正式部署架構（Pages ＋ R2 ＋ Workers Cron）

正式站點（`https://air.chronicle.tw`）採**純 Cloudflare 零出口流量費架構**，前端、資料儲存與定時排程完全解耦：

1. **建立 Cloudflare R2 儲存桶（`chronicle-tw-air-data`）**：綁定公開自訂網域 `https://air-data.chronicle.tw`（啟用 CORS 允許 `https://air.chronicle.tw` 讀取）。
2. **離線匯入環境部歷年 CSV（選配）**：將環境部歷年逐時 CSV 放進本機 `raw_data/` 後執行 `node scripts/import-moenv-history.mjs --input raw_data --output dist-r2/data`，將產出之 `daily/`、`aggregates/` 與 `index.json` 上傳至 R2 的 `data/` 路徑。
3. **部署定時排程 Worker（`workers/air-cron/`）**：
   ```bash
   cd workers/air-cron
   cp wrangler.toml.example wrangler.toml   # 填入本機 account_id（不會進入 Git 版控）
   npm install
   npx wrangler secret put MOENV_API_KEY    # 安全注入環境部開放平臺金鑰
   npm run deploy
   ```
   部署後將自動於每小時第 15 分（`15 * * * *`）同步環境部 `aqx_p_432` 與台電即時發電量，並於每月 1 日臺灣時間 09:30（`30 1 1 * *`）彙整上月資料至任期月報與歷年趨勢。
4. **部署前端至 Cloudflare Pages**：於環境變數設定 `NEXT_PUBLIC_SITE_URL="https://air.chronicle.tw"` 與 `NEXT_PUBLIC_DATA_BASE_URL="https://air-data.chronicle.tw/data"`，前端狀態條即會自動由示範模式切換為「**🟢 即時資料已同步**」。

### 4. 跨電腦協作與 AI 助理安全開發指引

為確保不同電腦與多種 AI 開發助理（Gemini、Claude、Codex、Cursor 等）協作時維持一致規範與系統安全，開始修改程式碼或於新環境初始化前，請務必依序查閱：

1. **[`AGENTS.md`](AGENTS.md)**：最高協作準則，規範臺灣正體中文慣用詞、禁止更換離線紙雕底圖引擎、保護既有已完成階段功能與 MIT 授權合規要求。
2. **[`CONTRIBUTING.md`](CONTRIBUTING.md)**：社群開源貢獻流程，以及空品資料勘誤／環團事件補登強制附公開原始網址之事實查核門檻。
3. **[`docs/spec/README.md`](docs/spec/README.md)**：完整系統規格書總覽、健康換算公式與分階段／分主題設計檔案索引。
4. **[`.agents/skills/env-check/SKILL.md`](.agents/skills/env-check/SKILL.md)**：安全透明的跨電腦環境檢查指南（採唯讀檢查優先，未經開發者確認不主動修改系統或安裝套件）。

---

## 系統技術架構、開發進度與目錄導覽

### 系統技術架構

| 層級 | 採用技術與套件 | 授權與架構說明 |
| :--- | :--- | :--- |
| **前端框架** | Next.js 15（App Router）、React 19、TypeScript 5.9 | 靜態預渲染友善，適用 Cloudflare Pages／Vercel 等現代部署環境（MIT 授權） |
| **樣式與動態** | Tailwind CSS v4、`tw-animate-css`、`motion`、`lucide-react` | 採用 `@custom-variant` 實作零衝突多世界觀佈景切換（MIT／ISC 授權） |
| **地圖紙雕引擎** | `taiwan-atlas`、`d3-geo`、`topojson-client`、`roughjs` | 純本機離線 TopoJSON 向量投影與固定 `seed` 手繪描邊，無外部圖磚依賴（MIT／ISC／BSD 授權） |
| **資料與驗證** | 靜態預聚合 JSON（`public/data/`）、`node:test` + `tsx` | 核心科學公式、時空比對、幾何投影與主題色階皆具單元測試把關 |

### 實際專案目錄結構

> **注意**：本專案採用 Next.js App Router 根目錄配置，**沒有 `src/` 目錄**。

```text
Chronicle-TW/
├── AGENTS.md                         # 跨模型開發協作最高準則
├── README.md                         # 開源專案首頁說明檔（本檔案）
├── LICENSE                           # MIT 開源授權條款
├── CONTRIBUTING.md                   # 社群貢獻與事實查核規範
├── .github/ISSUE_TEMPLATE/           # 資料勘誤與環團事件補登 Issue 範本
├── .agents/skills/env-check/SKILL.md # 跨電腦唯讀安全環境檢查指南
├── app/                              # Next.js 15 App Router（layout.tsx 含完整 SEO/JSON-LD、page.tsx、globals.css）
├── components/                       # 互動 UI 元件（三主分頁、立體紙雕地圖、拉簾、偵探面板、任期對決、年度趨勢、環團編年史）
├── hooks/                            # 共用 React Hooks
├── lib/                              # 純 TypeScript 科學公式、主題引擎、資料抽離層與 *.test.ts 單元測試
├── public/
│   ├── og-cover.jpg                  # 社群分享 OpenGraph 與專案封面圖（1200×630）
│   ├── app-icon.jpg / app-icon.png   # 應用程式品牌圖示
│   ├── robots.txt / sitemap.xml      # 搜尋引擎索引設定與網站地圖
│   └── data/                         # 內建靜態預聚合 JSON（index.json、daily/、aggregates/、factors/、events/）
├── scripts/                          # 離線示範資料建置與環境部歷年 CSV 轉檔程式（import-moenv-history.mjs）
├── workers/air-cron/                 # 獨立純 Cloudflare Workers 定期同步排程（每小時＋每月 1 日寫入 R2）
└── docs/spec/                        # 全階段規格書與多世界觀主題設計文件
```

### 各階段開發進度（全階段已完成）

| 階段 | 規格書連結 | 目前狀態 | 交付內容摘要 |
| :--- | :--- | :--- | :--- |
| **Step 1** | [立體紙雕地圖與雙模式比較器](docs/spec/steps/step-1-core-map.md) | **已完成** | 離線向量立體紙雕地圖、離島郵票、單時／並排／拉簾對比、雙色階與 7 項指標 |
| **Step 2** | [首長任期對決與污染成因偵探](docs/spec/steps/step-2-terms-detective.md) | **已完成** | 2014–2026 三屆任期對決、全國／空品區校正、TEDS 13.0 與上風處電廠偵探面板 |
| **Step 2.5** | [生活體感首頁、三主分頁與資料透明](docs/spec/steps/step-2.5-home-ux.md) | **已完成** | 今日空氣手札首頁、AQHI／好空氣分數／等效吸菸支數、三主分頁與三層透明度 |
| **Step 3** | [純 Cloudflare 排程、歷年 CSV 轉檔與開源發布](docs/spec/steps/step-3-etl-cloudflare.md) | **已完成** | `NEXT_PUBLIC_DATA_BASE_URL` R2 抽離、環境部歷年 CSV 清洗轉檔、Workers Cron 排程、完整 SEO／JSON-LD 與 MIT 開源發布套件 |
| **Step 4** | [多世界觀主題引擎](docs/spec/steps/step-4-world-themes.md) | **已完成** | `papercraft` ⇄ `castlevania` 即時雙世界觀切換、`?theme=` 同步、紙雕生態動態與惡靈風靈體特效 |
| **Step 5** | [臺灣各縣市環團空污事件時間軸](docs/spec/steps/step-5-advocacy-events.md) | **已完成** | 整合於分頁三之公民環團事件時間軸、強制附原始新聞網址、自動空品對照、選前 90 天篩選與聲量密度表 |
| **Step 5.5** | [歷年年度空品趨勢複合圖](docs/spec/steps/step-5.5-yearly-trends.md) | **已完成** | 動態年份軸（2008–2026、相容往前擴充與缺值）、雙國家 PM2.5 標準線、全臺平均基準線與高解析 PNG 圖卡匯出 |

---

## 雙軌授權與中立科普免責聲明

### 雙軌授權（Dual-Track Licensing）

1. **程式碼與原創插畫 — MIT License**
   - 本專案所有原始碼、元件介面設計與原創視覺資產（包含封面圖、應用程式圖示、立體紙雕山脈、離島郵票與哥德紋章框、微縮地標、電廠圖示等）均採 **MIT License** 開放原始碼。
   - 本專案相依套件均符合 MIT 相容授權（MIT、ISC、Apache-2.0、BSD），不含具傳染性之 GPL 套件。
2. **政府公開資料與圖資 — 政府資料開放授權條款-第 1 版（OGDL 1.0）**
   - **環境部**：空氣品質即時與歷史監測資料、臺灣空氣污染物排放清冊（TEDS 13.0）。
   - **台灣電力公司**：各機組即時發電量與裝置容量公開資料。
   - **內政部／社群向量圖資**：縣市行政區界圖資（透過 [`taiwan-atlas`](https://github.com/g0v/twgeojson) 離線向量化處理）。
   - 上述資料均依中華民國「**政府資料開放授權條款-第 1 版（Open Government Data License, version 1.0）**」使用並標明出處。

### 中立與科普免責聲明

- **民間非官方開源平台**：本專案為獨立公民科技與資料視覺化開源平台，非任何政府機關官方網站；所有空氣品質與發電數據均以環境部及台灣電力公司原始公告為準。
- **科普風險溝通參考，非醫療診斷**：平台呈現之好空氣分數、加拿大 AQHI 風險模型與 Berkeley Earth 等效吸菸支數，皆為大眾環境健康風險溝通之科普換算工具，**不構成個人醫療診斷或臨床建議**；呼吸道或心血管敏感族群請遵從專業醫師評估。
- **客觀資料對照與事實查核**：首長任期對決與規劃中之環團空污事件時間軸，僅彙整可公開查證之歷史數據並提供基準校正對照工具，**不代表任何政黨、政治人物或民間團體立場**。歡迎社群協助歷史資料勘誤或事件補登，提交時請務必檢附可公開查證之政府官方公告或新聞媒體原始網址。
