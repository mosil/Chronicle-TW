# Step 4：多世界觀主題引擎（五種世界觀）

> **相容性鐵則**：擴充主題時，必須完整保留各主題既有的視覺質感、互動與舊分享連結相容性。

---

## 1. 架構設計目標

首頁、空品與電力兩冊共用主題設定。讀者可從導覽列的下拉畫廊即時切換風格，資料與判讀標準維持一致。

---

## 2. 核心技術實作內容

### 2.1 主題設定登錄層（`lib/themes.ts`）

`lib/types.ts` 定義 `WorldThemeId`。`WorldThemeSpec` 集中設定背景、卡片、地圖、圖層名稱與色階。`ChronicleHeader.tsx` 依 `WORLD_THEME_LIST` 顯示圖示、短語與色票。

| 主題規格 | 識別碼 | 舊別名 | 藝術色階 | 空品角色 |
| --- | --- | --- | --- | --- |
| [立體紙雕](../themes/01-papercraft.md) | `papercraft` | 無 | 紙雕水彩 | 紙鶴、霧霾紙雲 |
| [惡靈古堡](../themes/02-castlevania.md) | `castlevania` | `ghost` | 死靈魔霧 | 小幽靈、怨靈 |
| [童話繪本](../theme-storybook.md) | `storybook` | `fairytale` | 礦物水粉 | 雲朵、風車、薄霧小精靈、提燈小霧怪 |
| [水墨江湖](../theme-wuxia.md) | `wuxia` | `ink` | 青綠水墨硃砂 | 竹笠飛燕、紙扇過客、掩袖旅人、墨霧毒瘴 |
| [仙俠御劍](../theme-xianxia.md) | `xianxia` | `immortal` | 碧玉玄天流金 | 御劍白鶴、祥雲道童、掩面丹師、雷霧劫雲 |

五種主題各有六級藝術色階。污染物地圖選用 `official` 時，一律優先套用環境部標準色。惡靈古堡可另開「RPG 魔導書副標」，必須保留科學數值。

### 2.2 全站個人偏好儲存與純淨網址策略（`lib/preferences.ts` ＋ `hooks/useWorldTheme.ts`）

- `localStorage` 的 `chronicle-tw-user-prefs-v1` 保存 `theme`、`palette`、`layers`、`rpgSubtitle` 與 `fontScale`（標準 100%、大字 112.5%、特大 125%）。主題也寫入舊鍵 `island-breath-world-theme`。
- 一般操作與書目切換必須維持 `/`、`/air`、`/power` 純淨路徑。絕不自動寫入 `?theme=`，`#v=` 分享碼也必須排除上述偏好。
- 舊版 `?theme=` 接受表中識別碼與別名。套用有效值並儲存後，以 `history.replaceState` 清理網址。

### 2.3 `WatercolorMap.tsx` 與 `SwipeComparisonStage.tsx` 主題適配

地圖與拉簾依 `worldTheme` 切換插畫與配色。雙圖並排、拉簾與任期空品比較必須用 `mapId` 前綴隔離 SVG `<defs>`。

開啟角色圖層且有縣市讀值時，五種主題先由 `classifyAirSpirit` 篩選角色。依序判斷，各類符合任一條件即可。等級指 `levelIndex`，分數指好空氣分數。只有一般 AQI 地圖在此步直接傳入 AQI。

1. **污染**：等級 ≥ 2、分數 < 60、AQHI ≥ 6.5 或 AQI > 100。嚴重度預設 1，等級 ≥ 3、分數 < 45、AQHI ≥ 7.5 或 AQI > 150 升為 2，等級 ≥ 4、分數 < 30、AQHI ≥ 9.5 或 AQI > 200 升為 3。
2. **清新**：等級為 0、分數 ≥ 70、AQHI ≤ 4 或 AQI ≤ 50。
3. **其餘**：平時略過。聚焦時以 `forceForFocus` 保留主角，分數 < 64、AQHI ≥ 5.8 或 AQI ≥ 85 顯示污染角色，否則顯示清新角色。

全臺地圖由 `selectRepresentativeSpirits` 優先保留滑鼠指向與醒目顯示的候選縣市，再依空品區與間距挑選代表。一般模式最多 7 處，間距門檻 54 像素。緊湊模式最多 5 處，門檻 64 像素。

立體紙雕與惡靈古堡直接使用上述兩類角色。另外三種主題再用 `getStorybookAirSpriteTier` 的共用規則分四級。地圖只傳等級、分數與 AQHI，依序取第一個符合的類別。

| 類別 | 任一條件符合 |
| --- | --- |
| 警戒 | 等級 ≥ 3、分數 < 45 或 AQHI ≥ 7.5 |
| 敏感提醒 | 等級為 2、分數 < 60 或 AQHI ≥ 6 |
| 良好 | 等級為 0、分數 ≥ 75 或 AQHI ≤ 3.8 |
| 普通 | 其餘情形 |

---

## 3. 效能與品質驗收條件

1. **零效能退化**：禁止在 SVG `<pattern>` 內使用 `<feTurbulence>` 或對大量路徑套用 `<feGaussianBlur>`。惡靈古堡與靈體光環須用向量漸層與透明度疊加。
2. **無障礙對比度**：惡靈古堡所有卡片內文、表格數值、分頁按鈕與行動建議皆須通過 WCAG AA 對比度檢驗。各螢幕寬度的導覽列不得出現垂直捲軸或文字裁切。
3. **迴歸零破壞與純淨網址**：初次造訪預設立體紙雕，跨頁不得附帶 `?theme=`。既有單元測試與三主分頁互動須全數通過。
