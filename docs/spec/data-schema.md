# 靜態 JSON 資料結構規格與健康換算公式

> **維護原則**：本平台所有前端視覺化皆讀取靜態預聚合 JSON，不需仰賴即時資料庫查詢即可秒開互動；所有科學換算皆封裝於獨立純函式模組 `lib/healthMetrics.ts` 與 `lib/analytics.ts` 並附單元測試驗證。

---

## 1. 靜態資料目錄結構（`public/data/`）

```text
public/data/
├── index.json                        # 全站索引、資料模式、有效日期時段、書籤與任期定義
├── daily/
│   └── YYYY-MM-DD.json               # 單日逐時 22 縣市與測站空品、風場與電廠運轉率快照
├── aggregates/
│   ├── terms_monthly.json            # 2014–2026 跨三屆任期月報、季節與全國／空品區基準
│   └── yearly_trends.json            # 2008–2026（支援動態往前擴充至 2006／1993）22 縣市與全臺平均年度趨勢
├── factors/
│   ├── sources_and_plants.json       # 50 座測站座標屬性、7 座火力電廠與 22 縣市 TEDS 13.0 比例
│   └── power_plant_history.json      # Step 6：5 座主要火力電廠 2014–2026 用煤量、排放量與減煤／煤質里程碑
├── events/                           # 臺灣各縣市環團空污發聲與抗議事件時間軸
│   └── advocacy_events.json          # 經事實查核並附原始新聞網址之倡議事件清單
└── power/                            # Step 7：VOL. 02《島嶼電流》全臺電力結構與轉型資料
    ├── live.json                     # 即時總發電量、備轉容量燈號、8 大能源別占比與 21 座代表設施
    ├── daily/
    │   └── YYYY-MM-DD.json           # 單日 24 小時（00–23）逐時發電結構與日夜鴨子曲線
    └── history_mix.json              # 2014–2026 歷年發電配比、電力排碳係數、22 縣市綠電與機組編年史
```

> **正規化規則**：所有縣市名稱一律以「**臺**」字開頭正規化（臺北市、臺中市、臺南市、臺東縣），不得混用「台」字造成索引對不上的問題。

---

## 2. 各類 JSON 檔案結構規格

### 2.1 `public/data/index.json`

控制全站有效時段防呆、精選事件書籤、首長任期清單，以及目前運行模式標示（`seed` 示範資料模式或 `live` 即時同步模式）。

```json
{
  "dataMode": "seed",
  "lastUpdated": "2026-11-30T21:00:00+08:00",
  "availableDates": {
    "2025-12-10": ["00", "03", "06", "09", "12", "15", "18", "21"],
    "2026-07-18": ["06", "08", "10", "12", "14", "16", "18", "20"],
    "2026-11-30": ["00", "02", "06", "07", "08", "09", "10", "12", "15", "17", "18", "19", "21"]
  },
  "bookmarks": [
    {
      "id": "monsoon-2025",
      "title": "東北季風境外移入前後",
      "subtitle": "2025/12/10 06時 ➔ 18時 · 強東北風南下與背風累積",
      "timeA": "2025-12-10_06",
      "timeB": "2025-12-10_18",
      "recommendedMetric": "pm25",
      "recommendedMode": "split"
    }
  ],
  "mayorTerms": [
    { "termId": "2014-2018", "label": "2014–2018 任期", "start": "2014-12-25", "end": "2018-12-24" },
    { "termId": "2018-2022", "label": "2018–2022 任期", "start": "2018-12-25", "end": "2022-12-24" },
    { "termId": "2022-2026", "label": "2022–2026 任期", "start": "2022-12-25", "end": "2026-12-24" }
  ]
}
```

### 2.2 `public/data/daily/YYYY-MM-DD.json`

收納單日各有效小時的全臺 22 縣市平均數值、代表測站即時數值與該小時火力電廠運轉負載覆寫值。

```json
{
  "date": "2025-12-10",
  "scenarioTitle": "東北季風境外移入前後",
  "scenarioNote": "強勁東北季風自北部與外島南下，西半部背風側逐步累積細懸浮微粒。",
  "hours": {
    "18": {
      "counties": {
        "臺北市": {
          "aqi": 108,
          "pm25": 46.2,
          "pm10": 81,
          "o3": 38,
          "no2": 29.5,
          "so2": 3.2,
          "co": 0.62,
          "wd": 45,
          "ws": 6.3
        }
      },
      "stations": {
        "中山": { "aqi": 112, "pm25": 48.1, "pm10": 84, "o3": 36, "no2": 32.1, "so2": 3.4, "co": 0.68, "wd": 45, "ws": 6.0 }
      },
      "plantLoads": {
        "linkou": 89,
        "datan": 91,
        "taichung": 56
      }
    }
  }
}
```

- **風向 `wd` 定義**：氣象學來風方向角度（`0`＝北風、`45`＝東北風、`90`＝東風、`180`＝南風、`270`＝西風）；繪製地圖流線時會加 180 度轉為順風去向。縣市風向為轄內測站的向量平均，規則見 `air-attribution-and-cems.md` §2.1。
- **缺值清單 `missing`（選填）**：上游缺值的測項鍵名陣列（例：`["wd", "ws"]`）。這些測項的數值仍為 `0`，僅為相容既有前端，不得當成實測值。
- **無效值過濾規則**：原始監測資料中若出現 `-999`、`ND`、`x`、空白、負值或設備維護標記，一律於資料前處理階段剔除，不得混入縣市平均計算；若單一測站缺值則改以同縣市有效測站均值補齊。

### 2.3 `public/data/aggregates/terms_monthly.json`

支撐分頁三「首長任期對決」的 22 縣市跨三屆統計，同時提供 `pm25`、`aqi`、`o3`、`no2` 與 1–12 月季節曲線，讓「民眾體感視角（好空氣分數與年累積等效吸菸支數）」與「專業統計視角」皆能精準計算。進行中的 `2026-2030` 任期不寫入本檔，由 `lib/currentTerm.ts` 依日期索引計算累積進度。

```json
{
  "generatedFrom": "seed-historical-model",
  "referenceStart": "2014-12-25",
  "termsMeta": [
    { "termId": "2014-2018", "label": "2014–2018 執政任期", "shortLabel": "2014–2018", "start": "2014-12-25", "end": "2018-12-24" }
  ],
  "nationalBaseline": {
    "2018-2022": {
      "pm25Avg": 15.8,
      "pm25WinterAvg": 19.6,
      "aqiAvg": 58,
      "aqiWinterAvg": 69,
      "o3Avg": 31.4,
      "o3WinterAvg": 27.8,
      "no2Avg": 13.2,
      "no2WinterAvg": 15.8,
      "aqiOver100Days": 120,
      "aqiOver150Days": 14,
      "aqiOver100WinterDays": 96,
      "aqiOver150WinterDays": 12,
      "monthlyPm25": [21.5, 20.1, 19.2, 16.4, 13.8, 10.6, 9.8, 10.2, 12.6, 15.8, 18.7, 20.9],
      "monthlyAqi": [72, 68, 66, 58, 52, 42, 39, 41, 49, 58, 65, 71],
      "monthlyO3": [25.0, 27.2, 32.5, 36.1, 35.4, 30.8, 31.2, 32.0, 34.6, 35.8, 30.1, 26.2],
      "monthlyNo2": [17.1, 16.4, 15.2, 13.4, 11.8, 10.2, 9.8, 10.4, 11.9, 13.5, 15.4, 16.8]
    }
  },
  "zoneBaselines": { "kaoping": { "...": "同 TermBaselineMetrics 結構" } },
  "counties": {
    "高雄市": {
      "zone": "kaoping",
      "terms": {
        "2018-2022": {
          "mayor": "韓國瑜／楊明州（代理）／陳其邁（補選）",
          "start": "2018-12-25",
          "end": "2022-12-24",
          "...": "同 TermBaselineMetrics 欄位"
        }
      },
      "subPeriods": [
        {
          "id": "khh-2018-han",
          "parentTermId": "2018-2022",
          "label": "2018–2020 韓國瑜任內",
          "mayor": "韓國瑜",
          "start": "2018-12-25",
          "end": "2020-06-12",
          "durationMonths": 18,
          "note": "含中途罷免與補選前之子區間年化統計"
        }
      ]
    }
  }
}
```

### 2.4 `public/data/aggregates/yearly_trends.json`（Step 5.5 歷年年度趨勢）

支撐分頁三「歷年年度趨勢」複合式長條折線圖，採**資料驅動動態年份軸**設計（前端不寫死年份，未來可無縫往前擴充至 2006 或 1993 年）。所有數值欄位皆容許 `null`（例如 2006 年以前尚未建置 $\text{PM}_{2.5}$ 自動監測站之年度），前端會自動斷開趨勢折線且絕不出現 `NaN`。

```json
{
  "schemaVersion": "1.0",
  "dataMode": "seed",
  "dataNotice": "目前為 2008–2026 擬真示範資料，正式上線將對接環境部歷年空氣品質監測站年報統計；資料結構支援往前擴充至 2006／1993 年並相容 PM2.5 缺值（null）。",
  "generatedFrom": "MOENV Multi-Year 22-County Annual Trends Schema (Step 5.5)",
  "defaultRangeStart": 2014,
  "national": [
    { "year": 2008, "pm25Avg": 28.2, "o3Avg": 42.2, "no2Avg": 15.9, "aqiOver100Days": 99 },
    { "year": 2026, "pm25Avg": 12.1, "o3Avg": 48.0, "no2Avg": 10.6, "aqiOver100Days": 11, "isPartialYear": true }
  ],
  "counties": {
    "高雄市": {
      "zone": "kaoping",
      "years": [
        { "year": 2008, "pm25Avg": 39.2, "o3Avg": 47.4, "no2Avg": 20.4, "aqiOver100Days": 168 },
        { "year": 2026, "pm25Avg": 15.5, "o3Avg": 53.7, "no2Avg": 13.7, "aqiOver100Days": 31, "isPartialYear": true }
      ]
    }
  }
}
```

- **缺值相容規則**：若某年度 `pm25Avg: null`，該年於 PM2.5、好空氣年均分數與等效吸菸支數指標皆安全回傳 `null` 並於介面提示「該年尚未建置 PM2.5 監測」。
- **未滿整年標註**：最新未滿全年之統計年度須標記 `"isPartialYear": true`，前端自動顯示「累計至今」徽章。

### 2.5 `public/data/factors/sources_and_plants.json`

收納 50 座代表測站（含一般、交通、工業、背景屬性）、7 座主要火力發電廠（林口、大潭、通霄、台中、麥寮、興達、大林）及 22 縣市 TEDS 13.0 點／線／面源排放比例（三者總和恆為 100%）。

```json
{
  "stations": [
    { "id": "st-zhongshan", "name": "中山", "county": "臺北市", "type": "general", "lon": 121.5265, "lat": 25.0624 }
  ],
  "powerPlants": [
    { "id": "taichung", "name": "台中火力發電廠", "shortName": "台中", "county": "臺中市", "fuel": "燃煤", "capacityMW": 5500, "defaultLoadPct": 58, "lon": 120.481, "lat": 24.212 }
  ],
  "tedsShares": {
    "高雄市": { "point": 52, "line": 24, "area": 24 }
  }
}
```

### 2.6 `public/data/events/advocacy_events.json`（Step 5 環團空污與護樹事件，Schema v2.0）

供 `/air` 分頁三「環團發聲與空品編年史」使用（目前已收錄 2015–2026 年跨 12 縣市、52 筆真實事件與 22 個指標環團／護樹團體）。為徹底杜絕模型憑空推估文章編號造成錯誤導向，**強制採用雙層查證欄位 `linkVerified` 與 `verifyKeywords`**：

```json
{
  "schemaVersion": "2.0",
  "dataMode": "curated_verified_search",
  "dataNotice": "本編年史收錄 2015–2026 年全臺 12 縣市、52 筆民間環保與護樹團體公開倡議事件，採雙層查證機制...",
  "lastReviewed": "2026-12-01",
  "events": [
    {
      "id": "evt-2017-1217-taichung-kaohsiung",
      "date": "2017-12-17",
      "county": "高雄市",
      "title": "1217 南部反空污大遊行高雄場要求興達燃煤除役",
      "eventType": "protest",
      "groups": ["南部反空污大聯盟", "地球公民基金會", "要健康婆婆媽媽團", "台灣健康空氣行動聯盟"],
      "targets": ["central_gov", "local_gov", "facility"],
      "isPreElection": false,
      "summary": "高雄同步舉辦 1217 南部反空污大遊行，提出興達燃煤電廠除役期程、中鋼煤礦砂室內堆置與國營企業排放減量等具體訴求。",
      "sourceName": "公視新聞／中央社檢索",
      "sourceUrl": "https://www.google.com/search?q=(site%3Ae-info.org.tw%20OR%20site%3Anews.pts.org.tw%20OR%20site%3Acoolloud.org.tw%20OR%20site%3Acna.com.tw)%202017%20%E9%AB%98%E9%9B%84%E5%B8%82%201217%20%E5%8D%97%E9%83%A8%E5%8F%8D%E7%A9%BA%E6%B1%A1%20%E8%88%88%E9%81%94",
      "linkVerified": false,
      "verifyKeywords": ["1217", "南部反空污", "興達"]
    }
  ]
}
```

- **`linkVerified: boolean`（必填）**：
  - `true`：僅限已經實際查核且通過 `npm run verify:links`（HTTP `200` ＋ `<title>` 包含至少一個 `verifyKeywords`）之單篇公開新聞直連網址。
  - `false`：採精準媒體站內檢索連結（鎖定 `e-info.org.tw`、`news.pts.org.tw`、`coolloud.org.tw`、`cna.com.tw`），**嚴禁填入未實測的 `/node/<id>` 或 `/article/<id>` 推測網址**。
- **`verifyKeywords?: string[]`（選填，建議必填）**：供 `scripts/verify-advocacy-links.mjs` 驗證新聞網頁標題相關性，亦供前端 `buildMediaSearchUrl()` 組合精準檢索詞。

### 2.7 `public/data/factors/power_plant_history.json`（Step 6 火力電廠減煤與煤質改善）

支撐 `/air` 分頁三「歷年年度趨勢」之電廠用煤量次 Y 軸疊加，以及分頁二「污染成因偵探」之鄰近火力電廠減煤與煤質改善手札卡：

```json
{
  "schemaVersion": "1.0",
  "dataMode": "seed",
  "sourceAttribution": "依據台灣電力公司歷年環境保護報告書與環境部固定污染源公開資訊整理之對照基準",
  "dataNotice": "各電廠年度用煤量單位為「萬公噸」、推估空污排放總量為「千公噸」，僅供與縣市空品歷年趨勢客觀並置參考。",
  "plants": [
    {
      "id": "taichung",
      "name": "台中火力發電廠",
      "shortName": "台中電廠",
      "county": "臺中市",
      "fuel": "燃煤（新建燃氣機組接棒中）",
      "capacityMW": 5500,
      "lon": 120.481,
      "lat": 24.212,
      "summary": "2014 年高點約 1,839 萬公噸逐步降至近年約 1,180–1,220 萬公噸，同步導入空污防制設備升級、低硫低灰環保煤與燃氣複循環新機組工程。",
      "records": [
        { "year": 2014, "annualCoalMt": 1839, "annualEmissionKt": 38.9 },
        { "year": 2025, "annualCoalMt": 1190, "annualEmissionKt": 11.1 }
      ],
      "milestones": [
        {
          "year": 2017,
          "category": "coal_cut",
          "title": "生煤使用許可首度大幅核減",
          "detail": "臺中市政府核減全廠生煤許可上限，啟動秋冬空品不良季擴大降載調度機制。"
        }
      ]
    }
  ]
}
```

- **里程碑分類（`category`）**：固定為 `coal_cut`（減煤降載）、`coal_quality`（煤質改善）、`equipment`（環保設備）、`gas_shift`（以氣代煤）四類。
- **缺值相容**：`annualCoalMt` 與 `annualEmissionKt` 均允許 `null`，若未來年度軸往前延伸早於電廠統計起點，次 Y 軸折線會自動斷點不報錯。

### 2.8 `public/data/power/`（Step 7 VOL. 02《島嶼電流》電力與轉型資料）

1. **`public/data/power/live.json`**：提供全臺即時發電總量（`totalGenerationMW`）、總負載（`totalLoadMW`）、備轉容量率（`reserveMarginPct`）、燈號（`green`／`yellow`／`orange`／`red`）、8 大能源別陣列（`gas`、`coal`、`solar`、`wind`、`hydro_pumped`、`cogen`、`storage`、`nuclear`），以及 21 座代表電力設施（含經緯度、`county`、`status`、`capacityMW`、`currentMW`、`loadPct` 與選配 `airLinkCounty`）。
2. **`public/data/power/daily/YYYY-MM-DD.json`**：收納單日 24 筆逐時紀錄（`hour`: `"00"`..`"23"`），每筆涵蓋 `totalLoadMW`、`reserveMarginPct`、8 類能源 MW 與抽蓄水力狀態（`pumpedMode`: `"charging" | "discharging" | "standby"`），供前端計算淨負載（`totalLoadMW - solarMW - windMW`）並繪製臺灣日夜鴨子曲線。
3. **`public/data/power/history_mix.json`**：收納 2014–2026 年全臺發電結構占比（`nuclearPct`、`coalPct`、`gasPct`、`renewablePct`、`otherPct`）、電力排碳係數（`carbonFactorKgPerKwh`）、`countyRenewables2014` 與 `countyRenewables2026`（全臺 22 縣市「臺」字正規化之光電／風力／水力 MW），以及 16 筆 `unitEvents`（含 `eventType`: `"commission" | "decommission"`、`capacityDeltaMW` 與火力電廠專屬 `airCounty` 跨冊連結）。

---

## 3. 公開透明的民眾體感與科學換算公式（`lib/healthMetrics.ts`）

### 3.1 加拿大官方健康風險指標（AQHI, Air Quality Health Index）

不同於傳統 AQI 僅取單一最高副指標，AQHI 採用流行病學超額死亡風險模型，同時累加臭氧（$\text{O}_3$，單位 ppb）、二氧化氮（$\text{NO}_2$，單位 ppb）與細懸浮微粒（$\text{PM}_{2.5}$，單位 $\mu\text{g/m}^3$）之複合衝擊：

$$\text{AQHI}_{\text{raw}} = \frac{1000}{10.4} \times \left[ \left(e^{0.000537 \times \text{O}_3} - 1\right) + \left(e^{0.000871 \times \text{NO}_2} - 1\right) + \left(e^{0.000487 \times \text{PM}_{2.5}} - 1\right) \right]$$

- **顯示值**：$\text{AQHI} = \max(1.0,\ \text{round}(\text{AQHI}_{\text{raw}}, 1))$（保留一位小數；若超過 10.0 則標示為 `10+`）。
- **風險分級**：`1–3` 低風險、`4–6` 中風險、`7–9` 高風險、`10+` 極高風險。

### 3.2 好空氣分數（0–100 分，越高越清新）

將 AQHI 轉換為大眾直覺的百分制分數，以 **60 分為及格線**：

$$\text{Score} = \text{clamp}\left(\text{round}(108 - \text{AQHI}_{\text{raw}} \times 8.2),\ 0,\ 100\right)$$

| 分數區間 | 體感等級 | 地圖色彩語意 |
| :--- | :--- | :--- |
| **90–100 分** | 森林清新 | 深森林綠／清朗水彩綠 |
| **70–89 分** | 舒適宜人 | 鼠尾草暖綠 |
| **60–69 分** | 尚可留意 | 柔和暖黃 |
| **45–59 分** | 敏感警示 | 暖橘警告 |
| **25–44 分** | 空污警戒 | 赭紅警戒 |
| **0–24 分** | 嚴重危害 | 深紫紅危害 |

### 3.3 Berkeley Earth 等效吸菸支數（科普風險溝通）

依據 Berkeley Earth 研究之群體暴露等效係數（持續 24 小時暴露於 $22\ \mu\text{g/m}^3$ 之 $\text{PM}_{2.5}$ 大致相當於每日吸食 1 支香菸的長期健康風險）：

- **單日估算**：$\text{cigsPerDay} = \text{round}\left(\frac{\text{PM}_{2.5}}{22},\ 1\right)$
- **任期年累積估算（分頁三）**：$\text{annualCigs} = \text{round}\left(\frac{\text{PM}_{2.5,\text{avg}}}{22} \times 365\right)$

> **科普免責附註**：此換算屬流行病學群體統計之風險溝通比喻，並非個人醫療診斷，亦不代表吸入空污與主動吸菸具有完全相同之化學成分或致病機制。

### 3.4 四大生活行動紅綠燈判定規則

| 生活行動 | 綠燈（適合／推薦） | 黃燈（普通／斟酌） | 紅燈（不建議） |
| :--- | :--- | :--- | :--- |
| **戶外慢跑** | $\text{AQHI} \le 3$ 且 $\text{PM}_{2.5} \le 15$ 且 $\text{O}_3 \le 50$ | $\text{AQHI} \le 6$ 且 $\text{PM}_{2.5} \le 35$ 且 $\text{O}_3 \le 70$ | 超過黃燈門檻 |
| **開窗通風** | $\text{PM}_{2.5} \le 15$ 且 $\text{PM}_{10} \le 45$ | $\text{PM}_{2.5} \le 35$ 且 $\text{PM}_{10} \le 75$ | 超過黃燈門檻 |
| **孩童與過敏族** | $\text{AQHI} \le 3$ 且 $\text{PM}_{2.5} \le 15$ 且 $\text{NO}_2 \le 25$ | $\text{AQHI} \le 5$ 且 $\text{PM}_{2.5} \le 30$ | 超過黃燈門檻 |
| **戶外曬衣** | $\text{PM}_{2.5} \le 15$ 且 $\text{PM}_{10} \le 45$ | $\text{PM}_{2.5} \le 35$ 且 $\text{PM}_{10} \le 75$ | 超過黃燈門檻 |

---

## 4. 官方資料來源清冊

1. **環境部環境資料開放平臺 — 空氣品質指標即時監測（`aqx_p_432`）**：每小時更新，提供全臺 70 餘座監測站 7 項污染物與風向風速。
2. **環境部空氣品質監測網 — 歷年逐時與月報監測資料（2014–2026）**：支撐跨三屆任期統計、超標天數與全國／同空品區基準線。
3. **環境部空氣污染物排放清冊（TEDS 13.0）**：提供各縣市點源（電廠／工廠）、線源（汽機車／柴油車）、面源（餐飲／營建／揚塵）之排放結構比例。
4. **台灣電力公司 — 各機組即時發電量開放資料（`d006001/001.json`）與今日電力資訊**：免金鑰公開資料，每 10 分鐘更新，用於計算火力電廠運轉負載率、全臺發電結構與備轉容量燈號。
5. **經濟部能源署 — 能源統計年報與電力排碳係數公開統計**：支撐《島嶼電流》2014–2026 歷年發電結構演變、電力排碳係數（`kg CO₂e/kWh`）與各縣市再生能源裝置容量統計。
