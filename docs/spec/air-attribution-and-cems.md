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
| `aqf_p_01` | 空氣品質預報（含 10 大空品區 4 日預報與成因原文） | `limit=1000`、`sort=publishtime desc`、`timeout=8000ms` | `data/air/forecast.json` |
| `sandst_p_01` | 沙塵預報與境外沙塵公告 | `limit=200`、`sort=publishtime desc`、`timeout=8000ms` | `data/air/forecast.json` |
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
4. **預報只取最新一次發布**：`AQF_P_01` 會同時保留多次發布。以全檔最新 `PublishTime` 為準，60 分鐘內視為同一次；較舊的列與原文一律不用，寧可缺區、缺原文。各區預報須剔除抓取當日以前的日期（2026-12-25 線上實況：未指定排序時，`areas` 停在 12/19–12/22）。
5. **缺值不得當 0**：`AQX_P_432` 測站與縣市讀值若有缺值，數值仍填 `0` 以相容既有前端，並於選填欄位 `missing`（例：`["wd", "ws"]`）列出缺值測項；歸因判讀時必須排除。未缺值者不輸出此欄位，舊資料亦無此欄位。
6. **縣市風向採向量平均**（`lib/wind.ts`）：只採風向、風速皆有效且風速 `≥ 0.5 m/s` 的測站，禁止算術平均（`350°` 與 `10°` 會誤得 `180°`）。一致度 `R < 0.3` 時合成方向沒有代表性，改用風速最大測站的實測風向。沒有任何一站同時提供風向與風速才標 `missing: ["wd"]`；全縣靜風時 `wd` 為 `0` 且不標缺值。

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
  active: boolean;                // 僅 PublishTime 在 48 小時內，且公告表示臺灣「受影響」時為 true
  publishTime: string | null;     // UTC ISO
  title: string;
  content: string;
  areas: string[];                // 由公告肯定子句解析出的受影響空品區
}

export interface AirForecastFile {
  schemaVersion: string;          // "1.0"
  dataMode: 'seed' | 'live';
  fetchedAt: string;              // Workers 抓取時間（UTC ISO）
  sourceUpdatedAt: string | null; // AQF_P_01 / SANDST_P_01 最新官方發布時間（UTC ISO）
  content: string;                // 空品成因官方原文全文（一篇涵蓋發布日起約一週）
  contentByDate?: Record<string, string>; // 原文依日期拆分（YYYY-MM-DD → 當日敘述）
  areas: Record<MoenvAirAreaName, AirForecastDayEntry[]>; // 10 大空品區今明最多 4 日預報（保留 timePeriod）
  sandstorm: SandstormNotice;
  sourceAttribution: string;
}
```

**分區歸因不寫入檔案**，由前端以 `lib/regional-attribution.ts` 依「同一小時的日檔實測」即時計算。預報檔有 30 分鐘快取，寫進去會出現 12 時空品配 11 時風場的錯位。

```ts
export type WeatherSignalKind =
  | 'external' | 'accumulation' | 'dispersed' | 'surface_dust' | 'ozone' | 'fog';

export interface WeatherSignal {
  kind: WeatherSignalKind;
  source: 'forecast' | 'observed';
  hedged: boolean;                // 原文帶有「可能、微量、稍」等保留語氣
  sourceText: string;             // 該子句原文；observed 為空字串
  counties?: string[];            // 限定縣市（如彰化以南沿海）；省略代表整區
}

export interface SynopticWindSummary {
  type: 'northeasterly' | 'easterly' | 'southwesterly' | 'weak' | 'unclear';
  direction: number | null;       // 沒有代表性時為 null，不得填 0
  consistency: number | null;     // 風向一致度 R（0–1）
  anchorStations: string[];
}

export interface RegionalAttribution {
  area: MoenvAirAreaName | null;
  signals: WeatherSignal[];       // 該縣市適用的訊號
  national: WeatherSignal[];      // 原文未點名地區，只供全臺概況
  check: 'match' | 'conflict' | 'insufficient'; // match 只代表沒有矛盾，不代表成因已證實
  basis: string[];                // 分頁二的白話依據
}
```

> **舊版相容規則**：舊檔缺少 `contentByDate` 時由前端即時拆分；舊檔殘留的 `driverTags` 一律忽略。

> **沙塵公告判定**：環境部平時也會發布「沙塵對臺灣無顯著影響」，有公告不等於受影響。逐子句判斷，至少一個子句同時「點名臺灣或境內地區」且「肯定表示影響或濃度偏高」才為 `active: true`；空公告、「請持續留意」、「影響華北」、「影響常出現在冬、春季」這類常態說明、已結束或解除都不算。官方欄位只有 `PublishTime`、`Subject`、`Content`，`areas` 由肯定子句解析，標籤只給被點名的空品區。讀取舊檔時須重新判讀。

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

### 5.1 天氣訊號（由官方原文或當地實測產生）
- `external`：境外污染或沙塵移入。冷氣團、寒流「南下」本身不算，須有境外、沙塵移入、霾等字。
- `accumulation`：在地排放的污染物不易散開。
- `dispersed`：擴散條件良好或轉佳。
- `surface_dust`：地表揚塵（不逕自寫成河川揚塵）。
- `ozone`：預報提到臭氧或光化作用。
- `fog`：有霧或低雲。

### 5.2 測站化學指紋判定
依同縣市測站群計算：
- **微風滯留訊號**：縣市測站（或縣市均值）平均風速 `< 2.0 m/s`。背景測站（如富貴角、恆春）長年強風，不代表當地通風，縣市另有其他測站時須排除。
- **交通測站主導訊號**：交通測站 `NO2` 高於一般測站 `>= 4 ppb`（或倍率 `>= 1.25`）、或交通站 `CO` 高於一般站 `>= 0.15 ppm`（或倍率 `>= 1.3`）、或通勤尖峰（`07–09`、`17–19` 時）`NO2 >= 22 ppb`／`CO >= 0.6 ppm`。
- **午後光化臭氧訊號**（只看實測，不得以預報的主污染物代替）：午後（`11–18` 時）`O3 >= 55 ppb`，或全時段 `O3 >= 65 ppb`。
- **工業硫氧化物訊號**：工業測站 `SO2` 高於一般測站 `>= 1.5 ppb` 或縣市 `SO2 >= 4.5 ppb`。

### 5.3 輸出與低認知負荷呈現規範
- **優先推手徽章上限**：`badges` 嚴格限制最多 **3 個**，依即時風險與命中證據排序，避免資訊過載。
- **良好空品語氣保護**：當 `AQI <= 50` 時，白話結論採溫和表述（呈現大氣擴散良好），避免在空氣清新時誤導性強調污染源。
- **雙視圖同步輸出**：
  - `compactSummary`（固定 3 行精簡摘要）：供地圖小視窗第 3 頁直接呈現。
  - `layers`（完整三層物件）：供主頁詳細分析面板分層展開。

### 5.4 區域化天氣／氣流歸因規則

2026-12-25 由 codex、agy、grok 審查後定案，門檻集中在 `ATTRIBUTION_THRESHOLDS`。除 AQI 分級外皆為暫定值，只檢視過 2026 年 12 月的資料。

1. **先綁日期**（`lib/forecast-dates.ts`）：原文一篇會寫到發布日後約一週，先拆成每日敘述，只用觀測當日的敘述。沒有日期的文字只歸發布日。
2. **歷史日期不顯示預報成因**：觀測日不等於預報抓取當日（臺北日期）時，預報、摘錄、沙塵標籤全部留空。
3. **再綁地區**：
   - 以句號、分號切段，段內以逗號切子句。子句點名地區才綁定；續接子句可繼承同段前一個地區。
   - **原文沒點名地區的敘述只進全臺概況**，不得套到任何空品區。只寫「迎風面」「背風側」而沒寫是哪裡時同樣不推定。
   - 對照：中南部＝中部、雲嘉南、高屏；西半部＝北部、竹苗、中部、雲嘉南、高屏；東半部＝宜蘭、花東；離島＝馬祖、金門、澎湖；彰化以南沿海＝彰化縣、雲林縣、嘉義縣、臺南市、高雄市、屏東縣。
   - 空品等級播報句（「北部為普通等級」）不建立地區；「另有…」開頭且沒點名地區時回到全臺概況。
   - 「甲至乙」只處理西部由北到南（或反向）的連續範圍；南投縣不在沿線上，兩端有點名才納入。
   - 否定、減弱、解除不產生訊號；「可能」「微量」「輕微」「稍」標為 `hedged`，不得使用 `alert` 徽章或斷定語氣。
4. **綜觀風型**：錨點為富貴角、馬祖、馬公、恆春。至少 3 站風速 `≥ 0.5 m/s` 且一致度 `R ≥ 0.70` 才判定；東北風 `340°–65°`、偏東風 `65°–115°`、西南風 `180°–260°`；至少 3 站 `< 2.0 m/s` 為弱風。地面測站吹東北風不等於東北季風，只有官方原文寫明時才用「東北季風」。
5. **實測核對**：
   - 當地累積：AQI `> 50`、平均風速 `< 2.0 m/s`，且至少 2 個有效風速測站。門檻一律比較未四捨五入的平均值，顯示時才取一位小數。
   - 只有語氣肯定的預報才判定矛盾：境外對上 AQI `≤ 50`；累積對上 AQI `≤ 50` 且風速 `≥ 3.0 m/s`；擴散良好對上 AQI `> 100`。矛盾的訊號不當成原因。
6. **不判定污染傳輸**：
   - 上風區同時偏高（吹東北風時，高屏對照雲嘉南、雲嘉南對照中部，PM2.5 `≥ 20 µg/m³`）只列為觀測依據，不寫誰先誰後，也不說由哪裡飄來。
   - 依據：2026 年 12 月 569 小時實測看不出「中部先升、6–12 小時後高屏才升」的規律。這不能反證沒有傳輸，只代表測站小時值不足以判定。
   - 任何單一測站的濃度都**禁止**用來推論其他地區受境外影響。

### 5.5 科學中立與民眾白話定案文案（依 RT-001 決策定案）

1. **入口用語**：面向民眾一律使用「**天氣／氣流**」，不使用「氣候」（避免混淆短期天氣變化與長期氣候變遷）。
2. **雙因子中立原則**：固定傳達「排放決定污染來源，天氣決定如何移動與擴散」，兩者同框不做二選一；說明「背風散不掉」時須同時交代累積的是平時的在地排放。
3. **秋冬複合情境呈現（`RT-001-Q1: A`）**：
   - Phase 1 的證據無法區分先後主次，一律採並列語氣（例：「兩件事疊在一起」），不選主因。未來有足夠證據時，才可改用單句帶出主次。
   - 視覺原因標籤上限 **≤ 2 枚**。
4. **空氣良好定稿文案（`RT-001-Q2: A`）**：
   - `AQI ≤ 50` **且實測風速達標**：「**今天空氣不錯，風幫忙吹散了髒空氣，適合出門走走。**」
   - **風速門檻（暫定，待歷史資料校準）**：`≥ 3.0 m/s` 為達標；`< 2.0 m/s` 為弱風；介於兩者或風速缺值時用中性說法，不提風的作用。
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
   - 新增「今日天氣與空氣」單卡：包含 1 句白話結論、最多 2 枚原因標籤、全臺概況一行與資料時間；「看全臺氣流」圖層開關隨第 4 步加入。
   - 6 類細節標籤、CEMS 煙囪摘要與 TEDS 年度清冊維持放在分頁二，避免文字牆與長者閱讀疲勞。
3. **分頁二《專業參數與成因偵探》（`components/PollutionSourceDetective.tsx`）**：
   - 依序展示三層證據：**大氣條件（明確標示「官方原文點名」或「當地實測」）→ 此刻即時觀測 → TEDS 13.0 年度結構**。
   - 環境部預報全文與年度細項收進 `ExpandableNote`，支援 `標準`／`大字`／`特大` 三段字級零破版換行。

### 5.7 分階段演進與 Phase 1 必測 6 項驗收邊界案例

**Phase 1 執行順序**：
1. ✅ 資料正確性：沙塵否定句、原文分日、只取最新發布、縣市風向向量平均、缺值標記（程式已完成，部署後須以線上資料複驗）。
2. ✅ 分區歸因：`lib/regional-attribution.ts` 與下列 6 項必測案例。
3. ✅ 前端兩個分頁的文字（`components/WeatherAirCard.tsx`、`PollutionSourceDetective.tsx`「大氣條件」），並已移除 `lib/analytics.ts` 以富貴角／馬祖替全臺縣市判定境外移入的舊邏輯。
4. ⬜ 地圖風向標記、背風罩色與「看全臺氣流」。

| 階段 | 範圍與資料來源 | 關鍵邊界與限制 |
| :--- | :--- | :--- |
| **Phase 1** | 沿用既有環境部 `AQF_P_01`、`SANDST_P_01`、`AQX_P_432`（零新金鑰） | 完成分區歸因、6 個單元測試與前端串接 |
| **Phase 2A** | 新增中央氣象署 CWA OpenData（實測雨量、天氣現象、能見度、相對濕度、濃霧／強風特報；氣壓暫緩） | 採 OGDL 1.0 官方授權；未接雨量前禁寫「降雨洗除」，高濕度不得等同逆溫；霧霾判斷見 5.8 |
| **Phase 2B** | 新增 NASA FIRMS 衛星熱點，排在 2A 之後 | 只當參考線索，不判定火災；規則見 5.8 |
| **暫不採納** | Open-Meteo 混合層高度（`boundary_layer_height`） | 山區與海岸格點誤差大且易搶官方解釋權，僅限後台實驗比對，不上民眾畫面 |

**`lib/air-attribution.test.ts` Phase 1 必測 6 項防翻車邊界案例**：
1. **單站不可洗白南部**：富貴角偏高、澎湖／中段乾淨、高屏平穩或偏高 → 高屏**禁止**標為境外移入。
2. **上風區同時偏高**：東北風下雲嘉南與高屏同時偏高 → 只出現在 `basis`，不得有任何傳輸訊號或先後敘述。
3. **原文分區與否定／減弱詞防護**：原文寫「境外影響北部，中南部擴散不佳」或「境外影響減弱」→ 區域不得互相污染，減弱句不得誤判為境外。
4. **矛盾與過期**：預報肯定寫境外但實測 AQI 良好 → `check: 'conflict'`，不當成原因；預報不是當日 → 不輸出預報成因。
5. **靜風與恆春強風禁套風吹散**：空品良好但當地靜風，或恆春強風但高屏盆地弱風 → **禁止**輸出「風幫忙吹散」。
6. **舊檔相容、缺值非零與跨 `0°/360°` 向量平均**：舊版 `forecast.json` 缺 `contentByDate`、殘留 `driverTags`、測站缺值（不得當 `0`）、風向跨越 `350°`/`10°`（向量平均須接近 `0°` 而非 `180°`）→ 均須安全通過。

### 5.8 能見度與火災依據（Phase 2，尚未實作）

回答「今天看不遠，是霧、霾，還是附近有火災？」。先做能見度（2A），再做衛星熱點（2B）。

**資料來源**（2026-12-25 核對）：

| 用途 | 來源 | 已確認 | 限制 |
| :--- | :--- | :--- | :--- |
| 能見度、天氣現象、相對濕度 | 氣象署 [`O-A0003-001`](https://data.gov.tw/dataset/9178) | 每 10 分鐘更新、OGDL 1.0；有 `Weather`、`VisibilityDescription`、`RelativeHumidity` 欄位 | `VisibilityDescription` 的實際內容與缺值寫法，須取得金鑰後以真實回應確認 |
| 濃霧特報 | 氣象署 [`W-C0033-001`](https://opendata.cwa.gov.tw/dist/opendata-swagger.html) | 各縣市目前警特報，可篩「濃霧」；[發布條件](https://www.cwa.gov.tw/V8/C/P/Warning/W27.html)為霧使水平能見度不足 200 公尺 | 沒有特報不代表沒有霧 |
| 附近熱點 | NASA [FIRMS](https://firms.modaps.eosdis.nasa.gov/api/area/)（VIIRS） | 免費金鑰，每 10 分鐘 5,000 次；[資料目標](https://ntrs.nasa.gov/api/citations/20240015102/downloads/FIRMS%20AGU%202024.pdf)為觀測後 3 小時內提供；每顆衛星每天約過境兩次，厚雲與濃煙會遮住火點 | 熱點是熱源，不等於火災；引用格式與使用條款尚未核對，**接入前必須確認** |
| 歷年火災 | 消防署[火災事件資料](https://data.gov.tw/dataset/13764) | 按年度提供、OGDL 1.0 | 不定期更新，只供事後回顧 |

目前沒有找到全國性的即時火災開放資料。各縣市消防局的查詢網頁**不得爬取**；個別縣市若有正式開放資料集，須逐一確認授權與更新頻率後再納入，並標明只涵蓋該縣市。

**霧霾判斷**：濕度與 PM2.5 門檻皆為本站暫定值，不是官方標準（各機構定義不同），須以歷史資料校準。由上而下，符合即停：

| 順序 | 條件 | 顯示 |
| :--- | :--- | :--- |
| 1 | 縣市有濃霧特報 | 「氣象署已發布濃霧特報」（官方說明） |
| 2 | 能見度沒有資料，或該縣市沒有有效測站 | 不顯示能見度判斷，不得以其他縣市頂替 |
| 3 | 能見度不佳且正在下雨 | 「下雨讓視線變差」 |
| 4 | 能見度不佳、相對濕度 `≥ 90%`、PM2.5 `< 20 µg/m³` | 「較像霧」 |
| 5 | 能見度不佳、相對濕度 `< 80%`、PM2.5 `≥ 20 µg/m³` | 「較像霾」 |
| 6 | 其他能見度不佳的情形 | 「原因還不確定」 |

顯示判斷時，必須同時列出能見度、相對濕度、PM2.5 的數值、測站與觀測時間。「較像霾」只描述空氣狀態，不得推論污染來自境外。

**衛星熱點**：
1. 只寫「附近偵測到熱點」，並附偵測時間與大約距離；不得寫「發生火災」或「空污由火災造成」。
2. 已知固定熱源（電廠、煉鋼廠、焚化爐、燃燒塔）附近的熱點另外標明，不列為火災線索。
3. 熱點與測站 PM2.5 或 CO 同時升高時，只並列兩項事實，不寫因果。
4. 沒有熱點時不顯示任何文字，**禁止**寫「附近沒有火災」。可能是沒有衛星經過、被雲遮住或火勢太小。

**公正呈現**：
1. 每句依據都標「官方說明」「實測」或「推測」其中一種，並附來源與時間。
2. 證據不足或互相矛盾時，寫「原因還不確定」。
3. 不寫各原因的占比（同 5.5）。
4. 新聞與民眾通報只附連結供查證，不得作為自動判斷的輸入。

**接入條件**：氣象署與 NASA 金鑰只放 Cloudflare Secret，由排程擷取，不得出現在前端或版本庫；各來源獨立逾時與錯誤隔離，任一失敗不影響空品與電力寫入。

**必測案例**：
1. 高濕度、PM2.5 低 → 「較像霧」，不得寫成空污。
2. 低濕度、PM2.5 高 → 「較像霾」，不得出現境外推論。
3. 濕度介於 80%–90%，或 PM2.5 與濕度都高 → 「原因還不確定」。
4. 能見度缺值 → 不顯示判斷，不得當成 0 或「能見度良好」。
5. 熱點在電廠或煉鋼廠附近 → 不列為火災線索。
6. 沒有熱點或 FIRMS 失敗 → 不顯示文字，不得寫「沒有火災」。

---

## 6. CEMS 公開揭露免責說明規範

凡於 JSON 或介面呈現 CEMS 監測摘要時，皆須保留並顯示標準來源免責聲明：

> 「本監測摘要係依環境部固定污染源連續自動監測（CEMS）公開小時值彙整，僅反映煙道當下即時連線數值；法規超標認定仍須依主管機關排除起停爐、設備校正與法定豁免時數後之正式查核公告為準。」
