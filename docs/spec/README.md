# 《島嶼編年史（Chronicle-TW）》系統規格書總覽

> 全專案規格書、介面、註解與討論一律使用臺灣正體中文慣用詞。程式與原創插畫採 MIT，政府開放資料依 OGDL 1.0 標註出處。

---

## 1. 專案願景與多專頁系列架構

《島嶼編年史》以立體書呈現臺灣公共數據。三頁共用立體紙雕、惡靈古堡、童話繪本、水墨江湖、仙俠御劍五種主題。

- **系列入口 `/`**。主圖依螢幕寬度預留空間。切換主題時封面淡入 250ms，載入失敗改用立體紙雕，分享圖維持不變。點書冊或「翻開」啟動跨頁三段式翻書，支援另開分頁及減少動態。
- **VOL. 01《島嶼氣息》`/air`**。點縣市放大地圖，可查看角色、測站、電廠詳情與底部摘要。
  - **今日空氣手札**。查看縣市天氣訊號、空品摘要、資料時間、AQHI、好空氣分數、等效吸菸支數與四項行動建議。當日另有全臺概況，歷史日期不套用今日預報。
  - **專業參數與成因偵探**。以單時、並排或拉簾比較 AQI 綜合指數與六項污染物。分開呈現官方預報摘錄與本站判讀，搭配當地測站、背景站、風場、TEDS 13.0 長期排放結構及電廠減煤對照。
  - **首長任期與事件編年史**。比較任期、歷年年度趨勢與環團事件。可疊加用煤量及里程碑。
- **VOL. 02《島嶼電流》`/power`**。內建電力檔均為示範資料。
  - **即時電力手札與鴨子曲線**。查看能源占比、備轉燈號與設施地圖。設施出力可能是換算值。示範日有 24 小時，即時模式只輪播日檔已有時段。
  - **能源轉型雙時空對比**。拉簾或並排比較 2014–2026 年任兩年的縣市再生能源裝置容量地圖，另列容量排行、全臺發電結構與排碳係數趨勢。2026 年為推估基準，中間年份的縣市容量採內插。
  - **機組除役與新商轉編年史**。依能源別及事件類型篩選。設有對應縣市的事件與設施可連到該縣市的空品趨勢。
- 一般導覽保留純淨路徑。分享或跨冊帶入比較狀態時使用 `#v=`，相容舊版查詢參數。還原後清除網址參數與片段。

---

## 2. 實際專案目錄結構

Next.js 根目錄沒有 `src/`。Worker 原始碼在 `workers/air-cron/src/`。同類單元測試以萬用字元合列。

```text
/
├── app/                          # Next.js App Router 路由與全域樣式
│   ├── layout.tsx                # 根版面、字型、圖示、翻書與短訊
│   ├── globals.css               # 五種主題、紙雕舞台與字級變數
│   ├── icon.png                  # 一般圖示（192×192）
│   ├── apple-icon.png            # Apple 觸控圖示（180×180）
│   ├── page.tsx                  # 系列首頁與結構化資料
│   ├── air/page.tsx              # 空品專頁與結構化資料
│   └── power/page.tsx            # 電力專頁與結構化資料
├── components/                   # 互動與共用顯示元件，依需要宣告 'use client'
│   ├── ChronicleHomeHub.tsx      # 首頁書冊櫥窗與翻書入口
│   ├── ChronicleHeader.tsx       # 麵包屑、書目、字級與主題選單
│   ├── VolumeSubTabs.tsx         # 兩冊共用高對比凹槽子分頁
│   ├── ExpandableNote.tsx        # 摘要與可收合說明
│   ├── ThemeCoverImage.tsx       # 主題封面淡入與載入失敗備援
│   ├── BookFlipProvider.tsx      # 跨頁翻書狀態、路由就緒與逾時處理
│   ├── BookFlipTransition.tsx    # 三段式立體翻書動畫
│   ├── StorybookIllustrations.tsx # 童話繪本角色與設施插畫
│   ├── WuxiaIllustrations.tsx    # 水墨江湖山水與角色插畫
│   ├── XianxiaIllustrations.tsx  # 仙俠御劍仙山與角色插畫
│   ├── DataFreshnessBadge.tsx    # 兩冊的資料時間、延遲與備援提示
│   ├── SeedDataBadge.tsx         # 示範資料標示
│   ├── NewsTicker.tsx            # 全站島嶼短訊列
│   ├── AirQualityAtlas.tsx       # 空品分頁、資料載入與分享狀態
│   ├── HomeAirJournal.tsx        # 今日空氣手札與生活體感地圖
│   ├── WeatherAirCard.tsx        # 當日或歷史天氣與空氣摘要
│   ├── WatercolorMap.tsx         # 紙雕地圖、縣市聚焦與詳情氣泡卡
│   ├── CharacterSensoryPopover.tsx # 角色的生活建議與體感指標兩頁氣泡卡
│   ├── SwipeComparisonStage.tsx  # 雙時段拉簾比較
│   ├── ComparisonHoverCard.tsx   # 預留最小高度的縣市差異卡
│   ├── TimeControlBar.tsx        # 有效時段選擇與播放控制
│   ├── LegendBar.tsx             # 污染指標與好空氣分數圖例
│   ├── PollutionSourceDetective.tsx # 預報摘錄、成因判讀、排放結構與減煤手札
│   ├── MayoralTermDuel.tsx       # 任期對決、基準校正與排名
│   ├── AccumulatingTermCards.tsx # 新任期累積進度與暫停比較提示
│   ├── YearlyTrendsPanel.tsx     # 年度趨勢、用煤疊圖與圖卡匯出
│   ├── AdvocacyChroniclePanel.tsx # 倡議時間軸、查核卡與聲量統計
│   ├── DataSourcesModal.tsx      # 資料來源與公式手札
│   ├── PowerAtlas.tsx            # 電力分頁、資料載入與分享狀態
│   ├── PowerTaiwanMap.tsx        # 電力設施與再生能源地圖
│   ├── DuckCurveChart.tsx        # 逐時鴨子曲線與播放控制
│   ├── PowerTransitionPanel.tsx  # 年份比較、排碳係數與裝置容量排行
│   ├── PowerChroniclePanel.tsx   # 機組事件篩選與空品跨冊連結
│   └── PowerGridPreview.tsx      # 重新匯出 PowerAtlas 的相容入口
├── hooks/                        # 共用 React Hooks
│   ├── useWorldTheme.ts          # 五種主題偏好跨頁同步
│   ├── useFontScale.ts           # 三段字級偏好同步
│   ├── useCurrentTermProgress.ts # 合併近期與年度索引，計算新任期進度
│   └── use-mobile.ts             # 行動版寬度判斷
├── lib/                          # 共用邏輯與測試
│   ├── types.ts                  # 空品、測站、任期與事件等型別
│   ├── themes.ts                 # 主題、色階與動態角色
│   ├── themeCovers.ts            # 主題封面、替代文字與備援圖
│   ├── bookFlip.ts               # 翻書位置、時序與觸發條件
│   ├── preferences.ts            # 個人偏好、工作階段與網址清理
│   ├── shareCodec.ts             # 各分頁分享碼編解碼與欄位驗證
│   ├── dataset.ts                # 內建檔匯入、遠端讀取與備援
│   ├── freshness.ts              # 來源與同步時間及延遲原因判讀
│   ├── index-tiering.ts          # 近期與年度索引分層及合併
│   ├── air-quality.ts            # 指標色階、有效時段與舊網址解析
│   ├── air-area-map.ts           # 縣市與環境部十個空品區對照
│   ├── air-attribution.ts        # 預報整理、測站訊號與空品歸因
│   ├── regional-attribution.ts   # 天氣訊號、分區預報與風場判讀
│   ├── forecast-dates.ts         # 依日期拆分官方預報原文
│   ├── moenv-normalizer.ts       # 整理環境部預報、沙塵與監測資料
│   ├── wind.ts                   # 風向向量平均與縣市代表風向
│   ├── healthMetrics.ts          # AQHI、好空氣分數、等效吸菸與生活建議
│   ├── analytics.ts              # 任期校正、季節比較與成因分析
│   ├── currentTerm.ts            # 新任期門檻、時間軸終點與統計來源判斷
│   ├── yearlyTrends.ts           # 年度序列、缺值分段與匯出用 SVG
│   ├── advocacy.ts               # 事件查核、來源選擇與空品對照
│   ├── ticker.ts                 # 短訊格式、期限、備份與輪播
│   ├── power.ts                  # 備轉燈號、設施出力換算與容量內插
│   ├── powerPlantHistory.ts      # 電廠比對、減煤摘要與用煤疊圖
│   ├── power-plant-cems-map.ts   # 電廠與固定污染源監測紀錄對照
│   ├── map-geometry.ts           # 離線圖資投影、手繪路徑與離島郵票
│   ├── map-label-layout.ts       # 地圖標籤字級、尺寸與位置避讓
│   ├── popover-pager.ts          # 角色氣泡卡分頁與切換
│   ├── utils.ts                  # 樣式合併
│   └── *.test.ts                 # 含預報、風向、歷年統計、索引、短訊與分享碼測試
├── public/                       # 直接發布的靜態檔案
│   ├── app-icon.png              # 512×512 圖示，目前版面未引用
│   ├── app-icon.jpg              # 備援網站圖示
│   ├── chronicle-icon.png        # 系列品牌與網站圖示
│   ├── assets/aistudio/          # PNG 圖像素材
│   ├── og-chronicle.png             # 首頁立體紙雕主圖與分享圖
│   ├── og-chronicle-castlevania.png # 惡靈古堡首頁主圖
│   ├── og-chronicle-storybook.png   # 童話繪本首頁主圖
│   ├── og-chronicle-wuxia.png       # 水墨江湖首頁主圖
│   ├── og-chronicle-xianxia.png     # 仙俠御劍首頁主圖
│   ├── og-cover.jpg              # 空品立體紙雕封面與分享圖
│   ├── og-air-castlevania.png       # 惡靈古堡空品封面
│   ├── og-air-storybook.png         # 童話繪本空品封面
│   ├── og-air-wuxia.png             # 水墨江湖空品封面
│   ├── og-air-xianxia.png           # 仙俠御劍空品封面
│   ├── og-power.png                 # 電力立體紙雕封面與分享圖
│   ├── og-power-castlevania.png     # 惡靈古堡電力封面
│   ├── og-power-storybook.png       # 童話繪本電力封面
│   ├── og-power-wuxia.png           # 水墨江湖電力封面
│   ├── og-power-xianxia.png         # 仙俠御劍電力封面
│   ├── robots.txt                # 搜尋引擎檢索規則
│   ├── sitemap.xml               # 已上線路由的網站地圖
│   └── data/                     # 納入版控的內建資料
│       ├── index.json            # 第二版索引，含模式、時段、年份、近期視窗與雙時間戳記
│       ├── index/                # 年度索引（YYYY.json）
│       │   ├── 2025.json         # 2025 年示範日期與時段
│       │   └── 2026.json         # 2026 年示範日期與時段
│       ├── daily/                # 空品與風場示範日檔
│       ├── air/forecast.json     # 分區預報與沙塵示範資料
│       ├── air/cems-summary.json # 固定污染源示範摘要，畫面尚未串接
│       ├── aggregates/terms_monthly.json # 任期統計與逐月空品序列
│       ├── aggregates/yearly_trends.json # 年度空品趨勢
│       ├── factors/sources_and_plants.json # 測站、代表電廠與 TEDS 基準
│       ├── factors/power_plant_history.json # 歷年減煤示範對照
│       ├── events/advocacy_events.json # 環保與護樹倡議事件
│       ├── power/live.json       # 電力示範快照
│       ├── power/daily/          # 逐時電力示範日檔
│       ├── power/history_mix.json # 能源轉型與機組事件示範基準
│       └── ticker.json           # 同站載入的島嶼短訊
├── scripts/                      # 匯入、轉檔與維運工具
│   ├── build-seed-data.mjs       # 依既有索引與因子產生空品示範日檔
│   ├── build-terms-data.mjs      # 產生示範統計，拒絕覆蓋正式彙整檔
│   ├── air-history-tables.mjs    # 讀取歷年 CSV／ODS
│   ├── air-history-stats.mjs     # 測站日、任期、年度統計與年報核對
│   ├── air-history-stats.d.mts   # 歷年統計共用型別宣告
│   ├── import-moenv-history.mjs  # 匯入歷年空品並接續測站日資料
│   ├── import-power-history.mjs  # 轉換能源署歷年電力與縣市容量資料
│   ├── migrate-index-tiering.ts  # 將既有索引分層後寫到本機
│   ├── check-freshness.ts        # 空品與電力新鮮度巡檢
│   ├── check-freshness.test.ts   # 巡檢與問題追蹤測試
│   ├── check-link-health.mjs     # 檢查新聞原文失效、復原與網頁備份
│   ├── verify-advocacy-links.mjs # 查核事件連結，略過未驗證與失效原文的 HTTP 請求
│   ├── scout-advocacy-news.mjs   # 採集並查核倡議報導
│   └── backfill-advocacy-events.mjs # 依年份回補報導或查核候選直連
├── workers/air-cron/             # Cloudflare Worker，共用部分 lib 與 scripts 模組
│   ├── package.json              # Worker 套件與指令
│   ├── package-lock.json         # Worker 的 npm 鎖定檔
│   ├── tsconfig.json             # Worker 型別檢查設定
│   ├── wrangler.toml             # 正式排程與 R2 綁定
│   ├── wrangler.toml.example     # 不含機密的設定範例
│   ├── src/index.ts              # 逐時同步、月結與分層索引
│   └── src/index.test.ts         # 解析、排程與 R2 寫入測試
├── .github/                      # 社群協作與自動檢查
│   ├── ISSUE_TEMPLATE/           # 社群投稿範本
│   │   ├── advocacy-event.md     # 倡議事件補登
│   │   └── data-correction.md    # 資料勘誤
│   ├── dependabot.yml            # 套件與 GitHub Actions 更新設定
│   └── workflows/                # 自動與手動工作流程
│       ├── ci-quality.yml        # 對 main 的 PR 與符合條件的推送執行品質檢查
│       ├── release-deploy.yml    # 手動或 v* 標籤觸發的選用 Pages 部署
│       ├── freshness-monitor.yml # 每四小時巡檢與追蹤異常
│       ├── weekly-advocacy-scout.yml # 每週採集倡議報導，檢查事件與短訊連結
│       └── advocacy-backfill-pr.yml # 手動回補與直連升級 PR
├── .agents/skills/env-check/SKILL.md # 新電腦唯讀檢查與啟動指南
├── docs/spec/                    # 系統規格，詳見第 5 節
├── AGENTS.md                     # 開發協作鐵則
├── CONTRIBUTING.md               # 貢獻與查核流程
├── README.md                     # 公開專案入口與快速啟動
├── SECURITY.md                   # 私下資安通報與範圍
├── LICENSE                       # MIT 授權條款
├── .env.example                  # 前端公開設定範例
├── .gitignore                    # 排除建置產物、本機資料與機密
├── .eslintrc.json                # 舊版 ESLint 設定
├── eslint.config.mjs             # ESLint 規則與排除範圍
├── bun.lock                      # 根目錄套件鎖定檔
├── package.json                  # 根目錄套件與指令
├── next-env.d.ts                 # Next.js 型別宣告
├── next.config.ts                # 靜態匯出、圖片與開發模式設定
├── postcss.config.mjs            # PostCSS 與 Tailwind 設定
├── tsconfig.json                 # 根目錄型別設定，排除 workers
├── tsconfig.tsbuildinfo          # 已納入版控的 TypeScript 建置快取
└── metadata.json                 # 以第一冊為主的專案識別資訊
```

---

## 3. 系統技術架構

| 層級 | 採用技術與套件 | 設計說明與授權相容性 |
| :--- | :--- | :--- |
| **前端框架** | Next.js 15 App Router、React 19、TypeScript 5.9 | Next.js 與 React 採 MIT，TypeScript 採 Apache-2.0 |
| **版面樣式** | Tailwind CSS v4、tw-animate-css、clsx、tailwind-merge | 五種主題、雙色階與三段字級 |
| **地理與紙雕引擎** | `taiwan-atlas`、`d3-geo`、`topojson-client`、`roughjs` | 本機離線投影與固定種子的手繪路徑，**嚴禁使用 Leaflet 或 Google Maps 圖磚** |
| **圖示與動態** | `lucide-react`、`motion` | 統一使用向量圖示，支援減少動態 |
| **資料層與排程** | 靜態 JSON、Cloudflare Workers、R2 | 前端免金鑰，Worker 透過 `AIR_DATA` 綁定 R2 |
| **測試與品質** | `node:test`、`tsx`、TypeScript、ESLint 9 | CI 涵蓋共用邏輯、Worker、巡檢、兩處型別檢查與靜態匯出。另跑連結查核與 ESLint |

**資料從哪裡來**

- `lib/dataset.ts` 在建置時匯入任期、年度、倡議事件、測站與減煤等檔案。逐時空品、即時電力、電力歷史、索引及預報依 `NEXT_PUBLIC_DATA_BASE_URL` 讀取，預設 `/data`，正式來源為 `https://air-data.chronicle.tw/data`。短訊固定讀取同站 `/data/ticker.json`。
- 即時讀取用 `cache: 'no-store'`。空品索引失敗改用內建檔，日檔失敗只用同日已載入或內建資料。預報失敗保留先前結果，不補示範預報。公式手札依內建索引判斷模式，可能與主頁不同。
- 電力快照、日檔、歷史檔各自備援。選定小時缺資料時顯示日檔最後一筆。日檔失敗改用 2026-12-01 示範曲線，快照仍可能顯示即時狀態。歷史轉檔缺縣市或事件輸入時可能沿用示範基準，即使輸出標為 `live`。
- 推送至 `main` 後，Cloudflare Pages 與 Workers Builds 各自自動部署。GitHub 目前沒有版本標籤。`release-deploy.yml` 是額外的 Pages 部署流程，未設部署掛鉤時只驗證，不含巡檢測試。
- Worker 每小時第 15 分分別同步空品、電力、預報與沙塵、煙囪與廢氣燃燒塔。每月 1 日臺灣時間 09:30 將上月測站日統計寫入 R2 的 `data/aggregates/station_days/YYYY-MM.json`，更新近期與年度索引。此檔不隨專案提供。月結不更新任期與年度統計。

---

## 4. 全站用語規範（臺灣正體中文慣用詞對照表）

全站必須採用下列用詞。

| 類別 | 臺灣正體中文慣用詞 |
| --- | --- |
| 開發 | 技術架構、目前、元件、專案、條目 |
| 操作 | 介面、彈出視窗、側邊面板、醒目顯示、滑鼠移至、游標停留、拉簾、拉簾滑桿對比 |
| 資料 | 載入、快取、預設、檔案、連結、網址 |
| 地名 | 使用正式縣市名稱。外部資料的臺北市、臺中市、臺南市、臺東縣須自動轉成「臺」字，臺灣、全臺亦同 |

---

## 5. 各階段開發進度總覽與規格索引

### 5.1 開發階段規格（`docs/spec/steps/`）

| 階段 | 規格書連結 | 目前狀態 | 核心交付重點 |
| :--- | :--- | :--- | :--- |
| **Step 1** | [立體紙雕地圖與雙模式比較器](./steps/step-1-core-map.md) | 已完成 | 離線地圖、離島郵票、雙色階與拉簾比較。縣市聚焦轉場 420ms，停止後以 SVG `viewBox` 重繪 |
| **Step 2** | [首長任期對決與污染成因偵探](./steps/step-2-terms-detective.md) | 對決已上線，新任期累積中 | 三屆任期依全臺或七個統計分區比較，可選全年、冬季（10 月至隔年 3 月）或自選月份。2022–2026 任期法定至 2026-12-24，資料至 2025-12-31 |
| **Step 2.5** | [生活體感首頁、三主分頁與資料透明](./steps/step-2.5-home-ux.md) | 已完成 | 天氣與空氣卡、生活指標、行動建議與公式手札 |
| **Step 3** | [Cloudflare 排程與歷年空品匯入](./steps/step-3-etl-cloudflare.md) | 已完成 | CSV／ODS 匯入、年報核對、逐月與跨年重算。`--live` 接續官方資料截止日後的測站日，`--daily` 另輸出日檔 |
| **Step 4** | [多世界觀主題引擎](./steps/step-4-world-themes.md) | 已完成 | 五種主題、動態角色、下拉畫廊與跨頁偏好 |
| **Step 5** | [環團事件時間軸](./steps/step-5-advocacy-events.md) | 已完成 | 自 2014-12-25 起，先延至 2027-12-24，再依新任期觀測逐年延長。區分查核直連與搜尋連結，原文失效改用備份，無備份則隱藏 |
| **Step 5.5** | [歷年年度空品趨勢](./steps/step-5.5-yearly-trends.md) | 已上線 | 2008–2025 年，預設從 2014 年起。PM2.5 年均標準線為 12、15 µg/m³，可匯出 PNG |
| **Step 6** | [減煤、煤質改善與空品](./steps/step-6-power-air-impact.md) | 示範對照 | 2014–2026 年用煤量、推估排放量與里程碑。2026 年含推估，用煤與排放各自比較高峰及最新有效年度 |
| **Step 7** | [《島嶼電流》](./steps/step-7-island-power.md) | 三分頁已上線 | 逐時曲線、發電結構、縣市裝置容量內插與機組編年史。事件以 `history_mix.json` 的 `unitEvents` 為準 |
| **Step 8** | [即時電力與能源轉型](./steps/step-8-power-etl.md) | 同步與轉檔已完成 | 台電快照與逐時資料寫入 R2。能源署歷年轉檔另行執行，內建轉型資料仍為示範 |
| **島嶼短訊** | [底部短訊列](./news-ticker.md) | 已上線 | 新聞由人工整理，每週自動檢查連結。過濾超過 45 天的短訊，每 8 秒輪播。可連回來源、暫停、隱藏與重開。記住隱藏偏好，滑鼠或鍵盤焦點移入時暫停 |
| **資料新鮮度** | [分層索引與巡檢](./data-freshness-and-tiering.md) | 已上線 | 正式近期索引預設保留 90 天，年度索引按需載入。內建示範索引另保留跨年情境 |
| **分區歸因** | [空品成因與監測](./air-attribution-and-cems.md) | 部分已串接 | 十個空品區的預報與觀測已用於天氣卡及成因偵探。CEMS 與燃燒塔摘要已彙整，畫面尚未串接。全臺氣流圖層規劃中 |

**判讀與統計方式**

- AQHI 以 `1000 / 10.4 × Σ(exp(係數 × 濃度) − 1)` 換算，負濃度以 0 計，結果取一位小數。O₃、NO₂（ppb）係數依序為 0.000537、0.000871，PM2.5（µg/m³）為 0.000487。好空氣分數為 `108 − 8.2 × AQHI`，四捨五入後限 0–100。每日等效吸菸支數以非負 PM2.5 除以 22，取一位小數。
- 歷年空品只合併一般測站的有效站日，全臺基準也採同一算法。各測項每天至少 16 個有效小時，8 小時移動平均至少需 6 個有效小時。年度統計按測項分別檢查，四季的有效站日都須達該季天數乘全年測站數的 75%，不足的測項留空。全臺 PM2.5 未達門檻的年份不列入。2014 年起 PM2.5 經校正，不跨分界比較。
- 網站各年一律依 2025 年 AQI 標準重算。年度超標天數為 AQI 大於 100 的站日占有效 AQI 站日比率乘全年天數。核對 2016–2025 年報時則納入各類測站，2025 年前用舊標準，2025 年起用新標準。
- 任期逐月檢查全臺觀測日期，該月任期內的涵蓋率不足 75% 即停止累計。逐月序列另須每月有 PM2.5 有效讀值的日期至少達 20 天。
- 2026-12-25 至 2030-12-24 新任期只計 `live` 索引中有時段的日期，合併去重。2027 年 1–3 月各滿 20 天才算完整月，尚未納入評分與排名。
- 預報將宜蘭及各離島分區，任期統計將宜蘭歸北部、離島合為一區。縣市風向只取風向與風速齊全且風速至少 0.5 m/s 的測站，等權平均單位向量。一致度低於 0.3 時取風速最大站。全為微風與完全缺值分開處理。
- 空品與電力以 `sourceUpdatedAt`（來源更新）及 `fetchedAt`（同步排程時間）中較舊者判斷新鮮度。只有一項時用該項，兩者皆缺才用 `lastUpdated`。超過 120 分鐘為延遲，超過 360 分鐘為過舊，另區分來源延遲、同步延遲與備援。每四小時巡檢，門檻另為超過 180 分鐘。
- 縣市容量以 2014、2026 年為端點。中間年份依全臺增加的速度內插，是估計值，不是各縣市的實際紀錄。公式見 [Step 7](./steps/step-7-island-power.md)。
- 台電負載缺值時，以總發電減抽蓄抽水及電池充電，最低為 0。備轉率缺值且 `0 < 負載 < 裝置容量` 時，以 `(裝置容量 × 0.82 − 負載) / 負載 × 100%` 推估，限 5.5%–28%，取一位小數。無法推估時用 10.5%。備轉率達 10% 為綠燈，達 6% 未滿 10% 為黃燈，達 3% 未滿 6% 為橘燈，低於 3% 為紅燈。
- 倡議事件以 `advocacy_events.json` 中通過格式檢查且有可用連結的紀錄計數。縣市名稱正規化後去重，團體名稱去除前後空白後去重。短訊內容以 `ticker.json` 為準。

### 5.2 資料規格、長期 SEO、無障礙與視覺主題設計

- **資料結構與科學公式**：[靜態 JSON 規格與健康換算公式](./data-schema.md)
- **熱／冷索引分層與新鮮度監控**：[熱／冷索引分層、雙時間戳記新鮮度監控與自動巡檢規格書](./data-freshness-and-tiering.md)
- **空品成因預報與 CEMS 雙聚合**：[空品成因預報、CEMS 煙囪雙聚合與共用歸因引擎規格書](./air-attribution-and-cems.md)
- **長期 SEO 與多專頁規範**：[《島嶼編年史》長期 SEO 與搜尋能見度規範書](./seo.md)（每次新增頁面或專題須強制對照檢核）
- **長期無障礙、長者友善與低認知負荷規範**：[《島嶼編年史》無障礙、長者大字與低負擔文案規範書](./accessibility.md)（與 `seo.md` 同等級，每次新增元件或改寫文案須強制對照檢核）
- **主題 A（已上線預設）**：[立體紙雕](./themes/01-papercraft.md)
- **主題 B（已上線可切換）**：[惡靈古堡](./themes/02-castlevania.md)
- **主題 C（已上線可切換）**：[童話繪本](./theme-storybook.md)
- **主題 D（已上線可切換）**：[水墨江湖](./theme-wuxia.md)
- **主題 E（已上線可切換）**：[仙俠御劍](./theme-xianxia.md)

### 5.3 已知落差（程式尚未做到）

以下是目前的實際行為，修好後請同步刪除對應列。

| 範圍 | 現在的行為 | 相關程式 |
| :--- | :--- | :--- |
| 缺測填 0 | 生活建議、好空氣分數、縣市排行、通勤雙峰與電廠上風判斷都還沒排除 `missing` 標記。整個縣市缺同一測項時，結果可能偏好或失準。 | `lib/healthMetrics.ts`、`lib/analytics.ts`、`components/HomeAirJournal.tsx`、`components/AirQualityAtlas.tsx` |
| 空品分享連結 | 日期只用內建索引驗證。不在內建示範時段內的日期會改用預設時段。 | `components/AirQualityAtlas.tsx`、`lib/shareCodec.ts` |
| 電力即時與示範混用 | 日檔讀取失敗時，曲線、手札與供電燈號改用 2026-12-01 示範日，頁首仍可能顯示即時狀態。 | `lib/dataset.ts`、`components/PowerAtlas.tsx` |
| 備轉容量率推估 | 推估值沒有標記。推估最低 5.5%，無法推估時用 10.5%（綠燈），所以推估值不會出現紅燈。 | `workers/air-cron/src/index.ts` |
| 公式手札的資料模式 | 依內建索引判斷，正式站也會顯示示範模式。實際狀態以頁首為準。 | `components/DataSourcesModal.tsx` |
| 能源轉型轉檔 | 沿用示範縣市容量或機組事件時，輸出仍標為 `live`。 | `scripts/import-power-history.mjs` |
| 固定污染源（CEMS） | 排程已彙整，畫面尚未串接。 | `lib/air-attribution.ts` |
| 分享圖與頁面描述 | 部分圖片宣告尺寸與實際不同，描述仍寫兩種主題。 | `app/page.tsx`、`app/air/page.tsx`、`app/power/page.tsx` |
| 最小字級 | 部分年度趨勢、編年史與圖表文字仍小於規範下限。 | `components/YearlyTrendsPanel.tsx`、`components/AdvocacyChroniclePanel.tsx` |

---

## 6. 雙軌授權與中立科普免責聲明

1. **雙軌授權聲明**：
   - 本專案原始碼、介面設計與原創向量插畫（立體紙雕山脈、離島郵票框、微縮地標、電廠小煙囪等）採 **MIT License** 開放原始碼。
   - 政府開放資料依「政府資料開放授權條款-第 1 版（OGDL 1.0）」標明來源，包括環境部的即時與歷年空品、TEDS、預報、沙塵與固定污染源資料，台電的發電與備轉資料，經濟部能源署的能源統計與排碳係數，以及內政部行政區界圖資。
   - `taiwan-atlas` 是處理圖資的第三方套件，採 MIT 授權。新聞與新聞稿須標明原發布者及來源，授權依各來源規定。
   - 新增任何第三方相依套件前，須確認其授權條款與 MIT 相容（MIT、ISC、Apache-2.0、BSD），禁止引入 GPL 套件。
2. **非官方與科普免責聲明**：
   - 本平台屬獨立開源視覺化與科普專案，非任何政府機關官方網站；空品與電力資料以各主管機關及台電公告為準。
   - 好空氣分數、AQHI 與等效吸菸支數僅供大眾風險溝通與科普參考，**不構成個人醫療診斷或臨床建議**；有呼吸道或心血管疾病者請遵從醫師指示。
   - 首長任期對決與環團事件編年史並列公開資料供比較，**不代表任何政黨、政治人物或民間團體立場**。
