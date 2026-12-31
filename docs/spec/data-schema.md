# 靜態 JSON 資料結構規格與健康換算公式

各資料集分別判斷來源。內建空品日檔是示範資料，任期與年度統計來自環境部歷年觀測。電力與電廠歷史另有示範值和推估值。

生活體感換算見 `lib/healthMetrics.ts`，任期分析見 `lib/analytics.ts`，歷年統計見 `scripts/air-history-stats.mjs`，年度趨勢與分區歸因分別見 `lib/yearlyTrends.ts`、`lib/regional-attribution.ts`。

## 1. 靜態資料目錄結構（`public/data/`）

```text
public/data/
├── index.json                       # 空品熱索引、書籤、任期
├── index/YYYY.json                  # 空品年度冷索引
├── daily/YYYY-MM-DD.json            # 逐時縣市、測站、風場與電廠負載
├── aggregates/
│   ├── terms_monthly.json           # 任期、全臺與空品區基準、月序列
│   └── yearly_trends.json           # 全臺與縣市年度趨勢
├── air/
│   ├── forecast.json                # 分區預報與沙塵公告
│   └── cems-summary.json            # 煙道與廢氣燃燒塔摘要
├── factors/
│   ├── sources_and_plants.json      # 測站、電廠、TEDS 年度排放結構
│   └── power_plant_history.json     # 電廠用煤、排放與里程碑
├── events/advocacy_events.json      # 環團倡議事件
├── ticker.json                      # 島嶼短訊
└── power/
    ├── live.json                    # 電力快照
    ├── daily/YYYY-MM-DD.json        # 逐時發電結構與淨負載曲線
    ├── aggregates/daily/YYYY-MM.json # 電力月彙整（Worker 遠端寫入）
    ├── index.json                   # 電力歷史分層索引（Worker 遠端寫入）
    └── history_mix.json             # 發電配比、排碳係數、綠電容量與機組事件
```

縣市名稱中的「台」一律正規化為「臺」（如臺北市、臺中市），不得混用。下列 JSON 只節錄部分欄位與紀錄，電廠名稱保留檔案原文。

`air/` 兩份內建檔均為 `seed`。Worker 另產生遠端彙整檔，CEMS 摘要尚未串接畫面。詳見[空品成因與 CEMS](air-attribution-and-cems.md)及[島嶼短訊](news-ticker.md)。

## 2. 各類 JSON 檔案結構規格

### 2.1 `public/data/index.json`

空品 `dataMode` 只區分這份索引的示範（`seed`）與即時同步（`live`）模式。`availableDates` 列出日期與有效小時。正式熱索引採 90 日視窗，內建示範保留全部代表日。依 `availableYears` 讀取 `index/YYYY.json` 可補齊歷史時段。另有 `bookmarks` 與 `mayorTerms`。雙時間戳記見[新鮮度規格](data-freshness-and-tiering.md)。

```json
{
  "schemaVersion": 2,
  "hotWindowDays": 90,
  "availableYears": [2026, 2025],
  "fetchedAt": "2026-11-30T13:00:00.000Z",
  "sourceUpdatedAt": "2026-11-30T13:00:00.000Z",
  "dataMode": "seed",
  "lastUpdated": "2026-11-30T21:00:00+08:00",
  "availableDates": {
    "2025-12-10": ["00", "03", "06", "09", "12", "15", "18", "21"],
    "2026-07-18": ["06", "08", "10", "12", "14", "16", "18", "20"],
    "2026-11-30": ["00", "02", "06", "07", "08", "09", "10", "12", "15", "17", "18", "19", "21"]
  }
}
```

### 2.2 `public/data/daily/YYYY-MM-DD.json`

內建日檔由情境產生。下例只節錄 2025-12-10 示範日 18 時的部分縣市、測站與電廠。

```json
{
  "date": "2025-12-10",
  "scenarioTitle": "東北季風境外移入前後",
  "scenarioNote": "清晨全臺空氣清新，上午強東北季風挾帶境外微粒南下，午後受中央山脈阻擋於西半部背風側持續累積，花東維持良好。",
  "hours": {
    "18": {
      "counties": {
        "臺北市": {"aqi": 128, "pm25": 45.8, "pm10": 101, "o3": 41, "no2": 31.6, "so2": 4.6, "co": 0.7, "wd": 44, "ws": 6.3}
      },
      "stations": {
        "中山": {"aqi": 128, "pm25": 46.1, "pm10": 95, "o3": 42, "no2": 31.8, "so2": 4.7, "co": 0.71, "wd": 47, "ws": 6.4}
      },
      "plantLoads": {"linkou": 89, "datan": 91, "taichung": 56}
    }
  }
}
```

- Worker 略過缺縣市或站名的紀錄。AQI、PM2.5、PM10、O3 全部缺值時也略過該站。至少 10 個有效縣市才寫入當小時資料。`plantLoads` 只列成功配對的電廠，無配對時省略。
- 空白、負值、`-999`、`ND`、`x`、設備維護標記與超出範圍的值一律排除，不得混入縣市平均。各測項分別取有效值平均，資料檔不用縣市平均補站值（地圖氣泡卡缺站值時會改顯示縣市讀數）。缺值列在選填陣列 `missing`，為相容而填的 0 不得當成實測值。前端一律用 `lib/reading.ts` 的 `readMetric()` 取值，缺測為 `null`，不進入換算、排行與平均。2026-12-25 19 時以前的日檔沒有 `missing`，載入時把污染物與 AQI 的 0 補標為缺測，只改記憶體中的副本。
- `wd` 為來風角度（北風 0°、東風 90°），順風方向為 `(wd + 180) % 360`。縣市代表風向只採風向有效且風速 `ws` ≥ 0.5 m/s 的測站，取等權單位向量平均。一致度 < 0.3 改採風速最大站。全縣靜風不判代表風向，`wd` 記 0。完全沒有成對風向、風速才把 `wd` 列入 `missing`。

### 2.3 `public/data/aggregates/terms_monthly.json`

任期統計自 2014-12-25 起，2022–2026 任期只統計至 2025-12-31。本檔沒有 `dataMode`。`lib/currentTerm.ts` 只把 `generatedFrom` 為 `scripts/import-moenv-history.mjs` 的彙整檔視為觀測資料，其他來源一律視為示範。

```json
{
  "generatedFrom": "scripts/import-moenv-history.mjs",
  "referenceStart": "2014-12-25",
  "termsMeta": [
    {
      "termId": "2022-2026",
      "label": "2022–2026 任期",
      "shortLabel": "2022–26",
      "start": "2022-12-25",
      "end": "2026-12-24",
      "dataEnd": "2025-12-31"
    }
  ],
  "monthlySeries": {
    "months": ["2014-12", "2015-01"],
    "national": {"pm25": [32.6, 34.5], "over100Days": [16.3, 18.3]},
    "counties": {"高雄市": {"pm25": [48.8, 46.3], "over100Days": [28.9, 29.8]}}
  }
}
```

- `counties`、`nationalBaseline`、`zoneBaselines` 分別列縣市、全臺、空品區統計。任期與年度只採歷年清單中的一般測站，依有效測站日平均。彰化縣未納入大城、員林。萬里因 2025 年 5 月撤站而排除，清單見 `scripts/air-history-stats.mjs`。歷年日 AQI 一律按 2025 年分段重算，可能與當年公告不同。
- 計算 `dataEnd` 時，從任期起日逐月統計全臺一般站有紀錄的天數。若不足該月任期內日數的 75%，統計就停在上月底。`dataEnd` 早於 `end` 時，畫面須標明「資料到 …」。
- `o3Avg`、`monthlyO3` 用每日最大 8 小時平均供畫面顯示。`o3HourlyAvg`、`monthlyO3Hourly` 用全日平均換算 AQHI，兩者不可混用。
- 超標天數為超標站日數除以有效 AQI 站日數，再乘期間天數。`aqiOver100Days` 涵蓋全期。跨任期須加總所選月份的 `monthlyOver100Days` 或 `monthlyOver150Days`（AQI > 100 或 > 150，2 月按 28.25 天），比較平均每站每年天數。
- `subPeriods[].observedMonths` 列出子期間有紀錄的月份。缺月以期間平均代入，所選月份不在清單內時不可比較。
- `monthlySeries` 按完整日曆月統計，首月為 2014 年 12 月。各縣市與全臺分別計算 PM2.5 有效觀測日數，同日只算一次，不足 20 日則該月 `pm25`、`over100Days` 均為 `null`，不補值、不推估。
- 2026–2030 任期不寫入本檔。自 2026-12-25 起只計算即時索引中有時段的相異日期，檢查 2027 年 1 至 3 月是否各達 20 日，暫不計分或排名。

### 2.4 `public/data/aggregates/yearly_trends.json`（Step 5.5 歷年年度趨勢）

目前涵蓋 2008–2025 年，預設從 2014 年顯示。`live` 在這裡指歷年觀測彙整。每項分季計算覆蓋率，分子為該項有效測站日數，分母為該季日數乘以該年度在該範圍內出現的測站數。四季都達 75% 才輸出該項年度值，否則填 `null`。全臺 PM2.5 不合格的年份整年不收錄。

```json
{
  "schemaVersion": "1.1",
  "dataMode": "live",
  "dataNotice": "由環境部歷年監測資料計算，只採一般測站。超標天數一律用 2025 年新標準，和當年公布的數字不同。2013 年以前的 PM2.5 未經校正，不和之後比較。",
  "generatedFrom": "scripts/import-moenv-history.mjs",
  "defaultRangeStart": 2014,
  "pm25CalibratedSince": 2014,
  "national": [{"year": 2025, "pm25Avg": 13.3, "o3Avg": 30.4, "no2Avg": 8.9, "aqiOver100Days": 31}],
  "counties": {
    "高雄市": {
      "zone": "kaoping",
      "years": [{"year": 2025, "pm25Avg": 17.4, "o3Avg": 28.9, "no2Avg": 10.8, "aqiOver100Days": 49}]
    }
  }
}
```

- `pm25CalibratedSince` 為 2014。更早的 PM2.5 未經校正，只供查閱。趨勢線在分界處斷開，不計跨界年增減。最佳值與區間變化只用分界年起的有效值。
- 缺值依指標判斷。好空氣分數需要 PM2.5、O3 全日平均與 NO2，等效吸菸支數只需要 PM2.5。其他有效指標仍可使用。

### 2.4.1 R2 `data/aggregates/station_days/YYYY-MM.json`

Worker 每月 1 日彙整上月日檔，根欄位為 `month`、`stationDays`，每列含 `station`、`date`、`pm25`、`o3`、`o3Max8h`、`no2`、`aqi`、`aqiLegacy`。月結排除標記缺值及非正值。網站不直接讀取。匯入腳本用 `--live` 只併入官方歷年檔末日之後的紀錄，再重算任期及年度統計。

`summarizeStationDay()` 逐項要求每天至少 16 小時有效。O3、CO 的 8 小時移動平均限當日，視窗內至少 6 小時有效。日 AQI 取有效副指標最大值再四捨五入，`aqiLegacy` 採 2024 年以前的分段，僅供核對。

### 2.5 `public/data/factors/sources_and_plants.json`

測站與電廠主檔記錄座標和屬性。電廠缺當時負載時採 `defaultLoadPct`。`tedsShares` 是縣市點源、線源、面源的年度比例，合計 100%，不得當成單一時段的污染來源占比。

```json
{
  "stations": [{"id": "zhongshan", "name": "中山", "county": "臺北市", "type": "general", "lon": 121.5265, "lat": 25.0624}],
  "powerPlants": [
    {
      "id": "taichung",
      "name": "台中電廠",
      "shortName": "台中",
      "county": "臺中市",
      "fuel": "燃煤",
      "capacityMW": 5500,
      "defaultLoadPct": 68,
      "lon": 120.4819,
      "lat": 24.2127
    }
  ],
  "tedsShares": {"高雄市": {"point": 47, "line": 31, "area": 22}}
}
```

### 2.6 `public/data/events/advocacy_events.json`（Step 5 環團空污與護樹事件，Schema v2.0）

原始收錄筆數為 `events` 長度。畫面筆數只計格式正確且有可用連結的事件。涵蓋縣市依 `county` 排除重複值。`groups` 可能包含別名或未具名團體，不能直接換算組織數。回補程式的 `NGO_MATCH_RULES` 只供比對。編年史對照事件當月的縣市空品，缺值不以其他月份代替。

```json
{
  "schemaVersion": "2.0",
  "dataMode": "curated_verified_search",
  "lastReviewed": "2026-12-25",
  "events": [
    {
      "id": "evt-2017-1217-taichung-kaohsiung",
      "date": "2017-12-17",
      "county": "高雄市",
      "title": "1217 南部反空污大遊行，要求國營事業帶頭減污",
      "eventType": "protest",
      "groups": ["南部反空污大聯盟"],
      "targets": ["central_gov", "facility"],
      "isPreElection": false,
      "summary": "近 3,000 人參加；團體指中油、中鋼、台電是南部主要污染源，反對政府把空污歸因於境外。",
      "sourceName": "環境資訊中心",
      "sourceUrl": "https://e-info.org.tw/node/200103",
      "linkVerified": true,
      "verifyKeywords": ["反空污", "遊行"]
    }
  ]
}
```

- **必須查核原文與標題**。`linkVerified` 必填。候選直連須先另行實測 HTTP 200，且網頁 `<title>` 至少符合一個關鍵詞，才能在暫存資料標為 `true`。提交前必須再通過 `npm run verify:links`。未查證一律填 `false`，使用 `buildMediaSearchUrl()` 限定環境資訊中心、公視新聞、苦勞網及中央社檢索。**嚴禁填入未實測的推測網址**。
- `verifyKeywords?: string[]` 選填，建議提供。未填或陣列為空時，驗證程式用內建關鍵詞。媒體檢索取前三個關鍵詞，沒有時取事件標題前 18 字。
- `linkDead?: boolean` 為真時優先使用 `archiveUrl?: string` 的 Wayback Machine 備份（`https://web.archive.org/web/<4–14 位數字>/<原始網址>`，其他備份網站無效），沒有備份就隱藏。查核程式略過已標失效的原文，由每週流程複查。

### 2.7 `public/data/factors/power_plant_history.json`（Step 6 火力電廠減煤與煤質改善）

內建 2014–2026 年資料整份為 `seed`，供年度用煤曲線與偵探面板對照。各電廠 2026 年另標 `isEstimate: true`（推估）。`PowerPlantHistoryFile` 含 `dataNotice`、來源清單及電廠紀錄，以下節錄臺中電廠。

```json
{
  "schemaVersion": "1.0.0",
  "dataMode": "seed",
  "sources": [
    {"name": "台灣電力公司環境保護資訊揭露年報與減煤實績", "url": "https://www.taipower.com.tw/"},
    {"name": "中華民國環境部固定污染源與空品監測公開資料", "url": "https://data.moenv.gov.tw/"}
  ],
  "plants": [
    {
      "id": "taichung",
      "name": "台中電廠",
      "shortName": "台中",
      "county": "臺中市",
      "affectedCounties": ["臺中市", "彰化縣", "南投縣"],
      "fuelSummary": "燃煤主機（逐步以燃氣新機組銜接）",
      "capacityMW": 5500,
      "years": [
        {"year": 2025, "annualCoalMt": 1138, "annualEmissionKt": 9.5},
        {"year": 2026, "annualCoalMt": 1045, "annualEmissionKt": 8.4, "isEstimate": true}
      ],
      "milestones": [
        {
          "year": 2017,
          "category": "coal_quality",
          "title": "加嚴低硫低灰燃煤採購規範",
          "detail": "逐步調降入廠燃煤含硫量與灰分上限，搭配空污季降載調度降低粒狀物與硫氧化物生成。"
        }
      ]
    }
  ]
}
```

- `plants[]`（`PowerPlantHistoryRecord`）以 `affectedCounties` 列對照縣市，`fuelSummary` 說明燃料。`years[]`（`PowerPlantAnnualRecord`）的 `annualCoalMt` 單位為萬公噸，`annualEmissionKt` 為千公噸，兩者均可為 `null`。`isEstimate` 選填。
- 里程碑 `category` 限 `coal_cut`（減煤降載）、`coal_quality`（煤質改善）、`equipment`（環保設備）、`gas_shift`（以氣代煤）。

### 2.8 `public/data/power/`（Step 7 VOL. 02《島嶼電流》電力與轉型資料）

內建快照、日檔和歷年結構檔都是 `seed`。Worker 另寫入遠端快照及日檔。即時資料也可能含推估值。

1. **`live.json`** 記錄 `lastUpdated`、`fetchedAt`、`sourceUpdatedAt`、發電總量 `totalGenerationMW`、總負載 `totalLoadMW`、備轉容量率 `reserveMarginPct` 與來源 `reserveMarginSource`、本站燈號 `reserveStatus`、抽蓄狀態 `pumpedMode`、能源別 `energyMix` 與設施 `facilities`。
   - 備轉容量率由高到低判定，≥ 10% 為 `green`，≥ 6% 為 `yellow`，≥ 3% 為 `orange`，其餘為 `red`。
   - 總負載缺值或不大於 0 時，以發電量減抽蓄與儲能充電功率估算，最低為 0。缺備轉容量率且裝置容量 > 負載 > 0 時，用 `clamp((裝置容量 × 0.82 − 負載) / 負載 × 100, 5.5, 28)`，四捨五入至小數一位。若不符合推估條件，數值填 10.5%，不得顯示。
   - `reserveMarginSource` 為選填：`forecast_peak`（台電今日預估尖峰）、`current`（台電即時值）、`estimated`（本站推估）、`unavailable`（無法推估）。舊資料沒有此欄位。只有台電公布的數值才顯示燈號。
   - 部分設施按能源別總出力乘區域權重推估。
   - 能源別為 `gas`、`coal`、`solar`、`wind`、`hydro_pumped`、`cogen`、`storage`、`nuclear`。設施列出位置、狀態、容量、出力、負載率與選填的 `airLinkCounty`。
2. **`daily/YYYY-MM-DD.json`** 的 `hours` 按排程的臺北小時（`00`–`23`）合併，同小時覆寫，每日最多 24 筆。每筆含負載、備轉容量率與來源、各能源出力與 `pumpedMode`（`charging`、`discharging`、`standby`）。淨負載為 `max(0, totalLoadMW − solarMW − windMW)`。日檔讀取失敗或沒有時段時，`fetchPowerDaily()` 回傳 `null`。快照為即時資料時，畫面只用快照組成一個時段。快照也是示範時才用 2026-12-01 示範日。
   - 選填擴充欄位（舊日檔無此欄位）：`totalInstalledMW`（當小時全臺發電裝置容量 MW，已排除抽蓄／儲能負載列）與 `plants`（16 座台電直讀實測電廠當小時之 `{ capMW, unratedUnits?, byFuel }`；`oil` 僅在單廠 `plants` 與電廠層月彙整獨立拆分，全臺 8 大能源別仍併入 `cogen`；未公告容量機組不以出力充當 `capMW`，改以 `unratedUnits` 標示；台電未揭露之機組視為缺測，不出現在 `plants`）。
3. **`aggregates/daily/YYYY-MM.json`**（電力月彙整檔，Worker 每小時更新當日、每月 1 日封存上月）：`days[YYYY-MM-DD][entityId]` 記錄全臺總計（`__all__`）與各直讀電廠之 `capacityMW`、`validHours`、`maxHourlyMW`、`zeroOutputHours`、`sumMWhByFuel`、`avgMWByFuel`。`validHours` 與 `zeroOutputHours` 嚴格排除缺測小時。
4. **`index.json`**（電力歷史分層索引）：記錄 `firstDate`、`lastDate`、近期 90 天 `recentDates`、可用 `months`、雙時間戳記（`fetchedAt`、`sourceUpdatedAt`）與 16 座直讀電廠清單 `plants[]`（含 `fuels` 與 `firstMeasuredDate`）。
   - 前端讀取契約（`lib/dataset.ts`）：`fetchPowerHistoryIndexWithStatus()`、`fetchPowerMonthlyAggregateResult()`、`fetchPowerDailyValidatedResult()` 皆嚴格檢查 `schemaVersion`、`dataMode`（嚴禁 `live`/`seed` 混源）、日期／月份格式與日檔小時唯一性。快取鍵綁定 `baseUrl`、`expectedDataMode`、`indexRevision` 與日期／月份；404 回傳 `not_found`，網路與驗證錯誤回傳 `error` 供畫面提供重試，且不將失敗或當月／最新日長期快取。
5. **`history_mix.json`** 含 2014–2026 年 `years`（發電占比、`carbonFactorKgPerKwh`、再生能源總裝置容量 `totalRenewableMW`）、縣市基準與機組商轉、除役事件 `unitEvents`。內建 2026 年為累計推估（`isPartialYear: true`）。
   - 2015–2025 年縣市裝置容量（MW）由 `countyRenewables2014`、`countyRenewables2026` 內插。以 R 表示各年全臺 `totalRenewableMW`，進度 `t = clamp((R當年 − R2014) / max(1, R2026 − R2014), 0, 1)`。太陽能、水力用 t，風力用 t 的 1.35 次方。各項取 `round(起值 + (終值 − 起值) × 進度)` 再加總。
   - `scripts/import-power-history.mjs` 缺縣市或事件資料時可沿用基準檔。即使輸出標為 `live`，也可能含示範值。

## 3. 公開透明的民眾體感與科學換算公式（`lib/healthMetrics.ts`）

### 3.1 加拿大官方健康風險指標（AQHI, Air Quality Health Index）

本站以 O3、NO2（ppb）與 PM2.5（µg/m³）換算。各項濃度若為負值，先以 0 代入。

`AQHI_raw = (1000 / 10.4) × [(exp(0.000537 × O3) − 1) + (exp(0.000871 × NO2) − 1) + (exp(0.000487 × PM2.5) − 1)]`

`AQHI = round(AQHI_raw, 1)`。畫面顯示一位小數，不設最低 1 或最高 10 的限制。低於 3.5 為低風險，3.5 至未滿 6.5 為中風險，6.5 至未滿 9.5 為高風險，9.5 以上為極高風險。

### 3.2 好空氣分數（0–100 分，越高越清新）

代入已四捨五入至小數一位的 AQHI，計算 `Score = clamp(round(108 − AQHI × 8.2), 0, 100)`。

| 分數 | 90–100 | 70–89 | 60–69 | 0–59 |
| :--- | :--- | :--- | :--- | :--- |
| 文字等級 | 森林清新 | 舒適宜人 | 尚可留意 | 空污警戒 |

| 分數 | 90–100 | 70–89 | 60–69 | 45–59 | 30–44 | 0–29 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 地圖填色索引 | 0 | 1 | 2 | 3 | 4 | 5 |

### 3.3 Berkeley Earth 等效吸菸支數（科普風險溝通）

本站採 Berkeley Earth 的群體風險比喻。PM2.5 濃度以 µg/m³ 計，負值以 0 計。

- 生活手札以目前濃度持續 24 小時估算，`cigsPerDay = round(PM2.5 / 22, 1)`。
- 歷年趨勢以年均濃度換算每日支數，`round(PM2.5 年均值 / 22, 2)`。
- 任期比較換算每年支數，`annualCigs = round(PM2.5 平均值 / 22 × 365)`。

此估算僅供科普，不能用於個人醫療診斷，也不代表空污與主動吸菸有相同成分或致病機制。

### 3.4 四大生活行動紅綠燈判定規則

以下為程式的燈號判定。先判綠燈，其餘再判黃燈，兩者皆不符合即為紅燈。O3 單位為 ppb，PM2.5、PM10 為 µg/m³。

| 生活行動 | 綠燈 | 黃燈 |
| :--- | :--- | :--- |
| 戶外慢跑 | AQHI ≤ 4 且 O3 ≤ 65 | AQHI ≤ 6.5 且 O3 ≤ 85 |
| 開窗通風 | PM2.5 ≤ 20 且 AQHI ≤ 4.5 | PM2.5 ≤ 35 且 AQHI ≤ 6.5 |
| 孩童與過敏族 | AQHI ≤ 3.5 | AQHI ≤ 5.5 |
| 戶外曬衣 | PM2.5 ≤ 25 且 PM10 ≤ 65 | PM2.5 ≤ 45 且 PM10 ≤ 110 |

## 4. 官方資料來源清冊

政府開放資料依「政府資料開放授權條款-第 1 版（OGDL 1.0）」標明出處。本站每小時第 15 分同步空品與電力，來源發布時間另見 `sourceUpdatedAt`。

1. 環境部環境資料開放平臺 `aqx_p_432` 提供 AQI、六項污染物濃度及風向風速。預報、沙塵、煙道與燃燒塔來源見[空品成因規格 §2](air-attribution-and-cems.md)。
2. 環境部空氣品質監測網歷年資料供任期與年度統計使用。年度涵蓋 2008–2025 年，任期自 2014-12-25 起，目前統計至 2025-12-31。
3. 環境部空氣污染物排放清冊（TEDS 13.0）供縣市年度排放結構對照。
4. 台電各機組發電量（`d006001/001.json`）與今日電力資訊（`d006020/001.json`）供電廠負載、發電結構及備轉容量率計算。
5. 經濟部能源署能源統計年報、電力排碳係數公告與台電公開統計為歷年電力轉檔來源。內建示範資料與推估方式見 §2.7、§2.8。
