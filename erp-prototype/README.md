# 拓緯 Toward ERP・單據管理作業（前端原型）

鼎新 ERP 風格的複合式單據管理介面：主從表單（Master-Detail）、前置單據拋轉帶入、即時欄位運算、側邊單據歷程與變更日記簿（Journal Timeline Drawer）。

![單據列表](docs/list.png)

## 執行

```bash
cd erp-prototype
npm install
npm run dev        # http://localhost:5173
npm run build      # 輸出至 dist/（base: './'，可直接放在任意子路徑）
```

## 技術棧

| 類別 | 使用 |
| --- | --- |
| 框架 | React 19 + TypeScript + Vite |
| UI | Tailwind CSS v4 + shadcn/ui（Button、Input、Badge、Table、Dialog、Drawer、Tabs、Label）+ Lucide Icons |
| 表單 | React Hook Form + Zod（`@hookform/resolvers`） |
| 狀態 | Zustand（`persist` 存在 localStorage：單據、日記簿、目前操作人員） |

## 拓緯品牌色

取自拓緯官網（www.relay.com.tw）的 CSS 與 TOWARD 字標，定義在 `src/index.css`，用法如 `bg-toward-navy`、`text-toward-blue`：

| Token | 色碼 | 用途 |
| --- | --- | --- |
| `toward-blue` | `#0014FF` | LOGO 主色：主要強調、目前所在位置、含稅總計 |
| `toward-navy` | `#0B3386` | 官網主色：頂列、表頭、主要按鈕（shadcn `--primary`） |
| `toward-royal` | `#17469E` | 次要藍：按鈕 hover、連結 |
| `toward-cyan` | `#48D6FA` | 官網強調色：拋轉、待驗收、頂列漸層線 |
| `toward-red` | `#B41120` | 警示紅：驗退、檢核錯誤（shadcn `--destructive`） |
| `toward-ink` | `#151515` | 內文 |

## 功能

### 單據流程與拋轉規則

```
報價單 A211 ─┬─▶ 合約訂單 A215 ─▶ 客戶訂單 C221 ─▶ 請購單 P311 ─▶ 採購單 P331 ─▶ 進貨單 P341 ─▶ 進貨驗收單 P345 ─▶ 退貨單/驗退單 P351
             └──────────────────▶ 客戶訂單 C221
```

- 單號格式：`單別-YYYYMMDD流水號`，例如 `C221-20260417001`，存檔時依單據日期自動編號。
- 拋轉可以從兩個方向開始：
  - **拉**：在新增畫面點「前置單據帶入」（或在列表點「由前置單據拋轉新增」），選前置單據並勾選要帶入的明細。
  - **推**：在已確認的單據上點「拋轉」，選要產生的後續單據。
- 拋轉後，來源單據被帶走的明細會結案；明細全部結案時，單據自動變成「已結案」。
- 從銷售跨到採購時（訂單 → 請購），客戶欄位會清空，請重新選擇廠商。
- 進貨單確認後狀態為 **待驗收**，只有這個狀態可以拋轉驗收單。驗收單確認後會回寫進貨單並將其結案。
- 驗收單上沒有驗退的明細會自動結案；有驗退的明細可以拋轉退貨單，帶入的數量就是驗退數量。

### 即時欄位運算

- 小計 = `數量 × 單價 × 折扣率 / 100`，輸入時立即重算。折扣率 100 表示不打折，95 表示 95 折。
- 未稅金額、5% 營業稅、含稅總計即時顯示在單頭右上角與「金額彙總」頁籤。
- 品號可直接輸入或從下拉選擇，系統自動帶入品名、單位與單價（品號主檔在 `src/data/mock.ts`）。
- 驗收單的驗收數量與驗退數量會互相計算：填其中一欄，另一欄自動補到進貨數量。Zod 會檢查兩者加總不超過進貨數量。

### 版本與變更

- 未確認單據可以直接修改，修改內容會以「草稿修改」寫入日記簿。
- 已確認單據是唯讀的。點「變更」修改後存檔，版本號會加一（V1 → V2），每個欄位的「變更前 → 變更後」都會記錄下來。
- 已結案與待驗收的單據不能修改。

### 單據歷程與變更日記簿（右側抽屜）

![日記簿](docs/journal-revision.png)

- **單據關聯**：往前追溯所有前置單據，往後列出所有後續單據，點一下就能切換到該單據。
- **時間軸**：記錄建立、變更、拋轉、確認、驗收，可依類型篩選。變更紀錄附有逐欄位的差異表，關聯單號可以點擊跳轉。

![單據關聯鏈](docs/journal-chain.png)

### 其他

- `Ctrl+S` 儲存。
- 頂列可以切換操作人員，日記簿會記錄是誰做的。
- 「重置範例」會還原內建的範例資料，共兩條流程：無人機/相機（停在待驗收的進貨單），以及拓緯的 Opto-MOSFET、SiC Relay、RF MEMS 產品線。

## 目錄結構

```
src/
├─ types/erp.ts                 # TypeScript 介面 + Zod Schema（DocumentItem / DocumentHeader / JournalEntry）
├─ config/documentTypes.ts      # 單別、拋轉規則、狀態與日記簿樣式
├─ lib/documentLogic.ts         # 小計/稅額運算、單號、拋轉草稿、差異比對、單據關聯鏈
├─ store/erpStore.ts            # Zustand：單據 CRUD、確認/驗收、日記簿寫入、UI 狀態
├─ data/mock.ts                 # 客戶、廠商、品號主檔、範例單據與歷程
└─ components/
   ├─ ui/                       # shadcn/ui 元件（套用拓緯配色）
   ├─ layout/AppShell.tsx       # 頂列 + 模組側欄
   └─ documents/
      ├─ DocumentList.tsx       # 單據列表、狀態統計、流程導覽列
      ├─ DocumentEditor.tsx     # 主從表單（單頭 + 頁籤 + 工具列）
      ├─ ItemsGrid.tsx          # 單身明細格（useFieldArray）
      ├─ TransferDialog.tsx     # 前置單據拋轉帶入視窗
      └─ JournalDrawer.tsx      # 單據歷程與變更日記簿
```

> 分享版：`npm run build:share` 會把 JS/CSS 內嵌成單一 `dist-share/index.html`，可在沙盒網頁中執行（不使用 `window.confirm` 與原生表單送出）。

> 原型說明：資料只存在瀏覽器的 localStorage，沒有後端。要接 API 時，把 `erpStore.ts` 裡的 action 換成 API 呼叫即可，畫面元件不用改。
