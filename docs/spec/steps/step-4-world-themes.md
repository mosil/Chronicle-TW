# Step 4：多世界觀主題引擎（三世界觀：立體紙雕 × 惡靈古堡 × 童話繪本）

> **目前狀態**：**已完成**（視覺規格請詳閱 [主題 A：立體書紙雕](../themes/01-papercraft.md)、[主題 B：惡靈風](../themes/02-castlevania.md) 與 [主題 C：童話繪本](../theme-storybook.md)）。
> **相容性鐵則**：擴充第三世界觀「童話繪本（`storybook`）」時，**完整保留主題 A（立體紙雕）與主題 B（惡靈古堡）既有質感、互動與舊分享連結相容性**。

---

## 1. 架構設計目標

建立一套可擴充、低耦合的「**多世界觀主題引擎（World Theme Engine）**」，讓全站能在「立體紙雕（`papercraft`）」、「惡靈古堡（`castlevania`）」與「童話繪本（`storybook`）」三種風格之間即時切換。

---

## 2. 核心技術實作內容

### 2.1 主題設定登錄層（`lib/themes.ts`）
- 定義統一型別 `WorldThemeId = 'papercraft' | 'castlevania' | 'storybook'` 與 `WorldThemeSpec`，集中描述每個主題的：
  - 舞台背景樣式類別（`.walnut-desk-surface` / `.castle-stone-surface` / `.storybook-meadow-surface`）
  - 卡片材質類別（`.desk-cardstock` 與 Tailwind v4 `@custom-variant castle`、`@custom-variant storybook`）
  - 地圖畫布底色、邊框裝飾、中央山脈配色、風場粒子色碼、電廠與電力設施造型（手繪小煙囪／煉獄石造魔爐／繪本奶油工坊與風車小屋）與離島小框樣式
  - 專屬六級藝術色階（當使用者切換至「環境部標準 AQI 色階」時，三主題皆優先套用官方標準色碼，確保專業判讀一致）
  - 可選開關之「RPG 魔導書副標（`showRpgSubtitles`）」，於科學數值旁附加世界觀沉浸副標而不取代真實數據
  - 動態角色分級與智慧錯落演算法（`classifyAirSpirit`、`selectRepresentativeSpirits`、`getStorybookAirSpriteTier`），依各縣市好空氣分數／AQHI／AQI 自動判定對應角色（紙鶴／霧霾雲、小幽靈／怨靈、以及童話繪本四級小精靈），並於點擊聚焦任一縣市時透過 `forceForFocus: true` 保證主角動態特效必現於畫面焦點。

### 2.2 全站個人偏好儲存與純淨網址策略（`lib/preferences.ts` ＋ `hooks/useWorldTheme.ts`）
- 於 `lib/preferences.ts` 建立統一且相容 SSR 與無痕模式的個人視覺偏好儲存層（`chronicle-tw-user-prefs-v1`，同時雙寫舊版 `island-breath-world-theme` 鍵值確保無縫升級），集中記憶 `theme`、`palette`、地圖圖層開關與 `rpgSubtitle`（已全面移除多餘之 `view3d` 偏好），跨 `/`、`/air`、`/power` 切換與重新開啟瀏覽器皆自動記住。
- **全面移出網址列**：切換主題、色階、圖層或點擊書目下拉選單／卡片連結時，網址列永遠維持 100% 純淨路徑（`/`、`/air`、`/power`），絕不自動寫入 `?theme=`；按需產生的「複製分享連結」亦嚴格排除個人視覺偏好（不覆寫收件者的閱讀習慣）。
- **舊連結向下相容與自動清理**：若使用者從舊書籤或外部連結進入並帶有 `?theme=castlevania` 或 `?theme=ghost`，系統仍會自動套用並存入 `localStorage`，隨即以 `window.history.replaceState` 整理回純淨路徑。
- 於頂部導覽列整合雙世界觀切換鈕（`暖光紙雕` ⇄ `惡靈風`），搭配 `lg:flex-nowrap` 響應式折行防護，確保所有螢幕寬度皆不出現上下垂直捲軸或文字裁切。

### 2.3 `WatercolorMap.tsx` 與 `SwipeComparisonStage.tsx` 主題適配
- 依 `worldTheme` 動態切換：
  - 畫布漸層與四角雕花（紙雕雙線邊框 vs 哥德尖拱結界）
  - 臺北主地標（台北 101 紙雕 vs 尖塔吸血鬼古堡主塔＋盤旋小蝙蝠）
  - 中央山脈造型（暖白折紙群峰 vs 黑曜古堡墓山脊、城垛與十字架墓碑）
  - 風場流線配色（金色粒子風軌 vs 幽冥靈魂青藍流線）
  - 7 座火力電廠微縮圖示（手繪暖黃煙囪 vs 古堡煉獄石造魔爐與紫紅怨氣煙塵）
  - 動態靈體層（`靈體特效` 開關：空氣清新區可愛小幽靈 vs 空污嚴重區兇惡惡靈）
  - 拉簾拉桿樣式（復古黃銅垂直拉桿 vs 鍛鐵古銀拉桿）
- 嚴格延續既有 `mapId` 前綴隔離規則，確保雙圖並排、拉簾對比與任期對決時 SVG `<defs>` 零衝突。

---

## 3. 效能與品質驗收條件

1. **零效能退化**：禁止在 SVG `<pattern>` 內使用 `<feTurbulence>` 或對大量路徑套用 `<feGaussianBlur>`，確保暗黑古堡與靈體光環全以純向量漸層與疊層透明度達成。
2. **無障礙對比度**：主題 B 所有卡片內文、表格數值、分頁按鈕與行動建議皆須通過 WCAG AA 對比度檢驗。
3. **迴歸零破壞與純淨網址**：初次造訪時預設呈現主題 A 立體紙雕風格，跨頁切換維持純淨網址不附帶 `?theme=`，所有既有單元測試與三主分頁互動全數通過。
