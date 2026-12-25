<div align="center">

<img src="public/og-chronicle.png" alt="島嶼編年史 — 復古胡桃木桌上攤開的立體書紙雕臺灣圖誌封面" width="960" />

# 島嶼編年史（Chronicle-TW）

**用一張立體書地圖，看懂臺灣的空氣、電力與歷年變化。**

[打開網站](https://chronicle.tw/) · [島嶼氣息：空氣品質](https://chronicle.tw/air) · [島嶼電流：電力結構](https://chronicle.tw/power)

[![License: MIT](https://img.shields.io/badge/License-MIT-2E6B52.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15-1C1917.svg)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-純靜態匯出-F38020.svg)](https://pages.cloudflare.com/)

</div>

民間開源專案，非政府網站。資料來自環境部、台灣電力公司等公開資料；哪些是官方觀測、哪些是示範或推估，請看[資料來源與限制](#資料來源與限制)。

---

## 可以查什麼

### VOL. 01《島嶼氣息》：空氣品質

| 分頁 | 可以回答的問題 |
| :--- | :--- |
| **今日空氣手札** | 今天適合慢跑、開窗、曬衣服嗎？孩子出門要注意什麼？附「今日天氣與空氣」白話摘要。 |
| **專業參數與成因偵探** | 髒空氣可能從哪裡來？對照環境部分區預報、當地測站、風向與鄰近電廠，也能比較兩個時間點。 |
| **首長任期與事件編年史** | 家鄉的空氣比以前好嗎？比較不同任期、查看 2008 年以來的趨勢，並對照環保團體的倡議事件。 |

- 可看 AQI 與六項污染物（PM2.5、PM10、O₃、NO₂、SO₂、CO），也能換成好空氣分數、AQHI 健康風險與等效吸菸支數。
- 點選縣市會放大地圖，可再點測站、電廠與地圖上的角色看詳情。
- 年度趨勢可匯出成圖片。

### VOL. 02《島嶼電流》：電力結構

| 分頁 | 可以回答的問題 |
| :--- | :--- |
| **即時電力手札與鴨子曲線** | 現在用哪些能源發電？白天和晚上差多少？供電吃緊嗎？ |
| **能源轉型雙時空對比** | 2014 年以來，發電結構、排碳係數和各縣市再生能源裝置容量怎麼變？（目前為示範資料） |
| **機組除役與新商轉編年史** | 哪些機組退場、哪些上線？火力電廠事件可直接連到當地的空品趨勢。 |

### 全站共用

- **五種主題**：立體紙雕（預設）、惡靈古堡、童話繪本、水墨江湖、仙俠御劍。
- **三段字級**：標準、大字、特大。
- **分享連結**：帶入分頁、縣市與比較條件，不會改掉對方的主題與字級。空品連結會還原當時的日期與時段，查無資料時會說明並改看最新時段。電力連結不含日期。
- **島嶼短訊**：畫面底部輪播近期環境與能源新聞，可暫停、關閉、點回原文。
- **資料狀態**：標明資料時間；延遲時會依時間推測是官方還沒更新，還是本站同步延遲。

---

## 資料來源與限制

| 資料 | 來源 | 請留意 |
| :--- | :--- | :--- |
| 每小時空品 | 環境部即時監測 | 正式站每小時同步；專案內建的是三個日期的示範情境。 |
| 空品預報 | 環境部空氣品質預報、沙塵預報 | 查過去日期時，不套用今天的預報。 |
| 任期與年度空品 | 環境部歷年監測資料 | 由本站重新計算。年度趨勢涵蓋 2008–2025 年，任期從 2014 年 12 月 25 日起算，見下方說明。 |
| 即時電力 | 台灣電力公司 | 正式站每小時同步；部分設施出力由全臺同類發電量按比例推估；供電燈號採台電「今日預估尖峰備轉容量率」，缺資料時只列推估數字並註明，不給燈號。逐時資料讀取失敗時，只顯示最新一筆即時資料。 |
| 能源轉型歷年資料 | 參考台電與經濟部能源署統計 | **目前為示範基準**，部分年份為推估或內插。 |
| 電廠用煤與減煤 | 參考台電公開資料 | **目前為示範基準**，2026 年為推估。 |
| 污染排放結構 | 環境部 TEDS 13.0 | 長期排放比例，不代表當下的污染來源。 |
| 環團事件 | 各媒體與團體的公開報導 | 已查證的附原文，未查證的附媒體搜尋連結；原文失效時改連網頁備份，沒有備份就不顯示。 |

比較歷年空品前，請先知道：

- **2014 年是分界**：環境部 2014 年起才校正 PM2.5，不要拿之前的數字和之後比。年度趨勢圖在這裡斷開，不計算跨線的增減。
- **超標天數用同一把尺**：所有年份都以 2025 年起的 AQI 標準重算，會和當年公布的天數不同。
- **只採一般測站**：不含交通、工業與背景測站，也排除少數不適合長期比較的測站，數字會和官方全體平均略有不同。
- **資料不足時**：年度趨勢留白。任期統計缺少的月份以該期間的平均代入；補選或代理期間若缺少所選月份，就不提供比較。
- **2022–2026 任期目前只到 2025 年底**；2026–2030 新任期只顯示累積進度，不計分、不排名。
- **前後變化不等於政績**：天氣和境外污染也會影響空品。

計算方式見[資料格式與公式](docs/spec/data-schema.md)、[歷年資料匯入](docs/spec/steps/step-3-etl-cloudflare.md)與[空品成因判讀](docs/spec/air-attribution-and-cems.md)。

---

## 本機啟動

建議使用 Node.js 22.12 以上的 22.x 版與 Bun 1.5（與 CI 相同）。用內建資料瀏覽不需要 API 金鑰，也不必建立 `.env.local`。

```bash
git clone https://github.com/mosil/Chronicle-TW.git
cd Chronicle-TW
bun install --frozen-lockfile
bun run dev
```

開啟 `http://localhost:3000`。

### 送出修改前的檢查

```bash
# 單元測試
npx --no-install tsx --test lib/*.test.ts workers/air-cron/src/index.test.ts scripts/check-freshness.test.ts

# 型別、程式碼規範、靜態匯出（產出 out/）
npx --no-install tsc --noEmit
npm run lint
npm run build

# 環團事件連結查核（需要網路）
npm run verify:links

# Worker 型別檢查
(cd workers/air-cron && npm ci --ignore-scripts && npm run typecheck)
```

---

## 部署與資料更新

網站是純靜態匯出，放在 Cloudflare Pages。即時資料由 Cloudflare Workers 定時寫入 R2；任期、年度、環團事件、減煤與短訊隨網站一起部署。

**推送或合併到 `main` 就會自動部署**網站與 Worker，不需要建立版本標籤。

| 時間（臺灣） | 自動執行的工作 |
| :--- | :--- |
| 每小時 15 分 | Worker 同步空品、預報、固定污染源與電力資料到 R2 |
| 每月 1 日 09:30 | Worker 將上個月的測站日統計存到 R2 |
| 每 4 小時 | GitHub Actions 巡檢資料是否過期，異常時開 Issue，恢復後自動結案 |
| 每週一 09:00 | GitHub Actions 採集環團新聞、檢查失效連結，有異動就開 PR 等人審核 |

**任期與年度空品不會自動更新。** 環境部公布整年資料後：

1. 把 2008 年至今**每一年**的檔案放進 `raw_data/<年>/`。程式每次都從頭重算，只放新的一年會出錯。
2. 把新年度的官方年報數值補進 `scripts/air-history-stats.mjs` 的 `OFFICIAL_ANNUAL`。沒補的年份不會核對，也不會提醒。
3. 執行匯入。和年報差距超過容許範圍時，程式不寫檔。

   ```bash
   node scripts/import-moenv-history.mjs --input raw_data --output public/data
   ```

4. 檢查差異後開 PR，合併到 `main` 才會上線。

能源轉型歷年資料的更新方式不同，正式站優先讀 R2，見[電力轉檔規格](docs/spec/steps/step-8-power-etl.md)。

<details>
<summary>自行架設需要的設定</summary>

1. **R2**：建立儲存桶並綁定公開網域，CORS 允許你的網站讀取。
2. **Pages**：建置指令 `npm run build`，輸出目錄 `out`。環境變數設定 `NEXT_PUBLIC_SITE_URL`（網站網址）與 `NEXT_PUBLIC_DATA_BASE_URL`（R2 網址，結尾為 `/data`）。另外要修改三個 `page.tsx` 的 `SITE_URL`、分享圖網址與 `public/sitemap.xml`，否則搜尋引擎會指回 chronicle.tw。
3. **Worker**：根目錄設為 `workers/air-cron`，把 `wrangler.toml` 的 `bucket_name` 改成你的儲存桶名稱，綁定名稱維持 `AIR_DATA`。環境部金鑰 `MOENV_API_KEY` 存成 Cloudflare Secret；本機測試放 `workers/air-cron/.dev.vars`。`wrangler.toml` 已納入版控，不可寫入金鑰或帳號 ID。
4. **建置路徑**：若限定 Worker 的監看路徑，除了 `workers/air-cron/`，也要包含它引用的 `lib/` 與 `scripts/air-history-stats.mjs`。
5. **自動開 PR**：在 GitHub `Settings` → `Actions` → `General` → `Workflow permissions` 勾選 `Allow GitHub Actions to create and approve pull requests`。

另有選用的 [Release Deploy](.github/workflows/release-deploy.yml) 流程，可手動或用 `v*` 標籤觸發；設定 `CF_PAGES_DEPLOY_HOOK` 後才會重新部署網站，不處理 Worker。

部署後打開網站，確認頁首的資料時間已更新。

完整說明見[排程與部署規格](docs/spec/steps/step-3-etl-cloudflare.md)。

</details>

---

## 參與與文件

| 想做的事 | 請看 |
| :--- | :--- |
| 回報資料錯誤、補充事件、貢獻程式 | [CONTRIBUTING.md](CONTRIBUTING.md) |
| 通報資安漏洞（請勿開公開 Issue） | [SECURITY.md](SECURITY.md) |
| 了解架構與各功能規格 | [規格書總覽](docs/spec/README.md) |
| 用 AI 助理協作開發 | [AGENTS.md](AGENTS.md) |
| 新增頁面 | [SEO 規範](docs/spec/seo.md) |
| 新增元件或文案 | [無障礙與長者友善規範](docs/spec/accessibility.md) |

---

## 授權與聲明

- **程式碼與原創插畫**：[MIT License](LICENSE)。第三方套件依各自授權。
- **政府資料**：環境部、台灣電力公司、經濟部能源署等公開資料，依「[政府資料開放授權條款－第 1 版](https://data.gov.tw/license)」使用並註明出處。
- **縣市圖資**：透過 [`taiwan-atlas`](https://github.com/dkaoster/taiwan-atlas) 離線處理。
- **新聞**：只收錄標題、摘要與連結，著作權屬原媒體。
- **非醫療建議**：好空氣分數、AQHI 與等效吸菸支數是科普換算，不能取代醫師診斷。有呼吸道或心血管疾病的人，請依醫師建議。
- **中立**：任期、電廠與環團事件只做資料對照，不代表任何政黨、政治人物或團體的立場。數字以環境部與台電公告為準，發現錯誤請依[貢獻指南](CONTRIBUTING.md)回報，並附上可公開查證的原始網址。
