# 《島嶼編年史（Chronicle-TW）》系統規格書總覽

> **系列定位**：《島嶼編年史（Chronicle-TW）》— 臺灣公共數據立體書視覺化系列（首頁 `/` 總入口、`VOL. 01 島嶼氣息` `/air`、`VOL. 02 島嶼電流` `/power`）
> **語言規範**：全專案規格書、介面文案、程式註解與討論回覆，一律使用**臺灣正體中文慣用詞**。
> **授權模式**：雙軌授權（原始碼與原創向量插畫採 MIT License；政府開放資料依「政府資料開放授權條款-第 1 版 (OGDL 1.0)」標註出處）。

---

## 1. 專案願景與多專頁系列架構

《島嶼編年史（Chronicle-TW）》是一套結合**立體書紙雕工藝美學**、**立體紙雕／惡靈古堡／童話繪本／水墨江湖／仙俠御劍五世界觀**與**嚴謹公共環境數據分析**的臺灣互動圖誌平台，目前已規劃並上線三大核心路由：

- **系列入口（`/`，《島嶼編年史》）**：立體書櫥窗總覽全系列公共數據專冊；主大圖與書冊封面由 `lib/themeCovers.ts` 隨目前主題即時切換（固定比例零版面跳動、`250ms` 淡入、破圖安全降級回暖光紙雕基準，靜態 SEO `og:image` 維持不變）；兩張書冊卡片皆採精簡 **`翻開 →`** 按鈕並支援點擊整卡觸發全域持久三段式精裝立體書 3D 翻書轉場（由掛載於 `app/layout.tsx` 之 `BookFlipProvider` 承接目前主題封面原位 FLIP 起飛居中 ➔ 書封立體翻開擴張全幅扉頁幕 ➔ 偵測目標路由就緒後柔和淡出，五世界觀質感適配、零切片、保留原生新分頁點擊與 `prefers-reduced-motion` 無障礙防護）。
- **VOL. 01《島嶼氣息》（`/air`）**：完整承載臺灣 22 縣市空氣品質視覺化與時空比對平台（移除多餘 2.5D 傾角切換，採用「動靜分離」GPU `translate3d/scale` 420ms 過渡 ＋ 靜止寫入真實 `viewBox` 原生銳利向量重繪之點擊縣市平滑居中放大聚焦、行動輕量化防閃爍、地圖底部浮動 HUD 摘要條、可點擊動態角色／測站／電廠詳情氣泡卡，以及 `{ cache: 'no-store' }` 防快取自動鎖定最新觀測基準與誠實示範／即時標示）：
  - **生活有感（分頁一：今日空氣手札）**：加拿大官方 AQHI、好空氣 0–100 分、Berkeley Earth 等效吸菸支數與四大生活行動紅綠燈。
  - **專業溯源（分頁二：專業參數與成因偵探）**：7 項化學指標、單時／並排／拉簾雙時空對比、50 座測站屬性、TEDS 13.0、7 座火力電廠上風處關聯與 **Step 6 鄰近火力電廠減煤／煤質改善手札卡**。
  - **客觀檢視（分頁三：首長任期與事件編年史）**：整合「跨屆任期地圖對決」、「歷年年度趨勢（含 Step 6 火力電廠用煤量次 Y 軸與分類里程碑疊加）」與「環團發聲與空品編年史」。
- **VOL. 02《島嶼電流》（`/power`）**：完整上線之臺灣電力結構與能源轉型立體圖譜，包含三大子分頁（平常瀏覽網址保持純淨 `/power`，點擊「複製分享連結」時按需產生純前端 `#v=` 精簡分享碼）：
  - **即時電力手札與鴨子曲線（`live`）**：立體紙雕動態電力設施地圖（風機轉速、光電亮度、抽蓄水力狀態隨小時聯動）、8 大能源別占比、備轉容量燈號、22 縣市再生能源分布圖層與 24 小時鴨子曲線播放拉軸。
  - **能源轉型雙時空對比（`transition`）**：2014–2026 任意兩年拉簾／並排對比、發電結構堆疊面積圖、電力排碳係數曲線與 22 縣市再生能源排行。
  - **機組除役與新商轉編年史（`chronicle`）**：16 筆核電除役、舊煤退場與燃氣／離岸風電／儲能商轉事件，火力電廠事件可一鍵以 `/air#v=...` 連動檢視該區空品趨勢（落地還原後立即整理回純淨 `/air`）。

---

## 2. 實際專案目錄結構

> **重要提醒**：本專案採用 Next.js App Router 根目錄架構，**沒有 `src/` 目錄**；所有路由、元件與邏輯模組皆直接置於根目錄對應資料夾中，套件鎖定檔為 `bun.lock`。

```text
/
├── AGENTS.md                         # 跨模型（Gemini / Claude / Codex / Cursor）共同協作準則
├── .agents/
│   └── skills/
│       └── env-check/
│           └── SKILL.md              # 跨電腦安全透明環境檢查與啟動指南
├── app/                              # Next.js 15 App Router 多專頁進入點（純靜態匯出 output: 'export'）
│   ├── globals.css                   # Tailwind CSS v4 樣式、木桌舞台與紙雕／惡靈風主題變數
│   ├── layout.tsx                    # 根版面配置、標準 Google Fonts <link> 與主站預設 Metadata
│   ├── page.tsx                      # 首頁 /：《島嶼編年史》系列總入口（專屬 SEO 與 JSON-LD）
│   ├── air/page.tsx                  # /air：VOL. 01《島嶼氣息》空品主站（專屬 SEO 與 JSON-LD）
│   └── power/page.tsx                # /power：VOL. 02《島嶼電流》正式上線主頁（WebApplication + Dataset JSON-LD）
├── components/                       # 瀏覽器端互動與視覺元件（皆具 'use client'）
│   ├── ChronicleHeader.tsx           # 全站共用麵包屑書目導覽列（品牌縮圖、書目下拉切換器、長者友善字級切換與世界觀下拉畫廊選單）
│   ├── VolumeSubTabs.tsx             # /air 與 /power 共用高對比凹槽托盤子分頁列（WCAG AA+）
│   ├── ExpandableNote.tsx            # 全站共用漸進式收合說明元件（五世界觀適配，避免文字牆）
│   ├── ChronicleHomeHub.tsx          # 首頁 /：《島嶼編年史》書冊櫥窗主介面（五主題動態封面、精裝書架微互動與原位 FLIP 3D 翻書觸發）
│   ├── ThemeCoverImage.tsx           # 全站五主題動態封面元件（250ms 柔和交叉淡入、prefers-reduced-motion 支援與 onError 降級）
│   ├── StorybookIllustrations.tsx    # 童話繪本專屬純 SVG 角色與電力設施插畫
│   ├── WuxiaIllustrations.tsx        # 水墨江湖專屬純 SVG 飛燕俠影、鑄劍打鐵坊、古風帆布風車與硃砂方印插畫
│   ├── XianxiaIllustrations.tsx      # 仙俠御劍專屬純 SVG 浮空仙山瓊樓、八卦玉框、御劍白鶴道童、煉丹八卦爐與聚靈金陣插畫
│   ├── BookFlipProvider.tsx          # 全域根版型翻書轉場狀態中樞（跨路由持久承接、同步傳遞目前主題封面、路徑就緒偵測與逾時防呆）
│   ├── BookFlipTransition.tsx        # 全域精裝立體書三段式 3D 翻書轉場覆蓋層（motion + CSS 3D，五主題封面與裝幀質感適配）
│   ├── PowerAtlas.tsx                # /power：《島嶼電流》三主分頁互動工作區中樞
│   ├── PowerTaiwanMap.tsx            # /power：臺灣 22 縣市與 21 座動態電力設施立體紙雕地圖
│   ├── DuckCurveChart.tsx            # /power：24 小時日夜鴨子曲線與輪播控制元件
│   ├── PowerTransitionPanel.tsx      # /power：2014–2026 能源轉型拉簾對比、堆疊面積圖、排碳係數與 22 縣市排行
│   ├── PowerChroniclePanel.tsx       # /power：機組除役與新商轉編年史（含火力電廠一鍵跳轉 /air）
│   ├── PowerGridPreview.tsx          # 相容轉接層（重新匯出 PowerAtlas）
│   ├── AirQualityAtlas.tsx           # /air：《島嶼氣息》三主分頁狀態中樞、localStorage 個人偏好、sessionStorage 暫存與按需分享連結
│   ├── HomeAirJournal.tsx            # 分頁一：今日空氣手札（4 合 1 體感地圖與縣市手札卡）
│   ├── WatercolorMap.tsx             # 立體書紙雕臺灣 SVG 地圖引擎（動靜分離銳利向量縮放、離島郵票與可點擊氣泡卡）
│   ├── SwipeComparisonStage.tsx      # 黃銅拉簾滑桿對比舞台
│   ├── ComparisonHoverCard.tsx       # 零版面位移（Zero-CLS）同步差異對比卡
│   ├── TimeControlBar.tsx            # 有效時間防呆選擇器與 24 小時播放控制列
│   ├── LegendBar.tsx                 # 雙色階與民眾好空氣分數色階圖例
│   ├── PollutionSourceDetective.tsx  # 分頁二：TEDS 排放結構、24h 曲線、電廠溯源與 Step 6 減煤手札卡
│   ├── MayoralTermDuel.tsx           # 分頁三（子頁籤一）：跨屆任期地圖對決（雙視角、全國基準校正與排行）
│   ├── YearlyTrendsPanel.tsx         # 分頁三（子頁籤二）：歷年年度趨勢複合圖（含 Step 6 電廠用煤疊加）
│   ├── AdvocacyChroniclePanel.tsx    # 分頁三（子頁籤三）：環團空污發聲與空品編年史（時間軸、查核卡與聲量密度表）
│   └── DataSourcesModal.tsx          # 第三層透明度：資料來源、官方網址與科學公式手札
├── hooks/
│   ├── useWorldTheme.ts              # 跨頁共用暖光紙雕 ⇄ 惡靈風雙主題 localStorage 同步 Hook（零網址參數污染）
│   ├── useFontScale.ts               # 跨頁共用長者友善三段字級（標準／大字／特大）localStorage 同步 Hook
│   └── use-mobile.ts                 # 響應式裝置寬度判斷 Hook
├── lib/                              # 純 TypeScript 資料處理、幾何投影與科學換算模組
│   ├── types.ts                      # 全站型別定義（空品、測站、任期、生活指標、主題、事件、年度趨勢、電廠減煤）
│   ├── themes.ts                     # 多世界觀主題登錄層（立體紙雕／惡靈古堡／童話繪本／水墨江湖／仙俠御劍色階、畫廊色票短語與生態／靈體／精靈／俠影／仙俠分級）
│   ├── themeCovers.ts                # 五世界觀集中式封面資源對應表（首頁大圖與兩冊封面、無障礙 alt 與安全降級基準）
│   ├── bookFlip.ts                   # 首頁 3D 翻書轉場規格、主題封面連動解析、修飾鍵原生放行與減少動態防呆純邏輯
│   ├── preferences.ts                # 個人視覺偏好（localStorage）、探索暫存（sessionStorage）與網址清理（同時清除 ? 與 #）
│   ├── shareCodec.ts                 # 純前端 Hash `#v=` URL-safe Base64 精簡分享編解碼（支援正體中文 UTF-8、排除個人偏好、嚴格長度與白名單防呆）
│   ├── air-quality.ts                # 色階分級、有效時段防呆、舊版 querystring 向下相容解析
│   ├── healthMetrics.ts              # AQHI、好空氣分數、等效吸菸支數與生活紅綠燈公式
│   ├── analytics.ts                  # 任期去大環境趨勢校正、季節對齊與污染成因推論
│   ├── yearlyTrends.ts               # 歷年動態年份序列、null 缺值平滑曲線與高解析 PNG 匯出 SVG 產生器
│   ├── powerPlantHistory.ts          # Step 6 火力電廠用煤減量摘要、主場／鄰近匹配與次 Y 軸年份對齊
│   ├── power.ts                      # Step 7《島嶼電流》備轉燈號、鴨子曲線、設施動態換算與 22 縣市綠電內插
│   ├── currentTerm.ts                # 進行中新任期的定義、累積進度門檻與示範資料判斷
│   ├── advocacy.ts                   # 環團事件查核驗證、2014–2026 編年史曲線、自動空品對照與聲量密度計算
│   ├── map-geometry.ts               # taiwan-atlas TopoJSON 投影、固定 seed 手繪路徑與離島郵票
│   ├── dataset.ts                    # 內建靜態 JSON 資料讀取層（支援 NEXT_PUBLIC_DATA_BASE_URL 抽離）
│   ├── utils.ts                      # 樣式合併工具函式
│   └── *.test.ts                     # node:test 單元測試套件（涵蓋空品、偏好與純淨網址、電廠減煤與島嶼電流全邏輯）
├── public/
│   ├── og-chronicle.png              # 首頁 /《島嶼編年史》暖光紙雕主橫幅與靜態 OG 封面圖
│   ├── og-chronicle-castlevania.png  # 首頁 /《島嶼編年史》惡靈古堡動態主大圖
│   ├── og-chronicle-storybook.png    # 首頁 /《島嶼編年史》童話繪本動態主大圖
│   ├── og-chronicle-wuxia.png        # 首頁 /《島嶼編年史》水墨江湖動態主大圖
│   ├── og-chronicle-xianxia.png      # 首頁 /《島嶼編年史》仙俠御劍動態主大圖
│   ├── chronicle-icon.png            # 全站家族導覽列主品牌縮圖與 Favicon
│   ├── og-cover.jpg / app-icon.jpg   # /air《島嶼氣息》暖光紙雕預設與靜態 OG 封面圖、備援圖示
│   ├── og-air-castlevania.png        # /air《島嶼氣息》惡靈古堡動態封面圖
│   ├── og-air-storybook.png          # /air《島嶼氣息》童話繪本動態封面圖
│   ├── og-air-wuxia.png              # /air《島嶼氣息》水墨江湖動態封面圖
│   ├── og-air-xianxia.png            # /air《島嶼氣息》仙俠御劍動態封面圖
│   ├── og-power.png                  # /power《島嶼電流》暖光紙雕預設與靜態 OG 封面圖
│   ├── og-power-castlevania.png      # /power《島嶼電流》惡靈古堡動態封面圖
│   ├── og-power-storybook.png        # /power《島嶼電流》童話繪本動態封面圖
│   ├── og-power-wuxia.png            # /power《島嶼電流》水墨江湖動態封面圖
│   ├── og-power-xianxia.png          # /power《島嶼電流》仙俠御劍動態封面圖
│   ├── robots.txt                    # 搜尋引擎檢索規範（指向 https://chronicle.tw/sitemap.xml）
│   ├── sitemap.xml                   # 多專頁網站地圖（/、/air、/power）
│   └── data/                         # 靜態預聚合 JSON 資料（免後端即可開箱即用）
│       ├── index.json                # 資料模式（seed/live）、有效時段清單、書籤與任期設定
│       ├── daily/                    # 逐日多時段空品與風場快照（2025-12-10 等）
│       ├── aggregates/               # 跨屆任期月報（terms_monthly.json）與歷年年度趨勢（yearly_trends.json）
│       ├── factors/                  # 測站清單、電廠即時與 TEDS（sources_and_plants.json）＋歷年減煤（power_plant_history.json）
│       ├── events/                   # 臺灣各縣市環團空污發聲與抗議事件資料（advocacy_events.json）
│       └── power/                    # Step 7《島嶼電流》即時發電（live.json）、24h 鴨子曲線（daily/）與能源轉型（history_mix.json）
├── scripts/                          # 離線資料建置、歷史 CSV 轉檔與環團新聞查證回補程式
│   ├── build-seed-data.mjs           # 產製每日示範快照與因子 JSON
│   ├── build-terms-data.mjs          # 示範任期與年度 JSON 產生器（已匯入真實資料時拒絕執行）
│   ├── air-history-tables.mjs        # 讀取環境部歷年 CSV／ODS 檔
│   ├── air-history-stats.mjs         # 測站表、日 AQI、任期與年度統計、官方年報核對（Worker 月結共用）
│   ├── import-moenv-history.mjs      # 環境部歷年逐時 CSV 清洗轉檔程式（輸出 R2-ready JSON）
│   ├── import-power-history.mjs      # Step 8：經濟部能源署歷年發電結構與縣市綠電 CSV 離線轉檔程式
│   ├── verify-advocacy-links.mjs     # 環團編年史連結真實性查核（HTTP 200 ＋ 標題關鍵詞核對，阻擋猜測 ID）
│   ├── scout-advocacy-news.mjs       # 每週環團與護樹公開新聞採集與實測驗證 PR 產製程式
│   └── backfill-advocacy-events.mjs  # 全雲端歷史年份自動回補（backfill）與現有連結直連升級（upgrade）程式
├── workers/
│   └── air-cron/                     # 獨立純 Cloudflare Workers 定期排程（已於根目錄 tsconfig 隔離）
│       ├── package.json              # Workers 獨立套件與部署指令
│       ├── tsconfig.json             # Workers 獨立 TypeScript 設定
│       ├── wrangler.toml             # 正式全雲端部署設定（含 [observability]，無任何金鑰）
│       ├── wrangler.toml.example     # 本機測試設定範例（無任何金鑰）
│       └── src/index.ts              # 環境部空品＋台電全臺電力 8 大能源別與 24h 鴨子曲線雙管線（獨立錯誤隔離）
├── docs/
│   └── spec/                         # 系統規格書主目錄（含 seo.md、data-schema.md、themes/、steps/）
├── .github/ISSUE_TEMPLATE/           # 社群資料勘誤與環團事件補登 Issue 範本
├── LICENSE                           # MIT 開源授權條款
├── CONTRIBUTING.md                   # 社群貢獻與事實查核規範
├── bun.lock                          # Bun 套件鎖定檔
├── package.json                      # 套件相依清單與指令定義
├── .env.example                      # 環境變數範例範本（僅留空欄位或假字串）
└── metadata.json                     # 平台識別資訊
```

---

## 3. 系統技術架構

| 層級 | 採用技術與套件 | 設計說明與授權相容性 |
| :--- | :--- | :--- |
| **前端框架** | Next.js 15（App Router）、React 19、TypeScript 5.9 | 兼顧靜態預渲染與流暢前端互動（MIT 授權） |
| **版面樣式** | Tailwind CSS v4、tw-animate-css、clsx、tailwind-merge | 全站樣式統一管理，支援雙色階與多世界觀主題擴充（MIT 授權） |
| **地理與紙雕引擎** | `taiwan-atlas`、`d3-geo`、`topojson-client`、`roughjs` | 純本機離線向量投影與固定 `seed` 手繪路徑，**嚴禁使用 Leaflet 或 Google Maps 圖磚**（MIT / ISC / BSD 相容授權） |
| **圖示與動態** | `lucide-react`、`motion` | 統一採用 `lucide-react` 向量圖示，避免零散手寫圖示（ISC / MIT 授權） |
| **資料層與排程** | 靜態預聚合 JSON（`public/data/`）、Cloudflare R2 ＋ Workers Cron（`workers/air-cron/`） | 本機與預覽免後端開箱即用；正式環境透過 `NEXT_PUBLIC_DATA_BASE_URL` 無縫切換至 Cloudflare R2 即時同步資料 |
| **測試與品質** | Node.js 原生 `node:test`（搭配 `tsx`）、ESLint 9、TypeScript 嚴格檢查 | 核心科學公式、時空比對、幾何投影皆具獨立單元測試驗證 |

---

## 4. 全站用語規範（臺灣正體中文慣用詞對照表）

為維持一致的閱讀體驗與在地語感，本專案所有介面文案、規格書、程式碼註解與協作溝通一律使用臺灣正體中文慣用詞。以下為本專案核心詞彙標準：

| 臺灣正體中文慣用詞（必須採用） | 說明與應用情境 | 應避開之非在地用語（請勿使用） |
| :--- | :--- | :--- |
| **技術架構** | 描述系統框架、套件與工具組合 | 非在地詞（例：技術○） |
| **目前** | 表示當下選取之縣市、時段或狀態 | 非在地詞（例：當○） |
| **彈出視窗** | 資料來源與公式手札等互動視窗 | 非在地詞（例：彈○） |
| **側邊面板** | 左右配置之控制列或展開式分析欄 | 非在地詞（例：抽○） |
| **醒目顯示** | 滑鼠移至或選取縣市時的視覺強化 | 非在地詞（例：高○） |
| **滑鼠移至／游標停留** | 指標移到地圖縣市或按鈕上的互動 | 非在地詞（例：懸○） |
| **載入** | 讀取資料、字型或頁面資源 | 非在地詞（例：加○） |
| **快取** | 瀏覽器或 CDN 暫存靜態 JSON | 非在地詞（例：緩○） |
| **預設** | 初次進入頁面或未指定參數時的設定 | 非在地詞（例：默○） |
| **檔案** | 電腦中的 JSON、CSV 或程式檔 | 非在地詞（勿以「文○」代指電腦檔案） |
| **介面** | 使用者操作畫面與互動控制項 | 非在地詞（勿寫簡體偏旁「界」誤用詞） |
| **連結／網址** | 外部官方出處與分享網址 | 非在地詞（例：鏈○） |
| **元件** | React UI 元件 | 非在地詞（例：組○） |
| **專案／條目** | 本系統或清單中的單筆內容 | 非在地詞（例：項○） |
| **拉簾** | 左右拖曳比對前後時段的垂直拉桿 | 統一稱「拉簾」或「拉簾滑桿對比」 |
| **臺（臺北市、臺中市、臺南市、臺東縣、全臺）** | 縣市正規名稱一律以「臺」字正規化 | 外部資料若含「台」字，須於資料層自動轉為「臺」 |

---

## 5. 各階段開發進度總覽與規格索引

### 5.1 開發階段規格（`docs/spec/steps/`）

| 階段 | 規格書連結 | 目前狀態 | 核心交付重點 |
| :--- | :--- | :--- | :--- |
| **Step 1** | [立體紙雕地圖與雙模式比較器](./steps/step-1-core-map.md) | **已完成** | `taiwan-atlas` 離線向量投影、Rough.js 固定 seed、離島郵票、單時／並排／拉簾對比、雙色階與 7 項指標 |
| **Step 2** | [首長任期對決與污染成因偵探](./steps/step-2-terms-detective.md) | **已完成** | 2014–2026 三屆法定任期對決、2026–2030 新任期累積進度、全國／空品區基準校正、季節對齊、TEDS 13.0 與上風處電廠偵探面板 |
| **Step 2.5** | [生活體感首頁、三主分頁與資料透明](./steps/step-2.5-home-ux.md) | **已完成** | 三主分頁重構、AQHI／好空氣分數／等效吸菸支數／四大生活紅綠燈、三層式資料來源與公式透明呈現 |
| **Step 3** | [純 Cloudflare 定期排程、歷史 CSV 轉檔與開源發布](./steps/step-3-etl-cloudflare.md) | **已完成** | `NEXT_PUBLIC_DATA_BASE_URL` 抽離、環境部歷年 CSV 清洗轉檔、`workers/air-cron/` 每小時與每月 R2 排程、完整 SEO／JSON-LD 與 MIT 開源發布套件 |
| **Step 4** | [多世界觀主題引擎](./steps/step-4-world-themes.md) | **已完成** | 主題切換架構（個人偏好改存 `localStorage` 跨頁記憶、網址列零 `?theme=` 污染，仍向下相容舊版 `?theme=castlevania\|ghost` 自動套用並清理網址）、主題 B「惡靈風」古堡靈體異象，以及主題 A「暖光紙雕」對稱紙雕生態動態圖層（摺紙紙鶴／口罩霧霾紙雲、風速風車、微縮暖燈與動態雲海） |
| **Step 5** | [臺灣各縣市環團空污事件時間軸](./steps/step-5-advocacy-events.md) | **已完成** | 整合於分頁三「首長任期與事件編年史」、頂部透明覆蓋統計條、雙層 `linkVerified` 真實連結驗證、22 個環團（含護樹團體）、預設中性任期色帶與選配政黨色帶、全雲端歷史回補／直連升級與每週新聞自動開 PR 審核流程 |
| **Step 5.5** | [歷年年度空品趨勢複合圖](./steps/step-5.5-yearly-trends.md) | **已完成** | 分頁三「歷年年度趨勢」子檢視（`?tab=terms&sub=trends`）：資料驅動動態年份軸（2008–2026，相容往前擴充與 `null` 缺值）、雙國家 PM2.5 標準線（12.0／15.0）、全臺平均基準線、純年份客觀設計與一鍵匯出高解析 PNG 圖卡 |
| **Step 6** | [火力電廠減煤、煤質改善與空品關聯對照](./steps/step-6-power-air-impact.md) | **已完成** | `power_plant_history.json`（台中／興達／大林／林口／麥寮 2014–2026 用煤量、推估排放量與四類里程碑）、分頁三歷年趨勢次 Y 軸用煤曲線與里程碑疊加、分頁二偵探面板電廠減煤手札卡與導流 `/power` |
| **Step 7** | [VOL. 02《島嶼電流》全臺電力結構與能源轉型立體圖譜](./steps/step-7-island-power.md) | **已完成** | `/power` 正式上線三主分頁：動態風光水火紙雕地圖、備轉燈號與 24h 鴨子曲線播放、2014–2026 雙時空拉簾與電力排碳係數、22 縣市綠電排行、16 筆機組除役商轉編年史（火力電廠一鍵連動 `/air`） |
| **Step 8** | [《島嶼電流》即時電力與能源轉型自動化資料管線](./steps/step-8-power-etl.md) | **已完成** | 擴充既有 Cloudflare Worker 單次擷取台電開放資料並獨立錯誤隔離寫入 R2（`data/power/live.json` 與逐日 `daily/YYYY-MM-DD.json`），搭配 `scripts/import-power-history.mjs` 能源署歷年轉檔與完整單元測試 |
| **島嶼短訊** | [底部短訊列](./news-ticker.md) | **第一階段已完成** | 全站底部固定一列，近期新聞一次一則隨機輪播，可暫停、關閉、點回原文；資料檔 `public/data/ticker.json` |

### 5.2 資料規格、長期 SEO、無障礙與視覺主題設計

- **資料結構與科學公式**：[靜態 JSON 規格與健康換算公式](./data-schema.md)
- **熱／冷索引分層與新鮮度監控**：[熱／冷索引分層、雙時間戳記新鮮度監控與自動巡檢規格書](./data-freshness-and-tiering.md)
- **空品成因預報與 CEMS 雙聚合**：[空品成因預報、CEMS 煙囪雙聚合與共用歸因引擎規格書](./air-attribution-and-cems.md)
- **長期 SEO 與多專頁規範**：[《島嶼編年史》長期 SEO 與搜尋能見度規範書](./seo.md)（每次新增頁面或專題須強制對照檢核）
- **長期無障礙、長者友善與低認知負荷規範**：[《島嶼編年史》無障礙、長者大字與低負擔文案規範書](./accessibility.md)（與 `seo.md` 同等級，每次新增元件或改寫文案須強制對照檢核）
- **主題 A（已上線預設）**：[復古木桌立體書紙雕 × 暖光桌燈 × 魔法寫實](./themes/01-papercraft.md)
- **主題 B（已上線可切換）**：[惡靈風（暗黑古堡古墓 × 動態靈體異象）](./themes/02-castlevania.md)
- **主題 C（已上線可切換）**：[童話繪本（2D 霧面水粉插畫 × 奶油白描邊 × 四層景深與繪本小精靈）](./theme-storybook.md)
- **主題 D（已上線可切換）**：[水墨江湖（宋明宣紙青綠山水 × 枯筆飛白 × 硃砂落印與世界觀下拉畫廊選單）](./theme-wuxia.md)
- **主題 E（已上線可切換）**：[仙俠御劍（青黛玄天雲海 × 碧玉浮空仙山 × 八卦玉框與御劍靈脈）](./theme-xianxia.md)

---

## 6. 雙軌授權與中立科普免責聲明

1. **雙軌授權聲明**：
   - 本專案原始碼、介面設計與原創向量插畫（立體紙雕山脈、離島郵票框、微縮地標、電廠小煙囪等）採 **MIT License** 開放原始碼。
   - 本專案引用之政府公開資料（環境部空品即時與歷史監測資料、TEDS 空氣污染物排放清冊、台灣電力公司各機組發電量、內政部縣市行政區界圖資／`taiwan-atlas`）均依中華民國「**政府資料開放授權條款-第 1 版 (OGDL 1.0)**」使用並標明原始出處。
   - 新增任何第三方相依套件前，須確認其授權條款與 MIT 相容（MIT、ISC、Apache-2.0、BSD），避免引入具傳染性之 GPL 套件。
2. **非官方與科普免責聲明**：
   - 本平台屬獨立開源視覺化與科普專案，非任何政府機關官方網站；所有空品資料均以環境部及台灣電力公司原始公告為準。
   - 好空氣分數、AQHI 與等效吸菸支數僅供大眾風險溝通與科普參考，**不構成個人醫療診斷或臨床建議**；有呼吸道或心血管疾病者請遵從醫師指示。
   - 首長任期對決與未來環團事件時間軸僅彙整可公開查證之歷史資料並提供客觀對照工具，**不代表任何政黨、政治人物或民間團體立場**。
