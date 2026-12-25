# Step 6 規格書：火力電廠減煤、煤質改善與空品關聯對照模組

> **目前狀態**：`/air` 的污染成因偵探面板與歷年年度趨勢均已連到 `/power`。電廠歷史為內建示範資料，含推估值。
>
> **語言規範**：文案、圖例、資料標註與免責附註一律使用臺灣正體中文慣用詞。

---

## 1. 模組目標與客觀中立原則

同一時間軸並列縣市空品、境內電廠用煤量與改善里程碑。交通、面源、氣象與境外傳輸也會影響空品，不得單憑走勢推論因果。

| 里程碑類別 | 內容 |
| --- | --- |
| `coal_cut` | 擴大減煤、降載或除役 |
| `coal_quality` | 改用低硫、低灰分煤種 |
| `equipment` | 更新污染防制設備或興建室內煤倉 |
| `gas_shift` | 燃氣機組接替燃煤機組 |

---

## 2. 靜態資料規格（`public/data/factors/power_plant_history.json`）

- `dataMode` 為 `seed`。檔案列出台電環保年報、減煤實績及環境部固定污染源與空品資料供參考。兩個畫面直接讀取 `lib/dataset.ts` 的 `POWER_PLANT_HISTORY_DATA`，隨網站部署更新。遠端讀取函式 `fetchPowerPlantHistory()` 尚未串接。
- 內建臺中、興達、大林、林口及麥寮電廠 2014–2026 年資料。`years` 中的 `annualCoalMt` 是年度用煤量（萬公噸），`annualEmissionKt` 是推估空污排放總量（千公噸）。兩者皆可為 `null`。各廠 2026 年均標為 `isEstimate: true`。
- `milestones` 依 `year`、`category`、`title`、`detail` 記錄改善事項。

---

## 3. 介面整合規格

### 3.1 分頁三「歷年年度趨勢」（`components/YearlyTrendsPanel.tsx`）

- 只有境內有收錄電廠的縣市才顯示對照控制列。高雄市可切換興達與大林電廠。
- 用煤量與里程碑可分別切換，預設都開啟，支援五種主題。右軸以萬公噸標示用煤量，虛線呈現走勢。滑鼠移至、點選或鍵盤聚焦里程碑標記，可在下方固定區塊閱讀詳情。
- 曲線與標記只取空品圖可見年份，目前最晚到 2025 年。減煤摘要使用電廠全部年份，會納入 2026 年推估值。「探索《島嶼電流》」連到 `/power`。

### 3.2 分頁二「污染成因偵探面板」（`components/PollutionSourceDetective.tsx`）

- 聚焦縣市後，先找境內電廠，再查 `affectedCounties`。都找不到才從 `powerPlantCorrelations` 取第一座有歷史資料的電廠，以其 ID 再查。仍無符合者就不顯示手札卡。
- `lib/analytics.ts` 將上風處電廠排在前面，同組再依距離由近到遠排序。距離 ≤ 115 公里且風吹去的方向與電廠至縣市的方位夾角 ≤ 44°，或同縣市且距離 ≤ 38 公里，視為上風處。靜風或缺風向時的限制見 [Step 2](step-2-terms-detective.md)。
- 卡片列出用煤高峰、用煤變化量、減煤與推估排放降幅，以及最近三項里程碑。可展開燃料轉型與資料出處。「前往《島嶼電流》」使用純淨路徑 `/power`，主題沿用本機偏好。

---

## 4. 純邏輯與單元測試驗證（`lib/powerPlantHistory.ts`、`lib/powerPlantHistory.test.ts`）

- `getHostPlantsForCounty(data, countyName)`：將縣市名稱的「台」正規化為「臺」，回傳境內電廠陣列。
- `getNearbyHistoryPlantForCounty(data, countyName, preferredPlantId?)`：依指定 ID、所在地、`affectedCounties` 的順序取第一筆，回傳 `{ plant, isLocalHost }` 或 `null`。此函式不計算距離。
- `summarizePlantCoalReduction(plant)`：用煤量與排放量分別排除 `null`，各自比較歷年最高值與最新有效值，包含推估年度。最高值相同時取最早一年。`coalDeltaMt` 為最新值減最高值，四捨五入為整數。降幅為 `（最高值 − 最新值）÷ 最高值 × 100%`，取小數一位。用煤資料全缺時以 2014 年、0 萬公噸代入。高峰不大於 0 時減幅為 0。排放量不足兩年或高峰不大於 0 時，降幅為 `null`。
- `buildCountyCoalOverlaySeries(data, countyName, visibleYears, selectedPlantId?)`：無境內電廠時整體回傳 `null`。有電廠時取指定的境內電廠，未指定或不符時取第一座。逐年保留里程碑，缺少的數值填 `null`。

單元測試涵蓋資料年份、縣市名稱正規化、境內與影響範圍配對、減煤統計及缺年處理。
