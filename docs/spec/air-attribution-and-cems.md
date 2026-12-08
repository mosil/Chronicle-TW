# 空品成因預報、CEMS 煙囪雙聚合與共用歸因引擎規格書

> **適用範圍**：VOL. 01《島嶼氣息》（`/air`）、VOL. 02《島嶼電流》（`/power`）與 Cloudflare Workers 排程（`workers/air-cron/`）
> **語言規範**：全文件與介面文案一律使用**臺灣正體中文慣用詞**（縣市名稱統一以「臺」字正規化）。
> **授權聲明**：原始碼採 MIT License；引用之環境部與台電開放資料均依「政府資料開放授權條款-第 1 版 (OGDL 1.0)」標明來源。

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
}
```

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

---

## 6. CEMS 公開揭露免責說明規範

凡於 JSON 或介面呈現 CEMS 監測摘要時，皆須保留並顯示標準來源免責聲明：

> 「本監測摘要係依環境部固定污染源連續自動監測（CEMS）公開小時值彙整，僅反映煙道當下即時連線數值；法規超標認定仍須依主管機關排除起停爐、設備校正與法定豁免時數後之正式查核公告為準。」
