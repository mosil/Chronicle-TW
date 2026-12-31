# Step 8：《島嶼電流》即時電力與能源轉型資料自動化管線（Cloudflare Workers + R2）

## 1. 階段目標

沿用 Step 3 的 Worker，透過 `AIR_DATA` 綁定存取 R2，以不增加雲端費用為目標。`/power` 透過 `NEXT_PUBLIC_DATA_BASE_URL` 讀取快照與日檔。歷年資料另行轉檔。

---

## 2. 已完成實作項目

### 2.1 擴充現有 Cloudflare Worker 雙管線寫入 `data/power/`（嚴格錯誤隔離）

**共用擷取與配對**（`workers/air-cron/src/index.ts`）

`runHourlySync` 每小時第 15 分（`15 * * * *`）擷取台電 `d006001/001.json`，最多兩次，等待回應每次限 12 秒。移除檔頭 BOM 後，兩冊共用 `parseTaipowerPowerSnapshot()` 的解析結果。

- `aaData` 每列可為陣列或中文欄名物件。前四欄含「小計」、「總計」、「合計」、`Subtotal` 或獨立單字 `Total` 的彙總列必須排除。有資料卻無有效機組時記錄錯誤。
- `/air` 比對七座火力電廠，只採配對成功、容量 > 0 且淨發電量 ≥ 0 的發電機組。各廠 `plantLoads` 為淨發電量合計 ÷ 容量合計，取整數百分比，限 0–100%。有結果才寫入空品日檔並更新既有因子檔。
- `/power` 按 `gas`、`coal`、`solar`、`wind`、`hydro_pumped`、`cogen`、`storage`、`nuclear` 彙總發電量。各類先四捨五入至整數 MW 再加總，占比取小數一位。容量為 `-` 的機組仍計入發電量。明潭與大觀二抽蓄歸水力，燃料油歸 `cogen`。
- 21 座代表設施優先加總配對機組出力，容量未公告時暫以出力代替。無法直讀時以全臺同類出力乘下表權重，四捨五入至整數 MW。無法配對且無權重時，出力與負載率填 0。

| 推估類別 | 區域權重 |
| --- | --- |
| 風力 | 彰化 68%、苗栗 16%、雲林 16% |
| 太陽能 | 臺南 43%、彰濱 23%、嘉義 18%、屏東 16% |
| 電池儲能 | 龍潭 54%、路北 46% |

**抽蓄、系統負載與備轉**

- 抽水與電池充電分開累計。日檔 `pumpedMode` 優先判定抽水（≥ 80 MW），其次為放水（水力與抽蓄發電合計 ≥ 600 MW），其餘待命。
- `d006020/001.json` 另取一次，等待回應限 8 秒。優先採台電負載（> 0 且 ≤ 100,000）與備轉率（0–100%）。負載小於 10,000 視為萬瓩，乘 10 轉為 MW。缺少有效負載時取 `max(0, 總發電量 − 抽蓄抽水 − 電池充電)`。
- 缺少備轉率且 0 < 負載 < 總裝置容量時，本站推估 `(總裝置容量 × 0.82 − 負載) ÷ 負載 × 100%`，限制在 5.5%–28%，取小數一位。無法推估時填 10.5%。快照與逐時紀錄以 `reserveMarginSource` 標明來源，值見[資料規格 §2.8](../data-schema.md)。台電欄位 `fore_peak_resv_rate` 是今日預估尖峰備轉容量率，不是該時段的即時值。
- 本站供電提示依備轉率分級。綠燈 ≥ 10%，黃燈 6% 至未滿 10%，橘燈 3% 至未滿 6%，紅燈 < 3%。

**R2 寫入與快取**

未綁定 `AIR_DATA` 時中止排程。兩冊須各自處理錯誤，互不阻斷。無快照或總發電量 ≤ 0 時略過電力寫入。備轉擷取失敗不影響寫入。兩檔均標為 `live`，依臺灣時間分日、分時。

| 預設路徑 | 寫入內容 | `Cache-Control` |
| --- | --- | --- |
| `data/power/live.json` | 先寫快照。`lastUpdated` 取整點，`fetchedAt` 為排程時間，`sourceUpdatedAt` 為台電發布時間，無法解析則填 `null` | `public, max-age=300, stale-while-revalidate=60` |
| `data/power/daily/YYYY-MM-DD.json` | 同小時覆寫，按小時排序，不補缺漏時段；另附選填 `totalInstalledMW` 與 `plants`（16 座直讀電廠分燃料出力，排除區域推估案場） | `public, max-age=300`（月結升級 `604800`） |
| `data/power/aggregates/daily/YYYY-MM.json` | 每小時重算當日並覆寫全臺（`__all__`）與各直讀電廠日統計（`capacityMW`、`validHours`、`maxHourlyMW`、`zeroOutputHours`、`sumMWhByFuel`、`avgMWByFuel`），供長區間 KPI 與趨勢查詢 | 當月 `public, max-age=300, stale-while-revalidate=60`；封存月 `public, max-age=86400` |
| `data/power/index.json` | 電力分層索引（`firstDate`、`lastDate`、近期 90 天 `recentDates`、`months`、16 座直讀電廠燃料與 `firstMeasuredDate` 目錄） | `public, max-age=300, stale-while-revalidate=60` |

**電力歷史直讀電廠範圍與月結**

- 透過共用模組 `lib/power-history.ts` 納入 16 座台電 `d006001/001.json` 可直讀機組之電廠：10 座主力火力（臺中、林口、麥寮、大潭、通霄、興達、大林、協和、南部、和平）、3 座水力與抽蓄（明潭、大觀二、德基）、3 座核能（核一、核二、核三）。
- 若台電即時檔未列出某電廠機組（例如目前未揭露的已除役核能或民營麥寮機組），該小時 `plants` 不會建立對應鍵值，屬於**缺測**，不得宣稱實測零出力。
- 燃油／輕油／柴油／燃料油獨立記為 `oil`（僅於單廠 `plants` 與電廠層月彙整獨立；全臺 8 大能源別仍併入 `cogen`），並排除核二／核三備用燃油氣渦輪誤歸核能；同名不同能源（如「台中港」風力）、大觀一慣常水力、大甲溪其他水力及抽蓄／儲能負載一律排除。
- 全臺 `totalInstalledMW` 排除 `isLoad` 抽蓄／儲能負載列，避免發電與抽水重複計入；單廠未公告裝置容量但有發電之機組不以出力充當容量，改以選填 `unratedUnits` 標示。
- B-3 與月結讀取既有 R2 月彙整／索引時區分「不存在」與「解析／讀取失敗」，若損毀則略過寫入以保護既有歷史。
- 每月 1 日 `runMonthlyRollup` 以獨立錯誤隔離執行空品與電力月結：僅收錄上月 `live` 且非空之日檔，升級為 `max-age=604800`、重算並封存月彙整（`max-age=86400`）與同步 `data/power/index.json`（刷新 `lastUpdated` 且不倒退）。

**既有電力日檔離線回補腳本（Phase 2）**

```bash
# 遠端模式（建議先加 --dry-run 預覽）
npx tsx scripts/backfill-power-aggregates.ts \
  --base-url https://air-data.chronicle.tw/data \
  --from 2026-12-01 --to 2026-12-31 \
  --output-dir dist-r2/power --dry-run

# 本機模式
npx tsx scripts/backfill-power-aggregates.ts \
  --input-dir ./tmp/power-daily --output-dir dist-r2/power
```

- 直接共用 `lib/power-history.ts` 之驗證器、彙整與合併函式，與 Worker 行為一致。
- 預設只收 `live`；`--allow-seed` 僅收 `seed` 且嚴禁與既有 `live` 混源（須改用獨立 `--output-dir`）。
- 預設保護既有同日單廠實測紀錄，避免以缺少 `plants` 的舊日檔洗掉較完整資料（需覆寫才加 `--overwrite-existing`）；明確保留既有 `fetchedAt` 與 `sourceUpdatedAt`，且 `lastUpdated` 不倒退。
- 遇既有損毀月檔／索引、零有效日檔或遠端非 404 錯誤（除非明示 `--ignore-fetch-errors`）一律中止不寫入；寫出採 `.tmp` + `rename` 原子置換（先寫月檔，最後發布 `index.json`）。
- **上傳提醒**：將產出之 `aggregates/daily/*.json` 與 `index.json` 上傳至 R2 前，請避開每小時第 15 分排程，避免與 Worker 寫入發生覆寫競態。

**前端選時與設施換算**

1. `PowerAtlas.tsx` 依快照 `lastUpdated` 讀日檔，預設日期為 2026-12-01。日檔讀取失敗或無時段時，`fetchPowerDaily()` 回傳 `null`，由 `buildDailyFromLive()` 以快照組成一個時段。快照也是示範時才用該示範日檔。
2. 分享碼指定有效小時或舊網址帶 `hour` 時，不自動切換。否則即時快照載入後選日檔最後一筆。沒有資料的時段必須停用。連結指定的小時查無資料時，畫面顯示最後一筆，目前沒有提示，應補上。
3. 太陽能、風力、燃氣、燃煤、水力與抽蓄、儲能六類才換算，其餘維持原出力。`getFacilityBaselineMW()` 在即時模式使用快照 `energyMix`，示範模式使用內建基準。換算出力為「設施出力 × 所選時段同類出力 ÷ 同類基準」，基準不大於 0 時不縮放。結果取整數並限制在 0 至裝置容量，除役設施歸零。

### 2.2 經濟部能源署歷年電力統計離線轉檔腳本

```bash
node scripts/import-power-history.mjs --input raw_data/power --output public/data/power/history_mix.json
```

**正式站優先讀 R2 的 `data/power/history_mix.json`，讀不到才用隨網站部署的檔案。** R2 目前已有這個檔，Worker 不會更新它。轉檔後除了合併 PR，還要把同一份檔案上傳到 R2，畫面才會更新。

- `generation_mix.csv` 必備。全臺資料接受 1990–2100 的整數年份，無有效年份即停止。缺少核能、燃煤、燃氣、再生能源占比或再生能源總容量時填 0。其他占比缺值時用 100% 減前四類，最低為 0。排碳係數缺值用 0.49 kg CO₂e/kWh。
- `county_renewables.csv` 選填。縣市「台」轉「臺」，容量以 MW 計。最早、最新年度分別寫入 `countyRenewables2014`、`countyRenewables2026`。前端固定以 2014、2026 年內插。缺列或無有效年度時沿用基準。無基準時，缺列填 0，整檔無資料則用空物件。
- `unit_events.json` 選填。缺檔或解析後非陣列時沿用基準事件，無基準則用空陣列。
- `--baseline` 預設讀取 `public/data/power/history_mix.json`。若沿用了示範基準（`dataMode !== 'live'`）的縣市容量或非空機組事件，轉檔結果會誠實標記為 `seed` 並在 `dataNotice` 與主控台列出沿用區塊；僅當無示範資料混入時才標記為 `live`。縣市三欄皆無有效數值的列會略過，單一縣市年度則兩端採用一致的後援基準，避免在同一年虛構差異。

### 2.3 單元測試覆蓋

- `workers/air-cron/src/index.test.ts` 驗證機組分類、彙總列排除、抽蓄與儲能、備轉換算、逐時合併、時間戳記、快取與兩冊錯誤隔離。
- `lib/import-power-history.test.ts` 驗證縣市正規化、年度範圍、排碳係數及縣市容量補齊。

---

## 3. 資安與授權守則

- `workers/air-cron/wrangler.toml` 嚴禁寫入帳號 ID 或金鑰。台電來源限允許清單內的 HTTPS 主機。正式環境的環境部金鑰僅能透過 Cloudflare 加密 Secret 注入。保留 `[observability]` 的 `enabled = true` 與錯誤紀錄。
- 所有產出須註明來源並遵守政府資料開放授權條款第 1 版（OGDL 1.0）。快照 `sourceAttribution` 與日檔 `scenarioNote` 標示台電，歷年檔列能源署年報、排碳係數公告與台電統計。
