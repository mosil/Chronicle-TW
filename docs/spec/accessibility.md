# 《島嶼編年史（Chronicle-TW）》長期無障礙、長者友善與低認知負荷設計規範

> 本規範與 `docs/spec/seo.md` 同為永久強制規格。全站及新增的專冊、面板、圖層與圖表皆必須遵守。保留立體書紙雕與五種主題美學，讓長者容易閱讀，讓 ADHD 與閱讀障礙使用者在 3 秒內掌握重點。

---

## 1. 長者友善大字級系統與全站字級切換

### 1.1 全站基準字級底線（全面採用 `rem` 相對單位）

為了讓根元素字級切換生效且維持清晰可讀性，全站介面**嚴禁**使用寫死像素的極小字級（`text-[9px]`、`text-[10px]`、`text-[11px]`）：

| 介面元素層級 | 基準尺寸（標準 100%） | 建議 Tailwind 寫法 | 規範說明 |
| :--- | :--- | :--- | :--- |
| **一般內文、解說與主要按鈕** | `15px–16px` | `text-[0.9375rem]` / `text-base` | 適合長時間閱讀，無須瞇眼辨識 |
| **次要標籤、按鈕、來源出處、圖例** | `13px–14px` | `text-[0.8125rem]` / `text-sm` | 最低不得小於 `0.8125rem`（13px） |
| **SVG 圖表座標軸與資料標註** | `≥ 11px`（SVG viewBox 內） | `fontSize="11"` / `11.5` | 避免密集重疊，確保數字清晰 |
| **行距（Line-height）** | `1.65–1.75` | `leading-[1.68]` | 全域 `body` 為 1.68。Tailwind `leading-relaxed` 預設為 1.625，低於規範 |
| **中文字距（Letter-spacing）** | `0.02em` | 全域 `body { letter-spacing: 0.02em }` | 避免正體中文繁複筆畫沾黏 |

### 1.2 全站三段字級切換器（`標準` / `大字` / `特大`）

- 字級切換器設於共用導覽列 `ChronicleHeader.tsx` 右側，緊鄰主題下拉選單。導覽列不得擁擠或出現垂直捲軸。
- `html[data-font-scale]` 控制根字級。三種倍率分別定義於 `app/globals.css` 與 `lib/map-label-layout.ts`，不得混用。

| 設定 | 標準 `normal` | 大字 `large` | 特大 `xlarge` |
| --- | ---: | ---: | ---: |
| 根字級（瀏覽器預設 16px） | 100%（16px） | 112.5%（18px） | 125%（20px） |
| `--font-scale` | 1 | 1.125 | 1.25 |
| SVG 標籤 `FONT_SCALE_MULTIPLIERS` | 1 | 1.22 | 1.45 |
| 氣泡卡變數 `--map-popover-scale` | 1 | 1.16 | 1.32 |

氣泡卡變數已宣告，尚未串接元件。實際字級依 `rem` 與元件的 `fontScale` 設定調整。

- **零閃爍還原與持久化**：
  - 偏好儲存於瀏覽器 `localStorage`（整合於 `chronicle-tw-user-prefs-v1` 的 `fontScale` 欄位，對應模組 `lib/preferences.ts` 與 `hooks/useFontScale.ts`）。
  - `app/layout.tsx` 在首次繪製前讀取並套用 `data-font-scale`，避免字級閃爍。
  - **純淨網址鐵則**：`fontScale` 屬於個人視覺無障礙偏好，**嚴禁**寫入網址列 querystring，亦**嚴禁**編碼進 `#v=` 分享碼（與 `theme`、`palette` 同級）。
- **防破版與零水平溢出守則**：
  - 於「特大（`125%`）」模式下，桌面版（`1440px`）與手機版（`390px`）皆須維持 `scrollWidth <= innerWidth`（頁面不得水平捲動）。完整時間軸可在圖表容器內左右捲動，須提供操作提示。
  - 卡片與控制列一律搭配 `min-w-0`、`flex-wrap` 與響應式欄位（如 `grid-cols-1 sm:grid-cols-2`），按鈕文字不得被截斷或溢出外框。

### 1.3 地圖 SVG 內部標籤三段字級連動、動態膠囊與氣泡卡放大規範

`WatercolorMap.tsx` 與 `PowerTaiwanMap.tsx` 的 SVG 文字不會自動依根字級縮放。兩者必須直接訂閱 `useFontScale()`，呼叫 `lib/map-label-layout.ts` 統一換算。

- **三段顯著縮放倍率連動（無過嚴上限截斷）**
  - 以 `getFontScaleMultiplier()` 取得上表 SVG 倍率，再乘以地圖細節倍率，依指定上下限調整。
  - 所有地圖文字皆須縮放，包括測站名稱與數值、電廠與設施、角色狀態、離島郵票內的縣市、數值與風向、海域、山脈、北回歸線、羅盤、再生能源圓點數值與底部說明。
  - 各縣市聚焦倍率下皆須維持 `normal < large < xlarge`，且差異清楚。保留 420ms GPU 轉場，停止後寫入 SVG `viewBox`，以原生向量重繪。
- **動態膠囊寬高計算（`estimateSvgPillMetrics`）**：
  - 估算字寬時，全形中文用 `1em`、半形英數用 `0.64em`、窄標點用 `0.44em`。另加動態內距 `padX`、`padY`。嚴禁寫死 `width`，特大字不得溢出或裁切。
- **密集測站 2D 防重疊避讓（`layoutMapLabels`）**：
  - 依目前指標數值（無有效數值時用 0）加上測站權重，由高到低放置。一般站加 0.5，工業站加 0.35，其他站加 0.1。沿八個方位搜尋兩圈，距離倍率為 1 與 1.55。
  - 密集測站區放不下大字或特大標籤時，次要測站改用點狀標記（`compact: true`），**必須完整保留點擊開啟詳情氣泡卡的熱區**。
- **地圖內 HTML 彈出氣泡卡與底部 HUD 顯著放大**：
  - 測站、電廠詳情卡、角色雙頁體感視窗、底部 HUD 與 `LegendBar` 必須全面用 `rem` 隨字級放大，禁止寫死 `px`。窄螢幕特大字須以 `grid-cols-1 sm:grid-cols-2` 換欄，數字、單位與燈號不得裁切。
- **地圖頂部狀態與返回控制條**：
  - 返回全臺總覽、地圖狀態與時間須排在頂部 Flex 列。窄螢幕與特大字下須自然換行，不得相互重疊或遮住地圖。

---

## 2. ADHD 與閱讀障礙友善之低認知負荷文案規範

### 2.1 拒絕文字牆（Wall of Text）與結論先行

1. 所有狀態解讀強制採「**狀態結論：** 簡短行動或事實」格式，關鍵詞加粗。
2. **字數硬性上限**
   - 首頁每冊簡介限 1 句、30 字內，最多 3–4 個短標籤。
   - 今日空氣須用 `lib/healthMetrics.ts` 的 `plainConclusion` 與 `plainAction`，行動建議限 15 字內。
   - 四項生活行動以大字紅綠燈標示「適合」「留意」「不建議」，下方說明限 10 字內。
   - `DataFreshnessBadge` 須用顏色、圖示與結論先行的短句，設定 `role="status"` 與 `aria-live="polite"`。
   - 一般卡片每段不超過 35 字或 2 行。多項資訊優先用短標籤或條列。
3. **漸進式收合（Progressive Disclosure，`components/ExpandableNote.tsx`）**：
   - 專業原理、公式、統計方式、任期校正、資料模式或免責說明超過 2 行時，**預設一律收合**。只顯示 1 句摘要，全文放在 `ExpandableNote` 或 `DataSourcesModal`。
   - `ExpandableNote` 支援五種主題與鍵盤操作，使用原生 `<button>`、`aria-expanded`、`aria-controls`。摘要可自訂，按鈕預設為「展開詳細說明」「收合詳細說明」，可依內容改用清楚的操作名稱。

### 2.2 閱讀障礙友善排版細節

- 中文段落與解說一律靠左對齊，**嚴禁使用 `text-justify`**。
- 正體中文介面**嚴禁使用 `italic`**。強調文字用 `font-bold` 或主題強調色。
- 卡片須保留足夠間距與內距，避免堆疊裝飾。

---

## 3. 五世界觀高對比度、觸控熱區與減少動態護欄

- **對比度**。立體紙雕、惡靈古堡、童話繪本、水墨江湖、仙俠御劍的所有文字、分頁標籤、字級切換鈕、主題選單、收合鈕及氣泡卡皆須達 WCAG AA 以上，主要正文與關鍵狀態須達 AAA。嚴禁過曝刺眼光暈。
- 指定配色的對比度僅供參考。水墨江湖 `#1F2426` 配 `#F3EEE3` 約 13.6:1。仙俠御劍以 `#152936` 為底，`#EFF6F6` 約 13.7:1，`#B9D3D6` 約 9.5:1。其他配色須另測。
- **世界觀下拉畫廊選單無障礙規範**：觸發鈕與每列主題選項皆維持 `>= 44px` 觸控高度，採用 `aria-haspopup="listbox"`、`aria-expanded`、`role="listbox"` 與 `role="option"`，完整支援方向鍵、`Home`/`End`、`Esc` 與點擊外部關閉，並於手機版（`390px`）與「特大（`125%`）」字級下維持零水平溢出。
- **鍵盤焦點與螢幕閱讀器**。HTML 互動元件必須使用原生語意標籤（`<button>`、`<a href>`、`<select>`、`<input>`），具備清晰焦點樣式與正確 `aria-label` / `aria-pressed` / `aria-expanded`。SVG 互動圖形必須提供角色、可見焦點、無障礙名稱與鍵盤操作。按鈕角色須支援 Enter 和空白鍵。
- **減少動態效果（`prefers-reduced-motion: reduce`）**：翻書轉場、地圖縣市放大聚焦、風場流動與生態／靈體／精靈／飛燕墨霧／仙俠御劍靈脈動畫皆必須尊重系統「減少動態」設定，立即呈現目標狀態不造成暈眩。

---

## 4. 開發與驗收強制檢查清單

`YearlyTrendsPanel`、`AdvocacyChroniclePanel`、`MayoralTermDuel`、`PollutionSourceDetective` 內之 HTML 固定小字與圖表 SVG 標註已全面升級至規範下限（HTML ≥ `0.8125rem`，圖表 SVG ≥ `11`），年度趨勢圖的水平捲動提示亦已於窄螢幕常駐顯示。裝飾性背景插畫（`XianxiaIllustrations.tsx`、`WuxiaIllustrations.tsx`）屬純背景視覺，不在文字標註規範內。

每次新增元件、專冊或改寫文案送出前，必須逐項確認：

- [ ] 全站無殘留 `text-[9px]`、`text-[10px]`、`text-[11px]` 寫死過小字體。
- [ ] 全站無 `text-justify` 與中文 `italic`。
- [ ] 「特大（`125%`）」字級下，桌面（`1440px`）與手機（`390px`）零破版、零按鈕裁切，頁面無水平捲軸。逐一檢查圖表的局部捲動與提示。
- [ ] `/air` 與 `/power` 地圖 SVG 內部測站／電廠／角色標籤隨三段字級同步放大，膠囊寬度動態延展且密集測站無重疊。
- [ ] 地圖頂部控制條在窄螢幕與「特大」字級下自然排版、不與地圖內容互撞。
- [ ] 字級切換存入 `localStorage` 且重新整理後維持生效，網址列與 `#v=` 分享碼絕不含字級參數。
- [ ] 超過 2 行的背景說明與免責文字已收納於 `ExpandableNote` 或彈出視窗。
- [ ] 用鍵盤和螢幕閱讀器檢查選單、地圖及氣泡卡的焦點、操作名稱與狀態。
- [ ] 天氣卡與更新提示在三段字級均可讀。確認縣市、天氣訊號、觀測與預報時間、來源與同步時間、缺值、示範、延遲及備援訊息可辨識且能正確報讀。
- [ ] 短訊可暫停、繼續、隱藏及重新開啟，重新整理後保留隱藏偏好。滑鼠移入或鍵盤焦點進入須暫停。檢查減少動態設定及頁尾是否被遮住。
- [ ] `.github/workflows/ci-quality.yml` 所列單元測試全數通過。重點包含 `lib/` 的 `preferences.test.ts`、`healthMetrics.test.ts`、`map-label-layout.test.ts`、`popover-pager.test.ts`、`freshness.test.ts` 與 `ticker.test.ts`。介面與鍵盤操作仍須另行驗收。
