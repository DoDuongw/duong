# PHÂN TÍCH TOÀN DIỆN DỰ ÁN MEDREMINDER (BACKEND + MOBILE)

> Tài liệu này phân tích **từng file mã nguồn**, **từng quy trình chức năng** và **kịch bản để một người thử (tester) đi kiểm tra từng chức năng**, luôn kèm **đường dẫn file + số dòng + trích dẫn lệnh code**.
>
> Phạm vi: `backend/` (43 file cấu hình, core, route, service, model, script, template) và `mobile/` (72 file cấu hình, app, service, store, hook, util, component, màn hình). Tài liệu gốc (`docs/`, `README.md`, `render.yaml`) được đối chiếu để làm rõ mục đích và điểm lệch giữa tài liệu với code hiện tại.
>
> Ngày lập: 24/12/2026. Không có file mã nguồn nào bị sửa khi lập tài liệu này.

---

## MỤC LỤC

| Phần | Nội dung |
|---|---|
| Phần 0 | Tổng quan kiến trúc, lệnh khởi chạy, biến môi trường, cấu trúc response |
| Phần I | Backend: cấu hình, entry, config, middleware, utils, cron, 15 model, 6 script |
| Phần II | Backend: 9 route (43 endpoint), 4 service, 2 template email |
| Phần III | Mobile: cấu hình, config, types, theme, 8 service, 3 store, 4 hook, 7 util, 16 component |
| Phần IV | Mobile: 22 màn hình Expo Router |
| Phần V | Quy trình từng chức năng (end-to-end, trích dẫn file/đường dẫn/lệnh code) |
| Phần VI | Kịch bản tester đi từng chức năng (có lệnh, trích dẫn, kết quả mong đợi) |
| Phần VII | Điểm lệch tài liệu/code và các lỗi tiềm ẩn đã phát hiện |

---

## PHẦN 0 — TỔNG QUAN KIẾN TRÚC VÀ CÁCH CHẠY

### 0.1 Kiến trúc tổng thể

```
Mobile (Expo Router / React Native / Web PWA)          Backend (Express + TypeScript)
┌────────────────────────────────────────────┐         ┌──────────────────────────────────────┐
│ src/app/**       22 màn hình UI            │  HTTPS  │ src/may_chu.ts → src/ung_dung.ts     │
│ src/store/xac_thuc.tsx   AuthProvider      │ ──────► │ /api/v1/* (9 router, 43 endpoint)    │
│ src/services/api.ts      Axios + Bearer    │ ◄────── │ middlewares/xac_thuc.ts (Firebase)   │
│ src/services/diem_cuoi.ts 40+ hàm endpoint│  JSON   │ services/*.ts (nghiệp vụ, push, mail)│
│ src/services/firebase.ts Firebase Auth    │         │ jobs/lap_lich.ts (3 cron)            │
│ src/services/thong_bao.ts FCM/Expo/local  │         │ models/*.ts (Mongoose, 12 collection)│
└────────────────────────────────────────────┘         └───────────────┬──────────────────────┘
                        │                                              │
                        └──── Firebase Auth (ID token) ────────────────┤
                                                                       ├─ MongoDB
                                                                       ├─ Firebase Admin (FCM, link email)
                                                                       └─ SMTP Nodemailer (mail xác minh)
```

- **Danh tính**: Firebase Auth là nguồn duy nhất của `uid` + ID token; backend xác thực token qua `admin.auth().verifyIdToken(token)` tại `backend/src/config/firebase.ts:84-93`.
- **Dữ liệu**: MongoDB với 12 collection tên tiếng Việt (`nguoi_dung`, `thuoc`, `lich_uong_thuoc`, `lan_uong_thuoc`, ...), ánh xạ alias Anh↔Việt tại `backend/src/models/ban_do_truong.ts`.
- **Đường dẫn API**: tất cả route có prefix `/api/v1` (`backend/src/ung_dung.ts:46-55`); health check công khai tại `GET /health` (`:29-35`); ảnh tĩnh tại `/uploads` (`:44`).
- **Envelope response**: thành công `ok(res, data, status = 200)` → `{ success: true, data }` (`backend/src/middlewares/xu_ly_loi.ts:46-48`); lỗi → `{ success: false, error: { code, message } }` (`:4-44`).

### 0.2 Lệnh khởi chạy (trích từ `backend/package.json:5-16`, `mobile/package.json:35-41`)

```powershell
# 1) Backend (tại D:\duong\backend)
npm install
npm run dev          # ts-node-dev --respawn --transpile-only src/may_chu.ts → http://0.0.0.0:3000
# Hoặc bản build / Render:
npm run build        # tsc -p tsconfig.json
npm start            # node dist/may_chu.js

# Kiểm tra backend sống:
Invoke-RestMethod http://localhost:3000/health

# 2) Mobile (tại D:\duong\mobile)
npm install
npx expo start -c    # quét QR / chạy emulator / web
npm run web          # expo start --web

# 3) Chạy 2 emulator Android cùng lúc (đã tạo 2 AVD khác tên):
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -list-avds
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Medium_Phone_API_37.0
# terminal thứ 2:
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Medium_Phone_API_37.0_2
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices

# 4) Lệnh vận hành DB / quản trị (backend/package.json:10-16)
npm run admin:grant              # ts-node src/scripts/cap_quyen_admin.ts
npm run db:backup                # node scripts/sao_luu_mongo.js
npm run db:clean-orphans         # dry-run
npm run db:clean-orphans:apply   # áp dụng xóa bản ghi mồ côi
npm run db:sync-indexes          # build + node dist/scripts/dong_bo_index.js
npm run lint                     # tsc --noEmit
```

### 0.3 Biến môi trường bắt buộc (`backend/.env.example`, `backend/src/config/moi_truong.ts`)

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/medreminder
PORT=3000
TZ_DEFAULT=Asia/Ho_Chi_Minh
FIREBASE_SERVICE_ACCOUNT_PATH=serviceAccountKey.json   # ưu tiên hơn 3 biến rời
FIREBASE_PROJECT_ID= / FIREBASE_CLIENT_EMAIL= / FIREBASE_PRIVATE_KEY=
ENABLE_CRON=true
DOSE_GENERATION_DAYS=7
RELATIVE_ALERT_AFTER_MINUTES=10
WELLNESS_CHECK_AFTER_MINUTES=10
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<gmail>
SMTP_PASS=<Gmail App Password 16 ký tự>
MAIL_FROM="..."          # ⚠ backend/.env hiện đặt SMTP_FROM (sai key, code đọc MAIL_FROM)
APP_PUBLIC_URL=https://duong-mobile.vercel.app
```

Mobile: `EXPO_PUBLIC_API_BASE_URL` (phải kết thúc `/api/v1`, ưu tiên cao nhất) hoặc tự phát hiện IP LAN / mặc định theo môi trường tại `mobile/src/config/index.ts:85-90`.

> **Lưu ý thực tế về mail xác minh**: lỗi `535 BadCredentials` từng xảy ra do `SMTP_PASS` dùng mật khẩu Gmail thường hoặc App Password cũ đã bị xóa. Phải tạo App Password mới và cập nhật `backend/.env` rồi khởi động lại backend trước khi test T02/T03 (xem Phần VI).

---

# PHẦN I — PHÂN TÍCH TỪNG FILE / BACKEND CORE



# BÁO CÁO PHÂN TÍCH CHI TIẾT BACKEND & TÀI LIỆU GỐC — `D:\duong`

> Phạm vi: **43 file** (đã đọc toàn bộ, không sửa đổi bất kỳ file nào). Tổng số dòng đã đọc ≈ 2.800 dòng.
> Cấu trúc mỗi mục: `đường dẫn` → **Vai trò** → **Chi tiết/Logic chính** → **Trích dẫn code (dòng X-Y)**.

---

## 0. Bảng tổng hợp nhanh (43 file)

| # | File | Số dòng | Vai trò tóm tắt |
|---|---|---:|---|
| 1 | `backend/package.json` | 39 | Scripts khởi chạy, dependencies |
| 2 | `backend/tsconfig.json` | 18 | Cấu hình TypeScript → `dist/` |
| 3 | `backend/.env.example` | 35 | Mẫu biến môi trường (Mongo, Firebase, Cron, SMTP) |
| 4 | `backend/src/may_chu.ts` | 20 | Entry point: nạp `.env`, init DB, cron, listen |
| 5 | `backend/src/ung_dung.ts` | 59 | Khởi tạo Express, mount routers, `/health`, `/uploads` |
| 6 | `backend/src/config/moi_truong.ts` | 40 | Validate & parse `process.env` bằng Zod |
| 7 | `backend/src/config/ket_noi_db.ts` | 13 | Kết nối/ngắt Mongoose, bật `translateAliases` |
| 8 | `backend/src/config/firebase.ts` | 202 | Firebase Admin: auth, FCM, link xác minh/reset, user admin |
| 9 | `backend/src/middlewares/xac_thuc.ts` | 141 | `authMiddleware` + các guard `require*` + helpers |
| 10 | `backend/src/middlewares/truy_cap_nguoi_than.ts` | 60 | `resolveOwnerAccess` (phân quyền đọc/ghi hộ) |
| 11 | `backend/src/middlewares/xu_ly_loi.ts` | 48 | `errorHandler`, `ok()` |
| 12 | `backend/src/utils/ho_so.ts` | 33 | Chuẩn hoá SĐT VN, email nội bộ `@med.local` |
| 13 | `backend/src/utils/loi.ts` | 21 | `ApiError` + factory lỗi HTTP |
| 14 | `backend/src/utils/nhan_thong_bao.ts` | 29 | Nhãn tiếng Việt cho mã lỗi push |
| 15 | `backend/src/utils/nhat_ky_he_thong.ts` | 15 | `writeAudit()` ghi audit log |
| 16 | `backend/src/utils/thoi_gian.ts` | 75 | Chuyển đổi giờ địa phương ↔ UTC, ngày địa phương |
| 17 | `backend/src/utils/tuy_chon.ts` | 38 | Đọc cài đặt snooze từ `users.tuy_chon` |
| 18 | `backend/src/jobs/lap_lich.ts` | 25 | 3 lịch `node-cron` |
| 19 | `backend/src/models/index.ts` | 5 | `initDb()` |
| 20 | `backend/src/models/ban_do_truong.ts` | 206 | Bản đồ collection/field Anh ↔ Việt |
| 21 | `backend/src/models/tro_giup_schema.ts` | 64 | `vnSchema`, `objectId`, `makeTransform` (alias) |
| 22 | `backend/src/models/NguoiDung.ts` | 88 | Model người dùng |
| 23 | `backend/src/models/Thuoc.ts` | 58 | Model thuốc |
| 24 | `backend/src/models/LichUongThuoc.ts` | 55 | Model lịch uống |
| 25 | `backend/src/models/LanUongThuoc.ts` | 79 | Model lần uống (occurrence) |
| 26 | `backend/src/models/KetNoiNguoiThan.ts` | 83 | Model kết nối người thân |
| 27 | `backend/src/models/LoiMoiNguoiThan.ts` | 39 | Model mã mời |
| 28 | `backend/src/models/NhatKySucKhoe.ts` | 85 | Model nhật ký sức khỏe |
| 29 | `backend/src/models/ThietBi.ts` | 45 | Model thiết bị/FCM token |
| 30 | `backend/src/models/NhatKyThongBao.ts` | 54 | Model log gửi push (chống trùng) |
| 31 | `backend/src/models/LichSuThongBao.ts` | 68 | Model lịch sử thông báo hiển thị |
| 32 | `backend/src/models/NhatKyHeThong.ts` | 36 | Model audit log |
| 33 | `backend/src/models/PhienBanLich.ts` | 46 | Model snapshot phiên bản lịch |
| 34 | `backend/scripts/sao_luu_mongo.js` | 46 | Backup EJSON toàn DB |
| 35 | `backend/scripts/don_dep_du_lieu_mo_coi.js` | 119 | Dọn bản ghi mồ côi (dry-run / `--apply`) |
| 36 | `backend/scripts/sua_truong_ky_thuat.js` | 25 | Sửa 4 field kỹ thuật bị đổi nhầm |
| 37 | `backend/src/scripts/cap_quyen_admin.ts` | 106 | CLI cấp/đổi vai trò |
| 38 | `backend/src/scripts/doi_ten_db.ts` | 122 | Migration đổi tên collection/field sang tiếng Việt |
| 39 | `backend/src/scripts/dong_bo_index.ts` | 50 | `syncIndexes()` cho 12 model |
| 40 | `README.md` | 231 | Hướng dẫn cài đặt, chạy, biến môi trường, triển khai |
| 41 | `render.yaml` | 34 | Cấu hình deploy API lên Render |
| 42 | `docs/TEST_PLAN.md` | 460 | Kế hoạch & kết quả kiểm thử (B/N/S/U, đợt 1–11) |
| 43 | `docs/API_SPEC.md` | 313 | Đặc tả endpoint, phân quyền, yêu cầu kỹ thuật |

---

## 1. Cấu hình dự án & khởi chạy

### `backend/package.json` (39 dòng)
**Vai trò:** Khai báo package, **toàn bộ lệnh khởi chạy/vận hành**, dependency runtime & dev.

**Chi tiết/Logic chính:**
- **Lệnh khởi chạy chính:**
  - `npm run dev` → `ts-node-dev --respawn --transpile-only src/may_chu.ts` (tự reload khi sửa code).
  - `npm run build` → `tsc -p tsconfig.json` (biên dịch `src/` → `dist/`).
  - `npm start` → `node dist/may_chu.js` (dùng trên Render).
  - `npm run lint` → `tsc --noEmit`.
- **Lệnh quản trị & DB:**
  - `admin:grant` / `role:set` → `ts-node src/scripts/cap_quyen_admin.ts`.
  - `db:backup` → `node scripts/sao_luu_mongo.js`.
  - `db:clean-orphans` / `db:clean-orphans:apply` → script dọn mồ côi (có/không `--apply`).
  - `db:sync-indexes` → `npm run build && node dist/scripts/dong_bo_index.js`.
- **Dependencies:** `express ^4.19.2`, `mongoose ^8.7.0`, `firebase-admin ^12.6.0`, `nodemailer ^10.6.3`, `node-cron ^3.0.3`, `zod ^3.23.8`, `multer ^2.5.0`, `cors`, `dotenv`.
- **Lưu ý:** không có script `test` trong `package.json` dù `TEST_PLAN.md` có nhắc `npm test` (9 suite Jest) — mã test không nằm trong repo hiện tại.

**Trích dẫn code (dòng 1-39):**
```json
  "scripts": {
    "dev": "ts-node-dev --respawn --transpile-only src/may_chu.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/may_chu.js",
    "admin:grant": "ts-node src/scripts/cap_quyen_admin.ts",
    "role:set": "ts-node src/scripts/cap_quyen_admin.ts",
    "db:backup": "node scripts/sao_luu_mongo.js",
    "db:clean-orphans": "node scripts/don_dep_du_lieu_mo_coi.js",
    "db:clean-orphans:apply": "node scripts/don_dep_du_lieu_mo_coi.js --apply",
    "db:sync-indexes": "npm run build && node dist/scripts/dong_bo_index.js",
    "lint": "tsc --noEmit"
  },
```
(dòng 5-16); dependencies dòng 17-28, devDependencies dòng 29-38.

---

### `backend/tsconfig.json` (18 dòng)
**Vai trò:** Cấu hình biên dịch TypeScript (CommonJS, ES2021, strict).

**Chi tiết/Logic chính:**
- `rootDir: "src"`, `outDir: "dist"` → `dist/may_chu.js`, `dist/scripts/*.js` (khớp `npm start` và `db:sync-indexes`).
- `strict: true`, `esModuleInterop: true`, `skipLibCheck: true`, `resolveJsonModule: true`, `sourceMap: true`, `declaration: false`.
- `include: ["src/**/*"]`, `exclude: ["node_modules", "dist"]`.

**Trích dẫn code (dòng 2-17):**
```json
    "target": "ES2021",
    "module": "commonjs",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    ...
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
```

---

### `backend/.env.example` (35 dòng)
**Vai trò:** Mẫu biến môi trường đầy đủ cho môi trường phát triển/deploy.

**Chi tiết/Logic chính (đặc biệt SMTP/Firebase/Cron):**
- **Môi trường:** `NODE_ENV=development`, `PORT=3000`, `TZ_DEFAULT=Asia/Ho_Chi_Minh`.
- **MongoDB:** `MONGODB_URI=mongodb://127.0.0.1:27017/medreminder`.
- **Firebase (2 cách, theo comment "Spark plan"):** (1) 3 biến rời `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`; (2) `FIREBASE_SERVICE_ACCOUNT_PATH` trỏ tới file JSON service account trong `backend/`.
- **Cron:** `ENABLE_CRON=true`, `DOSE_GENERATION_DAYS=7`, `RELATIVE_ALERT_AFTER_MINUTES=10`, `WELLNESS_CHECK_AFTER_MINUTES=10`.
- **CORS:** `CORS_ORIGIN=*`.
- **SMTP / Email:** `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM="Ung dung ... <no-reply@example.com>"`, `APP_PUBLIC_URL=https://duong-mobile.vercel.app` (URL web để Firebase quay về sau khi bấm link trong email).

**Trích dẫn code (dòng 1-35):**
```dotenv
# Firebase (Email/Mật khẩu — Spark plan; xem README)
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
# Cách 2 (dễ hơn): đặt file JSON service account vào backend/ rồi điền tên file
FIREBASE_SERVICE_ACCOUNT_PATH=

# Cron
ENABLE_CRON=true
DOSE_GENERATION_DAYS=7
RELATIVE_ALERT_AFTER_MINUTES=10
WELLNESS_CHECK_AFTER_MINUTES=10

# Email (Nodemailer) - gui mail xac minh/dat lai mat khau bang mau HTML cua du an
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
MAIL_FROM="Ung dung Nhac lich uong thuoc & theo doi suc khoe danh cho nguoi gia <no-reply@example.com>"
APP_PUBLIC_URL=https://duong-mobile.vercel.app
```
(dòng 9-35).

---

### `backend/src/may_chu.ts` (20 dòng)
**Vai trò:** Điểm khởi động (entry point) của server.

**Chi tiết/Logic chính:**
- `import 'dotenv/config'` **phải đứng đầu file** để nạp `backend/.env` trước khi `config/moi_truong.ts` parse `process.env`.
- Thứ tự khởi động: `await initDb()` → `startJobs()` → `createApp()` → `app.listen(env.PORT, '0.0.0.0')`.
- Lỗi khởi động → log + `process.exit(1)`.

**Trích dẫn code (dòng 1-20):**
```ts
// Nạp biến môi trường từ backend/.env TRƯỚC khi đọc config (phải đứng đầu file)
import 'dotenv/config';
...
async function main() {
  await initDb();
  startJobs();
  const app = createApp();
  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`Backend chạy tại http://0.0.0.0:${env.PORT} ...`);
  });
}
main().catch((err) => { console.error('Không khởi động được server:', err); process.exit(1); });
```

---

### `backend/src/ung_dung.ts` (59 dòng)
**Vai trò:** Lắp ráp ứng dụng Express: CORS, JSON parser, `/health`, static `/uploads`, auth global, 9 router, error handler.

**Chi tiết/Logic chính:**
- `app.set('trust proxy', 1)` để `req.protocol` là `https` sau reverse proxy (Render/Railway/Vercel), tránh mixed content cho URL ảnh upload.
- `cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') })`, `express.json({ limit: '1mb' })`.
- **`GET /health` (public)** trả `{ status:'ok', uptime, db: mongoose.connection.readyState, firebase: isFirebaseReady(), firebaseProjectId }`.
- `app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: '7d' }))` — ảnh thuốc lưu cục bộ, đường dẫn tính từ `__dirname` để không phụ thuộc `cwd`.
- **`app.use('/api/v1', authMiddleware)`** gắn `req.user`Cho mọi route dưới `/api/v1` (không chặn ở đây; route tự quyết định 401/403).
- Mount 9 router: `/users`, `/medications`, `/doses`, `/history`, `/health-logs`, `/notifications`, `/uploads`, `/family`, `/admin`.
- `app.use(errorHandler)` ở cuối.

**Trích dẫn code (dòng 22-58):**
```ts
  app.set('trust proxy', 1);
  app.use(cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') }));
  app.use(express.json({ limit: '1mb' }));
  app.get('/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok', uptime: process.uptime(),
      db: mongoose.connection.readyState, firebase: isFirebaseReady(),
      firebaseProjectId: getFirebaseProjectId() } });
  });
  app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: '7d' }));
  app.use('/api/v1', authMiddleware);
  app.use('/api/v1/users', usersRouter);
  ...
  app.use('/api/v1/admin', adminRouter);
  app.use(errorHandler);
```

---

## 2. `backend/src/config/*.ts` (3 file)

### `backend/src/config/moi_truong.ts` (40 dòng)
**Vai trò:** Định nghĩa schema Zod và export `env` đã parse/ép kiểu từ `process.env`.

**Chi tiết/Logic chính:**
- `NODE_ENV` enum `development|test|production` (mặc định `development`), `PORT` coerce số `3000`, `TZ_DEFAULT` `Asia/Ho_Chi_Minh`, `MONGODB_URI` mặc định local `medreminder`.
- 4 biến Firebase đều `optional()`; comment ghi rõ `FIREBASE_SERVICE_ACCOUNT_PATH` **ưu tiên hơn 3 biến rời**.
- `ENABLE_CRON`: `.transform(v => v !== 'false').default('true')` → chỉ tắt khi set chuỗi `'false'`.
- `DOSE_GENERATION_DAYS` = 7; `RELATIVE_ALERT_AFTER_MINUTES` = 10 (comment dẫn `NOTIFICATION_PLAN §3.4`); `WELLNESS_CHECK_AFTER_MINUTES` = 10.
- `CORS_ORIGIN` = `'*'`; `SMTP_HOST/PORT/SECURE/USER/PASS`, `MAIL_FROM` optional; `SMTP_SECURE` transform `v === 'true'`.
- `APP_PUBLIC_URL` mặc định `https://duong-mobile.vercel.app`.
- `env = envSchema.parse(process.env)` → throw ngay nếu sai kiểu.

**Trích dẫn code (dòng 3-40):**
```ts
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  TZ_DEFAULT: z.string().default('Asia/Ho_Chi_Minh'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/medreminder'),
  FIREBASE_PROJECT_ID: z.string().optional(),
  ...
  ENABLE_CRON: z.string().transform((v) => v !== 'false').default('true'),
  DOSE_GENERATION_DAYS: z.coerce.number().default(7),
  RELATIVE_ALERT_AFTER_MINUTES: z.coerce.number().default(10),
  WELLNESS_CHECK_AFTER_MINUTES: z.coerce.number().default(10),
  CORS_ORIGIN: z.string().default('*'),
  SMTP_HOST: z.string().optional(), SMTP_PORT: z.coerce.number().optional(),
  SMTP_SECURE: z.string().transform((v) => v === 'true').optional(),
  SMTP_USER: z.string().optional(), SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  APP_PUBLIC_URL: z.string().default('https://duong-mobile.vercel.app'),
});
export const env: Env = envSchema.parse(process.env);
```
> ⚠️ **Điểm cần lưu ý (khác biệt tài liệu):** `moi_truong.ts` mặc định `RELATIVE_ALERT_AFTER_MINUTES=10`, trong khi `docs/TEST_PLAN.md` §7.11 (dòng 300, 316) ghi mặc định **15** và tên file cũ `backend/src/config/env.ts`; trên thực tế code hiện tại dùng **10** (trừ khi ghi đè trong `backend/.env`).

---

### `backend/src/config/ket_noi_db.ts` (13 dòng)
**Vai trò:** Kết nối / ngắt kết nối MongoDB qua Mongoose.

**Chi tiết/Logic chính:**
- `connectDb(uri?: string)`: đích = `uri ?? env.MONGODB_URI`; **bật `mongoose.set('translateAliases', true)`** → cho phép query/projection/update dùng tên alias tiếng Việt, tự dịch sang tên field thật trong MongoDB.
- `disconnectDb()`.

**Trích dẫn code (dòng 4-13):**
```ts
export async function connectDb(uri?: string): Promise<void> {
  const target = uri ?? env.MONGODB_URI;
  // Cho phép query/projection/update dùng alias tiếng Việt, tự dịch sang tên field thật trong MongoDB.
  mongoose.set('translateAliases', true);
  await mongoose.connect(target);
}
export async function disconnectDb(): Promise<void> { await mongoose.disconnect(); }
```

---

### `backend/src/config/firebase.ts` (202 dòng)
**Vai trò:** Khởi tạo Firebase Admin (2 chiến lược credential), cung cấp toàn bộ hàm xác thực/quản trị tài khoản/lấy link email/FCM.

**Biến/constant & trạng thái:** `initialized: boolean`, `loadedProjectId: string | null`, `interface ServiceAccountJson { project_id?, client_email?, private_key? }`.

**Chi tiết/Logic chính:**
- `resolveServiceAccountPath(filePath)` (dòng 17-21): ưu tiên `path.resolve(process.cwd(), filePath)`, nếu không có thì `path.resolve(__dirname, '../..', filePath)` (gốc `backend/`).
- `initFromServiceAccountFile(filePath)` (dòng 27-49): đọc JSON, kiểm tra đủ `project_id/client_email/private_key`, gọi `admin.initializeApp({ credential: admin.credential.cert(...) })`, lưu `loadedProjectId`, log `[firebase] Đã nạp service account từ ...`; lỗi → log + `false`.
- `initFirebase()` (dòng 51-72): **ưu tiên `env.FIREBASE_SERVICE_ACCOUNT_PATH`** (nếu set thì dùng Cách 2 và `return` ngay, **không** fallback sang 3 biến rời nếu file lỗi); nếu không, cần cả 3 biến `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` với `privateKey.replace(/\\n/g, '\n')`.
- `getMessagingOrNull()` (78-82): gọi `initFirebase()`, trả `admin.messaging()` hoặc `null` để tầng thông báo tự xử lý.
- `verifyIdToken(token)` (84-93): nếu chưa init → throw Error có `code='FIREBASE_NOT_CONFIGURED'`; ngược lại `admin.auth().verifyIdToken(token)` → `{ uid, emailVerified }`.
- `isFirebaseReady()`, `getFirebaseProjectId()` (96-105): dùng cho `/health`.
- `requireAuth()` (107-115): guard ném `FIREBASE_NOT_CONFIGURED`.
- Các hàm quản trị:
  - `setFirebaseUserDisabled(uid, disabled)` (118-120) → `updateUser(uid, { disabled })` (chặn đăng nhập lại).
  - `revokeFirebaseRefreshTokens(uid)` (123-125) → thu hồi refresh token (ID token tối đa 1h).
  - `getFirebaseUserByEmail(email)` (128-136) & `getFirebaseUserByUid(uid)` (138-148): trả `null` nếu `auth/user-not-found`.
  - `generateVerificationLink(email, continueUrl)` (150-155) & `generatePasswordResetLink(email, continueUrl)` (157-162): `handleCodeInApp: false` → link mở web.
  - `getFirebaseUserDetails(uids)` (169-190): batch **tối đa 100 uid** qua `auth.getUsers`, khởi tạo sẵn `{ email:null, emailVerified:false }`, fallback nếu lỗi.
  - `deleteFirebaseUser(uid)` (192-202): bỏ qua `auth/user-not-found`, lỗi khác → `serviceUnavailable('Không thể xóa tài khoản xác thực Firebase')`.

**Trích dẫn code (dòng 51-93):**
```ts
function initFirebase(): void {
  if (initialized) return;
  if (env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    initialized = initFromServiceAccountFile(env.FIREBASE_SERVICE_ACCOUNT_PATH);
    return;
  }
  if (env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
    admin.initializeApp({ credential: admin.credential.cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }) });
    loadedProjectId = env.FIREBASE_PROJECT_ID; initialized = true;
  }
}
export async function verifyIdToken(token: string): Promise<{ uid: string; emailVerified?: boolean }> {
  initFirebase();
  if (!initialized) {
    const err = new Error('Firebase Admin chưa được cấu hình');
    (err as Error & { code?: string }).code = 'FIREBASE_NOT_CONFIGURED';
    throw err;
  }
  const decoded = await admin.auth().verifyIdToken(token);
  return { uid: decoded.uid, emailVerified: !!(decoded as any).email_verified };
}
```

---

## 3. `backend/src/middlewares/*.ts` (3 file) — TRỌNG TÂM XÁC THỰC

### `backend/src/middlewares/xac_thuc.ts` (141 dòng)
**Vai trò:** Xác thực Firebase ID token, gắn `req.user`, và toàn bộ các middleware/helper phân quyền.

**Interface & hằng số:**
- `AuthUser` (dòng 7-17): `{ uid, userId?, timezone, role?, isAdmin? }`; mở rộng `Express.Request.user?` qua `declare global` (dòng 19-26).
- `FIREBASE_NOT_CONFIGURED_MESSAGE` (28-29): `'Máy chủ chưa cấu hình Firebase Admin — điền FIREBASE_* trong backend/.env'`.

**Chi tiết/Logic chính:**
1. **`authMiddleware` (dòng 37-76)** — mount global tại `/api/v1`:
   - Không có `Authorization: Bearer ...` → `next()` **không gắn user** (route tự trả 401).
   - Có token → `verifyIdToken(token)` → `NguoiDung.findOne({ firebase_uid: uid })`.
   - **Kiểm tra khoá tài khoản (48-51):** nếu `user?.thoi_gian_vo_hieu_hoa` → `next(forbidden('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.'))` → **403 cho mọi API, kể cả `/users/me/sync`**, token cũ vô hiệu ngay.
   - **Đồng bộ email verified (53-59):** nếu `emailVerified && !user.thoi_gian_xac_minh_email` → fire-and-forget `NguoiDung.updateOne(...)` + cập nhật in-memory (không chặn request nếu lỗi).
   - Gắn `req.user` (60-66): `userId` chỉ có khi đã có bản ghi (lần đăng nhập đầu tiên **chưa có** → phải gọi `POST /users/me/sync`); `timezone: user?.mui_gio || env.TZ_DEFAULT`; `role: user.vai_tro ?? 'user'`; `isAdmin: true` **chỉ khi** `user.vai_tro === 'admin'` (không gắn `false` để giữ dạng cũ).
   - Catch lỗi (68-75): `FIREBASE_NOT_CONFIGURED` → `next(unauthenticated(...))` (401 kèm hướng dẫn sửa `.env`); mọi lỗi token khác (sai/hết hạn) → `next()` không gắn user → route trả 401.
2. **`requireFirebaseAuthMiddleware` (79-85):** chỉ cần `req.user` tồn tại (token hợp lệ, **chưa cần bản ghi DB**) → dùng riêng cho `POST /users/me/sync`; thiếu → `unauthenticated()`.
3. **`currentUserId(req)` (92-96):** nơi duy nhất chuyển `req.user?.userId` từ optional → `string`; thiếu → `throw unauthenticated()`.
4. **`currentTimezone(req)` (99-101)**, **`currentUserRole(req)` (104-106)** (mặc định `'user'`).
5. **`requireAuthMiddleware` (109-115):** bắt buộc `req.user?.userId` (đã sync hồ sơ); thiếu → 401.
6. **`requireStaffMiddleware` (118-128):** cần `userId` + (`role === 'manager' || role === 'admin' || isAdmin`), sai → `403 'Chỉ quản lý hoặc quản trị viên mới được truy cập'`.
7. **`requireAdminMiddleware` (131-141):** cần `userId` + (`isAdmin || role === 'admin'`), sai → `403 'Chỉ quản trị viên mới được thực hiện thao tác này'`.

**Trích dẫn code (dòng 37-85):**
```ts
export async function authMiddleware(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) { next(); return; }
  const token = header.slice(7);
  try {
    const { uid, emailVerified } = await verifyIdToken(token);
    const user = await NguoiDung.findOne({ firebase_uid: uid });
    if (user?.thoi_gian_vo_hieu_hoa) {
      next(forbidden('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.')); return;
    }
    if (user && emailVerified && !user.thoi_gian_xac_minh_email) { ... }
    req.user = {
      uid,
      userId: user ? user._id.toString() : undefined,
      timezone: user?.mui_gio || env.TZ_DEFAULT,
      ...(user ? { role: user.vai_tro ?? 'user' } : {}),
      ...(user?.vai_tro === 'admin' ? { isAdmin: true } : {}),
    };
    next();
  } catch (err) {
    if ((err as { code?: string }).code === 'FIREBASE_NOT_CONFIGURED') {
      next(unauthenticated(FIREBASE_NOT_CONFIGURED_MESSAGE)); return;
    }
    next();
  }
}
export function requireFirebaseAuthMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) { next(unauthenticated()); return; }
  next();
}
```

**Trích dẫn code guard (dòng 109-141):**
```ts
export function requireAuthMiddleware(...) { if (!req.user?.userId) { next(unauthenticated()); return; } next(); }
export function requireStaffMiddleware(...) {
  if (!req.user?.userId) { next(unauthenticated()); return; }
  if (req.user.role !== 'manager' && req.user.role !== 'admin' && !req.user.isAdmin) {
    next(forbidden('Chỉ quản lý hoặc quản trị viên mới được truy cập')); return;
  }
  next();
}
export function requireAdminMiddleware(...) {
  if (!req.user?.userId) { next(unauthenticated()); return; }
  if (!req.user.isAdmin && req.user.role !== 'admin') {
    next(forbidden('Chỉ quản trị viên mới được thực hiện thao tác này')); return;
  }
  next();
}
```

---

### `backend/src/middlewares/truy_cap_nguoi_than.ts` (60 dòng)
**Vai trò:** **Phân quyền truy cập hồ sơ (M07 / `?ownerId=`)** — xác định "chủ hồ sơ" mà request được phép đọc/ghi.

**Interface:** `OwnerAccess { ownerId, timezone, isRelative }`.

**Chi tiết/Logic chính (`resolveOwnerAccess(req, opts)` dòng 27-60):**
- `callerId = currentUserId(req)` (bắt buộc đã qua `requireAuthMiddleware`).
- `requested` = `req.query.ownerId` nếu có,否则 `opts.fallbackOwnerId ?? callerId` (dùng cho `GET /doses/:id` suy chủ hồ sơ từ chính lần uống).
- Nếu `requested === callerId` → toàn quyền, `timezone = currentTimezone(req)`, `isRelative = false`.
- Nếu `requested` không phải ObjectId hợp lệ → `403 'Không có quyền truy cập dữ liệu này'` (**không lộ sự tồn tại của hồ sơ**).
- Truy `KetNoiNguoiThan.findOne({ chu_so_huu_id: requested, nguoi_than_id: callerId, trang_thai: 'active' })`:
  - Không có hoặc `!conn.quyen.xem_lich` → **403**.
  - `opts.manage === true` và `!conn.quyen.quan_ly_thuoc` → **403 `'Không có quyền thiết lập thuốc cho hồ sơ này'`**.
- Lấy `owner = await NguoiDung.findById(requested)` → trả `{ ownerId: requested, timezone: owner?.mui_gio || env.TZ_DEFAULT, isRelative: true }` (mốc ngày khi đọc hộ tính theo **múi giờ của chủ hồ sơ**).

**Trích dẫn code (dòng 27-60):**
```ts
export async function resolveOwnerAccess(
  req: Request, opts: { manage?: boolean; fallbackOwnerId?: string } = {},
): Promise<OwnerAccess> {
  const callerId = currentUserId(req);
  const requested = req.query.ownerId ? String(req.query.ownerId) : (opts.fallbackOwnerId ?? callerId);
  if (requested === callerId) return { ownerId: callerId, timezone: currentTimezone(req), isRelative: false };
  if (!Types.ObjectId.isValid(requested)) throw forbidden('Không có quyền truy cập dữ liệu này');
  const conn = await KetNoiNguoiThan.findOne({
    chu_so_huu_id: requested, nguoi_than_id: callerId, trang_thai: 'active',
  });
  if (!conn || !conn.quyen.xem_lich) throw forbidden('Không có quyền truy cập dữ liệu này');
  if (opts.manage && !conn.quyen.quan_ly_thuoc)
    throw forbidden('Không có quyền thiết lập thuốc cho hồ sơ này');
  const owner = await NguoiDung.findById(requested);
  return { ownerId: requested, timezone: owner?.mui_gio || env.TZ_DEFAULT, isRelative: true };
}
```

---

### `backend/src/middlewares/xu_ly_loi.ts` (48 dòng)
**Vai trò:** Bộ xử lý lỗi tập trung + helper phản hồi thành công.

**Logic chính (`errorHandler` dòng 4-44):**
- `ApiError` → `res.status(err.status).json({ success:false, error:{ code, message } })`.
- `ZodError` (`err.name === 'ZodError'`) → `400 VALIDATION_ERROR`.
- `MulterError` → `400 VALIDATION_ERROR`; riêng `LIMIT_FILE_SIZE` → `'Ảnh quá lớn (tối đa 8MB)'`.
- `err.type === 'entity.parse.failed'` (JSON hỏng từ body-parser) → `400 VALIDATION_ERROR 'Dữ liệu gửi lên không phải JSON hợp lệ'`.
- Mặc định: `console.error('[error]', err)` (không log header/token — khớp S8) → `500 INTERNAL_ERROR 'Lỗi máy chủ'`.
- `ok<T>(res, data, status = 200)` → `{ success: true, data }`.

**Trích dẫn code (dòng 4-48):**
```ts
if (err instanceof ApiError) { res.status(err.status).json({ success:false, error:{ code:err.code, message:err.message } }); return; }
if (err instanceof Error && err.name === 'ZodError') { res.status(400).json({ success:false, error:{ code:'VALIDATION_ERROR', message:err.message } }); return; }
if ((err as { name?: string }).name === 'MulterError') { ... code === 'LIMIT_FILE_SIZE' ? 'Ảnh quá lớn (tối đa 8MB)' ... }
if ((err as { type?: string }).type === 'entity.parse.failed') { ... }
console.error('[error]', err);
res.status(500).json({ success:false, error:{ code:'INTERNAL_ERROR', message:'Lỗi máy chủ' } });
...
export function ok<T>(res: Response, data: T, status = 200): void { res.status(status).json({ success: true, data }); }
```

---

## 4. `backend/src/utils/*.ts` (6 file)

### `backend/src/utils/ho_so.ts` (33 dòng)
**Vai trò:** Chuẩn hoá SĐT VN & dựng email nội bộ cho tài khoản SĐT.
**Constant:** `PHONE_LOCAL_PART_LENGTH = 10` (dòng 9), `ADDRESS_MAX_LENGTH = 200` (dòng 10).
**Logic:**
- `normalizePhone(input)` (17-28): bỏ `[\s.\-()]`; chấp nhận `+84...`, `84...` (11 số), `0...`; ép về `^0\d{9}$` và đầu số `^0[35789]`; sai → `null`.
- `phoneToInternalEmail(phone)` (31-33): `` `${phone}@med.local` `` (vì Firebase Auth Spark plan không có Phone Auth).

**Trích dẫn code (dòng 17-33):**
```ts
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s.\-()]/g, '');
  let local: string;
  if (digits.startsWith('+84')) local = `0${digits.slice(3)}`;
  else if (digits.startsWith('84') && digits.length === 11) local = `0${digits.slice(2)}`;
  else if (digits.startsWith('0')) local = digits;
  else return null;
  if (!/^0\d{9}$/.test(local)) return null;
  if (!/^0[35789]/.test(local)) return null;
  return local;
}
export function phoneToInternalEmail(phone: string): string { return `${phone}@med.local`; }
```

### `backend/src/utils/loi.ts` (21 dòng)
**Vai trò:** Lớp lỗi API & factory mã lỗi HTTP.
**Logic:** `class ApiError extends Error { status, code, message }` (1-10); factories: `badRequest` 400 `VALIDATION_ERROR`, `unauthenticated` 401 `UNAUTHENTICATED`, `forbidden` 403 `FORBIDDEN`, `notFound` 404 `NOT_FOUND`, `conflict` 409 `CONFLICT`, `rateLimited` 429 `RATE_LIMITED`, `serviceUnavailable` 503 `SERVICE_UNAVAILABLE`.
**Trích dẫn (dòng 1-21):**
```ts
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); this.name = 'ApiError'; }
}
export const badRequest = (m: string) => new ApiError(400, 'VALIDATION_ERROR', m);
export const unauthenticated = (m = 'Chưa xác thực') => new ApiError(401, 'UNAUTHENTICATED', m);
...
```

### `backend/src/utils/nhan_thong_bao.ts` (29 dòng)
**Vai trò:** Dịch mã lỗi gửi push sang nhãn tiếng Việt cho API quản trị (`/admin/notifications`: `error` = nhãn, `errorCode` = mã gốc).
**Constant:** `NOTIFICATION_ERROR_LABEL` (dòng 5-19) gồm `no_active_device`, `token_invalid`, `send_failed`, `FIREBASE_NOT_CONFIGURED`, và 9 mã `messaging/*` (registration-token-not-registered, invalid-registration-token, invalid-argument, authentication-error, third-party-auth-error, internal-error, server-unavailable, message-rate-exceeded, device-message-rate-exceeded).
**Hàm:** `notificationErrorLabel(error)` (21-29): null → `'Không rõ nguyên nhân'`; mã lạ bắt đầu `messaging/` → nhãn chung; else → `'Gửi thông báo thất bại. Kiểm tra thiết bị và cấu hình gửi thông báo.'`.
**Trích dẫn (dòng 5-29):**
```ts
const NOTIFICATION_ERROR_LABEL: Record<string, string> = {
  no_active_device: 'Thiết bị hiện không hoạt động',
  token_invalid: 'Mã nhận thông báo không còn hiệu lực',
  FIREBASE_NOT_CONFIGURED: 'Chưa cấu hình dịch vụ gửi thông báo',
  'messaging/registration-token-not-registered': 'Thiết bị đã hủy đăng ký nhận thông báo', ...
};
export function notificationErrorLabel(error: string | null): string { ... }
```

### `backend/src/utils/nhat_ky_he_thong.ts` (15 dòng)
**Vai trò:** Ghi bản ghi kiểm toán thống nhất.
**Interface:** `AuditEntry { nguoi_dung_id, doi_tuong, doi_tuong_id, hanh_dong, chi_tiet? }`.
**Hàm:** `writeAudit(entry)` → `NhatKyHeThong.create({ ...entry, chi_tiet: entry.chi_tiet ?? null })`.
**Trích dẫn (dòng 4-15):**
```ts
export function writeAudit(entry: AuditEntry) {
  return NhatKyHeThong.create({ ...entry, chi_tiet: entry.chi_tiet ?? null });
}
```

### `backend/src/utils/thoi_gian.ts` (75 dòng)
**Vai trò:** Toàn bộ logic ngày/giờ địa phương ↔ UTC (nền tảng cho B16: thống kê theo ngày địa phương, không theo UTC).
**Hàm chính:**
- `todayLocal(tz)` (1-3), `isSameLocalDay(a, tz)` (5-7), `localYmd(date, tz)` (10-17) dùng `Intl.DateTimeFormat('en-CA', ...)` → `YYYY-MM-DD`, `isSameLocalDayAs(a,b,tz)` (20-22), `addMinutes(date, minutes)` (24-26), `shiftYmd(ymd, days)` (28-32) dùng `Date.UTC`.
- `tzOffsetMs(utcMs, tz)` (35-51): dùng `formatToParts('en-US')` để tính chênh lệch ms giữa giờ địa phương và UTC, xử lý `hour === '24'` → `% 24`.
- `localDateTimeToUtc(ymd, hhmm, tz)` (57-65): tính 2 bước để đúng quanh DST (`{'2026-10-20','08:00','Asia/Ho_Chi_Minh'} → 2026-10-20T01:00:00.000Z`).
- `startOfLocalDayUtc(tz, ymd)` (68-70), `endOfLocalDayUtc(tz, ymd)` (73-75) = `startOfLocalDayUtc(tz, shiftYmd(ymd,1)) - 1ms`.

**Trích dẫn code (dòng 35-75):**
```ts
function tzOffsetMs(utcMs: number, tz: string): number {
  const base = Math.floor(utcMs / 1000) * 1000;
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, ... }).formatToParts(new Date(base));
  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return asUtc - base;
}
export function localDateTimeToUtc(ymd: string, hhmm: string, tz: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const asIfUtc = Date.UTC(y, m - 1, d, h, mi, 0, 0);
  let ts = asIfUtc - tzOffsetMs(asIfUtc, tz);
  ts = asIfUtc - tzOffsetMs(ts, tz);
  return new Date(ts);
}
export function endOfLocalDayUtc(tz: string, ymd: string): Date {
  return new Date(startOfLocalDayUtc(tz, shiftYmd(ymd, 1)).getTime() - 1);
}
```

### `backend/src/utils/tuy_chon.ts` (38 dòng)
**Vai trò:** Đọc cài đặt nhắc lại (snooze) từ `users.tuy_chon` (Mixed, không cần migration), kẹp trong giới hạn.
**Constant:** `SNOOZE_MINUTES_DEFAULT = 10`, `SNOOZE_MAX_DEFAULT = 3`, `SNOOZE_MINUTES_MIN = 5`, `SNOOZE_MINUTES_MAX = 30`, `SNOOZE_MAX_MIN = 1`, `SNOOZE_MAX_MAX = 5`.
**Hàm:** `readInt(value, fallback, min, max)` (23-27), `readSnoozeSettings(preferences): SnoozeSettings` (30-38) đọc `prefs.snoozeMinutes` / `prefs.snoozeMax`.
**Trích dẫn (dòng 6-38):**
```ts
const SNOOZE_MINUTES_DEFAULT = 10;
export const SNOOZE_MAX_DEFAULT = 3;
export const SNOOZE_MINUTES_MIN = 5; export const SNOOZE_MINUTES_MAX = 30;
export const SNOOZE_MAX_MIN = 1; export const SNOOZE_MAX_MAX = 5;
export function readSnoozeSettings(preferences: Record<string, unknown> | null | undefined): SnoozeSettings {
  const prefs = preferences ?? {};
  return {
    minutes: readInt(prefs.snoozeMinutes, SNOOZE_MINUTES_DEFAULT, SNOOZE_MINUTES_MIN, SNOOZE_MINUTES_MAX),
    max: readInt(prefs.snoozeMax, SNOOZE_MAX_DEFAULT, SNOOZE_MAX_MIN, SNOOZE_MAX_MAX),
  };
}
```

---

## 5. `backend/src/jobs/lap_lich.ts` (25 dòng) — CƠ CHẾ TẠO LỊCH TỰ ĐỘNG

**Vai trò:** Đăng ký **3 tác vụ định kỳ** bằng `node-cron` khi server khởi động; bản thân file chỉ điều phối, logic nằm ở `services/dich_vu_lan_uong.ts` và `services/dich_vu_thong_bao.ts`.

**Chi tiết/Logic chính:**
- `startJobs()` (dòng 6-25): nếu `!env.ENABLE_CRON` → return ngay (tắt cron bằng `ENABLE_CRON=false`).
- **Job 1 — mỗi phút (`'* * * * *'`, dòng 9-11):** `transitionOverdueAndMissed()` → chuyển trạng thái lần uống: `pending` quá 15 phút → `overdue`; `pending/snoozed/overdue` quá 30 phút → `missed` (hằng số `OVERDUE_AFTER_MINUTES = 15`, `MISSED_AFTER_MINUTES = 30` tại `dich_vu_lan_uong.ts:12-13`, `transitionOverdueAndMissed` tại `:147-163`). Dùng `updateMany` với filter trạng thái (atomic).
- **Job 2 — mỗi phút (`'* * * * *'`, dòng 14-18):** `processDueNotifications({ sender: firebasePushSender })` → quét các nhóm đến hạn và gửi Web Push/FCM: nhắc giờ (`pending`), nhắc lại (`snoozed` tới `hoan_den`), quá giờ (`overdue`), **cảnh báo người thân** (chưa xác nhận quá `RELATIVE_ALERT_AFTER_MINUTES`, mốc tính từ `hoan_den` nếu đã snooze; gửi cho kết nối `active` + `quyen.canh_bao_nguoi_than = true`; chống trùng theo `(dose_id, kind)`), hỏi thăm sức khỏe (`confirmed` sau `WELLNESS_CHECK_AFTER_MINUTES`). Chi tiết tại `dich_vu_thong_bao.ts:796-899`.
- **Job 3 — mỗi ngày lúc 00:00 (`'0 0 * * *'`, dòng 20-24):** `generateUpcomingDoses(env.DOSE_GENERATION_DAYS, env.TZ_DEFAULT)` → **tự sinh các lần uống cho 7 ngày tới**: lấy mọi `LichUongThuoc` `trang_thai:'active'` + populate `thuoc` (chỉ sinh nếu thuốc còn `active`), duyệt từng ngày `d = 0..ceil(days)`, kiểm tra `hieu_luc_tu <= ymd <= hieu_luc_den`, tính `scheduledAt = localDateTimeToUtc(ymd, gio_uong, tz)`, bỏ qua nếu `< now`, `LanUongThuoc.create` gắn `phien_ban_lich = schedule.phien_ban_hien_tai`; trùng unique `{lich_uong_thuoc_id, thoi_gian_du_kien}` → bắt lỗi tăng `skipped`. Chi tiết tại `dich_vu_lan_uong.ts:170-220`.
- Ngoài ra hàm `generateUpcomingDoses` cũng được gọi **tức thời** khi tạo/sửa lịch (có `onlyScheduleId?`, `onlyUserId?`) — không chỉ chờ cron 00:00.

**Trích dẫn code (dòng 1-25):**
```ts
export function startJobs(): void {
  if (!env.ENABLE_CRON) return;

  cron.schedule('* * * * *', () => {
    void transitionOverdueAndMissed().catch((err) => console.error('[cron] transition error', err));
  });

  // Gửi Web Push tới giờ uống / mốc snooze / quá giờ (kênh chính — NOTIFICATION_PLAN §3)
  cron.schedule('* * * * *', () => {
    void processDueNotifications({ sender: firebasePushSender }).catch((err) =>
      console.error('[cron] notification error', err),
    );
  });

  cron.schedule('0 0 * * *', () => {
    void generateUpcomingDoses(env.DOSE_GENERATION_DAYS, env.TZ_DEFAULT).catch((err) =>
      console.error('[cron] generation error', err),
    );
  });
}
```

**Trích dẫn bổ trợ — sinh lần uống (`dich_vu_lan_uong.ts` dòng 188-216):**
```ts
for (const schedule of schedules) {
  const medication = (schedule as unknown as { thuoc: MedicationDoc | null }).thuoc;
  if (!medication || medication.trang_thai !== 'active') continue;
  const [h, m] = schedule.gio_uong.split(':').map(Number);
  for (let d = 0; d <= daysBetween; d++) {
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, ... }).format(day);
    if (ymd < schedule.hieu_luc_tu) continue;
    if (schedule.hieu_luc_den && ymd > schedule.hieu_luc_den) continue;
    const scheduledAt = localDateTimeToUtc(ymd, `${...}`, tz);
    if (scheduledAt < now) continue;
    try { await LanUongThuoc.create({ lich_uong_thuoc_id: schedule._id, ..., phien_ban_lich: schedule.phien_ban_hien_tai }); created++; }
    catch { skipped++; }   // unique index chặn trùng
  }
}
```

> ⚠️ **Lệch tài liệu cần lưu ý:** `README.md:17` ghi "quá 15 phút → quá giờ, quá 30 phút → bỏ lỡ" (khớp code `OVERDUE=15`, `MISSED=30`), nhưng `docs/TEST_PLAN.md` (§7.10 dòng 292, §7.16 dòng 392) và `docs/API_SPEC.md:165` có nhắc mốc `missed = 120 phút` ở các phiên bản cũ; **code hiện tại là 15/30 phút**.

---

## 6. `backend/src/models/*.ts` (15 file) — SCHEMA, FIELD, QUAN HỆ, INDEX

### Cơ chế chung: `ban_do_truong.ts` + `tro_giup_schema.ts` + `index.ts`

#### `backend/src/models/index.ts` (5 dòng)
**Vai trò:** Tập trung khởi tạo DB cho `may_chu.ts`.
**Trích dẫn (dòng 1-5):** `export async function initDb(): Promise<void> { await connectDb(); }`.

#### `backend/src/models/ban_do_truong.ts` (206 dòng)
**Vai trò:** **Bản đồ song song** giữa tên collection/field kỹ thuật cũ trong MongoDB và tên tiếng Việt dùng trong code/API; giữ nguyên dữ liệu thật, dùng Mongoose alias + `translateAliases`.

**Constants chính:**
- `MODEL_TO_COLLECTION` (dòng 11-24) — 12 cặp: `NguoiDung→users`, `Thuoc→medications`, `LichUongThuoc→medicationschedules`, `LanUongThuoc→doseoccurrences`, `NhatKySucKhoe→healthlogs`, `KetNoiNguoiThan→familyconnections`, `LoiMoiNguoiThan→familyinvites`, `ThietBi→devices`, `NhatKyThongBao→notificationlogs`, `LichSuThongBao→notificationhistories`, `NhatKyHeThong→auditlogs`, `PhienBanLich→scheduleversions`.
- `COLLECTION_TO_MODEL` (26-28): đảo ngược ở trên.
- `MODEL_TO_VI_COLLECTION` (31-44): tên collection tiếng Việt **được dùng làm tham số thứ 3 của `model()`** → tất cả model hiện tại mount vào collection tiếng Việt (`nguoi_dung`, `thuoc`, `lich_uong_thuoc`, ...).
- `OLD_TO_NEW_COLLECTION` (46-51): map cũ→mới cho migration `doi_ten_db.ts`.
- `FIELD_MAP` (53-185): 16 nhóm map (tên thật → alias):
  - `users`: `phone→so_dien_thoai`, `display_name→ho_ten`, `address→dia_chi`, `timezone→mui_gio`, `preferences→tuy_chon`, `health_info→thong_tin_suc_khoe`, `role→vai_tro`, `disabled_at→thoi_gian_vo_hieu_hoa`, `date_of_birth→ngay_sinh`, `email_verified_at→thoi_gian_xac_minh_email`.
  - `user_health_info`: `weight_kg→can_nang_kg`, `height_cm→chieu_cao_cm`, `blood_pressure→huyet_ap`, `heart_rate→nhip_tim`, `blood_sugar→duong_huyet`, `notes→ghi_chu`, `updated_at→cap_nhat_luc`.
  - `medications`: `user_id→nguoi_dung_id`, `name→ten_thuoc`, `image_url→anh_url`, `dosage_text→lieu_luong`, `instructions→huong_dan`, `start_date→ngay_bat_dau`, `end_date→ngay_ket_thuc`, `status→trang_thai`, `created_by→nguoi_tao_id`, `updated_by→nguoi_cap_nhat_id`.
  - `medicationschedules`: `medication_id→thuoc_id`, `user_id→nguoi_dung_id`, `time_of_day→gio_uong`, `recurrence_rule→quy_tac_lap`, `effective_from→hieu_luc_tu`, `effective_to→hieu_luc_den`, `status→trang_thai`, `current_version→phien_ban_hien_tai`.
  - `doseoccurrences`: `schedule_id→lich_uong_thuoc_id`, `medication_id→thuoc_id`, `user_id→nguoi_dung_id`, `scheduled_at→thoi_gian_du_kien`, `reminded_at→thoi_gian_nhac`, `status→trang_thai`, `confirmed_at→thoi_gian_xac_nhan`, `is_late_confirmation→xac_nhan_tre`, `cannot_take_reason→ly_do_khong_uong`, `snoozed_until→hoan_den`, `snooze_count→so_lan_hoan`, `schedule_version→phien_ban_lich`.
  - `healthlogs`: `user_id→nguoi_dung_id`, `dose_id→lan_uong_thuoc_id`, `medication_id→thuoc_id`, `medication_name→ten_thuoc`, `kind→loai`, `scheduled_at→thoi_gian_du_kien`, `confirmed_at→thoi_gian_xac_nhan`, `asked_at→thoi_gian_hoi`, `question→cau_hoi`, `answer→cau_tra_loi`, `answer_note→ghi_chu_tra_loi`, `answered_at→thoi_gian_tra_loi`.
  - `familyconnections`: `owner_id→chu_so_huu_id`, `relative_id→nguoi_than_id`, `invite_id→loi_moi_id`, `status→trang_thai`, `permissions→quyen`, `connected_at→thoi_gian_ket_noi`, `revoked_at→thoi_gian_huy`.
  - `familyconnection_permissions`: `view_schedule→xem_lich`, `manage_medication→quan_ly_thuoc`, `relative_alerts→canh_bao_nguoi_than`.
  - `familyinvites`: `owner_id→chu_so_huu_id`, `expires_at→het_han_luc`, `status→trang_thai`.
  - `devices`: `user_id→nguoi_dung_id`, `platform→nen_tang`, `user_agent→trinh_duyet`, `notifications_enabled→bat_thong_bao`, `last_seen_at→lan_cuoi_thay`, `status→trang_thai`.
  - `notificationlogs`: `dose_id→lan_uong_thuoc_id`, `device_id→thiet_bi_id`, `channel→kenh`, `kind→loai`, `sent_at→gui_luc`, `status→trang_thai`, `error→loi`.
  - `notificationhistories`: `user_id→nguoi_dung_id`, `dose_id→lan_uong_thuoc_id`, `kind→loai`, `title→tieu_de`, `body→noi_dung`, `data→du_lieu`, `status→trang_thai`, `error→loi`, `sent_at→gui_luc`.
  - `auditlogs`: `user_id→nguoi_dung_id`, `entity→doi_tuong`, `entity_id→doi_tuong_id`, `action→hanh_dong`, `details→chi_tiet`.
  - `scheduleversions`: `schedule_id→lich_uong_thuoc_id`, `version→phien_ban`, `snapshot→anh_chup`, `changed_by→nguoi_thay_doi_id`.
- `toDbFields(input, schemaKey)` (188-196) & `fromDbFields(input, schemaKey)` (199-206): dịch object qua lại theo `FIELD_MAP`.

**Trích dẫn code (dòng 1-9, 11-28, 188-206):**
```ts
/** KHÔNG đổi: _id, createdAt, updatedAt, __v, firebase_uid, fcm_token,
 *  code_hash, client_request_id, event_key và các giá trị enum. */
export const MODEL_TO_COLLECTION: Record<string, string> = { NguoiDung: 'users', Thuoc: 'medications', ... };
export const MODEL_TO_VI_COLLECTION: Record<string, string> = { NguoiDung: 'nguoi_dung', Thuoc: 'thuoc', ... };
export function toDbFields<T extends Record<string, unknown>>(input: T, schemaKey: string): T {
  const map = FIELD_MAP[schemaKey] ?? {}; ...
  for (const [key, value] of Object.entries(input)) {
    const dbKey = Object.entries(map).find(([, vn]) => vn === key)?.[0] ?? key;
    out[dbKey] = value;
  }
  return out as T;
}
```

#### `backend/src/models/tro_giup_schema.ts` (64 dòng)
**Vai trò:** Helper xây Schema với **tên path thật trong MongoDB + alias tiếng Việt**, và transform JSON trả về chỉ giữ alias (không lộ tên cũ).
- `objectId(opts)` (15-17): trả `{ type: Schema.Types.ObjectId, ...opts }`.
- `vnSchema<T>(definition, options, schemaKey)` (23-34): `translateAliases: true`, `toJSON/toObject: { virtuals: true, transform: makeTransform(schemaKey) }`.
- `makeTransform(schemaKey)` (40-63): `keep` = `_id`, `id`, `__v`, `createdAt`, `updatedAt`, `firebase_uid`, `fcm_token`, `code_hash`, `client_request_id`, `event_key`; xoá mọi khoá cũ có trong `FIELD_MAP[schemaKey]` nếu không thuộc `keep`, rồi `delete ret.id`.

**Trích dẫn code (dòng 23-63):**
```ts
export function vnSchema<T>(definition: Record<string, any>, options: Record<string, any> = {}, schemaKey?: string): Schema<T> {
  return new Schema<T>(definition as any, {
    translateAliases: true,
    toJSON: { virtuals: true, transform: makeTransform(schemaKey) },
    toObject: { virtuals: true, transform: makeTransform(schemaKey) },
    ...options,
  } as any) as unknown as Schema<T>;
}
export function makeTransform(schemaKey?: string) {
  const keep = new Set(['_id','id','__v','createdAt','updatedAt','firebase_uid','fcm_token','code_hash','client_request_id','event_key']);
  return (_doc: any, ret: Record<string, any>) => {
    const mapped = schemaKey ? FIELD_MAP[schemaKey] ?? {} : {};
    for (const oldKey of Object.keys(mapped)) if (!keep.has(oldKey) && Object.prototype.hasOwnProperty.call(ret, oldKey)) delete ret[oldKey];
    delete ret.id;
    return ret;
  };
}
```

---

### `backend/src/models/NguoiDung.ts` (88 dòng)
**Vai trò:** Model người dùng (`users` → `nguoi_dung`), vai trò & trạng thái khoá/xác minh email.

**Types:** `UserRole = 'user'|'manager'|'admin'` (6), `GioiTinh = 'nam'|'nu'|'khac'` (8), `UserHealthInfo` (10-19), `UserDoc` (21-42).

**Fields / Index:**
| Field | Kiểu | Ràng buộc / mặc định |
|---|---|---|
| `firebase_uid` | String | **required, unique** |
| `so_dien_thoai`, `ho_ten`, `dia_chi` | String | default `null` |
| `mui_gio` | String | `'Asia/Ho_Chi_Minh'` |
| `tuy_chon` | Mixed | `null` (chứa `snoozeMinutes`, `snoozeMax`) |
| `thong_tin_suc_khoe` | subdoc `_id:false` | `null`; gồm `gioi_tinh`, `can_nang_kg`, `chieu_cao_cm`, `huyet_ap`, `nhip_tim`, `duong_huyet`, `ghi_chu`, `cap_nhat_luc` |
| `vai_tro` | String enum | `user|manager|admin`, default `user` |
| `thoi_gian_vo_hieu_hoa` | Date | `null` = hoạt động; có ngày = bị khoá |
| `ngay_sinh` | Date | **required** |
| `thoi_gian_xac_minh_email` | Date | `null` |

`timestamps: true`, `schemaKey: 'users'`, collection `MODEL_TO_VI_COLLECTION.NguoiDung`.

**Trích dẫn code (dòng 59-88):**
```ts
const userSchema = vnSchema<UserDoc>({
  firebase_uid: { type: String, required: true, unique: true },
  so_dien_thoai: { type: String, default: null },
  ho_ten: { type: String, default: null },
  dia_chi: { type: String, default: null },
  mui_gio: { type: String, default: 'Asia/Ho_Chi_Minh' },
  tuy_chon: { type: Schema.Types.Mixed, default: null },
  thong_tin_suc_khoe: { type: healthInfoSchema, default: null },
  vai_tro: { type: String, enum: ['user', 'manager', 'admin'], default: 'user' },
  thoi_gian_vo_hieu_hoa: { type: Date, default: null },
  ngay_sinh: { type: Date, required: true },
  thoi_gian_xac_minh_email: { type: Date, default: null },
}, { timestamps: true }, 'users');
export const NguoiDung = model<UserDoc>('NguoiDung', userSchema, MODEL_TO_VI_COLLECTION.NguoiDung);
```

---

### `backend/src/models/Thuoc.ts` (58 dòng)
**Vai trò:** Model thuốc (`medications` → `thuoc`).
**Fields:** `nguoi_dung_id` (ObjectId ref `NguoiDung`, required, **index**), `ten_thuoc` (String required, maxlength 200), `anh_url`, `lieu_luong`, `huong_dan` (String null), `ngay_bat_dau` (String required, `YYYY-MM-DD`), `ngay_ket_thuc` (String null), `trang_thai` enum `active|discontinued` default `active`, `nguoi_tao_id` (ref `NguoiDung`, required), `nguoi_cap_nhat_id` (ref `NguoiDung`, null). `timestamps: true`, `schemaKey: 'medications'`.
**Quan hệ (virtuals, dòng 39-56):** `nguoi_dung`, `nguoi_tao`, `nguoi_cap_nhat` → `NguoiDung` (`justOne: true`).
**Trích dẫn code (dòng 18-58):**
```ts
const medicationSchema = vnSchema<MedicationDoc>({
  nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
  ten_thuoc: { type: String, required: true, maxlength: 200 },
  ...
  trang_thai: { type: String, enum: ['active', 'discontinued'], default: 'active' },
  nguoi_tao_id: objectId({ ref: 'NguoiDung', required: true }),
  nguoi_cap_nhat_id: objectId({ ref: 'NguoiDung', default: null }),
}, { timestamps: true }, 'medications');
```

---

### `backend/src/models/LichUongThuoc.ts` (55 dòng)
**Vai trò:** Model lịch uống (mỗi giờ uống của một thuốc) (`medicationschedules` → `lich_uong_thuoc`).
**Fields:** `thuoc_id` (ref `Thuoc`, required, index), `nguoi_dung_id` (ref `NguoiDung`, required, index), `gio_uong` (String required, `HH:mm`), `quy_tac_lap` (String required default `'daily'`), `hieu_luc_tu` (String required), `hieu_luc_den` (String null), `trang_thai` enum `active|archived` default `active`, `phien_ban_hien_tai` (Number default `1`).
**Index (dòng 36):** `{ nguoi_dung_id: 1, trang_thai: 1, hieu_luc_tu: 1 }` (dùng **tên path thật** để khớp index hiện có).
**Virtuals (38-49):** `thuoc`, `nguoi_dung`. `timestamps: true`, `schemaKey: 'medicationschedules'`.
**Trích dẫn (dòng 16-36):**
```ts
const scheduleSchema = vnSchema<ScheduleDoc>({
  thuoc_id: objectId({ ref: 'Thuoc', required: true, index: true }),
  nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
  gio_uong: { type: String, required: true },
  quy_tac_lap: { type: String, required: true, default: 'daily' },
  hieu_luc_tu: { type: String, required: true },
  hieu_luc_den: { type: String, default: null },
  trang_thai: { type: String, enum: ['active', 'archived'], default: 'active' },
  phien_ban_hien_tai: { type: Number, default: 1 },
}, { timestamps: true }, 'medicationschedules');
scheduleSchema.index({ nguoi_dung_id: 1, trang_thai: 1, hieu_luc_tu: 1 });
```

---

### `backend/src/models/LanUongThuoc.ts` (79 dòng)
**Vai trò:** Model **một lần uống cụ thể** (occurrence) — trung tâm của xác nhận / nhắc lại / thông báo (`doseoccurrences` → `lan_uong_thuoc`).
**Types:** `DoseStatus = 'pending'|'confirmed'|'overdue'|'snoozed'|'missed'|'cannot_take'` (5).
**Fields (dòng 24-49):** `lich_uong_thuoc_id` (ref `LichUongThuoc`, required), `thuoc_id` (ref `Thuoc`, required), `nguoi_dung_id` (ref `NguoiDung`, required), `thoi_gian_du_kien` (Date, required, lưu **UTC**), `thoi_gian_nhac` (Date null), `trang_thai` (enum, default `pending`), `thoi_gian_xac_nhan` (Date null), `xac_nhan_tre` (Boolean false), `ly_do_khong_uong` (String null), `hoan_den` (Date null), `so_lan_hoan` (Number 0), `phien_ban_lich` (Number required default 1), `client_request_id` (String null, **giữ tên thật** cho idempotency).
**Index (dòng 52-54):**
1. `{ lich_uong_thuoc_id: 1, thoi_gian_du_kien: 1 }` **unique** (chống sinh trùng liều).
2. `{ nguoi_dung_id: 1, thoi_gian_du_kien: 1 }`.
3. `{ nguoi_dung_id: 1, trang_thai: 1 }`.
**Virtuals (56-73):** `lich_uong_thuoc`, `thuoc`, `nguoi_dung`. `timestamps: true`, `schemaKey: 'doseoccurrences'`.
**Trích dẫn (dòng 24-54):**
```ts
const doseSchema = vnSchema<DoseOccurrenceDoc>({
  lich_uong_thuoc_id: objectId({ ref: 'LichUongThuoc', required: true }),
  thuoc_id: objectId({ ref: 'Thuoc', required: true }),
  nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true }),
  thoi_gian_du_kien: { type: Date, required: true },
  thoi_gian_nhac: { type: Date, default: null },
  trang_thai: { type: String, enum: ['pending','confirmed','overdue','snoozed','missed','cannot_take'], default: 'pending' },
  thoi_gian_xac_nhan: { type: Date, default: null },
  xac_nhan_tre: { type: Boolean, default: false },
  ly_do_khong_uong: { type: String, default: null },
  hoan_den: { type: Date, default: null },
  so_lan_hoan: { type: Number, default: 0 },
  phien_ban_lich: { type: Number, required: true, default: 1 },
  client_request_id: { type: String, default: null },
}, { timestamps: true }, 'doseoccurrences');
doseSchema.index({ lich_uong_thuoc_id: 1, thoi_gian_du_kien: 1 }, { unique: true });
doseSchema.index({ nguoi_dung_id: 1, thoi_gian_du_kien: 1 });
doseSchema.index({ nguoi_dung_id: 1, trang_thai: 1 });
```

---

### `backend/src/models/KetNoiNguoiThan.ts` (83 dòng)
**Vai trò:** Model kết nối chủ hồ sơ ↔ người thân + bảng quyền (`familyconnections` → `ket_noi_nguoi_than`).
**Interface `FamilyPermissions` (5-9):** `xem_lich`, `quan_ly_thuoc`, `canh_bao_nguoi_than`.
**Subdoc `permissionsSchema` (21-30):** `xem_lich: true`, `quan_ly_thuoc: false`, `canh_bao_nguoi_than: true` (mặc định bật; `_id: false`, `schemaKey: 'familyconnection_permissions'`).
**Fields:** `chu_so_huu_id` (ref `NguoiDung`, required, index), `nguoi_than_id` (ref `NguoiDung`, required, index), `loi_moi_id` (ref `LoiMoiNguoiThan`, required), `trang_thai` enum `active|revoked` default `active`, `quyen` (required, default factory), `thoi_gian_ket_noi` (Date required), `thoi_gian_huy` (Date null).
**Index (55-58):** `{ chu_so_huu_id: 1, nguoi_than_id: 1 }` **unique + partial** `{ trang_thai: 'active' }` (cho phép kết nối lại sau khi revoke).
**Virtuals (60-77):** `chu_so_huu`, `nguoi_than`, `loi_moi`. `timestamps: true`.
**Trích dẫn (dòng 21-58):**
```ts
const permissionsSchema = vnSchema<FamilyPermissions>({
  xem_lich: { type: Boolean, default: true },
  quan_ly_thuoc: { type: Boolean, default: false },
  canh_bao_nguoi_than: { type: Boolean, default: true },
}, { _id: false }, 'familyconnection_permissions');
...
familyConnectionSchema.index(
  { chu_so_huu_id: 1, nguoi_than_id: 1 },
  { unique: true, partialFilterExpression: { trang_thai: 'active' } },
);
```

---

### `backend/src/models/LoiMoiNguoiThan.ts` (39 dòng)
**Vai trò:** Model mã mời 6 số (`familyinvites` → `loi_moi_nguoi_than`), **chỉ lưu hash**.
**Fields:** `chu_so_huu_id` (ref `NguoiDung`, required, index), `code_hash` (String required, **unique**, giữ tên thật), `het_han_luc` (Date required), `trang_thai` enum `pending|accepted|revoked|expired` default `pending`.
**Options:** `{ timestamps: { createdAt: true, updatedAt: false } }`, `schemaKey: 'familyinvites'`. **Virtual:** `chu_so_huu` (28-33).
**Trích dẫn (dòng 13-33):**
```ts
const familyInviteSchema = vnSchema<FamilyInviteDoc>({
  chu_so_huu_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
  code_hash: { type: String, required: true, unique: true },
  het_han_luc: { type: Date, required: true },
  trang_thai: { type: String, enum: ['pending','accepted','revoked','expired'], default: 'pending' },
}, { timestamps: { createdAt: true, updatedAt: false } }, 'familyinvites');
```

---

### `backend/src/models/NhatKySucKhoe.ts` (85 dòng)
**Vai trò:** Nhật ký hỏi thăm sức khỏe sau uống thuốc (`healthlogs` → `nhat_ky_suc_khoe`).
**Types:** `HealthAnswer = 'good'|'tired'|'dizzy'|'unwell'|'other'` (6), `loai: 'wellness_check'|'note'`.
**Fields:** `nguoi_dung_id` (ref, required, index), `lan_uong_thuoc_id` (ref `LanUongThuoc`, null), `thuoc_id` (ref `Thuoc`, null), `ten_thuoc`, `loai` (required), `thoi_gian_du_kien`, `thoi_gian_xac_nhan`, `thoi_gian_hoi` (Date required, **index**), `cau_hoi` (required), `cau_tra_loi` (enum + `null`, default null), `ghi_chu_tra_loi`, `thoi_gian_tra_loi`. `{ timestamps: false }`, `schemaKey: 'healthlogs'`.
**Index (55-60):**
- `{ nguoi_dung_id: 1, thoi_gian_hoi: -1 }`.
- `{ lan_uong_thuoc_id: 1 }` **unique + partial** `{ lan_uong_thuoc_id: { $type: 'objectId' } }` → **mỗi lần uống chỉ có một mục hỏi thăm (idempotent khi cron chạy lại)**.
**Virtuals (62-79):** `nguoi_dung`, `thuoc`, `lan_uong_thuoc`.
**Trích dẫn (dòng 27-60):**
```ts
const healthLogSchema = vnSchema<HealthLogDoc>({ ... }, { timestamps: false }, 'healthlogs');
healthLogSchema.index({ nguoi_dung_id: 1, thoi_gian_hoi: -1 });
healthLogSchema.index({ lan_uong_thuoc_id: 1 },
  { unique: true, partialFilterExpression: { lan_uong_thuoc_id: { $type: 'objectId' } } });
```

---

### `backend/src/models/ThietBi.ts` (45 dòng)
**Vai trò:** Thiết bị đăng ký nhận FCM/Web Push (`devices` → `thiet_bi`).
**Fields:** `nguoi_dung_id` (ref `NguoiDung`, required, index), `fcm_token` (String required, **unique**, giữ tên thật), `nen_tang` enum `web|android|ios` required, `trinh_duyet` (String null), `bat_thong_bao` (Boolean default `true`), `lan_cuoi_thay` (Date null), `trang_thai` enum `active|invalid` default `active`. `timestamps: true`, `schemaKey: 'devices'`, virtual `nguoi_dung`.
**Trích dẫn (dòng 16-36):**
```ts
const deviceSchema = vnSchema<DeviceDoc>({
  nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
  fcm_token: { type: String, required: true, unique: true },
  nen_tang: { type: String, enum: ['web', 'android', 'ios'], required: true },
  trinh_duyet: { type: String, default: null },
  bat_thong_bao: { type: Boolean, default: true },
  lan_cuoi_thay: { type: Date, default: null },
  trang_thai: { type: String, enum: ['active', 'invalid'], default: 'active' },
}, { timestamps: true }, 'devices');
```

---

### `backend/src/models/NhatKyThongBao.ts` (54 dòng)
**Vai trò:** Log gửi thông báo theo `(dose, device, kind)` — dùng **chống trùng/gửi lại** (`notificationlogs` → `nhat_ky_thong_bao`).
**Fields:** `lan_uong_thuoc_id` (ref `LanUongThuoc`, required, index), `thiet_bi_id` (ref `ThietBi`, null), `kenh` enum `fcm|in_app` required, `loai` enum `'scheduled_reminder'|'overdue'|'snooze'|'relative_alert'|'wellness_check'|'sync'` required, `gui_luc` (Date required), `trang_thai` enum `sent|failed|expired` required, `loi` (String null). `{ timestamps: false }`, `schemaKey: 'notificationlogs'`.
**Virtuals:** `lan_uong_thuoc`, `thiet_bi` (37-48).
**Trích dẫn (dòng 15-35):**
```ts
const notificationLogSchema = vnSchema<NotificationLogDoc>({
  lan_uong_thuoc_id: objectId({ ref: 'LanUongThuoc', required: true, index: true }),
  thiet_bi_id: objectId({ ref: 'ThietBi', default: null }),
  kenh: { type: String, enum: ['fcm', 'in_app'], required: true },
  loai: { type: String, enum: ['scheduled_reminder','overdue','snooze','relative_alert','wellness_check','sync'], required: true },
  gui_luc: { type: Date, required: true },
  trang_thai: { type: String, enum: ['sent', 'failed', 'expired'], required: true },
  loi: { type: String, default: null },
}, { timestamps: false }, 'notificationlogs');
```

---

### `backend/src/models/LichSuThongBao.ts` (68 dòng)
**Vai trò:** Lịch sử push **theo người nhận** để hiển thị trong tab "Thông báo", khác với `NhatKyThongBao` (chống trùng) — xem comment dòng 5-10 (`notificationhistories` → `lich_su_thong_bao`).
**Fields:** `nguoi_dung_id` (ref, required, index), `event_key` (String required, giữ tên thật, thường là `payload.tag`), `lan_uong_thuoc_id` (ref, null), `loai`, `tieu_de`, `noi_dung` (đều required), `du_lieu` (Mixed null), `trang_thai` enum `sent|failed|expired` default `sent`, `loi`, `gui_luc` (Date required, index). `{ timestamps: false }`, `schemaKey: 'notificationhistories'`.
**Index (48-49):**
- `{ nguoi_dung_id: 1, gui_luc: -1 }` (lấy lịch sử mới nhất).
- `{ nguoi_dung_id: 1, event_key: 1 }` **unique** (chống ghi trùng khi retry/cron lặp).
**Virtuals:** `nguoi_dung`, `lan_uong_thuoc` (51-62).
**Trích dẫn (dòng 25-49):**
```ts
const notificationHistorySchema = vnSchema<NotificationHistoryDoc>({
  nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
  event_key: { type: String, required: true },
  lan_uong_thuoc_id: objectId({ ref: 'LanUongThuoc', default: null }),
  ...
}, { timestamps: false }, 'notificationhistories');
notificationHistorySchema.index({ nguoi_dung_id: 1, gui_luc: -1 });
notificationHistorySchema.index({ nguoi_dung_id: 1, event_key: 1 }, { unique: true });
```

---

### `backend/src/models/NhatKyHeThong.ts` (36 dòng)
**Vai trò:** Audit log mọi thao tác quan trọng (`auditlogs` → `nhat_ky_he_thong`).
**Fields:** `nguoi_dung_id` (ref `NguoiDung`, required, index), `doi_tuong` (String required), `doi_tuong_id` (ObjectId required), `hanh_dong` (String required), `chi_tiet` (Mixed null). `{ timestamps: { createdAt: true, updatedAt: false } }`, `schemaKey: 'auditlogs'`, virtual `nguoi_dung`.
**Trích dẫn (dòng 13-30):**
```ts
const auditLogSchema = vnSchema<AuditLogDoc>({
  nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
  doi_tuong: { type: String, required: true },
  doi_tuong_id: objectId({ required: true }),
  hanh_dong: { type: String, required: true },
  chi_tiet: { type: Schema.Types.Mixed, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } }, 'auditlogs');
```

---

### `backend/src/models/PhienBanLich.ts` (46 dòng)
**Vai trò:** Lưu **ảnh chụt phiên bản mỗi lần sửa lịch** (`scheduleversions` → `phien_ban_lich`).
**Fields:** `lich_uong_thuoc_id` (ref `LichUongThuoc`, required), `phien_ban` (Number required), `anh_chup` (Mixed required), `nguoi_thay_doi_id` (ref `NguoiDung`, required). `{ timestamps: { createdAt: true, updatedAt: false } }`, `schemaKey: 'scheduleversions'`.
**Index (27):** `{ lich_uong_thuoc_id: 1, phien_ban: 1 }` **unique**.
**Virtuals:** `lich_uong_thuoc`, `nguoi_thay_doi` (29-40).
**Trích dẫn (dòng 12-27):**
```ts
const scheduleVersionSchema = vnSchema<ScheduleVersionDoc>({
  lich_uong_thuoc_id: objectId({ ref: 'LichUongThuoc', required: true }),
  phien_ban: { type: Number, required: true },
  anh_chup: { type: Schema.Types.Mixed, required: true },
  nguoi_thay_doi_id: objectId({ ref: 'NguoiDung', required: true }),
}, { timestamps: { createdAt: true, updatedAt: false } }, 'scheduleversions');
scheduleVersionSchema.index({ lich_uong_thuoc_id: 1, phien_ban: 1 }, { unique: true });
```

---

## 7. Scripts (`backend/scripts/*.js` + `backend/src/scripts/*.ts`, 6 file)

### `backend/scripts/sao_luu_mongo.js` (46 dòng)
**Vai trò:** Backup toàn bộ MongoDB ra file JSON/EJSON (+ `meta.json`), dùng trước khi migration.
**Logic:** `uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medreminder'`, `dbName = MONGODB_DB || 'medreminder'`, `outDir = argv[2] || backend/backups/medreminder-<ISO timestamp>`; `redact(uri)` che mật khẩu `//***:***@`; duyệt `db.listCollections()`, ghi `<collection>.json` bằng `EJSON.stringify(docs, null, 2)`, ghi `meta.json` với `createdAt, uri (đã che), dbName, collections: [{collection, documents, file}]`.
**Trích dẫn (dòng 7-39):**
```js
const outDir = process.argv[2] ? path.resolve(process.argv[2])
  : path.resolve(__dirname, '..', 'backups', `medreminder-${new Date().toISOString().replace(/[:.]/g, '-')}`);
function redact(value) { return value.replace(/\/\/[^@]+@/, '//***:***@'); }
for (const info of infos) {
  const docs = await db.collection(info.name).find({}).toArray();
  fs.writeFileSync(path.join(outDir, `${info.name}.json`), EJSON.stringify(docs, null, 2), 'utf8');
  summary.push({ collection: info.name, documents: docs.length, file: path.basename(file) });
}
```

### `backend/scripts/don_dep_du_lieu_mo_coi.js` (119 dòng)
**Vai trò:** Dọn bản ghi **mồ côi** sau khi xoá tài khoản/lịch/thuốc; **mặc định dry-run**, chỉ xoá thật với `--apply`.
**Logic:**
- `apply = process.argv.includes('--apply')`; kết nối `serverSelectionTimeoutMS: 5000`.
- **Safety guard (23-26):** nếu collection `nguoi_dung` rỗng → throw `'Khong tim thay nguoi dung nao; dung lai de tranh xoa nham.'`.
- Lấy danh sách `_id` của 6 collection gốc: `nguoi_dung`, `thuoc`, `lich_uong_thuoc`, `lan_uong_thuoc`, `thiet_bi`, `loi_moi_nguoi_than`.
- `filters` (36-94) định nghĩa 12 collection cần dọn theo `$nin` (tham chiếu không còn tồn tại): `nhat_ky_thong_bao`, `lich_su_thong_bao`, `nhat_ky_suc_khoe`, `phien_ban_lich`, `nhat_ky_he_thong`, `loi_moi_nguoi_than`, `ket_noi_nguoi_than`, `thiet_bi`, `thuoc`, `lich_uong_thuoc`, `lan_uong_thuoc`.
- In chế độ + số lượng từng collection, `deleteMany(filter)` nếu `apply`, tổng cộng.
**Trích dẫn (dòng 1-9, 36-48, 96-110):**
```js
/* Mac dinh chi thong ke (dry-run). Them --apply de xoa that.
 *   npm run db:backup -- C:\duong-temp-backup
 *   npm run db:clean-orphans
 *   npm run db:clean-orphans:apply */
const filters = {
  nhat_ky_thong_bao: { $or: [ { lan_uong_thuoc_id: { $nin: doses } }, { thiet_bi_id: { $ne: null, $nin: devices } } ] },
  lich_su_thong_bao: { $or: [ { nguoi_dung_id: { $nin: users } }, { lan_uong_thuoc_id: { $ne: null, $nin: doses } } ] },
  ...
};
console.log(`Che do: ${apply ? 'XOA THAT' : 'chi thong ke (dry-run)'}`);
```

### `backend/scripts/sua_truong_ky_thuat.js` (25 dòng)
**Vai trò:** Sửa lại 4 field kỹ thuật bị đổi nhầm tiếng Việt trong lần migration đầu (`$rename`).
**Constant `FIXES` (4-9):** `loi_moi_nguoi_than: { ma_hash: 'code_hash' }`, `thiet_bi: { ma_fcm: 'fcm_token' }`, `lich_su_thong_bao: { khoa_su_kien: 'event_key' }`, `lan_uong_thuoc: { ma_yeu_cau_client: 'client_request_id' }`.
**Logic:** `updateMany({}, { $rename: renames })` cho từng collection, in `modifiedCount/matchedCount`.
**Trích dẫn (dòng 4-19):**
```js
const FIXES = {
  loi_moi_nguoi_than: { ma_hash: 'code_hash' },
  thiet_bi: { ma_fcm: 'fcm_token' },
  lich_su_thong_bao: { khoa_su_kien: 'event_key' },
  lan_uong_thuoc: { ma_yeu_cau_client: 'client_request_id' },
};
for (const [collection, renames] of Object.entries(FIXES)) {
  const result = await db.collection(collection).updateMany({}, { $rename: renames });
  console.log(`${collection}: ${result.modifiedCount}/${result.matchedCount}`);
}
```

### `backend/src/scripts/cap_quyen_admin.ts` (106 dòng)
**Vai trò:** CLI cấp/đổi vai trò (`npm run admin:grant -- <email|SĐT> [--role user|manager|admin]`, alias `npm run role:set`); dùng khi chưa có admin hoặc khôi phục quyền.
**Constant/Logic:**
- `ROLES: UserRole[] = ['user','manager','admin']` (18), mặc định `--role admin`.
- `parseArgs` (20-41): nhận `--role <value>` hoặc `--role=<value>`, đối số đầu là `input`.
- Tra cứu (56-72): nếu `input` chứa `@` → `getFirebaseUserByEmail(input.toLowerCase())` → `NguoiDung.findOne({ firebase_uid })`; nếu là SĐT → `normalizePhone(input)` → `NguoiDung.findOne({ so_dien_thoai })`, nếu chưa có thử `phoneToInternalEmail(phone)` qua Firebase.
- **Bảo vệ admin cuối (80-90):** nếu hạ quyền một admin đang hoạt động mà `activeAdmins <= 1` → lỗi `'Không thể hạ quyền quản trị viên đang hoạt động cuối cùng.'`.
- Gán `user.vai_tro = role; await user.save()`, in log; `finally` → `disconnectDb()`.
**Trích dẫn (dòng 56-96):**
```ts
if (input.includes('@')) {
  const firebaseUser = await getFirebaseUserByEmail(input.toLowerCase());
  if (firebaseUser) user = await NguoiDung.findOne({ firebase_uid: firebaseUser.uid });
} else {
  const phone = normalizePhone(input);
  ...
  user = await NguoiDung.findOne({ so_dien_thoai: phone });
  if (!user) { const firebaseUser = await getFirebaseUserByEmail(phoneToInternalEmail(phone)); ... }
}
if (user.vai_tro === 'admin' && role !== 'admin' && !user.thoi_gian_vo_hieu_hoa) {
  const activeAdmins = await NguoiDung.countDocuments({ vai_tro: 'admin', thoi_gian_vo_hieu_hoa: null });
  if (activeAdmins <= 1) { console.error('Không thể hạ quyền quản trị viên đang hoạt động cuối cùng.'); process.exitCode = 1; return; }
}
user.vai_tro = role; await user.save();
```

### `backend/src/scripts/doi_ten_db.ts` (122 dòng)
**Vai trò:** Migration **một lần** đổi tên collection & field sang tiếng Việt; không xoá bản ghi, chạy được lại (idempotent). PHẢI backup trước.
**Constant/Logic:**
- `NESTED_OWNERS` (27-35): xử lý 2 object lồng nhau: `users.health_info → thong_tin_suc_khoe` (`user_health_info`), `familyconnections.permissions → quyen` (`familyconnection_permissions`).
- `stagesFor(collectionKey)` (37-67): tạo stage `nested:<cha cũ>` (lọc `{ [oldParent]: { $type:'object' } }`), `nested:<cha mới>`, rồi stage `top` chứa `FIELD_MAP[collectionKey]`. Lý do lọc `$type:'object'`: nếu cha là `null` thì `$rename` lỗi *"cannot use the part ... to traverse"*.
- **Xoá index trước (90-97):** `$rename` có thể làm unique index thấy nhiều bản ghi `null` tạm thời → E11000; bỏ mọi index không phải `_id_`, sau đó `npm run db:sync-indexes` tạo lại.
- Kiểm tra tồn tại (74-88): nếu cả cũ lẫn mới cùng tồn tại → **throw dừng** để tránh ghi nhầm; nếu chỉ mới tồn tại → bỏ qua rename collection nhưng vẫn thử rename field còn sót.
- `updateMany(stage.filter ?? {}, { $rename: stage.renames })`, rồi `db.collection(oldCollection).rename(newCollection)`.
**Trích dẫn (dòng 27-35, 84-106):**
```ts
const NESTED_OWNERS: NestedOwner[] = [
  { owner: 'users', oldParent: 'health_info', newParent: 'thong_tin_suc_khoe', childMapKey: 'user_health_info' },
  { owner: 'familyconnections', oldParent: 'permissions', newParent: 'quyen', childMapKey: 'familyconnection_permissions' },
];
if (oldExists && newExists) throw new Error(`Cả ${oldCollection} và ${newCollection} đều tồn tại. Dừng để tránh ghi nhầm dữ liệu.`);
// $rename có thể làm index unique cũ thấy nhiều bản ghi null tạm thời → E11000
for (const index of await collection.indexes()) { if (!index.name || index.name === '_id_') continue; await collection.dropIndex(index.name); }
for (const stage of stagesFor(oldCollection)) { await db.collection(source).updateMany(stage.filter ?? {}, { $rename: stage.renames }); }
if (oldExists) await db.collection(oldCollection).rename(newCollection);
```

### `backend/src/scripts/dong_bo_index.ts` (50 dòng)
**Vai trò:** Tạo lại đồng bộ index sau migration (`npm run db:sync-indexes` = `npm run build && node dist/scripts/dong_bo_index.js`).
**Logic:** Mảng `models` gồm đúng **12 model** (dòng 20-33), vòng lặp `await model.syncIndexes()` + log `✅ Index đã đồng bộ: <Model> → <collection>`, `finally` → `disconnectDb()`.
**Trích dẫn (dòng 20-50):**
```ts
const models = [ NguoiDung, Thuoc, LichUongThuoc, LanUongThuoc, NhatKySucKhoe, KetNoiNguoiThan,
  LoiMoiNguoiThan, ThietBi, NhatKyThongBao, LichSuThongBao, NhatKyHeThong, PhienBanLich ];
async function main(): Promise<void> {
  await connectDb();
  for (const model of models) {
    await model.syncIndexes();
    console.log(`✅ Index đã đồng bộ: ${model.modelName} → ${model.collection.name}`);
  }
}
```

---

## 8. Tài liệu gốc (tóm tắt theo yêu cầu: lệnh chạy, endpoint, luồng test)

### `README.md` (231 dòng)
**Vai trò:** Tài liệu tổng quan & hướng dẫn cài đặt/chạy/deploy MediRemind (đồ án K23CNT3 – Đỗ Tùng Dương – 2310900027).
**Lệnh chạy chính (trích dẫn dòng 74-121, 148-164, 170-190, 211-213):**
- Backend: `cd backend && npm install` → `copy .env.example .env` → điền `MONGODB_URI`, `FIREBASE_SERVICE_ACCOUNT_PATH=serviceAccountKey.json` (hoặc 3 biến Firebase), tuỳ chọn `SMTP_*`/`MAIL_FROM` → `npm run dev` → kiểm tra `http://localhost:3000/health`, API tại `/api/v1`.
- Nạp dữ liệu mẫu: `mongorestore --uri="mongodb://127.0.0.1:27017" databackup` (tạo 12 collection), rồi `npm run db:sync-indexes`.
- Mobile: `cd mobile && npm install` → `npm run web` (`:8081`) / `npm start` (QR Expo Go) / `npm run android`; địa chỉ API tự tìm `http://<IP>:3000/api/v1`, Android emulator `http://10.0.2.2:3000/api/v1`, hoặc đặt `EXPO_PUBLIC_API_BASE_URL` trong `mobile/.env`.
- Admin: `npm run admin:grant -- email_cua_ban@example.com` hoặc `npm run admin:grant -- 0912345678 --role manager`.
- Bảng lệnh backend (dòng 172-181): `dev`, `build`, `start`, `lint`, `admin:grant`, `db:backup`, `db:sync-indexes`, `db:clean-orphans`.
- Deploy: Render đọc `render.yaml` (`npm ci --include=dev && npm run build`, `npm start`); Vercel root `mobile` (`npx expo export --platform web`, `dist`); APK `npx eas build -p android --profile preview`.
**Chức năng/nghiệp vụ (dòng 14-19):** tạo lịch + tự sinh 7 ngày + lưu phiên bản; push nhắc uống, snooze 10 phút/tối đa 3 lần, quá 15 phút → quá giờ, quá 30 phút → bỏ lỡ; mã mời 6 số hiệu lực 15 phút; nhật ký sức khỏe; trang quản trị.
**Biến môi trường (dòng 192-207):** khớp `.env.example` (đặc biệt `RELATIVE_ALERT_AFTER_MINUTES=10`, `WELLNESS_CHECK_AFTER_MINUTES=10`, `DOSE_GENERATION_DAYS=7`).

**Trích dẫn (dòng 100-106, 211-213):**
```bash
npm run dev
# Mở http://localhost:3000/health ... Các API nằm dưới đường dẫn http://localhost:3000/api/v1
...
- API lên Render: ... build `npm ci --include=dev && npm run build`, chạy `npm start`
```

---

### `render.yaml` (34 dòng)
**Vai trò:** Blueprint triển khai API lên Render (free, region Singapore, autoDeployTrigger: commit).
**Logic chính:**
- `rootDir: backend`, `buildCommand: npm ci --include=dev && npm run build`, `startCommand: npm start`, `healthCheckPath: /health`.
- Env public: `NODE_ENV=production`, `TZ_DEFAULT=Asia/Ho_Chi_Minh`, `ENABLE_CRON="true"`, `DOSE_GENERATION_DAYS="7"`, `RELATIVE_ALERT_AFTER_MINUTES="10"`, `WELLNESS_CHECK_AFTER_MINUTES="10"`.
- Env `sync: false` (phải nhập tay trên Render): `MONGODB_URI`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `CORS_ORIGIN`.
- **Không có `SMTP_*`** trong render.yaml (theo `.env.example`, SMTP là tuỳ chọn).

**Trích dẫn (dòng 1-34):**
```yaml
services:
  - type: web
    name: medreminder-api-demo
    runtime: node
    plan: free
    autoDeployTrigger: commit
    region: singapore
    rootDir: backend
    buildCommand: npm ci --include=dev && npm run build
    startCommand: npm start
    healthCheckPath: /health
    envVars:
      - key: NODE_ENV
        value: production
      ...
      - key: MONGODB_URI
        sync: false
```

---

### `docs/API_SPEC.md` (313 dòng) — TÓM TẮT ENDPOINT & PHÂN QUYỀN
**Vai trò:** Đặc tả hợp đồng API `/api/v1` (quy ước request/response, bảng endpoint, yêu cầu kỹ thuật, sơ đồ trình tự).

**Quy ước (dòng 3-40):** Bearer `<Firebase ID token>` cho mọi endpoint trừ `GET /health` (và `POST /auth/refresh-profile` được nhắc nhưng **không có trong bảng endpoint**); response `{success:true,data}` / `{success:false,error:{code,message}}`; mã lỗi 400/401/403/404/409/429/503/500; phân quyền 4 nhóm: Chủ hồ sơ, Người thân (`view_schedule`/`manage_medication`), Manager, Admin.

**Bảng endpoint (dòng 43-151):**
| Nhóm | Endpoint |
|---|---|
| Hệ thống | `GET /health` |
| Người dùng | `POST /users/me/sync`, `GET /users/me`, `PATCH /users/me` |
| Thuốc | `GET/POST /medications`, `GET/PATCH /medications/:id`, `POST /medications/:id/discontinue`, `POST /medications/:id/schedules` |
| Lịch uống | `GET /schedules`, `PUT /medications/schedules/:id`, `DELETE /medications/schedules/:id` |
| Lần uống | `GET /doses/today`, `GET /doses`, `GET /doses/:id` (suy chủ hồ sơ từ liều, trả `canAct` + `timezone`), `POST /doses/:id/confirm` (bắt buộc `clientRequestId`, idempotent), `POST /doses/:id/snooze`, `POST /doses/:id/cannot-take` |
| Lịch sử | `GET /history` |
| Người thân | `POST /family/invites` (rate limit 5/phút), `POST /family/invites/:code/accept`, `GET /family/connections`, `PATCH /family/connections/:id/permissions`, `DELETE /family/connections/:id` |
| Thiết bị/thông báo | `POST /users/devices/register`, `DELETE /users/devices/unregister`, `PATCH /users/me/notification-settings` |
| Vận hành `/admin` | `GET /admin/summary`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `POST /admin/users/:id/reset-password` (**luôn 403**), `PATCH /admin/users/:id/role`, `DELETE /admin/users/:id`, `GET /admin/notifications`, `GET /admin/audit-logs` |
| Sức khỏe | `GET /health-logs`, `PATCH /health-logs/:id` (chỉ chủ hồ sơ, không `?ownerId=`) |

**Yêu cầu kỹ thuật nổi bật (dòng 152-167):**
- Idempotency confirm theo `(user_id, dose_id, clientRequestId)` (154); validation Zod (155); phân quyền trước controller (156); không lộ `firebase_uid` người khác, `code_hash`, FCM token (157); rate limit `/family/invites` 5/phút (158); **atomic update** cho đổi trạng thái lần uống, Standalone MongoDB không transaction (159).
- **Múi giờ (161):** ngày/giờ nhập theo `users.timezone` (mặc định `TZ_DEFAULT`) đổi sang UTC trước khi lưu; mọi lọc ngày tính `00:00–23:59:59.999` giờ địa phương; đọc hộ dùng múi giờ **chủ hồ sơ**.
- **Xem hộ `?ownerId=` (163):** endpoint đọc (`/doses/today`, `/doses`, `/doses/:id`, `/medications`, `/medications/:id`, `/history`) cần kết nối `active` + `view_schedule`; ghi/sửa thuốc cần `manage_medication`; ghi lần uống chỉ chủ hồ sơ; đọc hộ gắn `canAct=false`.
- **Relative alert (165):** chỉ **không gửi** khi `confirmed`; các trạng thái `pending/snoozed/overdue/missed/cannot_take` đều báo sau `RELATIVE_ALERT_AFTER_MINUTES` (ghi mặc định **10**), mốc = `snoozed_until ?? scheduled_at`, chống trùng `(dose_id, kind='relative_alert')`.
- **Quản trị tối thiểu dữ liệu (167):** không trả tên thuốc/ghi chú/lý do/FCM token, mọi thao tác ghi audit `details.admin_id`.

**Trích dẫn (dòng 128, 163-165):**
```md
**Khóa tài khoản**: ... backend kiểm tra `users.disabled_at` ngay trong `authMiddleware` → mọi API (kể cả `/users/me/sync`) trả **403 FORBIDDEN** ...
8. **Xem hộ người thân (`?ownerId=`)** ... Riêng `GET /doses/:id` không truyền `?ownerId=` thì **suy ra chủ hồ sơ từ chính lần uống** ... Phản hồi đọc hộ gắn cờ `canAct=false` ...
9. **Thông báo người thân (relative alert)**: chỉ **không gửi** khi lần uống đã `confirmed` ... mốc tính là giờ đến hạn **cuối cùng** (`snoozed_until` nếu đã “nhắc lại sau”) ... Chống trùng theo `(dose_id, kind='relative_alert')` ...
```

**Sơ đồ trình tự (dòng 181-313):** 4.1 Quên/đặt lại mật khẩu (backend không tham gia, route admin reset luôn 403); 4.2 Đổi quyền & ngắt kết nối người thân (`PATCH/DELETE /family/connections/...`, hiệu lực ngay, giữ `status=revoked`); 4.3 Admin đổi vai trò & xoá tài khoản (`PATCH /admin/users/:id/role`, `DELETE /admin/users/:id`, audit + Firebase best-effort).

---

### `docs/TEST_PLAN.md` (460 dòng) — TÓM TẮT LUỒNG TEST & KẾT QUẢ
**Vai trò:** Kế hoạch kiểm thử + **nhật ký kết quả 11 đợt** (20/10 & 27/10/2026).

**Phân loại & quy tắc (dòng 3-15):** Đơn vị/API backend `Jest + Supertest + mongodb-memory-server`; web `Vitest + RTL` (đã được người dùng duyệt thay Jest do Vite 8 / TS 7, dòng 15 & 128); thông báo thật trên Chrome/Edge/PWA iOS. Quy tắc: không đánh dấu "đạt" nếu chưa chạy thật.

**Luồng test theo nhóm:**
- **B1–B18 (nghiệp vụ, dòng 19-38):** tạo thuốc hợp lệ/không hợp lệ (400), sinh 7 ngày không trùng, confirm (idempotent/song song cùng `clientRequestId`), snooze (tối đa 3, quá ngày/quá 30 phút → 409), cannot-take (thiếu lý do → 400), chuyển `overdue`/`missed` bằng đồng hồ giả lập, xác nhận muộn `xac_nhan_tre`, đổi giờ lịch → version mới, ngừng thuốc xoá liều tương lai, thống kê ngày địa phương 23:30–00:30, B17 user A không đọc được dữ liệu user B (403/404), B18 cài đặt snooze M08.
- **N1–N12 (thông báo, dòng 42-59):** Web Push đúng giờ, xác nhận trước giờ → không gửi, đổi lịch → push theo version mới, token hỏng → `invalid` không retry vô hạn, mất mạng → push trễ, từ chối quyền → hướng dẫn, iOS PWA, bấm notification mở đúng M02 (`doseId`), snooze từ action, 2 thuốc cùng giờ → 2 push riêng, banner trong trang, N12 relative alert.
- **S1–S10 (bảo mật, dòng 63-74):** không/sai token → 401; người thân chưa kết nối `GET /doses/today` → 403; người thân `view_schedule` gọi `POST /medications` → 403; thu hồi quyền → 403 ngay; mã mời sai/hết hạn → 404/410; 6 mã mời/phút → 429; log không chứa ID token/FCM/`code_hash`; DB chỉ có `code_hash` SHA-256; `relative_alerts=false` → không push.
- **U1–U7 (giao diện, dòng 79-97):** backend sập → nút thử lại; 4 trạng thái có icon+nhãn; confirm lỗi 500 không báo thành công; M05 giữ form khi lỗi mạng; zoom 200%; rà soát chỉ M01–M08 + Login, `/admin` riêng; responsive 375×667 / 1280×800.

**Kết quả tổng hợp & các đợt (dòng 144-460):**
- **Đợt 7 (132-153):** `npm run lint` + `npm test` backend **95/95**, web **99/99**; smoke live `/health` 200, không token 401, route lạ 404, JSON hỏng 400; **E2E 23/23 bước đạt**; phát hiện & sửa lỗi D1 (`/users/me/sync` chỉ gọi khi 404 trong khi backend trả 401) và D2 (race hai tab → E11000, bắt `11000` đọc lại bản ghi).
- **Tổng hợp §7.5 (222-232):** B 18/18, N 10/12, S 10/10, U 7/7 → **45/47 đạt, 2 chưa kiểm thử (N7 iOS, N12 push người thân), 0 không đạt**.
- **Đợt 3–4 (276-284):** đổi múi giờ `Asia/Bangkok` (cùng UTC+7), độ trễ push ~30s do FCM/Windows, server gửi +0,1–0,9s; N10 2 push riêng đạt; N9 snooze từ notification đạt; N5 mất mạng đạt; N8 đạt.
- **R1–R3 (§7.10–7.11, 282-318):** **ngưỡng cảnh báo người thân = 15 phút** tính từ **lần nhắc lại cuối** (`snoozed_until`), đổi `notifyRelativeMissed` → `notifyRelativeAlert`, bỏ điều kiện cứng `status === 'missed'`, giữ `missed` = lưới an toàn; `GET /doses/:id` suy `fallbackOwnerId`, trả `canAct`/`timezone`; `GET /family/connections` trả `user.timezone`; backend **105/105**, web **108/108**.
- **R4–R8 / đợt 6–10 (320-400):** thiết kế lại giao diện nhiều lần (tông giấy kem → y tế xanh dương/trắng/xanh lá, bỏ serif do lỗi dấu tiếng Việt trên Windows); M07 người thân thấy lịch trực tiếp + cảnh báo `role="alert"` khi quá 15 phút chưa xác nhận (`isUnconfirmedByOwner`, `RELATIVE_ALERT_AFTER_MINUTES = 15` phía web); web **126/126**; điều tra N12: DB có `NotificationLog kind=relative_alert status=sent` đúng ngưỡng → **backend chạy đúng**, lỗi hiển thị nằm ở trình duyệt/HĐH.
- **§7.18 Đợt 11 — `/admin` (414-460):** manager/admin, khoá/mở (`disabled_at` + Firebase `updateUser({disabled})` + revoke refresh token), reset password (luôn 403 trong API hiện tại), đổi vai trò, xoá tài khoản; backend **158/158** (9 suite), web **168/168**; **CHƯA KIỂM THỬ**: mở `/admin` thật trên trình duyệt (A8–A20), gọi Firebase thật, token cũ sau khi khoá, reset mật khẩu tài khoản SĐT, đổi vai trò tài khoản thật.

**Trích dẫn (dòng 146-153, 232, 288-292, 390-392):**
```md
- Backend: `npm run lint` (`tsc --noEmit`) sạch + `npm test` → **95/95** (7 suite).
- E2E thật (Firebase Auth + backend + MongoDB ...): **23/23 bước đạt** ...
**2 kịch bản "chưa kiểm thử"**: **N7** (iOS cần HTTPS + "Thêm vào màn hình chính") và **N12** ...
1. **Ngưỡng cảnh báo người thân = 15 phút** ... mốc 15 phút tính từ **lần nhắc lại cuối**; người thân xem **M03 + M04** ở chế độ chỉ xem; giữ nguyên trạng thái `missed` ở **120 phút**.
**Điều tra dữ liệu thật**: ... **có bản ghi `NotificationLog` `kind=relative_alert` `status=sent`** đúng ngưỡng 15 phút → **backend chạy đúng**.
```

---

## 9. Tóm tắt các điểm "đắt" & cảnh báo khi đọc code

1. **Chuỗi khởi động:** `may_chu.ts` (`dotenv/config` đầu tiên) → `models/index.ts:initDb()` → `ket_noi_db.ts` (`translateAliases = true`) → `jobs/lap_lich.ts:startJobs()` (3 cron) → `ung_dung.ts:createApp()` → `listen(0.0.0.0:PORT)`.
2. **Xác thực 3 tầng:** `authMiddleware` (global `/api/v1`, không chặn, kiểm tra `thoi_gian_vo_hieu_hoa` → 403, đồng bộ `thoi_gian_xac_minh_email`) → `requireFirebaseAuthMiddleware` (chỉ cần token, cho `/users/me/sync`) → `requireAuthMiddleware` (cần bản ghi `userId`) → `requireStaffMiddleware`/`requireAdminMiddleware`; riêng dữ liệu người khác đi qua `resolveOwnerAccess` (`?ownerId=` / `fallbackOwnerId`, `active` + `xem_lich` (+ `quan_ly_thuoc` nếu `manage`)).
3. **Tự tạo lịch:** cron `0 0 * * *` gọi `generateUpcomingDoses(DOSE_GENERATION_DAYS=7, TZ_DEFAULT)`, quy đổi giờ địa phương → UTC bằng `localDateTimeToUtc`, chặn trùng bằng unique index `(lich_uong_thuoc_id, thoi_gian_du_kien)`; cron `* * * * *` chuyển `overdue`/`missed` và gửi push theo cửa sổ bù.
4. **Alias tiếng Việt:** `vnSchema` + `makeTransform` + `FIELD_MAP` giúp API chỉ trả tên Việt (giữ 5 field kỹ thuật + `_id`, `createdAt`, `updatedAt`, `__v`), collection thật cũng đã chuyển sang tiếng Việt (`MODEL_TO_VI_COLLECTION`), 12 model/12 index đồng bộ bằng `db:sync-indexes`.
5. **SMTP/Firebase:** Firebase ưu tiên `FIREBASE_SERVICE_ACCOUNT_PATH` (file JSON), fallback 3 biến rời; `FIREBASE_NOT_CONFIGURED` → 401 ở auth, `null` ở FCM, 503 ở thao tác khoá tài khoản. SMTP do `services/dich_vu_email.ts` dùng `nodemailer.createTransport` với `SMTP_HOST/PORT/SECURE/USER/PASS`, template `backend/templates/xac-minh-email.html` & `dat-lai-mat-khau.html`, `MAIL_FROM`, `APP_PUBLIC_URL` để Firebase tạo link trở về web; đọc thêm ngoài danh sách yêu cầu nhưng có liên quan trực tiếp tới `.env.example`.
6. **Lệch tài liệu với code hiện tại (cần lưu ý khi đối chiếu):**
   - `RELATIVE_ALERT_AFTER_MINUTES`: code/env.example/render.yaml = **10**; `TEST_PLAN.md` §7.11 & web M07 = **15**.
   - Mốc `missed`: code `dich_vu_lan_uong.ts:13` = **30 phút**; `TEST_PLAN` §7.10/7.16 & `API_SPEC:165` nhắc **120 phút**.
   - `TEST_PLAN.md` dùng tên file cũ (`backend/src/config/env.ts`, `middlewares/auth.ts`, `models/User.ts`, `services/notificationService.ts`), trong khi repo hiện tại dùng tên tiếng Việt (`moi_truong.ts`, `xac_thuc.ts`, `NguoiDung.ts`, `dich_vu_thong_bao.ts`).
   - `API_SPEC.md:6` nhắc `POST /auth/refresh-profile` nhưng không có router `/auth` trong `ung_dung.ts`; `API_SPEC.md:122` ghi route reset-password luôn 403 (khớp thiết kế mới), trong khi `TEST_PLAN.md:424` còn mô tả giai đoạn cũ "đặt lại mật khẩu" có gọi Firebase.

**Không có file nào bị chỉnh sửa trong quá trình phân tích.**

---

# PHẦN II — PHÂN TÍCH TỪNG FILE / BACKEND ROUTES + SERVICES + TEMPLATES

# BÁO CÁO PHÂN TÍCH CHI TIẾT — BACKEND ROUTES / SERVICES / TEMPLATES

Phạm vi: 9 file `backend/src/routes/*.ts`, 4 file `backend/src/services/*.ts`, 2 file `backend/templates/*.html` (đã đọc toàn bộ nội dung từng file; không chỉnh sửa source code). Có tham chiếu thêm `backend/src/ung_dung.ts`, `middlewares/*`, `config/*`, `utils/*`, `jobs/lap_lich.ts` để xác định prefix, middleware và luồng gọi.

---

## 0. TỔNG QUAN GẮN KẾT & MIDDLEWARE NỀN

`backend/src/ung_dung.ts:19-59` — `createApp()`:

```ts
24:  app.set('trust proxy', 1);
26:  app.use(cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') }));
27:  app.use(express.json({ limit: '1mb' }));
29:  app.get('/health', ...);                                    // health check, KHÔNG có /api
44:  app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: '7d' }));
46:  app.use('/api/v1', authMiddleware);
47:  app.use('/api/v1/users', usersRouter);
48:  app.use('/api/v1/medications', medicationsRouter);
49:  app.use('/api/v1/doses', dosesRouter);
50:  app.use('/api/v1/history', historyRouter);
51:  app.use('/api/v1/health-logs', healthLogsRouter);
52:  app.use('/api/v1/notifications', notificationsRouter);
53:  app.use('/api/v1/uploads', uploadsRouter);
54:  app.use('/api/v1/family', familyRouter);
55:  app.use('/api/v1/admin', adminRouter);
57:  app.use(errorHandler);
```

**Tất cả API đều có prefix `/api/v1`** (tổng **43 endpoint**). Chuỗi response thành công: `ok(res, data, status = 200)` → `{ success: true, data }` (`middlewares/xu_ly_loi.ts:46-48`); lỗi `ApiError` → `{ success: false, error: { code, message } }`, ZodError → 400 `VALIDATION_ERROR`, MulterError → 400 (`LIMIT_FILE_SIZE` → "Ảnh quá lớn (tối đa 8MB)"), JSON hỏng → 400, còn lại 500 `INTERNAL_ERROR` (`middlewares/xu_ly_loi.ts:4-44`). Các mã lỗi: `badRequest` 400, `unauthenticated` 401, `forbidden` 403, `notFound` 404, `conflict` 409, `rateLimited` 429, `serviceUnavailable` 503 (`utils/loi.ts:12-21`).

**Middleware xác thực** (`backend/src/middlewares/xac_thuc.ts`):
- `authMiddleware` (:37-76): gắn vào `/api/v1` cho mọi request. Đọc `Bearer <token>` → `verifyIdToken` (`config/firebase.ts:84-93`) → tìm `NguoiDung` theo `firebase_uid`; nếu `thoi_gian_vo_hieu_hoa` → **403** "Tài khoản đã bị khóa"; nếu `emailVerified` từ Firebase mà DB chưa có `thoi_gian_xac_minh_email` → cập nhật nền; gắn `req.user = { uid, userId?, timezone, role?, isAdmin? }`. Token sai/không có/không cấu hình Firebase (ngoại trừ `FIREBASE_NOT_CONFIGURED` → 401) → **đi tiếp không có `req.user`** để route tự quyết định.
- `requireFirebaseAuthMiddleware` (:79-85): chỉ cần `req.user` (có thể chưa có bản ghi DB) — dùng cho `POST /users/me/sync`, `POST /users/me/send-verification-email`.
- `requireAuthMiddleware` (:109-115): bắt buộc `req.user.userId` (đã có bản ghi DB), else 401.
- `requireStaffMiddleware` (:118-128): `role` là `manager`/`admin` hoặc `isAdmin`, else 403.
- `requireAdminMiddleware` (:131-141): `isAdmin` hoặc `role === 'admin'`, else 403.
- `currentUserId` (:92-96) throw 401 nếu thiếu; `currentTimezone` (:99-101); `currentUserRole` (:104-106).

**Phân quyền người thân** `resolveOwnerAccess` (`backend/src/middlewares/truy_cap_nguoi_than.ts:27-60`):

```ts
31:  const callerId = currentUserId(req);
32:  const requested = req.query.ownerId
33:    ? String(req.query.ownerId)
34:    : (opts.fallbackOwnerId ?? callerId);
36:  if (requested === callerId) return { ownerId: callerId, timezone: currentTimezone(req), isRelative: false };
40:  if (!Types.ObjectId.isValid(requested)) throw forbidden('Không có quyền truy cập dữ liệu này');
42:  const conn = await KetNoiNguoiThan.findOne({
43:    chu_so_huu_id: requested, nguoi_than_id: callerId, trang_thai: 'active' });
47:  if (!conn || !conn.quyen.xem_lich) throw forbidden(...);
50:  if (opts.manage && !conn.quyen.quan_ly_thuoc) throw forbidden(...);
54:  const owner = await NguoiDung.findById(requested);
55:  return { ownerId: requested, timezone: owner?.mui_gio || env.TZ_DEFAULT, isRelative: true };
```

→ Quyền đọc hộ chỉ theo chiều **chủ hồ sơ (`chu_so_huu_id`) → người thân (`nguoi_than_id`)**, cần `xem_lich`; quyền ghi (thuốc/lịch) cần thêm `quan_ly_thuoc` (mặc định `false` khi chấp nhận lời mời). Trả về `timezone` của **chủ hồ sơ** để quy đổi ngày/giờ địa phương.

---

## PHẦN 1: `backend/src/routes/nguoi_dung.ts` (332 dòng)

Mount: `/api/v1/users`. **Không** có `router.use(...)`; từng route tự chọn middleware.

Helper validate/định dạng:
- `so_dien_thoaiField` (:22-39): `z.string().max(20).nullish()` → trim, rỗng → `null`, chuẩn hóa bằng `normalizePhone` (`utils/ho_so.ts:17-28`, về `0xxxxxxxxx`, đầu số `0[35789]`), sai → custom issue `"Số điện thoại không hợp lệ (cần 10 chữ số, ví dụ 0912345678)"`.
- `dia_chiField` (:42-58): tối đa `ADDRESS_MAX_LENGTH = 200` ký tự, rỗng → `null`.
- `healthInfoSchema` (:60-76): `gioi_tinh` enum `nam|nu|khac`, `can_nang_kg` 1–500, `chieu_cao_cm` 30–250, `huyet_ap` string ≤20 + refine regex, `nhip_tim` int 20–250, `duong_huyet` 0.5–50, `ghi_chu` ≤500 (đều nullable/optional).
  - **Lưu ý kỹ thuật**: regex dòng 70 `/^d{2,3}\s*\/\s*\d{2,3}$/` thiếu dấu `\` trước `d` nên khớp chữ `"d"` literal (vd `dd/80`) thay vì chữ số; thông báo lỗi dòng 71 bị lỗi mã hóa (`'Huy?t ?p kh?ng h?p l? (v? d? 120/80)'`).
- `profileSchema` (:80-99): `ho_ten` 1–100, `so_dien_thoai`, `dia_chi`, `mui_gio` 1–50, `tuy_chon: z.record(z.unknown())`, `thong_tin_suc_khoe`, `ngay_sinh` regex `YYYY-MM-DD` + refine ngày hợp lệ, không quá hiện tại, tuổi 0–120.
- `healthInfoUpdates` (:103-107) / `healthInfoCreate` (:110-121): gộp thành object `thong_tin_suc_khoe` (chuẩn hóa `huyet_ap` bỏ khoảng trắng, `ghi_chu` trim, thêm `cap_nhat_luc: new Date()`). `profileUpdates` (:123-133) chuyển các field sang `$set`, `ngay_sinh` → `Date`.
- `userJson` (:135-161): trả `id, so_dien_thoai, ho_ten, dia_chi, mui_gio, tuy_chon, thong_tin_suc_khoe (đầy đủ + cap_nhat_luc ISO), vai_tro ?? 'user', emailVerified: Boolean(user.thoi_gian_xac_minh_email), ngay_sinh (YYYY-MM-DD hoặc null)`.

### 1.1 `POST /api/v1/users/me/sync` — **Đăng ký / đồng bộ hồ sơ lần đăng nhập đầu tiên** (:164-207)
- **Middleware**: `requireFirebaseAuthMiddleware` (chỉ cần token Firebase hợp lệ, chưa cần bản ghi DB).
- **Input**: `profileSchema.safeParse(req.body ?? {})`; lỗi → `badRequest(errors.join('; '))` 400.
- **Luồng từng bước**:
  1. (:166-167) Validate body.
  2. (:169-171) `const { uid } = req.user!` → `NguoiDung.findOne({ firebase_uid: uid })`.
  3. (:172-192) **Nếu chưa có**: `dob = ngay_sinh ? new Date(...) : new Date('1970-01-01')`; `NguoiDung.create({ firebase_uid, so_dien_thoai, ho_ten, dia_chi, mui_gio: mui_gio ?? env.TZ_DEFAULT, tuy_chon, thong_tin_suc_khoe: healthInfoCreate(...), ngay_sinh: dob })`. Bắt `code === 11000` (2 tab tạo đồng thời trúng unique index `firebase_uid`) → đọc lại `findOne`; nếu vẫn không có thì rethrow.
  4. (:193-198) **Nếu đã có**: tính `profileUpdates(parsed.data)`; nếu có key → `findByIdAndUpdate(user._id, updates, { new: true })`.
  5. (:200-202) Gắn `req.user!.userId`, `req.user!.role`, `req.user!.isAdmin` vào request.
  6. (:203) `ok(res, userJson(user!))` → 200.
- **Lỗi**: 400 validate; 401 nếu không có token hợp lệ; 500 nếu lỗi DB khác.

```ts
171:    let user = await NguoiDung.findOne({ firebase_uid: uid });
175:        user = await NguoiDung.create({
180:          mui_gio: parsed.data.mui_gio ?? env.TZ_DEFAULT,
188:        if ((e as { code?: number }).code === 11000) {
189:          user = await NguoiDung.findOne({ firebase_uid: uid });
```

### 1.2 `GET /api/v1/users/me` — Lấy hồ sơ hiện tại (:209-217)
- **Middleware**: `requireAuthMiddleware`. **Input**: không.
- **Luồng**: `NguoiDung.findById(currentUserId(req))` (:211) → không thấy → `notFound('Không tìm thấy người dùng')` (:212) → `ok(res, userJson(user))` (:213).
- **Lỗi**: 401 / 404.

### 1.3 `PATCH /api/v1/users/me` — Cập nhật hồ sơ (:219-230)
- **Middleware**: `requireAuthMiddleware`. **Input**: `profileSchema` (mọi field optional).
- **Luồng**: validate (:221-222) → `findByIdAndUpdate(currentUserId(req), profileUpdates(parsed.data), { new: true })` (:224) → null → 404 (:225) → `ok(res, userJson(user))` (:226). Lỗi validate 400.

### 1.4 `PATCH /api/v1/users/me/notification-settings` — Cài đặt nhắc lại M08 (:232-253)
- **Middleware**: `requireAuthMiddleware`.
- **Input** `notifSettingsSchema` (:232-235): `snoozeMinutes` int `[SNOOZE_MINUTES_MIN=5, SNOOZE_MINUTES_MAX=30]`, `snoozeMax` int `[SNOOZE_MAX_MIN=1, SNOOZE_MAX_MAX=5]` (`utils/tuy_chon.ts:10-13`); đều optional.
- **Luồng**: validate (:240-241) → `NguoiDung.findById` (:243) → 404 nếu không có (:244) → merge vào `tuy_chon` kiểu Mixed → `user.save()` (:248) → `ok(res, { tuy_chon: user.tuy_chon })` (:249).

```ts
246:    const tuy_chon = { ...(user.tuy_chon ?? {}), ...parsed.data };
247:    user.tuy_chon = tuy_chon;
248:    await user.save();
249:    ok(res, { tuy_chon: user.tuy_chon });
```

### 1.5 `POST /api/v1/users/devices/register` — Đăng ký token FCM/Expo (:255-288)
- **Middleware**: `requireAuthMiddleware`.
- **Input** `deviceSchema` (:255-259): `fcm_token` 1–512, `nen_tang` enum `web|android|ios`, `trinh_duyet` ≤255 optional; sai → `badRequest('Dữ liệu thiết bị không hợp lệ')`.
- **Luồng**: `ThietBi.findOne({ fcm_token })` (:265):
  - Chưa có → `ThietBi.create({ nguoi_dung_id: currentUserId(req), fcm_token, nen_tang, trinh_duyet ?? null, bat_thong_bao: true, lan_cuoi_thay: new Date(), trang_thai: 'active' })` (:267-275).
  - Đã có → **gán lại chủ sở hữu** `device.nguoi_dung_id = currentUserId(req)`, cập nhật `nen_tang`, `trang_thai: 'active'`, `bat_thong_bao: true`, `lan_cuoi_thay: new Date()` → `save()` (:276-283).
  - Trả `ok(res, { id: device._id, nen_tang: device.nen_tang })` (:284) — status 200.

```ts
276:    } else {
277:      device.nguoi_dung_id = currentUserId(req) as never;
279:      device.trang_thai = 'active';
282:      await device.save();
```

### 1.6 `DELETE /api/v1/users/devices/unregister` — Gỡ token (:290-299)
- **Middleware**: `requireAuthMiddleware`. **Input**: `{ fcm_token: z.string().min(1) }`, sai → `badRequest('Thiếu fcm_token')` (:292-293).
- **Luồng**: `ThietBi.findOneAndDelete({ fcm_token, nguoi_dung_id: currentUserId(req) })` (:294) → `ok(res, { removed: true })` (:295) **kể cả khi không xóa được bản ghi nào** (điều kiện owner vẫn bảo đảm không xóa token của người khác).

### 1.7 `POST /api/v1/users/me/send-verification-email` — **Gửi lại email xác minh (và gửi sau đăng ký)** (:301-330)
- **Middleware**: `requireFirebaseAuthMiddleware`. **Input**: không.
- **Mục đích** (comment :301-305): dùng mẫu HTML riêng của dự án qua Nodemailer thay vì mẫu mặc định của Firebase; frontend gọi sau đăng ký / khi bấm "gửi lại email xác minh".
- **Luồng từng bước**:
  1. (:308-310) `if (!isMailConfigured()) throw badRequest('Máy chủ chưa cấu hình email (SMTP)...')` → **400** nếu thiếu `SMTP_HOST/PORT/USER/PASS` (`services/dich_vu_email.ts:82-84`).
  2. (:312-314) `getFirebaseUserByUid(uid)` (`config/firebase.ts:138-148` → `admin.auth().getUser(uid)`); không có `fbUser?.email` → `badRequest('Tài khoản không có email để xác minh.')`.
  3. (:315-318) Email kết thúc `@med.local` (tài khoản nội bộ tạo từ SĐT, `utils/ho_so.ts:31-33`) → `ok(res, { sent: false, reason: 'internal_phone_account' })`.
  4. (:319-322) `fbUser.emailVerified` → `ok(res, { sent: false, reason: 'already_verified' })`.
  5. (:324) `generateVerificationLink(fbUser.email, env.APP_PUBLIC_URL)` (`config/firebase.ts:150-155` → `admin.auth().generateEmailVerificationLink(email, { url: continueUrl, handleCodeInApp: false })`; `APP_PUBLIC_URL` mặc định `https://duong-mobile.vercel.app`).
  6. (:325) `sendVerificationEmailMail(fbUser.email, link)` → render `xac-minh-email.html` với `%LINK%` + gửi qua Nodemailer (`services/dich_vu_email.ts:58-68`).
  7. (:326) `ok(res, { sent: true })`.

```ts
308:    if (!isMailConfigured()) {
309:      throw badRequest('Máy chủ chưa cấu hình email (SMTP). Vui lòng liên hệ quản trị viên.');
315:    if (fbUser.email.toLowerCase().endsWith('@med.local')) {
316:      ok(res, { sent: false, reason: 'internal_phone_account' });
319:    if (fbUser.emailVerified) {
320:      ok(res, { sent: false, reason: 'already_verified' });
324:    const link = await generateVerificationLink(fbUser.email, env.APP_PUBLIC_URL);
325:    await sendVerificationEmailMail(fbUser.email, link);
326:    ok(res, { sent: true });
```

- **Lỗi**: 400 (chưa cấu hình SMTP / không có email), 401, 503 (Firebase chưa cấu hình qua `requireAuth()`), 500 (SMTP lỗi).
- **Về đăng ký/đăng nhập/xác minh**: Backend **không có endpoint đăng ký/đăng nhập bằng mật khẩu hay email** — đăng ký/đăng nhập do client thực hiện với **Firebase Auth**; backend xác thực ID token tại `authMiddleware`, tạo/đồng bộ bản ghi tại `POST /users/me/sync`, đồng bộ cờ `emailVerified` vào `thoi_gian_xac_minh_email` tại `middlewares/xac_thuc.ts:53-59`, và gửi link xác minh bằng template riêng tại endpoint 1.7. `sendPasswordResetEmailMail` tồn tại trong service nhưng **không có route nào gọi** (đặt lại mật khẩu do Firebase/frontend xử lý).

---

## PHẦN 2: `backend/src/routes/thuoc.ts` (373 dòng)

Mount: `/api/v1/medications`; `router.use(requireAuthMiddleware)` (:21).

Helper & schema:
- `isValidId` (:23-25) dùng `Types.ObjectId.isValid`.
- `scheduleToJson` (:27-38): `id, thuoc_id, gio_uong, quy_tac_lap, hieu_luc_tu, hieu_luc_den, trang_thai, phien_ban_hien_tai`.
- `medToJson` (:40-52): `id, ten_thuoc, anh_url, lieu_luong, huong_dan, ngay_bat_dau, ngay_ket_thuc, trang_thai, schedules?`.
- `timeSchema` (:69) `HH:mm`; `createSchema` (:71-87): `ten_thuoc` 1–200, `anh_url` ≤2048 optional, `lieu_luong` ≤200, `huong_dan` ≤2000, `ngay_bat_dau` `YYYY-MM-DD`, `ngay_ket_thuc` optional, `schedules` mảng ≥1 phần tử `{ gio_uong: timeSchema, quy_tac_lap: string.default('daily') }`.

### 2.1 `GET /api/v1/medications/` — Danh sách thuốc (:54-67)
- **Middleware**: `requireAuthMiddleware`; **Query**: `?status=discontinued` (mặc định `active`), `?ownerId=` (tùy chọn, qua `resolveOwnerAccess`).
- **Luồng**: `resolveOwnerAccess(req)` (:56) → `Thuoc.find({ nguoi_dung_id: access.ownerId, trang_thai: status }).sort({ _id: -1 })` (:58) → `LichUongThuoc.find({ thuoc_id: { $in: ids } }).sort({ gio_uong: 1 })` (:60-62; comment: sort dùng tên field thật vì alias tiếng Việt không dịch được) → `ok(res, meds.map(m => medToJson(m, schedules.filter(...))))` (:63).
- **Lỗi**: 401 / 403 (không có `xem_lich`).

### 2.2 `POST /api/v1/medications/` — Tạo thuốc + lịch uống (:89-137)
- **Middleware**: `requireAuthMiddleware`. **Query**: `?ownerId=` → cần `manage: true`.
- **Input**: `createSchema`; lỗi → `badRequest(`${path}: ${message}`...)` (:94); `ngay_ket_thuc < ngay_bat_dau` → 400 (:96).
- **Luồng từng bước**:
  1. (:92) `resolveOwnerAccess(req, { manage: true })` — comment :91 "`?ownerId=` khác → cần quyền `quan_ly_thuoc` (MVP: false → 403)".
  2. (:93-96) Validate + kiểm tra ngày.
  3. (:98-108) `Thuoc.create({ nguoi_dung_id: access.ownerId, ..., trang_thai: 'active', nguoi_tao_id: currentUserId(req) })`.
  4. (:110-129) Với từng `s` trong `d.schedules`: `LichUongThuoc.create({ thuoc_id: med._id, nguoi_dung_id: access.ownerId, gio_uong: s.gio_uong.length === 5 ? `${s.gio_uong}:00` : s.gio_uong, quy_tac_lap: s.quy_tac_lap ?? 'daily', hieu_luc_tu: d.ngay_bat_dau, hieu_luc_den: d.ngay_ket_thuc ?? null, trang_thai: 'active', phien_ban_hien_tai: 1 })`; rồi `PhienBanLich.create({ lich_uong_thuoc_id: sch._id, phien_ban: 1, anh_chup: sch.toObject(), nguoi_thay_doi_id: currentUserId(req) })` (ảnh chụp phiên bản 1).
  5. (:131) `writeAudit({ nguoi_dung_id, doi_tuong: 'medication', doi_tuong_id: med._id, hanh_dong: 'create' })`.
  6. (:133) `ok(res, medToJson(med, schedules), 201)`.
- **Lưu ý**: không gọi `generateUpcomingDoses` ở route này (lần uống được sinh bởi cron 00:00 `jobs/lap_lich.ts:20-24`, `GET /doses/today`, `GET /doses/range`, `POST /medications/:id/schedules`).

```ts
112:      const sch = await LichUongThuoc.create({
115:        gio_uong: s.gio_uong.length === 5 ? `${s.gio_uong}:00` : s.gio_uong,
120:        phien_ban_hien_tai: 1,
122:      await PhienBanLich.create({
124:        phien_ban: 1,
125:        anh_chup: sch.toObject() as unknown as Record<string, unknown>,
```

### 2.3 `GET /api/v1/medications/:id` — Chi tiết thuốc (:139-151)
- **Input**: `req.params.id` (ObjectId; sai → `notFound('Không tìm thấy thuốc')` :141), `?ownerId=`.
- **Luồng**: `resolveOwnerAccess(req)` (:142) → `Thuoc.findOne({ _id, nguoi_dung_id: access.ownerId })` (:143) → 404 nếu null → `LichUongThuoc.find({ thuoc_id: med._id }).sort({ gio_uong: 1 })` (:145-146) → `ok(res, medToJson(med, schedules))` (:147).

### 2.4 `PATCH /api/v1/medications/:id` — Cập nhật thông tin thuốc (:153-189)
- **Input**: `patchSchema = createSchema.partial().extend({ ten_thuoc?, ngay_ket_thuc: regex nullable optional })` (:153-156); sai → `badRequest('Dữ liệu không hợp lệ')` (:163).
- **Luồng**: kiểm tra ObjectId (:160) → `resolveOwnerAccess(req, { manage: true })` (:161) → dựng `updates` từ `ten_thuoc, anh_url, lieu_luong, huong_dan, ngay_bat_dau, ngay_ket_thuc` (:165-172) + `nguoi_cap_nhat_id` → `Thuoc.findOneAndUpdate({ _id, nguoi_dung_id: access.ownerId }, { $set: updates }, { new: true })` (:174-178) → 404 → `writeAudit(... 'update')` (:181) → lấy schedules (:183-184) → `ok(res, medToJson(med, schedules))` (:185).
- **Lưu ý**: dù `patchSchema` kế thừa `schedules` từ `createSchema.partial()`, route **bỏ qua** `d.schedules`; không kiểm tra `ngay_ket_thuc >= ngay_bat_dau` ở route này.

### 2.5 `POST /api/v1/medications/:id/discontinue` — Ngừng thuốc (B15) (:191-220)
- **Input**: ObjectId `:id`, `?ownerId=` (cần `quan_ly_thuoc`).
- **Luồng**:
  1. (:193-194) Kiểm tra ID + `resolveOwnerAccess(req, { manage: true })`.
  2. (:195-200) `Thuoc.findOneAndUpdate({ _id, nguoi_dung_id: access.ownerId }, { $set: { trang_thai: 'discontinued', nguoi_cap_nhat_id: currentUserId(req) } }, { new: true })` → 404 nếu null.
  3. (:202-205) `LichUongThuoc.updateMany({ thuoc_id: med._id, trang_thai: 'active' }, { $set: { trang_thai: 'archived' } })`.
  4. (:207) `deleteFutureDosesForMedication(med._id.toString(), access.ownerId)` (`services/dich_vu_lan_uong.ts:228-240`) xóa lần uống tương lai thuộc `['pending','snoozed','overdue']`, giữ quá khứ/đã xác nhận.
  5. (:208-214) `writeAudit({ ..., hanh_dong: 'discontinue', chi_tiet: { removedFutureDoses } })`.
  6. (:216) `ok(res, { id, trang_thai: 'discontinued', removedFutureDoses })`.

```ts
202:    await LichUongThuoc.updateMany(
203:      { thuoc_id: med._id, trang_thai: 'active' },
204:      { $set: { trang_thai: 'archived' } },
207:    const removedDoses = await deleteFutureDosesForMedication(med._id.toString(), access.ownerId);
```

### 2.6 `POST /api/v1/medications/:id/schedules` — Thêm giờ/lịch uống (M05) (:222-283)
- **Input** `addScheduleSchema` (:222-227): `gio_uong: timeSchema`, `quy_tac_lap` default `'daily'`, `hieu_luc_tu?` `YYYY-MM-DD`, `hieu_luc_den?` nullable; sai → `badRequest('Dữ liệu lịch không hợp lệ')`.
- **Luồng**:
  1. (:232-233) ID hợp lệ + `resolveOwnerAccess(req, { manage: true })`.
  2. (:238-240) `Thuoc.findOne(...)` → 404; nếu `med.trang_thai !== 'active'` → `conflict('Thuốc đã ngừng — không thể thêm lịch')` 409.
  3. (:242-244) `effectiveFrom = hieu_luc_tu ?? med.ngay_bat_dau`, `effectiveTo = hieu_luc_den === undefined ? med.ngay_ket_thuc ?? null : hieu_luc_den`; `effectiveTo < effectiveFrom` → 400.
  4. (:246-252) `timeOfDay` chuẩn `:00`; kiểm tra trùng `LichUongThuoc.findOne({ thuoc_id, trang_thai: 'active', gio_uong: timeOfDay })` → `conflict('Giờ này đã có trong lịch của thuốc')`.
  5. (:254-263) `LichUongThuoc.create({ ..., phien_ban_hien_tai: 1 })` + (:264-269) `PhienBanLich.create({ ..., phien_ban: 1, anh_chup: schedule.toObject(), nguoi_thay_doi_id })`.
  6. (:270) `generateUpcomingDoses(env.DOSE_GENERATION_DAYS, access.timezone, schedule._id.toString())` — sinh ngay các lần uống 7 ngày tới cho lịch mới (`dich_vu_lan_uong.ts:170-220`).
  7. (:271-277) `writeAudit({ doi_tuong: 'schedule', hanh_dong: 'create', chi_tiet: { thuoc_id: med._id } })`.
  8. (:279) `ok(res, scheduleToJson(schedule), 201)`.

```ts
270:    await generateUpcomingDoses(env.DOSE_GENERATION_DAYS, access.timezone, schedule._id.toString());
```

### 2.7 `DELETE /api/v1/medications/schedules/:id` — Ngừng một giờ/lịch (:286-308)
- **Input**: ObjectId lịch; `?ownerId=` (cần `quan_ly_thuoc`).
- **Luồng**: ID hợp lệ (:288) → `resolveOwnerAccess(req, { manage: true })` (:289) → `LichUongThuoc.findOneAndUpdate({ _id, nguoi_dung_id: access.ownerId, trang_thai: 'active' }, { $set: { trang_thai: 'archived' } }, { new: true })` (:290-294) → 404 → `deleteFutureDosesForSchedule(schedule._id.toString(), access.ownerId)` (:296, `dich_vu_lan_uong.ts:246-258`) → `writeAudit(... 'archive', chi_tiet: { removedFutureDoses })` (:297-303) → `ok(res, { id, trang_thai: 'archived', removedFutureDoses })` (:304).

### 2.8 `PUT /api/v1/medications/schedules/:id` — Đổi giờ lịch, tăng phiên bản (B14) (:310-371)
- **Input** (inline Zod :314-321): `gio_uong: timeSchema`, `quy_tac_lap` default `'daily'`, `hieu_luc_tu` (bắt buộc, `YYYY-MM-DD`), `hieu_luc_den?` nullable; sai → 400.
- **Luồng**:
  1. (:312-313) ID + `resolveOwnerAccess(req, { manage: true })`.
  2. (:324-328) `LichUongThuoc.findOne({ _id, nguoi_dung_id: access.ownerId })` → 404.
  3. (:330) `newVersion = existing.phien_ban_hien_tai + 1`; (:331) chuẩn `gio_uong` `:00`.
  4. (:332-345) `findOneAndUpdate` cập nhật `gio_uong, quy_tac_lap, hieu_luc_tu, hieu_luc_den ?? null, phien_ban_hien_tai: newVersion`.
  5. (:347-352) `PhienBanLich.create({ lich_uong_thuoc_id, phien_ban: newVersion, anh_chup: schedule.toObject(), nguoi_thay_doi_id })`.
  6. (:354-358) `regenerateScheduleDoses(schedule._id.toString(), access.ownerId, access.timezone)` (`dich_vu_lan_uong.ts:264-278`): xóa lần uống tương lai cũ + sinh lại theo phiên bản mới (`phien_ban_lich`); quá khứ giữ nguyên.
  7. (:359-365) `writeAudit({ ..., hanh_dong: 'update_version', chi_tiet: { phien_ban: newVersion, regeneratedDoses } })`.
  8. (:367) `ok(res, { ...scheduleToJson(schedule), regeneratedDoses })`.

```ts
330:    const newVersion = existing.phien_ban_hien_tai + 1;
347:    await PhienBanLich.create({ lich_uong_thuoc_id: schedule._id, phien_ban: newVersion, ... });
354:    const regeneratedDoses = await regenerateScheduleDoses(schedule._id.toString(), access.ownerId, access.timezone);
```

---

## PHẦN 3: `backend/src/routes/lan_uong_thuoc.ts` (234 dòng)

Mount: `/api/v1/doses`; `router.use(requireAuthMiddleware)` (:16).

Helper:
- `isValidYmdString` (:18-26): kiểm tra ngày lịch thực bằng `Date.UTC` (loại `2026-02-30`).
- `doseToJson` (:28-41): `id, lich_uong_thuoc_id, thuoc_id, thoi_gian_du_kien (ISO), trang_thai, thoi_gian_xac_nhan, xac_nhan_tre, ly_do_khong_uong, hoan_den, so_lan_hoan`.
- `fetchDosesWithMedication(userId, from, to)` (:43-65): `LanUongThuoc.find({ nguoi_dung_id, thoi_gian_du_kien: { $gte, $lte } }).sort({ thoi_gian_du_kien: 1 })` → lấy `Thuoc` theo `medIds` → gắn `ten_thuoc, anh_url, lieu_luong, huong_dan` (fallback `null`).

### 3.1 `GET /api/v1/doses/today` — Lịch uống hôm nay (:67-91)
- **Query**: `?ownerId=`.
- **Luồng**:
  1. (:69-71) `resolveOwnerAccess(req)` → `tz = access.timezone` (múi giờ chủ hồ sơ) → `ymd = todayLocal(tz)` (`utils/thoi_gian.ts:1-3`).
  2. (:72) `generateUpcomingDoses(env.DOSE_GENERATION_DAYS, tz, undefined, access.ownerId)` — bảo đảm đã có lần uống tương lai.
  3. (:74-78) `fetchDosesWithMedication(access.ownerId, startOfLocalDayUtc(tz, ymd), endOfLocalDayUtc(tz, ymd))`.
  4. (:80-81) `confirmed` = đếm `confirmed`; `remaining` = đếm không thuộc `['confirmed','cannot_take','missed']`.
  5. (:83-87) `ok(res, { date: ymd, doses, stats: { confirmed, remaining, total: doses.length } })`.

```ts
72:    await generateUpcomingDoses(env.DOSE_GENERATION_DAYS, tz, undefined, access.ownerId);
83:    ok(res, {
84:      date: ymd, doses,
86:      stats: { confirmed, remaining, total: doses.length },
```

### 3.2 `GET /api/v1/doses/` — Lịch uống theo một ngày (:93-116)
- **Query**: `?date=YYYY-MM-DD` (mặc định `todayLocal(tz)`), `?ownerId=`. Sai định dạng → `badRequest('date phải dạng YYYY-MM-DD')` (:98).
- **Luồng**: `resolveOwnerAccess` (:95) → `fetchDosesWithMedication(access.ownerId, startOfLocalDayUtc(tz, ymd), endOfLocalDayUtc(tz, ymd))` (:100-104) → `ok(res, { date: ymd, doses: doses.map(d => ({ ...d, ten_thuoc: d.ten_thuoc })) })` (:106-112). **Không** gọi `generateUpcomingDoses`.

### 3.3 `POST /api/v1/doses/:id/confirm` — **Xác nhận đã uống** (:118-129)
- **Input**: `{ client_request_id: z.string().min(8).max(64) }` (idempotency key); sai → `badRequest('client_request_id là bắt buộc (8–64 ký tự)')`.
- **Luồng**: (:124) `confirmDose(req.params.id, currentUserId(req), parsed.data.client_request_id, currentTimezone(req))` (`services/dich_vu_lan_uong.ts:18-61`) → (:125) `ok(res, doseToJson(dose))`.
- **Service `confirmDose` chi tiết**:
  - (:24) kiểm tra ObjectId `doseId`, `userId` → 404.
  - (:26-37) `LanUongThuoc.findOneAndUpdate({ _id: doseId, nguoi_dung_id: userId, trang_thai: { $in: ['pending','snoozed','overdue'] } }, { $set: { trang_thai: 'confirmed', thoi_gian_xac_nhan: new Date(), client_request_id, hoan_den: null } }, { new: true })`.
  - (:39-53) Nếu thành công: `isLate = new Date() > dose.thoi_gian_du_kien && isSameLocalDay(dose.thoi_gian_du_kien, tz)` → nếu muộn trong cùng ngày địa phương đặt `xac_nhan_tre = true` + `save()`; `writeAudit(... 'confirm', chi_tiet: { is_late })`; trả dose.
  - (:56-60) Nếu không update được: tìm `existing`; không thấy → 404; khác chủ → `forbidden()` 403; **đã `confirmed` và cùng `client_request_id`** → trả `existing` (**idempotent**); ngược lại → `conflict('Lần uống này đã được xác nhận hoặc trạng thái không cho phép')` 409.

```ts
26:  const dose = await LanUongThuoc.findOneAndUpdate(
27:    { _id: doseId, nguoi_dung_id: userId, trang_thai: { $in: CONFIRMABLE } },
30:        trang_thai: 'confirmed', thoi_gian_xac_nhan: new Date(),
32:        client_request_id: clientRequestId, hoan_den: null,
59:  if (existing.trang_thai === 'confirmed' && existing.client_request_id === clientRequestId) return existing;
```

### 3.4 `POST /api/v1/doses/:id/snooze` — **Nhắc lại / hoãn** (:131-138)
- **Input**: không body. **Luồng**: (:133) `snoozeDose(req.params.id, currentUserId(req), currentTimezone(req))` (`services/dich_vu_lan_uong.ts:78-120`) → (:134) `ok(res, doseToJson(dose))`.
- **Service `snoozeDose` chi tiết**:
  - (:84-90) ObjectId → 404; `LanUongThuoc.findOne({ _id, nguoi_dung_id: userId })` → 404; trạng thái không thuộc `['pending','snoozed','overdue']` → `conflict` 409.
  - (:93-94) `NguoiDung.findById(userId)` → `readSnoozeSettings(user?.tuy_chon)` → `{ minutes: 10 (5–30), max: 3 (1–5) }` (`utils/tuy_chon.ts:30-37`).
  - (:96-98) `existing.so_lan_hoan >= max` → `conflict(`Đã nhắc lại tối đa ${max} lần`)`.
  - (:99-106) `until = addMinutes(now, minutes)`; `snoozeDenyReason(thoi_gian_du_kien, until, tz)` (:68-76):
    - `'DAY'` nếu `!isSameLocalDayAs(until, doseScheduledAt, tz)` → 409 `'Giờ nhắc lại vượt quá 23:59 giờ địa phương của ngày uống thuốc'`;
    - `'LIMIT'` nếu `until > doseScheduledAt + MISSED_AFTER_MINUTES (30)` → 409 `'Giờ nhắc lại vượt quá thời gian cho phép của lần uống'`.
  - (:108-119) `findOneAndUpdate({ _id, nguoi_dung_id, trang_thai: { $in: SNOOZABLE }, so_lan_hoan: { $lt: max } }, { $set: { trang_thai: 'snoozed', hoan_den: until }, $inc: { so_lan_hoan: 1 } }, { new: true })`; null → 409.

```ts
68:  export function snoozeDenyReason(doseScheduledAt: Date, until: Date, tz: string): 'DAY' | 'LIMIT' | null {
73:    if (!isSameLocalDayAs(until, doseScheduledAt, tz)) return 'DAY';
74:    if (until.getTime() > addMinutes(doseScheduledAt, MISSED_AFTER_MINUTES).getTime()) return 'LIMIT';
108:    { $set: { trang_thai: 'snoozed', hoan_den: until }, $inc: { so_lan_hoan: 1 } },
```

### 3.5 `POST /api/v1/doses/:id/cannot-take` — **Báo không thể uống** (:140-153)
- **Input**: `{ ly_do_khong_uong: z.string().min(1).max(500) }`; sai → `badRequest('Lý do không thể uống là bắt buộc (1–500 ký tự)')`.
- **Luồng**:
  1. (:146) `cannotTakeDose(req.params.id, currentUserId(req), parsed.data.ly_do_khong_uong)` (`dich_vu_lan_uong.ts:122-145`): validate lý do + ObjectId → `findOneAndUpdate({ _id, nguoi_dung_id, trang_thai: { $nin: ['confirmed','cannot_take'] } }, { $set: { trang_thai: 'cannot_take', ly_do_khong_uong: reason, hoan_den: null } }, { new: true })`; null → 404 nếu không có, 409 nếu đã ghi nhận; `writeAudit(... 'cannot_take')`.
  2. (:147) `ok(res, doseToJson(dose))` **trước** khi báo người thân.
  3. (:148-149) **Best-effort push tức thời**: `void notifyRelativeAlert(req.params.id, { sender: firebasePushSender }).catch(() => {})` — không chặn response; cron (`processDueNotifications`) là lưới an toàn nếu gửi lỗi/chưa có thiết bị.

```ts
146:    const dose = await cannotTakeDose(req.params.id, currentUserId(req), parsed.data.ly_do_khong_uong);
147:    ok(res, doseToJson(dose));
149:    void notifyRelativeAlert(req.params.id, { sender: firebasePushSender }).catch(() => {});
```

### 3.6 `GET /api/v1/doses/range` — Thống kê theo ngày (:155-206)
- **Query**: `from`, `to` (bắt buộc, `isValidYmdString`), `?ownerId=`. Lỗi: `badRequest('from và to phải là ngày hợp lệ dạng YYYY-MM-DD')`, `toUtc < fromUtc` → 400, `spanDays > 62` → `badRequest('Chỉ hỗ trợ khoảng ngày tối đa 62 ngày')`.
- **Luồng**: `resolveOwnerAccess` (:157) → `generateUpcomingDoses(env.DOSE_GENERATION_DAYS, tz, undefined, access.ownerId)` (:175) → `LanUongThuoc.find({ nguoi_dung_id: access.ownerId, thoi_gian_du_kien: { $gte, $lte } }).select('thoi_gian_du_kien trang_thai').sort(...)` (:177-183) → gom nhóm theo `localYmd(dose.thoi_gian_du_kien, tz)` thành `{ date, total, confirmed, missed, cannotTake, remaining }` (:185-200; mọi trạng thái khác `confirmed/missed/cannot_take` tính `remaining`) → `ok(res, { from, to, days: Array.from(map.values()) })` (:202).

### 3.7 `GET /api/v1/doses/:id` — Chi tiết một lần uống (:208-232)
- **Input**: ObjectId `:id` (sai → 404), `?ownerId=`.
- **Luồng**: `LanUongThuoc.findById` (:211) → 404 → `resolveOwnerAccess(req, { fallbackOwnerId: dose.nguoi_dung_id.toString() })` (:215; comment :213-214: không có `?ownerId=` thì suy chủ hồ sơ từ lần uống để người thân có `xem_lich` mở được link từ notification) → nếu `dose.nguoi_dung_id !== access.ownerId` → 404 (:216) → `Thuoc.findById(dose.thuoc_id)` (:217) → `ok(res, { ...doseToJson(dose), ten_thuoc, anh_url, lieu_luong, huong_dan, canAct: !access.isRelative, mui_gio: access.timezone })` (:218-228). `canAct: false` cho người thân để UI ẩn nút hành động.

---

## PHẦN 4: `backend/src/routes/nguoi_than.ts` (286 dòng)

Mount: `/api/v1/family`; `router.use(requireAuthMiddleware)` (:17). Hằng số: `INVITE_TTL_MINUTES = 15`, `INVITE_MAX_PER_MINUTE = 5` (:19-20); `hashCode(code) = sha256` (:22-24) — DB chỉ lưu hash của mã 6 số.

### 4.1 `POST /api/v1/family/invites` — **Tạo mã mời người thân** (:26-57)
- **Input**: không body.
- **Luồng**:
  1. (:28-31) Rate limit: `LoiMoiNguoiThan.countDocuments({ chu_so_huu_id: userId, createdAt: { $gte: now - 60s } }) >= 5` → `rateLimited('Quá nhiều yêu cầu tạo mã mời, thử lại sau')` **429**.
  2. (:33-34) `code = String(randomInt(100000, 1000000))` (6 chữ số, crypto); `expiresAt = now + 15 phút`.
  3. (:36) **Thu hồi mã cũ**: `LoiMoiNguoiThan.updateMany({ chu_so_huu_id: userId, trang_thai: 'pending' }, { $set: { trang_thai: 'revoked' } })`.
  4. (:38-43) `LoiMoiNguoiThan.create({ chu_so_huu_id: userId, code_hash: hashCode(code), het_han_luc: expiresAt, trang_thai: 'pending' })`.
  5. (:45-51) `writeAudit({ doi_tuong: 'invite', hanh_dong: 'create', chi_tiet: { het_han_luc } })`.
  6. (:53) `ok(res, { code, het_han_luc: expiresAt.toISOString() }, 201)` — **mã plaintext chỉ trả lại đúng 1 lần này**.

```ts
33:    const code = String(randomInt(100000, 1000000));
34:    const expiresAt = new Date(Date.now() + INVITE_TTL_MINUTES * 60_000);
36:    await LoiMoiNguoiThan.updateMany({ chu_so_huu_id: userId, trang_thai: 'pending' }, { $set: { trang_thai: 'revoked' } });
40:      code_hash: hashCode(code),
53:    ok(res, { code, het_han_luc: expiresAt.toISOString() }, 201);
```

### 4.2 `POST /api/v1/family/invites/:code/accept` — **Chấp nhận mã mời** (:59-107)
- **Input**: `:code` phải `/^\d{6}$/` (sai → 400 `'Mã mời phải gồm 6 chữ số'`).
- **Luồng**:
  1. (:65-66) `LoiMoiNguoiThan.findOne({ code_hash: hashCode(code), trang_thai: 'pending' })` → null → `notFound('Mã mời không tồn tại hoặc đã hết hạn')`.
  2. (:67-71) Hết hạn → đánh dấu `invite.trang_thai = 'expired'`, `save()`, throw `notFound('Mã mời đã hết hạn')`.
  3. (:72) Mã của chính mình → `badRequest('Không thể kết nối với chính mình')`.
  4. (:74-79) Đã có `KetNoiNguoiThan` active giữa 2 bên → `conflict('Đã kết nối với người này')`.
  5. (:81-88) `KetNoiNguoiThan.create({ chu_so_huu_id: invite.chu_so_huu_id, nguoi_than_id: userId, loi_moi_id: invite._id, trang_thai: 'active', quyen: { xem_lich: true, quan_ly_thuoc: false, canh_bao_nguoi_than: true }, thoi_gian_ket_noi: new Date() })`.
  6. (:89-91) `invite.trang_thai = 'accepted'`, `save()`, `writeAudit(... 'accept_invite')`.
  7. (:93-103) `NguoiDung.findById(invite.chu_so_huu_id)` → `ok(res, { id, chu_so_huu: { id, ho_ten }, quyen, thoi_gian_ket_noi }, 201)`.

```ts
86:        quyen: { xem_lich: true, quan_ly_thuoc: false, canh_bao_nguoi_than: true },
```

→ **Quyền mặc định**: xem lịch = có, quản lý thuốc = **không**, cảnh báo người thân = có.

### 4.3 `GET /api/v1/family/connections` — Danh sách kết nối (:109-144)
- **Luồng**: `KetNoiNguoiThan.find({ trang_thai: 'active', $or: [{ chu_so_huu_id: userId }, { nguoi_than_id: userId }] }).sort({ thoi_gian_ket_noi: -1 })` (:112-116) → lấy thông tin "bên còn lại" từ `NguoiDung` (:118-122) → map thành `{ id, role: isOwner ? 'owner' : 'relative', user: { id, ho_ten, so_dien_thoai, mui_gio }, quyen, thoi_gian_ket_noi }` (:124-139) → `ok(res, result)` (:140).

### 4.4 `GET /api/v1/family/alerts` — Cảnh báo người thân đã nhận (:146-233)
- **Luồng**:
  1. (:150-154) `KetNoiNguoiThan.find({ trang_thai: 'active', 'quyen.canh_bao_nguoi_than': true, $or: [chu_so_huu_id | nguoi_than_id = userId] })` (dotted path vì alias tiếng Việt).
  2. (:157-167) `ownerIds` = tập "bên còn lại" của mỗi kết nối (hỗ trợ **cả hai chiều** tạo mã mời); rỗng → `ok(res, [])`.
  3. (:169-176) `NhatKyThongBao.find({ loai: 'relative_alert' }).sort({ gui_luc: -1 }).limit(200)`; rỗng → `[]`.
  4. (:178-200) Lấy `doseIds`, `LichSuThongBao.find({ nguoi_dung_id: userId, loai: 'relative_alert', lan_uong_thuoc_id: { $in: doseIds } })` để có **trạng thái gửi đúng riêng cho người gọi**, `LanUongThuoc.find({ _id: { $in: doseIds }, nguoi_dung_id: { $in: ownerIds } })`, `Thuoc`, `NguoiDung` (chủ hồ sơ).
  5. (:202-227) Duyệt log, bỏ qua liều không thuộc `ownerIds` hoặc đã thấy, map thành `{ id, lan_uong_thuoc_id, chu_so_huu_id, ownerName, ownerTimezone, ten_thuoc, anh_url, thoi_gian_du_kien, trang_thai, ly_do_khong_uong, gui_luc, deliveryStatus, deliveryError }`; **tối đa 30 phần tử**; `deliveryStatus` ưu tiên `history?.trang_thai ?? log.trang_thai`.
  6. (:229) `ok(res, items)`.

```ts
222:        gui_luc: (history?.gui_luc ?? log.gui_luc).toISOString(),
223:        deliveryStatus: history?.trang_thai ?? log.trang_thai,
224:        deliveryError: history?.loi ?? log.loi,
226:      if (items.length >= 30) break;
```

### 4.5 `PATCH /api/v1/family/connections/:id/permissions` — **Đổi quyền người thân** (:235-267)
- **Input** `permSchema` (:235-239): 3 boolean optional `xem_lich`, `quan_ly_thuoc`, `canh_bao_nguoi_than`; sai → 400.
- **Luồng**: `KetNoiNguoiThan.findById` (:245) → không có hoặc không `active` → 404 → **`conn.chu_so_huu_id.toString() !== currentUserId(req)` → `forbidden('Chỉ chủ hồ sơ được đổi quyền')` 403** (:247) → merge từng quyền với giá trị cũ (:249-253) → `save()` → `writeAudit(... 'update_permissions', chi_tiet: { quyen })` → `ok(res, { id, quyen })`.

```ts
247:    if (conn.chu_so_huu_id.toString() !== currentUserId(req)) throw forbidden('Chỉ chủ hồ sơ được đổi quyền');
249:    const quyen = {
250:      xem_lich: parsed.data.xem_lich ?? conn.quyen.xem_lich,
251:      quan_ly_thuoc: parsed.data.quan_ly_thuoc ?? conn.quyen.quan_ly_thuoc,
252:      canh_bao_nguoi_than: parsed.data.canh_bao_nguoi_than ?? conn.quyen.canh_bao_nguoi_than,
```

### 4.6 `DELETE /api/v1/family/connections/:id` — Hủy kết nối (:269-284)
- **Luồng**: `findById` (:272) → không có/không active → 404 → chỉ `chu_so_huu_id` hoặc `nguoi_than_id` được hủy, else `forbidden()` (:274) → `trang_thai = 'revoked'`, `thoi_gian_huy = new Date()` (:276-278) → `writeAudit(... 'revoke')` (:279) → `ok(res, { id, trang_thai: 'revoked' })` (:280).

---

## PHẦN 5: `backend/src/routes/nhat_ky_suc_khoe.ts` (93 dòng)

Mount: `/api/v1/health-logs`; `router.use(requireAuthMiddleware)` (:11). `toJson` (:13-28): `id, lan_uong_thuoc_id, thuoc_id, ten_thuoc, loai, thoi_gian_du_kien, thoi_gian_xac_nhan, thoi_gian_hoi, cau_hoi, cau_tra_loi, ghi_chu_tra_loi, thoi_gian_tra_loi`.

### 5.1 `GET /api/v1/health-logs/` — Danh sách nhật ký (:34-64)
- **Query**: `from`, `to` (`YYYY-MM-DD`, múi giờ `currentTimezone(req)`), `page` ≥1, `pageSize` 1–50 (mặc định 20). Sai `from`/`to` → `badRequest('from phải dạng YYYY-MM-DD')` / `'to phải...'`.
- **Luồng**: (:36-39) lấy `userId`, `tz`, `page`, `pageSize` → (:41-51) dựng `where = { nguoi_dung_id: userId }` + `thoi_gian_hoi: { $gte: startOfLocalDayUtc(tz, from), $lte: endOfLocalDayUtc(tz, to) }` → (:53-58) `countDocuments(where)` + `find(where).sort({ thoi_gian_hoi: -1 }).limit(pageSize).skip((page-1)*pageSize)` → (:60) `ok(res, { items: rows.map(toJson), page, pageSize, total })`.
- **Lưu ý**: chỉ lấy nhật ký của **chính người dùng** (không có `resolveOwnerAccess`).

### 5.2 `PATCH /api/v1/health-logs/:id` — Trả lời nhanh cảm giác sau uống thuốc (:66-91)
- **Input** `answerSchema` (:66-69): `cau_tra_loi` enum `['good','tired','dizzy','unwell','other']` (bắt buộc), `ghi_chu_tra_loi` ≤500 optional/nullable. Sai → `badRequest('Câu trả lời không hợp lệ')`. ObjectId sai → 404.
- **Luồng**: `NhatKySucKhoe.findOne({ _id: req.params.id, nguoi_dung_id: userId })` (:79) → null → 404 → gán `cau_tra_loi`, `ghi_chu_tra_loi` (trim hoặc `null`), `thoi_gian_tra_loi = new Date()` (:82-84) → `save()` (:85) → `ok(res, toJson(log))` (:87).

---

## PHẦN 6: `backend/src/routes/thong_bao.ts` (221 dòng)

Mount: `/api/v1/notifications`; `router.use(requireAuthMiddleware)` (:12).
- `historyToJson` (:26-38) → `{ id, lan_uong_thuoc_id, loai, tieu_de, noi_dung, du_lieu, gui_luc, trang_thai: 'sent'|'failed'|'expired', loi }`.
- `formatTime(date, timezone)` (:40-47) `Intl.DateTimeFormat('vi-VN', { timeZone, hour, minute, hour12: false })`.
- `legacyToJson` (:53-99): tái tạo nội dung cho `NhatKyThongBao` cũ theo `loai` (`scheduled_reminder` → "Đến giờ uống thuốc" + tên thuốc/giờ/liều/hướng dẫn; `overdue` → "Quá giờ uống thuốc"; `snooze` → "Nhắc lại: uống thuốc"; `wellness_check` → "Hỏi thăm sức khỏe"; `default` incl. `relative_alert` → `null` vì không thuộc lịch sử chủ hồ sơ).

### 6.1 `GET /api/v1/notifications/` — Lịch sử push (:107-159)
- **Query**: `page` ≥1, `pageSize` 1–50 (mặc định 20).
- **Luồng**:
  1. (:115-119) `LichSuThongBao.find({ nguoi_dung_id: userId }).sort({ gui_luc: -1 })` (không dùng `lean()` để giữ alias/toJSON transform) → `historyItems`, tạo `historyKeys = Set(`${doseId ?? 'null'}:${loai}`)` để khử trùng.
  2. (:121-126) Lấy `LanUongThuoc` của user → `doseById`, `doseIds`, `medicationIds`; lấy `Thuoc` → `medicationById`.
  3. (:128-135) Nếu có `doseIds`: `NhatKyThongBao.find({ lan_uong_thuoc_id: { $in: doseIds }, loai: { $in: ['scheduled_reminder','overdue','snooze','wellness_check'] } }).sort({ gui_luc: -1 }).limit(500)`.
  4. (:137-147) Với mỗi log: bỏ qua nếu thiếu dose hoặc key đã có trong `historyKeys`/`seenLegacyKeys`; gọi `legacyToJson(log, dose, medication, timezone)` rồi đẩy vào `legacyItems`.
  5. (:149-155) Gộp `[...historyItems, ...legacyItems]` sort giảm theo `gui_luc`, `total = merged.length`, phân trang bằng `slice`, `ok(res, { items, page, pageSize, total })`.

### 6.2 `POST /api/v1/notifications/test` — Gửi push thử (:165-219)
- **Input**: không. **Luồng**:
  1. (:168-172) `ThietBi.find({ nguoi_dung_id: userId, trang_thai: 'active', bat_thong_bao: true })`.
  2. (:174-182) Không có thiết bị → `ok(res, { sent: 0, failed: 0, total: 0, message: 'Chưa có thiết bị đăng ký nhận thông báo...' })`.
  3. (:184-195) `tag = 'test-' + Date.now()`, tiêu đề `'Thông báo thử'`; gọi `firebasePushSender(tokens, { title, body, tag, data: { type: 'test', title, body, tag, url: '/thong_bao' } })` (`services/dich_vu_thong_bao.ts:172-186`).
  4. (:197-200) Token `invalid` → `ThietBi.updateMany({ fcm_token: { $in: invalidTokens } }, { $set: { trang_thai: 'invalid' } })`.
  5. (:202-215) `ok(res, { sent, failed, total, message, errors: ... })` — `errors` chỉ chứa 16 ký tự đầu của mỗi token lỗi + `error`.
- **Lưu ý**: endpoint này **không ghi** `NhatKyThongBao` / `LichSuThongBao`.

```ts
187:    const results = await firebasePushSender(devices.map((device) => device.fcm_token), {
193:        data: { type: 'test', title, body, tag, url: '/thong_bao' },
199:      await ThietBi.updateMany({ fcm_token: { $in: invalidTokens } }, { $set: { trang_thai: 'invalid' } });
```

---

## PHẦN 7: `backend/src/routes/lich_su.ts` (69 dòng)

Mount: `/api/v1/history`; `router.use(requireAuthMiddleware)` (:13).

### 7.1 `GET /api/v1/history/` — Lịch sử uống thuốc (:15-67)
- **Query**: `?ownerId=`, `from`, `to` (`YYYY-MM-DD`, múi giờ `access.timezone`), `medicationId` (ObjectId), `page` ≥1, `pageSize` 1–50 (mặc định 20). Sai `from`/`to` → 400; `medicationId` sai → `badRequest('medicationId không hợp lệ')`.
- **Luồng**:
  1. (:17-19) `resolveOwnerAccess(req)`, `page`, `pageSize`.
  2. (:21-24) `where = { nguoi_dung_id: access.ownerId, trang_thai: { $in: ['confirmed','cannot_take','missed'] } }` — **chỉ trả kết quả cuối**, không trả `pending/snoozed/overdue`.
  3. (:26-41) Thêm `thoi_gian_du_kien` `$gte/$lte` theo `startOfLocalDayUtc/endOfLocalDayUtc(tz, ...)`, thêm `thuoc_id` nếu có `medicationId`.
  4. (:43-48) `countDocuments(where)` + `find(where).sort({ thoi_gian_du_kien: -1 }).limit(pageSize).skip(...)`.
  5. (:50-52) `Thuoc.find({ _id: { $in: medIds } })` → `medMap`.
  6. (:54-63) `ok(res, { items: rows.map(d => ({ ...doseToJson(d), ten_thuoc: medMap.get(...)?... ?? null, thoi_gian_nhac: d.thoi_gian_nhac ? toISOString() : null })), page, pageSize, total })` (`doseToJson` import từ `./lan_uong_thuoc` :10).

```ts
21:    const where: Record<string, unknown> = {
22:      nguoi_dung_id: access.ownerId,
23:      trang_thai: { $in: ['confirmed', 'cannot_take', 'missed'] },
24:    };
```

---

## PHẦN 8: `backend/src/routes/quan_tri.ts` (148 dòng) — Quản trị

Mount: `/api/v1/admin`; `router.use(requireAuthMiddleware, requireStaffMiddleware)` (:31) → `manager` hoặc `admin`. Comment :24-27: khu vực vận hành riêng (`/admin` trên web), **không phải màn hình M09**.
Schema: `listQuerySchema` (:33-37) `q` ≤100, `page` int ≥1, `pageSize` int 1–50; `targetUserId` (:57-61) `mongoose.isValidObjectId` else 404; `statusSchema` (:63) `{ disabled: boolean }`; `roleSchema` (:91) `vai_tro: enum ['user','manager','admin']`; `limitSchema` (:116) `limit` coerce int 1–100 optional.

### 8.1 `GET /api/v1/admin/summary` (:39-45)
→ `getSummary()` (`services/dich_vu_quan_tri.ts:52-77`): 8 số đếm 24h qua (`users, disabledUsers, activeMedications, doses24h, confirmed24h, activeConnections, activeDevices, failedNotifications24h`), không dữ liệu y tế chi tiết.

### 8.2 `GET /api/v1/admin/users` (:47-55)
→ validate `listQuerySchema` (lỗi → 400) → `listUsers(parsed.data)` (`dich_vu_quan_tri.ts:102-137`): tìm theo `ho_ten` regex escape không phân biệt hoa/thường, trả `{ items: [{ id, ho_ten, vai_tro, disabled, createdAt }], page, pageSize, total }` (không trả SĐT/email/thông tin y tế).

### 8.3 `PATCH /api/v1/admin/users/:id/status` — Khóa/mở tài khoản (:65-81)
→ validate `statusSchema` (sai → `badRequest('Thiếu trạng thái khóa (disabled: true/false)')`) → `setUserDisabled(currentUserId(req), currentUserRole(req), targetUserId(req), disabled)` (`dich_vu_quan_tri.ts:244-278`): cấm tự khóa, kiểm tra user tồn tại & có `firebase_uid`, `manager` chỉ thao tác trên `vai_tro = 'user'`, gọi `setFirebaseUserDisabled` trước + `revokeFirebaseRefreshTokens` khi khóa (lỗi → 503), cập nhật `thoi_gian_vo_hieu_hoa`, `writeAudit('admin_lock'|'admin_unlock')`, trả `{ id, disabled }`.

### 8.4 `POST /api/v1/admin/users/:id/reset-password` — **Luôn từ chối 403** (:83-89)

```ts
83:  router.post(
84:    '/users/:id/reset-password',
85:    requireAdminMiddleware,
86:    async (_req: Request, _res: Response, next: NextFunction) => {
87:      next(forbidden('Vì bảo mật, quản trị viên không được phép đổi/đặt lại mật khẩu của người dùng. Người dùng hãy tự đổi mật khẩu trong mục Hồ sơ/Cài đặt.'));
```

→ Dù đã qua `requireAdminMiddleware`, route cố tình trả 403 `FORBIDDEN`.

### 8.5 `PATCH /api/v1/admin/users/:id/role` — Đổi vai trò (:93-105)
→ `requireAdminMiddleware` → validate `roleSchema` (sai → `badRequest('Vai trò phải là user, manager hoặc admin')`) → `setUserRole(actor, target, role)` (`dich_vu_quan_tri.ts:281-316`): cấm tự đổi, giữ ít nhất 1 admin đang hoạt động, lưu + `writeAudit('admin_set_role')`, trả `{ id, vai_tro }`.

### 8.6 `DELETE /api/v1/admin/users/:id` — Xóa vĩnh viễn (:107-114)
→ `requireAdminMiddleware` → `deleteUserPermanently(currentUserId(req), targetUserId(req), currentUserRole(req) ?? 'user')` (`dich_vu_quan_tri.ts:319-411`): chỉ admin, không tự xóa, chỉ xóa `vai_tro = 'user'`; gom `doseIds, scheduleIds, deviceIds` → xóa dữ liệu phụ (`NhatKyThongBao, LichSuThongBao, NhatKySucKhoe, PhienBanLich, NhatKyHeThong`) → xóa `LanUongThuoc, LichUongThuoc, Thuoc, ThietBi, LoiMoiNguoiThan, KetNoiNguoiThan` → `writeAudit('admin_delete_user')` với `adminId` → best-effort `revokeFirebaseRefreshTokens` + `deleteFirebaseUser` → `NguoiDung.deleteOne` → `{ id, deleted: true }`.

### 8.7 `GET /api/v1/admin/notifications` (:118-126)
→ validate `limitSchema` → `listFailedNotifications(limit ?? 20)` (`dich_vu_quan_tri.ts:152-171`): aggregate `NhatKyThongBao` 30 ngày gần nhất, `trang_thai: 'failed'`, `$group` theo `{ loai, kenh, loi }`, `$sort count:-1`, `$limit`, map `loi` qua `notificationErrorLabel`; **không trả người nhận/nội dung**.

### 8.8 `GET /api/v1/admin/audit-logs` (:128-136)
→ validate `limitSchema` → `listAuditLogs(limit ?? 20)` (`dich_vu_quan_tri.ts:223-237`): chỉ `hanh_dong ∈ ['admin_lock','admin_unlock','admin_set_role','admin_delete_user']`, trả `{ id, hanh_dong, createdAt }`.

### 8.9 `GET /api/v1/admin/devices` (:138-146)
→ validate `limitSchema` → `listDevices(limit ?? 30)` (`dich_vu_quan_tri.ts:195-221`): `ThietBi.find({}).sort({ lan_cuoi_thay: -1, createdAt: -1 }).limit(...).populate('nguoi_dung_id', 'ho_ten so_dien_thoai')`, trả `{ id, userId, userName, userPhone, nen_tang, trinh_duyet, trang_thai, bat_thong_bao, lan_cuoi_thay, createdAt }`.

---

## PHẦN 9: `backend/src/routes/tai_len.ts` (61 dòng) — Upload ảnh thuốc

Mount: `/api/v1/uploads`; `router.use(requireAuthMiddleware)` (:11).
- Cấu hình multer (:13-25): `MAX_IMAGE_BYTES = 8 * 1024 * 1024` (8MB), `memoryStorage()`, `limits: { fileSize: 8MB, files: 1 }`, `fileFilter` chỉ cho MIME `/^image\/(jpeg|png|webp|gif)$/i`, else `cb(badRequest('Chỉ hỗ trợ ảnh JPEG, PNG, WEBP hoặc GIF'))`.
- `EXT_BY_MIME` (:27-32): jpeg→jpg, png→png, webp→webp, gif→gif.

### 9.1 `POST /api/v1/uploads/medication-image` (:34-59)
- **Middleware**: `requireAuthMiddleware`, `upload.single('file')` (multipart field `file`).
- **Input**: 1 file ảnh ≤8MB, MIME JPEG/PNG/WEBP/GIF. Lỗi Multer `LIMIT_FILE_SIZE` → 400 "Ảnh quá lớn (tối đa 8MB)" (`xu_ly_loi.ts:19-30`).
- **Luồng**:
  1. (:41-44) `req.file` thiếu / buffer rỗng → `badRequest('Thiếu file ảnh')`; `EXT_BY_MIME[mimetype]` không có → `badRequest('Định dạng ảnh không được hỗ trợ')`.
  2. (:47-49) `uploadFolderName = 'ảnh thuốc'`; `dir = path.resolve(__dirname, '../../uploads', 'ảnh thuốc')` → `fs.mkdir(dir, { recursive: true })` (ổn định bất kể cwd).
  3. (:50-51) `filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`` → `fs.writeFile(path.join(dir, filename), file.buffer)`.
  4. (:53-55) `relativePath = `/uploads/${encodeURIComponent(uploadFolderName)}/${filename}``; `origin = `${req.protocol}://${req.get('host')}`` (cần `trust proxy` ở `ung_dung.ts:24`) → `ok(res, { url: `${origin}${relativePath}`, path: relativePath }, 201)`.

```ts
48:    const dir = path.resolve(__dirname, '../../uploads', uploadFolderName);
50:    const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
53:    const relativePath = `/uploads/${encodeURIComponent(uploadFolderName)}/${filename}`;
55:    ok(res, { url: `${origin}${relativePath}`, path: relativePath }, 201);
```

- **Phục vụ file**: `app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: '7d' }))` (`ung_dung.ts:44`). URL dạng `https://<host>/uploads/%E1%BA%A3nh%20thu%E1%BB%91c/<timestamp>-<hex>.jpg`.

---

## PHẦN 10: `backend/src/services/*.ts` (4 file)

## 10.1 `services/dich_vu_email.ts` (84 dòng)
- Hằng `APP_NAME = 'Ứng dụng Nhắc lịch uống thuốc & theo dõi sức khỏe người cao tuổi MediRemind'` (:7); biến `transporter` cache (:9).
- `getTransporter()` (:11-33): đọc `SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS`; thiếu → `throw new Error('Chưa cấu hình SMTP...')`; `nodemailer.createTransport({ host, port, secure: env.SMTP_SECURE ?? port === 465, auth: { user, pass } })`; cache vào `transporter`.
- `readTemplate(fileName)` (:35-38): `path.resolve(__dirname, '../../templates', fileName)` → `fs.readFileSync(full, 'utf8')`.
- `renderTemplate(fileName, vars)` (:40-46): thay thế tuần tự `%KEY%` bằng `value` qua `html.split(...).join(...)` (không escape HTML).
- `fromAddress()` (:48-50): `env.MAIL_FROM || `"${APP_NAME}" <${env.SMTP_USER}>``.
- `logoAttachment()` (:52-56): nếu tồn tại `templates/LOGO.png` → đính kèm inline `{ filename: 'logo.png', path, cid: 'app-logo', contentDisposition: 'inline' }`, khớp `<img src="cid:app-logo">` trong 2 template; không có file → `[]`.
- `sendVerificationEmailMail(to, link)` (:58-68): `renderTemplate('xac-minh-email.html', { LINK: link })` → `sendMail({ from, to, subject: 'Xác minh email cho tài khoản của bạn', html, text, attachments: logoAttachment() })`. **Được gọi** bởi `POST /api/v1/users/me/send-verification-email` (`nguoi_dung.ts:325`).
- `sendPasswordResetEmailMail(to, link)` (:70-80): `renderTemplate('dat-lai-mat-khau.html', { LINK: link })` → `subject: 'Đặt lại mật khẩu cho tài khoản của bạn'` + text + logo. **Hiện không có route backend nào gọi**; `config/firebase.ts:157-162` có `generatePasswordResetLink` nhưng cũng chưa được gọi trong routes/services.
- `isMailConfigured()` (:82-84): `!!(SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS)`.

```ts
58:  export async function sendVerificationEmailMail(to: string, link: string): Promise<void> {
59:    const html = renderTemplate('xac-minh-email.html', { LINK: link });
60:    await getTransporter().sendMail({ ... subject: 'Xác minh email cho tài khoản của bạn', ... });
```
```ts
70:  export async function sendPasswordResetEmailMail(to: string, link: string): Promise<void> {
71:    const html = renderTemplate('dat-lai-mat-khau.html', { LINK: link });
```

## 10.2 `services/dich_vu_lan_uong.ts` (278 dòng) — Sinh & chuyển trạng thái lần uống

Hằng: `OVERDUE_AFTER_MINUTES = 15`, `MISSED_AFTER_MINUTES = 30` (:12-13); `CONFIRMABLE = SNOOZABLE = ['pending','snoozed','overdue']` (:15-16), `CANCELABLE` (:222) giống vậy.

| Hàm | Dòng | Mục đích & luồng |
|---|---|---|
| `confirmDose(doseId, userId, clientRequestId, tz)` | :18-61 | Xác nhận đã uống; `findOneAndUpdate` atomic + idempotent theo `client_request_id`; gắn `xac_nhan_tre` nếu xác nhận sau giờ dự kiến nhưng cùng ngày địa phương; `writeAudit('confirm', { is_late })`; lỗi 404/403/409 (chi tiết mục 3.3). |
| `snoozeDenyReason(doseScheduledAt, until, tz)` | :68-76 | Trả `'DAY'` nếu giờ nhắc lại khác ngày địa phương với lần uống; `'LIMIT'` nếu vượt quá `doseScheduledAt + 30 phút`; else `null`. |
| `snoozeDose(doseId, userId, tz, now)` | :78-120 | Kiểm tra trạng thái `SNOOZABLE`, đọc `readSnoozeSettings(user.tuy_chon)` (mặc định 10' × 3 lần), kiểm tra `so_lan_hoan >= max`, `snoozeDenyReason`, `findOneAndUpdate` đặt `snoozed`, `hoan_den = now + minutes`, `$inc so_lan_hoan`; lỗi 404/409. |
| `cannotTakeDose(doseId, userId, reason)` | :122-145 | Validate lý do (1–500), `findOneAndUpdate` `trang_thai: 'cannot_take'`, `ly_do_khong_uong`, `hoan_den: null` với điều kiện `$nin: ['confirmed','cannot_take']`; `writeAudit('cannot_take')`; 400/404/409. |
| `transitionOverdueAndMissed()` | :147-163 | **Cron mỗi phút** (`jobs/lap_lich.ts:9-11`): `pending` có `thoi_gian_du_kien <= now-15' && > now-30'` → `overdue`; `['pending','snoozed','overdue']` có `thoi_gian_du_kien <= now-30'` → `missed`; trả `{ overdue, missed }` = `modifiedCount`. |
| `generateUpcomingDoses(days, tz, onlyScheduleId?, onlyUserId?)` | :170-220 | `LichUongThuoc.find({ trang_thai:'active', [_id], [nguoi_dung_id] }).populate('thuoc')`; bỏ qua nếu thuốc không `active`; với mỗi ngày `d = 0..ceil(days)` từ `now`, lấy `ymd = localYmd(day, tz)` (en-CA), kiểm tra `hieu_luc_tu <= ymd <= hieu_luc_den`, tính `scheduledAt = localDateTimeToUtc(ymd, gio_uong, tz)` (`utils/thoi_gian.ts:57-65`), bỏ qua nếu `< now`, `LanUongThuoc.create({ lich_uong_thuoc_id, thuoc_id, nguoi_dung_id, thoi_gian_du_kien, phien_ban_lich: schedule.phien_ban_hien_tai })`; lỗi duplicate → `skipped++`. Trả `{ created, skipped }`. |
| `deleteFutureDosesForMedication(medicationId, userId, now)` | :228-240 | `LanUongThuoc.deleteMany({ thuoc_id, nguoi_dung_id, trang_thai: { $in: CANCELABLE }, thoi_gian_du_kien: { $gt: now } })` → `deletedCount` (B15 ngừng thuốc). |
| `deleteFutureDosesForSchedule(scheduleId, userId, now)` | :246-258 | Tương tự nhưng lọc `lich_uong_thuoc_id` (ngừng 1 lịch). |
| `regenerateScheduleDoses(scheduleId, userId, tz, now)` | :264-278 | Xóa tương lai theo lịch cũ rồi `generateUpcomingDoses(env.DOSE_GENERATION_DAYS, tz, scheduleId)` → `result.created` (B14 đổi giờ lịch). |

```ts
152:  const overdueResult = await LanUongThuoc.updateMany(
153:    { trang_thai: 'pending', thoi_gian_du_kien: { $lte: overdueBefore, $gt: missedBefore } },
154:    { $set: { trang_thai: 'overdue' } },
157:  const missedResult = await LanUongThuoc.updateMany(
158:    { trang_thai: { $in: ['pending', 'snoozed', 'overdue'] }, thoi_gian_du_kien: { $lte: missedBefore } },
159:    { $set: { trang_thai: 'missed' } },
```
```ts
197:      if (ymd < schedule.hieu_luc_tu) continue;
199:      if (schedule.hieu_luc_den && ymd > schedule.hieu_luc_den) continue;
201:      const scheduledAt = localDateTimeToUtc(ymd, `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, tz);
205:        await LanUongThuoc.create({ ..., phien_ban_lich: schedule.phien_ban_hien_tai });
```

## 10.3 `services/dich_vu_thong_bao.ts` (929 dòng) — Push/FCM/Expo + cron thông báo

**Kiểu & hằng**: `PushKind = 'scheduled_reminder'|'overdue'|'snooze'|'relative_alert'|'wellness_check'` (:15); `PushPayload { title, body, tag, channelId?, categoryId?, data: Record<string,string> }` (:18-27; comment :17 **data-only** để Service Worker tự hiển thị/điều khiển actions); `PushResult { token, ok, invalid, error? }` (:29-35); `PushSender` (:38); `NotifyDeps { sender, now?, sleep?, maxAttempts? }` (:40-48); `NotifyOutcome { status: 'sent'|'failed'|'expired'|'skipped', reason?, sent?, invalid? }` (:50-55); `DEFAULT_MAX_ATTEMPTS = 3`, `RETRY_BACKOFF_MS = [1000, 5000, 15000]`, `NOTIFY_WINDOW_MINUTES = 30`, `RELATIVE_ALERT_SKIP_STATUS = 'confirmed'`, `DEFAULT_CHANNEL_ID = 'med-reminders'`, `WELLNESS_CATCHUP_MINUTES = 5` (:57-71, :725).

**Sender & payload**:
- `isInvalidTokenError` (:73-80): `messaging/registration-token-not-registered`, `messaging/invalid-registration-token`, `messaging/invalid-argument`. `isExpoPushToken` (:82-84): `/^Expo(nent)?PushToken\[.+\]$/`. `isExpoInvalidError` (:86-88): `DeviceNotRegistered`, `InvalidCredentials`.
- `sendViaExpo(tokens, payload)` (:90-122): `fetch('https://exp.host/--/api/v2/push/send', POST)` với `messages = [{ to, title, body, data, sound: 'default', priority: 'high', channelId, categoryId }]`; map `tickets[i]` → `PushResult`, lỗi fetch → tất cả `ok:false, invalid:false, error`.
- `sendViaFcm(tokens, payload)` (:124-165): `getMessagingOrNull()` (`config/firebase.ts:78-82`, null nếu chưa cấu hình → trả `error: 'FIREBASE_NOT_CONFIGURED'`); `messaging.sendEachForMulticast({ tokens, notification:{title,body}, data, android:{ priority:'high', notification:{ channelId, sound:'default', tag } }, apns:{ headers:{'apns-priority':'10','apns-push-type':'alert'}, payload:{ aps:{ alert:{title,body}, sound:'default', 'thread-id': tag, ...(categoryId?{category}) } } }, webpush:{ headers:{Urgency:'high',TTL:'600'}, notification:{title,body,tag}, data, fcmOptions: data.url ? { link: data.url } : undefined } })`; map `response.responses[i]` → `PushResult`.
- `firebasePushSender` (:172-186): **sender thật**, tách token Expo và FCM, gửi tương ứng, sắp xếp lại theo đúng thứ tự input (`byToken`), token thiếu kết quả → `missing_result`. Dùng bởi `POST /api/v1/notifications/test`, `POST /api/v1/doses/:id/cannot-take`, cron `jobs/lap_lich.ts:15`.

```ts
172:  export const firebasePushSender: PushSender = async (tokens, payload) => {
173:    const expoTokens = tokens.filter(isExpoPushToken);
174:    const fcmTokens = tokens.filter((t) => !isExpoPushToken(t));
176:    if (expoTokens.length) results.push(...(await sendViaExpo(expoTokens, payload)));
177:    if (fcmTokens.length) results.push(...(await sendViaFcm(fcmTokens, payload)));
```

**Ngữ cảnh & nội dung push**:
- `loadDoseContext(doseId)` (:195-203): `LanUongThuoc.findById` → `Promise.all([Thuoc.findById(dose.thuoc_id), NguoiDung.findById(dose.nguoi_dung_id)])` → `{ dose, medication, owner, timezone: owner?.mui_gio || env.TZ_DEFAULT }`.
- `reminderPayload(ctx, tz)` (:205-230): title `'Đến giờ uống thuốc'`, body `${name} — ${time}${dosage}${instructions}`, `tag: dose-${dose.id}`, `channelId: 'med-reminders'`, `data: { type:'dose_reminder', doseId, title, body, tag, url: '/lan_uong/${dose.id}' }`.
- `overduePayload` (:232-249): `'Quá giờ uống thuốc'`, `'Bạn chưa xác nhận đã uống ${name}.'`, `tag: dose-overdue-${id}`, `type:'dose_overdue'`.
- `snoozePayload` (:251-268): `'Nhắc lại: uống thuốc'`, `'Đến giờ uống lại ${name}.'`, `tag: dose-snooze-${id}`, `type:'dose_snooze'`.
- `wellnessCheckBody` (:270-273) & `wellnessCheckPayload(ctx, healthLogId)` (:275-298): `'Hỏi thăm sức khỏe'`, channel `'med-wellness-v2'` (comment :283-284: kênh mới để cài lại heads-up/sound), `categoryId: 'wellness_check'`, `url: '/nhat_ky_suc_khoe?logId=...'`, data có `healthLogId`.
- `relativeAlertPayload(ctx, cannotTake = false)` (:300-330): `cannotTake` → `'Người thân không thể uống thuốc'` / `${ownerName} báo không thể uống ${name} lúc ${time}. Lý do: ...`; ngược lại `'Người thân chưa uống thuốc'` / `${ownerName} chưa uống thuốc ${name} lúc ${time}.`; `tag: dose-relative-${id}`, `type:'relative_alert'`, `url:'/lan_uong/${id}'`.

**Token, lịch sử & gửi**:
- `activeTokensForUser(userId)` (:333-340): `ThietBi.find({ nguoi_dung_id, trang_thai:'active', bat_thong_bao:true })` → mảng `fcm_token`.
- `activeTokensForUsers(userIds)` (:343-352): tương tự với `$in` (dedupe).
- `recordNotificationHistory(...)` (:358-396): `event_key = payload.tag || `${doseId}:${kind}``; `LichSuThongBao.bulkWrite` `updateOne` `upsert: true` theo `{ nguoi_dung_id, event_key }`, `$set` đầy đủ `lan_uong_thuoc_id, loai, tieu_de, noi_dung, du_lieu, trang_thai, loi, gui_luc`, `{ ordered: false }`; bọc try/catch nuốt lỗi ("lịch sử chỉ để hiển thị").
- `resolveRecipientStatuses(tokens, results, explicitRecipientUserIds, overallStatus, overallError)` (:403-445): nếu không có danh sách người nhận tường minh → tra `ThietBi` theo token thành công/tất cả để lấy `userId`; nếu có → ánh xạ `token → userId`, người không có kết quả → `failed / 'no_active_device'`, có ít nhất 1 `ok` → `'sent'`, tất cả `invalid` → `'expired'`, else `'failed'` + error đầu tiên.
- `sendPushToTokens(tokens, doseId, kind, payload, deps, options)` (:447-557):
  1. `alreadySent` → `{ status:'skipped', reason:'already_sent' }`.
  2. `tokens.length === 0` (:466-495): ghi **một** `NhatKyThongBao` `failed / 'no_active_device'` nếu chưa có (tránh spam mỗi phút), ghi `LichSuThongBao` `failed` cho `recipientUserIds`, trả `{ status:'failed', reason:'no_active_device' }`.
  3. (:497-507) Vòng lặp `attempt = 1..maxAttempts`: `results = await deps.sender(tokens, payload)` (bắt exception → tất cả fail); nếu `results.some(r => !r.ok && !r.invalid)` (lỗi có thể retry) và chưa ở attempt cuối → `sleep(RETRY_BACKOFF_MS[attempt-1])` (1s/5s/15s).
  4. (:509-512) Token `invalid` → `ThietBi.updateMany(..., { trang_thai: 'invalid' })`.
  5. (:514-519) `status = sent > 0 ? 'sent' : invalidTokens.length === tokens.length ? 'expired' : 'failed'`; `error` tương ứng.
  6. (:521-529) `NhatKyThongBao.create({ lan_uong_thuoc_id, thiet_bi_id: null, kenh: 'fcm', loai: kind, gui_luc: now, trang_thai: status, loi: error })`.
  7. (:533-550) `resolveRecipientStatuses` → `recordNotificationHistory` cho từng người nhận.
  8. (:552-554) Nếu `status === 'sent' && markReminded` → `LanUongThuoc.updateOne({ _id: doseId }, { $set: { thoi_gian_nhac: now } })`.
  9. (:556) trả `{ status, sent, invalid }`.
- `sendDosePush` (:560-574): lấy token của **chủ hồ sơ** (`ctx.dose.nguoi_dung_id`), gọi `sendPushToTokens(..., markReminded: true, recipientUserIds: [ownerId])`.
- `sentCount` (:577-579), `terminalSent` (:581-588, đếm `sent|expired`), `attemptCount` (:590-592).

**5 hàm thông báo nghiệp vụ**:
1. `notifyDoseReminder(doseId, deps)` (:598-611): `loadDoseContext` → bỏ qua nếu không tìm thấy / `trang_thai !== 'pending'` / thuốc không `active`; `alreadySent = terminalSent(...,'scheduled_reminder') || attemptCount(...) >= maxAttempts`; gửi `reminderPayload(ctx, ctx.timezone)` tới chủ hồ sơ.
2. `notifyDoseSnooze(doseId, deps)` (:614-630): chỉ `snoozed`, `hoan_den <= now`, thuốc active; `alreadySent = sentCount('snooze') >= dose.so_lan_hoan || attemptCount >= maxAttempts * max(1, so_lan_hoan)` (mỗi lần snooze 1 push); gửi `snoozePayload`.
3. `notifyDoseOverdue(doseId, deps)` (:633-643): chỉ `overdue`, thuốc active, chống trùng `terminalSent/attemptCount`; gửi `overduePayload`.
4. `notifyRelativeAlert(doseId, deps)` (:654-722): **chỉ bỏ qua khi `confirmed`** (comment :645-652: kể cả `cannot_take` vẫn báo); thuốc phải `active`; tìm `KetNoiNguoiThan` active + `'quyen.canh_bao_nguoi_than': true` + `$or` **cả hai chiều** với `dose.nguoi_dung_id` (:674-678); lấy `relativeIds` bên còn lại (:681-692); lọc `pendingIds` chưa có `LichSuThongBao` `trang_thai:'sent'` theo từng người (:695-702); `failedAttempts` đếm `NhatKyThongBao` không `sent` và `loi` không phải `'no_active_device'` ≥ `maxAttempts` → bỏ qua (:706-712); `tokens = activeTokensForUsers(pendingIds)`; `sendPushToTokens(..., 'relative_alert', relativeAlertPayload(ctx, isCannotTake), { markReminded: false, recipientUserIds: pendingIds })`.

```ts
661:    if (ctx.dose.trang_thai === RELATIVE_ALERT_SKIP_STATUS) {
662:      return { status: 'skipped', reason: `status:${ctx.dose.trang_thai}` };
674:    const connections = await KetNoiNguoiThan.find({
676:      'quyen.canh_bao_nguoi_than': true,
677:      $or: [{ chu_so_huu_id: ctx.dose.nguoi_dung_id }, { nguoi_than_id: ctx.dose.nguoi_dung_id }],
695:    const sentHistories = await LichSuThongBao.find({ lan_uong_thuoc_id: doseId, loai: 'relative_alert', trang_thai: 'sent' })
701:    const pendingIds = relativeIds.filter((id) => !sentIds.has(id));
```

5. `notifyDoseWellnessCheck(doseId, deps)` (:732-785): chỉ `confirmed`, có `thoi_gian_xac_nhan`, đã qua `thoi_gian_xac_nhan + env.WELLNESS_CHECK_AFTER_MINUTES` (mặc định 10'), thuốc active; chống trùng `terminalSent/attemptCount ('wellness_check')`; **tạo bản ghi `NhatKySucKhoe` trước khi gửi push** bằng `findOneAndUpdate({ lan_uong_thuoc_id: dose.id }, { $setOnInsert: { nguoi_dung_id, lan_uong_thuoc_id, thuoc_id, ten_thuoc, loai:'wellness_check', thoi_gian_du_kien, thoi_gian_xac_nhan, thoi_gian_hoi: now, cau_hoi: wellnessCheckBody(ctx), cau_tra_loi: null, ... } }, { upsert: true, new: true, setDefaultsOnInsert: true })` (:755-774); `wellnessCheckPayload(ctx, String(healthLog._id))`; `sendPushToTokens(..., markReminded: false, recipientUserIds: [ownerId])`.

```ts
755:  const healthLog = await NhatKySucKhoe.findOneAndUpdate(
756:    { lan_uong_thuoc_id: dose.id },
758:        $setOnInsert: { nguoi_dung_id: dose.nguoi_dung_id, ..., loai: 'wellness_check',
767:          cau_hoi: wellnessCheckBody(ctx), cau_tra_loi: null, ... },
773:    { upsert: true, new: true, setDefaultsOnInsert: true },
```

**`processDueNotifications(deps)`** (:805-929) — **job cron mỗi phút** (`jobs/lap_lich.ts:14-18`):
- Tính các mốc (:806-814): `windowStart = now-30'`, `overdueStart = now-30'`, `missedStart = now-60'`, `alertThreshold = now - RELATIVE_ALERT_AFTER_MINUTES (10')`, `alertWindowStart = -(10'+30')`, `wellnessThreshold = now - WELLNESS_CHECK_AFTER_MINUTES (10')`, `wellnessWindowStart = -(10'+5')`.
- 10 truy vấn `LanUongThuoc`, mỗi cái `.limit(200)` (:816-868):
  - `pendingDue`: `pending`, `thoi_gian_du_kien ∈ (windowStart, now]`
  - `snoozedDue`: `snoozed`, `hoan_den ∈ (overdueStart, now]`
  - `overdueDue`: `overdue`, `thoi_gian_du_kien ∈ (overdueStart, now]`
  - `missedDue`: `missed`, `thoi_gian_du_kien ∈ (missedStart, overdueStart]` (lưới an toàn)
  - `alertOverdueDue / alertSnoozedDue / alertPendingDue / alertCannotTakeDue`: 4 trạng thái vượt `alertThreshold` trong cửa sổ cảnh báo
  - `wellnessDue`: `confirmed`, `thoi_gian_xac_nhan ∈ (wellnessWindowStart, wellnessThreshold]`
- Gọi tuần tự (:876-913): `notifyDoseReminder` → `notifyDoseSnooze` → `notifyDoseOverdue` → gộp `alertCandidates` (dedupe bằng `seenAlertIds`) + `missedDue` → `notifyRelativeAlert` → `notifyDoseWellnessCheck`; đếm số `status === 'sent'` cho từng nhóm.
- Trả (:915-928) `{ reminders, snoozes, overdue, relativeAlerts, wellnessChecks, scanned }`.

```ts
876:  for (const dose of pendingDue) { const r = await notifyDoseReminder(dose.id, deps); if (r.status === 'sent') reminders++; }
880:  for (const dose of snoozedDue) { const r = await notifyDoseSnooze(dose.id, deps); if (r.status === 'sent') snoozes++; }
884:  for (const dose of overdueDue) { const r = await notifyDoseOverdue(dose.id, deps); if (r.status === 'sent') overdue++; }
891:  const alertCandidates = [...alertPendingDue, ...alertSnoozedDue, ...alertOverdueDue, ...alertCannotTakeDue];
905:  for (const dose of missedDue) { const r = await notifyRelativeAlert(dose.id, deps); ... }
910:  for (const dose of wellnessDue) { const r = await notifyDoseWellnessCheck(dose.id, deps); ... }
```

## 10.4 `services/dich_vu_quan_tri.ts` (411 dòng)
Nguyên tắc riêng tư (:24-29): **không trả nội dung y tế** (tên thuốc, ghi chú, lý do không uống), chỉ số đếm phục vụ vận hành. Hằng `DAY_MS`, `MAX_PAGE_SIZE = 50` (:31-32); `escapeRegex` (:36-38); `firebaseFailure` (:239-241) → 503.

| Hàm | Dòng | Mục đích & luồng |
|---|---|---|
| `getSummary()` | :52-77 | 8 `countDocuments` song song `Promise.all` trong 24h (`users`, `disabledUsers`, `activeMedications`, `doses24h`, `confirmed24h`, `activeConnections`, `activeDevices`, `failedNotifications24h`). |
| `listUsers({q,page,pageSize})` | :102-137 | `page = max(1, floor(...))`, `pageSize = min(50, max(1, floor(...)))`, `q` escape regex trên `ho_ten` (`'i'`); `countDocuments` + `find().select('ho_ten vai_tro thoi_gian_vo_hieu_hoa createdAt').sort({createdAt:-1}).skip().limit()`; trả `{ items, page, pageSize, total }`. |
| `listFailedNotifications(limit=100)` | :152-171 | Aggregate `NhatKyThongBao` 30 ngày, `trang_thai:'failed'`, `$group` `{loai, kenh, loi}` + `$sum`, `$sort count:-1`, `$limit(min(100,max(1,floor(limit))))`; map `loi` qua `notificationErrorLabel`, kèm `errorCode`, `count`. |
| `listDevices(limit=30)` | :195-221 | `ThietBi.find({}).sort({ lan_cuoi_thay:-1, createdAt:-1 }).limit(...).populate('nguoi_dung_id','ho_ten so_dien_thoai')`; map sang `AdminDeviceItem` (không trả `fcm_token`). |
| `listAuditLogs(limit=20)` | :223-237 | `NhatKyHeThong.find({ hanh_dong: { $in: ['admin_lock','admin_unlock','admin_set_role','admin_delete_user'] } }).sort({createdAt:-1}).limit(...)` → `{ id, hanh_dong, createdAt }`. |
| `setUserDisabled(actorId, actorRole, targetId, disabled)` | :244-278 | Cấm tự khóa (:250), `NguoiDung.findById` 404, cần `firebase_uid`, `manager` chỉ thao tác trên user thường (:255-257), `setFirebaseUserDisabled` + `revokeFirebaseRefreshTokens` (lỗi → 503), set `thoi_gian_vo_hieu_hoa = disabled ? Date : null`, `save`, `writeAudit('admin_lock'/'admin_unlock')`, trả `{ id, disabled }`. |
| `setUserRole(adminId, targetId, role)` | :281-316 | Cấm tự đổi (:286), 404 nếu không có, role không đổi → trả ngay, nếu hạ quyền admin đang hoạt động mà `activeAdmins <= 1` → 400, lưu + `writeAudit('admin_set_role', { from, to })`, trả `{ id, vai_tro }`. |
| `deleteUserPermanently(adminId, targetId, actorRole)` | :319-411 | Chỉ `admin`, không tự xóa, chỉ xóa `vai_tro='user'`; lấy `doseIds, scheduleIds, deviceIds` (:340-344) → xóa dữ liệu phụ (:347-374: `NhatKyThongBao, LichSuThongBao, NhatKySucKhoe, PhienBanLich, NhatKyHeThong`) → xóa dữ liệu chính (:376-381: `LanUongThuoc, LichUongThuoc, Thuoc, ThietBi, LoiMoiNguoiThan, KetNoiNguoiThan`) → `writeAudit('admin_delete_user')` với `adminId` (:384-390) → best-effort thu hồi token + xóa Firebase (:392-407) → `NguoiDung.deleteOne` (:409) → `{ id, deleted: true }`. |

```ts
250:  if (actorId === targetId) throw badRequest('Không thể khóa tài khoản đang đăng nhập');
260:    await setFirebaseUserDisabled(user.firebase_uid, disabled);
261:    if (disabled) await revokeFirebaseRefreshTokens(user.firebase_uid);
```
```ts
294:  if (previous === 'admin' && role !== 'admin' && !user.thoi_gian_vo_hieu_hoa) {
299:    if (activeAdmins <= 1) throw badRequest('Không thể hạ quyền quản trị viên đang hoạt động cuối cùng');
```

---

## PHẦN 11: `backend/templates/*.html` (2 file)

Cả hai là HTML email table-based, responsive (`max-width:600px`), nền `#F3F8F5`, header xanh `#2F6B58`, `<img src="cid:app-logo" width="72" height="72">` (đính kèm inline bởi `logoAttachment()` nếu có `templates/LOGO.png`), **biến thay thế duy nhất `%LINK%`** (xuất hiện 3 lần/file: nút CTA dòng 33 và liên kết dự phòng dòng 44), footer "Email này được gửi tự động, vui lòng không trả lời", `© 2026`.

### 11.1 `backend/templates/xac-minh-email.html` (80 dòng)
- Dùng cho `sendVerificationEmailMail` (`dich_vu_email.ts:59`) ← `POST /api/v1/users/me/send-verification-email`.
- Tiêu đề trang `Xác minh email` (:6); nhãn header `Xác minh tài khoản` (:17); tên app dòng 18 & 64: "Ứng dụng Nhắc lịch uống thuốc & theo dõi sức khỏe người cao tuổi MediRemind".
- Nội dung (:25-28): "Cảm ơn bạn đã đăng ký tài khoản. Vui lòng nhấn nút bên dưới để xác minh địa chỉ email và hoàn tất việc kích hoạt tài khoản."
- Nút CTA (:33-35): `Xác minh email`, `href="%LINK%"`; fallback copy-paste (:40-45).
- Lưu ý (:50-52): "Nếu bạn không tạo tài khoản này, bạn có thể bỏ qua email. Tài khoản sẽ không được kích hoạt nếu bạn không xác minh."

```html
33: <a href="%LINK%" target="_blank" style="display:inline-block;padding:14px 32px;...">
34:   Xác minh email
44:   <a href="%LINK%" target="_blank" style="color:#2F6B58;text-decoration:underline;">%LINK%</a>
```

### 11.2 `backend/templates/dat-lai-mat-khau.html` (80 dòng)
- Dùng cho `sendPasswordResetEmailMail` (`dich_vu_email.ts:71`) — **chưa được route nào gọi**.
- Tiêu đề trang `Đặt lại mật khẩu` (:6); nhãn header `Đặt lại mật khẩu` (:17); tên app dòng 18 & 64: "Ứng dụng Nhắc lịch uống thuốc & theo dõi sức khỏe dành cho người già" (khác với template xác minh).
- Nội dung (:26-28): "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Nhấn nút bên dưới để tạo mật khẩu mới."
- Nút CTA (:33-35): `Đặt lại mật khẩu`, `href="%LINK%"`; fallback (:40-45).
- Lưu ý (:50-52): "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này. Mật khẩu của bạn sẽ không thay đổi."

```html
33: <a href="%LINK%" target="_blank" style="display:inline-block;padding:14px 32px;...">
34:   Đặt lại mật khẩu
44:   <a href="%LINK%" target="_blank" style="color:#2F6B58;text-decoration:underline;">%LINK%</a>
```

---

## PHẦN 12: BẢNG TỔNG HỢP TOÀN BỘ 43 ENDPOINT

| File | Method & Path đầy đủ | Middleware | Input chính | Response / lỗi đặc thù |
|---|---|---|---|---|
| `nguoi_dung.ts` | `POST /api/v1/users/me/sync` | `authMiddleware` + `requireFirebaseAuthMiddleware` | `profileSchema` | 200 `userJson`, tạo/cập nhật user, xử lý 11000 |
| | `GET /api/v1/users/me` | `requireAuthMiddleware` | — | 200 `userJson` / 404 |
| | `PATCH /api/v1/users/me` | `requireAuthMiddleware` | `profileSchema` | 200 `userJson` / 400 / 404 |
| | `PATCH /api/v1/users/me/notification-settings` | `requireAuthMiddleware` | `snoozeMinutes 5–30`, `snoozeMax 1–5` | 200 `{ tuy_chon }` |
| | `POST /api/v1/users/devices/register` | `requireAuthMiddleware` | `fcm_token`, `nen_tang`, `trinh_duyet?` | 200 `{ id, nen_tang }` / 400 |
| | `DELETE /api/v1/users/devices/unregister` | `requireAuthMiddleware` | `{ fcm_token }` | 200 `{ removed: true }` / 400 |
| | `POST /api/v1/users/me/send-verification-email` | `requireFirebaseAuthMiddleware` | — | 200 `{ sent, reason? }` / 400 SMTP |
| `thuoc.ts` | `GET /api/v1/medications/` | `requireAuthMiddleware` | `status?`, `ownerId?` | 200 mảng thuốc + schedules |
| | `POST /api/v1/medications/` | + `resolveOwnerAccess({manage:true})` | `createSchema` | 201 thuốc + schedules + `PhienBanLich` |
| | `GET /api/v1/medications/:id` | `requireAuthMiddleware` | `:id`, `ownerId?` | 200 / 404 |
| | `PATCH /api/v1/medications/:id` | + `resolveOwnerAccess({manage:true})` | `patchSchema` | 200 / 400 / 404 |
| | `POST /api/v1/medications/:id/discontinue` | + `resolveOwnerAccess({manage:true})` | `:id` | 200 `{ id, trang_thai, removedFutureDoses }` |
| | `POST /api/v1/medications/:id/schedules` | + `resolveOwnerAccess({manage:true})` | `addScheduleSchema` | 201 schedule + sinh doses / 409 |
| | `DELETE /api/v1/medications/schedules/:id` | + `resolveOwnerAccess({manage:true})` | `:id` | 200 `{ id, trang_thai, removedFutureDoses }` |
| | `PUT /api/v1/medications/schedules/:id` | + `resolveOwnerAccess({manage:true})` | `gio_uong, quy_tac_lap, hieu_luc_tu, hieu_luc_den?` | 200 `{...schedule, regeneratedDoses}` |
| `lan_uong_thuoc.ts` | `GET /api/v1/doses/today` | `requireAuthMiddleware` | `ownerId?` | 200 `{ date, doses, stats }` + sinh doses |
| | `GET /api/v1/doses/` | `requireAuthMiddleware` | `date?`, `ownerId?` | 200 `{ date, doses }` |
| | `POST /api/v1/doses/:id/confirm` | `requireAuthMiddleware` | `client_request_id 8–64` | 200 `doseToJson` / 400 / 404 / 403 / 409 |
| | `POST /api/v1/doses/:id/snooze` | `requireAuthMiddleware` | — | 200 `doseToJson` / 409 (DAY/LIMIT/max) |
| | `POST /api/v1/doses/:id/cannot-take` | `requireAuthMiddleware` | `ly_do_khong_uong 1–500` | 200 `doseToJson` + push nền tới người thân |
| | `GET /api/v1/doses/range` | `requireAuthMiddleware` | `from, to` (≤62 ngày) | 200 `{ from, to, days }` + sinh doses |
| | `GET /api/v1/doses/:id` | `requireAuthMiddleware` + `resolveOwnerAccess({fallbackOwnerId})` | `:id` | 200 `{...dose, canAct, mui_gio}` |
| `nguoi_than.ts` | `POST /api/v1/family/invites` | `requireAuthMiddleware` | — | 201 `{ code, het_han_luc }` / 429 |
| | `POST /api/v1/family/invites/:code/accept` | `requireAuthMiddleware` | 6 chữ số | 201 `{ id, chu_so_huu, quyen, thoi_gian_ket_noi }` / 400/404/409 |
| | `GET /api/v1/family/connections` | `requireAuthMiddleware` | — | 200 mảng kết nối + `role` |
| | `GET /api/v1/family/alerts` | `requireAuthMiddleware` | — | 200 ≤30 cảnh báo + `deliveryStatus` |
| | `PATCH /api/v1/family/connections/:id/permissions` | `requireAuthMiddleware` + kiểm tra chủ hồ sơ | 3 boolean quyền | 200 `{ id, quyen }` / 403 |
| | `DELETE /api/v1/family/connections/:id` | `requireAuthMiddleware` + kiểm tra 2 bên | `:id` | 200 `{ id, trang_thai: 'revoked' }` |
| `nhat_ky_suc_khoe.ts` | `GET /api/v1/health-logs/` | `requireAuthMiddleware` | `from?, to?, page?, pageSize?` | 200 `{ items, page, pageSize, total }` |
| | `PATCH /api/v1/health-logs/:id` | `requireAuthMiddleware` | `cau_tra_loi`, `ghi_chu_tra_loi?` | 200 `toJson(log)` |
| `thong_bao.ts` | `GET /api/v1/notifications/` | `requireAuthMiddleware` | `page?, pageSize?` | 200 lịch sử mới + legacy tái tạo |
| | `POST /api/v1/notifications/test` | `requireAuthMiddleware` | — | 200 `{ sent, failed, total, message, errors? }` |
| `lich_su.ts` | `GET /api/v1/history/` | `requireAuthMiddleware` | `ownerId?, from?, to?, medicationId?, page?, pageSize?` | 200 `{ items, page, pageSize, total }` |
| `quan_tri.ts` | `GET /api/v1/admin/summary` | `requireAuthMiddleware` + `requireStaffMiddleware` | — | 200 `AdminSummary` |
| | `GET /api/v1/admin/users` | như trên | `q?, page?, pageSize?` | 200 `AdminUserPage` |
| | `PATCH /api/v1/admin/users/:id/status` | như trên | `{ disabled: boolean }` | 200 `{ id, disabled }` / 503 nếu Firebase lỗi |
| | `POST /api/v1/admin/users/:id/reset-password` | + `requireAdminMiddleware` | — | **403 FORBIDDEN luôn** |
| | `PATCH /api/v1/admin/users/:id/role` | + `requireAdminMiddleware` | `{ vai_tro }` | 200 `{ id, vai_tro }` |
| | `DELETE /api/v1/admin/users/:id` | + `requireAdminMiddleware` | `:id` | 200 `{ id, deleted: true }` |
| | `GET /api/v1/admin/notifications` | staff | `limit?` | 200 nhóm lỗi 30 ngày |
| | `GET /api/v1/admin/audit-logs` | staff | `limit?` | 200 audit quản trị |
| | `GET /api/v1/admin/devices` | staff | `limit?` | 200 danh sách thiết bị |
| `tai_len.ts` | `POST /api/v1/uploads/medication-image` | `requireAuthMiddleware` + `multer.single('file')` | ảnh ≤8MB JPEG/PNG/WEBP/GIF | 201 `{ url, path }` / 400 |

---

## PHẦN 13: SƠ ĐỒ LUỒNG NGHIỆP VỤ TRỌNG TÂM & ĐIỂM CẦN LƯU Ý

1. **Đăng ký → xác minh email**: Client đăng ký bằng Firebase Auth → `POST /api/v1/users/me/sync` (tạo `NguoiDung` với `firebase_uid`, `mui_gio` mặc định `Asia/Ho_Chi_Minh`) → `POST /api/v1/users/me/send-verification-email` (Nodemailer + `xac-minh-email.html`, link do `generateEmailVerificationLink` tạo với `continueUrl = APP_PUBLIC_URL`) → người dùng bấm link → Firebase set `emailVerified` → request tiếp theo `authMiddleware` (`xac_thuc.ts:53-59`) đồng bộ `thoi_gian_xac_minh_email` → `GET /users/me` trả `emailVerified: true`. Tài khoản `@med.local` (SĐT nội bộ) bị bỏ qua với `reason: 'internal_phone_account'`. Gửi lại mail = gọi lại endpoint 1.7 (không có rate limit riêng ở route này).
2. **Thuốc & lịch uống**: `POST /medications` tạo thuốc + từng `LichUongThuoc` + `PhienBanLich` phiên bản 1; `POST /:id/schedules` thêm giờ (sinh doses ngay); `PUT /schedules/:id` tăng `phien_ban_hien_tai`, lưu `PhienBanLich` mới, xóa & sinh lại doses tương lai (`regenerateScheduleDoses`); `DELETE /schedules/:id` archive + xóa doses tương lai; `POST /:id/discontinue` chuyển thuốc `discontinued`, archive lịch, xóa doses tương lai. Device đăng ký qua `POST /users/devices/register`.
3. **Xác nhận / bỏ qua / nhắc lại**: `confirm` (idempotent, `xac_nhan_tre`, audit) / `snooze` (10' × 3 mặc định, chặn vượt 23:59 ngày địa phương và vượt `thoi_gian_du_kien + 30'`) / `cannot-take` (bắt buộc lý do, push tức thời best-effort tới người thân). Cron `transitionOverdueAndMissed` chuyển `pending → overdue` sau 15' và `→ missed` sau 30'.
4. **Người thân**: tạo mã 6 số (TTL 15', tối đa 5/phút, thu hồi mã pending cũ, lưu SHA-256) → chấp nhận (`xem_lich:true, quan_ly_thuoc:false, canh_bao_nguoi_than:true`) → chủ hồ sơ đổi quyền; `resolveOwnerAccess` kiểm tra quyền theo chiều `chu_so_huu → nguoi_than`, còn cảnh báo & `GET /family/alerts` xét **cả hai chiều**.
5. **Nhật ký sức khỏe**: bản ghi **tự động tạo** bởi `notifyDoseWellnessCheck` (sau xác nhận 10'), người dùng trả lời qua `PATCH /health-logs/:id`; đọc `GET /health-logs/`.
6. **Push/FCM**: `firebasePushSender` hỗ trợ FCM Admin (`sendEachForMulticast`, data-only + notification Android/APNs/WebPush) và Expo Push API; retry 3 lần backoff 1s/5s/15s; token invalid → `ThietBi.trang_thai='invalid'`; ghi `NhatKyThongBao` (log lô) + `LichSuThongBao` (theo từng người nhận, upsert theo `event_key`); `GET /notifications` gộp lịch sử mới + tái tạo log cũ; `GET /family/alerts` cho người thân xem cảnh báo kèm trạng thái gửi riêng.
7. **Lịch sử**: `GET /history` chỉ liệt kê trạng thái cuối (`confirmed, cannot_take, missed`), lọc ngày/thuốc/`ownerId`.
8. **Quản trị & upload**: `/admin` chỉ `manager|admin`, một số thao tác chỉ `admin`, reset mật khẩu bị chặn 403, không lộ dữ liệu y tế; upload lưu cục bộ tại `backend/uploads/ảnh thuốc/` (tên ngẫu nhiên, URL `/uploads/%E1%BA%A3nh%20thu%E1%BB%91c/...` do `express.static` phục vụ maxAge 7 ngày).

**Điểm bất nhất / đáng lưu ý khi bảo trì** (không sửa source code):
- `nguoi_dung.ts:70` regex `huyet_ap` thiếu `\` trước `d` (`/^d{2,3}\s*\/\s*\d{2,3}$/` → khớp chữ `"d"` literal); dòng 71 thông báo lỗi garbled (`'Huy?t ?p kh?ng h?p l? (v? d? 120/80)'`).
- `nguoi_dung.ts:115` `huyet_ap?.replace(/\s+/g, '')` chỉ bỏ khoảng trắng, không chuẩn hóa dấu `/`.
- `nguoi_dung.ts:276-282` `POST /users/devices/register` **gán lại `nguoi_dung_id`** cho token đã tồn tại → thiết bị của user A có thể bị chuyển sang user B nếu trùng `fcm_token`.
- `nguoi_dung.ts:294-295` `DELETE /users/devices/unregister` luôn trả `{ removed: true }` kể cả `deletedCount === 0` (điều kiện owner vẫn ngăn xóa token người khác).
- `nguoi_dung.ts:306-330` không có rate limit cho gửi lại email xác minh (khác `POST /family/invites` có 5/phút).
- `services/dich_vu_email.ts:70-80` `sendPasswordResetEmailMail` + `templates/dat-lai-mat-khau.html` + `config/firebase.ts:157` `generatePasswordResetLink` **đều chưa nối vào route nào**.
- `thuoc.ts:153-156` `patchSchema` kế thừa `schedules` từ `createSchema.partial()` nhưng `PATCH /medications/:id` (:165-172) bỏ qua; cũng không kiểm tra `ngay_ket_thuc >= ngay_bat_dau`.
- `thuoc.ts` không gọi `generateUpcomingDoses` lúc tạo thuốc; doses sinh qua cron 00:00 (`jobs/lap_lich.ts:20-24`), `GET /doses/today`, `GET /doses/range`, `POST /:id/schedules`, `regenerateScheduleDoses`.
- Bất đối xứng quyền người thân: `resolveOwnerAccess` (`middlewares/truy_cap_nguoi_than.ts:42-46`) chỉ tìm `chu_so_huu_id: requested, nguoi_than_id: callerId` (một chiều), trong khi `GET /family/alerts` (`nguoi_than.ts:150-154`) và `notifyRelativeAlert` (`dich_vu_thong_bao.ts:674-678`) xét `$or` **cả hai chiều** → nếu mã mời do người thân tạo, người uống thuốc nhận cảnh báo nhưng có thể không đọc được hồ sơ ngược qua `?ownerId=`.
- `lan_uong_thuoc.ts:120-153` ba thao tác `confirm/snooze/cannot-take` dùng `currentUserId(req)` (chủ lần uống), **không** qua `resolveOwnerAccess` → người thân dù có `quan_ly_thuoc: true` vẫn không bấm được nút hành động; UI dựa vào `canAct: !access.isRelative` (:225).
- `thong_bao.ts:165-219` `POST /notifications/test` không ghi `NhatKyThongBao`/`LichSuThongBao` → không xuất hiện trong `GET /notifications`.
- `services/dich_vu_thong_bao.ts:358-396` `recordNotificationHistory` nuốt mọi lỗi ghi lịch sử để không làm hỏng luồng gửi push.
- `quan_tri.ts:83-89` `POST /admin/users/:id/reset-password` tồn tại chỉ để trả 403 có chủ đích; `services/dich_vu_quan_tri.ts:392-407` xóa Firebase best-effort để không chặn xóa MongoDB.


---

# PHẦN III — PHÂN TÍCH TỪNG FILE / MOBILE HẠ TẦNG

# BÁO CÁO PHÂN TÍCH CHI TIẾT `D:\duong\mobile`

Phạm vi: 50 file (cấu hình gốc, `config`, `types`, `theme`, `services`, `store`, `hooks`, `utils`, `components`). Ngoài ra có đối chiếu ngắn với `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/chao_mung.tsx`, `src/app/cai_dat.tsx`, `public/sw.js` để làm rõ **luồng gọi**. Không có file nào bị sửa.

---

## 0. TỔNG QUAN KIẾN TRÚC

- **Stack**: Expo SDK ~58 (`expo-router` ~58.0.31), React 19.3, React Native 0.88.1, Axios, Firebase JS SDK 13 (`firebase/app`, `firebase/auth`, `firebase/messaging`), `@react-native-async-storage/async-storage` 2.2.0, `expo-notifications`, `expo-speech`, `expo-file-system`. (`mobile/package.json:5-28`)
- **Điều hướng**: `main: "expo-router/entry"` (`package.json:4`), `index.ts:1` chỉ `import 'expo-router/entry';`.
- **Xác thực**: Firebase Auth là nguồn danh tính + ID token; backend Node xác thực `Bearer <Firebase ID Token>` và quản lý hồ sơ (`/users/me`), email xác minh do **backend gửi qua Nodemailer**, không phải `sendEmailVerification()` của Firebase.
- **Gọi API**: Axios singleton `baseURL = API_BASE`, `timeout = 15000`, interceptor gắn `Authorization: Bearer ${await getIdToken()}`; `apiFetch` bóc tách envelope `{ success, data, error }`.
- **Thông báo có 3 chế độ**:
  1. **Expo Go (native)**: không nhận push từ xa (SDK 53+) → dùng *local notification* hẹn giờ + polling cảnh báo người thân.
  2. **Development/Preview/EAS build (native)**: `Expo Push Token` (ưu tiên), fallback `getDevicePushTokenAsync()` trên Android → backend gửi qua FCM.
  3. **Web/PWA**: `firebase/messaging` + VAPID + `/sw.js` → FCM Web Push.
- **Lưu trữ cục bộ**: AsyncStorage (phiên Firebase native, cỡ chữ, mốc cảnh báo người thân đã seen) và `localStorage` (web push token). **Không** lưu API token hay profile vào AsyncStorage.

---

## 1. FILE CẤU HÌNH GỐC

### `mobile/package.json`
**Vai trò**: Manifest npm, khai báo phụ thuộc và script chạy của ứng dụng Expo.

**Logic / hàm chính**:
- Entry: `expo-router/entry` (dòng 4).
- Phụ thuộc chính: `@react-native-async-storage/async-storage` (dòng 7), `axios` (dòng 8), `expo` `~58.0.24` (dòng 9), `expo-notifications` `~58.1.9` (dòng 17), `expo-speech` (dòng 19), `firebase ^13.2.0` (dòng 21), `react-native-web` (dòng 27).
- Scripts: `start`, `android`, `ios`, `web`, `lint` (dòng 35-41); `private: true`.

**Trích dẫn (dòng 1-43)**:
```json
1:  "main": "expo-router/entry",
7:    "@react-native-async-storage/async-storage": "2.2.0",
8:    "axios": "^1.21.0",
9:    "expo": "~58.0.24",
17:    "expo-notifications": "~58.1.9",
18:    "expo-router": "~58.0.31",
21:    "firebase": "^13.2.0",
35:  "scripts": {
36:    "start": "expo start",
40:    "lint": "expo lint"
```

---

### `mobile/app.json`
**Vai trò**: Cấu hình Expo (tên app, icon, quyền, config plugin, deep link scheme, **các khóa public Firebase/VAPID/EAS** nằm trong `extra`).

**Logic / hàm chính**:
- `name: "Nhắc Thuốc"`, `slug: "mobile"`, `orientation: portrait`, `userInterfaceStyle: light` (dòng 3-8).
- iOS `bundleIdentifier: com.doduongw.medreminder`, `NSAllowsArbitraryLoads: true` (dòng 9-18); Android `package` trùng, `googleServicesFile: "./google-services.json"`, `usesCleartextTraffic` bật qua plugin (dòng 19-27, 51-58).
- Plugin `expo-notifications` với `icon`, `color: #477C69`, `defaultChannel: med-reminders` (dòng 35-42); `expo-image-picker` với thông báo quyền tiếng Việt (dòng 43-49).
- `scheme: "medreminder"` (dòng 60) → deep link.
- `extra` (dòng 61-74): `ALLOW_EMULATOR_PUSH: "true"`, đầy đủ `FIREBASE_API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID` (`medicationreminder-6177c`), `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`, `MEASUREMENT_ID`, `FIREBASE_VAPID_KEY`, `eas.projectId: 322a6d08-4d7a-4315-a88a-d37d0e2a05ba`. **Lưu ý**: `extra` không khai báo `API_BASE_URL`; URL backend lấy từ `EXPO_PUBLIC_API_BASE_URL` hoặc auto-detect/fallback trong `src/config/index.ts`.
- `owner: "doduongw"` (dòng 75).

**Trích dẫn (dòng 32-74)**:
```json
32:    "plugins": [
35:      [ "expo-notifications",
38:          "color": "#477C69",
40:          "defaultChannel": "med-reminders"
43:      [ "expo-image-picker",
51:      [ "expo-build-properties",
55:            "usesCleartextTraffic": true
60:    "scheme": "medreminder",
61:    "extra": {
62:      "ALLOW_EMULATOR_PUSH": "true",
63:      "FIREBASE_API_KEY": "AIzaSy...",
70:      "FIREBASE_VAPID_KEY": "BG7dKj6Mje4...",
71:      "eas": { "projectId": "322a6d08-4d7a-4315-a88a-d37d0e2a05ba" }
```

---

### `mobile/eas.json`
**Vai trò**: Cấu hình build/submit trên EAS.

**Logic / hàm chính**:
- `cli.version >= 16.0.0`, `appVersionSource: "remote"` (dòng 2-5).
- `preview`: `distribution: internal`, Android `buildType: apk` (dòng 7-12) → dùng để test push từ xa (khác Expo Go).
- `production`: `autoIncrement: true` (dòng 13-15); `submit.production: {}` (dòng 17-19).

**Trích dẫn (dòng 1-20)**:
```json
3:    "version": ">= 16.0.0",
4:    "appVersionSource": "remote"
7:    "preview": { "distribution": "internal", "android": { "buildType": "apk" } },
13:   "production": { "autoIncrement": true }
```

---

### `mobile/index.ts`
**Vai trò**: Điểm entry được `package.json.main` trỏ tới; khởi tạo Expo Router.

**Logic / hàm chính**: Một dòng duy nhất nạp entry của `expo-router` (đăng ký root layout `src/app/_layout.tsx`).

**Trích dẫn (dòng 1)**:
```ts
1: import 'expo-router/entry';
```

---

### `mobile/.env.example`
**Vai trò**: Mẫu biến môi trường công khai cho backend URL.

**Logic / hàm chính**: `EXPO_PUBLIC_API_BASE_URL` phải kết thúc bằng `/api/v1`; dùng cho build web/APK hoặc backend tunnel HTTPS. Biến này **thắng** `extra.API_BASE_URL` (xem `src/config/index.ts:17-24`). Chỉ có 1 biến được mẫu hóa; các biến `EXPO_PUBLIC_FIREBASE_*` được đọc trong `config/index.ts:8-14` nhưng không xuất hiện trong `.env.example` (Firebase lấy từ `app.json.extra`).

**Trích dẫn (dòng 1-3)**:
```bash
1: # Backend public URL, phải có /api/v1 ở cuối.
2: # Dùng cho build web/APK hoặc khi backend chạy qua tunnel HTTPS.
3: EXPO_PUBLIC_API_BASE_URL=https://your-backend.example.com/api/v1
```

---

### `mobile/vercel.json`
**Vai trò**: Cấu hình deploy bản web lên Vercel.

**Logic / hàm chính**: `npm ci` → `npx expo export --platform web` → output `dist`; SPA fallback mọi route về `/index.html` sau khi thử filesystem (cần cho Expo Router + `/sw.js`, `/notification-icon.png` trong `public/`).

**Trích dẫn (dòng 1-9)**:
```json
2:  "installCommand": "npm ci",
3:  "buildCommand": "npx expo export --platform web",
4:  "outputDirectory": "dist",
5:  "routes": [
6:    { "handle": "filesystem" },
7:    { "src": "/.*", "dest": "/index.html" }
```

---

## 2. `mobile/src/config/`

### `mobile/src/config/index.ts`
**Vai trò**: Trung tâm cấu hình — tính `API_BASE`, `firebaseConfig`, `vapidKey`, `isFirebaseConfigured`.

**Logic / hàm chính**:
- `readConfig(key)` (dòng 17-24): ưu tiên `process.env.EXPO_PUBLIC_*`, sau đó `Constants.expoConfig?.extra[key]`. Env thắng extra để build web/APK trỏ backend public mà không sửa `app.json`.
- `webDevApiBase()` (dòng 31-38): chỉ dev (`NODE_ENV !== "production"`), có `window`, giao thức `http`, host hợp lệ → `http://${host}:3000/api/v1`.
- `devLanApiBase()` (dòng 40-68): quét 11 nguồn host của Expo Go/dev server (`hostUri`, `debuggerHost`, `manifest2.extra...`, `linkingUri`, `experienceUrl`) bằng regex IP → `http://${ip}:3000/api/v1`, bỏ qua `127.0.0.1`/`0.0.0.0`.
- `isUsable(v)` (dòng 72-76): loại placeholder `192.168.1.100`, bắt buộc `^https?://`, và cấm `localhost|127.0.0.1` khi production.
- `productionApiBase` (dòng 80-83): mặc định production `https://medreminder-api-demo.onrender.com/api/v1` (dự phòng nếu Vercel không set `EXPO_PUBLIC_API_BASE_URL`).
- Thứ tự chọn `API_BASE` (dòng 85-90): `configuredApiBase` → `webDevApiBase()` → `devLanApiBase()` → `productionApiBase` → Android `http://10.0.2.2:3000/api/v1` / khác `http://localhost:3000/api/v1`.
- `firebaseConfig` (dòng 92-99) gồm `apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId`; `isFirebaseConfigured = Boolean(apiKey && projectId)` (dòng 101-103); `vapidKey = readConfig("FIREBASE_VAPID_KEY")` (dòng 104).

**Trích dẫn (dòng 17-24, 70-104)**:
```ts
17: function readConfig(key: string): string {
20:   const fromEnv = envConfig[key];
21:   if (typeof fromEnv === "string" && fromEnv.trim()) return fromEnv.trim();
22:   const fromExtra = extra[key];
23:   return typeof fromExtra === "string" ? fromExtra.trim() : "";
70: const configuredApiBase = readConfig("API_BASE_URL");
71: const PLACEHOLDER_IP = "192.168.1.100";
72: const isUsable = (v: string | null | undefined): v is string =>
73:   !!v && !v.includes(PLACEHOLDER_IP) && /^https?:\/\//.test(v) &&
76:   !(process.env.NODE_ENV === "production" && /localhost|127\.0\.0\.1/.test(v));
80: const productionApiBase =
81:   process.env.NODE_ENV === "production"
82:     ? "https://medreminder-api-demo.onrender.com/api/v1" : null;
85: export const API_BASE: string =
86:   (isUsable(configuredApiBase) ? configuredApiBase : null) ||
87:   webDevApiBase() || devLanApiBase() || productionApiBase ||
90:   (Platform.OS === "android" ? "http://10.0.2.2:3000/api/v1" : "http://localhost:3000/api/v1");
92: export const firebaseConfig = { ... };
101: export const isFirebaseConfigured: boolean = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
104: export const vapidKey: string = readConfig("FIREBASE_VAPID_KEY");
```

---

## 3. `mobile/src/types/`

### `mobile/src/types/index.ts`
**Vai trò**: Toàn bộ contract dữ liệu giữa client và backend (277 dòng), không có logic chạy.

**Nhóm kiểu chính**:
| Nhóm | Kiểu | Dòng |
|---|---|---|
| Enum trạng thái | `DoseStatus` (`pending\|snoozed\|confirmed\|cannot_take\|overdue\|missed`), `UserRole`, `MedicationStatus`, `ScheduleStatus` | 1-7 |
| Hồ sơ | `UserPreferences` (fontScale, snoozeMinutes, snoozeMax), `GioiTinh`, `UserHealthInfo`, `UserProfile` (gồm `emailVerified`, `vai_tro`, `mui_gio`, `tuy_chon`) | 9-40 |
| Thuốc & lịch | `MedicationSchedule`, `Medication`, `MedicationInput` | 42-73 |
| Liều uống | `Dose`, `DoseWithMedication` (thêm `ten_thuoc`, `canAct`, `mui_gio`), `TodayDoses`, `DayDoses`, `DoseRangeDay`, `DoseRange` | 75-121 |
| Lịch sử | `HistoryItem`, `HistoryPage` | 123-133 |
| Nhật ký sức khỏe | `HealthAnswer`, `HealthLogItem` (wellness_check/note), `HealthLogPage` | 135-159 |
| Thông báo | `NotificationKind` (scheduled_reminder, overdue, snooze, relative_alert, wellness_check, sync), `NotificationHistoryItem`, `NotificationHistoryPage` | 161-188 |
| Người thân | `FamilyPermissions`, `FamilyConnectionItem`, `FamilyInviteCreated`, `FamilyAlertItem` | 190-223 |
| Quản trị | `AdminSummary`, `AdminUserItem`, `AdminUserPage`, `AdminFailedNotification`, `AdminAuditItem`, `AdminDeviceItem` | 225-277 |

**Trích dẫn (dòng 1, 29-40, 88-101, 171-181)**:
```ts
1: export type DoseStatus = 'pending' | 'snoozed' | 'confirmed' | 'cannot_take' | 'overdue' | 'missed';
29: export interface UserProfile {
35:   mui_gio: string;
36:   tuy_chon: UserPreferences | null;
38:   vai_tro?: UserRole;
39:   emailVerified?: boolean;
88: export interface DoseWithMedication extends Dose {
93:   canAct?: boolean;
94:   mui_gio?: string;
171: export interface NotificationHistoryItem {
179:   trang_thai: 'sent' | 'failed' | 'expired';
```

---

## 4. `mobile/src/theme/`

### `mobile/src/theme/index.ts`
**Vai trò**: Barrel export của 3 file theme.

**Trích dẫn (dòng 1-3)**:
```ts
1: export * from './mau';
2: export * from './khoang_cach';
3: export * from './kieu_chu';
```

### `mobile/src/theme/mau.ts`
**Vai trò**: Bảng màu xanh lá dịu, dùng xuyên suốt components và Android notification channel (`#477C69`).

**Logic / hàm chính**: `colors`: `bg #F3F8F5`, `surface #FFFFFF`, `surface2 #EDF5F0`, `text #20352D`, `muted #687B72`, `border #DCE9E1`, `primary #477C69`, `primaryDark #315B4D`, `primarySoft #E5F1EB`, `accent #82B6A2`, `danger #B94B4B`, `dangerSoft #FCEEEE`, `success #3F8060`, `successSoft #E8F4EC`, `warning #9A6B2F`, `warningSoft #FBF3E6`.

**Trích dẫn (dòng 1-18)**:
```ts
1: export const colors = {
2:   bg: '#F3F8F5',
8:   primary: '#477C69',
9:   primaryDark: '#315B4D',
12:  danger: '#B94B4B',
```

### `mobile/src/theme/kieu_chu.ts`
**Vai trò**: Thang typography (h1–small), phù hợp người lớn tuổi (body 18/28).

**Trích dẫn (dòng 1-9)**:
```ts
1: export const typography = {
2:   h1: { fontSize: 27, fontWeight: '700' as const, lineHeight: 34 },
5:   body: { fontSize: 18, lineHeight: 28 },
8:   small: { fontSize: 13, lineHeight: 20 },
```

### `mobile/src/theme/khoang_cach.ts`
**Vai trò**: Design token cho spacing, bo góc, đổ bóng.

**Trích dẫn (dòng 1-15)**:
```ts
1: export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };
4: export const radius = { sm: 12, md: 16, lg: 20, xl: 26, full: 999 };
7: export const shadows = { sm: { shadowColor: '#315B4D', ..., elevation: 1 } };
```

---

## 5. `mobile/src/services/` — LỚP GỌI API & THÔNG BÁO

### `mobile/src/services/api.ts`
**Vai trò**: Client HTTP duy nhất (axios) + chuẩn hóa lỗi `ApiError`.

**Logic / hàm chính**:
- `class ApiError extends Error` với `status`, `code` (dòng 5-15).
- `http = create({ baseURL: API_BASE, timeout: 15000, headers: { "Content-Type": "application/json" } })` (dòng 17-21).
- **Interceptor request** (dòng 23-34): gọi `await getIdToken()` từ `services/firebase.ts`; nếu có token gán `Authorization: Bearer <token>`; nuốt lỗi lấy token.
- `apiFetch<T>(path, { method = "GET", body })` (dòng 36-61):
  - Gửi `http.request({ url: path, method, data: body })`.
  - Nếu response là object có khóa `success`: `success === false` → `throw new ApiError(res.status, json.error?.code ?? HTTP_<status>, json.error?.message ?? "Lỗi máy chủ")`; ngược lại trả `json.data !== undefined ? json.data : json`.
  - Nếu không có `err.response` (lỗi mạng/timeout) → `ApiError(0, "NETWORK_ERROR", ...)` kèm gợi ý kiểm tra `API_BASE_URL`, IP LAN, `npx expo start -c` (dòng 53-55).
  - Lỗi HTTP có `response`: trích `error.code`/`error.message` hoặc `HTTP_<status>` (dòng 56-59).

**Trích dẫn (dòng 17-34, 36-60)**:
```ts
17: const http = create({
18:   baseURL: API_BASE,
19:   timeout: 15000,
20:   headers: { "Content-Type": "application/json" },
21: });
23: http.interceptors.request.use(async (config) => {
25:     const token = await getIdToken();
26:     if (token) {
27:       config.headers = config.headers ?? {};
28:       (config.headers as any).Authorization = `Bearer ${token}`;
29:     }
33:   return config;
34: });
36: export async function apiFetch<T>(path: string, options: { method?: AxiosRequestConfig["method"]; body?: unknown } = {}): Promise<T> {
39:     const res = await http.request({ url: path, method, data: body });
41:     if (json && typeof json === "object" && "success" in json) {
42:       if (json.success === false) { ... throw new ApiError(res.status, code, message); }
47:       return (json.data !== undefined ? json.data : json) as T;
54:       throw new ApiError(0, "NETWORK_ERROR", `Không kết nối được máy chủ (${API_BASE})...`);
59:     throw new ApiError(err.response.status, code, message);
```

---

### `mobile/src/services/diem_cuoi.ts`
**Vai trò**: Toàn bộ endpoint API của backend (40+ hàm), helper idempotency và upload ảnh.

**Logic / hàm chính**:
- `newClientRequestId()` (dòng 36-41): `crypto.randomUUID()` hoặc `req-<base36 time>-<random>`; dùng cho `confirmDose` để chống xác nhận trùng.
- `query(params)` (dòng 43-50): `URLSearchParams`, bỏ qua `undefined/null/""`.
- **Hồ sơ & xác minh**: `getProfile` `/users/me` (52-54), `syncProfile` `POST /users/me/sync` (56-65, tự tạo hồ sơ từ Firebase UID), `updateProfile` `PATCH /users/me` (67-76), `requestVerificationEmail` `POST /users/me/send-verification-email` (78-83), `updateNotificationSettings` `PATCH /users/me/notification-settings` (85-90).
- **Thuốc & lịch**: `listMedications(status, ownerId?)` `/medications` (92-94), `getMedication` (96-98), `createMedication` `POST` (100-102), `updateMedication` `PATCH` (113-115), `discontinueMedication` `POST /medications/:id/discontinue` (117-125), `addSchedule` (127-135), `removeSchedule` `DELETE /medications/schedules/:id` (137-139), `updateSchedule` `PUT` (141-146).
- **Liều uống**: `getTodayDoses` `/doses/today` (148-150), `getDosesByDate` `/doses?date=&ownerId=` (152-154), `getDoseRange` `/doses/range?from=&to=` (156-158), `getDose` `/doses/:id` (160-162), `confirmDose(id, clientRequestId)` `POST /doses/:id/confirm` body `{ client_request_id }` (164-166), `snoozeDose` `POST .../snooze` (168-170), `cannotTakeDose` `POST .../cannot-take` body `{ ly_do_khong_uong }` (172-174).
- **Thiết bị/push**: `registerDevice({ fcm_token, nen_tang, trinh_duyet? })` `POST /users/devices/register` (176-182), `unregisterDevice(fcmToken)` `DELETE /users/devices/unregister` body `{ fcm_token }` (184-186).
- **Upload ảnh** `uploadMedicationImage(localUri)` (188-239): giới hạn `MAX_IMAGE_BYTES = 8MB`; trên web `fetch(localUri).blob()` → `form.append("file", blob, "medication.<ext>")`; trên native dùng `new File(localUri)` từ `expo-file-system` và `form.append("file", { name, type, bytes: () => file.bytes() } as any)` để né lỗi "Unsupported FormDataPart implementation" của fetch mới Expo SDK 58; gọi **trực tiếp** `fetch(`${API_BASE}/uploads/medication-image`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : undefined, body: form })`, không dùng axios (tránh ghi đè Content-Type multipart), trả `json.data.url`. Backend tự lưu ảnh cục bộ, **không dùng Firebase Storage**.
- **Lịch sử / nhật ký / thông báo**: `getHistory` `/history` (241-252), `getHealthLogs` `/health-logs` (254-263), `answerHealthLog` `PATCH /health-logs/:id` (265-270), `getNotificationHistory` `/notifications` (272-276), `sendTestPush` `POST /notifications/test` (278-287).
- **Gia đình**: `createFamilyInvite` `POST /family/invites` (289-291), `acceptFamilyInvite` `POST /family/invites/:code/accept` (293-307), `listFamilyConnections` `/family/connections` (309-311), `getFamilyAlerts` `/family/alerts` (313-316, "cảnh báo bỏ lỡ thuốc mà người thân đã nhận, kể cả khi push thất bại"), `updateFamilyPermissions` `PATCH` (318-323), `revokeFamilyConnection` `DELETE` (325-327).
- **Quản trị**: `getAdminSummary` `/admin/summary` (329-331), `getAdminUsers` (333-335), `setAdminUserDisabled` (337-339), `setAdminUserRole` (341-343), `deleteAdminUser` (345-347), `getAdminNotifications` (349-351), `getAdminAuditLogs` (353-355), `getAdminDevices` (357-359).

**Trích dẫn (dòng 36-41, 78-83, 164-174, 198-239, 313-316)**:
```ts
36: export function newClientRequestId(): string {
37:   if (typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function") {
38:     return (crypto as any).randomUUID();
40:   return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
78: export function requestVerificationEmail(): Promise<{ sent: boolean; reason?: string }> {
79:   return apiFetch<{ sent: boolean; reason?: string }>("/users/me/send-verification-email", {
80:     method: "POST", body: {},
164: export function confirmDose(id: string, clientRequestId: string): Promise<Dose> {
165:   return apiFetch<Dose>(`/doses/${id}/confirm`, { method: "POST", body: { client_request_id: clientRequestId } });
207: export async function uploadMedicationImage(localUri: string): Promise<string> {
219:     const file = new File(localUri);
225:     form.append("file", { name, type, bytes: () => file.bytes() } as any);
228:   const token = await getIdToken();
229:   const response = await fetch(`${API_BASE}/uploads/medication-image`, {
231:     headers: token ? { Authorization: `Bearer ${token}` } : undefined,
238:   return String(json.data.url);
313: /** Cảnh báo bỏ lỡ thuốc mà người thân đã nhận (kể cả khi push thất bại). */
314: export function getFamilyAlerts(): Promise<FamilyAlertItem[]> {
315:   return apiFetch<FamilyAlertItem[]>("/family/alerts");
```

---

### `mobile/src/services/firebase.ts`
**Vai trò**: Khởi tạo Firebase App/Auth, chuyển đổi SĐT ↔ email nội bộ, mọi thao tác xác thực và lấy ID token.

**Logic / hàm chính**:
- **Khởi tạo** (dòng 28-54): nếu `isFirebaseConfigured` → `initializeApp(firebaseConfig)`. Web dùng `getAuth(app)`; native dùng `initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })` (lấy hàm qua cast namespace `FirebaseAuth`) với fallback `getAuth(app)` → **giữ phiên đăng nhập/tài khoản khách qua các lần mở app nhờ AsyncStorage**.
- `ensureAuth()` (dòng 62-67): ném "Firebase chưa được cấu hình" nếu `auth === null`.
- `toFirebaseEmail(identifier)` (dòng 69-73): nếu `normalizePhone()` hợp lệ → `phoneToInternalEmail()` (`09xxxxxxxx@med.local`),否则 giữ nguyên email đã trim. `isInternalMedEmail(email)` (dòng 75-78) nhận diện `@med.local`.
- `signIn` / `signUp` (dòng 80-87): `signInWithEmailAndPassword` / `createUserWithEmailAndPassword` với `toFirebaseEmail`.
- `signInAsGuest()` (dòng 94-97): `signInAnonymously`, dùng đầy đủ tính năng + giữ UID nhờ persistence.
- `linkGuestToAccount(identifier, password)` (dòng 103-115): kiểm tra `current.isAnonymous`, `linkWithCredential(EmailAuthProvider.credential(...))`, `reload()` best-effort → **giữ nguyên UID và toàn bộ dữ liệu backend**.
- `signInWithGoogle()` (dòng 125-148): native ném lỗi `code = "auth/google-native-unavailable"` với hướng dẫn dùng bản web/development build; web `GoogleAuthProvider` + `prompt: "select_account"`, nếu đang là khách → `linkWithPopup` (giữ UID),否则 `signInWithPopup`.
- `signOut()` (dòng 150-152), `sendPasswordReset(identifier)` (dòng 157-165: chặn `@med.local` với `code = "auth/phone-account-reset-not-allowed"` rồi `sendPasswordResetEmail`).
- `reloadCurrentUser()` (dòng 167-177): `current.reload()` + `getIdToken(true)` để cập nhật `emailVerified`.
- `changeOwnPassword(currentPassword, newPassword)` (dòng 183-213): `reauthenticateWithCredential` rồi `updatePassword`, dịch lỗi `wrong-password`/`too-many-requests`/`weak-password`/`requires-recent-login`.
- `getIdToken()` (dòng 215-218): `auth.currentUser.getIdToken()` — **nguồn token duy nhất cho `api.ts` và upload ảnh**.
- `onAuthChange(callback)` (dòng 220-240): `onAuthStateChanged`, bọc user thành `{ uid, email, emailVerified, isAnonymous }` hoặc `null` (nếu chưa có auth thì callback(null) + unsubscribe rỗng).
- Ghi chú dòng 154-155: xác minh email do **backend** gửi, xem `requestVerificationEmail()`.

**Trích dẫn (dòng 31-54, 69-78, 94-97, 103-115, 125-133, 157-165, 215-240)**:
```ts
31: if (isFirebaseConfigured) {
32:   app = initializeApp(firebaseConfig);
33:   if (Platform.OS === "web") { auth = getAuth(app); }
36:     // Trên Android/iOS, getAuth() mặc định chỉ lưu phiên trong bộ nhớ...
44:         auth = initializeAuth(app, {
45:           persistence: getReactNativePersistence(AsyncStorage) as never,
69: function toFirebaseEmail(identifier: string): string {
71:   const asPhone = normalizePhone(trimmed);
72:   return asPhone ? phoneToInternalEmail(asPhone) : trimmed;
75: export function isInternalMedEmail(email: string | null | undefined): boolean {
77:   return email.toLowerCase().endsWith("@med.local");
103: export async function linkGuestToAccount(identifier: string, password: string): Promise<User> {
106:   if (!current.isAnonymous) throw new Error("Tài khoản này đã được liên kết trước đó.");
107:   const credential = EmailAuthProvider.credential(toFirebaseEmail(identifier), password);
108:   const result = await linkWithCredential(current, credential);
127:   if (Platform.OS !== "web") {
128:     const err = new Error("Đăng nhập Google trên ứng dụng di động cần bản development build...");
131:     (err as any).code = "auth/google-native-unavailable";
157: export async function sendPasswordReset(identifier: string): Promise<void> {
159:   if (isInternalMedEmail(email)) {
161:     (err as any).code = "auth/phone-account-reset-not-allowed";
215: export async function getIdToken(): Promise<string | null> {
216:   if (!auth?.currentUser) return null;
217:   return auth.currentUser.getIdToken();
220: export function onAuthChange(callback: (user: { uid: string; email: string; emailVerified: boolean; isAnonymous: boolean } | null) => void): Unsubscribe {
```

---

### `mobile/src/services/thong_bao.ts`
**Vai trò**: Điều phối đăng ký push đa nền tảng (Expo Push / FCM / Web Push), cấu hình channel Android & category nhanh.

**Logic / hàm chính**:
- `Notifications.setNotificationHandler` (dòng 19-27): khi app mở, hiện banner + sound + list, không set badge.
- `configureNotifications()` (dòng 33-76): bỏ qua web; Android tạo 3 channel: `default`, `med-reminders`, `med-wellness-v2` (`AndroidImportance.MAX`/`HIGH`, rung `[0,250,250,250]`, `lightColor #477C69`); đăng ký category `WELLNESS_CATEGORY_ID` với 3 nút từ `WELLNESS_QUICK_ANSWERS` (`opensAppToForeground: true`). Đổi ID channel `med-wellness-v2` vì Android giữ importance cũ (dòng 53-54).
- `isExpoGoClient()` (dòng 89-92): `appOwnership === 'expo' || !!expoVersion || !!expoGoConfig`.
- `notificationsGranted(status)` (dòng 94-100): iOS kiểm tra `Number(ios.status) >= 2` (AUTHORIZED/PROVISIONAL/EPHEMERAL).
- `getPushTokenAsync()` (dòng 102-186):
  - Web → `registerWebPush({ requestPermission: true })` (dòng 104-107).
  - Expo Go → trả `token: null` + thông báo hướng dẫn dùng thông báo cục bộ / EAS build (dòng 112-118).
  - Giả lập → chỉ cho phép khi `extra.ALLOW_EMULATOR_PUSH === "true"` (đang bật trong `app.json`) (dòng 120-129).
  - Xin quyền nếu chưa granted (dòng 131-145).
  - Lấy `projectId` từ `extra.eas.projectId` hoặc `easConfig.projectId` (dòng 147-148).
  - **Ưu tiên `Notifications.getExpoPushTokenAsync({ projectId })`** để không đổi loại token đã đăng ký (tránh gửi trùng); nếu lỗi và Android → fallback `getDevicePushTokenAsync()` (FCM thô); iOS **không** dùng APNs thô vì backend gửi qua FCM (dòng 150-179).
- `enablePushNotifications(options)` (dòng 193-206): web → `registerWebPush(options)`; native → `getPushTokenAsync()` rồi nếu có token gọi `registerDevice({ fcm_token: token, nen_tang: 'android'|'ios' })`; trả `PushRegistrationResult { token, platform, message? }`.
- `registerDevicePushToken()` (dòng 208-215): best-effort, web `requestPermission: false` (không tự bật hộp thoại quyền).
- `disablePushNotifications()` (dòng 218-226): chỉ web gọi `disableWebPush()`.
- `getCurrentPushToken()` (dòng 229-232): chỉ web trả `getCurrentWebPushToken()`, native `null`.

**Trích dẫn (dòng 19-27, 33-63, 102-118, 147-169, 193-215)**:
```ts
19: Notifications.setNotificationHandler({
20:   handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false,
24:     shouldShowBanner: true, shouldShowList: true }),
33: export async function configureNotifications(): Promise<void> {
37:     if (Platform.OS === 'android') {
45:       await Notifications.setNotificationChannelAsync('med-reminders', { importance: AndroidImportance.MAX, ... });
55:       await Notifications.setNotificationChannelAsync('med-wellness-v2', { importance: AndroidImportance.HIGH, ... });
64:     await Notifications.setNotificationCategoryAsync(WELLNESS_CATEGORY_ID, WELLNESS_QUICK_ANSWERS.map(...));
102: async function getPushTokenAsync(): Promise<TokenAttempt> {
104:   if (Platform.OS === 'web') { const result = await registerWebPush({ requestPermission: true }); ... }
112:   if (isExpoGoClient()) { return { token: null, message: 'Expo Go không hỗ trợ thông báo đẩy từ xa (từ SDK 53)...' }; }
147:   const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? ...;
155:       const tokenResult = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
162:     if (Platform.OS === 'android') {
164:         const deviceToken = await Notifications.getDevicePushTokenAsync();
193: export async function enablePushNotifications(options: WebPushOptions = {}): Promise<PushRegistrationResult> {
203:     await registerDevice({ fcm_token: token, nen_tang: platform });
208: export async function registerDevicePushToken(): Promise<void> {
211:     await enablePushNotifications({ requestPermission: false });
```

---

### `mobile/src/services/nhac_cuc_bo.ts`
**Vai trò**: Hẹn giờ **thông báo cục bộ** dự phòng cho Expo Go (và banner tức thì khi đến giờ), gồm nhắc liều, test, cảnh báo người thân, hỏi thăm sức khỏe.

**Logic / hàm chính**:
- Hằng số ID: `DOSE_PREFIX = 'local-dose-v3:'`, `TEST_ID = 'local-test-v3:'`, `CHANNEL_ID = 'med-reminders'`, `WELLNESS_CHANNEL_ID = 'med-wellness-v2'`, `WELLNESS_PREFIX = 'local-wellness-v3:'` (dòng 18-22).
- `isLocalReminderMode()` (dòng 24-28): `Platform.OS !== 'web'` và (`appOwnership === 'expo' || !!expoVersion || !!expoGoConfig`) → **chỉ bật trong Expo Go**, tắt trên web/dev/preview build để tránh trùng push từ xa.
- `ensureLocalNotificationPermission()` (dòng 38-46): gọi `configureNotifications()` rồi kiểm tra/xin quyền (iOS `>= 2`).
- `reminderTimestamp(dose)` (dòng 48-53): nếu `snoozed` có `hoan_den` thì dùng `hoan_den`,否则 `thoi_gian_du_kien`.
- `scheduleAt(opts)` (dòng 55-88): hủy lịch cũ theo `identifier`, rồi `Notifications.scheduleNotificationAsync` với trigger `Notifications.SchedulableTriggerInputTypes.DATE`, `sound: 'default'`, `data`, `categoryIdentifier`, Android `channelId`.
- `scheduleDoseReminders(doses)` (dòng 96-147): chỉ lấy trạng thái `pending|snoozed|overdue`, chỉ hẹn mốc `when - now >= 15_000`, ID `${DOSE_PREFIX}${dose.id}`; hủy mọi lịch cũ `local-dose-v3:*` không còn trong `wanted`; chặn lập lịch lại bằng `lastSignature`; data `{ type: 'scheduled_reminder', doseId, url: '/lan_uong/<id>' }`.
  - **Phát hiện lỗi tiềm ẩn**: dòng 110 `wanted.set(..., { dose, when })` **không set `sigWhen`**, nhưng dòng 127 đọc `value.sigWhen` → `signature` luôn chứa `undefined`, nên `lastSignature` thay đổi theo ID và hàm vẫn gọi `scheduleAt` lại mỗi lần (vẫn an toàn vì `scheduleAt` hủy lịch cũ trước, nhưng mất tác dụng tối ưu chống lập lịch lại).
- `scheduleLocalTestNotification(delaySeconds = 3)` (dòng 150-162): hẹn `local-test-v3:` để kiểm tra thông báo nổi.
- `notifyRelativeAlertLocal(alert)` (dòng 165-186): hẹn sau 1.5s, ID `relative-alert:<lan_uong_thuoc_id>:<id>`, tiêu đề phân biệt `cannot_take`, data `{ type: 'relative_alert', doseId, url: '/nguoi_than' }`.
- `scheduleLocalWellnessCheck(dose, delayMinutes = 10)` (dòng 193-208): hẹn sau 10 phút, ID `local-wellness-v3:<doseId>`, kênh `med-wellness-v2`, `categoryIdentifier: WELLNESS_CATEGORY_ID`, data `{ type: 'wellness_check', doseId, url: '/nhat_ky_suc_khoe' }`.
- `notifyDoseNowLocal(dose)` (dòng 212-226): hẹn sau 1s, ID `local-dose-v3:now:<doseId>` để bắn ngay khi đến giờ (app đang mở/treo).
- **Ghi chú mã hóa**: các comment/string tiếng Việt ở dòng 189-225 bị mojibake (`H?n th?ng b?o...`, `'Thu\u1ed1c'` lẫn `'Đến giờ uống thuốc'`), không ảnh hưởng logic nhưng ảnh hưởng hiển thị một số nhãn.

**Trích dẫn (dòng 24-28, 55-88, 96-111, 126-143, 193-208)**:
```ts
24: export function isLocalReminderMode(): boolean {
25:   if (Platform.OS === 'web') return false;
27:   return c?.appOwnership === 'expo' || !!c?.expoVersion || !!c?.expoGoConfig;
55: async function scheduleAt(opts: {...}): Promise<void> {
65:     await Notifications.cancelScheduledNotificationAsync(opts.identifier);
70:     await Notifications.scheduleNotificationAsync({
79:       trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: opts.date,
82:         ...(Platform.OS === 'android' ? { channelId: opts.channelId ?? CHANNEL_ID } : {}) },
96: export async function scheduleDoseReminders(doses: DoseWithMedication[]): Promise<void> {
97:   if (!isLocalReminderMode() || doses.length === 0) return;
105:     if (!['pending', 'snoozed', 'overdue'].includes(dose.trang_thai)) continue;
109:     if (when - now < 15_000) continue;
110:     wanted.set(`${DOSE_PREFIX}${dose.id}`, { dose, when });  // <-- thiếu sigWhen
126:     const signature = Array.from(wanted.entries()).map(([id, value]) => `${id}@${value.sigWhen}`)...
141:         data: { type: 'scheduled_reminder', doseId: dose.id, url: `/lan_uong/${dose.id}` },
193: export async function scheduleLocalWellnessCheck(dose: DoseWithMedication, delayMinutes = 10): Promise<boolean> {
203:     data: { type: 'wellness_check', doseId: dose.id, url: '/nhat_ky_suc_khoe' },
205:     categoryIdentifier: WELLNESS_CATEGORY_ID,
```

---

### `mobile/src/services/webPush.types.ts`
**Vai trò**: Kiểu dữ liệu của lớp Web Push (dùng chung giữa bản stub và bản web).

**Trích dẫn (dòng 1-16)**:
```ts
2: export interface WebPushRegistrationResult {
3:   token: string | null;
4:   platform: 'web';
6:   message?: string;
9: export interface WebPushOptions {
15:   requestPermission?: boolean;
```
Ghi chú dòng 10-14: chỉ bật `requestPermission` khi có user gesture (nút bấm); tự đăng ký sau đăng nhập chỉ dùng token đã có quyền.

---

### `mobile/src/services/webPush.ts`
**Vai trò**: Stub native để Metro không kéo `firebase/messaging` (API chỉ có trên trình duyệt) vào bundle Android/iOS.

**Logic / hàm chính**: `registerWebPush` trả `{ token: null, platform: 'web', message: 'Web Push chỉ khả dụng khi chạy ứng dụng trên trình duyệt.' }`; `disableWebPush` no-op; `getCurrentWebPushToken` trả `null`. Được `thong_bao.ts` import không đuôi `.web` → Metro chọn `webPush.web.ts` khi build web.

**Trích dẫn (dòng 3-22)**:
```ts
3: /**
4:  * Bản native: Web Push không khả dụng. Metro sẽ tự chọn `webPush.web.ts`
6:  * `firebase/messaging` (API chỉ có trên trình duyệt).
8: export async function registerWebPush(_options: WebPushOptions = {}): Promise<WebPushRegistrationResult> {
9:   return { token: null, platform: 'web', message: 'Web Push chỉ khả dụng khi chạy ứng dụng trên trình duyệt.' };
16: export async function disableWebPush(): Promise<void> {}
20: export function getCurrentWebPushToken(): string | null { return null; }
```

---

### `mobile/src/services/webPush.web.ts`
**Vai trò**: Cài đặt Firebase Web Push (FCM for Web) cho bản Expo web/PWA: xin quyền → đăng ký SW → lấy token VAPID → đăng ký backend → hiển thị thông báo khi tab mở → hủy khi đăng xuất.

**Logic / hàm chính**:
- Hằng: `TOKEN_KEY = 'medreminder.webPushToken'` (**localStorage**), `SW_PATH = '/sw.js'`, `ICON_PATH = '/notification-icon.png'`, `WELLNESS_ACTIONS` từ `WELLNESS_QUICK_ANSWERS` (dòng 25-28).
- `playForegroundBeep()` (dòng 39-62): Web Audio sine 880Hz ~0.6s vì Web Push/SW không phát âm thanh tùy chỉnh; nuốt lỗi autoplay.
- Kiểm tra môi trường: `pushSupported()` (serviceWorker + PushManager + Notification) dòng 64-72; `isIosDevice()` dòng 74-80; `isStandalonePwa()` dòng 82-88; `iosPwaMessage()` hướng dẫn iOS 16.4+ thêm vào màn hình chính dòng 90-92.
- `getMessagingInstance()` (dòng 94-104): cache `getMessaging(getFirebaseApp())`.
- `getCurrentWebPushToken()` (dòng 106-112): `localStorage.getItem(TOKEN_KEY)`.
- `registerServiceWorker()` (dòng 114-128): `navigator.serviceWorker.register('/sw.js')` + `Promise.race([navigator.serviceWorker.ready, timeout 3000ms])`.
- `showForegroundNotification(payload)` (dòng 130-168): đọc `data.title/body`, tính `url` (wellness → `/nhat_ky_suc_khoe?logId=`, else `data.url || /lan_uong/${doseId} || /`), `tag`, `renotify`, `requireInteraction`, `vibrate`, `actions` nếu wellness; gọi `playForegroundBeep()`; ưu tiên `registration.showNotification()` qua SW, fallback `new Notification()`.
- `setupForegroundNotifications(instance)` (dòng 170-179): `onMessage` → `showForegroundNotification`, lưu `foregroundUnsubscribe`.
- `registerWebPush(options)` (dòng 185-314) tuần tự kiểm tra: `window` → `isFirebaseConfigured` → `vapidKey` → iOS không standalone → `pushSupported()` → `isSecureContext` → **`Notification.requestPermission()` gọi trước mọi await để giữ user gesture** (dòng 231-234) → `permission === 'granted'` → `isSupported()` (Firebase Messaging) → `registerServiceWorker()` → `getMessagingInstance()` → `getToken(instance, { vapidKey, serviceWorkerRegistration })` → `registerDevice({ fcm_token: token, nen_tang: 'web', trinh_duyet: navigator.userAgent.slice(0, 255) })` → `localStorage.setItem(TOKEN_KEY, token)` → `setupForegroundNotifications()`. Catch (dòng 296-313) phân loại lỗi `permission`, `unsupported-browser`, `vapid`, `token-subscribe` thành thông báo tiếng Việt.
- `disableWebPush()` (dòng 317-355): gỡ `foregroundUnsubscribe`, gọi `unregisterDevice(token)` (trước khi mất auth), `deleteToken(instance)`, xóa `localStorage`, `postMessage({ type: 'close-notifications' })` tới SW.

**Trích dẫn (dòng 25-28, 114-128, 130-168, 185-234, 272-295, 317-355)**:
```ts
25: const TOKEN_KEY = 'medreminder.webPushToken';
26: const SW_PATH = '/sw.js';
114: async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
117:     const registration = await navigator.serviceWorker.register(SW_PATH);
119:     await Promise.race([navigator.serviceWorker.ready, new Promise<void>((resolve) => setTimeout(resolve, 3000))]);
130: async function showForegroundNotification(payload: MessagePayload): Promise<void> {
136:   const url = isWellness ? `/nhat_ky_suc_khoe${healthLogId ? `?logId=${encodeURIComponent(healthLogId)}` : ''}`
138:     : data.url || (data.doseId ? `/lan_uong/${data.doseId}` : '/');
150:   if (isWellness) options.actions = WELLNESS_ACTIONS;
152:   playForegroundBeep();
185: export async function registerWebPush(options: WebPushOptions = {}): Promise<WebPushRegistrationResult> {
209:   if (isIosDevice() && !isStandalonePwa()) return { token: null, platform: 'web', message: iosPwaMessage() };
221:   if (!window.isSecureContext) { ... }
231:   let permission = Notification.permission;
232:   if (permission === 'default' && options.requestPermission !== false) {
233:     permission = await Notification.requestPermission();
273:     const token = await getToken(instance, { vapidKey, serviceWorkerRegistration: registration });
284:     await registerDevice({ fcm_token: token, nen_tang: 'web', trinh_duyet: navigator.userAgent.slice(0, 255) });
290:       localStorage.setItem(TOKEN_KEY, token);
294:     setupForegroundNotifications(instance);
317: export async function disableWebPush(): Promise<void> {
326:       await unregisterDevice(token);
335:       await deleteToken(instance);
342:     localStorage.removeItem(TOKEN_KEY);
350:       registration?.active?.postMessage({ type: 'close-notifications' });
```

---

## 6. `mobile/src/store/` — CONTEXT / STATE TOÀN CỤC

### `mobile/src/store/ngu_canh_xac_thuc.ts`
**Vai trò**: Định nghĩa kiểu `AuthUser`, `AuthContextValue`, `AuthContext` và hook `useAuth()` (không chứa implementation).

**Logic / hàm chính**:
- `AuthUser = { uid, email, emailVerified, isAnonymous? } | null` (dòng 4-10).
- `AuthContextValue` (dòng 12-44): `initializing`, `user`, `profile`, `timezone`, `phone`, `configured`, `error`, `isGuest`, cùng các action: `login`, `loginWithGoogle`, `register`, `startGuest`, `linkGuestAccount`, `logout`, `refreshProfile`, `clearError`, `resendVerification`, `reloadUser`, `sendPasswordReset`.
- `useAuth()` (dòng 48-52): ném `"useAuth must be used within AuthProvider"` nếu dùng ngoài provider.

**Trích dẫn (dòng 4-10, 46-52)**:
```ts
4: export type AuthUser = { uid: string; email: string; emailVerified: boolean; isAnonymous?: boolean } | null;
46: export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
48: export function useAuth() {
49:   const ctx = useContext(AuthContext);
50:   if (!ctx) throw new Error("useAuth must be used within AuthProvider");
51:   return ctx;
```

---

### `mobile/src/store/xac_thuc.tsx`
**Vai trò**: `AuthProvider` — điều phối toàn bộ luồng đăng nhập/đăng ký/xác minh email/khách/đăng xuất, đồng bộ hồ sơ backend và đăng ký push.

**Logic / hàm chính**:
- State: `initializing`, `user`, `profile`, `error`; `inflight` ref để **chống gọi `loadProfile` trùng** (dòng 25-30).
- `loadProfile(seed?)` (dòng 32-53): gọi `getProfile()`; nếu `ApiError` `401`/`404` → `syncProfile(seed)` (tự tạo hồ sơ lần đầu cho Firebase UID mới).
- **Luồng khởi động / auth state** (dòng 55-71): `onAuthChange(nextUser)`:
  - `null` → xóa profile, `initializing = false`, `disablePushNotifications()`.
  - có user → `loadProfile()` → `registerDevicePushToken()` → `initializing = false`.
- `AppState` `"active"` → lại `registerDevicePushToken()` (dòng 73-79).
- `login(identifier, password)` (dòng 81-94): `firebaseSignIn` → `loadProfile()` → `registerDevicePushToken()`; lỗi qua `firebaseAuthMessage`.
- `loginWithGoogle()` (dòng 96-125): `firebaseSignInWithGoogle()` → `loadProfile({ ho_ten: displayName })`; nếu profile đã có sẵn từ `onAuthChange` thì chỉ bổ sung `ho_ten` khi đang trống (không ghi đè tên người dùng tự đặt) → `registerDevicePushToken()`.
- `register(identifier, password, extra?)` (dòng 127-153): `firebaseSignUp` → **`requestVerificationEmail()` (best-effort, không chặn đăng ký)** → `syncProfile(extra)` (fallback `loadProfile(extra)`) → `registerDevicePushToken()`.
- `startGuest()` (dòng 155-180): `firebaseSignInAsGuest()` → `syncProfile({})`; nếu không tạo được hồ sơ backend thì **đăng xuất Firebase để tránh trạng thái nửa vời** và ném lỗi thân thiện.
- `linkGuestAccount(identifier, password, extra?)` (dòng 182-215): `firebaseLinkGuestToAccount` → `requestVerificationEmail()` (best-effort; tài khoản SĐT nội bộ không gửi email) → `syncProfile`/`loadProfile` → cập nhật `setUser` → đăng ký push.
- `logout()` (dòng 217-233): **hủy Web Push trước khi mất phiên auth** (`disablePushNotifications()`), rồi `firebaseSignOut()`, cuối cùng xóa `user`/`profile` trong `finally`.
- `resendVerification()` (dòng 235-244): gọi `requestVerificationEmail()` (backend).
- `reloadUser()` (dòng 246-263): `reloadCurrentUser()` → tạo **object `setUser` mới** để React re-render UI phụ thuộc `emailVerified`.
- `sendPasswordReset(id)` (dòng 265-273): `firebaseSendPasswordReset`.
- `value` (dòng 275-313): `timezone: profile?.mui_gio ?? "Asia/Ho_Chi_Minh"` (`DEFAULT_TIMEZONE` dòng 22), `phone`, `configured: isFirebaseConfigured`, `isGuest: !!user?.isAnonymous`.

**Trích dẫn (dòng 32-71, 127-153, 155-180, 217-263, 275-296)**:
```ts
32: const loadProfile = useCallback(async (seed?: {...}) => {
33:   if (inflight.current) return inflight.current;
36:         setProfile(await getProfile());
38:         if (e instanceof ApiError && (e.status === 401 || e.status === 404)) {
40:             setProfile(await syncProfile(seed as any));
55:   useEffect(() => {
56:     const unsubscribe = onAuthChange((nextUser) => {
57:       setUser(nextUser as AuthUser);
58:       if (!nextUser) { setProfile(null); setInitializing(false); void disablePushNotifications(); return; }
64:       void loadProfile().then(() => { void registerDevicePushToken(); }).finally(() => setInitializing(false));
127:   const register = useCallback(async (identifier, password, extra?) => {
135:         await firebaseSignUp(identifier, password);
137:           await requestVerificationEmail();
142:           setProfile(await syncProfile(extra as any));
146:         void registerDevicePushToken();
155:   const startGuest = useCallback(async () => {
158:       await firebaseSignInAsGuest();
160:         setProfile(await syncProfile({}));
164:           await firebaseSignOut();
217:   const logout = useCallback(async () => {
221:       await disablePushNotifications();
226:       await firebaseSignOut();
235:   const resendVerification = useCallback(async () => {
238:       await requestVerificationEmail();
246:   const reloadUser = useCallback(async () => {
249:       const refreshed = await reloadCurrentUser();
252:         setUser({ uid: refreshed.uid, email: refreshed.email ?? "", emailVerified: !!refreshed.emailVerified, ... });
280:       timezone: profile?.mui_gio ?? DEFAULT_TIMEZONE,
282:       configured: isFirebaseConfigured,
284:       isGuest: !!user?.isAnonymous,
```

---

### `mobile/src/store/co_chu.tsx`
**Vai trò**: Context cỡ chữ (font scale) toàn app, tích hợp `Chu`, `Nut`, `TruongNhap`.

**Logic / hàm chính**: `FontScaleContext` mặc định `{ scale: 'md', multiplier: 1, setScale: async () => {} }` (dòng 10-14); `FontScaleProvider` đọc `readFontScale()` lúc mount (dòng 19-21), `setScale` cập nhật state + `saveFontScale(next)` (dòng 23-26), `multiplier = FONT_SCALE_MULTIPLIER[scale]` (dòng 28-31); `useFontScale()` (dòng 36-38).

**Trích dẫn (dòng 10-38)**:
```tsx
10: const FontScaleContext = createContext<FontScaleContextValue>({ scale: 'md', multiplier: 1, setScale: async () => {} });
16: export function FontScaleProvider({ children }: { children: React.ReactNode }) {
20:     readFontScale().then(setScaleState).catch(() => {});
23:   const setScale = useCallback(async (next: FontScale) => {
24:     setScaleState(next);
25:     await saveFontScale(next);
29:     () => ({ scale, multiplier: FONT_SCALE_MULTIPLIER[scale], setScale }),
36: export function useFontScale() { return useContext(FontScaleContext); }
```

---

## 7. `mobile/src/hooks/`

### `mobile/src/hooks/useXacThuc.ts`
**Vai trò**: Re-export alias để các màn hình import `useAuth` từ `hooks/` thay vì `store/`.

**Trích dẫn (dòng 1)**:
```ts
1: export { useAuth } from "../store/ngu_canh_xac_thuc";
```

### `mobile/src/hooks/useNhacLieu.ts`
**Vai trò**: `useDueReminder(enabled = true)` — phát hiện liều "đến giờ" (banner nhắc thuốc) và hẹn thông báo cục bộ.

**Logic / hàm chính**:
- `POLL_MS = 60_000` (dòng 8); state `doses`, `hidden`, `tick` (dòng 17-19).
- `load()` (dòng 23-35): gọi `getTodayDoses()` → `setDoses` → `void scheduleDoseReminders(list)` (tự tắt trên web/build).
- `useEffect` load theo `tick` (dòng 37-39); `setInterval` 60s + `AppState` `"active"` đều gọi `load()` (dòng 41-52).
- `due = useMemo(() => firstDueDose(doses), [doses])` (dòng 54); `dismiss(doseId)` thêm vào `hidden` (dòng 56-58); trả `{ due: due && !hidden.includes(due.id) ? due : null, dismiss, reload }` (dòng 60-64).

**Trích dẫn (dòng 8, 23-35, 41-52, 54-64)**:
```ts
8: const POLL_MS = 60_000;
23:   const load = useCallback(async () => {
24:     if (!enabled) return;
26:       const today = await getTodayDoses();
28:       setDoses(list);
31:       void scheduleDoseReminders(list);
41:   useEffect(() => {
42:     const id = setInterval(() => { if (AppState.currentState === 'active') void load(); }, POLL_MS);
45:     const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void load(); });
54:   const due = useMemo(() => firstDueDose(doses), [doses]);
60:   return { due: due && !hidden.includes(due.id) ? due : null, dismiss, reload };
```

### `mobile/src/hooks/useCanhBaoNguoiThan.ts`
**Vai trò**: Polling cảnh báo người thân trên Expo Go để bắn thông báo cục bộ khi có cảnh báo mới (vì Expo Go không nhận push từ xa).

**Logic / hàm chính**:
- `POLL_MS = 45_000`, `SEEN_KEY_PREFIX = '@medreminder/relative-alert-seen:'` (dòng 8-9).
- Chỉ chạy khi `uid` tồn tại **và** `isLocalReminderMode()` (dòng 27); storageKey = `prefix + uid` (dòng 30).
- `check()` (dòng 32-67): `busy` ref chống chồng; `getFamilyAlerts()`; lọc có `gui_luc`; tìm `newest`; lần đầu đọc `AsyncStorage.getItem(storageKey)`, nếu chưa có thì **lấy `newest` làm chuẩn và lưu lại, không bắn cảnh báo cũ** (dòng 42-50); lọc `fresh` có `gui_luc > lastSeen`, sắp xếp tăng dần và bắn **1 cảnh báo mới nhất** `notifyRelativeAlertLocal(fresh[0])`; cập nhật `lastSeen` + `AsyncStorage.setItem`.
- Interval 45s khi `AppState === 'active'` + listener `"active"` (dòng 69-81).

**Trích dẫn (dòng 8-9, 25-31, 36-61, 69-81)**:
```ts
8: const POLL_MS = 45_000;
9: const SEEN_KEY_PREFIX = '@medreminder/relative-alert-seen:';
27:     if (!uid || !isLocalReminderMode()) return;
30:     const storageKey = `${SEEN_KEY_PREFIX}${uid}`;
36:         const alerts = await getFamilyAlerts();
40:         const newest = list.reduce((max, a) => (a.gui_luc > max ? a.gui_luc : max), '');
43:         lastSeen.current = await AsyncStorage.getItem(storageKey);
47:           lastSeen.current = newest;
48:           await AsyncStorage.setItem(storageKey, newest);
56:           await notifyRelativeAlertLocal(fresh[0]);
60:           await AsyncStorage.setItem(storageKey, newest);
70:     const timer = setInterval(() => { if (AppState.currentState === 'active') void check(); }, POLL_MS);
73:     const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void check(); });
```

### `mobile/src/hooks/useXemChuSoHuu.ts`
**Vai trò**: `useOwnerView()` — đọc `ownerId` từ query param và lấy thông tin người thân được xem hộ (tên, múi giờ).

**Logic / hàm chính**: `useLocalSearchParams<{ ownerId?: string }>()` (dòng 15); chuẩn hóa `string | string[]` (dòng 16-17); `load()` gọi `listFamilyConnections()` và tìm `c.role === 'relative' && c.user.id === ownerId` (dòng 21-37); trả `{ ownerId, isViewingOther: Boolean(ownerId), ownerName: conn?.user.ho_ten ?? conn?.user.so_dien_thoai ?? 'người thân', ownerTimezone, loading }` (dòng 43-49).

**Trích dẫn (dòng 14-50)**:
```ts
14: export function useOwnerView(): OwnerView {
15:   const params = useLocalSearchParams<{ ownerId?: string }>();
17:   const ownerId = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw[0] : undefined;
29:       const list = await listFamilyConnections();
30:       const found = (list || []).find((c) => c.role === 'relative' && c.user.id === ownerId) || null;
43:   return {
45:     isViewingOther: Boolean(ownerId),
46:     ownerName: conn?.user.ho_ten ?? conn?.user.so_dien_thoai ?? 'người thân',
47:     ownerTimezone: ownerId ? (conn?.user.mui_gio ?? undefined) : undefined,
```

---

## 8. `mobile/src/utils/`

### `mobile/src/utils/co_chu.ts`
**Vai trò**: Đọc/ghi cỡ chữ vào **AsyncStorage** (key `fontScale`).

**Logic / hàm chính**: `FontScale = 'sm'|'md'|'lg'`; `FONT_SCALE_LABEL` = Nhỏ/Vừa/Lớn; `FONT_SCALE_MULTIPLIER = { sm: 0.92, md: 1, lg: 1.15 }` (dòng 3-8); `readFontScale()` trả `md` nếu lỗi/giá trị lạ (dòng 10-17); `saveFontScale()` nuốt lỗi (dòng 19-23).

**Trích dẫn (dòng 3-23)**:
```ts
3: export type FontScale = 'sm' | 'md' | 'lg';
5: const STORAGE_KEY = 'fontScale';
7: export const FONT_SCALE_LABEL: Record<FontScale, string> = { sm: 'Nhỏ', md: 'Vừa', lg: 'Lớn' };
8: export const FONT_SCALE_MULTIPLIER: Record<FontScale, number> = { sm: 0.92, md: 1, lg: 1.15 };
10: export async function readFontScale(): Promise<FontScale> {
12:     const saved = await AsyncStorage.getItem(STORAGE_KEY);
19: export async function saveFontScale(scale: FontScale): Promise<void> {
21:     await AsyncStorage.setItem(STORAGE_KEY, scale);
```

### `mobile/src/utils/dien_thoai.ts`
**Vai trò**: Chuẩn hóa SĐT Việt Nam ↔ email nội bộ `@med.local`, khớp `backend/src/utils/profile.ts`.

**Logic / hàm chính**: `PHONE_EMAIL_DOMAIN = 'med.local'`, `LOCAL_PHONE_PATTERN = /^0[35789]\d{8}$/` (dòng 6-8); `normalizePhone` bỏ ký tự `\s.-()`, đổi `+84`/`84` → `0...`, kiểm tra pattern (dòng 10-19); `isValidPhone` (21-23); `phoneToInternalEmail` → `${phone}@med.local` (25-27); `looksLikePhone` (29-33); `isValidAddress` 1–200 ký tự (35-38).

**Trích dẫn (dòng 6-38)**:
```ts
6: const PHONE_EMAIL_DOMAIN = 'med.local';
8: const LOCAL_PHONE_PATTERN = /^0[35789]\d{8}$/;
10: export function normalizePhone(input: string): string | null {
11:   const digits = input.replace(/[\s.\-()]/g, '');
13:   if (digits.startsWith('+84')) local = `0${digits.slice(3)}`;
18:   return LOCAL_PHONE_PATTERN.test(local) ? local : null;
25: export function phoneToInternalEmail(phone: string): string { return `${phone}@${PHONE_EMAIL_DOMAIN}`; }
29: export function looksLikePhone(input: string): boolean { ... }
35: export function isValidAddress(input: string): boolean { ... <= 200 }
```

### `mobile/src/utils/loi_firebase.ts`
**Vai trò**: Dịch mã lỗi Firebase Auth sang thông báo tiếng Việt thân thiện.

**Logic / hàm chính**: `firebaseAuthMessage(e)` (dòng 1-39) map theo `err.code`: `email-already-in-use`/`credential-already-in-use`, `provider-already-linked`, `google-native-unavailable`, `operation-not-allowed`/`admin-restricted-operation`, `popup-closed-by-user`, `popup-blocked`, `account-exists-with-different-credential`, `unauthorized-domain`, `network-request-failed`, `invalid-email`, `weak-password`, `user-not-found`/`wrong-password`/`invalid-credential`, `too-many-requests`, `phone-account-reset-not-allowed`; fallback `err?.message || "Đã xảy ra lỗi"`.

**Trích dẫn (dòng 1-39)**:
```ts
1: export function firebaseAuthMessage(e: unknown): string {
3:   const code = err?.code || "";
4:   if (code.includes("email-already-in-use") || code.includes("credential-already-in-use")) return "Email/ SĐT này đã được sử dụng";
11:  if (code.includes("operation-not-allowed") || ...) return "Phương thức đăng nhập này chưa được bật trên Firebase...";
31:  if (code.includes("user-not-found") || code.includes("wrong-password") || code.includes("invalid-credential")) return "Thông tin đăng nhập không đúng";
35:  if (code.includes("phone-account-reset-not-allowed")) return "Tài khoản đăng ký bằng số điện thoại không thể tự khôi phục qua email...";
38:  return err?.message || "Đã xảy ra lỗi";
```

### `mobile/src/utils/ngay_gio.ts`
**Vai trò**: Định dạng ngày/giờ theo múi giờ hồ sơ, phân buổi, danh sách múi giờ, dịch chuyển ngày.

**Logic / hàm chính**:
- `Buoi = 'sang'|'trua'|'chieu'|'toi'`, `BUOIS`, `BUOI_LABEL`, `BUOI_ICON` (dòng 1-17); `buoiOfTime` (20-26): `<10` sáng, `<14` trưa, `<18` chiều, else tối (khớp web).
- `formatTime(iso, timeZone = 'Asia/Ho_Chi_Minh')` (28-39) `Intl.DateTimeFormat('vi-VN', ...)` + 2 fallback; `formatDate` (41-49); `formatDateTime` (51-54); `buoiOfIso` (56-63).
- `formatDisplayDate(ymd)` (66-82): `Thứ Hai, dd/mm/yyyy` bằng UTC để tránh lệch ngày.
- `todayYmd(timeZone)` (84-94): `Intl.DateTimeFormat('en-CA', { timeZone })` → `yyyy-mm-dd`.
- `TIMEZONE_NAME_VI` + `formatTimezoneLabel(tz)` (96-132): tên tiếng Việt + `shortOffset` (vd `Việt Nam (GMT+7)`).
- `FALLBACK_TIMEZONES` + `timezoneOptions(current?)` (134-161): ưu tiên `Intl.supportedValuesOf('timeZone')`, fallback 13 múi giờ, luôn chèn `current` nếu thiếu.
- `shiftYmd(ymd, days)` (163-167): cộng/trừ ngày qua `Date.UTC`.

**Trích dẫn (dòng 19-39, 66-94, 110-132, 150-167)**:
```ts
19: /** 00:00–09:59 sáng, 10:00–13:59 trưa, 14:00–17:59 chiều, 18:00–23:59 tối (khớp web). */
20: function buoiOfTime(time: string): Buoi { ... }
28: export function formatTime(iso?: string | null, timeZone = 'Asia/Ho_Chi_Minh'): string {
31:     return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(iso));
66: export function formatDisplayDate(ymd: string): string { ... }
84: export function todayYmd(timeZone = 'Asia/Ho_Chi_Minh'): string {
86:     return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
110: export function formatTimezoneLabel(timeZone: string): string { ... }
150: export function timezoneOptions(current?: string | null): string[] {
154:       if (typeof supported === 'function') list = supported('timeZone') as string[];
163: export function shiftYmd(ymd: string, days: number): string { ... }
```

### `mobile/src/utils/suc_khoe.ts`
**Vai trò**: Hằng số & parser cho tính năng hỏi thăm sức khỏe sau khi uống thuốc (dùng chung `expo-notifications` category, Web Push actions, màn hình nhật ký).

**Logic / hàm chính**: `WELLNESS_CATEGORY_ID = "wellness_check"` (dòng 4, không dùng `-` hoặc `:`); `WELLNESS_ANSWER_LABELS` (6-12); `WELLNESS_QUICK_ANSWERS` 3 nút `wellness_good`/`wellness_tired`/`wellness_unwell` (Android tối đa 3 nút, vào app để chọn đủ 5) (14-26); `isHealthAnswer` (30-32); `parseWellnessAction(actionIdentifier)` (34-37) → `HealthAnswer | null` (dùng trong `_layout.tsx:39` khi bấm nút nhanh).

**Trích dẫn (dòng 4, 18-37)**:
```ts
4: export const WELLNESS_CATEGORY_ID = "wellness_check";
18: export const WELLNESS_QUICK_ANSWERS: { action: string; answer: HealthAnswer; title: string }[] = [
23:   { action: "wellness_good", answer: "good", title: "Bình thường" },
24:   { action: "wellness_tired", answer: "tired", title: "Hơi mệt" },
25:   { action: "wellness_unwell", answer: "unwell", title: "Khó chịu" },
30: export function isHealthAnswer(value: unknown): value is HealthAnswer { ... }
34: export function parseWellnessAction(actionIdentifier: string | null | undefined): HealthAnswer | null {
36:   return WELLNESS_QUICK_ANSWERS.find((item) => item.action === actionIdentifier)?.answer ?? null;
```

### `mobile/src/utils/trang_thai_lieu.ts`
**Vai trò**: Nhãn/icon trạng thái liều, phân loại trạng thái, tìm liều đến giờ và cảnh báo người thân.

**Logic / hàm chính**:
- `DOSE_STATUS_LABEL`, `DOSE_STATUS_ICON` (dòng 3-19); `ACTIONABLE_STATUSES = ['pending','snoozed','overdue']`, `FINAL_STATUSES = ['confirmed','cannot_take','missed']` (21-22), `isActionable` (31-33), `isFinal` (35-37).
- `COMMON_CANNOT_TAKE_REASONS` 4 lý do phổ biến (24-29) → dùng trong `HoiLyDo.tsx`.
- `UNCONFIRMED_BY_OWNER_STATUSES` = mọi trạng thái trừ `confirmed`, `RELATIVE_ALERT_AFTER_MINUTES = 10` (39-52).
- `unconfirmedAlerts(doses, now, afterMinutes = 10)` (60-73): lọc chưa xác nhận, mốc so sánh là `hoan_den` nếu snoozed, cần `<= now - 10 phút`, sort theo `thoi_gian_du_kien`.
- `nextActionable(doses)` (75-84): liều actionable sớm nhất.
- `dueDoses(doses, now)` (92-103): actionable + đã đến mốc (`hoan_den` cho snoozed, `thoi_gian_du_kien` cho các trạng thái khác); `firstDueDose` (105-107) trả phần tử đầu → dùng trong `useNhacLieu.ts`.

**Trích dẫn (dòng 21-29, 52, 60-73, 92-107)**:
```ts
21: const ACTIONABLE_STATUSES: DoseStatus[] = ['pending', 'snoozed', 'overdue'];
24: export const COMMON_CANNOT_TAKE_REASONS = ['Quên mang thuốc', 'Đang bận, chưa uống được', 'Cảm thấy không khỏe', 'Bác sĩ yêu cầu tạm ngưng'];
52: export const RELATIVE_ALERT_AFTER_MINUTES = 10;
60: export function unconfirmedAlerts<T extends UnconfirmedFields>(doses, now = new Date(), afterMinutes = RELATIVE_ALERT_AFTER_MINUTES): T[] {
65:   const thresholdMs = now.getTime() - afterMinutes * 60_000;
69:       const reference = d.trang_thai === 'snoozed' && d.hoan_den ? d.hoan_den : d.thoi_gian_du_kien;
92: function dueDoses<T extends DueFields>(doses: T[], now: Date = new Date()): T[] {
97:       if (d.trang_thai === 'snoozed') return d.hoan_den ? new Date(d.hoan_den).getTime() <= nowMs : false;
100:      return new Date(d.thoi_gian_du_kien).getTime() <= nowMs;
105: export function firstDueDose<T extends DueFields>(doses: T[], now: Date = new Date()): T | null {
106:   return dueDoses(doses, now)[0] ?? null;
```

### `mobile/src/utils/xac_thuc_du_lieu.ts`
**Vai trò**: Validate form thêm/sửa thuốc (`MedicationFormInput`).

**Logic / hàm chính**: `isValidTime` HH:mm 0–23/0–59 (3-9), `isValidDate` yyyy-mm-dd đối chiếu UTC (11-16), `isEndAfterStart` `end >= start` (18-20), `validateMedicationForm(input)` (29-57) trả `Record<string,string>` lỗi cho `name` (1–200), `times` (≥1, đúng HH:mm, không trùng), `startDate`, `endDate`.

**Trích dẫn (dòng 3-20, 29-57)**:
```ts
29: export function validateMedicationForm(input: MedicationFormInput): Record<string, string> {
33:   if (name.length < 1 || name.length > 200) errors.name = 'Tên thuốc phải từ 1 đến 200 ký tự';
37:   if (input.times.length < 1) errors.times = 'Phải có ít nhất một giờ uống';
41:   } else if (new Set(input.times).size !== input.times.length) errors.times = 'Có giờ trùng lặp';
51:   } else if (isValidDate(input.startDate) && !isEndAfterStart(input.startDate, input.endDate))
52:     errors.endDate = 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu';
```

---

## 9. `mobile/src/components/` — 16 FILE THÀNH PHẦN TÁI SỬ DỤNG

### `mobile/src/components/index.ts`
**Vai trò**: Barrel export 15 component (tất cả trừ chính nó) để màn hình import gọn từ `"../components"`.

**Trích dẫn (dòng 1-15)**:
```ts
1: export * from './The';       2: export * from './Nut';      3: export * from './TruongNhap';
4: export * from './Muc';       5: export * from './ThongBao'; 6: export * from './Chu';
7: export * from './KhungTrangThai'; 8: export * from './ChiaDoan'; 9: export * from './HoiLyDo';
10: export * from './CanhBaoNguoiThanChuaXacNhan'; 11: export * from './BannerDenGio';
12: export * from './BangLichSu'; 13: export * from './TruongGio'; 14: export * from './TruongNgay';
15: export * from './TruongMuiGio';
```

### `mobile/src/components/Chu.tsx`
**Vai trò**: `Text` wrapper áp dụng theme + **tự động scale fontSize/lineHeight** theo `useFontScale().multiplier`.

**Logic**: `scaleTextStyle(style, m)` flatten style rồi nhân `fontSize`, `lineHeight` với `m` (dòng 11-19); props `strong`, `muted`, `as?`; base `typography.body` + `colors.text` (dòng 21-42).

**Trích dẫn (dòng 11-29)**:
```tsx
11: function scaleTextStyle(style: StyleProp<TextStyle>, m: number): StyleProp<TextStyle> {
12:   if (m === 1 || !style) return style;
13:   const flat = StyleSheet.flatten(style);
16:   if (typeof out.fontSize === 'number') out.fontSize = Math.round(out.fontSize * m);
17:   if (typeof out.lineHeight === 'number') out.lineHeight = Math.round(out.lineHeight * m);
21: export function Text({ strong, muted, style, children, ...props }: Props) {
22:   const { multiplier } = useFontScale();
25:     <RNText style={scaleTextStyle(combined as any, multiplier)} {...props}>
```

### `mobile/src/components/Nut.tsx`
**Vai trò**: `Button` với 4 biến thể `primary|secondary|ghost|danger`, 2 size `md|lg`, `loading`, `block`; tự scale chữ.

**Logic**: `renderChildren` bọc string/number bằng `<Text>` để áp màu/cỡ chữ theo biến thể (dòng 14-25); `fontSize = Math.round((typography.body.fontSize ?? 18) * multiplier)` (dòng 28-30); spinner màu trắng cho primary/danger (dòng 31); `TouchableOpacity` `disabled={disabled || loading}`, `accessibilityRole="button"` (dòng 33-43).

**Trích dẫn (dòng 6-12, 27-44)**:
```tsx
7:   variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
8:   size?: 'md' | 'lg';  9: loading?: boolean; 10: block?: boolean;
27: export function Button({ variant = 'primary', size = 'lg', loading, block, disabled, children, style, ...props }: ButtonProps) {
28:   const { multiplier } = useFontScale();
29:   const fontSize = Math.round((typography.body.fontSize ?? 18) * multiplier);
35:       style={[styles.base, styles[variant], styles[size], block && styles.block, (disabled || loading) && styles.disabled, style]}
41:       {loading ? <ActivityIndicator color={spinnerColor} /> : renderChildren(children, textStyle)}
```

### `mobile/src/components/The.tsx`
**Vai trò**: `Card` — khung nền trắng, viền `colors.border`, bo góc `radius.lg`, padding `spacing.xl`, `shadows.sm`, marginBottom `spacing.md`.

**Trích dẫn (dòng 4-22)**:
```tsx
4: export function Card({ style, children, ...props }: ViewProps) {
6:     <View style={[styles.card, style]} {...props}>
13:   card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
17:     borderRadius: radius.lg, padding: spacing.xl, marginBottom: spacing.md, ...shadows.sm },
```

### `mobile/src/components/Muc.tsx`
**Vai trò**: `Section` — `Card` có header (icon emoji + tiêu đề h3 + description) và đường kẻ ngang, bọc nội dung.

**Trích dẫn (dòng 6-32, 34-40)**:
```tsx
13: export function Section({ title, icon, description, children }: SectionProps) {
15:     <Card>
16:       <View style={styles.header}>
24:             <Text style={styles.title}>{title}</Text>
25:             {description ? <Text style={styles.description}>{description}</Text> : null}
29:       {children}
```

### `mobile/src/components/TruongNhap.tsx`
**Vai trò**: `Input` — `TextInput` theo theme, tự scale fontSize/lineHeight, màu placeholder `colors.muted`, selection `colors.primary`.

**Trích dẫn (dòng 5-25)**:
```tsx
5: export function Input(props: TextInputProps) {
6:   const { multiplier } = useFontScale();
7:   const fontSize = Math.round((typography.body.fontSize ?? 18) * multiplier);
8:   const lineHeight = Math.round((typography.body.lineHeight ?? 28) * multiplier);
11:       style={[styles.input, { fontSize, lineHeight }, props.style]}
12:       placeholderTextColor={colors.muted}
13:       selectionColor={colors.primary}
```

### `mobile/src/components/TruongGio.tsx` (309 dòng)
**Vai trò**: `TimeField` — bộ chọn giờ dạng **2 cột wheel (GIỜ / PHÚT)** trong Modal, dùng cho giờ uống thuốc; cross-platform nhờ đọc cả `contentOffset.y` (native) lẫn `target.scrollTop` (web).

**Logic / hàm chính**: `HOURS` 00–23, `MINUTES` 00–59, `WHEEL_ITEM_HEIGHT = 44`, `WHEEL_VISIBLE_ROWS = 5` (dòng 8-11); `normalizeTimeInput` chấp nhận `H:M[:S]` → `HH:mm`, clamp (21-29); `parseTime` mặc định `08:00` (31-36); `TimeWheel` (45-139): auto scroll tới `selectedIndex`, debounce `onScroll` 140ms → `commitOffset` snap về hàng giữa + gọi `onSelect`, `onMomentumScrollEnd` commit ngay, `Pressable` từng item có `accessibilityState.selected`; `TimeField` (141-258): giữ `hour/minute` state, `preview`, `openPicker`, `commit()` → `onChange(preview)`, Modal overlay với preview lớn, 2 wheel, nút Hủy / "Xác nhận giờ"; hiển thị `error`.

**Trích dẫn (dòng 8-11, 45-73, 75-97, 141-176, 199-255)**:
```tsx
8: const HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, "0"));
10: const WHEEL_ITEM_HEIGHT = 44;  11: const WHEEL_VISIBLE_ROWS = 5;
45: function TimeWheel({ label, values, selected, onSelect }: TimeWheelProps) {
52:     scrollRef.current?.scrollTo({ y: selectedIndex * WHEEL_ITEM_HEIGHT, animated: false });
75:   function handleScroll(event: any) {
76:     const rawOffset = event?.nativeEvent?.contentOffset?.y ?? event?.nativeEvent?.target?.scrollTop ?? 0;
85:     scrollTimer.current = setTimeout(() => { commitOffset(latestOffset.current); }, 140);
141: export function TimeField({ label, value, onChange, error, disabled }: {...}) {
158:   const preview = useMemo(() => pad2(hour) + ":" + pad2(minute), [hour, minute]);
173:   function commit() { onChange(preview); setOpen(false); }
199:       <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
248:                 <Button onPress={commit} style={{ flex: 1 }}>Xác nhận giờ</Button>
```

### `mobile/src/components/TruongNgay.tsx` (404 dòng)
**Vai trò**: `DateField` — bộ chọn ngày **3 cột wheel (NGÀY / THÁNG / NĂM)**, export thêm `isValidYmd` cho màn hình khác.

**Logic / hàm chính**: `WHEEL_ITEM_HEIGHT = 48`, `MONTHS` 01–12 (dòng 8-9); `isValidYmd` (19-29), `parseYmd` fallback `nowYear - 30 / 01 / 01` (31-38), `daysInMonth` (40-42), `displayYmd` `dd/mm/yyyy` (48-52); `WheelColumn` (62-159) giống `TimeWheel` + `formatValue`; `DateField` (161-340) props: `label, value, onChange, error, disabled, minYear = 1900, maxDate, containerStyle, placeholder = "Chọn ngày", clearable, defaultValue`; `monthValues` bị giới hạn theo `validMaxDate.year`, `dayValues` theo `daysInMonth` và `maxDate` (196-210); `normalizeParts`/`setParts` clamp để không vượt `maxDate` (212-230) → dùng cho ngày sinh; `commit()` trả `yyyy-mm-dd`; nút xóa khi `clearable && value`.

**Trích dẫn (dòng 19-29, 161-186, 196-230, 239-245, 300-320)**:
```tsx
19: export function isValidYmd(ymd: string): boolean { ... }
161: export function DateField({ label, value, onChange, error, disabled, minYear = 1900, maxDate,
170:   placeholder = "Chọn ngày", clearable = false, defaultValue }: {...}) {
188:   const validMaxDate = maxDate && isValidYmd(maxDate) ? parseYmd(maxDate) : null;
189:   const maxYear = validMaxDate ? validMaxDate.year : nowYear + 1;
204:   const dayValues = useMemo(() => { let lastDay = daysInMonth(year, month); ... }, [...]);
212:   function normalizeParts(nextYear, nextMonth, nextDay) { ... clamp theo maxDate }
239:   function commit() { onChange(ymd(year, month, day)); setOpen(false); }
300:               <WheelColumn label="NGÀY" values={dayValues} ... />
307:               <WheelColumn label="THÁNG" values={monthValues} formatValue={(item) => "Tháng " + item} />
314:               <WheelColumn label="NĂM" values={yearValues} ... />
```

### `mobile/src/components/TruongMuiGio.tsx`
**Vai trò**: `TimezoneField` — Modal tìm kiếm múi giờ (FlatList, tối đa 200 kết quả) theo tên tiếng Việt hoặc mã IANA.

**Logic**: `options = timezoneOptions(value)` (dòng 23); `filtered` lọc theo `tz` hoặc `formatTimezoneLabel(tz)`, `slice(0, 200)` (24-31); hiển thị nhãn + hint giải thích múi giờ dùng để tính lịch uống kể cả người thân xem hộ (dòng 42); FlatList `keyboardShouldPersistTaps="handled"`, chọn → `onChange(tz)` + đóng modal (dòng 49-67).

**Trích dẫn (dòng 10-31, 36-42, 44-68)**:
```tsx
10: export function TimezoneField({ label, value, onChange, error }: {...}) {
23:   const options = useMemo(() => timezoneOptions(value), [value]);
24:   const filtered = useMemo(() => {
26:     if (!needle) return options.slice(0, 200);
29:       return tz.toLowerCase().includes(needle) || lab.includes(needle);
30:     }).slice(0, 200);
42:       <Text style={styles.hint}>Múi giờ dùng để tính ngày/giờ nhắc uống thuốc và xem lịch (kể cả khi người thân xem hộ)...</Text>
58:                     onPress={() => { onChange(tz); setOpen(false); }}
```

### `mobile/src/components/ThongBao.tsx`
**Vai trò**: `Notice` — hộp thông báo inline 4 tông `success | error | info | warning`, icon mặc định `ℹ️` (có thể tắt bằng `icon={false}`).

**Trích dẫn (dòng 5-32)**:
```tsx
11: export function Notice({ tone = 'info', icon, children }: NoticeProps) {
12:   const toneStyles = {
13:     success: { borderColor: '#C9E4D2', backgroundColor: colors.successSoft, textColor: '#315B43' },
14:     error:   { borderColor: '#F0CECE', backgroundColor: colors.dangerSoft, textColor: '#8F3838' },
22:       {icon !== false ? <Text style={styles.icon}>{icon === undefined ? 'ℹ️' : icon}</Text> : null}
```

### `mobile/src/components/KhungTrangThai.tsx`
**Vai trò**: `StateView` — hiển thị 3 trạng thái `loading | error | empty` (có `message`, `hint`, `emptyIcon`, `onRetry`).

**Logic**: `loading` → `ActivityIndicator` + "Đang tải dữ liệu" (dòng 21-31); `error` → vòng tròn `!` + `message`/`hint` + nút "Thử tải lại" nếu có `onRetry` (dòng 33-49); `empty` → icon `🌿` mặc định + message (dòng 51-61).

**Trích dẫn (dòng 6-64)**:
```tsx
6: interface StateViewProps { state: 'loading' | 'error' | 'empty'; message?: string; hint?: string; emptyIcon?: string; onRetry?: () => void; }
21:   if (state === 'loading') { ... <ActivityIndicator size="large" color={colors.primary} /> ... }
33:   if (state === 'error') { ... {onRetry ? (<Button onPress={onRetry} ...>Thử tải lại</Button>) : null} }
51:   if (state === 'empty') { ... <Text style={styles.title}>{message || 'Chưa có dữ liệu'}</Text> }
```

### `mobile/src/components/ChiaDoan.tsx`
**Vai trò**: `Segmented` — thanh chọn phân đoạn (label + danh sách `{ value, label }`, item selected có viền `colors.primary`).

**Trích dẫn (dòng 5-38)**:
```tsx
17: export function Segmented({ label, value, onChange, options }: SegmentedProps) {
22:         {options.map((opt) => {
23:           const selected = opt.value === value;
28:               onPress={() => onChange(opt.value)}
31:               <Text style={[styles.itemText, selected && styles.itemTextSelected]}>{opt.label}</Text>
```

### `mobile/src/components/HoiLyDo.tsx`
**Vai trò**: `ReasonDialog` — Modal chọn lý do "không thể uống thuốc" (4 lý do từ `COMMON_CANNOT_TAKE_REASONS` + "Lý do khác" nhập tự do tối đa 500 ký tự).

**Logic**: state `selected` mặc định lý do đầu, `custom`, `useCustom`; `reason = (useCustom ? custom : selected).trim()` (dòng 23-26); `if (!visible) return null` (28); `Modal` transparent, `onRequestClose` bị vô hiệu khi `loading` (31); danh sách radio (36-81); nút Hủy / "Xác nhận" (bị disable nếu `!reason || loading`) gọi `onConfirm(reason)` (dòng 85-92).

**Trích dẫn (dòng 8-31, 67-92)**:
```tsx
8: export function ReasonDialog({ title, visible, loading, error, onConfirm, onCancel }: {...}) {
23:   const [selected, setSelected] = useState<string>(COMMON_CANNOT_TAKE_REASONS[0]);
26:   const reason = (useCustom ? custom : selected).trim();
31:     <Modal visible transparent animationType="fade" onRequestClose={loading ? undefined : onCancel}>
37:             {COMMON_CANNOT_TAKE_REASONS.map((item) => { ... })}
70:                 <TextInput ... maxLength={500} />
89:             <Button variant="danger" onPress={() => onConfirm(reason)} disabled={!reason || loading} loading={loading}>
```

### `mobile/src/components/CanhBaoNguoiThanChuaXacNhan.tsx`
**Vai trò**: `RelativeUnconfirmedAlert` — cảnh báo hiển thị trên màn hình người thân khi chủ tài khoản quá 10 phút chưa xác nhận liều.

**Logic**: `if (date !== today) return null` (dòng 17); `unconfirmedAlerts(doses)` (18); tính số lượng + nhãn `hôm nay` (21-22); `accessibilityRole="alert"`; liệt kê tối đa 4 liều kèm ảnh thumbnail, icon/label trạng thái, giờ `formatTime`, và `ly_do_khong_uong` nếu `cannot_take`; nếu >4 hiện "…và N lần khác" (dòng 24-45).

**Trích dẫn (dòng 16-45)**:
```tsx
16: export function RelativeUnconfirmedAlert({ ownerName, timeZone, doses, date, today }: Props) {
17:   if (date !== today) return null;
18:   const items = unconfirmedAlerts(doses);
21:   const noun = items.length === 1 ? '1 lần uống thuốc' : `${items.length} lần uống thuốc`;
25:     <View style={styles.wrap} accessibilityRole="alert">
33:         {items.slice(0, 4).map((dose) => (
37:               {DOSE_STATUS_ICON[dose.trang_thai]} {dose.ten_thuoc ?? 'Thuốc'} — {formatTime(dose.thoi_gian_du_kien, timeZone)} · {DOSE_STATUS_LABEL[dose.trang_thai]}
42:         {items.length > 4 ? <Text style={styles.more}>…và {items.length - 4} lần khác</Text> : null}
```

### `mobile/src/components/BannerDenGio.tsx`
**Vai trò**: `DueBanner` — banner "⏰ Đến giờ uống thuốc" trên tabs, kết hợp **TTS (`expo-speech`)**, thông báo nổi tức thì, xác nhận nhanh và hẹn hỏi thăm sức khỏe.

**Logic / hàm chính**:
- `speakDueReminder(message)` (dòng 15-31): `Speech.stop()`, tìm giọng tiếng Việt qua `getAvailableVoicesAsync()`, `Speech.speak(message, { language: 'vi-VN', voice, rate: 0.95, pitch: 1.0 })`; nuốt lỗi.
- `DueBanner({ enabled = true })`: lấy `timezone` từ `useAuth()`, `{ due, dismiss, reload } = useDueReminder(enabled)` (dòng 33-35).
- `useEffect` theo `due?.id` (dòng 40-48): chống lặp bằng `announcedRef`, đọc to "Đến giờ uống thuốc, <tên thuốc>. Vui lòng kiểm tra và xác nhận." + gọi `notifyDoseNowLocal(due)`.
- `confirm()` (dòng 52-66): `confirmDose(due.id, newClientRequestId())` → `scheduleLocalWellnessCheck(due)` → `dismiss(due.id)` → `reload()`; lỗi hiển thị inline.
- 3 nút: "Đã uống", "Chi tiết" (`router.push('/lan_uong/<id>?returnTo=%2F(tabs)')`), "Để sau" (`dismiss`) (dòng 79-95).

**Trích dẫn (dòng 15-31, 33-48, 52-66, 79-95)**:
```tsx
15: async function speakDueReminder(message: string) {
17:     Speech.stop();
27:     Speech.speak(message, { language: 'vi-VN', voice, rate: 0.95, pitch: 1.0 } as any);
33: export function DueBanner({ enabled = true }: { enabled?: boolean }) {
35:   const { due, dismiss, reload } = useDueReminder(enabled);
40:   useEffect(() => {
42:     if (announcedRef.current === due.id) return;
45:     void speakDueReminder(`Đến giờ uống thuốc${name}. Vui lòng kiểm tra và xác nhận.`);
47:     void notifyDoseNowLocal(due);
57:       await confirmDose(due.id, newClientRequestId());
58:       void scheduleLocalWellnessCheck(due).catch(() => {});
87:       onPress={() => router.push(`/lan_uong/${due.id}?returnTo=${encodeURIComponent('/(tabs)')}` as any)}
```

### `mobile/src/components/BangLichSu.tsx` (257 dòng)
**Vai trò**: `HistoryPanel` — bảng lịch sử uống thuốc có bộ lọc khoảng ngày/thuốc và phân trang; dùng chung ở tab Thuốc và route riêng, hỗ trợ xem hộ người thân (`ownerId`).

**Logic / hàm chính**:
- `PAGE_SIZE = 20`, preset 7/30/90 ngày (dòng 15-20); props `{ refreshKey = 0, ownerId? }` (dòng 22-30); state `from` (mặc định `today - 6`), `to` (today), `medicationId`, `page`, `meds`, `items`, `total`, `loading`, `error` (31-40).
- Load danh sách thuốc: `Promise.all([listMedications("active", ownerId), listMedications("discontinued", ownerId)])` (dòng 42-46).
- `load()` (dòng 48-67): `getHistory({ from, to, medicationId: medicationId || undefined, ownerId, page, pageSize: 20 })`; gọi lại khi `load`, `refreshKey` đổi (dòng 69-72).
- `applyPreset(days)`, `adjustRange(which, delta)`, `activePreset`, `totalPages` (dòng 74-89).
- UI: `Section "Bộ lọc"` chip 7/30/90 ngày, ô từ/đến ngày ±1 ngày, chip thuốc ngang; `StateView loading/error/empty`; `Card` tổng số + `"trang p/totalPages"`; danh sách `HistoryCard`; nút "← Trước" / "Sau →" (dòng 91-198).
- `HistoryCard` (dòng 200-219): tên thuốc, badge icon+nhãn trạng thái + "(muộn)" nếu `xac_nhan_tre`, giờ dự kiến/giờ gửi nhắc/giờ xác nhận/lý do/ghi chú bỏ lỡ theo `timezone`.

**Trích dẫn (dòng 15-20, 30-46, 48-72, 177-193, 200-219)**:
```tsx
15: const PAGE_SIZE = 20;
16: const RANGE_PRESETS = [{ label: "7 ngày", days: 7 }, { label: "30 ngày", days: 30 }, { label: "90 ngày", days: 90 }];
30: export function HistoryPanel({ refreshKey = 0, ownerId }: HistoryPanelProps) {
32:   const [from, setFrom] = useState(() => shiftYmd(todayYmd(timezone), -6));
43:     Promise.all([listMedications("active", ownerId), listMedications("discontinued", ownerId)])
52:       const res = await getHistory({ from, to, medicationId: medicationId || undefined, ownerId, page, pageSize: PAGE_SIZE });
70:     // eslint-disable-next-line react-hooks/set-state-in-effect
72:   }, [load, refreshKey]);
182:             <Button variant="secondary" disabled={page <= 1} onPress={() => setPage((p) => Math.max(1, p - 1))}>
200: function HistoryCard({ item, timeZone }: { item: HistoryItem; timeZone: string }) {
207:         <Text style={styles.badgeText}>{label}{item.xac_nhan_tre ? " (muộn)" : ""}</Text>
```

---

## 10. TỔNG HỢP CÁC LUỒNG CHÍNH (LIÊN KẾT GIỮA CÁC FILE)

### 10.1 Cách gọi API (base URL, headers, token)
1. `src/config/index.ts:85-90` tính `API_BASE` (env `EXPO_PUBLIC_API_BASE_URL` > `app.json.extra.API_BASE_URL` > dev web `http://host:3000/api/v1` > dev LAN IP `http://<ip>:3000/api/v1` > production `https://medreminder-api-demo.onrender.com/api/v1` > Android emulator `10.0.2.2:3000` / localhost).
2. `src/services/api.ts:17-21` tạo axios `baseURL: API_BASE`, `timeout: 15000`, `Content-Type: application/json`.
3. `src/services/api.ts:23-34` interceptor gọi `getIdToken()` (`services/firebase.ts:215-218` → `auth.currentUser.getIdToken()`) và gắn `Authorization: Bearer <token>`.
4. `src/services/diem_cuoi.ts` gọi `apiFetch<T>(path, ...)` (`api.ts:36-61`), bóc `json.data`, ném `ApiError` (status/code/message) nếu `success === false`, lỗi mạng → `ApiError(0, "NETWORK_ERROR")`.
5. Ngoại lệ: `uploadMedicationImage` (`diem_cuoi.ts:207-239`) dùng `fetch` trực tiếp tới `${API_BASE}/uploads/medication-image` với header `Authorization: Bearer <token>` (không set `Content-Type`, để browser/RN tự tạo boundary multipart).

### 10.2 Luồng đăng ký / đăng nhập / xác minh email / tài khoản khách
- **UI**: `src/app/chao_mung.tsx:168-292` (`login`, `loginWithGoogle`, `register`, `startGuest`, `sendPasswordReset`; validate SĐT/email/mật khẩu/ngày sinh); `src/app/lien_ket_tai_khoan.tsx:43` (`linkGuestAccount`).
- **Provider**: `src/store/xac_thuc.tsx` là trung tâm:
  - `register` (127-153): `firebaseSignUp` → `requestVerificationEmail()` → `syncProfile(extra)` → `registerDevicePushToken()`.
  - `login` (81-94): `firebaseSignIn` → `loadProfile()` → push.
  - `loginWithGoogle` (96-125): web popup / liên kết nếu khách; native chặn với `auth/google-native-unavailable`.
  - `startGuest` (155-180): `signInAnonymously` + `syncProfile({})`; thất bại → `signOut`.
  - `linkGuestAccount` (182-215): `linkWithCredential` giữ nguyên UID → `requestVerificationEmail()` → `syncProfile`.
  - `loadProfile` (32-53): `GET /users/me`; `401/404` → `POST /users/me/sync`.
  - **Xác minh email**: `POST /users/me/send-verification-email` (`diem_cuoi.ts:78-83`) do backend gửi (Nodemailer + HTML template). `resendVerification` (235-244) gọi lại; `reloadUser` (246-263) → `reloadCurrentUser()` (`firebase.ts:167-177`) cập nhật `emailVerified` → re-render. Banner ở `src/app/(tabs)/_layout.tsx:11-64` chỉ hiện nếu `!user.emailVerified && !isInternalMedEmail(user.email)` (tài khoản SĐT `@med.local` không xác minh email).
  - **Persistence**: `firebase.ts:31-54` dùng `initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })` trên native; web `getAuth` (IndexedDB của Firebase).
  - **Lỗi**: mọi action đi qua `firebaseAuthMessage()` (`utils/loi_firebase.ts:1-39`).

### 10.3 Lưu trữ cục bộ
| Nơi | Key | Mục đích |
|---|---|---|
| `firebase.ts:44-46` | AsyncStorage (do Firebase Auth quản lý) | Giữ phiên native qua lần mở app, kể cả tài khoản khách |
| `utils/co_chu.ts:5,12,21` | AsyncStorage `'fontScale'` | Cỡ chữ `sm|md|lg` |
| `hooks/useCanhBaoNguoiThan.ts:9,43,48,60` | AsyncStorage `'@medreminder/relative-alert-seen:<uid>'` | Mốc `gui_luc` mới nhất đã xử lý, tránh bắn lại cảnh báo cũ |
| `webPush.web.ts:25,108,290,342` | `localStorage` `'medreminder.webPushToken'` | FCM Web Push token để hiển thị/hủy |

### 10.4 Thông báo cục bộ / FCM / Web Push — luồng gọi
- **Khởi động**: `src/app/_layout.tsx:75-97` (`NotificationListeners`, native) → `configureNotifications()` (`thong_bao.ts:33-76`) + đăng ký `getLastNotificationResponseAsync()` & `addNotificationResponseReceivedListener` → `navigateFromNotification` (13-73): wellness → `/nhat_ky_suc_khoe?logId=&answer=`, doseId/url → `/lan_uong/:id`, fallback `/(tabs)`. `AuthProvider` (`xac_thuc.tsx:55-79`) → `registerDevicePushToken()` + re-register khi `AppState active`.
- **Expo Go (local)**: `useNhacLieu.ts:23-52` (poll 60s `/doses/today`) → `scheduleDoseReminders()` (`nhac_cuc_bo.ts:96-147`); `BannerDenGio.tsx:40-48` → TTS + `notifyDoseNowLocal`; `BannerDenGio.tsx:57-58` → `confirmDose` + `scheduleLocalWellnessCheck` (10 phút); `useCanhBaoNguoiThan.ts:19-83` (poll 45s `/family/alerts` + AsyncStorage) → `notifyRelativeAlertLocal`; `cai_dat.tsx:132-188` → `ensureLocalNotificationPermission()` / `scheduleLocalTestNotification(3)`.
- **Native EAS build (push từ xa)**: `enablePushNotifications({ requestPermission: true })` (`thong_bao.ts:193-206`, gọi từ `cai_dat.tsx:146,196,210` và `src/app/(tabs)/index.tsx:215`) → `getPushTokenAsync()` → `getExpoPushTokenAsync({ projectId })` (fallback Android `getDevicePushTokenAsync()`) → `registerDevice({ fcm_token, nen_tang })`.
- **Web/PWA**: `enablePushNotifications` → `webPush.web.ts:185-314` → `Notification.requestPermission()` (trong user gesture) → `registerServiceWorker('/sw.js')` → `getToken(instance, { vapidKey, serviceWorkerRegistration })` → `registerDevice({ fcm_token, nen_tang: 'web', trinh_duyet })` → `localStorage` → `onMessage` → `showForegroundNotification` + beep. `public/sw.js:52-131` nhận `push`, hiện notification kèm actions (`confirm|snooze|cannot` hoặc 3 wellness), `notificationclick` điều hướng hoặc gắn `?answer=`, `message close-notifications` đóng banner khi đăng xuất (`disableWebPush` gọi trước `firebaseSignOut` trong `xac_thuc.tsx:217-233`).

### 10.5 Các phát hiện đáng lưu ý (không sửa)
1. `nhac_cuc_bo.ts:110,127`: `wanted.set(..., { dose, when })` thiếu `sigWhen` → `lastSignature` luôn chứa `undefined`, không tối ưu được việc hủy/đặt lại lịch (vẫn đúng nhờ `scheduleAt` hủy trước).
2. `nhac_cuc_bo.ts:189-225`: comment và một số chuỗi tiếng Việt bị mojibake (`H?n th?ng b?o...`), trộn lẫn với chuỗi escape Unicode đúng.
3. `app.json:61-74` nhúng public Firebase config & VAPID key trực tiếp trong `extra` (đúng thiết kế Firebase web, nhưng `API_BASE_URL` chỉ có trong `.env.example`, không có trong `extra`).
4. `webPush.web.ts:290` lưu token vào `localStorage` nhưng không gắn với `uid`; `disableWebPush` gọi `unregisterDevice` trước khi đăng xuất để còn Bearer token (`xac_thuc.tsx:220-224`).
5. `thong_bao.ts:121-122` `ALLOW_EMULATOR_PUSH: "true"` đang bật trong `app.json:62` → cho phép lấy push token trên giả lập để test LAN.

---

# PHẦN IV — PHÂN TÍCH TỪNG FILE / MOBILE MÀN HÌNH

# Báo cáo phân tích kỹ chi tiết toàn bộ 22 màn hình `mobile/src/app/**/*.tsx`

> Phạm vi: chỉ đọc và phân tích, **không chỉnh sửa bất kỳ file nào**. Số dòng được đối chiếu trực tiếp từ mã nguồn; ranh giới logic/UI được ghi rõ để phân biệt phần `StyleSheet.create` và component phụ.

---

## 0. Bản đồ tổng thể & lớp gọi API dùng chung

| # | File | Route Expo Router | Số dòng | Ranh giới `StyleSheet` / component phụ |
|---|------|-------------------|--------:|----------------------------------------|
| 1 | `_layout.tsx` | Root layout (bọc tất cả) | 110 | Không có StyleSheet |
| 2 | `index.tsx` | `/` | 31 | `:24` |
| 3 | `chao_mung.tsx` | `/chao_mung` | 1176 | `:784` (component phụ `:117-166`) |
| 4 | `huong_dan.tsx` | `/huong_dan` | 231 | `:184` (component phụ `:68-73`) |
| 5 | `cai_dat.tsx` | `/cai_dat` | 719 | `:610` (`PasswordField:677-719`) |
| 6 | `them_thuoc.tsx` | `/them_thuoc` | 278 | `:238` |
| 7 | `nguoi_than.tsx` | `/nguoi_than` | 652 | `:608` (phụ `:382-606`) |
| 8 | `lien_ket_tai_khoan.tsx` | `/lien_ket_tai_khoan` | 308 | `:219` |
| 9 | `nhat_ky_suc_khoe.tsx` | `/nhat_ky_suc_khoe` | 363 | `:308` (`HealthLogCard:205-306`) |
| 10 | `thong_tin_ca_nhan.tsx` | `/thong_tin_ca_nhan` | 157 | `:135` |
| 11 | `thong_tin_suc_khoe.tsx` | `/thong_tin_suc_khoe` | 447 | `:376` (phụ `:26-150`) |
| 12 | `(tabs)/_layout.tsx` | `/(tabs)` layout | 186 | `:169` (`EmailVerificationBanner:11-64`) |
| 13 | `(tabs)/index.tsx` | `/(tabs)` → Trang chủ | 1087 | `:598` (phụ `:43-171`) |
| 14 | `(tabs)/lich_uong.tsx` | `/(tabs)/lich_uong` | 682 | `:590` (phụ `:46-65`) |
| 15 | `(tabs)/thuoc.tsx` | `/(tabs)/thuoc` | 343 | `:287` |
| 16 | `(tabs)/thong_bao.tsx` | `/(tabs)/thong_bao` | 284 | `:230` |
| 17 | `(tabs)/van_hanh.tsx` | `/(tabs)/van_hanh` | 1 | Re-export `../quan_tri` |
| 18 | `(tabs)/ho_so.tsx` | `/(tabs)/ho_so` | 318 | `:241` (`MenuRow:27-44`) |
| 19 | `lan_uong/[id].tsx` | `/lan_uong/:id` | 313 | `:260` |
| 20 | `thuoc/[id].tsx` | `/thuoc/:id` | 433 | `:398` |
| 21 | `quan_tri/_layout.tsx` | `/quan_tri` layout | 5 | Không có StyleSheet |
| 22 | `quan_tri/index.tsx` | `/quan_tri` | 1132 | `:990` (phụ `:792-985`) |

### Lớp vận chuyển chung (để đối chiếu endpoint ở các mục dưới)

- `mobile/src/services/api.ts:17-34`: Axios `baseURL: API_BASE`, `timeout: 15000`, interceptor gắn `Authorization: Bearer <getIdToken()>`; `:36-60` `apiFetch` bóc tách `{ success, data, error }`, ném `ApiError(status, code, message)`; lỗi mạng → `"Không kết nối được máy chủ (${API_BASE})..."`.
- `mobile/src/services/diem_cuoi.ts`: ánh xạ trực tiếp hàm service → endpoint REST (bảng chi tiết theo từng màn hình bên dưới).
- `mobile/src/store/xac_thuc.tsx`: `AuthProvider` (`getProfile()`/`syncProfile()` tại `:32-53`, `onAuthChange` tại `:55-71`, `login` `:81`, `loginWithGoogle` `:96`, `register` `:127`, `startGuest` `:155`, `linkGuestAccount` `:182`, `logout` `:217`, `resendVerification` `:235`, `reloadUser` `:246`); `useAuth` re-export qua `mobile/src/hooks/useXacThuc.ts:1`.
- `mobile/src/services/thong_bao.ts:33-76` `configureNotifications` (Android channel + category hỏi thăm sức khỏe); `enablePushNotifications` → `registerDevice` → `POST /users/devices/register` (`diem_cuoi.ts:181`); web dùng `registerWebPush`.
- `mobile/src/services/nhac_cuc_bo.ts`: thông báo cục bộ khi chạy Expo Go (`isLocalReminderMode():24-28`), `scheduleDoseReminders:96`, `scheduleLocalTestNotification:150`, `scheduleLocalWellnessCheck`, `notifyRelativeAlertLocal`, `notifyDoseNowLocal`.
- `mobile/src/hooks/useXemChuSoHuu.ts:14-50`: đọc `ownerId` từ query, gọi `listFamilyConnections()` (`:29` → `GET /family/connections`) để lấy `ownerName`/`ownerTimezone`, cờ `isViewingOther`.
- `mobile/src/hooks/useCanhBaoNguoiThan.ts:19-80`: Expo Go poll `getFamilyAlerts()` mỗi `45_000` ms (`:8`, `:36`), lưu mốc đã thấy bằng AsyncStorage `@medreminder/relative-alert-seen:<uid>`, bắn `notifyRelativeAlertLocal`.

---

## 1. `mobile/src/app/_layout.tsx` — Root layout & điều phối deep-link thông báo

**Route / mục đích:** Layout gốc bao toàn app: `SafeAreaProvider` → `FontScaleProvider` → `AuthProvider` → `NotificationListeners` → `Slot`. Chịu trách nhiệm cấu hình kênh thông báo và điều hướng khi người dùng chạm vào notification (kể cả khi app bị kill).

**State / hook / store:**
- `handledResponses = new Set<string>()` (`:11`) chống xử lý trùng giữa `getLastNotificationResponseAsync()` và listener.
- `useEffect` trong `NotificationListeners` (`:76-95`): bỏ qua `Platform.OS === "web"` (`:78`), gọi `configureNotifications()` (`:80`), lấy last response (`:83-87`), đăng ký `addNotificationResponseReceivedListener` (`:89-91`), dọn listener lúc unmount (`:92-94`).
- Context: `AuthProvider` (`../store/xac_thuc`) và `FontScaleProvider` (`../store/co_chu`) tại `:102-106`.

**Hàm xử lý:**
- `navigateFromNotification(response)` `:13-73` — người dùng chạm thông báo.
  - `:18-23` tạo `responseKey = identifier:actionIdentifier`, nếu đã xử lý thì `return`, thêm vào Set và gọi `Notifications.clearLastNotificationResponse()`.
  - `run(path)` `:25-36`: `setTimeout(..., 300)` rồi `router.push(path)`, fallback `router.navigate(path)` nếu push lỗi — tránh router chưa sẵn sàng lúc mở từ nền/killed.
  - Nhánh 1 `:38-50`: `kind === "wellness_check"` hoặc `parseWellnessAction(response.actionIdentifier)` trả về đáp án nhanh (`good|tired|dizzy|unwell|other`) → `/nhat_ky_suc_khoe?logId=...&answer=...`.
  - Nhánh 2 `:52-56`: `data.url` bắt đầu `/nhat_ky_suc_khoe` hoặc `/health-journal` → đổi `/health-journal` thành `/nhat_ky_suc_khoe` rồi mở.
  - Nhánh 3 `:58-64`: `doseId = data.doseId || data.dose_id || data.id` → `/lan_uong/${doseId}?action=...` (nếu có `data.action || data.click_action`).
  - Nhánh 4 `:65-71`: regex `data.url.match(/\/(?:dose|lan_uong)\/([^/?#]+)/)` → `/lan_uong/${m[1]}`.
  - Fallback `:72`: `run("/(tabs)")`.

**API gọi:** Không gọi REST trực tiếp. Gián tiếp: `configureNotifications()` (`services/thong_bao.ts:33`) thiết lập `default`, `med-reminders`, `med-wellness-v2` (Android) và category `WELLNESS_CATEGORY_ID`; `AuthProvider` khi mount gọi `GET /users/me` hoặc `POST /users/me/sync` (`store/xac_thuc.tsx:36,40`).

**Luồng tương tác & thông báo:** Không có UI/alert. Mọi lỗi điều hướng đều bị nuốt bằng `try/catch {}` (`:30-34`, `:21-23`) để không làm sập app; không có validate form.

**Trích dẫn:**
```tsx
// _layout.tsx:40-50
if (kind === "wellness_check" || wellnessAnswer) {
  const healthLogId = data.healthLogId || data.health_log_id;
  const params: string[] = [];
  if (typeof healthLogId === "string" && healthLogId) params.push(`logId=${encodeURIComponent(healthLogId)}`);
  if (wellnessAnswer) params.push(`answer=${wellnessAnswer}`);
  const path = `/nhat_ky_suc_khoe${params.length > 0 ? `?${params.join("&")}` : ""}`;
  run(path);
  return;
}
```

---

## 2. `mobile/src/app/index.tsx` — Cổng khởi động / phân luồng đăng nhập

**Route / mục đích:** `/` — màn hình chuyển hướng tức thời dựa trên trạng thái xác thực.

**State / hook / store:** `const { initializing, user } = useAuth();` (`:7`) — lấy từ `AuthProvider`; không có local state, không có hàm xử lý tương tác nào.

**Hàm xử lý:** Không có `onPress`/`submit`; chỉ render điều kiện.

**API gọi:** Gián tiếp qua `useAuth()` → `onAuthChange` (`store/xac_thuc.tsx:56`) → `getProfile()` `GET /users/me` (`diem_cuoi.ts:53`), nếu `401/404` thì `syncProfile()` `POST /users/me/sync` (`:64`).

**Luồng tương tác từng bước:**
1. `initializing === true` (`:9-15`): hiển thị `ActivityIndicator size="large"` màu `colors.primary` trên nền `colors.bg`.
2. `!user` (`:17-19`): `<Redirect href="/chao_mung" />`.
3. Đã có `user` (`:21`): `<Redirect href="/(tabs)" />`.
- Không có validate hay thông báo lỗi riêng; mọi lỗi tải profile được nuốt trong `loadProfile()` (`store/xac_thuc.tsx:37-45`).

**Trích dẫn:**
```tsx
// index.tsx:9-21
if (initializing) { return (<View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View>); }
if (!user) { return <Redirect href="/chao_mung" />; }
return <Redirect href="/(tabs)" />;
```

---

## 3. `mobile/src/app/chao_mung.tsx` — Màn chào mừng, đăng nhập / đăng ký / khách / Google

**Route / mục đích:** `/chao_mung` — landing page giới thiệu app (dành cho ông bà & con cháu, tính năng, 3 bước, thông tin liên hệ) + Modal xác thực đầy đủ. Component phụ `SectionHeading` (`:117-139`), `PrimaryButton` (`:141-166`); `StyleSheet` từ `:784`.

**State / hook / store:**
- `useAuth()` (`:169`): `login`, `loginWithGoogle`, `register`, `startGuest`, `sendPasswordReset`.
- `useWindowDimensions()` → `isWide = width >= 960`, `isWideWeb = isWide && Platform.OS === 'web'` (`:170-172`).
- Local state (`:173-184`): `audience: 'elder'|'family'`, `authMode: 'login'|'register'|null`, `identifier`, `password`, `displayName`, `phone`, `address`, `dateOfBirth`, `loading`, `googleLoading`, `guestLoading`, `error`.
- Hằng cấu hình nội dung: `AUDIENCES` (`:38-94`), `HIGHLIGHTS` (`:96-101`), `STEPS` (`:103-107`), `CONTACT` (`:110-116`).

**Hàm xử lý (kèm dòng):**
| Hàm | Dòng | Hành động |
|---|---|---|
| `handleGoogleLogin` | `:186-197` | gọi `loginWithGoogle()` → `router.replace('/(tabs)')`; lỗi → `setError(e?.message \|\| 'Đăng nhập Google thất bại')` |
| `handleGuest` | `:199-210` | `startGuest()` → `router.replace('/(tabs)')`; lỗi → `Alert.alert('Chưa mở được tài khoản khách', ...)` |
| `resetForm` | `:212-215` | xóa `error`, `password` |
| `openAuth(mode)` | `:217-220` | `resetForm()` + mở Modal `'login'`/`'register'` |
| `handleForgotPassword` | `:222-234` | nếu `identifier` rỗng → Alert `'Cần thông tin'`; ngược lại `sendPasswordReset(id)` → Alert `'Đã gửi'` / `'Không thể gửi'` |
| `validate()` | `:236-265` | kiểm tra định danh, mật khẩu và (nếu đăng ký) họ tên, ngày sinh, SĐT, địa chỉ |
| `handleSubmit` | `:267-292` | `validate()` → `login(...)` hoặc `register(...)` → `router.replace('/(tabs)')` |
| Các `onPress` UI | `:326`, `:345-367`, `:474-496`, `:585-604`, `:648-666`, `:670-689`, `:750-774` | mở login, tạo tài khoản, dùng khách, đổi tab đối tượng, `Linking.openURL(mailto:)/tel:`, đóng/chuyển tab Modal, Google, Quên mật khẩu, submit |

**API gọi (gián tiếp qua `useAuth` → `store/xac_thuc.tsx` / `services/firebase.ts`):**
| Dòng gọi | Hàm | Đích / endpoint |
|---|---|---|
| `:190` | `loginWithGoogle()` | `firebaseSignInWithGoogle()` (`firebase.ts:125`); `loadProfile` → `GET /users/me` (`diem_cuoi.ts:53`), `syncProfile` → `POST /users/me/sync` (`:64`), `registerDevicePushToken()` → `POST /users/devices/register` (`:181`) |
| `:203` | `startGuest()` | `firebaseSignInAsGuest()` (`firebase.ts:94`) + `syncProfile({})` → `POST /users/me/sync` (`store/xac_thuc.tsx:160`) |
| `:229` | `sendPasswordReset(id)` | `firebaseSendPasswordReset` (`firebase.ts:157`, gửi mail qua Firebase Auth — không phải REST backend) |
| `:277` | `login(identifier, password)` | `firebaseSignIn` (`firebase.ts:80`) + `getProfile()` `GET /users/me` + `POST /users/devices/register` |
| `:279-284` | `register(...)` | `firebaseSignUp` (`firebase.ts:84`) + `POST /users/me/send-verification-email` (`diem_cuoi.ts:79`, `store/xac_thuc.tsx:137`) + `POST /users/me/sync` (`:64`, `store/xac_thuc.tsx:142`) |

**Validate & luồng tương tác chi tiết (`validate():236-265`):**
1. `identifier.trim()` rỗng → `'Vui lòng nhập email hoặc số điện thoại'`.
2. Nếu `looksLikePhone(value)` → phải `isValidPhone` (10 chữ số, VD `0912345678`); ngược lại phải khớp `/^\S+@\S+\.\S+$/` → `'Email không hợp lệ'`.
3. `password.length < 6` → `'Mật khẩu phải có ít nhất 6 ký tự'`.
4. Chỉ khi `authMode === 'register'`:
   - `!displayName.trim()` → `'Vui lòng nhập họ tên'`;
   - `!dob` → `'Vui lòng chọn ngày sinh'`; `!isValidYmd(dob)` → `'Ngày sinh không hợp lệ. Vui lòng chọn lại'`; `dob > todayY` → `'Ngày sinh không được lớn hơn ngày hiện tại'`; `age = today.getFullYear() - y` ngoài `[0,120]` → `'Ngày sinh không hợp lệ'`;
   - `phone.trim() && !isValidPhone(phone)` → `'Số điện thoại không hợp lệ...'`;
   - `address.trim() && !isValidAddress(address)` → `'Địa chỉ tối đa 200 ký tự'`.
5. `handleSubmit`: lỗi validate → `setError` và dừng; thành công → `router.replace('/(tabs)')`; lỗi server → hiển thị `e?.message` trong hộp đỏ `styles.authErrorBox` (`:757-762`) hoặc fallback `'Đăng nhập thất bại'`/`'Đăng ký thất bại'`.

**Trích dẫn:**
```tsx
// chao_mung.tsx:236-244
function validate(): string | null {
  const value = identifier.trim();
  if (!value) return 'Vui lòng nhập email hoặc số điện thoại';
  if (looksLikePhone(value)) {
    if (!isValidPhone(value)) return 'Số điện thoại không hợp lệ (10 chữ số, ví dụ 0912345678)';
  } else if (!/^\S+@\S+\.\S+$/.test(value)) return 'Email không hợp lệ';
  if (password.length < 6) return 'Mật khẩu phải có ít nhất 6 ký tự';
```
```tsx
// chao_mung.tsx:276-288
if (authMode === 'login') { await login(identifier.trim(), password); }
else { await register(identifier.trim(), password, { ho_ten: displayName.trim(), so_dien_thoai: phone.trim() || undefined, dia_chi: address.trim() || undefined, ngay_sinh: dateOfBirth.trim().slice(0, 10) }); }
router.replace('/(tabs)');
```

---

## 4. `mobile/src/app/huong_dan.tsx` — Hướng dẫn sử dụng (tĩnh)

**Route / mục đích:** `/huong_dan` — trang hướng dẫn tĩnh: 3 lợi ích (`BENEFITS:8-24`), 6 công năng (`FEATURES:26-33`), 6 bước (`STEPS:35-66`), mẹo nhỏ (`:170-178`). Component phụ `FeatureIcon` `:68-73`; `StyleSheet` `:184`.

**State / hook / store:** **Không có state, hook hay store nào** (chỉ import `router`, `Text`, `colors`).

**Hàm xử lý:** Duy nhất nút quay lại `:80`: `onPress={() => router.back()}` (`accessibilityLabel="Quay lại"`). Các mục còn lại chỉ hiển thị, không tương tác.

**API gọi:** **Không gọi API nào.**

**Luồng tương tác, validate & thông báo:** Người dùng vào từ `/ (tabs)/ho_so` (menu "Hướng dẫn sử dụng") → cuộn `ScrollView` đọc nội dung → bấm mũi tên quay lại `router.back()`. Không có validate, không có alert/thông báo lỗi hay thành công.

**Trích dẫn:**
```tsx
// huong_dan.tsx:80
<TouchableOpacity onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Quay lại">
```

---

## 5. `mobile/src/app/cai_dat.tsx` — Cài đặt: bảo mật, cỡ chữ, nhắc lại, push, người thân, chẩn đoán

**Route / mục đích:** `/cai_dat` — trung tâm cài đặt cá nhân hoá 10 khu vực: xác minh email, bảo mật/đổi mật khẩu hoặc liên kết tài khoản khách, cỡ chữ, cài đặt nhắc lại, âm thanh, thông báo đẩy + gửi thử + token, chẩn đoán `API_BASE`, thông báo cho người thân. Component phụ `PasswordField` (`:677-719`); `StyleSheet` bắt đầu `:610`.

**State / hook / store:**
- `useAuth()` `:28`: `user`, `profile`, `isGuest`, `refreshProfile`, `resendVerification`, `reloadUser`; `useFontScale()` `:47` (`scale`, `setScale` từ `store/co_chu`); `useFocusEffect` `:88-92` tải lại kết nối mỗi lần focus.
- Form nhắc lại: `snoozeMinutes` (mặc định `prefs.snoozeMinutes ?? 10`), `snoozeMax` (`?? 3`), `saving` (`:30-32`), đồng bộ lại theo `profile` ở `useEffect:65-73`.
- Push: `pushBusy`, `testPushBusy`, `testPushResult`, `pushToken = getCurrentPushToken()`, `pushPlatform` (`:33-45`, `:326-327`).
- Đổi mật khẩu: `showChangePassword`, `currentPassword`, `newPassword`, `confirmNewPassword`, 3 cờ hiển thị, `passwordSaving`, `passwordError`, `passwordNotice` (`:49-58`).
- Người thân: `connections`, `connLoading`, `connError`, `connBusyId` (`:60-63`); `loadConnections` `:75-86` lọc `c.role === 'owner'` (tức người thân đang theo dõi mình).

**Hàm xử lý (kèm dòng):**
| Hàm | Dòng | Hành động |
|---|---|---|
| `loadConnections` | `:75-86` | `listFamilyConnections()` → lọc `role === 'owner'` |
| `toggleRelativeAlerts` | `:94-107` | `updateFamilyPermissions(conn.id, { canh_bao_nguoi_than: next })`, cập nhật state cục bộ; lỗi → `connError` |
| `saveNotificationSettings` | `:109-130` | validate `5–30` phút & `1–5` lần → `updateNotificationSettings` → `refreshProfile` → Alert `'Đã lưu'` |
| `handleRegisterPush` | `:132-172` | Expo Go: `ensureLocalNotificationPermission()` + Alert hướng dẫn; else `enablePushNotifications({requestPermission:true})` → Alert theo `platform` (web/native) |
| `handleSendTestPush` | `:174-251` | Expo Go: `scheduleLocalTestNotification(3)`; web chưa có token: đăng ký trước trong cú bấm; `sendTestPush()`; nếu `devicesTotal === 0` (native) tự đăng ký rồi gửi lại; hiển thị `sent/total` + chi tiết lỗi thiết bị |
| `resetPasswordForm` | `:253-265` | xóa form, tuỳ chọn đóng Modal & xoá notice |
| `handleChangePassword` | `:267-297` | 4 điều kiện validate → `changeOwnPassword` → `resetPasswordForm(false)` + `passwordNotice` + Alert `'Đã đổi mật khẩu'` |
| `handleResendVerification` | `:299-309` | `resendVerification?.()` → Alert `'Đã gửi'` |
| `handleReloadUser` | `:311-322` | `reloadUser?.()` + `refreshProfile?.()` → Alert `'Đã cập nhật'` |
| `onPress` UI | `:333` `router.dismissTo('/(tabs)/ho_so')`; `:362/365` xác minh; `:380` `router.push('/lien_ket_tai_khoan')`; `:395-402` mở form đổi mật khẩu; `:437` huỷ; `:443` submit đổi mật khẩu; `:463-465` `await setFontScale(value)`; `:480` lưu nhắc lại; `:501` bật push; `:513` gửi thử; `:556` `Share.share({ message: pushToken })`; `:595` toggle quyền; `:602` `router.push('/nguoi_than')` | Điều hướng & thao tác |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:79` | `listFamilyConnections()` | `GET /family/connections` (`diem_cuoi.ts:310`) |
| `:98` | `updateFamilyPermissions(conn.id, {canh_bao_nguoi_than: next})` | `PATCH /family/connections/:id/permissions` (`:322`) |
| `:122` | `updateNotificationSettings({snoozeMinutes: sm, snoozeMax: sx})` | `PATCH /users/me/notification-settings` (`:89`) |
| `:123, :315` | `refreshProfile?.()` → `getProfile()` | `GET /users/me` (`:53`) |
| `:137` | `ensureLocalNotificationPermission()` | Local (`nhac_cuc_bo.ts:38`), không REST |
| `:146, :196, :210` | `enablePushNotifications({requestPermission:true})` | `registerDevice` → `POST /users/devices/register` (`:181`); web → `registerWebPush`; Expo Go → `token: null` |
| `:181` | `scheduleLocalTestNotification(3)` | Local (`nhac_cuc_bo.ts:150`) |
| `:204, :215` | `sendTestPush()` | `POST /notifications/test` (`:286`) |
| `:288` | `changeOwnPassword(currentPassword, newPassword)` | Firebase Auth (`firebase.ts:183`: reauthenticate + updatePassword), **không qua backend REST** |
| `:302` | `resendVerification?.()` → `requestVerificationEmail()` | `POST /users/me/send-verification-email` (`:79`) |
| `:314` | `reloadUser?.()` → `reloadCurrentUser()` | Firebase Auth (`firebase.ts:167`) |
| `:570, :572, :574` | đọc `API_BASE`, `profile?.id`, rút gọn `pushToken` | Hiển thị chẩn đoán (không gọi mạng) |

**Validate & thông báo:**
- `saveNotificationSettings:110-119`: `sm` không hữu hạn/<5/>30 → Alert `'Giá trị không hợp lệ'` / `'Số phút hoãn nên từ 5 đến 30.'`; `sx` <1/>5 → `'Số lần hoãn tối đa nên từ 1 đến 5.'`; lỗi mạng → Alert `'Lỗi'`.
- `handleChangePassword:270-285`: bắt buộc mật khẩu hiện tại; mật khẩu mới `>= 8` ký tự; khớp xác nhận; khác mật khẩu hiện tại. Lỗi hiển thị `passwordError` (`Notice tone="error"`), thành công `passwordNotice` + Alert.
- `needsVerification` `:325`: chỉ hiện khi có email, `!isInternalMedEmail(email)` và `!emailVerified` (đồng nhất với banner ở `(tabs)/_layout.tsx:18`).
- `handleSendTestPush`: nếu `result.sent > 0` → `'Đã gửi thông báo thử'` hoặc `'Đã gửi một phần'`; nếu `0` → `'Chưa gửi được thông báo thử'`; luôn hiển thị `sent/total` và `errors` chi tiết từng token; lỗi → `'Lỗi'`.
- Token không bắt đầu `Expo(nent)?PushToken[...]` (`:327`) → `Notice tone="error"` cảnh báo backend có thể không gửi được (`:546-553`).

**Trích dẫn:**
```tsx
// cai_dat.tsx:109-124
const sm = parseInt(snoozeMinutes, 10);
const sx = parseInt(snoozeMax, 10);
if (!Number.isFinite(sm) || sm < 5 || sm > 30) { Alert.alert('Giá trị không hợp lệ', 'Số phút hoãn nên từ 5 đến 30.'); return; }
if (!Number.isFinite(sx) || sx < 1 || sx > 5) { Alert.alert('Giá trị không hợp lệ', 'Số lần hoãn tối đa nên từ 1 đến 5.'); return; }
await updateNotificationSettings({ snoozeMinutes: sm, snoozeMax: sx });
await refreshProfile?.();
Alert.alert('Đã lưu', 'Đã lưu cài đặt nhắc lại.');
```
```tsx
// cai_dat.tsx:270-288
if (!currentPassword) { setPasswordError('Vui lòng nhập mật khẩu hiện tại để xác nhận.'); return; }
if (newPassword.length < 8) { setPasswordError('Mật khẩu mới phải có ít nhất 8 ký tự.'); return; }
if (newPassword !== confirmNewPassword) { ... }
if (currentPassword === newPassword) { ... }
await changeOwnPassword(currentPassword, newPassword);
```

---

## 6. `mobile/src/app/them_thuoc.tsx` — Thêm thuốc mới & chọn/upload ảnh

**Route / mục đích:** `/them_thuoc` — form 2 bước: (01) thông tin thuốc + ảnh, (02) nhiều giờ uống trong ngày. `StyleSheet` từ `:238`.

**State / hook / store:** 12 state local `:22-33`: `name`, `imageUrl`, `dosageText`, `instructions`, `startDate = todayYmd()`, `endDate`, `times = ['08:00']`, `saving`, `error`, `fieldErrors`, `imageUploading`, `imageError`. Không dùng `useAuth` hay store.

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `pickAndUploadImage` | `:35-59` | `ImagePicker.requestMediaLibraryPermissionsAsync()` → nếu từ chối `imageError='Cần quyền truy cập thư viện ảnh...'`; `launchImageLibraryAsync({mediaTypes:['images'], allowsEditing:true, quality:0.8, aspect:[4,3]})` → `uploadMedicationImage(uri)` → `setImageUrl(downloadUrl)` |
| `updateTime` | `:61-63` | cập nhật giờ tại vị trí `index` |
| `addTime` | `:65-67` | thêm `'20:00'` |
| `removeTime` | `:69-71` | xoá giờ nếu `times.length > 1` (luôn giữ ít nhất 1 giờ) |
| `handleSave` | `:73-111` | chuẩn hoá `H:MM` → `0H:MM`; `validateMedicationForm`; `createMedication({... schedules: normalizedTimes.map(gio_uong => ({gio_uong, quy_tac_lap:'daily'}))})` → web `window.alert('Đã thêm thuốc mới.')`; `router.dismissTo('/(tabs)/thuoc')` |
| `onPress` UI | `:118` back `router.dismissTo('/(tabs)/thuoc')`; `:156` xoá ảnh `setImageUrl('')`; `:168` chọn ảnh; `:178` dán URL ảnh trực tiếp; `:207` thêm giờ; `:218` xoá giờ; `:229` lưu | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:52` | `uploadMedicationImage(uri)` | `POST ${API_BASE}/uploads/medication-image` (FormData `file`, `Bearer <token>`, tối đa 8MB — `diem_cuoi.ts:188-239`) |
| `:90-98` | `createMedication({ ten_thuoc, anh_url, lieu_luong, huong_dan, ngay_bat_dau, ngay_ket_thuc, schedules })` | `POST /medications` (`diem_cuoi.ts:101`) |

**Validate & luồng tương tác:**
1. Chọn ảnh (tuỳ chọn) → upload ngay khi chọn, lỗi hiển thị `imageError`; hoặc dán URL vào `Input` `:178`; nút `×` `:155-162` xoá URL.
2. Chọn `ngay_bat_dau` (bắt buộc, `DateField:180-185`), `ngay_ket_thuc` (`clearable`, `defaultValue={startDate}`, `:186-194`).
3. Thêm/chỉnh/xoá giờ (`TimeField:212-223`), tối thiểu 1 giờ.
4. Bấm **Lưu thuốc** → `validateMedicationForm({ name, times, startDate, endDate })` (`utils/xac_thuc_du_lieu.ts`) → nếu có `fieldErrors` thì dừng và hiện lỗi dưới từng trường (`errors.name` `:143`, `fieldErrors.startDate` `:184`, `fieldErrors.endDate` `:191`, `fieldErrors.times` `:215`).
5. Thành công → `router.dismissTo('/(tabs)/thuoc')` (web thêm `window.alert('Đã thêm thuốc mới.')`); thất bại → `setError(e?.message || 'Không thể thêm thuốc')` hiển thị `:227`.

**Trích dẫn:**
```tsx
// them_thuoc.tsx:73-98
const normalizedTimes = times.map((t) => { const v = t.trim(); return /^\d{1}:\d{2}$/.test(v) ? `0${v}` : v; });
const found = validateMedicationForm({ name, times: normalizedTimes, startDate: startDate.trim(), endDate: endDate.trim() || undefined });
setFieldErrors(found);
if (Object.keys(found).length > 0) return;
await createMedication({
  ten_thuoc: name.trim(), anh_url: imageUrl.trim() || undefined, lieu_luong: dosageText.trim() || undefined,
  huong_dan: instructions.trim() || undefined, ngay_bat_dau: startDate.trim(),
  ngay_ket_thuc: endDate.trim() || undefined,
  schedules: normalizedTimes.map((gio_uong) => ({ gio_uong, quy_tac_lap: 'daily' })),
});
```

---

## 7. `mobile/src/app/nguoi_than.tsx` — Quản lý kết nối người thân, mã mời, quyền, cảnh báo & lịch người thân

**Route / mục đích:** `/nguoi_than` — 2 tab `Đã kết nối` / `Nhập mã mời`: tạo & chia sẻ mã mời 6 số hạn 15 phút, chấp nhận mã, bật/tắt quyền `xem_lich` & `canh_bao_nguoi_than`, ngắt kết nối, xem cảnh báo bỏ lỡ và lịch uống của người thân (chỉ xem). Component phụ `FamilyAlertsCard` (`:382-437`), `PermissionRow` (`:439-473`), `RelativeSchedule` (`:475-606`); `StyleSheet` `:608`.

**State / hook / store:**
- `tab: 'list'|'join'`, `connections`, `alerts`, `alertsLoading`, `loading`, `refreshing`, `error` (`:45-51`).
- Mã mời: `invite: {code, het_han_luc}|null`, `inviteBusy`, `inviteError`, `remaining` (đếm ngược mỗi giây bằng `setInterval` tại `:94-103`).
- Tham gia: `joinCode`, `joinBusy`, `joinMessage`, `joinError` (`:58-61`).
- Quyền: `permBusyId`, `permError` (`:63-64`).
- `useFocusEffect(() => load())` `:88-92`; `RefreshControl` `:220`; phân loại `relatives = role==='relative'`, `owners = role==='owner'` (`:212-214`).
- `RelativeSchedule` (`:475-606`): `dateOverride`, `doses`, `loading`, `error`; gọi `getDosesByDate(date, conn.user.id)` (`:504`) khi `canView = conn.quyen.xem_lich`, nhóm theo `BUOIS` theo `conn.user.mui_gio ?? 'Asia/Ho_Chi_Minh'`.

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `load(isRefresh)` | `:66-86` | `listFamilyConnections()` + `getFamilyAlerts()` (lỗi alerts bị nuốt → `[]`) |
| `formatRemaining` | `:105-109` | định dạng `m:ss` |
| `handleCreateInvite` | `:111-122` | `createFamilyInvite()` → lưu `{code, het_han_luc}`; lỗi → `inviteError` |
| `shareCode` | `:124-129` | `Share.share({ message: 'Mã mời kết nối người thân (MedReminder): ...\nMã có hạn 15 phút.' })` |
| `handleAcceptInvite` | `:131-148` | `joinCode.trim()` rỗng → dừng; `acceptFamilyInvite(code)` → `joinMessage = 'Đã kết nối với ...'`, xoá mã, `setTab('list')`, `load(true)` |
| `togglePermission` | `:150-185` | **Optimistic update** `quyen` ngay lập tức → `updateFamilyPermissions` → đồng bộ `saved.quyen` (hoặc `load(true)` nếu thiếu); catch → `permError` + `load(true)` **rollback** |
| `handleRevoke` | `:187-210` | xác nhận `window.confirm` (web) / `Alert.alert('Ngắt kết nối?', ..., [Hủy, Ngắt kết nối destructive])` → `revokeFamilyConnection(conn.id)` → `load(true)` |
| `onPress` UI | `:224` `router.dismissTo('/cai_dat')`; `:285` retry; `:340` tạo mã; `:351` chia sẻ (disable khi `remaining <= 0`); `:366` lọc chỉ số `\D` tối đa 6 ký tự; `:372` Kết nối (disable khi `joinCode.length !== 6`); `:398` mở `/lan_uong/:id?returnTo=/nguoi_than` từ cảnh báo; `:431` `router.push('/thong_bao')`; `:543` `router.push('/(tabs)/lich_uong?ownerId=...')`; `:549-553` chuyển ngày `← / Hôm nay / →` | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:71, :142` | `listFamilyConnections()` | `GET /family/connections` (`diem_cuoi.ts:310`) |
| `:74` | `getFamilyAlerts()` | `GET /family/alerts` (`:315`) |
| `:115` | `createFamilyInvite()` | `POST /family/invites` (`:290`) |
| `:138` | `acceptFamilyInvite(code)` | `POST /family/invites/:code/accept` (`:306`) |
| `:170` | `updateFamilyPermissions(conn.id, patch)` | `PATCH /family/connections/:id/permissions` (`:322`) |
| `:192` | `revokeFamilyConnection(conn.id)` | `DELETE /family/connections/:id` (`:326`) |
| `:504` | `getDosesByDate(date, conn.user.id)` | `GET /doses?date=&ownerId=` (`:153`) |

**Luồng & thông báo:**
- Tạo mã → hiển thị 6 chữ số + đếm ngược `Còn lại m:ss`; hết hạn → `'Mã đã hết hạn — tạo mã mới'`, nút chia sẻ bị disable.
- Nhập mã → chỉ nhận 6 chữ số, nút "Kết nối" chỉ bật khi đủ 6; thành công `Notice tone="success"`; lỗi `joinError` (`Notice tone="error"`).
- Lỗi tải danh sách → `StateView state="error"` kèm gợi ý kiểm tra `API_BASE` trong Cài đặt, cùng Wi-Fi, `npx expo start -c` (`:281-286`).
- Cảnh báo bỏ lỡ `FamilyAlertsCard:382-437`: hiện tối đa 8 mục, hiển thị `ownerName · ten_thuoc`, ngày/giờ theo `ownerTimezone`, `DOSE_STATUS_LABEL`, `ly_do_khong_uong`; nếu `deliveryStatus !== 'sent'` hiển thị giải thích `no_active_device` (`:417-423`); >8 mục → nút "Xem tất cả trong Thông báo".
- `RelativeSchedule`: nếu không có `xem_lich` → `Notice tone="warning"` 🔒; nếu có → nút xem lịch đầy đủ, điều hướng ngày, `RelativeUnconfirmedAlert`, nhóm sáng/trưa/chiều/tối, lưu ý "Bạn chỉ xem được lịch. Việc xác nhận uống thuốc do {ownerName} thực hiện." (`:595-597`), nút ngắt kết nối (`:601-603`).

**Trích dẫn:**
```tsx
// nguoi_than.tsx:156-181
// Optimistic update để trạng thái gạt hiển thị đúng ngay lập tức
setConnections((prev) => prev.map((c) => c.id === conn.id ? { ...c, quyen: { ...c.quyen, ...patch } } : c));
try {
  const saved = await updateFamilyPermissions(conn.id, patch);
  if (saved?.quyen) setConnections((prev) => prev.map((c) => c.id === conn.id ? { ...c, quyen: saved.quyen } : c));
  else await load(true);
} catch (e: any) {
  setPermError(e?.message || 'Không đổi được quyền — thử lại');
  await load(true); // rollback theo dữ liệu thật
}
```

---

## 8. `mobile/src/app/lien_ket_tai_khoan.tsx` — Liên kết tài khoản khách với email/SĐT + mật khẩu

**Route / mục đích:** `/lien_ket_tai_khoan` — chuyển tài khoản ẩn danh (khách) sang tài khoản chính thức, giữ nguyên thuốc/lịch/người thân. Có 3 trạng thái màn hình: `done` (`:59-80`), `!isGuest` (`:82-110`), form liên kết (`:112-217`). `StyleSheet` `:219`.

**State / hook / store:** `useAuth()` `:12` (`isGuest`, `profile`, `linkGuestAccount`); local `displayName` (mặc định `profile?.ho_ten`), `identifier` (mặc định `profile?.so_dien_thoai`), `password`, `confirmPassword`, `busy`, `error`, `done` (`:13-19`).

**Hàm xử lý:**
- `validate()` `:21-32`: `identifier` rỗng / SĐT không hợp lệ / email sai regex / `password.length < 6` / `password !== confirmPassword`.
- `handleSubmit()` `:34-53`: gọi `validate()` → `linkGuestAccount(identifier.trim(), password, { ho_ten: displayName.trim() || undefined, so_dien_thoai: looksLikePhone(identifier.trim()) ? identifier.trim() : undefined })` → `setDone(true)`; lỗi → `setError(...)`.
- `goBack()` `:55-57`: `router.dismissTo('/(tabs)/ho_so' as any)`.
- Nút: `:72` Quay lại Hồ sơ (màn thành công), `:87/:103/:120` quay lại, `:202` Liên kết tài khoản.

**API gọi (gián tiếp qua `linkGuestAccount` → `store/xac_thuc.tsx:182-215`):**
| Dòng | Hàm | Endpoint |
|---|---|---|
| `:43` | `linkGuestAccount(...)` → `firebaseLinkGuestToAccount` | Firebase Auth (`firebase.ts:103`): `linkWithCredential`; sau đó `POST /users/me/send-verification-email` (`diem_cuoi.ts:79`, `store/xac_thuc.tsx:192`), `POST /users/me/sync` (`:64`, `store/xac_thuc.tsx:197`) hoặc `GET /users/me` (`:53`), `POST /users/devices/register` (`:181`) |

**Luồng & thông báo:**
1. Nếu `done` → thẻ thành công "Đã liên kết tài khoản" + giải thích có thể đăng nhập máy khác, dữ liệu giữ nguyên + nút về Hồ sơ.
2. Nếu `!isGuest` → thẻ "Tài khoản đã được liên kết", không cần liên kết thêm.
3. Nếu `isGuest` → form: chỉ hiện ô `Họ và tên` khi `!profile?.ho_ten` (`:164-169`), ô email/SĐT (helper `'Chưa từng dùng cho ứng dụng này.'`), 2 ô mật khẩu (`secureTextEntry`). Lỗi hiển thị `styles.errorBox` (`:195-200`); lỗi mặc định `'Không liên kết được tài khoản. Vui lòng thử lại.'`.

**Trích dẫn:**
```tsx
// lien_ket_tai_khoan.tsx:21-31
if (!value) return "Vui lòng nhập email hoặc số điện thoại để liên kết.";
if (looksLikePhone(value)) { if (!isValidPhone(value)) return "Số điện thoại không hợp lệ (10 chữ số, ví dụ 0912345678)."; }
else if (!/^\S+@\S+\.\S+$/.test(value)) return "Email không hợp lệ.";
if (password.length < 6) return "Mật khẩu phải có ít nhất 6 ký tự.";
if (password !== confirmPassword) return "Mật khẩu nhập lại không khớp.";
```

---

## 9. `mobile/src/app/nhat_ky_suc_khoe.tsx` — Nhật ký hỏi thăm sức khỏe & trả lời nhanh từ push

**Route / mục đích:** `/nhat_ky_suc_khoe` — danh sách phân trang các lần hỏi thăm sức khỏe (được tạo 10 phút sau khi xác nhận uống thuốc), cho phép trả lời 5 mức cảm thấy + ghi chú; đồng thời tự động gửi câu trả lời khi mở từ nút nhanh trên thông báo. Component `HealthLogCard` (`:205-306`); `StyleSheet` `:308`.

**State / hook / store:**
- `useAuth()` `:24`: `timezone`, `user`, `initializing`.
- `useLocalSearchParams<{ logId?, answer? }>()` `:27-31` → `autoLogId`, `autoAnswer` (kiểm tra `isHealthAnswer`), `autoAnswerKeyRef` chống gửi trùng.
- `items`, `total`, `page`, `loading`, `refreshing`, `error`, `notice: {tone, text}|null` (`:32-38`); `PAGE_SIZE = 20` (`:13`).
- `HealthLogCard` `:214-217`: `selected: HealthAnswer|null`, `note`, `saving`, `error`.
- `ANSWER_OPTIONS` `:15-21`: `good`, `tired`, `dizzy`, `unwell`, `other`.

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `load` | `:40-52` | `getHealthLogs({ page, pageSize: 20 })` → `setItems`, `setTotal`; lỗi → `setError` |
| `useEffect` auto-answer | `:56-84` | Chờ `!initializing && user`, kiểm tra `autoAnswerKeyRef`, gọi `answerHealthLog(autoLogId, { cau_tra_loi: autoAnswer })` → `setNotice({tone:'success', text:'Đã ghi nhận tình trạng: ...'})` + `load()`; lỗi → reset ref + `setNotice({tone:'error', ...})` |
| `useFocusEffect` | `:86-91` | `setLoading(true); load()` |
| `onRefresh` | `:97-100` | `setRefreshing(true); load()` |
| `handleAnswered` | `:102-105` | cập nhật `items` theo bản ghi trả lời, xoá `notice` |
| `HealthLogCard.save` | `:222-237` | nếu `!selected` dừng; `answerHealthLog(item.id, { cau_tra_loi: selected, ghi_chu_tra_loi: note.trim() || null })` → `onAnswered(updated)`; lỗi → `setError` |
| `onPress` UI | `:117` `router.dismissTo('/(tabs)/ho_so')`; `:186/:192` đổi trang; `:277` chọn chip đáp án; `:297` lưu câu trả lời | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:43` | `getHealthLogs({ page, pageSize: PAGE_SIZE })` | `GET /health-logs?page=&pageSize=` (`diem_cuoi.ts:262`) |
| `:65` | `answerHealthLog(autoLogId, { cau_tra_loi: autoAnswer })` | `PATCH /health-logs/:id` (`:269`) |
| `:227-230` | `answerHealthLog(item.id, { cau_tra_loi: selected, ghi_chu_tra_loi: note.trim() || null })` | `PATCH /health-logs/:id` (`:269`) |

**Luồng & thông báo:**
- Mở từ `_layout.tsx:47` kèm `logId` + `answer` → chờ auth sẵn sàng → auto PATCH một lần → banner `Notice` success `'Đã ghi nhận tình trạng: ...'`; nếu lỗi → banner error và người dùng vẫn chọn lại bên dưới.
- Thẻ tổng quan `:134-147`: `total` (tổng nhật ký), `answeredCount`/`pendingCount` **tính trên trang hiện tại**.
- `HealthLogCard`: nếu đã `cau_tra_loi` → hiển thị hộp màu theo đáp án, ghi chú, thời điểm trả lời; nếu chưa → 5 chip chọn, sau khi chọn mới hiện `Input` ghi chú `maxLength={500}` + nút **Lưu câu trả lời**. Lỗi lưu → text đỏ trong card; thành công → cập nhật state thành "Đã trả lời" (không Alert).

**Trích dẫn:**
```tsx
// nhat_ky_suc_khoe.tsx:56-65
if (!autoLogId || !autoAnswer || initializing || !user) return;
const key = `${autoLogId}:${autoAnswer}`;
if (autoAnswerKeyRef.current === key) return;
autoAnswerKeyRef.current = key;
await answerHealthLog(autoLogId, { cau_tra_loi: autoAnswer });
```
```tsx
// nhat_ky_suc_khoe.tsx:222-231
if (!selected) return;
const updated = await answerHealthLog(item.id, { cau_tra_loi: selected, ghi_chu_tra_loi: note.trim() || null });
onAnswered(updated);
```

---

## 10. `mobile/src/app/thong_tin_ca_nhan.tsx` — Cập nhật thông tin cá nhân & múi giờ

**Route / mục đích:** `/thong_tin_ca_nhan` — chỉnh họ tên, SĐT, địa chỉ, ngày sinh, múi giờ; hiển thị tài khoản đăng nhập ở chế độ chỉ xem. `StyleSheet` `:135`.

**State / hook / store:** `useAuth()` `:15` (`user`, `profile`, `isGuest`, `refreshProfile`, `timezone: ctxTimezone`); 6 state form `:16-21` (`displayName`, `phone`, `address`, `dateOfBirth`, `timezone`, `profileSaving`); `useEffect:23-33` nạp lại từ `profile` + `ctxTimezone`, cắt `ngay_sinh` lấy 10 ký tự đầu.

**Hàm xử lý:**
- `saveProfile()` `:35-70` — validate 4 điều kiện → `updateProfile({ ho_ten, so_dien_thoai, dia_chi, ngay_sinh, mui_gio })` → `refreshProfile?.()` → `Alert.alert('Đã lưu', 'Đã lưu thông tin cá nhân và múi giờ.')`; lỗi → `Alert.alert('Lỗi', e?.message || 'Không thể cập nhật hồ sơ')`.
- `:83` nút quay lại `router.dismissTo('/(tabs)/ho_so')`; `:126` nút **Lưu thông tin**.

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:56-62` | `updateProfile({ ho_ten, so_dien_thoai: phone.trim() \|\| null, dia_chi: address.trim() \|\| null, ngay_sinh: dob, mui_gio: timezone.trim() \|\| 'Asia/Ho_Chi_Minh' })` | `PATCH /users/me` (`diem_cuoi.ts:75`) |
| `:63` | `refreshProfile?.()` → `getProfile()` | `GET /users/me` (`:53`) |

**Validate & luồng:**
1. `!displayName.trim()` → Alert `'Lỗi'` / `'Tên hiển thị không được để trống'`.
2. `!dob` → Alert `'Thiếu thông tin'` / `'Vui lòng chọn ngày sinh.'`.
3. `!isValidYmd(dob)` → `'Ngày sinh không hợp lệ. Vui lòng chọn lại.'`.
4. `dob > todayYmd(timezone)` → `'Ngày sinh không được lớn hơn ngày hiện tại.'` (`DateField` cũng có `maxDate={todayYmd(timezone)}` tại `:114`).
5. `loginDisplay` `:72-77`: khách → `'Tài khoản khách (chưa liên kết)'`; email nội bộ y tế (`isInternalMedEmail`) bị ẩn, ưu tiên `profile?.so_dien_thoai`; ô này có badge 🔒 `'Chỉ xem'` (`:100-103`).

**Trích dẫn:**
```tsx
// thong_tin_ca_nhan.tsx:35-64
if (!displayName.trim()) { Alert.alert("Lỗi", "Tên hiển thị không được để trống"); return; }
const dob = (dateOfBirth || "").trim().slice(0, 10);
if (!dob) { Alert.alert("Thiếu thông tin", "Vui lòng chọn ngày sinh."); return; }
if (!isValidYmd(dob)) { Alert.alert("Lỗi", "Ngày sinh không hợp lệ. Vui lòng chọn lại."); return; }
if (dob > todayYmd(timezone)) { Alert.alert("Lỗi", "Ngày sinh không được lớn hơn ngày hiện tại."); return; }
await updateProfile({ ho_ten: displayName.trim(), so_dien_thoai: phone.trim() || null, dia_chi: address.trim() || null, ngay_sinh: dob, mui_gio: timezone.trim() || "Asia/Ho_Chi_Minh" });
await refreshProfile?.();
```

---

## 11. `mobile/src/app/thong_tin_suc_khoe.tsx` — Hồ sơ sức khỏe, BMI & cảnh báo chỉ số

**Route / mục đích:** `/thong_tin_suc_khoe` — nhập giới tính, cân nặng, chiều cao, huyết áp, nhịp tim, đường huyết, ghi chú; tính BMI, độ tuổi và sinh danh sách cảnh báo tham khảo theo ngưỡng. Component phụ `parseOptionalNumber:26-31`, `formatUpdatedAt:32-37`, `calcAge:38-47`, `getBmi:48-52`, `getBmiInfo:53-59`, `parseBP:60-64`, `buildAlerts:65-99`, `toneStyle:101-108`, `SectionHeader:110-120`, `Metric:122-132`, `HealthField:134-144`; `StyleSheet` `:376`.

**State / hook / store:** `useAuth()` `:153` (`profile`, `refreshProfile`); 7 state form + `saving` (`:154-161`) nạp từ `profile?.thong_tin_suc_khoe` qua `useEffect:163-174`; các giá trị suy ra `useMemo` `:176-198` (`age`, `weightNum`, `heightNum`, `hrNum`, `sugarNum`, `bmi`, `bpParsed`, `bmiInfo`, `alerts`, `filledCount`, `progressPercent`, `updatedAt`).

**Hàm xử lý:**
- `goBack()` `:200`: `router.dismissTo('/(tabs)/ho_so')` (nút `:249`).
- `validateNumber(label, raw, min, max, integer = false)` `:202-210`: rỗng → `null`; không hợp lệ → `Alert.alert('Giá trị không hợp lệ', '${label} nên nằm trong khoảng ${min} - ${max}.')` và trả `undefined`.
- `saveHealthInfo()` `:212-242`: validate từng trường → regex huyết áp → `updateProfile({ thong_tin_suc_khoe: {...} })` → `refreshProfile?.()` → Alert `'Đã lưu thành công'`; lỗi → `'Không thể lưu'`; nút `:368`.
- Nút chọn giới tính `:294` (`GENDER_OPTIONS:146-150`: nam/nu/khac).

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:224-234` | `updateProfile({ thong_tin_suc_khoe: { gioi_tinh, can_nang_kg, chieu_cao_cm, huyet_ap, nhip_tim, duong_huyet, ghi_chu } })` | `PATCH /users/me` (`diem_cuoi.ts:75`) |
| `:235` | `refreshProfile?.()` → `getProfile()` | `GET /users/me` (`:53`) |

**Validate & ngưỡng cảnh báo (`buildAlerts:65-99`):**
- `saveHealthInfo:213-221`: cân nặng `1–500` kg; chiều cao `30–250` cm; nhịp tim `20–250` (nguyên); đường huyết `0.5–50` mmol/L; huyết áp `/^\d{2,3}\s*\/\s*\d{2,3}$/` (VD `120/80`), lưu đã xoá khoảng trắng.
- `getBmi` `:48-52` chỉ tính nếu cân nặng/chiều cao trong khoảng; `getBmiInfo` `:53-59`: `<18.5` thiếu cân, `<23` bình thường, `<25` thừa cân nhẹ, `<30` béo phì độ I, else béo phì.
- `buildAlerts`:
  - BMI `<18.5` warn, `<23` ok, `<25` warn, `>=25` danger (`:68-73`);
  - Huyết áp `sys>=140 || dia>=90` danger, `<90 || <60` warn, `>=130 || >=85` warn, else ok (`:74-80`);
  - Nhịp tim `>100` danger, `<60` warn, else ok (`:81-85`);
  - Đường huyết `>11` danger, `>=7.1` warn, `<3.9` danger, else ok (`:86-91`);
  - `age >= 60` + có cảnh báo warn/danger → thêm lời nhắc người cao tuổi (`:92-94`);
  - `bmi >= 25 && (sys >= 130 || dia >= 85)` → cảnh báo kết hợp tim mạch (`:95-97`).
- Ghi chú `maxLength={500}` (`:360`), có disclaimer "không thay thế chẩn đoán của bác sĩ" (`:313`, `:335`, `:352`).

**Trích dẫn:**
```tsx
// thong_tin_suc_khoe.tsx:202-221
const value = parseOptionalNumber(raw);
if (value === null) return null;
if (Number.isNaN(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
  Alert.alert("Giá trị không hợp lệ", `${label} nên nằm trong khoảng ${min} - ${max}.`);
  return undefined;
}
...
if (pressure && !/^\d{2,3}\s*\/\s*\d{2,3}$/.test(pressure)) {
  Alert.alert("Huyết áp không hợp lệ", "Vui lòng nhập theo dạng tâm thu/tâm trương, ví dụ 120/80."); return;
}
```

---

## 12. `mobile/src/app/(tabs)/_layout.tsx` — Navigator 6 tab, banner xác minh email & banner đến giờ uống

**Route / mục đích:** Layout `/(tabs)` — hiển thị `EmailVerificationBanner`, `DueBanner`, thanh `Tabs` với 6 mục: `index` (Trang chủ), `lich_uong` (Lịch), `thuoc` (Thuốc), `thong_bao` (Thông báo), `van_hanh` (`Quản trị` nếu `admin`, `Vận hành` nếu `manager`, ẩn với `user`), `ho_so` (Hồ sơ). Component `EmailVerificationBanner:11-64`; `StyleSheet`:169.

**State / hook / store:**
- `TabsLayout`: `useAuth()` `:67` (`user`, `profile`), `useCanhBaoNguoiThan()` `:68`; `role = profile?.vai_tro`, `canAccessOps = role === 'admin' || role === 'manager'` (`:69-70`).
- `EmailVerificationBanner`: `useAuth()` `:12` (`user`, `resendVerification`, `reloadUser`); `sending`, `sent`, `checking`, `error` (`:13-16`); điều kiện ẩn `:18`: `!user || user.emailVerified || !user.email || isInternalMedEmail(user.email)`.

**Hàm xử lý:**
- `handleResend()` `:20-32`: `resendVerification?.()` → `setSent(true)`; lỗi → `setError(e?.message ?? 'Không gửi được email xác minh')`; nút `:54-56` `"Gửi lại email"`.
- `handleCheck()` `:34-44`: `reloadUser?.()`; lỗi → `setError(e?.message ?? 'Không kiểm tra được')`; nút `:57-59` `"Tôi đã xác minh"`.
- `DueBanner enabled={!!user}` `:74` (component `BannerDenGio.tsx:33-98`): dùng `useDueReminder`, speak bằng `expo-speech` (`:45`), `notifyDoseNowLocal(due)` (`:47`), nút **Đã uống** `confirmDose(due.id, newClientRequestId())` (`BannerDenGio.tsx:57`) + `scheduleLocalWellnessCheck`, **Chi tiết** → `router.push('/lan_uong/:id?returnTo=/(tabs)')` (`:87`), **Để sau** → `dismiss(due.id)`.
- Cấu hình tab `:75-164`: `headerShown: false`, `tabBarShowLabel: false`, `backBehavior="history"`, icon Ionicons/MaterialCommunityIcons, `href: canAccessOps ? undefined : null` cho `van_hanh` (`:150`).

**API gọi:**
| Dòng | Hàm | Endpoint |
|---|---|---|
| `:25` | `resendVerification?.()` → `requestVerificationEmail()` | `POST /users/me/send-verification-email` (`diem_cuoi.ts:79`) |
| `:38` | `reloadUser?.()` → `reloadCurrentUser()` | Firebase Auth (`firebase.ts:167`) |
| `:68` | `useCanhBaoNguoiThan()` → `getFamilyAlerts()` | `GET /family/alerts` (`diem_cuoi.ts:315`, poll 45s trên Expo Go) |
| `:74` | `DueBanner` → `useDueReminder` / `confirmDose` | `GET /doses/today` (`diem_cuoi.ts:149`), `POST /doses/:id/confirm` (`:165`) |

**Luồng & thông báo:** Banner xác minh chỉ hiện cho tài khoản email chưa xác minh (không phải email nội bộ y tế); hai nút bị disable lẫn nhau khi một trong hai đang chạy; thông báo lỗi/thành công hiển thị inline trong `Notice tone="info"` (`Đã gửi email xác minh.` / `error`). Tab `van_hanh` bị vô hiệu hoá (`href: null`) nếu không phải admin/manager, và `quan_tri/index.tsx:405-417` chặn thêm một lớp nếu truy cập trực tiếp.

**Trích dẫn:**
```tsx
// (tabs)/_layout.tsx:18
if (!user || user.emailVerified || !user.email || isInternalMedEmail(user.email)) return null;
```
```tsx
// (tabs)/_layout.tsx:69-70, :150
const role = profile?.vai_tro;
const canAccessOps = role === "admin" || role === "manager";
...
href: canAccessOps ? undefined : null,
```

---

## 13. `mobile/src/app/(tabs)/index.tsx` — Trang chủ: tiến độ hôm nay, liều tiếp theo, lịch & tiện ích

**Route / mục đích:** `/(tabs)` — màn hình chính sau đăng nhập: chào người dùng, tiến độ uống thuốc %, nút bật thông báo (web), thẻ "Lần uống tiếp theo" với nút xác nhận 1 chạm, lịch theo 4 buổi (sáng/trưa/chiều/tối), thống kê và 4 lối tắt. Component phụ `doseLabel:43-53`, `statusPalette:55-66`, `MetricCard:69-95`, `QuickLink:97-127`, `DoseRow:129-171`; `StyleSheet` `:598`.

**State / hook / store:**
- `useAuth()` `:174` (`profile`, `timezone`); `useWindowDimensions()` `:175` → `isWeb = Platform.OS === 'web'`, `isWide = width >= 980` (`:177-178`).
- `data: TodayDoses|null`, `refreshing`, `acting`, `pushEnabled`, `pushBusy`, `pushHint` (`:180-185`).
- `doses = data?.doses || []`, `next = nextActionable(doses)`, `stats` (`confirmed`, `remaining`, `total`), `percent = Math.min(100, Math.round(taken/total*100))` (`:232-238`); nhóm `groups[buoiOfIso(dose.thoi_gian_du_kien, timezone)]` (`:249-257`).

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `load` | `:187-196` | `getTodayDoses()` → `setData`; catch → `setData(null)` |
| `refreshPushState` | `:198-203` | web: `pushEnabled = !!getCurrentPushToken() && Notification.permission === 'granted'` |
| `useFocusEffect` | `:205-210` | mỗi lần focus: `load()` + `refreshPushState()` |
| `handleEnablePush` | `:212-230` | `enablePushNotifications({requestPermission:true})` → có token: Alert `'Đã bật thông báo'`; không: `setPushHint` + Alert `'Chưa bật được thông báo'`; catch → Alert `'Lỗi'` |
| `handleConfirm(dose?)` | `:259-274` | `target = dose ?? next`; `confirmDose(target.id, newClientRequestId())` → `void scheduleLocalWellnessCheck(target)` → `load()` → Alert `'Đã ghi nhận'` / `'Không thể xác nhận'` |
| `openDose(id)` | `:276-278` | `router.push('/lan_uong/' + id + '?returnTo=' + encodeURIComponent('/(tabs)'))` |
| `onPress` UI | `:288` RefreshControl; `:303` `/(tabs)/thong_bao`; `:358` bật push; `:410` `handleConfirm()`; `:419` `openDose(next.id)`; `:444/:461/:559` `/(tabs)/lich_uong`; `:500` `openDose(dose.id)`; `:566` `/(tabs)/thuoc`; `:572` `/nguoi_than`; `:578` `/nhat_ky_suc_khoe` | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:189, :267` | `getTodayDoses()` | `GET /doses/today` (`diem_cuoi.ts:149`) |
| `:202` | `getCurrentPushToken()` | Đọc token local (`services/thong_bao.ts`) |
| `:215` | `enablePushNotifications({requestPermission:true})` | `POST /users/devices/register` (`diem_cuoi.ts:181`) / Web Push |
| `:264` | `confirmDose(target.id, newClientRequestId())` | `POST /doses/:id/confirm`, body `{ client_request_id }` (`diem_cuoi.ts:165`) |
| `:266` | `scheduleLocalWellnessCheck(target)` | Local notification sau 10 phút (`services/nhac_cuc_bo.ts`) |

**Luồng & thông báo:**
- Kéo làm mới hoặc focus → tải `/doses/today`; lỗi tải **không hiện alert**, chỉ `setData(null)` → hiển thị 0 liều (`:191-192`).
- Nếu `next` tồn tại → thẻ "CẦN UỐNG THEO LỊCH" với giờ, ảnh/tên/liều/hướng dẫn, nút **Đã uống thuốc** (1 chạm, không cần lý do) + liên kết **Xem chi tiết / Nhắc lại sau**.
- Nếu không có `next`: `total === 0` → "Chưa có lịch uống thuốc", ngược lại "Bạn đã hoàn thành lịch hôm nay"; nút "Xem lịch uống thuốc".
- Card bật thông báo chỉ xuất hiện trên web khi `!pushEnabled` (`:346-367`).
- `doseLabel` `:43-53`: `confirmed` → "Đã uống"; `pending|snoozed|overdue` → "Chưa uống"; `missed` → "Bỏ lỡ"; `cannot_take` → "Không thể uống".

**Trích dẫn:**
```tsx
// (tabs)/index.tsx:259-274
await confirmDose(target.id, newClientRequestId());
// Nhắc kiểm tra sức khỏe sau 10 phút (local trên Expo Go / backend push trên bản build thật).
void scheduleLocalWellnessCheck(target).catch(() => {});
await load();
Alert.alert("Đã ghi nhận", "Lần uống thuốc đã được xác nhận thành công.");
```

---

## 14. `mobile/src/app/(tabs)/lich_uong.tsx` — Lịch uống theo tháng & ngày, xác nhận / hoãn / không thể uống

**Route / mục đích:** `/(tabs)/lich_uong` — lịch tháng có chấm trạng thái từng ngày, chọn ngày xem danh sách liều nhóm theo buổi, thao tác trực tiếp `Đã uống`, `Hoãn`, `Không thể` (kèm `ReasonDialog`); hỗ trợ chế độ **chỉ xem** lịch người thân qua `?ownerId=`. Component phụ `:46-65`; `StyleSheet` `:590`.

**State / hook / store:**
- `useAuth()` `:70` (`timezone`), `useOwnerView()` `:71` → `ownerId`, `isViewingOther`, `ownerName`, `ownerTimezone`; `viewTimezone = ownerTimezone ?? timezone` (`:72`).
- `selectedDate`, `effectiveDate = selectedDate ?? todayYmd(viewTimezone)`, `today`, `isToday` (`:74-77`); `viewYear`, `viewMonth` (`:79-82`).
- `doses`, `monthDays`, `loading`, `monthLoading`, `refreshing`, `error`, `actingId`, `cannotTarget`, `actionError` (`:84-92`).
- Hai `useFocusEffect` riêng cho `loadDay()` (`:122-127`) và `loadMonth()` (`:129-133`); `calendarCells` `:164-170`; `monthSummary` `:173-184`; `confirmedCount`, `remainingCount` `:189-192`.

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `loadDay` | `:94-104` | `getDosesByDate(effectiveDate, ownerId)` → `setDoses`; lỗi → `error` |
| `loadMonth` | `:106-120` | `getDoseRange(from = ymd(y,m,1), to = ymd(y,m,daysInMonth), ownerId)` → map `date → DoseRangeDay`; catch → `{}` |
| `shiftDate` / `goToday` / `changeMonth` / `chooseDay` | `:135-160` | đổi ngày/tháng, đồng bộ `viewYear`/`viewMonth` |
| `canAct(d)` | `:194-196` | `!isViewingOther && d.canAct !== false && isActionable(d.trang_thai)` |
| `showError` | `:198-204` | web `window.alert`, native `Alert.alert('Lỗi', msg)` |
| `actConfirm` | `:206-218` | `confirmDose(d.id, newClientRequestId())` → `loadDay()` + `loadMonth()` |
| `actSnooze` | `:220-232` | `snoozeDose(d.id)` → reload cả ngày & tháng |
| `submitCannotTake(reason)` | `:234-248` | `cannotTakeDose(cannotTarget.id, reason)` → đóng dialog → reload; lỗi → `setActionError` |
| `dayDotColor` | `:250-255` | đỏ nếu `missed + cannotTake > 0`, xanh nếu `confirmed === total`, xanh dương nếu còn liều |
| `onPress` UI | `:265-268` refresh; `:292` `/nguoi_than`; `:311` `goToday`; `:318/:329` đổi tháng; `:355` `chooseDay(day)`; `:412/:415` `shiftDate(±1)`; `:436` `goToday`; `:459` `/them_thuoc`; `:489-494` `router.push('/lan_uong/:id?returnTo=/(tabs)/lich_uong')` (chỉ khi `!isViewingOther`); `:525/528/531` 3 nút hành động; `:579-583` `ReasonDialog` `onCancel`/`onConfirm` | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:29` (hook) | `listFamilyConnections()` | `GET /family/connections` (`diem_cuoi.ts:310`) |
| `:97, :211, :225, :241` | `getDosesByDate(effectiveDate, ownerId)` | `GET /doses?date=&ownerId=` (`diem_cuoi.ts:153`) |
| `:111, :212, :226, :242` | `getDoseRange(from, to, ownerId)` | `GET /doses/range?from=&to=&ownerId=` (`:157`) |
| `:210` | `confirmDose(d.id, newClientRequestId())` | `POST /doses/:id/confirm`, `{ client_request_id }` (`:165`) |
| `:224` | `snoozeDose(d.id)` | `POST /doses/:id/snooze` (`:169`) |
| `:239` | `cannotTakeDose(cannotTarget.id, reason)` | `POST /doses/:id/cannot-take`, `{ ly_do_khong_uong }` (`:173`) |

**Luồng & thông báo:**
- Chế độ người thân (`isViewingOther`): hiển thị `Notice tone="info"` 👀 "Đang xem lịch của {ownerName}. Bạn chỉ xem được..." + nút "Về danh sách người thân"; `doseCard` `TouchableOpacity disabled`, không hiện 3 nút hành động.
- Chế độ chủ hồ sơ: bấm dòng liều → mở `/lan_uong/:id?returnTo=/(tabs)/lich_uong`; hoặc bấm trực tiếp **Đã uống** / **Hoãn** / **Không thể** khi `canAct(dose)`; `actingId` khoá tất cả nút khi đang xử lý.
- Chọn **Không thể** → `setCannotTarget(dose)`, mở `ReasonDialog` (`:574-584`) bắt nhập lý do; lỗi submit hiện trong `ReasonDialog` qua prop `error={actionError}`.
- Ngày không có liều & không phải chế độ xem người thân → nút "Thêm thuốc" `router.push('/them_thuoc')` (`:459`).
- Lỗi tải ngày → `StateView state="error"` + `onRetry={loadDay}`; lỗi tải tháng → lặng lẽ để `{}`.

**Trích dẫn:**
```tsx
// (tabs)/lich_uong.tsx:194-196, :206-218
function canAct(d: DoseWithMedication) {
  return !isViewingOther && d.canAct !== false && isActionable(d.trang_thai);
}
...
await confirmDose(d.id, newClientRequestId());
await loadDay();
void loadMonth();
```

---

## 15. `mobile/src/app/(tabs)/thuoc.tsx` — Tủ thuốc: đang dùng / đã ngừng / lịch sử

**Route / mục đích:** `/(tabs)/thuoc` — danh sách thuốc theo 3 tab `active`, `discontinued`, `history`; thêm thuốc, mở chi tiết/sửa, ngừng thuốc (có xác nhận), xem lịch sử uống thuốc; hỗ trợ chế độ chỉ xem `?ownerId=` của người thân. `StyleSheet` `:287`.

**State / hook / store:** `useOwnerView()` `:23` (`ownerId`, `isViewingOther`, `ownerName`); `useWindowDimensions()` `:24`; `tab: MedTab = 'active'`, `items`, `loading`, `refreshing`, `historyRefreshKey`, `error` (`:27-32`); `useFocusEffect` `:52-58`; `TAB_OPTIONS:16-20`.

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `load` | `:34-50` | nếu `tab === 'history'` → dừng (do `HistoryPanel` tự tải); else `listMedications(tab, ownerId)` |
| `doDiscontinue` | `:60-69` | `discontinueMedication(med.id)` → `load()`; lỗi → `window.alert` (web) / `Alert.alert('Lỗi', message)` |
| `handleDiscontinue` | `:71-82` | nếu `isViewingOther` → dừng; xác nhận `window.confirm` (web) / `Alert.alert('Ngừng thuốc', '"...? Các lần uống sắp tới sẽ bị hủy, lịch sử vẫn giữ nguyên."', [Hủy, Ngừng thuốc destructive])` |
| `onRefresh` | `:84-93` | `history`: tăng `historyRefreshKey`; else `setRefreshing(true); load()` |
| `onPress` UI | `:114/:180` `/them_thuoc`; `:150` `/nguoi_than`; `:157` đổi `Segmented`; `:214/:258` `/thuoc/${med.id}`; `:262` `handleDiscontinue(med)` | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:23` (hook) | `listFamilyConnections()` | `GET /family/connections` (`diem_cuoi.ts:310`) |
| `:42` | `listMedications(tab, ownerId)` | `GET /medications?status=&ownerId=` (`diem_cuoi.ts:93`) |
| `:62` | `discontinueMedication(med.id)` | `POST /medications/:id/discontinue` (`diem_cuoi.ts:121`) |
| `:161` | `<HistoryPanel refreshKey ownerId />` → `BangLichSu.tsx:43` `listMedications('active'/'discontinued', ownerId)`; `:52` `getHistory({from,to,medicationId,ownerId,page,pageSize})` | `GET /medications?status=...` (`:93`), `GET /history?from=&to=&medicationId=&ownerId=&page=&pageSize=` (`:251`) |

**Luồng & thông báo:**
- Nút "Thêm thuốc" chỉ hiện khi `!isViewingOther && tab === 'active'` (`:113-118`).
- Banner 👀 khi xem người thân: "Chỉ có thể xem thông tin, không thể thêm, sửa hoặc ngừng thuốc" (`:145-154`).
- Thẻ thuốc hiển thị ảnh/tên/trạng thái, liều dùng, chuỗi giờ uống (`schedules.map(s => s.gio_uong.slice(0,5)).join(' · ')`), `ngay_bat_dau – ngay_ket_thuc || 'Không hạn'`, hướng dẫn; nút **Chỉnh sửa** & **Ngừng thuốc** chỉ khi `active && !isViewingOther` (`:256-267`).
- Ghi chú cuối trang `:274-281`: "Ngừng thuốc sẽ hủy các lần uống trong tương lai nhưng vẫn giữ nguyên lịch sử đã ghi nhận."

**Trích dẫn:**
```tsx
// (tabs)/thuoc.tsx:71-82
if (isViewingOther) return;
const message = "Ngừng “" + med.ten_thuoc + "”? Các lần uống sắp tới sẽ bị hủy, lịch sử vẫn giữ nguyên.";
if (Platform.OS === "web") { if (typeof window !== "undefined" && window.confirm(message)) void doDiscontinue(med); return; }
Alert.alert("Ngừng thuốc", message, [
  { text: "Hủy", style: "cancel" },
  { text: "Ngừng thuốc", style: "destructive", onPress: () => void doDiscontinue(med) },
]);
```

---

## 16. `mobile/src/app/(tabs)/thong_bao.tsx` — Lịch sử thông báo phân trang & điều hướng tới liều/nhật ký

**Route / mục đích:** `/(tabs)/thong_bao` — dòng thời gian các thông báo đã gửi (nhắc giờ, quá giờ, hoãn, cảnh báo người thân, hỏi thăm sức khỏe, đồng bộ), kèm trạng thái gửi và lỗi phân phối. `PAGE_SIZE = 20` (`:13`); `KIND_META:15-22`; `errorLabel:24-31`; `StyleSheet` `:230`.

**State / hook / store:** `useAuth()` `:34` (`timezone`), `useWindowDimensions()` `:35`, `items`, `total`, `page`, `loading`, `refreshing`, `error` (`:37-42`); `useFocusEffect` `:58-61`; `totalPages`, `failedCount`, `sentCount` (`:63-65`).

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `load` | `:44-56` | `getNotificationHistory({ page, pageSize: 20 })` → `items`, `total`; lỗi → `error` |
| `openItem(item)` | `:67-76` | `loai === 'wellness_check'` → `router.push('/nhat_ky_suc_khoe')`; nếu có `lan_uong_thuoc_id` → `router.push('/lan_uong/' + id + '?returnTo=' + encodeURIComponent('/(tabs)/thong_bao'))` |
| `errorLabel(error)` | `:24-31` | ánh xạ `no_active_device`, `token_invalid`, `FIREBASE_NOT_CONFIGURED`, `DeviceNotRegistered` sang tiếng Việt |
| `onPress` UI | `:82` refresh; `:125` `router.push('/cai_dat')`; `:175` `openItem` (chỉ bật khi `canOpen` `:162`); `:217/:220` đổi trang | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:47` | `getNotificationHistory({ page, pageSize: PAGE_SIZE })` | `GET /notifications?page=&pageSize=` (`diem_cuoi.ts:275`) |

**Luồng & thông báo:**
- 3 thẻ tổng quan: `total`, `sentCount` (trang hiện tại), `failedCount` (trang hiện tại).
- Nếu `failedCount > 0` → `Notice tone="warning"` "Có {failedCount} thông báo chưa gửi thành công..." + nút "Mở cài đặt thông báo" `/cai_dat` (`:120-130`).
- Mỗi entry: icon+nhãn theo `KIND_META`, thời gian `formatDateTime(item.gui_luc, timezone)`, tiêu đề/nội dung, pill **Đã gửi** hoặc `errorLabel(item.loi)`, link "Trả lời"/"Xem chi tiết" nếu `canOpen`.
- Lỗi tải → `StateView state="error" onRetry={load}`; rỗng → trạng thái "Bạn chưa có thông báo nào".

**Trích dẫn:**
```tsx
// (tabs)/thong_bao.tsx:67-76
function openItem(item: NotificationHistoryItem) {
  if (item.loai === "wellness_check") { router.push("/nhat_ky_suc_khoe" as any); return; }
  if (item.lan_uong_thuoc_id) {
    router.push(("/lan_uong/" + item.lan_uong_thuoc_id + "?returnTo=" +
      encodeURIComponent("/(tabs)/thong_bao")) as any);
  }
}
```

---

## 17. `mobile/src/app/(tabs)/van_hanh.tsx` — Cầu nối tab Vận hành → màn Quản trị

**Route / mục đích:** `/(tabs)/van_hanh` — file **1 dòng** tái xuất màn hình quản trị để tab thứ 5 trong `(tabs)/_layout.tsx` trỏ tới cùng component với `/quan_tri`.

**State / hook / store:** Không có (chỉ re-export).

**Hàm xử lý:** Không có (toàn bộ handler nằm trong `quan_tri/index.tsx`).

**API gọi:** Gián tiếp thông qua component được export (`quan_tri/index.tsx`, xem mục 22).

**Luồng & thông báo:** Tab này bị ẩn với `user` thường (`(tabs)/_layout.tsx:150` `href: canAccessOps ? undefined : null`); khi `admin`/`manager` chạm tab, `AdminScreen` chạy với đầy đủ logic phân quyền.

**Trích dẫn:**
```tsx
// (tabs)/van_hanh.tsx:1
export { default } from "../quan_tri";
```

---

## 18. `mobile/src/app/(tabs)/ho_so.tsx` — Hồ sơ cá nhân, menu điều hướng & đăng xuất

**Route / mục đích:** `/(tabs)/ho_so` — thẻ danh tính + badge vai trò, thẻ nhắc liên kết tài khoản khách, 5 mục menu (`MENU:19-25`), liên kết "Quản lý người thân", nút đăng xuất. Component `MenuRow:27-44`; `StyleSheet` `:241`.

**State / hook / store:** `useAuth()` `:47` (`user`, `profile`, `isGuest`, `logout`); `useWindowDimensions()` `:48`; `displayName`, `login` (ẩn email nội bộ y tế, `:51-57`), `initial`, `role`, `roleLabel` (`:58-66`).

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `handleLogout` | `:68-105` | `doLogout`: `await logout()` → `router.dismissAll()` → `router.replace('/chao_mung')`. Nếu `isGuest`: cảnh báo mất dữ liệu, web `window.confirm` → `/lien_ket_tai_khoan`, native `Alert.alert` 3 nút `[Hủy, Liên kết ngay, Vẫn đăng xuất destructive]`. Nếu không phải khách: `window.confirm('Bạn chắc chắn muốn đăng xuất?')` (web) / `Alert.alert('Đăng xuất?', ..., [Hủy, Đăng xuất destructive])` (native) |
| `MenuRow.onPress` | `:30` | `router.push(item.route as any)` |
| `onPress` UI | `:120` `/lien_ket_tai_khoan` (thẻ khách); `:217` `/nguoi_than`; `:229` `handleLogout` | |

**API gọi (gián tiếp):** `:70` `logout()` → `store/xac_thuc.tsx:217-233`: `disablePushNotifications()` → `DELETE /users/devices/unregister` (`diem_cuoi.ts:185`, nếu có token) + `firebaseSignOut()` (`firebase.ts:150`).

**Luồng & thông báo:**
- `MENU`: `/thong_tin_ca_nhan`, `/thong_tin_suc_khoe`, `/nhat_ky_suc_khoe`, `/huong_dan`, `/cai_dat`, chia theo nhóm `profile | care | settings`.
- `roleLabel`: khách → "Tài khoản khách"; `admin` → "Quản trị viên"; `manager` → "Quản lý"; else "Thành viên".
- Đăng xuất tài khoản khách được **chặn mềm** bằng cảnh báo: "Tài khoản khách chưa được liên kết. Nếu đăng xuất, bạn sẽ không thể đăng nhập lại và dữ liệu trên thiết bị này sẽ bị mất. Nên liên kết tài khoản trước khi đăng xuất." Trên web chỉ có 2 lựa chọn (OK → liên kết / Cancel) để tránh bấm nhầm mất dữ liệu (`:78-86`).

**Trích dẫn:**
```tsx
// (tabs)/ho_so.tsx:68-73, :75-93
const doLogout = async () => {
  try { await logout(); } catch {}
  try { router.dismissAll(); } catch {}
  router.replace("/chao_mung" as any);
};
if (isGuest) {
  const guestMessage = "Tài khoản khách chưa được liên kết. Nếu đăng xuất, bạn sẽ không thể đăng nhập lại và dữ liệu trên thiết bị này sẽ bị mất.\n\nNên liên kết tài khoản trước khi đăng xuất.";
  ...
  Alert.alert("Tài khoản khách chưa liên kết", guestMessage, [
    { text: "Hủy", style: "cancel" },
    { text: "Liên kết ngay", onPress: () => router.push("/lien_ket_tai_khoan" as any) },
    { text: "Vẫn đăng xuất", style: "destructive", onPress: () => void doLogout() },
  ]);
```

---

## 19. `mobile/src/app/lan_uong/[id].tsx` — Chi tiết một lần uống & tự thực hiện action từ push

**Route / mục đích:** `/lan_uong/:id` (nhận `action`, `returnTo`) — màn chi tiết liều thuốc, hiển thị trạng thái/hướng dẫn/thời gian xác nhận/hoãn/lý do, 3 nút xác nhận, và **tự chạy action** khi mở từ thông báo đẩy. `StyleSheet` `:260`.

**State / hook / store:**
- `useLocalSearchParams<{ id, action, returnTo }>()` `:15-18` → `doseId`, `actionParam`, `returnToParam`.
- `useAuth()` `:19` (`timezone`, `profile`); `dose`, `loading`, `error`, `busy`, `actionError`, `success`, `reasonOpen`, `handledAction = useRef(false)` (`:21-28`).
- `viewTimezone = dose?.mui_gio ?? timezone`, `canAct = dose?.canAct !== false`, `final = isFinal(dose.trang_thai)` (`:30-32`).
- `snoozeMax = profile?.tuy_chon?.snoozeMax ?? 3`; `snoozeLeft = Math.max(0, snoozeMax - (dose.so_lan_hoan || 0))` (`:33-34`).

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `goBack` | `:36-38` | `router.dismissTo(returnToParam || '/(tabs)')` |
| `load` | `:40-51` | `getDose(doseId)` → `setDose`; lỗi → `setError('Không tìm thấy lần uống')` |
| `snoozeMessage` | `:61-65` | `'Đã hẹn nhắc lại lúc ' + formatDateTime(fresh.hoan_den, viewTimezone)` hoặc `'Đã hẹn nhắc lại sau ít phút'` |
| `run(actionFn, message)` | `:67-80` | `setBusy(true)`, xoá lỗi/c thành công → `actionFn()` → `setSuccess(...)` → `await load()`; catch → `setActionError(...)` |
| `useEffect` reset `handledAction` | `:53-55` | đặt lại khi đổi `doseId` |
| `useEffect` auto-action | `:82-92` | điều kiện `!actionParam || !dose || !canAct || handledAction.current || isFinal(...)` → dừng; đánh dấu đã xử lý; `confirm` → `run(confirmDose...)`, `snooze` → `run(snoozeDose...)`, `cannot`/`cannot_take` → `setReasonOpen(true)` |
| `onPress` UI | `:103` & `:240` `goBack`; `:214` `run(() => confirmDose(...), 'Đã xác nhận uống thuốc')`; `:222` `run(() => snoozeDose(...), snoozeMessage)` (disable khi `snoozeLeft <= 0`); `:232` mở `ReasonDialog`, `:250-254` `onConfirm` → `run(() => cannotTakeDose(dose.id, reason), 'Đã ghi nhận: không thể uống')` | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:44, :74` | `getDose(doseId)` | `GET /doses/:id` (`diem_cuoi.ts:161`) |
| `:86, :214` | `confirmDose(dose.id, newClientRequestId())` | `POST /doses/:id/confirm`, `{ client_request_id }` (`diem_cuoi.ts:165`) |
| `:88, :222` | `snoozeDose(dose.id)` | `POST /doses/:id/snooze` (`diem_cuoi.ts:169`) |
| `:253` | `cannotTakeDose(dose.id, reason)` | `POST /doses/:id/cannot-take`, `{ ly_do_khong_uong }` (`diem_cuoi.ts:173`) |

**Luồng & thông báo:**
1. Nếu `loading` → `StateView state="loading"`; lỗi/không có dose → `StateView state="error" onRetry={load}` (`:94-95`).
2. Nếu `!canAct` → card 👀 "Chỉ xem" (người thân); nếu `final` (`isFinal`) → "Lần uống này đã kết thúc nên không thể thay đổi."; ngược lại hiện 3 nút (`:201-238`).
3. Nút "Nhắc lại sau (N lần còn lại)" bị disable khi `snoozeLeft <= 0`, kèm text "Đã nhắc lại tối đa {snoozeMax} lần cho lần uống này" (`:227`).
4. Thông báo thành công hiển thị inline `Card style={styles.successCard}` (`success`, `:190-194`), lỗi `Card style={styles.errorCard}` (`actionError`, `:195-199`) trừ khi `reasonOpen`; `ReasonDialog` nhận `error={actionError}` (`:249`).
5. Auto-action từ `_layout.tsx:61` (`?action=confirm|snooze|cannot`) chạy **đúng một lần** nhờ `handledAction` ref + kiểm tra `isFinal`, tránh xác nhận trùng khi render lại.

**Trích dẫn:**
```tsx
// lan_uong/[id].tsx:33-34, :82-92
const snoozeMax = profile?.tuy_chon?.snoozeMax ?? 3;
const snoozeLeft = dose ? Math.max(0, snoozeMax - (dose.so_lan_hoan || 0)) : 0;
...
if (!actionParam || !dose || !canAct || handledAction.current || isFinal(dose.trang_thai)) return;
handledAction.current = true;
if (actionParam === 'confirm') void run(() => confirmDose(dose.id, newClientRequestId()), 'Đã xác nhận uống thuốc');
else if (actionParam === 'snooze') void run(() => snoozeDose(dose.id), snoozeMessage);
else if (actionParam === 'cannot' || actionParam === 'cannot_take') setReasonOpen(true);
```

---

## 20. `mobile/src/app/thuoc/[id].tsx` — Sửa thuốc & đồng bộ lịch uống (schedules)

**Route / mục đích:** `/thuoc/:id` — chỉnh sửa thông tin thuốc và danh sách giờ uống, đồng bộ `updateMedication` + `updateSchedule` + `addSchedule` + `removeSchedule`; thuốc đã ngừng chỉ xem. `StyleSheet` `:398`.

**State / hook / store:**
- `useLocalSearchParams<{ id: string }>()` `:36-37` → `medId`.
- `med`, `loading`, `saving`, `error`, `serverError` (`:39-43`); form `name`, `imageUrl`, `dosageText`, `instructions`, `startDate`, `endDate`, `times: TimeEntry[]`, `originalTimes` (`:45-53`), `errors: Record<string,string>`, `imageUploading`, `imageError` (`:53-55`).
- `loadedRef`, `newKeyRef` (`:57-58`) tạo key `new-${n}` cho giờ mới; `isActive = med.trang_thai === 'active'` (`:230`).

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `pickAndUploadImage` | `:60-85` | chỉ khi `med?.trang_thai === 'active'`; xin quyền thư viện → `launchImageLibraryAsync` → `uploadMedicationImage(uri)` → `setImageUrl` |
| `load` | `:87-110` | `getMedication(medId)` → điền form; lọc `schedules` có `trang_thai === 'active'`, sort theo `gio_uong`, cắt 5 ký tự `HH:MM`; lưu `originalTimes` + `times` |
| `updateTime` / `addTime` / `removeTime` | `:118-129` | chỉnh giờ / thêm `{key:'new-N', time:''}` / xoá giờ |
| `scheduleChanged` | `:131-139` | so sánh độ dài & từng `{id, time}` với `originalTimes` |
| `save` | `:141-195` | `updateMedication` → với mỗi `times`: nếu có `entry.id` và giờ đổi → `updateSchedule`; nếu không có `id` → `addSchedule`; sau đó với mỗi `orig` không còn trong `keptIds` → `removeSchedule`; thành công → web `window.alert('Đã lưu thay đổi thuốc.')` + `router.dismissTo('/(tabs)/thuoc')` |
| `handleSubmit` | `:197-225` | chuẩn hoá `H:MM` → `0H:MM`; `validateMedicationForm`; nếu `scheduleChanged()` → hỏi xác nhận `window.confirm` (web) / `Alert.alert('Đổi lịch uống', ..., [Hủy, Lưu thay đổi])` → `save()`; nếu không đổi lịch → `save()` trực tiếp |
| `onPress` UI | `:237` back `router.dismissTo('/(tabs)/thuoc')`; `:284` xoá ảnh; `:299` chọn ảnh; `:309` dán URL; `:340` xoá giờ; `:347` thêm giờ; `:384` **Lưu thay đổi** (`disabled={saving \|\| !isActive}`); `:389` quay lại | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:78` | `uploadMedicationImage(uri)` | `POST ${API_BASE}/uploads/medication-image` (`diem_cuoi.ts:229`, ≤8MB) |
| `:91, :115` | `getMedication(medId)` | `GET /medications/:id` (`diem_cuoi.ts:97`) |
| `:146-153` | `updateMedication(medId, {...})` | `PATCH /medications/:id` (`diem_cuoi.ts:114`) |
| `:161-166` | `updateSchedule(entry.id, { gio_uong, quy_tac_lap:'daily', hieu_luc_tu, hieu_luc_den })` | `PUT /medications/schedules/:id` (`diem_cuoi.ts:145`) |
| `:169-174` | `addSchedule(medId, {...})` | `POST /medications/:id/schedules` (`diem_cuoi.ts:131`) |
| `:180` | `removeSchedule(orig.id)` | `DELETE /medications/schedules/:id` (`diem_cuoi.ts:138`) |

**Validate & luồng:**
- `validateMedicationForm({ name, times, startDate, endDate })` (`utils/xac_thuc_du_lieu.ts`) → lỗi hiển thị tại `errors.name` (`:270`), `errors.times` (`:336`), `errors.startDate` (`:367`), `errors.endDate` (`:375`).
- Nếu `scheduleChanged()` → cảnh báo "thay đổi sẽ áp dụng cho các lần uống sắp tới; lịch sử đã uống giữ nguyên" trước khi gọi `save()`.
- Lỗi API → `setServerError(e?.message || 'Không lưu được — kiểm tra kết nối và thử lại')` (`:191`), hiển thị `:382`.
- Khi `!isActive`: `TimeField disabled`, `DateField disabled`, ẩn nút chọn/đổi ảnh, ẩn nút xoá giờ & thêm giờ, nút lưu bị disable, hiện "Thuốc đã ngừng — chỉ xem thông tin." (`:251-352`, `:384-387`).

**Trích dẫn:**
```tsx
// thuoc/[id].tsx:155-181
for (const entry of times) {
  const hhmm = /^\d{1}:\d{2}$/.test(t) ? `0${t}` : t;
  if (entry.id) {
    const orig = originalTimes.find((o) => o.id === entry.id);
    if (orig && orig.time !== hhmm) await updateSchedule(entry.id, { gio_uong: hhmm, quy_tac_lap: 'daily', hieu_luc_tu: startDate.trim(), hieu_luc_den: endDate.trim() || null });
  } else await addSchedule(medId, { gio_uong: hhmm, ... });
}
const keptIds = new Set(times.filter((t) => t.id).map((t) => t.id));
for (const orig of originalTimes) if (!keptIds.has(orig.id)) await removeSchedule(orig.id);
```
```tsx
// thuoc/[id].tsx:212-222
if (scheduleChanged()) {
  Alert.alert('Đổi lịch uống', 'Thay đổi sẽ áp dụng cho các lần uống sắp tới; lịch sử đã uống giữ nguyên.', [
    { text: 'Hủy', style: 'cancel' }, { text: 'Lưu thay đổi', onPress: () => void save() },
  ]);
  return;
}
```

---

## 21. `mobile/src/app/quan_tri/_layout.tsx` — Stack layout cho khu vực quản trị

**Route / mục đích:** `/quan_tri` layout — bọc màn quản trị trong `Stack` không có header (`headerShown: false`) để màn tự vẽ header riêng.

**State / hook / store:** Không có.

**Hàm xử lý:** Không có.

**API gọi:** Không có.

**Luồng & thông báo:** Được dùng cả khi vào trực tiếp `/quan_tri` lẫn khi đi qua tab `/(tabs)/van_hanh` (re-export); không có validate hay thông báo.

**Trích dẫn:**
```tsx
// quan_tri/_layout.tsx:1-5
import { Stack } from "expo-router";
export default function AdminLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
```

---

## 22. `mobile/src/app/quan_tri/index.tsx` — Trung tâm quản trị / vận hành hệ thống

**Route / mục đích:** `/quan_tri` (và `/(tabs)/van_hanh`) — 3 tab: `Tổng quan` (KPI, cần xử lý, hoạt động gần đây), `Người dùng` (tìm kiếm, lọc, phân trang, khóa/mở, đổi vai trò, xóa vĩnh viễn), `Hoạt động tài khoản` (danh sách thiết bị). Phân quyền `admin` vs `manager`. Component phụ `Panel:792-804`, `KpiLine:806-824`, `ProgressBar:826-833`, `Legend:835-842`, `Chip:844-852`, `Badge:854-861`, `EmptyBox:863-870`, `AuditRow:872-892`, `DetailRow:894-901`, `Metric:903-910`, `UserCard:912-972`, `SimpleModal:974-985`; `StyleSheet` `:990`; `PAGE_SIZE = 10` (`:42`).

**State / hook / store:**
- `useNavigation()`, `useWindowDimensions()` → `isDesktop >= 1100`, `isTablet 700..1099`, `isWide >= 900` (`:196-203`).
- `useAuth()` `:205-209` → `role`, `selfId`, `isAdmin = role === 'admin'`, `canAccess = role === 'admin' || role === 'manager'`.
- Dữ liệu: `summary`, `users`, `auditLogs`, `devices`, `loading`, `loadingUsers`, `refreshing`, `error`, `notice`, `lastUpdated` (`:211-222`).
- Bộ lọc: `searchInput`, `q`, `page`, `userFilter: 'all'|'active'|'locked'|'staff'`, `expandedId` (`:224-228`).
- Modal & thao tác: `busy`, `modalError`, `lockTarget`, `roleTarget`, `nextRole`, `deleteTarget`, `deleteConfirm` (`:230-236`); `tabs:421-426`; `filterChips:428-433`; `visibleUsers` `:313-324`.

**Hàm xử lý:**
| Hàm | Dòng | Hành động |
|---|---|---|
| `goBack` | `:238-244` | `navigation.canGoBack() ? navigation.goBack() : router.replace('/(tabs)')` |
| `loadOverview` | `:248-262` | `Promise.allSettled([getAdminSummary(), getAdminAuditLogs(20), getAdminDevices(30)])`; nếu tất cả reject → `setError(errorMessage(...))`; else `setLastUpdated(new Date())` |
| `loadUsers` | `:264-273` | `getAdminUsers({ q: q \|\| undefined, page, pageSize: 10 })` |
| `reloadAll` | `:275-279` | `Promise.allSettled([loadOverview(), loadUsers()])` |
| `useEffect` | `:281-289` | chỉ chạy khi `canAccess`: mount tải overview, mỗi đổi `q`/`page` tải users |
| `refreshNow` | `:328-331` | `setRefreshing(true); reloadAll()` |
| `submitSearch` / `clearSearch` / `jumpTo` | `:333-349` | đặt `q = searchInput.trim()`, `page = 1`; xoá bộ lọc; chuyển tab + filter |
| `openLock` / `openRole` / `openDelete` | `:351-366` | mở modal tương ứng, reset `modalError`, `nextRole` hoặc `deleteConfirm` |
| `confirmLock` | `:368-378` | `setAdminUserDisabled(lockTarget.id, !lockTarget.disabled)` → `setNotice('Đã khóa/mở khóa tài khoản ...')` → `reloadAll()` |
| `submitRole` | `:380-389` | `setAdminUserRole(roleTarget.id, nextRole)` → `setNotice('Đã đổi vai trò ... thành "..."')` → `reloadAll()` |
| `confirmDelete` | `:391-401` | **bắt buộc `deleteConfirm.trim() === 'XÓA'`** → `setModalError('Vui lòng nhập XÓA để xác nhận.')` nếu sai; else `deleteAdminUser(id)` → notice `'Đã xóa vĩnh viễn tài khoản ...'` → `reloadAll()` |
| `errorMessage` | `:167-170` | `403` → `'Tài khoản của bạn không có quyền thực hiện thao tác này.'` |
| `onPress` UI | `:448` `goBack`; `:473` `refreshNow`; `:486` đổi tab; `:554/:569` `jumpTo`; `:590` `setTab('activity')`; `:608/:610/:611` tìm/xoá lọc; `:622` `setUserFilter`; `:645-648` `UserCard` toggle/lock/role/delete; `:656/:661` phân trang; `:741/766/780` Huỷ; `:742` `confirmLock`; `:754` chọn `nextRole`; `:767` `submitRole` (disable khi `nextRole === roleTarget.vai_tro`); `:781` `confirmDelete` | |

**API gọi:**
| Dòng | Hàm service | Endpoint chính xác |
|---|---|---|
| `:250` | `getAdminSummary()` | `GET /admin/summary` (`diem_cuoi.ts:330`) |
| `:251` | `getAdminAuditLogs(20)` | `GET /admin/audit-logs?limit=20` (`:354`) |
| `:252` | `getAdminDevices(30)` | `GET /admin/devices?limit=30` (`:358`) |
| `:267` | `getAdminUsers({ q, page, pageSize: 10 })` | `GET /admin/users?q=&page=&pageSize=` (`:334`) |
| `:373` | `setAdminUserDisabled(lockTarget.id, nextDisabled)` | `PATCH /admin/users/:id/status`, `{ disabled }` (`:338`) |
| `:384` | `setAdminUserRole(roleTarget.id, nextRole)` | `PATCH /admin/users/:id/role`, `{ vai_tro }` (`:342`) |
| `:396` | `deleteAdminUser(deleteTarget.id)` | `DELETE /admin/users/:id` (`:346`) |

> Lưu ý: `getAdminNotifications()` (`GET /admin/notifications?limit=`, `diem_cuoi.ts:349-351`) được import ở `:19-27` nhưng **không được gọi** trong màn này.

**Phân quyền & luồng chi tiết:**
- **Chặn truy cập `:405-417`**: nếu `!canAccess` → màn "Khu vực vận hành" + `Notice tone="error"` "Tài khoản của bạn không có quyền truy cập khu vực này." + nút "Về trang chủ" `router.replace('/(tabs)')`.
- **Quyền trong `UserCard:919, 956-969`**:
  - `canLock = isAdmin ? !isSelf : u.vai_tro === "user"` → `manager` chỉ khoá/mở được user thường, không đụng vào manager/admin, và không khoá chính mình; `admin` khoá được mọi người trừ chính mình.
  - Nút **Đổi vai trò** & **Xóa tài khoản** chỉ hiện khi `isAdmin && !isSelf` (xoá thêm điều kiện `u.vai_tro === 'user'`).
  - Nếu `!isAdmin && u.vai_tro !== 'user'` → text "Chỉ quản trị viên mới thao tác được tài khoản quản lý/quản trị."
- **Modal xoá `:771-783`**: `Notice tone="error"` cảnh báo không hoàn tác, xoá cả thuốc/lịch/lịch sử/thiết bị/kết nối; ô `Input` `autoCapitalize="characters"` phải nhập đúng chữ `"XÓA"`; nút "Xác nhận xóa" disable khi chưa khớp.
- **Modal đổi vai trò `:748-769`**: 3 lựa chọn `user`/`manager`/`admin` kèm `ROLE_DESC:105-109`; nút "Lưu vai trò" disable nếu chọn vai trò cũ.
- **Tổng quan**: 3 thẻ nhanh `summary.users`, `summary.activeDevices`, `summary.failedNotifications24h`; panel "Cần xử lý" (`attentionItems:295-301` chỉ tạo mục khi `summary.disabledUsers > 0`, bấm `jumpTo('users','locked')`); panel Tài khoản/Thuốc & kết nối/Gửi thông báo; "Hoạt động gần đây" 4 `AuditRow` + "Xem tất cả".
- **Hoạt động tài khoản `:667-726`**: 2 số đếm thiết bị active/tổng; mỗi thiết bị hiển thị tên, SĐT, badge "Đang hoạt động"/"Đã đăng xuất / ngừng", nền tảng `Android|iOS|Web` + `trinh_duyet`, `bat_thong_bao`, thời gian hoạt động gần nhất.
- Mọi lỗi trong modal hiển thị `modalError`; mọi thao tác thành công hiển thị `notice` (`Notice tone="success"`, `:506`).

**Trích dẫn:**
```tsx
// quan_tri/index.tsx:391-401
if (deleteConfirm.trim() !== "XÓA") { setModalError("Vui lòng nhập XÓA để xác nhận."); return; }
setBusy(true); setModalError(null); setNotice(null);
try {
  await deleteAdminUser(deleteTarget.id);
  setNotice(`Đã xóa vĩnh viễn tài khoản ${displayName(deleteTarget)}.`);
  setDeleteTarget(null); setDeleteConfirm("");
  await reloadAll();
} catch (err) { setModalError(errorMessage(err)); } finally { setBusy(false); }
```
```tsx
// quan_tri/index.tsx:919, :962-967
const canLock = isAdmin ? !isSelf : u.vai_tro === "user";
...
{isAdmin && !isSelf ? <Button ... onPress={onRole}>Đổi vai trò</Button> : null}
{isAdmin && !isSelf && u.vai_tro === "user" ? <Button ... onPress={onDelete}>Xóa tài khoản</Button> : null}
```

---

## 23. Tổng hợp luồng xuyên màn hình & các điểm cần lưu ý

1. **Khởi động & phân quyền:** `/` (`index.tsx`) → `AuthProvider` tải `GET /users/me` (fallback `POST /users/me/sync` khi 401/404) → chưa có user `/chao_mung`, có user `/(tabs)`; tab `van_hanh` chỉ bật cho `admin`/`manager`, và `quan_tri/index.tsx:405` chặn lần 2.
2. **Vòng đời một liều thuốc:** `them_thuoc` (`POST /medications`) sinh `schedules daily` → backend tạo liều → `/(tabs)` (`GET /doses/today`) & `/(tabs)/lich_uong` (`GET /doses?date=`, `GET /doses/range`) → xác nhận `POST /doses/:id/confirm` với `client_request_id` (chống trùng) hoặc `POST /doses/:id/snooze` (giới hạn `snoozeMax` 1–5, mặc định 3) hoặc `POST /doses/:id/cannot-take` kèm `ly_do_khong_uong` → `scheduleLocalWellnessCheck` sau 10 phút → `POST /health-logs` sinh bản ghi → `/nhat_ky_suc_khoe` `PATCH /health-logs/:id`.
3. **Deep-link thông báo:** `_layout.tsx` → `wellness_check` + nút nhanh → `/nhat_ky_suc_khoe?logId=&answer=` (auto-answer); `doseId` + `action` → `/lan_uong/:id?action=...` (auto-execute 1 lần); fallback `/(tabs)`. Trên Expo Go dùng thông báo cục bộ + `DueBanner` + poll `GET /family/alerts` 45s thay push từ xa.
4. **Chế độ xem người thân (chỉ xem):** `nguoi_than` → `/(tabs)/lich_uong?ownerId=` / `/(tabs)/thuoc?ownerId=` → `useOwnerView()` gọi `GET /family/connections`; mọi nút thay đổi đều bị ẩn/disable (`lich_uong.tsx:194-196`, `thuoc.tsx:72`, `lan_uong/[id].tsx:31`, `201-205`).
5. **Xử lý lỗi nhất quán:** `apiFetch` (`api.ts:54`) ném `ApiError` kèm thông điệp chỉ định kiểm tra `API_BASE`, được各地区 hiển thị bằng `Alert.alert`, `Notice tone="error"`, `StateView state="error" onRetry` hoặc inline text đỏ; web dùng `window.alert`/`window.confirm` thay `Alert.alert` ở nhiều màn hình.
6. **Không có file nào bị thay đổi** trong quá trình phân tích này.

---

# PHẦN V — QUY TRÌNH TỪNG CHỨC NĂNG (END-TO-END)

Mỗi luồng dưới đây đi theo chuỗi **UI → service → API → middleware → route → service backend → DB / Firebase / SMTP → ngược lại**, kèm đường dẫn và số dòng để đối chiếu trực tiếp.

---

## F1. Khởi động ứng dụng & đồng bộ hồ sơ

1. **Backend** (`backend/src/may_chu.ts:11-20`): `import 'dotenv/config'` → `await initDb()` (`models/index.ts:1-5` → `config/ket_noi_db.ts:4-13`, bật `mongoose.set('translateAliases', true)`) → `startJobs()` (`jobs/lap_lich.ts:6-25`) → `createApp()` (`ung_dung.ts:19-59`) → `app.listen(env.PORT, '0.0.0.0')`.
2. **Mobile** (`mobile/index.ts:1` → `mobile/src/app/_layout.tsx:97-110`): bọc `SafeAreaProvider` → `FontScaleProvider` (`store/co_chu.tsx:16-38`) → `AuthProvider` (`store/xac_thuc.tsx`) → `NotificationListeners` (`:75-95`).
3. `AuthProvider` đăng ký `onAuthChange` (`store/xac_thuc.tsx:55-71`, nguồn `services/firebase.ts:220-240`):
   - Có Firebase user → `loadProfile()` → `registerDevicePushToken()` → `initializing = false`.
   - `loadProfile()` (`:32-53`) gọi `GET /users/me` (`diem_cuoi.ts:52-54`); nếu `401/404` → `POST /users/me/sync` (`diem_cuoi.ts:56-65`).
4. Backend `authMiddleware` (`backend/src/middlewares/xac_thuc.ts:37-76`) gắn `req.user` nếu token hợp lệ; `POST /users/me/sync` chỉ cần `requireFirebaseAuthMiddleware` (`:79-85`) rồi tạo bản ghi `NguoiDung` với `ngay_sinh` mặc định & `firebase_uid` (`routes/nguoi_dung.ts:164-207`).
5. `mobile/src/app/index.tsx:9-21`: `initializing` → spinner; `!user` → `/chao_mung`; có user → `/(tabs)`.

---

## F2. Đăng ký, đăng nhập, xác minh email, khách, liên kết tài khoản

### F2.1 Đăng ký email/SĐT
`chao_mung.tsx:236-265` validate → `:267-292` gọi `register()` (`store/xac_thuc.tsx:127-153`):
1. `firebaseSignUp(identifier, password)` (`services/firebase.ts:80-87`) — SĐT được đổi thành `<sdt>@med.local` qua `toFirebaseEmail()` (`:69-73`) + `phoneToInternalEmail` (`backend/src/utils/ho_so.ts:31-33`).
2. `requestVerificationEmail()` best-effort (`store/xac_thuc.tsx:137`, `catch {}` tại `:138-140`) → `POST /users/me/send-verification-email` (`diem_cuoi.ts:78-83`):
   - `backend/src/routes/nguoi_dung.ts:306-330` → kiểm tra `isMailConfigured()` (`services/dich_vu_email.ts:82-84`) → `getFirebaseUserByUid` (`config/firebase.ts:138-148`) → bỏ qua `@med.local` / đã xác minh → `generateVerificationLink(email, env.APP_PUBLIC_URL)` (`config/firebase.ts:150-155`) → `sendVerificationEmailMail(email, link)` (`services/dich_vu_email.ts:58-68`, đọc `templates/xac-minh-email.html` và gửi qua Nodemailer `getTransporter()` `:11-33`).
3. `syncProfile(extra)` → `POST /users/me/sync` (`routes/nguoi_dung.ts:164-207`) → `router.replace('/(tabs)')` (`chao_mung.tsx:288`).

### F2.2 Đăng nhập / Google / khách / liên kết
- `login` (`store/xac_thuc.tsx:81-94`): `firebaseSignIn` → `loadProfile()` → đăng ký push.
- `loginWithGoogle` (`:96-125`): chỉ web (`firebase.ts:125-148`), nếu đang khách thì `linkWithPopup` giữ nguyên UID.
- `startGuest` (`:155-180`): `signInAnonymously` (`firebase.ts:94-97`) + `syncProfile({})`; lỗi → đăng xuất để tránh nửa vời.
- `linkGuestAccount` (`:182-215`): `firebaseLinkGuestToAccount` (`firebase.ts:103-115`, `linkWithCredential` giữ UID) → gửi mail xác minh best-effort → `syncProfile` → cập nhật UI qua `lien_ket_tai_khoan.tsx:34-53`.

### F2.3 Gửi lại mail & làm mới trạng thái xác minh
- Banner `mobile/src/app/(tabs)/_layout.tsx:11-64` hiện khi `!user.emailVerified && user.email && !isInternalMedEmail(user.email)` (`:18`).
- Nút **Gửi lại email** (`:20-32`, `:54-56`) → `resendVerification` (`store/xac_thuc.tsx:235-244`) → `POST /users/me/send-verification-email`.
- Nút **Tôi đã xác minh** (`:34-44`, `:57-59`) → `reloadUser` (`:246-263`) → `reloadCurrentUser()` (`firebase.ts:167-177`) → `setUser({...})` object mới để React re-render.
- Backend đồng bộ `emailVerified` sang `NguoiDung.thoi_gian_xac_minh_email` trong `authMiddleware` (`middlewares/xac_thuc.ts:53-59`).

### F2.4 Quên mật khẩu
- `chao_mung.tsx:222-234` → `sendPasswordReset()` (`store/xac_thuc.tsx:265-273` → `firebase.ts:157-165`, chặn `@med.local`, gọi `sendPasswordResetEmail` của Firebase).

---

## F3. Tạo thuốc, lịch uống & sinh các lần uống

1. **UI** `mobile/src/app/them_thuoc.tsx:73-111`: chuẩn hoá giờ `H:MM` → `0H:MM` → `validateMedicationForm` (`utils/xac_thuc_du_lieu.ts`) → `createMedication({ ..., schedules: times.map(t => ({ gio_uong: t, quy_tac_lap: 'daily' })) })` (`diem_cuoi.ts:100-102`).
2. **Ảnh (tuỳ chọn)**: `pickAndUploadImage` (`them_thuoc.tsx:35-59`) → `uploadMedicationImage` (`diem_cuoi.ts:188-239`, FormData `file`, `Bearer`, ≤ 8MB) → `POST /api/v1/uploads/medication-image` (`routes/tai_len.ts:34-59`, Multer lưu vào `backend/uploads/`, trả `/uploads/...`).
3. **Backend** `POST /api/v1/medications` (`routes/thuoc.ts:89-137`): `requireAuthMiddleware` + `resolveOwnerAccess(req, { manage: true })` khi có `?ownerId=` → `createSchema.parse` → tạo `Thuoc` + `LichUongThuoc` + `PhienBanLich` (snapshot) → gọi `generateUpcomingDoses` ngay (`services/dich_vu_lan_uong.ts:170-220`) để không phải đợi cron 00:00.
4. **Sinh lần uống**: `generateUpcomingDoses` duyệt `d = 0..ceil(days)` (mặc định 7 ngày), kiểm tra `hieu_luc_tu <= ymd <= hieu_luc_den`, tính `scheduledAt = localDateTimeToUtc(ymd, gio_uong, tz)` (`utils/thoi_gian.ts:57-65`), bỏ qua quá khứ, `LanUongThuoc.create({ ..., phien_ban_lich: schedule.phien_ban_hien_tai })`; duplicate bị unique index chặn → `skipped++` (`dich_vu_lan_uong.ts:188-216`, trích dẫn ở Phần I mục cron).
5. **Cron nền**: `jobs/lap_lich.ts:20-24` chạy `0 0 * * *` mỗi ngày để bổ sung 7 ngày tiếp theo.

---

## F4. Vòng đời một lần uống: nhắc → xác nhận / hoãn / báo không uống

1. **Xem lịch**: `/(tabs)/index.tsx:187-196` (`GET /doses/today`, `routes/lan_uong_thuoc.ts:67-91`), `/(tabs)/lich_uong.tsx` (`GET /doses?date=` `:93-116`, `GET /doses/range` `:155-206`), `/lan_uong/[id].tsx` (`GET /doses/:id` `:208-232`).
2. **Xác nhận**: `handleConfirm` (`(tabs)/index.tsx:259-274`) / `BannerDenGio.tsx:57-58` / `lan_uong/[id].tsx` → `confirmDose(id, newClientRequestId())` (`diem_cuoi.ts:164-166`) → `POST /doses/:id/confirm` `{ client_request_id }` (`routes/lan_uong_thuoc.ts:118-129`) → `services/dich_vu_lan_uong.ts:18-61`: `findOneAndUpdate` atomic + idempotent theo `client_request_id`, gắn `xac_nhan_tre` nếu xác nhận muộn cùng ngày địa phương, `writeAudit('confirm')`.
3. **Hoãn (snooze)**: `POST /doses/:id/snooze` (`routes/lan_uong_thuoc.ts:131-138`) → `snoozeDose` (`dich_vu_lan_uong.ts:78-120`): đọc `readSnoozeSettings(user.tuy_chon)` (`utils/tuy_chon.ts:30-38`, mặc định 10 phút × 3 lần), kiểm tra `so_lan_hoan >= max`, `snoozeDenyReason` (không khác ngày địa phương, không quá 30 phút sau giờ dự kiến), đặt `trang_thai:'snoozed'`, `hoan_den = now + minutes`, `$inc so_lan_hoan`.
4. **Báo không uống**: `HoiLyDo.tsx` → `POST /doses/:id/cannot-take` `{ ly_do_khong_uong }` (`routes/lan_uong_thuoc.ts:140-153`) → `cannotTakeDose` (`dich_vu_lan_uong.ts:122-145`), validate lý do 1–500 ký tự, lưu `cannot_take`, gửi push cảnh báo người thân (`firebasePushSender`, `routes/lan_uong_thuoc.ts:149-152`).
5. **Sau xác nhận (mobile)**: gọi `scheduleLocalWellnessCheck(target)` (`(tabs)/index.tsx:265`, `nhac_cuc_bo.ts:193-208`, hẹn 10 phút trên Expo Go) — bản chính thức do backend cron tạo `NhatKySucKhoe` (xem F5).

---

## F5. Cron chuyển trạng thái & hệ thống thông báo

`backend/src/jobs/lap_lich.ts:6-25` đăng ký 3 lịch `node-cron` (tắt bằng `ENABLE_CRON=false`):

| Lịch | Hàm | File / dòng | Tác dụng |
|---|---|---|---|
| `* * * * *` | `transitionOverdueAndMissed()` | `services/dich_vu_lan_uong.ts:147-163` | `pending` quá `15'` → `overdue`; `pending/snoozed/overdue` quá `30'` → `missed` |
| `* * * * *` | `processDueNotifications({ sender: firebasePushSender })` | `services/dich_vu_thong_bao.ts:805-929` | Quét 10 nhóm liều đến hạn, gửi 5 loại push |
| `0 0 * * *` | `generateUpcomingDoses(7, tz)` | `services/dich_vu_lan_uong.ts:170-220` | Sinh 7 ngày liều tiếp theo |

Luồng gửi push (`dich_vu_thong_bao.ts`):
- `firebasePushSender` (`:172-186`) tách token `Expo(nent)?PushToken[...]` → `sendViaExpo` (`:90-122`, `https://exp.host/--/api/v2/push/send`), còn lại → `sendViaFcm` (`:124-165`, `messaging.sendEachForMulticast`).
- `sendPushToTokens` (`:447-557`): chống trùng `alreadySent`, retry tối đa 3 lần (`RETRY_BACKOFF_MS = [1000, 5000, 15000]`), đánh dấu token invalid (`ThietBi.trang_thai='invalid'`), ghi `NhatKyThongBao` (`:521-529`) + `LichSuThongBao` qua `recordNotificationHistory` (`:358-396`), set `thoi_gian_nhac` nếu `markReminded`.
- 5 hàm nghiệp vụ: `notifyDoseReminder` (`:598-611`), `notifyDoseSnooze` (`:614-630`), `notifyDoseOverdue` (`:633-643`), `notifyRelativeAlert` (`:654-722`, bỏ qua **chỉ** khi `confirmed`, gửi cho kết nối active có `quyen.canh_bao_nguoi_than`), `notifyDoseWellnessCheck` (`:732-785`, **tạo `NhatKySucKhoe` upsert trước** `:755-774` rồi gửi push).
- **3 chế độ nhận thông báo ở mobile** (`mobile/src/services/thong_bao.ts:102-186`):
  1. **Expo Go**: không push từ xa → local notification (`nhac_cuc_bo.ts:24-28` bật, `scheduleDoseReminders` `:96-147`, `BannerDenGio.tsx`, poll `useCanhBaoNguoiThan.ts` 45s `/family/alerts`).
  2. **EAS build (APK/dev/preview)**: `getExpoPushTokenAsync({ projectId })` (fallback Android `getDevicePushTokenAsync()`) → `POST /users/devices/register`.
  3. **Web/PWA**: `webPush.web.ts:185-314` (VAPID + `/sw.js` + `localStorage` token) → FCM Web Push.
- **Deep link khi chạm thông báo**: `mobile/src/app/_layout.tsx:13-73` (`wellness_check` → `/nhat_ky_suc_khoe?logId=&answer=`; `doseId/url` → `/lan_uong/:id?action=`; fallback `/(tabs)`); Web SW `mobile/public/sw.js:52-131`.

---

## F6. Hỏi thăm sức khỏe & trả lời

1. `notifyDoseWellnessCheck` (`dich_vu_thong_bao.ts:732-785`) chạy sau `thoi_gian_xac_nhan + WELLNESS_CHECK_AFTER_MINUTES` (mặc định 10'), tạo `NhatKySucKhoe` `{ loai:'wellness_check', cau_hoi, cau_tra_loi:null }` (`:755-774`) rồi gửi push `categoryId:'wellness_check'` kèm `healthLogId` (`:275-298`).
2. Chạm nút nhanh trên notification (`_layout.tsx:38-50`) → `/nhat_ky_suc_khoe?logId=...&answer=...` → `nhat_ky_suc_khoe.tsx:56-84` tự `PATCH /health-logs/:id` một lần (`autoAnswerKeyRef` chống trùng).
3. Trả lời tay trong `HealthLogCard` (`nhat_ky_suc_khoe.tsx:222-237`): 5 lựa chọn `good|tired|dizzy|unwell|other` + ghi chú ≤ 500 → `PATCH /api/v1/health-logs/:id` (`routes/nhat_ky_suc_khoe.ts:66-91`).
4. Danh sách phân trang: `GET /health-logs?page=&pageSize=20` (`:34-64`).

---

## F7. Kết nối người thân, quyền truy cập & cảnh báo

1. **Tạo mã mời**: `nguoi_than.tsx:111-129` → `POST /family/invites` (`routes/nguoi_than.ts:26-57`, rate limit 5/phút, lưu **hash SHA-256** `code_hash`, hạn 15 phút, `Share.share`).
2. **Chấp nhận mã**: `nguoi_than.tsx:131-148` → `POST /family/invites/:code/accept` (`routes/nguoi_than.ts:59-107`, kiểm tra hash/hạn/trạng thái → tạo `KetNoiNguoiThan` active với `quyen: { xem_lich: true, quan_ly_thuoc: false, canh_bao_nguoi_than: true }`).
3. **Danh sách & quyền**: `GET /family/connections` (`:109-144`), `PATCH /family/connections/:id/permissions` (`:235-267`, optimistic update + rollback tại `nguoi_than.tsx:150-185`), `DELETE /family/connections/:id` (`:269-284`).
4. **Xem hộ (chỉ đọc)**: `useXemChuSoHuu.ts:14-50` đọc `?ownerId=` → backend `resolveOwnerAccess` (`middlewares/truy_cap_nguoi_than.ts:27-60`) kiểm tra `KetNoiNguoiThan` active + `quyen.xem_lich`; màn hình `/(tabs)/lich_uong.tsx:194-196`, `/(tabs)/thuoc.tsx:72`, `/lan_uong/[id].tsx:31,201-205` ẩn/disable nút thay đổi.
5. **Cảnh báo**: `GET /family/alerts` (`routes/nguoi_than.ts:146-233`) đọc `LichSuThongBao` `loai:'relative_alert'`; `nguoi_than.tsx:382-437` hiển thị tối đa 8 mục; trên Expo Go `useCanhBaoNguoiThan.ts:19-83` poll 45s + AsyncStorage mốc `gui_luc` → `notifyRelativeAlertLocal`.

---

## F8. Hồ sơ cá nhân, thông tin sức khỏe & cài đặt

- **Hồ sơ**: `thong_tin_ca_nhan.tsx:35-70` → `PATCH /users/me` (`routes/nguoi_dung.ts:219-230`, validate `ho_ten`, `ngay_sinh`, `mui_gio`, `so_dien_thoai`, `dia_chi`).
- **Thông tin sức khỏe**: `thong_tin_suc_khoe.tsx:202-242` → `PATCH /users/me` (nhúng `thong_tin_suc_khoe`: giới tính, cân nặng, chiều cao, huyết áp, nhịp tim, đường huyết, ghi chú; validate backend tại `routes/nguoi_dung.ts:60-130`); tính BMI & cảnh báo tham khảo tại `thong_tin_suc_khoe.tsx:48-99`.
- **Cỡ chữ**: `co_chu.tsx:16-38` + `utils/co_chu.ts` lưu AsyncStorage `'fontScale'`, áp dụng qua `Chu.tsx`/`Nut.tsx`/`TruongNhap.tsx`.
- **Nhắc lại (M08)**: `cai_dat.tsx:109-130` → `PATCH /users/me/notification-settings` (`routes/nguoi_dung.ts:232-253`, kẹp 5–30 phút × 1–5 lần; đọc ngược bằng `readSnoozeSettings` `utils/tuy_chon.ts:30-38`).
- **Bật push + gửi thử**: `cai_dat.tsx:132-251` → `enablePushNotifications` → `POST /users/devices/register`; `POST /notifications/test` (`routes/thong_bao.ts:165-219`, không ghi lịch sử push).
- **Đổi mật khẩu**: `cai_dat.tsx:267-297` → `changeOwnPassword` (`firebase.ts:183-213`, `reauthenticateWithCredential` + `updatePassword`, **không qua REST backend**).

---

## F9. Lịch sử, thống kê & thông báo

- `GET /api/v1/history` (`routes/lich_su.ts:15-67`) → `BangLichSu.tsx` / `/(tabs)/thong_bao.tsx`.
- `GET /api/v1/doses/range?from=&to=` (`routes/lan_uong_thuoc.ts:155-206`) → thống kê theo **ngày địa phương** (`utils/thoi_gian.ts:1-75`), hiển thị trên `/(tabs)/index.tsx:232-257`.
- `GET /api/v1/notifications` (`routes/thong_bao.ts:107-159`) → `LichSuThongBao` phân trang, hiển thị `/(tabs)/thong_bao.tsx` & `FamilyAlertsCard`.

---

## F10. Quản trị / vận hành

- `/(tabs)/_layout.tsx:69-70,150`: tab `van_hanh` chỉ bật khi `vai_tro ∈ {admin, manager}`; `quan_tri/index.tsx:405-417` chặn lần 2; backend `requireAdminMiddleware`/`requireStaffMiddleware` (`middlewares/xac_thuc.ts:118-141`).
- `quan_tri/index.tsx:248-273` → `GET /admin/summary`, `/admin/audit-logs`, `/admin/devices`, `/admin/users` (`routes/quan_tri.ts:39-55,118-146` → `services/dich_vu_quan_tri.ts`).
- Khoá/mở (`PATCH /admin/users/:id/status` `:65-81`) gọi `setFirebaseUserDisabled` + `revokeFirebaseRefreshTokens` (`config/firebase.ts:118-125`), đồng thời `authMiddleware` chặn ngay `thoi_gian_vo_hieu_hoa` (`middlewares/xac_thuc.ts:48-51`).
- Đổi vai trò (`:93-105`), xoá vĩnh viễn (`:107-114`, xoá Mongo best-effort + Firebase); `POST /admin/users/:id/reset-password` (`:83-89`) **luôn trả 403** theo chính sách bảo mật.



---

# PHẦN VI — KỊCH BẢN CHO NGƯỜI THỬ TEST TỪNG CHỨC NĂNG

Mã kịch bản `B*` (nghiệp vụ), `N*` (thông báo), `S*` (bảo mật), `U*` (giao diện) đối chiếu với `docs/TEST_PLAN.md:17-87`. Mỗi kịch bản gồm: **Chuẩn bị → Thao tác → File/đường dẫn điều khiển → Lệnh kiểm tra → Kết quả mong đợi**.

---

## 0. Chuẩn bị môi trường test

| Bước | Lệnh / thao tác | Trích dẫn |
|---|---|---|
| 1 | `cd D:\duong\backend; npm run dev` (giữ chạy) | `backend/package.json:6` |
| 2 | `Invoke-RestMethod http://localhost:3000/health` → `db:1, firebase:true` | `backend/src/ung_dung.ts:29-35` |
| 3 | Kiểm tra SMTP: `node -e "require('dotenv').config(); const n=require('nodemailer'); n.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT),secure:process.env.SMTP_SECURE==='true'||Number(process.env.SMTP_PORT)===465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}}).verify().then(()=>console.log('SMTP_OK')).catch(e=>console.log('SMTP_ERR',e.code,e.responseCode))"` | `backend/src/services/dich_vu_email.ts:11-33` |
| 4 | Nếu `SMTP_ERR 535`: tạo **Gmail App Password mới**, cập nhật `SMTP_PASS` trong `backend/.env`, restart backend | `backend/.env.example:28-34` |
| 5 | `cd D:\duong\mobile; npx expo start -c`; chạy 2 emulator (`Medium_Phone_API_37.0` và `Medium_Phone_API_37.0_2`) | `mobile/package.json:36`, `docs/PHAN_TICH_TOAN_DIEN.md` Phần 0.2 |
| 6 | Chuẩn bị 3 tài khoản: **A (chủ hồ sơ, email thật)**, **B (người thân)**, **C (không liên kết)**; 1 thiết bị có FCM + 1 Expo Go để đối chiếu local vs push | `mobile/src/services/thong_bao.ts:102-186` |

**Lệnh lấy token để gọi API trực tiếp (PowerShell)** — thay `<ID_TOKEN>` bằng Firebase ID token lấy từ app (log tạm `getIdToken()` tại `mobile/src/services/firebase.ts:215-218` hoặc DevTools/Flipper):

```powershell
$headers = @{ Authorization = "Bearer <ID_TOKEN>"; "Content-Type" = "application/json" }
$api = "http://localhost:3000/api/v1"
Invoke-RestMethod "$api/doses/today" -Headers $headers
```

---

## T01 — Khởi động, đồng bộ hồ sơ & cổng đăng nhập (F1)

1. Mở app lần đầu → thấy spinner (`mobile/src/app/index.tsx:9-15`, `initializing` từ `store/xac_thuc.tsx:55-71`) → chuyển `/chao_mung` (`index.tsx:17-19`).
2. Đăng nhập A → `AuthProvider.loadProfile` (`store/xac_thuc.tsx:32-53`) gọi `GET /users/me`; lần đầu `401/404` → `POST /users/me/sync` (`routes/nguoi_dung.ts:164-207`) → vào `/(tabs)`.
3. Kiểm tra DB có bản ghi `nguoi_dung` với `firebase_uid = uid` của A, `ngay_sinh`, `mui_gio = 'Asia/Ho_Chi_Minh'` (`models/NguoiDung.ts:59-88`).
4. Tắt app mở lại → vẫn đăng nhập (Firebase persistence AsyncStorage `services/firebase.ts:44-46`).

**Trích dẫn code điều khiển**: `backend/src/middlewares/xac_thuc.ts:37-76`, `mobile/src/store/xac_thuc.tsx:32-71`.

---

## T02 — Đăng ký tài khoản & nhận email xác minh (F2.1, S1-S2, S8-S9)

1. Tại `/chao_mung` → bấm **Tạo tài khoản** (`chao_mung.tsx:345-367`), nhập email A, mật khẩu ≥ 6, họ tên, ngày sinh, SĐT, địa chỉ → bấm submit (`chao_mung.tsx:267-292`).
2. Validate thử sai: mật khẩu 5 ký tự / email sai / ngày sinh tương lai → lỗi inline tại `chao_mung.tsx:236-265`, không gọi Firebase.
3. Đăng ký hợp lệ → `store/xac_thuc.tsx:135-142` gọi `firebaseSignUp` → `requestVerificationEmail()` → `syncProfile()`.
4. Vào hộp thư A: phải nhận email subject `"Xác minh email cho tài khoản của bạn"` (`backend/src/services/dich_vu_email.ts:63`) với nút `%LINK%` (`backend/templates/xac-minh-email.html`).
5. **Lỗi đã biết**: nếu báo `"lỗi máy chủ"` / không có mail → chạy lệnh SMTP ở mục 0 → `535 BadCredentials` → sửa App Password. Vì `register` nuốt lỗi mail (`store/xac_thuc.tsx:137-140`), hãy bấm **Gửi lại email** trong banner để thấy lỗi thật (`(tabs)/_layout.tsx:20-32`).
6. Bấm link xác minh → quay lại app → bấm **Tôi đã xác minh** (`(tabs)/_layout.tsx:34-44`) → banner biến mất, `NguoiDung.thoi_gian_xac_minh_email` có giá trị (`middlewares/xac_thuc.ts:53-59`).

**Kiểm tra phụ**: đăng ký bằng SĐT `0912345678` → email nội bộ `0912345678@med.local` (`utils/ho_so.ts:31-33`), backend bỏ qua gửi mail (`routes/nguoi_dung.ts:315-318`), banner ẩn (`(tabs)/_layout.tsx:18`).

---

## T03 — Gửi lại email xác minh & quên mật khẩu (F2.3-F2.4)

1. Vào `/cai_dat` (`cai_dat.tsx:299-309`) hoặc banner `(tabs)/_layout.tsx:20-32` → bấm **Gửi lại email xác minh** / **Gửi lại email**:
   - Gọi `POST /api/v1/users/me/send-verification-email` (`routes/nguoi_dung.ts:306-330`) → `generateVerificationLink` (`config/firebase.ts:150-155`) → `sendVerificationEmailMail` (`services/dich_vu_email.ts:58-68`).
   - Expected: Alert `'Đã gửi'` / text `'Đã gửi email xác minh.'`; hộp thư nhận mail mới.
2. `/chao_mung` → **Quên mật khẩu** (`:222-234`) nhập email A → Firebase gửi mail reset (`firebase.ts:157-165`). (Backend có sẵn `generatePasswordResetLink` `config/firebase.ts:157-162` + `sendPasswordResetEmailMail` `services/dich_vu_email.ts:70-80` + `templates/dat-lai-mat-khau.html` nhưng **chưa nối route**.)
3. Nhập SĐT nội bộ `@med.local` vào Quên mật khẩu → bị chặn `auth/phone-account-reset-not-allowed` (`firebase.ts:159-163`).

---

## T04 — Tài khoản khách & liên kết tài khoản (F2.2)

1. `/chao_mung` → **Dùng thử không cần tài khoản** (`chao_mung.tsx:199-210`) → `startGuest` (`store/xac_thuc.tsx:155-180`) → `POST /users/me/sync`.
2. Tạo 1 thuốc (xem T05) → vào `/cai_dat` → **Liên kết tài khoản** (`cai_dat.tsx:380`) → `/lien_ket_tai_khoan`: nhập email mới + mật khẩu ≥ 6 → `linkGuestAccount` (`store/xac_thuc.tsx:182-215`, `firebase.ts:103-115`).
3. Expected: màn `'Đã liên kết tài khoản'` (`lien_ket_tai_khoan.tsx:59-80`), **vẫn còn thuốc đã tạo** (giữ nguyên UID), đăng xuất rồi đăng nhập email vừa liên kết thấy đủ dữ liệu.

---

## T05 — Tạo thuốc, upload ảnh & sinh lịch uống (F3, B1-B3, B15)

1. `/(tabs)/thuoc` → **Thêm thuốc** → `/them_thuoc`: nhập tên, liều lượng, hướng dẫn, ngày bắt đầu/kết thúc, 2 giờ `08:00` và `20:00` (`them_thuoc.tsx:73-111`); tuỳ chọn chọn ảnh → `uploadMedicationImage` (`:52`, `diem_cuoi.ts:188-239`).
2. Thử lỗi (B2): bỏ trống tên / giờ sai / `ngay_ket_thuc < ngay_bat_dau` → `validateMedicationForm` chặn, hiển thị lỗi dưới từng ô (`them_thuoc.tsx:143,184,191,215`), không gọi POST.
3. Lưu hợp lệ (B1) → `POST /api/v1/medications` (`routes/thuoc.ts:89-137`):
   ```powershell
   # Hoặc kiểm tra trực tiếp bằng curl/PowerShell:
   $body = @{ ten_thuoc='Paracetamol'; lieu_luong='500mg'; ngay_bat_dau=(Get-Date -Format 'yyyy-MM-dd');
              schedules=@(@{ gio_uong='08:00'; quy_tac_lap='daily' }) } | ConvertTo-Json -Depth 5
   Invoke-RestMethod "$api/medications" -Method Post -Headers $headers -Body $body
   ```
4. Expected: 201 + `thuoc`, `lich_uong_thuoc`, `phien_ban_lich` được tạo; `GET /doses/range?from=<hôm nay>&to=<+7 ngày>` thấy đúng các lần uống, **không trùng** (unique `{lich_uong_thuoc_id, thoi_gian_du_kien}`, `dich_vu_lan_uong.ts:188-216`).
5. **Ngừng thuốc (B15)**: `/thuoc/[id]` → ngừng → `POST /medications/:id/discontinue` (`routes/thuoc.ts:191-220`) → `deleteFutureDosesForMedication` (`dich_vu_lan_uong.ts:228-240`) xóa liều tương lai, giữ quá khứ.

---

## T06 — Xác nhận đã uống, hoãn, báo không uống (F4, B4-B10, B13, B18)

Chuẩn bị: có liều `pending` trong `GET /doses/today` (`routes/lan_uong_thuoc.ts:67-91`).

| Kịch bản | Thao tác & trích dẫn | Mong đợi |
|---|---|---|
| B4 | Trang chủ `/(tabs)/index.tsx:259-274` hoặc `/lan_uong/[id].tsx` bấm **Đã uống** → `confirmDose(id, newClientRequestId())` (`diem_cuoi.ts:164-166`) → `POST /doses/:id/confirm` (`routes/lan_uong_thuoc.ts:118-129`, `services/dich_vu_lan_uong.ts:18-61`) | `trang_thai='confirmed'`, `thoi_gian_xac_nhan` do server ghi, có audit `confirm` |
| B5/B6 | Gõ nhanh 2 lần / gọi 2 request song song cùng `client_request_id` (PowerShell `1..2 | ForEach-Object { Invoke-RestMethod ... }`) | Một bản xác nhận duy nhất; lần 2 idempotent hoặc 409 (`dich_vu_lan_uong.ts:18-61`) |
| B7/B18 | Cài đặt nhắc lại `/cai_dat`: `snoozeMinutes=5, snoozeMax=3` → `PATCH /users/me/notification-settings` (`routes/nguoi_dung.ts:232-253`); bấm **Để sau** 4 lần → `POST /doses/:id/snooze` (`services/dich_vu_lan_uong.ts:78-120`, `utils/tuy_chon.ts:30-38`) | 3 lần đầu `hoan_den = now + 5'`, `so_lan_hoan` tăng; lần 4 → `409` |
| B8 | Hoãn sang ngày khác / quá `giờ dự kiến + 30'` | `409` từ `snoozeDenyReason` (`dich_vu_lan_uong.ts:68-76`) |
| B9/B10 | Mở `/lan_uong/[id]` → **Không uống được** (`HoiLyDo.tsx`): thử để trống lý do rồi nhập lý do → `POST /doses/:id/cannot-take` (`routes/lan_uong_thuoc.ts:140-153`, `dich_vu_lan_uong.ts:122-145`) | Trống → `400`; có lý do → `cannot_take`, lưu `ly_do_khong_uong`, không tính vào remaining, có push cảnh báo người thân |
| B11/B12 | Chờ quá 15' / 30' (hoặc chỉnh `thoi_gian_du_kien` trong DB về quá khứ để cron `* * * * *` chạy) | `transitionOverdueAndMissed()` (`dich_vu_lan_uong.ts:147-163`) → `overdue` rồi `missed` |
| B13 | Xác nhận liều `overdue` trong cùng ngày địa phương | `confirmed` + `xac_nhan_tre=true` (`dich_vu_lan_uong.ts:18-61`, `utils/thoi_gian.ts:5-22`) |

---

## T07 — Cron thông báo, push & thông báo cục bộ (F5, N1-N12)

| Kịch bản | Cách test | Trích dẫn điều khiển | Mong đợi |
|---|---|---|---|
| N1/N2 | Đặt lịch 1–2 phút nữa; để **chưa xác nhận** → đợi cron; sau đó thử xác nhận trước giờ | `jobs/lap_lich.ts:14-18`, `services/dich_vu_thong_bao.ts:805-929`, `notifyDoseReminder` `:598-611` | Đúng giờ có push (Web/EAS build) hoặc local notification (Expo Go); xác nhận trước giờ → không gửi |
| N3 | Đổi giờ lịch (`PUT /medications/schedules/:id`, `routes/thuoc.ts:310-371`) sau khi đã có lịch nhắc | `regenerateScheduleDoses` (`dich_vu_lan_uong.ts:264-278`) | Push tương lai theo phiên bản mới, không theo cũ |
| N4 | Đổi `fcm_token` thành chuỗi rác trong `thiet_bi`, đợi cron | `isInvalidTokenError` (`dich_vu_thong_bao.ts:73-80`), `sendPushToTokens` `:509-512` | Token bị đánh dấu `invalid`, không retry vô hạn |
| N6/N7 | Từ chối quyền Notifications; trên iOS Safari chưa thêm PWA | `cai_dat.tsx:132-172`, `webPush.web.ts:185-234` | Hiện hướng dẫn cấp quyền / thêm vào màn hình chính |
| N8/N9 | Chạm notification → mở đúng liều; bấm action **Để sau** | `_layout.tsx:58-71`, `lan_uong/[id].tsx`, `public/sw.js:52-131`, `notifyDoseSnooze` `:614-630` | `doseId` đúng; push nhắc lại sau `snoozeMinutes`, push cũ không lặp |
| N10 | Tạo 2 thuốc cùng giờ | `reminderPayload` `tag: dose-<id>` (`dich_vu_thong_bao.ts:205-230`) | 2 notification riêng (tag khác nhau) |
| N11 | Giữ app mở tới giờ uống | `BannerDenGio.tsx:40-48`, `useNhacLieu.ts:23-52`, `nhac_cuc_bo.ts:96-147` | Banner + tiếng đọc (`expo-speech`) + nút **Đã uống** |
| N12 | Chủ hồ sơ bỏ lỡ thuốc, B có `canh_bao_nguoi_than=true` rồi tắt đi test lại | `notifyRelativeAlert` (`dich_vu_thong_bao.ts:654-722`), `GET /family/alerts` (`routes/nguoi_than.ts:146-233`), `useCanhBaoNguoiThan.ts` | B nhận push/local alert **1 lần**/liều; tắt quyền → không gửi |

**Lệnh kiểm tra cron/log DB**:
```powershell
# Xem lịch sử push gần đây
Invoke-RestMethod "$api/notifications?page=1&pageSize=20" -Headers $headers
# Hoặc trong Mongo:
mongosh "mongodb://127.0.0.1:27017/medreminder" --eval "db.lich_su_thong_bao.find().sort({gui_luc:-1}).limit(10).pretty()"
```

---

## T08 — Hỏi thăm sức khỏe & trả lời nhanh (F6)

1. Xác nhận 1 liều → đợi 10 phút (`WELLNESS_CHECK_AFTER_MINUTES=10`, `config/moi_truong.ts:21`) hoặc chỉnh `thoi_gian_xac_nhan` trong DB về 11 phút trước để cron quét ngay.
2. `notifyDoseWellnessCheck` (`dich_vu_thong_bao.ts:732-785`) tạo `NhatKySucKhoe` (`:755-774`) + push kênh `med-wellness-v2` có 3 nút nhanh (`thong_bao.ts:55-64`).
3. Chạm nút nhanh → `_layout.tsx:38-50` mở `/nhat_ky_suc_khoe?logId=&answer=` → `nhat_ky_suc_khoe.tsx:56-84` tự `PATCH /health-logs/:id` → banner `'Đã ghi nhận tình trạng: ...'`.
4. Vào `/nhat_ky_suc_khoe` chọn đáp án khác + ghi chú → **Lưu câu trả lời** (`nhat_ky_suc_khoe.tsx:222-237`) → `PATCH /api/v1/health-logs/:id` (`routes/nhat_ky_suc_khoe.ts:66-91`).

---

## T09 — Kết nối người thân, phân quyền & xem hộ (F7, S3-S7, S10)

1. **Tạo mã (A)**: `/nguoi_than` → tab **Nhập mã mời** → **Tạo mã mời** (`nguoi_than.tsx:111-129`) → `POST /family/invites` (`routes/nguoi_than.ts:26-57`, 6 số, 15 phút, 5 mã/phút → mã thứ 6 `429` S7). Kiểm tra DB `loi_moi_nguoi_than`: chỉ có `code_hash` SHA-256 (S9).
2. **Chấp nhận (B)**: bấm **Chia sẻ** (`Share.share`, `nguoi_than.tsx:124-129`) → trên emulator thứ 2 nhập mã → **Kết nối** (`:131-148`) → `POST /family/invites/:code/accept` (`routes/nguoi_than.ts:59-107`). Thử mã sai/hết hạn → `404/410` (S6).
3. **Quyền**: A vào `/cai_dat` hoặc `/nguoi_than` bật/tắt `canh_bao_nguoi_than` (`cai_dat.tsx:94-107`, `nguoi_than.tsx:150-185`) → `PATCH /family/connections/:id/permissions`; rút quyền → request kế tiếp của B bị `403` ngay (`middlewares/truy_cap_nguoi_than.ts:27-60`, S5).
4. **Xem hộ**: B mở `/(tabs)/lich_uong?ownerId=<A_id>` → `useXemChuSoHuu.ts:14-50` + `resolveOwnerAccess` → thấy lịch A nhưng **không có nút xác nhận/sửa** (`lich_uong.tsx:194-196`, `lan_uong/[id].tsx:201-205`).
5. **Chặn trái phép (S3/S4)**: C (chưa kết nối) gọi `GET /doses/today?ownerId=<A_id>` → `403`; B gọi `POST /medications?ownerId=<A_id>` → `403 'Không có quyền thiết lập thuốc cho hồ sơ này'`.
6. **Ngắt kết nối**: `/nguoi_than` → **Ngắt kết nối** (`:187-210`) → `DELETE /family/connections/:id`, xác nhận bằng `Alert.alert`/`window.confirm`.

---

## T10 — Cài đặt cá nhân, hồ sơ sức khỏe, cỡ chữ, push & đổi mật khẩu (F8, U5)

1. `/thong_tin_ca_nhan` (`thong_tin_ca_nhan.tsx:35-70`): đổi họ tên, SĐT, địa chỉ, ngày sinh, múi giờ (`Asia/Ho_Chi_Minh` → `Asia/Bangkok`) → `PATCH /users/me`; thử ngày sinh tương lai → Alert chặn.
2. `/thong_tin_suc_khoe` (`thong_tin_suc_khoe.tsx:202-242`): nhập cân nặng/chiều cao/huyết áp `120/80`/nhịp tim/đường huyết → kiểm tra BMI + danh sách cảnh báo `buildAlerts` (`:65-99`); nhập huyết áp `abc` → Alert `'Huyết áp không hợp lệ'`.
3. `/cai_dat` (`cai_dat.tsx:463-465`): đổi cỡ chữ `sm|md|lg` → lưu AsyncStorage `fontScale` (`store/co_chu.tsx:23-26`), kiểm tra toàn app thay đổi cỡ chữ (U5).
4. `/cai_dat` (`:109-130`): đổi nhắc lại 5–30 phút / 1–5 lần → lưu `users.tuy_chon`, thử `4` hoặc `31` → Alert `'Giá trị không hợp lệ'`.
5. `/cai_dat` (`:132-251`): **Bật thông báo** → **Gửi thông báo thử** → `POST /notifications/test` (`routes/thong_bao.ts:165-219`) → Alert `'Đã gửi thông báo thử'` kèm `sent/total` và chi tiết lỗi từng thiết bị; kiểm tra token hiển thị đúng dạng `Expo[nent]PushToken[...]` hoặc FCM/Web token (`:327,546-553`).
6. `/cai_dat` (`:267-297`): **Đổi mật khẩu** (mật khẩu mới ≥ 8, khác cũ, khớp xác nhận) → `changeOwnPassword` (`firebase.ts:183-213`) → đăng xuất/đăng nhập lại bằng mật khẩu mới.

---

## T11 — Lịch sử, thống kê & phân quyền quản trị (F9-F10, S1, U1-U3)

1. `/(tabs)/index.tsx:232-257` & `/(tabs)/lich_uong.tsx`: kiểm tra tiến độ %, nhóm 4 buổi, `GET /doses/range` theo **ngày địa phương** (`utils/thoi_gian.ts:1-75`, B16: đổi múi giờ rồi tạo liều 23:30/00:30 để đối chiếu).
2. `/(tabs)/thong_bao.tsx` & `/(tabs)/ho_so.tsx` → lịch sử uống thuốc (`GET /history`, `routes/lich_su.ts:15-67`) và lịch sử push (`GET /notifications`, `routes/thong_bao.ts:107-159`).
3. **S1/S2**: gọi API không token / token sai → `401 UNAUTHENTICATED` (`middlewares/xac_thuc.ts:37-76`, `utils/loi.ts:13-14`):
   ```powershell
   Invoke-RestMethod "$api/doses/today"   # → 401
   Invoke-RestMethod "$api/doses/today" -Headers @{ Authorization = "Bearer sai" }  # → 401
   ```
4. **S8**: kiểm tra log backend (`console.error('[error]', err)` tại `middlewares/xu_ly_loi.ts:39`) không chứa ID token, FCM token, `code_hash`.
5. **Quản trị**: cấp quyền admin cho A bằng `npm run admin:grant` (`backend/src/scripts/cap_quyen_admin.ts`, `backend/package.json:10`) → đăng nhập lại A → tab **Quản trị** (`/(tabs)/van_hanh.tsx:1` → `quan_tri/index.tsx`):
   - Xem KPI, người dùng, thiết bị (`GET /admin/summary|users|devices|audit-logs`).
   - Khoá/mở tài khoản B (`PATCH /admin/users/:id/status` → `setFirebaseUserDisabled` + `revokeFirebaseRefreshTokens`, `config/firebase.ts:118-125`) → B gọi bất kỳ API nào cũng bị `403 'Tài khoản đã bị khóa...'` (`middlewares/xac_thuc.ts:48-51`).
   - Đổi vai trò B thành `manager` (`PATCH /admin/users/:id/role`); thử `POST /admin/users/:id/reset-password` → luôn `403` (`routes/quan_tri.ts:83-89`).
   - Xoá tài khoản thử: phải gõ đúng chữ `XÓA` (`quan_tri/index.tsx:391-401,771-783`) → `DELETE /admin/users/:id`.
6. **U1/U3**: tắt backend (`Ctrl+C`) → màn hình chủ hiện trạng thái lỗi + nút thử lại, không crash (`api.ts:54` → `ApiError(0,'NETWORK_ERROR')`, `KhungTrangThai.tsx`); bật lại → thử xác nhận liều lỗi 500 → không hiện `'Đã ghi nhận'`, giữ nguyên trạng thái cũ.

---

## T12 — Kiểm thử trên 2 emulator Android cùng lúc (liên quan luồng 2 tài khoản)

1. Chạy 2 AVD khác tên (Phần 0.2) → `adb devices` thấy 2 thiết bị.
2. Cài/mở app trên AVD 1 = tài khoản A (chủ hồ sơ), AVD 2 = tài khoản B (người thân).
3. Trên A tạo thuốc & để liều `missed` → trên B mở `/nguoi_than` thấy cảnh báo (`GET /family/alerts`) và/hoặc nhận push local (`useCanhBaoNguoiThan.ts:19-83`).
4. Trên B mở `/(tabs)/lich_uong?ownerId=<A_id>` → xem lịch A **chỉ đọc**, bấm thử nút xác nhận (phải bị ẩn/disable).
5. Ghi chú: nếu chạy Expo Go trên cả 2, push từ xa không dùng được → dùng cơ chế local notification + polling 45s (`nhac_cuc_bo.ts:24-28`, `useCanhBaoNguoiThan.ts:8`); muốn test FCM thật cần `eas build --profile preview --platform android` (`mobile/eas.json:7-12`) hoặc web/PWA.



---

# PHẦN VII — ĐIỂM CẦN LƯU Ý / LỖI PHÁT HIỆN KHI RÀ SOÁT

> Các mục này chỉ là **ghi nhận khi phân tích**, không sửa mã nguồn.

1. **Mail xác minh**: `backend/.env` dùng key `SMTP_FROM` trong khi code đọc `MAIL_FROM` (`backend/src/config/moi_truong.ts:34`, `services/dich_vu_email.ts:49`). Không gây lỗi gửi (fallback về `SMTP_USER`), nhưng `535 BadCredentials` cần App Password Gmail mới (`services/dich_vu_email.ts:11-33`). Route gửi lại mail không có rate limit (`routes/nguoi_dung.ts:306-330`).
2. **Đăng ký nuốt lỗi mail**: `mobile/src/store/xac_thuc.tsx:137-140` `catch {}` → người dùng không thấy lỗi SMTP lúc đăng ký; chỉ thấy khi bấm "Gửi lại email" (`(tabs)/_layout.tsx:20-32`, `/cai_dat:299-309`).
3. **Regex huyết áp backend**: `backend/src/routes/nguoi_dung.ts:70` `/^d{2,3}\s*\/\s*\d{2,3}$/` thiếu `\` trước `d` (khớp chữ `"d"`), và `:71` thông báo lỗi bị garbled; frontend validate đúng tại `thong_tin_suc_khoe.tsx:220`.
4. **Đổi thiết bị/FCM**: `POST /users/devices/register` (`routes/nguoi_dung.ts:276-282`) gán lại `nguoi_dung_id` cho `fcm_token` đã tồn tại; `DELETE /devices/unregister` (`:294-295`) luôn trả `{ removed: true }`.
5. **Bất đối xứng quyền người thân**: `resolveOwnerAccess` (`middlewares/truy_cap_nguoi_than.ts:42-46`) chỉ kiểm tra một chiều `chu_so_huu_id: requested, nguoi_than_id: callerId`, trong khi `GET /family/alerts` (`routes/nguoi_than.ts:150-154`) và `notifyRelativeAlert` (`services/dich_vu_thong_bao.ts:674-678`) xét `$or` hai chiều.
6. **Thao tác liều chỉ chủ hồ sơ**: `routes/lan_uong_thuoc.ts:118-153` dùng `currentUserId(req)` (không qua `resolveOwnerAccess`) → người thân có `quan_ly_thuoc` vẫn không bấm được confirm/snooze/cannot-take; UI cũng ẩn qua `canAct: !access.isRelative` (`:225`).
7. **Sửa thuốc bỏ qua `schedules`**: `PATCH /medications/:id` (`routes/thuoc.ts:153-189`) không xử lý `schedules` dù `patchSchema` có kế thừa; cũng không kiểm tra `ngay_ket_thuc >= ngay_bat_dau` như `POST /`.
8. **Push thử không lưu lịch sử**: `POST /notifications/test` (`routes/thong_bao.ts:165-219`) không ghi `NhatKyThongBao`/`LichSuThongBao` → không thấy trong `GET /notifications`.
9. **Mốc `missed` lệch tài liệu**: code hiện tại `OVERDUE=15'`, `MISSED=30'` (`services/dich_vu_lan_uong.ts:12-13`), `RELATIVE_ALERT_AFTER_MINUTES=10'`, `WELLNESS_CHECK_AFTER_MINUTES=10'` (`config/moi_truong.ts:20-21`); `docs/TEST_PLAN.md` và `docs/API_SPEC.md` còn nhắc mốc cũ `120'`/`15'` ở một số chỗ.
10. **Chưa có bộ test tự động trong repo**: `backend/package.json` không có script `test` dù `docs/TEST_PLAN.md` nhắc Jest/Vitest; vì vậy Phần VI là kịch bản **chạy tay** theo đúng code hiện tại.
11. **Local reminder tối ưu chưa đạt**: `mobile/src/services/nhac_cuc_bo.ts:110` thêm `{ dose, when }` nhưng `:127` đọc `value.sigWhen` (luôn `undefined`) → vẫn an toàn vì `scheduleAt` hủy lịch cũ trước, chỉ mất tác dụng chống lập lịch lại. Một số comment/chuỗi tiếng Việt tại `:189-225` bị mojibake.
12. **Web Push token localStorage không gắn `uid`**: `webPush.web.ts:25,290`; `disableWebPush` gọi `unregisterDevice` trước khi đăng xuất (`store/xac_thuc.tsx:217-233`) để còn Bearer token.
13. **Public Firebase config trong `app.json.extra`**: `mobile/app.json:61-74` (cần cho Firebase web) nhưng `API_BASE_URL` chỉ có trong `.env.example`, không có trong `extra`.
14. **Reset mật khẩu qua backend chưa nối**: `generatePasswordResetLink` (`config/firebase.ts:157-162`) + `sendPasswordResetEmailMail` (`services/dich_vu_email.ts:70-80`) + `templates/dat-lai-mat-khau.html` tồn tại nhưng app dùng trực tiếp `sendPasswordResetEmail` của Firebase (`mobile/src/services/firebase.ts:157-165`).

---

*Hết tài liệu. Mọi trích dẫn đối chiếu trực tiếp với mã nguồn tại `D:\duong` ngày 24/12/2026.*
