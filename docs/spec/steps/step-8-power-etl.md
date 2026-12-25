# Step 8：《島嶼電流》即時電力與能源轉型資料自動化管線（Cloudflare Workers + R2）

> **目前狀態**：**已完成**
> **前置依賴**：Step 3（`workers/air-cron/` Cloudflare Workers ＋ R2 基礎建設）與 Step 7（VOL. 02《島嶼電流》前端與 `public/data/power/` Schema）

---

## 1. 階段目標

在不增加任何額外雲端費用與新 Worker 資源的前提下，直接擴充現有 `workers/air-cron/` 定期排程與既有 R2 儲存桶（`AIR_DATA`），讓 VOL. 02《島嶼電流》（`/power`）在設定 `NEXT_PUBLIC_DATA_BASE_URL` 後無縫升級為「**R2 即時同步模式**」，並提供經濟部能源署歷年電力統計離線轉檔程式，讓能源轉型資料可隨年度長期更新。

---

## 2. 已完成實作項目

### 2.1 擴充現有 Cloudflare Worker 雙管線寫入 `data/power/`（嚴格錯誤隔離）
- 檔案：`workers/air-cron/src/index.ts`、`workers/air-cron/wrangler.toml`、`workers/air-cron/wrangler.toml.example`
- **單次上游擷取、雙專冊共用**：每小時排程（`15 * * * *`）僅抓取一次台電開放資料 `d006001/001.json`（`aaData`），透過 `parseTaipowerPowerSnapshot()` 同步產出：
  1. 供 `/air` 使用的 7 座主要火力發電廠運轉負載率（`plantLoads`）。
  2. 供 `/power` 使用的全臺 8 大能源別（`gas`、`coal`、`solar`、`wind`、`hydro_pumped`、`cogen`、`storage`、`nuclear`）即時發電量（MW）與占比、抽蓄水力抽水／放水狀態（`pumpedMode`），以及 21 座代表電力設施即時出力與負載率。
  3. 嚴格過濾所有含 `小計`、`總計`、`合計`、`Subtotal`、`Total` 的彙總列，徹底杜絕重複加總。
  4. `aaData` 同時支援舊版陣列列與現行中文欄名物件列（`normalizeTaipowerRow()`）；收到資料卻沒有任何一列能解析時會寫入錯誤紀錄。台電檔案開頭帶有 BOM，外部 JSON 一律經 `readJsonResponse()` 移除後再解析。
  5. 裝置容量為 `-` 的新機組仍計入發電量，但不計入 `/air` 負載率；「儲能」中的明潭與大觀二歸入水力與抽蓄；「儲能負載」區分抽蓄抽水與電池充電，兩者都自系統負載扣除。
- **前端設施縮放基準**：即時模式以 `live.energyMix` 為基準換算其他時段（`getFacilityBaselineMW()`），示範模式沿用示範基準；當日尚無資料的時段不可選取，也不以其他時段頂替。
- **選配備轉容量擷取與安全降級**：透過白名單主機 `service.taipower.com.tw` 獨立 `try / catch` 抓取開放平台 `d006020/001.json` 取得即時備轉容量率與系統負載（自動將萬瓩換算為 MW）；若上游暫時逾時，自動安全推估備轉率與供電燈號（綠／黃／橘／紅），絕不中斷主流程。
- **R2 輸出路徑與快取策略**：
  - `data/power/live.json`（`dataMode: "live"`、`Cache-Control: public, max-age=300`）
  - `data/power/daily/YYYY-MM-DD.json`（`dataMode: "live"`、逐時合併排序 `"00"`–`"23"`、`Cache-Control: public, max-age=300`）
- **完全獨立錯誤隔離**：`runHourlySync` 將「區塊 A：環境部空品管線（`data/daily/`、`data/index.json`、`data/factors/sources_and_plants.json`）」與「區塊 B：台電電力管線（`data/power/live.json`、`data/power/daily/YYYY-MM-DD.json`）」分別包覆於獨立 `try / catch`，確保任一官方 API 維護或逾時絕不影響另一專冊正常寫入，並保留 `[observability] enabled = true` 與結構化 `console.log`／`console.error` 紀錄。
- **前端即時日期自動同步**：`components/PowerAtlas.tsx` 於讀取到遠端 `live.dataMode === 'live'` 時，自動依 `live.lastUpdated.slice(0, 10)` 讀取當日 `data/power/daily/YYYY-MM-DD.json` 並對齊最新小時。

### 2.2 經濟部能源署歷年電力統計離線轉檔腳本
- 檔案：`scripts/import-power-history.mjs`（純 Node.js ESM，零額外第三方相依套件）
- 支援讀取本機 `raw_data/power/`（已由 `.gitignore` 排除）內之：
  - `generation_mix.csv`（必備）：歷年發電結構占比、電力排碳係數（`kg CO₂e/kWh`）與再生能源總裝置容量（MW）。
  - `county_renewables.csv`（選配）：各縣市太陽能、風力、水力裝置容量（MW），自動執行縣市「台」➔「臺」正規化與主導綠能判定。
  - `unit_events.json`（選配）：機組除役與新商轉編年史清單（未提供時自動沿用既有基準檔案）。
- 支援動態年份區間（不寫死年份），產出完全符合 `lib/power.ts` `PowerHistoryMixFile` Schema 的 JSON：
  ```bash
  node scripts/import-power-history.mjs --input raw_data/power --output public/data/power/history_mix.json
  ```

### 2.3 單元測試覆蓋
- `workers/air-cron/src/index.test.ts`：完整涵蓋台電 8 大能源別彙總、小計／總計嚴格過濾、抽蓄負載判定、備轉萬瓩換算、24h 鴨子曲線逐時排序合併，以及「環境部失敗時電力仍寫入 R2」與「台電失敗時空品仍寫入 R2」雙向錯誤隔離測試。
- `lib/import-power-history.test.ts`：完整驗證縣市「臺」字正規化、動態年份 CSV 轉換與 22 縣市再生能源補齊邏輯。

---

## 3. 資安與授權守則

- `workers/air-cron/wrangler.toml` 維持零 `account_id` 與零機密金鑰原則（僅設定公開無敏網址與 `[observability] enabled = true`）；`MOENV_API_KEY` 僅於 Cloudflare 後台以加密 Secret 注入。
- 所有產出 JSON 均標註「台灣電力公司開放資料」與「經濟部能源署能源統計年報」出處，遵守政府資料開放授權條款-第 1 版（OGDL 1.0）。
