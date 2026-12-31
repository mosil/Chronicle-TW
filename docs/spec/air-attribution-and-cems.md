# 空品成因預報、CEMS 煙囪雙聚合與共用歸因引擎規格書

> **適用範圍**：VOL. 01《島嶼氣息》（`/air`）、VOL. 02《島嶼電流》（`/power`）與 Cloudflare Workers 排程（`workers/air-cron/`）
> **語言規範**：全文件與介面文案一律使用**臺灣正體中文慣用詞**（縣市名稱統一以「臺」字正規化）。
> **授權聲明**：原始碼採 MIT License；引用之環境部與台電開放資料均依「政府資料開放授權條款-第 1 版 (OGDL 1.0)」標明來源。
> **串接狀態**　空品頁已顯示分區天氣判讀，並已將 `data/air/cems-summary.json`（`schemaVersion: "1.1"`）以預設收合卡片串接至分頁二《成因偵探》（不放首頁、不影響大氣歸因）。全臺氣流圖層與氣象署觀測仍在規劃中。

---

## 1. 科學誠實與架構設計原則

1. **禁止捏造單小時精確排放占比**。氣象、傳輸與化學反應都會影響濃度。絕不宣稱某電廠或工廠占當下空污的百分比。
2. **三層證據必須分開**。
   - 大氣條件依環境部空品預報與沙塵公告判讀。
   - 即時觀測比較同縣市測站風速與污染物。偵探面板另列鄰近電廠負載（缺值時採預設值），並以預設收合方式呈現固定污染源連續自動監測（CEMS）與燃燒塔摘要（僅限今日）。
   - TEDS 13.0 必須標明是環境部點源、線源與面源的年度排放結構，不代表單一小時比例。
3. **不新增金鑰，各來源獨立處理錯誤**。
   - 四支 API 共用既有 Cloudflare Secret，不新增環境變數或金鑰。每次請求獨立處理錯誤，逾時上限 8 秒。附加來源失敗絕不影響空品測站與電力寫入。
   - 預報與沙塵共用一檔，煙道與燃燒塔共用另一檔。每組都以本次可用資料重建整份檔案，不補入上次成功的部分。整組都沒有有效資料時才略過寫入，保留 R2 原檔。

---

## 2. 環境部四支新資料集串接與欄位容錯正規化

Worker 每小時第 15 分向環境部開放資料平臺讀取下列資料，由 `lib/moenv-normalizer.ts` 處理。

| 資料集代碼 | 資料內容 | 擷取上限與逾時 | 產出 R2 檔案 |
| :--- | :--- | :--- | :--- |
| `aqf_p_01` | 空氣品質預報（含 10 大空品區 4 日預報與成因原文） | `limit=1000`、`sort=publishtime desc`、`timeout=8000ms` | `data/air/forecast.json` |
| `sandst_p_01` | 沙塵預報與境外沙塵公告 | `limit=200`、`sort=publishtime desc`、`timeout=8000ms` | `data/air/forecast.json` |
| `aqx_p_187` | 固定污染源連續自動監測設施（CEMS）1 小時值 | `limit=1000`、安全分頁最多 5 頁（`offset=0..4000`）、單頁 `timeout=8000ms` | `data/air/cems-summary.json` |
| `aqx_p_493` | 廢氣燃燒塔 1 小時監測值 | `limit=1000`、`timeout=8000ms` | `data/air/cems-summary.json` |

### 2.1 欄位容錯正規化鐵則（`lib/moenv-normalizer.ts`）

1. **雙格式相容**：同時接受環境部 v2 直接回傳之頂層陣列 `[...]` 與包覆物件 `{ records: [...] }`。
2. **鍵名小寫正規化與多組別名**。鍵名一律去除首尾空白並轉小寫，依序取第一個非空值。
   - 煙道與燃燒塔共用縣市 `epb / epb_county / county / epb_name`、時間 `m_time / mtime / datacreationdate / publishtime`、狀態說明 `code2desc / code2_desc / statusdesc / status`。縣市去除環保局尾綴，「台」改為「臺」。
   - 管道編號 `polno / pol_no / pipe_no`（燃燒塔另接受 `flare_no`）。管制編號 `cno / control_no`、簡稱 `abbr / fac_name / company`（煙道分別另接受 `fac_no`、`company_name`）。
   - 煙道測項 `itemdesc / item_desc / item / itemname`、實測值 `m_val / m_value / val / value`、狀態碼 `code2 / code_2 / status_code`、標準值 `std / standard / std_val`、單位 `unit / itemunit / m_unit`。
   - 燃燒塔流量 `flow / m_val / m_value / gas_flow / flow_rate`、溫度 `temp / temperature / flare_temp`。
   - 空品預報時段 `timeperiod / time_period / period`，支援全日、上午、下午。
3. **強制臺北時區（`+08:00`）**。無時區時間一律用 `parseTaipeiTimeToIso()` 按 UTC+8 轉成 UTC ISO。`fetchedAt` 記錄預定排程時間，`sourceUpdatedAt` 記錄來源發布或觀測時間。
4. **預報只取最新一次發布**。保留與最新發布時間相差不超過 60 分鐘的列，較舊的列與原文一律不用。全部缺發布時間才保留全部候選列。各區須剔除排程當日以前的日期，依日期與時段排序，最多保留 4 日。
5. **缺值不得當 0**。`AQX_P_432` 測站與縣市缺值時，數值填 0 以相容舊版，並在 `missing` 列出測項。歸因時必須排除。無缺值時省略此欄。
6. **縣市風向採向量平均**（`lib/wind.ts`）。禁止算術平均。只採風向有效且風速 ≥ 0.5 m/s 的測站。一致度 R < 0.3 改採風速最大站。全縣靜風時 `wd` 為 0。只有完全沒有成對風向、風速才把 `wd` 列入 `missing`。

---

## 3. R2 靜態預聚合 JSON Schema 與快取策略

### 3.1 `data/air/forecast.json`

- **Cache-Control**：`public, max-age=1800, stale-while-revalidate=120`
- **內建示範**　`public/data/air/forecast.json` 為 `seed`，供離線開發。選取的日期包含今天時，前端隨日檔讀取預報。遠端讀取失敗或格式不符時保留前次預報，沒有可用預報時不補示範值。
- **寫入條件**　空品預報有原文或可辨識的區域與日期（篩除過期日期前）就可寫入。單有沙塵公告發布時間也可寫入，無須公告生效。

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
  fetchedAt: string;              // 排程預定時間（UTC ISO）
  sourceUpdatedAt: string | null; // AQF_P_01 / SANDST_P_01 最新官方發布時間（UTC ISO）
  content: string;                // 空品成因官方原文全文（一篇涵蓋發布日起約一週）
  contentByDate?: Record<string, string>; // 原文依日期拆分（YYYY-MM-DD → 當日敘述）
  areas: Record<MoenvAirAreaName, AirForecastDayEntry[]>; // 10 大空品區今明最多 4 日預報（保留 timePeriod）
  sandstorm: SandstormNotice;
  sourceAttribution: string;
}
```

**分區歸因不寫入預報檔**。前端依同一小時的日檔觀測即時計算。分時預報以 12 時為上下午分界，缺該時段則取全日，兩者皆無就留空。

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

> **沙塵公告判定**　最新公告距今不超過 48 小時，且子句點名臺灣或境內地區並肯定指出影響或濃度偏高，才可能生效。單純提醒、常態說明、已結束或解除都不算。肯定與否定重疊時以範圍較小者為準，同範圍採否定。另附地區欄位可補入未被否定的地區。前端只對已生效的公告重新判讀文字，標籤只給符合的空品區。

### 3.2 `data/air/cems-summary.json`

- **Cache-Control**：`public, max-age=600, stale-while-revalidate=60`
- **版本閘門**：`schemaVersion` 固定為 **`"1.1"`**；前端 `fetchAirCemsSummaryWithStatus()` 會擋下舊版 `"1.0"` 誤判檔（回傳 `legacy_version` 並提示格式升級中，絕不顯示假超標計數）。
- **內建示範**　`public/data/air/cems-summary.json` 為 `seed`（`v1.1`），供離線開發；正式讀取失敗時不退回示範檔。

#### CEMS 有效小時與過濾規則

1. 煙道須有縣市、管道編號、測項、有效時間及非負實測值。**一律先判非運轉狀態**：文字含「停爐、停機、停車(爐)期間、起火(爐)期間、歲(檢)修、校正、零點、全幅、故障、維修、保養、無效、斷線、停止運轉、暫停、檢測中、起爐、停工、未運轉」，或代碼為 `20/30/31/32/33/40/50/90/91/92/99`（且文字不含「正常」或「連線」），一律優先排除，不得因後段文字含「數值未逾限」而放行。
2. 輔助監測測項（氧氣／含氧率／`O2` 獨立詞／`O₂`、溫度、排放流率、濕度、水分、壓差、靜壓；絕不誤排 `SO2`、`NO2`、`CO2` 與不透光率）仍可計入 `operatingStacks`，但一律列為 `normal`，不計入超標或接近上限。
3. 判讀逾限前必須先排除否定用語（「未逾限」「無逾限」「未超標」「未超過排放標準限值」等），並以原始未四捨五入精度判斷。官方明示「未逾限／未超標」時，不因 `rawValue > rawStd` 誤判為 `exceeded`；其餘若文字確認超標、代碼為 `11` 或 `rawValue > rawStd` 即列 `exceeded`，`rawValue / rawStd >= 0.80` 列 `near_limit`。
- `schemaVersion` 固定為 `"1.1"`，前端 `fetchAirCemsSummaryWithStatus()` 深度驗證巢狀結構並擋下舊版 `"1.0"` 誤判檔。
- 燃燒塔須有縣市、管道編號（支援官方 `FlareNo`／`polno`）及有效時間；`M_Value` 須依 `Item`／`ItemDesc`／`Unit` 嚴格區分流率與溫度（如 `℃` 溫度、`kcal/Nm3` 熱值絕不當成流量或觸發啟用）；先排除否定用語（「未超標」「無異常」「未啟用」「停用」等），再分別判定 `abnormal`（異常／超標／逾標／黑煙／警報／緊急）與 `active`（啟用／排放／燃燒中／正常使用或流量 > 0）。
- 煙道與燃燒塔各取最新有效時間，分別保留時間差 **≤ 59 分鐘**的紀錄，**在聚合前去重**（煙道依 `county|cno||abbr|polNo|itemDesc` 保留最新、最嚴重、原始比率／測值較高者，完全不依賴輸入順序；燃燒塔依 `county|cno||abbr|polNo` 去重）。兩者較新的時間寫入 `sourceUpdatedAt`，無有效時間就不寫檔。

```ts
export interface FlareSummaryItem {
  cno: string;
  abbr: string;
  county: string;
  polNo: string;
  status: 'active' | 'abnormal';
  statusDesc: string;
  flowRate?: number | null;
  temp?: number | null;
}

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
  plantId: string;                // 對應專案主力電廠 ID（如 taichung、hsinta、linkou、datan、tongxiao、dalin、mailiao 等）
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
  schemaVersion: string;          // "1.1"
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

## 4. 縣市對照與主力電廠 CEMS 橋接

1. **10 大空品區對照（`lib/air-area-map.ts`）**：
   - 北部（基隆市、臺北市、新北市、桃園市）、竹苗（新竹市、新竹縣、苗栗縣）、中部（臺中市、彰化縣、南投縣）、雲嘉南（雲林縣、嘉義市、嘉義縣、臺南市）、高屏（高雄市、屏東縣）、宜蘭（宜蘭縣）、花東（花蓮縣、臺東縣）、馬祖（連江縣）、金門（金門縣）、澎湖（澎湖縣）。
2. **電廠橋接表（`lib/power-plant-cems-map.ts`）**：
   - 在同縣市內先比對管制編號前綴（編號至少 4 碼），再比對公司或電廠簡稱關鍵詞。電廠清單以 `POWER_PLANT_CEMS_MAP` 為準。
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
各類測站逐項排除缺值後取平均。NO2、SO2 差值四捨五入至小數一位，CO 差值取兩位。倍率用未取整的平均值計算。

- **微風滯留訊號**　平均風速 < 2 m/s。優先用當地站，無當地站時用傳入的測站，無逐站資料才用縣市風速。天氣結論另依 §5.4 判斷。
- **交通測站主導訊號**　交通站 NO2 比一般站高至少 4 ppb 且達一般站的 1.25 倍，或 CO 高至少 0.15 ppm 且達 1.3 倍。一般站平均為 0 時只比差值。另在 07–09、17–19 時（含起迄小時），縣市 NO2 ≥ 22 ppb 或 CO ≥ 0.6 ppm 也成立。
- **午後光化臭氧訊號**（只看實測，不得以預報的主污染物代替）：午後（`11–18` 時）`O3 >= 55 ppb`，或全時段 `O3 >= 65 ppb`。
- **工業硫氧化物訊號**　工業站 SO2 平均 ≥ 3.5 ppb 且比一般站高至少 1.5 ppb，或縣市 SO2 ≥ 4.5 ppb。

### 5.3 輸出與低認知負荷呈現規範
- **優先推手徽章上限**：`badges` 嚴格限制最多 **3 個**，依程式順序加入並排除重複項目。
- **良好空品語氣保護**　AQI ≤ 50 時採溫和說法。只有當地風速達標才提風的作用，詳見 §5.5。
- `compactSummary` 輸出三行摘要，尚未串接。地圖角色小視窗只有「生活建議」和「體感指標」兩頁。
- `layers` 分為大氣條件、即時觀測與 TEDS 年度結構。`lib/analytics.ts` 的 `analyzeCountyWeather()` 只傳入縣市、觀測、測站、時段與預報。偵探面板另算電廠與 TEDS 資訊，未傳入 CEMS。

### 5.4 區域化天氣／氣流歸因規則

`lib/regional-attribution.ts` 的 `ATTRIBUTION_THRESHOLDS` 集中定義分區門檻。除 AQI 分級外，門檻皆為暫定值。

1. **先按日期拆分**（`lib/forecast-dates.ts`）。只用觀測當日的敘述。未標日期的段落歸發布日，無法判斷發布日就不拆分。
2. **歷史日期不顯示預報成因**：觀測日不是今天，或與預報 `fetchedAt` 的臺北日期不同時，預報、摘錄、沙塵標籤全部留空。
3. **再判斷地區**
   - 以句號、分號切段，段內以逗號切子句。子句點名地區才綁定；續接子句可繼承同段前一個地區。
   - **原文沒點名地區的敘述只進全臺概況**，不得套到任何空品區。只寫「迎風面」「背風側」而沒寫是哪裡時同樣不推定。
   - 對照：中南部＝中部、雲嘉南、高屏；西半部＝北部、竹苗、中部、雲嘉南、高屏；東半部＝宜蘭、花東；離島＝馬祖、金門、澎湖；彰化以南沿海＝彰化縣、雲林縣、嘉義縣、臺南市、高雄市、屏東縣。
   - 空品等級播報句（「北部為普通等級」）不建立地區；「另有…」開頭且沒點名地區時回到全臺概況。
   - 「甲至乙」只處理西部由北到南（或反向）的連續範圍；南投縣不在沿線上，兩端有點名才納入。
   - 否定、減弱、解除不產生訊號；「可能」「微量」「輕微」「稍」標為 `hedged`，不得使用 `alert` 徽章或斷定語氣。
4. **綜觀風型**　錨點為富貴角、馬祖、馬公、恆春。至少 3 站風速 < 2 m/s 時優先判為弱風。其餘須至少 3 站風向有效、風速 ≥ 0.5 m/s，且一致度 R ≥ 0.70。用未取整的合成來向判斷，東北風為 ≥ 340° 或 < 65°，偏東風為 ≥ 65° 且 < 115°，西南風為 ≥ 180° 且 < 260°。其餘或資料不足為 `unclear`。只有官方原文寫明時才用「東北季風」。
5. **實測核對**：
   - 天氣判讀須排除背景站和恆春，僅有背景站的連江縣、金門縣除外。無逐站資料時可採縣市風速，但屏東縣不得用混入恆春的縣市值。
   - 當地累積：AQI `> 50`、平均風速 `< 2.0 m/s`，且至少 2 個有效風速測站。門檻一律比較未四捨五入的平均值，顯示時才取一位小數。
   - 只有語氣肯定的預報才判定矛盾：境外對上 AQI `≤ 50`；累積對上 AQI `≤ 50` 且風速 `≥ 3.0 m/s`；擴散良好對上 AQI `> 100`。矛盾的訊號不當成原因。
6. **不判定污染傳輸**：
   - 吹東北風時，高屏對照雲嘉南，雲嘉南對照中部。上風區有效縣市的 PM2.5 平均 ≥ 20 µg/m³ 時只列為觀測依據，不要求本地也偏高，不推論先後或來源。
   - 任何單一測站的濃度都**禁止**用來推論其他地區受境外影響。

### 5.5 科學中立與民眾白話定案文案（依 RT-001 決策定案）

1. 面向民眾一律使用「天氣／氣流」，不使用「氣候」。
2. 須同時說明排放來源與天氣對傳輸、擴散的影響。提到「背風散不掉」時，須交代累積的是平時的在地排放。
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

1. **全臺氣流圖層（規劃中）**。`components/WatercolorMap.tsx` 已有縣市風軌，須開啟風場圖層且有觀測快照。以下為全臺圖層的設計要求。
   - **預設狀態**：僅顯示「一句今日氣流＋一枚風向標記＋中央山脈背風側極淡罩色（透明度與對比低於空品色階、不另設圖例）」；不預設畫箭頭、禁止全螢幕動態粒子。
   - **點擊「看全臺氣流」展開**：僅於**海面**繪製 2–3 條靜態寬版氣流帶（不穿島、不動畫，5 大世界觀共用同一組 SVG 幾何，僅替換筆觸與材質），常駐圖例 **「大尺度氣流示意，非污染路徑」**。當綜觀風型為 `unclear` 時不繪製箭頭，按鈕提示改顯示「今日風向不明顯」。
   - **聚焦縣市**：點擊單一縣市觸發動靜分離縮放時，宏觀氣流層自動淡出，保留既有縣市局部短風軌。
2. **分頁一《今日空氣手札》（`components/HomeAirJournal.tsx`）**：
   - `WeatherAirCard` 顯示縣市結論、最多 2 枚天氣標籤與觀測時間。今天有資料時另列全臺概況、預報發布時間。發布超過 24 小時沒有新版時加註提醒。歷史日期只顯示當時觀測。
3. **分頁二《專業參數與成因偵探》（`components/PollutionSourceDetective.tsx`）**：
   - 顯示大氣條件、訊號來源、綜觀風型與判讀依據。有當日原文時可透過 `ExpandableNote` 展開摘錄。另列 TEDS 年度排放結構、污染物日變化、測站對照、電廠負載及上下風關聯，以及預設收合之 CEMS 煙道與燃燒塔摘要（僅今日顯示，維持與大氣歸因獨立不放首頁）。
   - 必須支援標準、大字、特大三段字級，文字須能換行且不得破版。

### 5.7 分階段演進與 Phase 1 必測 6 項驗收邊界案例

部署後須以線上資料複驗預報分日、沙塵判讀、縣市風向與缺值標記。

| 階段 | 範圍與資料來源 | 關鍵邊界與限制 |
| :--- | :--- | :--- |
| **Phase 1** | 沿用既有環境部 `AQF_P_01`、`SANDST_P_01`、`AQX_P_432`（零新金鑰） | 分區歸因與文字已串接，地圖氣流圖層規劃中 |
| **Phase 2A（規劃中）** | 新增中央氣象署 CWA OpenData（實測雨量、天氣現象、能見度、相對濕度、濃霧／強風特報；氣壓暫緩） | 採 OGDL 1.0 官方授權；未接雨量前禁寫「降雨洗除」，高濕度不得等同逆溫；霧霾判斷見 5.8 |
| **Phase 2B（規劃中）** | 新增 NASA FIRMS 衛星熱點，排在 2A 之後 | 只當參考線索，不判定火災；規則見 5.8 |
| **暫不採納** | Open-Meteo 混合層高度（`boundary_layer_height`） | 山區與海岸格點誤差大且易搶官方解釋權，僅限後台實驗比對，不上民眾畫面 |

**Phase 1 必測邊界案例**（`lib/air-attribution.test.ts`、`lib/regional-attribution.test.ts` 等）
1. **單站不得代表南部**：富貴角偏高、澎湖／中段乾淨、高屏平穩或偏高 → 高屏**禁止**標為境外移入。
2. **上風區同時偏高**：東北風下雲嘉南與高屏同時偏高 → 只出現在 `basis`，不得有任何傳輸訊號或先後敘述。
3. **原文分區與否定／減弱詞防護**：原文寫「境外影響北部，中南部擴散不佳」或「境外影響減弱」→ 區域不得互相污染，減弱句不得誤判為境外。
4. **矛盾與過期**：預報肯定寫境外但實測 AQI 良好 → `check: 'conflict'`，不當成原因；預報不是當日 → 不輸出預報成因。
5. **靜風與恆春強風禁套風吹散**：空品良好但當地靜風，或恆春強風但高屏盆地弱風 → **禁止**輸出「風幫忙吹散」。
6. **舊檔相容、缺值非零與跨 `0°/360°` 向量平均**：舊版 `forecast.json` 缺 `contentByDate`、殘留 `driverTags`、測站缺值（不得當 `0`）、風向跨越 `350°`/`10°`（向量平均須接近 `0°` 而非 `180°`）→ 均須安全通過。

### 5.8 能見度與火災依據（Phase 2，尚未實作）

回答「今天看不遠，是霧、霾，還是附近有火災？」。先做能見度（2A），再做衛星熱點（2B）。

**規劃採用的資料來源**：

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
