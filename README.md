# SplittingGo（揪團分帳）

Next.js Route Handlers（TypeScript、Node.js runtime）部署在 Vercel，資料存在 Supabase Postgres。
前端只呼叫這個 API，API 驗證 LINE 身分與權限後才存取資料庫。

## 開發進度

| 階段 | 內容 | 狀態 |
| --- | --- | --- |
| 1 | 專案骨架、資料表 migration、交易用的 Postgres function、圖片 bucket | 完成 |
| 2 | 共通層（錯誤格式、驗證、分頁）與 LINE 登入 | 完成 |
| 3 | 活動與成員端點 | 完成 |
| 4 | 帳單、帳單圖片、分類、幣別端點 | 完成 |
| 5 | 結算 | 完成 |
| 6 | 部署與實測 | 未開始 |

## 目錄

```
app/api/v1/          Route Handlers（路徑對應 /api/v1/...）
lib/                 伺服器端共用程式
  http.ts            錯誤代碼、統一回應格式、handler 包裝
  validation.ts      JSON 本文與查詢字串驗證（zod）、共用欄位格式
  pagination.ts      cursor 分頁
  db-error.ts        資料庫錯誤轉 API 錯誤
  auth.ts            LINE ID token 驗證、access token 簽發與驗證
  members.ts         成員資料存取
  events.ts          活動的輸入驗證、輸出格式、權限檢查
  event-members.ts   活動成員的輸出格式
  currencies.ts      可選幣別清單
  invite-code.ts     邀請碼產生
  bills.ts           帳單的輸入驗證（均分／自訂）、輸出格式、存取
  bill-images.ts     帳單圖片的上傳網址、存在檢查、簽名讀取網址
  categories.ts      分類樹
  settlement.ts      結算計算（純函式：分數累加、餘數分配、轉帳建議）
supabase/migrations/ 資料庫 migration，依檔名順序套用
supabase/seed.sql    本機用的範例分類
tests/unit/          單元測試（vitest）
tests/db/            資料庫測試（純 SQL，不需要 Docker）
scripts/test-db.sh   建立暫存 Postgres、套用 migration、執行資料庫測試
```

## 資料庫

`supabase/migrations/` 依序建立：

1. `init_schema`：7 張資料表。全部開啟 RLS 且沒有任何政策，前端角色也沒有資料表權限。
2. `functions`：需要整批成功或整批取消的操作。錯誤以代碼字串回報（例如 `LAST_HOST`），API 再轉成 HTTP 錯誤。
   - `create_event`：建立活動，建立者成為主揪，寫入分類。
   - `update_event`：只更新有傳的欄位，可一併取代分類。
   - `delete_event`：活動仍有帳單時回 `EVENT_HAS_BILLS`。
   - `join_event`：憑邀請碼加入已發布的活動，重複加入不會出錯。
   - `set_event_host`、`remove_event_member`：檢查最後一位主揪與帳單紀錄。
   - `save_bill`、`delete_bill`：新增或整筆更新帳單與分攤；只有建立者可改刪。
3. `storage`：私有 bucket `bill-images`，上限 5 MB，只收 JPEG、PNG、WebP。
4. `event_queries`：活動與成員的查詢，集中處理可見性（非成員看不到、草稿只有主揪看得到、邀請碼只給主揪）與排序分頁。
5. `bill_queries`：帳單查詢，分攤明細以 JSON 陣列一起回傳，幣別取自活動。
6. `settlement_data`：一次取齊結算需要的成員、帳單與分攤；計算在 API 進行，結果不寫入資料庫。

資料表層也有保護，即使繞過 API 也不會寫入錯誤資料：

- 付款人、帳單建立者、分攤者都用複合外鍵指向 `event_member`，必須是同一活動的成員，有帳單紀錄的成員無法被刪除。
- 活動有帳單時不能刪除；刪除帳單會一併刪除分攤。
- 活動發布後無法改回未發布；結束時間不可早於開始。
- 幣別設在活動上（預設 TWD），同一活動只有一種幣別；活動已有帳單時不能改幣別。
- 金額為大於 0 的整數（活動幣別的最小單位），分攤金額不可為負，幣別為 3 碼大寫代碼。

### 執行資料庫測試

需要本機安裝 PostgreSQL（`initdb`、`pg_ctl`、`psql`）：

```bash
npm run test:db
```

### 套用到 Supabase

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

Supabase 2026-05-30 後建立的專案不會自動把資料表授權給 `service_role`，由 `20261221000000_service_role_grants.sql` 補上。少了它，`/api/v1/health` 的 `database` 會回 `{"error":"42501"}`。

## 登入

1. 前端以 `liff.getIDToken()` 取得 ID token，呼叫 `POST /api/v1/auth/line`，本文為 `{ "id_token": "..." }`。
2. API 把 ID token 與 `LINE_LOGIN_CHANNEL_ID` 送到 LINE 的 `https://api.line.me/oauth2/v2.1/verify`，以回傳的 `sub` 當作 LINE 使用者 ID，新增或更新成員。
3. API 回傳 8 小時有效的 access token（HS256，只含 member_id）。之後每個請求帶 `Authorization: Bearer <access_token>`。
4. 過期或無效時回 401，前端重新走 LIFF 登入。

## 端點

| 方法 | 路徑 | 權限 |
| --- | --- | --- |
| POST | `/api/v1/auth/line` | 公開 |
| GET | `/api/v1/me` | 登入者 |
| GET / POST | `/api/v1/events` | 登入者 |
| GET | `/api/v1/events/{event_id}` | 成員；未發布時僅主揪 |
| PATCH / DELETE | `/api/v1/events/{event_id}` | 主揪 |
| POST | `/api/v1/events/{event_id}/invite-code` | 主揪 |
| POST | `/api/v1/events/join` | 登入者 |
| GET | `/api/v1/events/{event_id}/members` | 成員 |
| PATCH | `/api/v1/events/{event_id}/members/{member_id}` | 主揪 |
| DELETE | `/api/v1/events/{event_id}/members/{member_id}` | 主揪或本人 |
| GET / POST | `/api/v1/events/{event_id}/bills` | 成員 |
| GET | `/api/v1/bills/{bill_id}` | 成員 |
| PUT / DELETE | `/api/v1/bills/{bill_id}` | 帳單建立者 |
| POST | `/api/v1/events/{event_id}/bill-images` | 成員 |
| GET | `/api/v1/categories` | 登入者 |
| GET | `/api/v1/currencies` | 登入者 |
| GET | `/api/v1/events/{event_id}/settlement` | 成員 |

非成員一律回 404（不透露活動是否存在），是成員但權限不足回 403。

## 結算

`GET /api/v1/events/{event_id}/settlement` 每次即時計算：

1. 加總每人的應分攤金額。均分帳單以「總額 ÷ 人數」的分數（BigInt）累加，不用浮點數，也不先取整。
2. 每人捨去小數，差額為餘數。
3. 有小數的人依已付款由少到多（沒付過款排最前）、再依 member_id 排序，依序各多負擔 1 個最小單位，直到餘數分完。
4. 餘額 = 已付款 − 應分攤；轉帳建議每次讓欠最多的人轉給應收最多的人，最多 n − 1 筆。

帳單異動後，餘數可能改由其他人負擔。不記錄是否已還款。

## 帳單圖片上傳流程

1. `POST /api/v1/events/{event_id}/bill-images`，本文 `{ "content_type": "image/jpeg" }`，取得 `image_path`、`upload_url`、`token`。
2. 前端用 Supabase 的 `storage.from("bill-images").uploadToSignedUrl(image_path, token, file)` 直接上傳（或 PUT 到 `upload_url`），不經過 Vercel。
3. 新增或更新帳單時帶上 `image_path`；API 會確認檔案已上傳且屬於同一活動。
4. 讀取帳單時 `image_url` 是 10 分鐘有效的簽名網址，另附 `image_path`。更換或刪除帳單時，舊圖片會一併刪除。
5. 更新帳單（PUT）時要保留圖片，就把讀到的 `image_path` 原樣送回；送 `null` 或省略會移除圖片。

## 前端（LINE LIFF）

前端與 API 放在同一個 Next.js 專案、同一個網域。網址分工：

- `https://sg.fasteering.com/`：官網（`app/page.tsx`、`app/landing.css`），一般瀏覽器可看，不載入 LIFF。
- `https://sg.fasteering.com/games`：App 本體（`app/games/`），只在 LINE LIFF 裡開啟，全部在瀏覽器端執行。LIFF App 的 Endpoint URL 要設成這個網址。
- `/api/v1`：API，路徑不變。

舊的 App 網址（`/events/*`、`/bills/*`、`/join`、`/help`）與帶 `liff.state` 的根目錄會轉址到 `/games`（`next.config.ts`）。
LIFF 連結 `https://liff.line.me/{LIFF ID}/...` 的路徑是接在 Endpoint URL 後面，所以 Endpoint 改成 `/games` 後，舊的邀請連結與 rich menu 連結都不用改。規格見前端頁面規劃文件。

| 階段 | 內容 | 狀態 |
| --- | --- | --- |
| 1 | 骨架：LIFF 登入、API 呼叫共用層、Tailwind 版面 | 完成 |
| 2 | 我的活動、建立／編輯／發布／刪除活動 | 完成 |
| 3 | 成員分頁、邀請分享（shareTargetPicker）、加入活動 | 完成 |
| 4 | 帳單列表、新增／編輯／明細、圖片上傳 | 完成 |
| 5 | 結算分頁（實測待 LIFF App 建立後進行） | 完成 |

視覺風格「夕陽公路」：顏色定義在 `app/globals.css` 的 `@theme`（`brand` 珊瑚橘、`sun` 暖陽黃、`ink` 深海藍文字、`sand` 米色底、`edge` 邊框、`muted` 次要文字），標題用粉圓體（`@fontsource/huninn`，`font-display`）。揪團卡片做成登機證（`.ticket-stub`），揪團頁與首頁用夕陽漸層（`.bg-sunset`）加山景（`web/components/scenery.tsx`）。

```
app/                 頁面
  page.tsx           我的活動（篩選草稿、分類，捲動載入）
  events/new/        建立活動
  events/[eventId]/  活動首頁（發布、分頁）與 edit/（編輯、刪除）
  events/[eventId]/bills/new/  新增帳單
  bills/[billId]/    帳單明細（建立者可刪除）與 edit/（整筆更新）
  join/              加入揪團：邀請連結或 QR Code（?code=）點開就直接加入
  help/              使用說明
web/                 前端共用程式（只在瀏覽器執行）
  auth.tsx           AuthProvider：LIFF 初始化、換 access token、提供 useSession()
  liff.ts            LIFF SDK 初始化、跳轉登入（防無限迴圈）、檢查 ID token 效期
  api-client.ts      API 呼叫：帶 token、解析 data／next_cursor、401 自動重新登入一次
  errors.ts          錯誤代碼對應的中文說明
  money.ts           金額顯示與輸入換算（依幣別小數位數）
  session.ts         access token 存在 sessionStorage
  hooks.ts           useLoad（單筆）、usePagedList（cursor 分頁）
  event-form.ts      活動表單檢查、送出格式、編輯時只送改過的欄位
  format.ts          日期與活動時間顯示、分類樹攤平
  invite.ts          邀請連結（https://liff.line.me/{LIFF ID}/join?code=）與分享用的 Flex 訊息
  clipboard.ts       複製文字（Clipboard API 不能用時改用選取複製）
  bill-form.ts       帳單表單檢查（均分／自訂合計）、送出格式
  settlement.ts      結算顯示：我的狀態、和自己有關的轉帳排前面
  image.ts           圖片壓縮（超過 1.5 MB 或格式不支援時轉 JPEG）與直接上傳到 Storage
  components/        共用元件（頁面外框、表單欄位、分類選擇、確認視窗、列表載入）
```

登入流程：任何頁面開啟時先 `liff.init()`；未登入就 `liff.login()` 並回到原頁。
有 access token 就直接用，沒有或收到 401 時用 `liff.getIDToken()` 呼叫 `POST /api/v1/auth/line` 換新的；
ID token 已過期或被拒時，登出 LIFF 再重新登入。

邀請：主揪在成員分頁用 `liff.shareTargetPicker` 傳送 Flex 卡片（活動名稱、時間、主揪、加入按鈕），
複製 LIFF 連結，或讓團員用 LINE 掃 QR Code。點開連結就直接加入，不需要再輸入邀請碼。
LIFF App 需要在 LINE Developers 後台開啟 shareTargetPicker。

從 LINE 官方帳號開啟：rich menu 兩格，「建立揪團」連到 `https://liff.line.me/{LIFF ID}/events/new`，
「我的揪團」連到 `https://liff.line.me/{LIFF ID}/`。

## 環境變數

複製 `.env.example` 為 `.env.local` 填入。

伺服器端變數不可加 `NEXT_PUBLIC_` 前綴：

| 變數 | 用途 |
| --- | --- |
| `SUPABASE_URL` | Supabase 專案網址 |
| `SUPABASE_SECRET_KEY` | 伺服器存取資料庫，會略過 RLS |
| `LINE_LOGIN_CHANNEL_ID` | 驗證 LINE ID token |
| `SESSION_JWT_SECRET` | 簽發 access token |

前端公開設定（會打包進網頁）：

| 變數 | 用途 |
| --- | --- |
| `NEXT_PUBLIC_LIFF_ID` | LINE Developers 後台 LIFF App 的 LIFF ID |

### 部署檢查

`GET /api/v1/health` 不需登入，用來確認部署是否設定完成。只回報環境變數「有沒有設」，以及能否連上資料庫（呼叫 `event_access`）與 Storage bucket `bill-images`；錯誤只回代碼，不回訊息或任何值。全部正常回 200，否則回 503。

```json
{ "data": { "ok": true, "checks": { "env": { "SUPABASE_URL": true, "SUPABASE_SECRET_KEY": true, "LINE_LOGIN_CHANNEL_ID": true, "SESSION_JWT_SECRET": true }, "database": "ok", "storage": "ok" } } }
```

## 指令

```bash
npm run dev        # 本機開發
npm run typecheck  # TypeScript 檢查
npm run build      # 正式建置
npm test           # 單元測試
npm run test:db    # 資料庫測試
```
