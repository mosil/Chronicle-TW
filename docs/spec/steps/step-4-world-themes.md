# Step 4：多世界觀主題引擎（整合惡魔城・死靈奇幻古堡主題）

> **目前狀態**：**已完成**（視覺規格請詳閱 [主題 A：立體書紙雕](../themes/01-papercraft.md) 與 [主題 B：惡魔城・死靈奇幻古堡](../themes/02-castlevania.md)）。
> **相容性鐵則**：新增主題引擎與主題 B 時，**已完整保留主題 A（復古木桌立體書紙雕）作為預設體驗，未覆蓋、刪除或弱化現有紙雕視覺質感與任何互動功能**。

---

## 1. 架構設計目標

建立一套可擴充、低耦合的「**多世界觀主題引擎（World Theme Engine）**」，讓全站能在「復古木桌立體紙雕（`papercraft`）」與「惡魔城・死靈奇幻古堡（`castlevania`）」之間即時切換，且為未來新增第三、第四種世界觀保留乾淨插槽。

---

## 2. 核心技術實作內容

### 2.1 主題設定登錄層（`lib/themes.ts`）
- 定義統一型別 `WorldThemeId = 'papercraft' | 'castlevania'` 與 `WorldThemeSpec`，集中描述每個主題的：
  - 舞台背景樣式類別（`.walnut-desk-surface` vs `.castle-stone-surface`）
  - 卡片材質類別（`.desk-cardstock` 與 Tailwind v4 `@custom-variant castle` 暗黑黑曜石魔導書樣式）
  - 地圖畫布底色、邊框裝飾、中央山脈配色、風場粒子色碼、電廠造型種類（手繪小煙囪 vs 死靈煉金爐塔）與離島小框樣式（復古齒孔郵票 vs 哥德尖拱紋章石框）
  - 專屬六級藝術色階（當使用者切換至「環境部標準 AQI 色階」時，兩主題皆優先套用官方標準色碼，確保專業判讀一致）
  - 可選開關之「RPG 魔導書副標（`showRpgSubtitles`）」，於科學數值旁附加世界觀沉浸副標而不取代真實數據

### 2.2 全站主題狀態與網址同步
- 於 `components/AirQualityAtlas.tsx` 導入 `worldTheme` 狀態，預設值為 `'papercraft'`，並透過根層 `data-world-theme` 屬性驅動全站三主分頁與彈出視窗樣式切換。
- 支援透過網址參數 `?theme=castlevania` 分享特定世界觀視圖，並將偏好以 SSR 安全方式記憶於 `localStorage`（`island-breath-world-theme`），避免 Hydration 錯誤。
- 於頂部導覽列整合雙世界觀切換鈕（`暖光紙雕` ⇄ `惡魔城古堡`），搭配 `lg:flex-nowrap` 響應式折行防護，確保所有螢幕寬度皆不出現上下垂直捲軸或文字裁切。

### 2.3 `WatercolorMap.tsx` 與 `SwipeComparisonStage.tsx` 主題適配
- 依 `worldTheme` 動態切換：
  - 畫布漸層與四角雕花（紙雕雙線邊框 vs 哥德尖拱結界）
  - 中央山脈造型（暖白折紙群峰 vs 黑曜魔山脊）
  - 風場流線配色（金色粒子風軌 vs 幽冥靈魂青藍流線）
  - 7 座火力電廠微縮圖示（手繪暖黃煙囪 vs 哥德尖頂煉金黑塔與熔爐魔火）
  - 拉簾拉桿樣式（復古黃銅垂直拉桿 vs 鍛鐵古銀拉桿）
- 嚴格延續既有 `mapId` 前綴隔離規則，確保雙圖並排、拉簾對比與任期對決時 SVG `<defs>` 零衝突。

---

## 3. 效能與品質驗收條件

1. **零效能退化**：禁止在 SVG `<pattern>` 內使用 `<feTurbulence>` 或對大量路徑套用 `<feGaussianBlur>`，確保暗黑古堡濾鏡感全以純向量漸層與疊層透明度達成。
2. **無障礙對比度**：主題 B 所有卡片內文、表格數值、分頁按鈕與行動建議皆須通過 WCAG AA 對比度檢驗。
3. **迴歸零破壞**：預設載入時（無 `?theme=` 參數）必須 100% 呈現主題 A 立體紙雕風格，所有既有單元測試與三主分頁互動全數通過。
