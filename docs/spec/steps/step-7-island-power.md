# Step 7：VOL. 02《島嶼電流》（`/power`）全臺電力結構與能源轉型立體圖譜

> **資料判讀**：內建快照、逐時日檔與歷年資料都是示範資料。頁尾模式只反映快照，日檔和歷年資料可能來自不同來源。

---

## 1. 階段目標與核心體驗

`components/PowerAtlas.tsx` 整合三個主分頁，支援五種主題。`PowerTaiwanMap.tsx` 沿用本機 `taiwan-atlas`、`d3-geo`、`topojson-client` 與 `roughjs` 繪製立體紙雕地圖。

一般操作維持 `/power`，將分頁、時段、比較年份、縣市及設施存入 `sessionStorage`。進站優先解析 `#v=`，其次為舊版 `?tab=` 等查詢參數，再讀取工作階段。還原後清理網址。分享碼排除個人偏好，各分頁分享範圍如下。

1. **即時電力手札與鴨子曲線**（預設 `live`，分享小時與縣市，不含日期）
   - 地圖標示 21 座代表設施，可切換能源圖層或查看 2026 年縣市再生能源裝置容量。選取設施可查看容量、出力與負載率。設有 `airLinkCounty` 才提供空品趨勢連結。
   - 設施出力可能由全臺能源別出力按區域權重推估，再依所選小時換算。風機轉速、光電亮度與抽蓄狀態隨時段變化。缺少配對資料的設施可能顯示 0。
   - 手札依日檔所選時段顯示發電總量、用電負載、八類能源占比及備轉容量率。本站依備轉率由高至低判定綠燈 ≥ 10%、黃燈 ≥ 6%、橘燈 ≥ 3%，其餘紅燈。備轉率可能是推估值。
   - `DuckCurveChart.tsx` 的淨負載為 `max(0, 總負載 − 太陽能出力 − 風力出力)`。拉桿與輪播只使用日檔已有時段。04:00、13:00、18:00、21:00 快選若無資料即停用。
2. **能源轉型雙時空對比**（`transition`，可分享 2014–2026 範圍內的兩個年份）
   - `PowerTransitionPanel.tsx` 依 `years` 提供年份選單，預設比較 2014 與 2026 年。可用拉簾或左右並排查看縣市容量增減，另有全臺發電結構堆疊圖與電力排碳係數折線圖（kg CO₂e/kWh）。
   - 地圖與排行比較太陽能、風力及水力的**裝置容量（MW）**。2014 年及以前取 `countyRenewables2014`，2026 年起取 `countyRenewables2026`。2015–2025 年均為內插推估。
   - 以全臺 `totalRenewableMW` 為 C，進度 `t = (C當年 − C2014) ÷ max(1, C2026 − C2014)`，限制在 0–1。太陽能與水力取「起點容量 ＋ 兩端容量差 × t」，風力改用 `t^1.35`。全臺兩端容量缺值時分別用 4,070 與 27,680 MW，當年缺值則取起點容量。各項四捨五入至整數後相加，依總容量由高至低排名。
3. **機組除役與新商轉編年史**（`chronicle`，只分享分頁）
   - `PowerChroniclePanel.tsx` 依能源別、商轉或除役篩選 `unitEvents`，按日期由新至舊排列，統計事件數及新增、退場容量。
   - 只有 `airCounty` 有值的事件才顯示跨冊按鈕。事件的 `buildAirTrendHref()` 與設施連結都呼叫 `buildAirCountyTrendHref()` 產生 `/air#v=…`，還原縣市與歷年年度趨勢。

---

## 2. 靜態預聚合資料與讀取架構

`lib/dataset.ts` 以 `NEXT_PUBLIC_DATA_BASE_URL` 為基底，預設 `/data`。頁面先顯示 `public/data/power/` 的 `seed` 資料，再並行讀取快照與歷年檔，依快照日期讀日檔。各檔讀取失敗時分別使用內建版本。

| 檔案 | 內容與取用方式 |
| --- | --- |
| `power/live.json` | 快照含 `energyMix`、`facilities`、`fetchedAt` 與 `sourceUpdatedAt`。內建示範時段為 2026-12-01 13:00。 |
| `power/daily/YYYY-MM-DD.json` | 即時日檔逐時累積，最多 24 小時。內建 `2026-12-01.json` 含 00–23 時。即時快照搭配示範日檔時，手札與曲線會顯示示範數值。 |
| `power/history_mix.json` | 內建 2014–2026 年全臺資料、兩端縣市基準與機組事件。2026 年為累計推估，`isPartialYear` 為真。 |

快照與日檔使用 `cache: 'no-store'`。時段選取、設施換算與歷年轉檔詳見 [Step 8](step-8-power-etl.md)。

---

## 3. SEO、首頁聯動與驗證基準

- `components/ChronicleHomeHub.tsx` 將《島嶼電流》標為「現正上線」，連到 `/power`。
- `app/power/page.tsx` 設定標準網址與安全跳脫的 `WebApplication`、`Dataset`、`BreadcrumbList` JSON-LD。頁尾標示台電與經濟部能源署資料出處，依 `liveData.dataMode` 顯示模式。
- `lib/power.test.ts` 驗證能源與設施、備轉分級、鴨子曲線、設施換算、跨年比較、縣市名稱正規化、內插排名與機組事件的跨冊欄位。
