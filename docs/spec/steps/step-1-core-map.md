# Step 1：核心立體紙雕地圖與雙模式比較器

> **目前狀態**：**已完成**（功能已全面整合至全站架構，並收納於分頁二「專業參數與成因偵探」與共用核心地圖引擎中）。
> **保護守則**：後續階段擴充時，**禁止破壞**本階段已驗證之離線向量投影、固定 `seed` 手繪路徑、雙模式比對與有效時間防呆機制。

---

## 1. 實作完成功能清單

### 1.1 地理圖資與離線手繪紙雕引擎（`lib/map-geometry.ts`、`components/WatercolorMap.tsx`）
- 採用 `taiwan-atlas`（匯入 `taiwan-atlas/counties-10t.json`）搭配 `d3-geo` 與 `topojson-client` 於本機完成全臺 22 縣市向量投影，**不使用 Leaflet、Google Maps 或外部網路即時抓取 TopoJSON**（杜絕跨域錯誤與網路延遲）。
- 使用 `roughjs` 的 `rough.generator()` 搭配每個縣市固定雜湊 `seed` 產生穩定手繪墨線，確保滑鼠移過或狀態重繪時線條不閃爍。
- 實作多層立體書紙雕臺灣底托、滑鼠移至／點擊立體彈起動畫、金色紙緣微光，以及左上角「連江縣、金門縣、澎湖縣」三張立體齒孔郵票卡。
- 多張地圖並存（並排模式、拉簾模式、任期對決模式）時，所有 SVG `<defs>`、`clipPath` 與漸層 ID 均強制加上唯一 `mapId` 前綴避免衝突。
- **點擊縣市平滑居中放大聚焦（County Spotlight Zoom，動靜分離 GPU 轉場 ＋ 真實 `viewBox` 銳利向量重繪）**：已移除舊版 2.5D 桌面傾角切換，改為 100% 精準平面立體紙雕視角。縮放分為兩階段以同時兼具 60fps 零閃爍與 100% 原生 HiDPI 向量銳利度：
  1. **轉場中（`420ms cubic-bezier(0.22, 1, 0.36, 1)`）**：於全臺畫布 `viewBox="0 0 620 760"` 上套用 GPU CSS `transform: translate3d(tx%, ty%, 0) scale(s)` 搭配 `will-change: transform` 與 `backface-visibility: hidden` 流暢平移縮放（若為縣市間切換，先以 FLIP 數學從前一個視窗反推起點再滑向新目標），徹底消除行動裝置縮放閃爍與撕裂。
  2. **靜止定格（`transitionend` 或 `460ms` 安全保底；`prefers-reduced-motion: reduce` 立即定格）**：同一幀將目標 `targetViewBox` 原子寫入背景與主圖層兩張 `<svg>`，並立即清除 `transform: none`、`will-change: auto` 與 `backface-visibility`，釋放 GPU 點陣快取讓瀏覽器以螢幕最高實體解析度原生向量重繪（徹底根治電腦與 Retina 螢幕放大模糊）。行動裝置／觸控螢幕（`(max-width: 768px), (pointer: coarse)`）自動切換輕量紋理路徑（跳過 SVG `<pattern>` 重繪，全站零 `<feDiffuseLighting>`／`<feDisplacementMap>`／`<feTurbulence>`，保留漸層色塊與快取固定 `seed` Rough.js 墨線）。非選中縣市平滑退淡（`opacity: 0.26`），同步保證呈現該縣市專屬動態主角特效、至少 2 條專屬風場流線與等比縮放測站點位。支援點擊左上角浮動 **`← 返回全臺總覽`** 按鈕、點擊空白海洋背景、再次點擊已選取縣市或按下 `Escape` 鍵平順退回全臺視角。
- **地圖底部浮動摘要條（Map Bottom HUD）與地圖內全面可點擊氣泡卡**：
  - 放大任一縣市（含離島）時，於地圖底部內側浮出不擋主角之精簡摘要條（顯示 `縣市名｜好空氣 XX 分・AQHI X.X・≈ X.X 支菸/日` ＋ **`詳細建議 ↓`** 平滑捲動按鈕），手機免捲動即可掌握關鍵健康指標。
  - 地圖內 **動態角色**（微笑小幽靈／兇惡惡靈／白紙鶴／戴口罩霧霾紙雲）、**測站點位**（一般／交通／工業／背景，顯示完整 7 項污染物與風向風速）與 **火力電廠**（顯示電廠全名、燃料別、裝置容量 MW、即時負載率、風向擴散關係與直達 `/power` 連結）皆支援點擊（全程 `e.stopPropagation()` 防誤觸退回全臺），彈出雙主題適配詳情氣泡卡並附 `✕` 關閉鈕（按 `Escape` 優先關閉氣泡卡，再按一次才退回全臺）。
  - **動態角色雙頁左右切換縣市體感小視窗（`components/CharacterSensoryPopover.tsx`、`lib/popover-pager.ts`）**：
    - 預設直接呈現 **第 1 頁「生活行動建議」**（2×2 呈現與首頁同源之「四大生活行動建議」：戶外慢跑、開窗通風、孩童與過敏族、戶外曬衣，含紅綠燈狀態與短理由；點擊任一建議卡片即時同步聯動 `HomeAirJournal` 切換生活燈號地圖模式且不關閉視窗）。
    - **第 2 頁「即時空氣體感」**保留原有 4 項核心指標（好空氣分數、健康風險 AQHI、細懸浮微粒 PM2.5、等效吸菸 24h）與底部白話翻譯建議框。
    - 支援三種直覺切換方式：頂部 Segmented Tabs（`生活建議` / `體感指標`，完整 `role="tablist"`/`role="tab"`/`aria-selected`/`role="tabpanel"`）、觸控左右滑動手勢（水平位移 `> 40px` 且 `|dx| > |dy|` 防誤觸垂直捲動，搭配滑順橫移過場並尊重 `prefers-reduced-motion`）、底部頁碼點點 ＋ 左右箭頭按鈕與鍵盤 `ArrowLeft` / `ArrowRight`。切換不同縣市角色時自動重設回第 1 頁「生活行動建議」。

### 1.2 可開關裝飾與環境資訊圖層
- **層疊折紙中央山脈**：三層向光／背光剪紙群峰。
- **金色粒子風軌**：依各縣市真實風向與風速繪製流動微粒流線，支援 `prefers-reduced-motion`。
- **7 座主要火力發電廠**：標示林口、大潭、通霄、台中、麥寮、興達、大林電廠小煙囪、運轉負載率標籤與微光粒子。
- **海紋與燙金指北針**：雕版海浪紋、北回歸線 `23.5°N`、臺灣海峽與太平洋海名，以及黃銅燙金指北針。
- **微縮紙雕地標**：台北 101、中臺灣濱海風機、高雄 85 大樓與港灣渡輪。

### 1.3 三種時空探索模式與完整互動工具
- **單時探索模式**：含有效時段 24 小時連續播放控制列、即時濃度最高／最清新 4 縣市排行。
- **左右並排對比模式**：左右兩圖獨立選擇日期與小時，滑鼠移至任一縣市時左右同步立體彈起，點擊任一縣市時左右兩圖同步平滑居中放大聚焦，並於頂部零版面位移（Zero-CLS）差異對比卡顯示變化量與變化率。
- **拉簾滑桿對比模式（`components/SwipeComparisonStage.tsx`）**：上下精準疊合兩時段地圖，支援滑鼠拖曳、觸控與鍵盤方向鍵操作復古黃銅垂直拉桿；點擊任一縣市時拉簾雙層同步套用同一組 GPU `transform` 居中聚焦，左上角 **`← 返回全臺總覽`** 與底部摘要條置於最上層不被拉簾裁切。
- **7 項污染指標與雙色階**：支援 `AQI`、`PM2.5`、`PM10`、`O3`、`NO2`、`SO2`、`CO` 切換，以及「紙雕水彩溫潤色階」與「環境部標準 AQI 色階」一鍵切換。
- **地區聚焦與測站屬性**：支援「全臺 ➔ 6 大空品區與離島 ➔ 點擊單一縣市平滑居中放大（含 3 離島郵票卡）」，放大單一縣市時顯示等比縮放之一般／交通／工業／背景可點擊測站點位。
- **防快取即時載入與自動鎖定最新觀測基準**：前端讀取 `index.json`、當日 `daily/` 與 `power/live.json` 一律採用 `{ cache: 'no-store' }` 杜絕瀏覽器舊快取；未帶 `#v=` 分享參數進入 `/air` 時自動鎖定 `index.json` 中最新日期與最新有效小時（絕不寫死舊日期）；`dataMode === 'seed'` 誠實標示「示範觀測基準」，僅在 `dataMode === 'live'` 且為臺灣當日時才標示「今日即時觀測」。日常瀏覽網址保持純淨，點擊「複製分享連結」時按需產生 `#v=` 精簡分享碼並向下相容舊版 querystring 分享網址。

### 1.4 內建擬真示範資料（開箱即用）
- 內建涵蓋全臺 22 縣市與 50 座代表測站的三個完整代表日多時段資料：
  1. `2025-12-10`（東北季風境外移入前後）
  2. `2026-07-18`（夏季午後光化臭氧飆升）
  3. `2026-11-30`（深秋通勤尖峰與背風累積）

---

## 2. 對應核心檔案與測試
- 核心模組：`lib/map-geometry.ts`、`lib/map-label-layout.ts`、`lib/popover-pager.ts`、`lib/air-quality.ts`、`lib/dataset.ts`
- 主要元件：`components/WatercolorMap.tsx`、`components/CharacterSensoryPopover.tsx`、`components/SwipeComparisonStage.tsx`、`components/ComparisonHoverCard.tsx`、`components/TimeControlBar.tsx`、`components/LegendBar.tsx`
- 單元測試：`lib/air-quality.test.ts`、`lib/map-geometry.test.ts`、`lib/map-label-layout.test.ts`、`lib/popover-pager.test.ts`
