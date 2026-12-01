# Step 8：《島嶼電流》即時電力與能源轉型資料自動化管線（Cloudflare Workers + R2）

> **目前狀態**：**待實作**
> **前置依賴**：Step 3（`workers/air-cron/` Cloudflare Workers ＋ R2 基礎建設）與 Step 7（VOL. 02《島嶼電流》前端與 `public/data/power/` Schema）

---

## 1. 階段目標

讓 VOL. 02《島嶼電流》（`/power`）從內建「擬真示範資料模式」無縫升級為「**🟢 即時電力資料已同步**」，並維持純 Cloudflare 零出口流量費架構，前端完全無需修改介面即可透過既有的 `NEXT_PUBLIC_DATA_BASE_URL` 自動讀取 R2 最新電力 JSON。

---

## 2. 預計實作項目

### 2.1 擴充 Cloudflare Worker 定期排程寫入 `data/power/`
- 在現有 `workers/air-cron/src/index.ts`（或獨立電力排程模組）中，善用既已抓取的台灣電力公司開放資料（`https://www.taipower.com.tw/d006/loadGraph/loadGraph/data/genary.json` 與 `d006001/001.json` 及備轉容量資訊），進行防呆清洗與彙總：
  1. **每小時寫入 `data/power/live.json`**：自動彙整全臺 8 大能源別（燃氣、燃煤、太陽能、風力、水力與抽蓄、汽電共生、儲能、核能）即時發電量與占比、備轉容量率與燈號，以及 21 座代表設施之即時出力與負載率（標記 `"dataMode": "live"`）。
  2. **累積寫入 `data/power/daily/YYYY-MM-DD.json`**：每小時追加／更新當日對應小時（`"00"`–`"23"`）之總負載、各能源別 MW 與抽蓄水力狀態，真實繪製每日臺灣「日夜鴨子曲線」。
  3. **錯誤隔離與紀錄透明**：維持獨立 `try / catch` 與結構化 `console.log`，確保任一上游來源逾時不影響環境部空品排程寫入 R2。

### 2.2 經濟部能源署歷年統計離線轉檔腳本
- 新增 `scripts/import-energy-history.mjs`（純 Node.js 離線腳本，不影響前端建置）：
  - 讀取經濟部能源署「能源統計年報」與「各縣市再生能源裝置容量統計」公開 CSV／JSON 檔案（置於本機被 `.gitignore` 排除之 `raw_data/energy/`）。
  - 自動執行縣市名稱「臺」字正規化與缺值安全防呆，輸出符合 `docs/spec/data-schema.md` 規格之 `power/history_mix.json`（涵蓋歷年發電結構占比、電力排碳係數 `kg CO₂e/kWh` 與 22 縣市再生能源分布），提供上傳至 Cloudflare R2。

### 2.3 資料新鮮度與測試守門
- 為 Worker 新增台電全類別（風電／光電／抽蓄／儲能／核能／燃氣／燃煤）解析單元測試，確保上游欄位變動或「小計」列格式異動時能安全防呆。
- 驗證前端 `/power` 連接 R2 後，頂部狀態正確顯示「R2 即時同步模式」且鴨子曲線支援切換多日歷史日期。

---

## 3. 資安與授權守則

- 所有新增排程與轉檔工具皆不得在版控內寫入任何 API Key、Token 或 `account_id`。
- 產出 JSON 均明確標註「台灣電力公司開放資料」與「經濟部能源署能源統計年報」出處，遵守政府資料開放授權條款-第 1 版（OGDL 1.0）。
