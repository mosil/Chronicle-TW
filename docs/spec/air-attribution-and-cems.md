# 空品成因預報、CEMS 煙囪雙聚合與共用歸因引擎規格書

> **適用範圍**：VOL. 01《島嶼氣息》（`/air`）、VOL. 02《島嶼電流》（`/power`）與 Cloudflare Workers 排程（`workers/air-cron/`）
> **語言規範**：全文件與介面文案一律使用**臺灣正體中文慣用詞**（縣市名稱統一以「臺」字正規化）。
> **授權聲明**：原始碼採 MIT License；引用之環境部與台電開放資料均依「政府資料開放授權條款-第 1 版 (OGDL 1.0)」標明來源。
> **氣象歸因定案（RT-001，2026-12-25）**：Phase 1 採零新 API 優先修補區域歸因並串接前端；Phase 2 補中央氣象署 CWA 實測雨量／特報／濕度；Open-Meteo 混合層高度不進民眾畫面。

---

## 1. 科學誠實與架構設計原則

本模組旨在協助一般民眾與專業研究者理解「此刻某縣市空氣品質為何良好或偏高」，同時嚴格遵守以下科學透明邊界：

1. **禁止捏造單小時精確排放佔比**：單一時段空品濃度受綜觀氣象、邊界層高度、跨境傳輸與多源化學反應交互影響，**本系統絕不宣稱「此刻空污有 X% 來自特定電廠或工廠」**。
2. **三層證據嚴格分層**：
   - **第一層・即時大氣推手**：環境部官方空品預報（`AQF_P_01`）成因原文與沙塵預報（`SANDST_P_01`）。
   - **第二層・此刻即時觀測**：同縣市測站化學指紋（風速、交通／一般／工業測站差值、午後臭氧）、固定污染源連續自動監測（CEMS `AQX_P_187`）、廢氣燃燒塔（`AQX_P_493`）與台電鄰近火力機組即時負載率。
   - **第三層・TEDS 13.0 年度排放結構基準**：明確標示為「環境部歷年清冊之年度長期結構背景（點源／線源／面源）」，僅供理解在地排放底盤，不代表單一小時即時比例。
3. **零新增金鑰與故障隔離**：
   - 四支新增環境部 API 全數共用既有 Cloudflare Secret `MOENV_API_KEY`，不新增任何環境變數或外部金鑰。
   - 每支 API 均採獨立 `try / catch` 與 `AbortSignal.timeout(8000)` 逾時保護；任一附加資料集異常或逾時，**絕不影響既有 `aqx_p_432`（空品即時測站）與台電 `001.json`（全臺即時電力）之排程寫入**。
   - 若上游回傳空資料或全部失敗，排程安全略過寫入以保留 R2 既有有效檔案。

---

## 2. 環境部四支新資料集串接與欄位容錯正規化

所有端點皆透過 `https://data.moenv.gov.tw/api/v2/{dataset_id}?format=json&api_key=...` 擷取，並經由共用模組 `lib/moenv-normalizer.ts` 統一處理：

| 資料集代碼 | 資料內容 | 擷取上限與逾時 | 產出 R2 檔案 |
| :--- | :--- | :--- | :--- |
| `aqf_p_01` | 空氣品質預報（含 10 大空品區 4 日預報與成因原文） | `limit=1000`、`timeout=8000ms` | `data/air/forecast.json` |
| `sandst_p_01` | 沙塵預報與境外沙塵公告 | `limit=200`、`timeout=8000ms` | `data/air/forecast.json` |
| `aqx_p_187` | 固定污染源連續自動監測設施（CEMS）1 小時值 | `limit=1000`、安全分頁最多 5 頁（`offset=0..4000`）、單頁 `timeout=8000ms` | `data/air/cems-summary.json` |
| `aqx_p_493` | 廢氣燃燒塔 1 小時監測值 | `limit=1000`、`timeout=8000ms` | `data/air/cems-summary.json` |

### 2.1 欄位容錯正規化鐵則（`lib/moenv-normalizer.ts`）

1. **雙格式相容**：同時接受環境部 v2 直接回傳之頂層陣列 `[...]` 與包覆物件 `{ records: [...] }`。
2. **鍵名小寫正規化＋雙別名讀取**：每筆紀錄一律轉為小寫鍵後依優先順序讀取別名，防範官方欄位大小寫或底線異動：
   - 縣市／環保局：`epb` / `epb_county` / `county`（自動去除「環境保護局／環保局」尾綴並將「台」正規化為「臺」）
   - 實測值：`m_val` / `m_value` / `val`
   - 排放管道編號：`polno` / `pol_no` / `pipe_no`
   - 測項說明：`itemdesc` / `item_desc` / `item`
   - 狀態說明與代碼：`code2desc` / `code2_desc` / `statusdesc`、`code2` / `code_2`
   - 管制編號與公司簡稱：`cno` / `control_no`、`abbr` / `fac_name` / `company`
   - 法規標準與單位：`std` / `standard` / `std_val`、`unit` / `itemunit`
   - `AQF_P_01` 時段：`timeperiod` / `time_period`（相容 2026/11/10 新增之「全日／上午／下午」欄位與 4 日預報）
3. **強制臺北時區（`+08:00`）**：所有無時區時間字串皆經 `lib/freshness.ts` 之 `parseTaipeiTimeToIso()` 嚴格按 `UTC+8` 轉為標準 UTC ISO，並雙軌記錄 `fetchedAt`（Workers 抓取時間）與 `sourceUpdatedAt`（官方發布／觀測時間）。

---

## 3. R2 靜態預聚合 JSON Schema 與快取策略

### 3.1 `data/air/forecast.json`

- **Cache-Control**：`public, max-age=1800, stale-while-revalidate=120`
- **離線備援**：`public/data/air/forecast.json`（`dataMode: "seed"`）

```ts
export interface AirForecastDayEntry {
  area: MoenvAirAreaName;         // 10 大空品區之一（北部、竹苗、中部、雲嘉南、高屏、宜蘭、花東、馬祖、金門、澎湖）
  forecastDate: string;           // YYYY-MM-DD
  timePeriod: string;             // 全日 | 上午 | 下午（空值預設「全日」）
  aqi: number | null;
  majorPollutant: string;
  minorPollutant: string;
  minorPollutantAqi: number | null;
}

export interface SandstormNotice {
  active: boolean;                // 僅 PublishTime 在 48 小時內且內容有效時為 true
  publishTime: string | null;     // UTC ISO
  title: string;
  content: string;
  areas: string[];
}

export interface AirForecastFile {
  schemaVersion: string;          // "1.0"
  dataMode: 'seed' | 'live';
  fetchedAt: string;              // Workers 抓取時間（UTC ISO）
  sourceUpdatedAt: string | null; // AQF_P_01 / SANDST_P_01 最新官方發布時間（UTC ISO）
  content: string;                // 全臺當日空品成因官方原文
  driverTags: AtmosphericDriverTag[]; // 規則抽出的大氣推手標籤
  areas: Record<MoenvAirAreaName, AirForecastDayEntry[]>; // 10 大空品區今明最多 4 日預報（保留 timePeriod）
  sandstorm: SandstormNotice;
  sourceAttribution: string;
  // Phase 1 向下相容選填擴充欄位（RT-001 定案）
  synopticWind?: SynopticWindSummary;
  regions?: Partial<Record<MoenvAirAreaName, RegionAtmosphericAttribution>>;
}

export type SynopticWindType =
  | 'northeast_monsoon'
  | 'easterly'
  | 'southwesterly'
  | 'weak'
  | 'unclear';

export interface SynopticWindSummary {
  direction: number;              // 背景錨點測站向量平均風向（0–359°，正確處理 0°/360° 跨界）
  type: SynopticWindType;
  anchorStations: string[];       // 錨點測站名稱陣列（如富貴角、萬里、馬祖、澎湖、恆春）
}

export interface RegionAtmosphericAttribution {
  role: 'windward' | 'leeward' | 'crosswind' | 'offshore';
  pattern:
    | 'transboundary'
    | 'upwind_transport'
    | 'leeward_accumulation'
    | 'mixed'
    | 'dispersed'
    | 'unclear';
  primary?: 'transboundary' | 'upwind_transport' | 'leeward_accumulation' | 'dispersed';
  secondary?: 'transboundary' | 'upwind_transport' | 'leeward_accumulation' | null;
  signals: Array<'external' | 'transport' | 'leeward' | 'dispersed' | 'unclear'>;
  confidence: 'forecast' | 'observed' | 'both' | 'downgraded';
  check: 'match' | 'conflict' | 'insufficient';
  sourceText?: string;            // 綁定該空品區的預報原文句子
  validFrom?: string;             // ISO 8601，含 +08:00 時區
  validTo?: string;               // ISO 8601，含 +08:00 時區
  basis?: string[];               // 判讀依據清單
}
```

> **舊版相容規則**：舊版 `forecast.json` 若缺少 `synopticWind` 或 `regions` 選填欄位，前端與歸因引擎必須安全沿用現行降級顯示，不得拋錯或誤將全臺標籤套用至迎風面縣市。

### 3.2 `data/air/cems-summary.json`

- **Cache-Control**：`public, max-age=600, stale-while-revalidate=60`
- **目標體積**：`< 30 KB`（藉由在 Workers 端完成聚合，並限制每縣市／每電廠明細保留最高風險前幾筆）
- **離線備援**：`public/data/air/cems-summary.json`（`dataMode: "seed"`）

#### CEMS 有效小時與過濾規則
1. **最新有效小時鎖定**：掃描全部有效時間紀錄取得最大 `m_time`，僅保留距離最新時間 `< 60 分鐘` 內之同小時紀錄，剔除過期舊小時。
2. **過濾非運轉無效狀態**：剔除 `code2desc` 含「停爐、停機、歲修、校正、零點、全幅、故障、維修、保養、無效、斷線、停止運轉、暫停、檢測中」或非運轉代碼（`20/30/31/32/40/50/90/91/92/99`）之無效值。
3. **三級狀態判定**：
   - `exceeded`（超標）：`(std > 0 && value > std)` 或 `code2desc` 含「超標／超過標準／逾標」或 `code2 === '11'`。
   - `near_limit`（接近上限）：未超標但 `std > 0 && value / std >= 0.8`。
   - `normal`（正常運轉）：其餘有效運轉紀錄。

```ts
export interface CemsAnomalyItem {
  cno: string;
  abbr: string;
  county: string;
  polNo: string;
  itemDesc: string;
  value: number;
  std: number | null;
  unit: string;
  ratio: number | null;           // value / std（四捨五入至小數點後 2 位）
  status: 'near_limit' | 'exceeded';
  statusDesc: string;
  industry: 'power' | 'industry' | 'incinerator';
  plantId?: string;
}

export interface CountyCemsSummary {
  county: string;
  operatingStacks: {
    power: number;
    industry: number;
    incinerator: number;
    total: number;
  };
  exceededCount: number;
  exceededItems: CemsAnomalyItem[]; // 依超標倍率降冪，最多保留 8 筆
  nearLimitCount: number;
  nearLimitItems: CemsAnomalyItem[]; // 依接近比例降冪，最多保留 5 筆
  flareActiveCount: number;
  flareAbnormalCount: number;
  flareItems: FlareSummaryItem[];   // 僅保留啟用或異常燃燒塔，最多 4 筆
}

export interface PlantCemsPollutantPeak {
  maxValue: number;
  std: number | null;
  unit: string;
  ratio: number | null;
  polNo: string;
}

export interface PlantCemsSummary {
  plantId: string;                // 對齊專案主力電廠 ID（如 taichung、hsinta、linkou、datan、tongxiao、dalin、mailiao 等）
  powerFacilityId?: string;       // 對應 /power 設施 ID（如 coal-taichung、gas-hsinta）
  name: string;
  shortName: string;
  county: string;
  operatingStacks: number;
  status: 'normal' | 'near_limit' | 'exceeded';
  pollutants: {
    so2?: PlantCemsPollutantPeak;
    nox?: PlantCemsPollutantPeak;
    opacity?: PlantCemsPollutantPeak;
  };
  exceededCount: number;
  nearLimitCount: number;
  anomalies: CemsAnomalyItem[];   // 最多保留 6 筆
}

export interface CemsSummaryFile {
  schemaVersion: string;          // "1.0"
  dataMode: 'seed' | 'live';
  fetchedAt: string;
  sourceUpdatedAt: string | null;
  latestDataHour: string | null;  // 臺北時間 YYYY-MM-DD HH:00
  totalOperatingStacks: number;
  totalExceededCount: number;
  totalNearLimitCount: number;
  byCounty: Record<string, CountyCemsSummary>;
  byPlant: Record<string, PlantCemsSummary>;
  sourceAttribution: string;
  disclaimer: string;
}
```

---

## 4. 22 縣市對照與主力電廠 CEMS 橋接

1. **10 大空品區對照（`lib/air-area-map.ts`）**：
   - 北部（基隆市、臺北市、新北市、桃園市）、竹苗（新竹市、新竹縣、苗栗縣）、中部（臺中市、彰化縣、南投縣）、雲嘉南（雲林縣、嘉義市、嘉義縣、臺南市）、高屏（高雄市、屏東縣）、宜蘭（宜蘭縣）、花東（花蓮縣、臺東縣）、馬祖（連江縣）、金門（金門縣）、澎湖（澎湖縣）。
2. **電廠橋接表（`lib/power-plant-cems-map.ts`）**：
   - 集中維護台電與民營主力火力電廠之「縣市＋公司簡稱關鍵字＋管制編號前綴」對照規則，涵蓋台中、興達、林口、大潭、通霄、大林、協和、南部、麥寮、和平，以及主要民營燃氣電廠（長生／海湖、新桃、國光、嘉惠、森霸／豐德、星元、星能）。
   - 提供 `resolvePlantIdAlias()` 同時相容 `/air`（`taichung`）與 `/power`（`coal-taichung`）兩套電廠識別碼。
   - 煙囪產業分類採純函式 `classifyCemsIndustry()`，區分 `power`（發電業）、`incinerator`（焚化爐）與 `industry`（鋼鐵／石化／水泥／一般工業）。

---

## 5. 三層式空品成因歸因規則（`lib/air-attribution.ts`）

### 5.1 規則式大氣推手擷取
自 `AQF_P_01` `content` 與 `SANDST_P_01` 抽取六大推手：
- `transboundary_dust`：境外移入／沙塵（`sandstorm.active === true` 或內文命中境外移入／沙塵／霾害／冷氣團挾帶）
- `northeast_monsoon`：東北季風影響
- `leeward_stagnation`：偏東風背風側擴散差／高壓迴流弱風
- `photochemical_ozone`：午後光化臭氧生成
- `fog_inversion`：濃霧逆溫與輻射冷卻累積
- `river_dust`：河川揚塵

### 5.2 測站化學指紋判定
依同縣市測站群計算：
- **微風滯留訊號**：縣市測站（或縣市均值）平均風速 `< 2.0 m/s`。
- **交通測站主導訊號**：交通測站 `NO2` 高於一般測站 `>= 4 ppb`（或倍率 `>= 1.25`）、或交通站 `CO` 高於一般站 `>= 0.15 ppm`（或倍率 `>= 1.3`）、或通勤尖峰（`07–09`、`17–19` 時）`NO2 >= 22 ppb`／`CO >= 0.6 ppm`。
- **午後光化臭氧訊號**：指標污染物為 `O3`／臭氧，或午後（`11–18` 時）`O3 >= 55 ppb`，或全時段 `O3 >= 65 ppb`。
- **工業硫氧化物訊號**：工業測站 `SO2` 高於一般測站 `>= 1.5 ppb` 或縣市 `SO2 >= 4.5 ppb`。

### 5.3 輸出與低認知負荷呈現規範
- **優先推手徽章上限**：`badges` 嚴格限制最多 **3 個**，依即時風險與命中證據排序，避免資訊過載。
- **良好空品語氣保護**：當 `AQI <= 50` 時，白話結論採溫和表述（呈現大氣擴散良好），避免在空氣清新時誤導性強調污染源。
- **雙視圖同步輸出**：
  - `compactSummary`（固定 3 行精簡摘要）：供地圖小視窗第 3 頁直接呈現。
  - `layers`（完整三層物件）：供主頁詳細分析面板分層展開。

### 5.4 區域化天氣／氣流歸因規則（修正全臺共用 `driverTags` 盲點）

為避免全臺預報原文誤貼至迎風面縣市，Phase 1 將 `driverTags` 拆分為「全臺綜觀風型（`synopticWind`）」與「10 大空品區專屬歸因（`regions`）」兩層結構：

1. **預報原文逐句拆解與區域綁定**：
   - 依句號、分號逐句解析 `AQF_P_01` `content`，僅將標籤綁定至句中明確點名的空品區或地區名詞（如北部、竹苗、中部、雲嘉南、高屏、宜蘭、花東、離島）。
   - 必須辨識否定與減弱語意（例：「境外影響減弱」「擴散條件轉佳」），不得因出現關鍵字就誤判為偏高推手。
   - 未點名地區之句子僅留在「全臺概況」，禁止直接繼承套用至迎風面縣市。
2. **背景錨點測站職責邊界**：
   - 富貴角、萬里、馬祖、澎湖、恆春之風向向量平均（採三角函數 `sin`/`cos` 向量合成，正確處理 `0°/360°` 跨界，且缺值一律排除不得當 `0`）**僅用於判定全臺綜觀風型**。
   - 富貴角或金門單站濃度偏高，**禁止**直接推論高屏或中南部受境外影響。
3. **中南部／高屏三條獨立證據鏈**：
   - **境外移入（`transboundary`）**：該空品區 `AQF_P_01` 原文或 `SANDST_P_01` 明確涵蓋，**且**上游走廊（馬祖／金門 → 澎湖 → 西岸由北往南）出現先升、該區後升之實測遞延，才標記 `confidence: 'both'`（僅原文點名但缺實測遞延時，標 `confidence: 'forecast'`）。
   - **沿岸／繞山南下傳輸（`upwind_transport`）**：門戶背景站乾淨、偏北風確立，且前 6–12 小時中部／雲嘉南先升再延遲至高屏；標為「上風區／沿岸傳輸」，不誤稱境外；缺連續時序資料時不得硬判遞延。
   - **背風／本地累積（`leeward_accumulation`）**：門戶與上風區平穩、當地多站持續弱風且濃度偏高；**恆春強風不得代表高屏盆地通風良好**。
4. **時間錯位與矛盾自動降級**：
   - 嚴格區分「預報研判」與「此刻實測」。
   - 當預報超過 `validTo` 過期、缺少連續時序資料，或預報與此刻實測風速／濃度相互矛盾時，`check` 標為 `'conflict'` 或 `'insufficient'`、`confidence` 降級為 `'downgraded'`，停止輸出因果結論並改顯示「尚不明確／以實測為準」。

### 5.5 科學中立與民眾白話定案文案（依 RT-001 決策定案）

1. **入口用語**：面向民眾一律使用「**天氣／氣流**」，不使用「氣候」（避免混淆短期天氣變化與長期氣候變遷）。
2. **雙因子中立原則**：固定傳達「排放決定污染來源，天氣決定如何移動與擴散」，兩者同框不做二選一；說明「背風散不掉」時須同時交代累積的是平時的在地排放。
3. **秋冬複合情境呈現（`RT-001-Q1: A`）**：
   - 分頁一採**單句帶出時間序主次**（例：「今天主要是境外進來，高屏又散不掉。」）。
   - 當證據無法區分先後主次時，自動改採並列語氣（例：「兩件事疊在一起」），絕不硬選主因。
   - 視覺原因標籤上限 **≤ 2 枚**，且僅複述該句之主次。
4. **空氣良好定稿文案（`RT-001-Q2: A`）**：
   - `AQI ≤ 50` **且實測風速達標**：「**今天空氣不錯，風幫忙吹散了髒空氣，適合出門走走。**」
   - `AQI ≤ 50` **但當地靜風（風速未達標）**：中段改為「髒空氣沒有積在這裡」（或僅報實測數據），**禁止**套用「風幫忙吹散」。
   - 科普補充「排放並未消失」收進 `ExpandableNote`，維持親切不說教語氣。
5. **絕對表達紅線**：
   - 禁止捏造單小時貢獻百分比（例：「境外占 60%」）；禁止把 TEDS 年度結構當成當日貢獻率。
   - 禁用「元凶」「與電廠無關」「都是季風害的」「安全」與政治國名語彙（統一寫「境外傳輸」）。
   - 民眾端使用「空氣像被蓋住／散不掉」，避免拋出「逆溫」「混合層」等艱澀術語。
   - Phase 1 尚未串接實測雨量前，**禁止**輸出「降雨洗除」。

### 5.6 地圖與分頁前端呈現規格（依 `RT-001-Q3: A`，相容 5 世界觀與 `accessibility.md`）

1. **立體紙雕地圖（`components/WatercolorMap.tsx`）— 方案 C（預設極簡、點擊展開）**：
   - **預設狀態**：僅顯示「一句今日氣流＋一枚風向標記＋中央山脈背風側極淡罩色（透明度與對比低於空品色階、不另設圖例）」；不預設畫箭頭、禁止全螢幕動態粒子。
   - **點擊「看全臺氣流」展開**：僅於**海面**繪製 2–3 條靜態寬版氣流帶（不穿島、不動畫，5 大世界觀共用同一組 SVG 幾何，僅替換筆觸與材質），常駐圖例 **「大尺度氣流示意，非污染路徑」**。當綜觀風型為 `unclear` 時不繪製箭頭，按鈕提示改顯示「今日風向不明顯」。
   - **聚焦縣市防打架**：點擊單一縣市觸發動靜分離縮放時，宏觀氣流層自動淡出，保留既有縣市局部短風軌。
2. **分頁一《今日空氣手札》（`components/HomeAirJournal.tsx`）**：
   - 新增「今日天氣與空氣」單卡：包含 1 句白話結論、最多 2 枚原因標籤、「看全臺氣流」圖層開關與資料時間。
   - 6 類細節標籤、CEMS 煙囪摘要與 TEDS 年度清冊維持放在分頁二，避免文字牆與長者閱讀疲勞。
3. **分頁二《專業參數與成因偵探》（`components/PollutionSourceDetective.tsx`）**：
   - 依序展示三層證據：**大氣條件（明確標示「官方原文點名」或「風型推論」）→ 此刻即時觀測 → TEDS 13.0 年度結構**。
   - 環境部預報全文與年度細項收進 `ExpandableNote`，支援 `標準`／`大字`／`特大` 三段字級零破版換行。

### 5.7 分階段演進與 Phase 1 必測 6 項驗收邊界案例

| 階段 | 範圍與資料來源 | 關鍵邊界與限制 |
| :--- | :--- | :--- |
| **Phase 1** | 沿用既有環境部 `AQF_P_01`、`SANDST_P_01`、`AQX_P_432`（零新金鑰） | 完成 `synopticWind`／`regions` 區域歸因修正、6 個單元測試與前端串接 |
| **Phase 2** | 新增中央氣象署 CWA OpenData（實測雨量、濃霧／強風特報、相對濕度；氣壓暫緩） | 採 OGDL 1.0 官方授權；未接雨量前禁寫「降雨洗除」，高濕度不得等同逆溫 |
| **暫不採納** | Open-Meteo 混合層高度（`boundary_layer_height`） | 山區與海岸格點誤差大且易搶官方解釋權，僅限後台實驗比對，不上民眾畫面 |

**`lib/air-attribution.test.ts` Phase 1 必測 6 項防翻車邊界案例**：
1. **單站不可洗白南部**：富貴角偏高、澎湖／中段乾淨、高屏平穩或偏高 → 高屏**禁止**標為境外移入。
2. **繞山南下不漏判**：門戶背景站乾淨、偏北風下西岸由北而南遞延升高、高屏弱風 → 標「上風區傳輸＋背風累積」，不得漏掉傳輸或誤標境外。
3. **原文分區與否定／減弱詞防護**：原文寫「境外影響北部，中南部擴散不佳」或「境外影響減弱」→ 區域不得互相污染，減弱句不得誤判為境外。
4. **矛盾與過期自動降級**：預報寫境外但背景站與實測皆低，或預報超過 `validTo` → 降級為 `confidence: 'downgraded'`（「尚不明確」），停止自動結論。
5. **靜風與恆春強風禁套風吹散**：空品良好但當地靜風，或恆春強風但高屏盆地弱風 → **禁止**輸出「風幫忙吹散」。
6. **舊檔相容、缺值非零與跨 `0°/360°` 向量平均**：舊版 `forecast.json` 缺 `synopticWind`／`regions` 欄位、測站缺值（不得當 `0`）、風向跨越 `350°`/`10°`（向量平均須接近 `0°` 而非 `180°`）→ 均須安全通過。

---

## 6. CEMS 公開揭露免責說明規範

凡於 JSON 或介面呈現 CEMS 監測摘要時，皆須保留並顯示標準來源免責聲明：

> 「本監測摘要係依環境部固定污染源連續自動監測（CEMS）公開小時值彙整，僅反映煙道當下即時連線數值；法規超標認定仍須依主管機關排除起停爐、設備校正與法定豁免時數後之正式查核公告為準。」
