# MediRemind – Ứng dụng nhắc lịch uống thuốc và theo dõi sức khỏe người cao tuổi

Đồ án tốt nghiệp ngành Công nghệ thông tin, Khoa CNTT & Chuyển đổi số, Trường Đại học Nguyễn Trãi.

| Thông tin | Chi tiết |
|---|---|
| Sinh viên | Đỗ Tùng Dương – lớp K23CNT3 – MSSV 2310900027 |
| Giảng viên hướng dẫn | ThS. Phạm Thị Thanh Trà |
| Bản chạy thử (web) | https://duong-mobile.vercel.app |
| API demo | https://medreminder-api-demo.onrender.com/api/v1 |
| Tải APK Android | [Bản build EAS](https://expo.dev/accounts/doduongw/projects/mobile/builds/c0a807af-a5a6-4313-96c1-4881cd871e9c) |

MediRemind giúp người cao tuổi nhớ uống thuốc đúng giờ, ghi lại từng lần uống, và cho người thân ở xa theo dõi, nhận cảnh báo khi bỏ lỡ liều. Ứng dụng chỉ hỗ trợ nhắc nhở và theo dõi, không chẩn đoán hay tư vấn điều trị.

## Chức năng chính

- **Tạo lịch uống thuốc:** thêm thuốc, liều dùng, ảnh vỉ thuốc, nhiều giờ uống mỗi ngày; có sẵn gợi ý thời hạn liệu trình (1 tuần / 2 tuần / 1 tháng / 3 tháng / không hạn) và khung giờ mẫu để set lịch nhanh. Hệ thống tự sinh trước các lần uống cho 7 ngày tới, lưu phiên bản mỗi khi sửa lịch.
- **Theo dõi tiến độ liệu trình:** trên trang chủ, lịch uống, chi tiết liều và nội dung thông báo đều hiển thị «ngày thứ mấy / tổng số ngày» kèm tên thuốc, số ngày đã dùng và số ngày còn lại — không cần vào lịch sử để tìm.
- **Thông báo đẩy nhắc uống:** đến giờ, máy chủ tự gửi thông báo. Người dùng bấm "Đã uống", "Nhắc lại sau" (10 phút, tối đa 3 lần) hoặc "Không thể uống" (chọn rõ lý do). Quá 15 phút chưa xác nhận thì thành quá giờ, quá 30 phút thì thành bỏ lỡ.
- **Hỏi thăm sức khỏe sau khi uống:** 10 phút sau khi xác nhận đã uống, app gửi push và cũng hiển thị thẻ chọn tình trạng ngay trên trang chủ (Bình thường / Hơi mệt / Chóng mặt / Khó chịu / Khác), có thể xem lại trong nhật ký sức khỏe.
- **Người thân kết nối và theo dõi:** chủ hồ sơ tạo mã mời 6 số (hiệu lực 15 phút), người thân nhập mã để kết nối, xem lịch theo quyền được cấp và nhận cảnh báo phản ánh đúng trạng thái/lý do người dùng vừa chọn.
- Ngoài ra: đăng nhập email/số điện thoại, tài khoản khách, trang chào mừng có mã QR tải APK ở mục Liên hệ, trang quản trị.

## Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Ngôn ngữ | TypeScript |
| Ứng dụng di động / web | React Native 0.88, Expo SDK 58, Expo Router, Axios |
| Máy chủ | Node.js, Express 4, Zod, Multer, Nodemailer |
| Cơ sở dữ liệu | MongoDB, Mongoose 8 |
| Xác thực | Firebase Authentication, Firebase Admin SDK |
| Thông báo đẩy | Expo Push, Firebase Cloud Messaging, Web Push |
| Tác vụ định kỳ | node-cron |
| Triển khai | Vercel (web), Render (API) |

## Cấu trúc thư mục

```
duong/
├── backend/            Máy chủ Node.js + Express (API, cron, gửi thông báo)
│   ├── src/            Mã nguồn: routes, models, services, jobs, middlewares
│   ├── scripts/        Script sao lưu và dọn dữ liệu MongoDB
│   └── .env.example    Mẫu biến môi trường
├── mobile/             Ứng dụng React Native + Expo (Android, iOS, web)
│   ├── src/app/        Các màn hình (Expo Router)
│   ├── assets/         Ảnh bundle (gồm qr-download-apk.png dùng trong màn chào mừng)
│   ├── app.json        Cấu hình Expo, cấu hình Firebase phía client
│   └── .env.example
├── databackup/         Dữ liệu mẫu MongoDB (định dạng mongodump)
├── docs/               Tài liệu kiến trúc, API, CSDL, kế hoạch kiểm thử
├── email-templates/    Mẫu email xác minh và đặt lại mật khẩu
├── vp/                 File sơ đồ Visual Paradigm
├── word/               Báo cáo đồ án
└── render.yaml         Cấu hình triển khai API lên Render
```

## Yêu cầu trước khi cài đặt

- **Node.js** 20 LTS trở lên (khuyến nghị 22 LTS) và **npm**.
- **Git**.
- **MongoDB Community Server** chạy ở `mongodb://127.0.0.1:27017`, hoặc một cụm MongoDB Atlas. Nên cài thêm **MongoDB Compass** để xem dữ liệu.
- **MongoDB Database Tools** (lệnh `mongorestore`) nếu muốn nạp dữ liệu mẫu.
- Một **dự án Firebase** đã bật Authentication (Email/Password). Máy chủ cần file khóa service account của dự án này.
- Tùy chọn: ứng dụng **Expo Go** trên điện thoại, hoặc Android Studio để chạy máy ảo.

## Hướng dẫn cài đặt

### Bước 1. Tải mã nguồn

```bash
git clone https://github.com/DoDuongw/duong.git
cd duong
```

### Bước 2. Cài đặt và chạy backend

```bash
cd backend
npm install
```

Tạo file `.env` từ file mẫu:

```bash
# macOS / Linux
cp .env.example .env
# Windows (Command Prompt)
copy .env.example .env
```

Mở `backend/.env` và điền các giá trị:

1. `MONGODB_URI`: để nguyên `mongodb://127.0.0.1:27017/medreminder` nếu chạy MongoDB trên máy, hoặc dán chuỗi kết nối Atlas.
2. Khóa Firebase cho máy chủ:
   - Vào Firebase Console → **Project settings** → **Service accounts** → **Generate new private key**.
   - Lưu file JSON tải về vào thư mục `backend/`, đặt tên `serviceAccountKey.json`.
   - Trong `.env`, điền `FIREBASE_SERVICE_ACCOUNT_PATH=serviceAccountKey.json`.
   - Cách khác: điền ba biến `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
3. `SMTP_*` và `MAIL_FROM`: chỉ cần nếu muốn gửi email xác minh và đặt lại mật khẩu. Có thể để trống khi chạy thử.

> File `.env` và file khóa service account đã nằm trong `.gitignore`. Không commit hai file này lên GitHub.

Chạy máy chủ ở chế độ phát triển:

```bash
npm run dev
```

Mở http://localhost:3000/health trên trình duyệt. Nếu thấy phản hồi thì backend đã chạy. Các API nằm dưới đường dẫn `http://localhost:3000/api/v1`.

### Bước 3. Nạp dữ liệu mẫu (tùy chọn)

Từ thư mục gốc `duong/`, khi MongoDB đang chạy:

```bash
mongorestore --uri="mongodb://127.0.0.1:27017" databackup
```

Lệnh này tạo cơ sở dữ liệu `medreminder` với 12 collection. Sau đó đồng bộ chỉ mục:

```bash
cd backend
npm run db:sync-indexes
```

> Tài khoản trong dữ liệu mẫu gắn với người dùng Firebase của dự án gốc. Nếu bạn dùng dự án Firebase khác, hãy đăng ký tài khoản mới trong ứng dụng.

### Bước 4. Cài đặt và chạy ứng dụng (mobile / web)

Mở một cửa sổ terminal mới:

```bash
cd mobile
npm install
```

Cấu hình Firebase phía client đã có sẵn trong `mobile/app.json` (mục `extra`). Nếu bạn dùng dự án Firebase của riêng mình, hãy thay các giá trị `FIREBASE_*` trong `app.json` bằng cấu hình Web app của dự án đó.

Ứng dụng tự tìm địa chỉ backend khi chạy ở máy phát triển:

| Cách chạy | Địa chỉ API được dùng |
|---|---|
| Trình duyệt trên máy | `http://<tên máy>:3000/api/v1` |
| Expo Go trên điện thoại cùng mạng Wi‑Fi | `http://<IP máy tính>:3000/api/v1` |
| Máy ảo Android | `http://10.0.2.2:3000/api/v1` |

Muốn trỏ tới backend khác (ví dụ bản trên Render), tạo file `mobile/.env` từ `.env.example` và điền `EXPO_PUBLIC_API_BASE_URL`, có `/api/v1` ở cuối.

Chạy ứng dụng:

```bash
npm run web       # chạy trên trình duyệt, mặc định http://localhost:8081
npm start         # hiện mã QR, quét bằng Expo Go trên điện thoại
npm run android   # chạy trên máy ảo hoặc điện thoại Android cắm cáp
```

Khi chạy trên trình duyệt, hãy cho phép trang hiển thị thông báo để nhận nhắc uống thuốc.

### Bước 5. Tạo tài khoản quản trị (tùy chọn)

Đăng ký một tài khoản trong ứng dụng, rồi trong thư mục `backend/` chạy:

```bash
npm run admin:grant -- email_cua_ban@example.com
# hoặc theo số điện thoại, đổi vai trò
npm run admin:grant -- 0912345678 --role manager
```

Vai trò hợp lệ: `user`, `manager`, `admin`.

## Các lệnh thường dùng

**Backend** (`backend/`)

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy máy chủ, tự khởi động lại khi sửa code |
| `npm run build` | Biên dịch TypeScript sang `dist/` |
| `npm start` | Chạy bản đã biên dịch |
| `npm run lint` | Kiểm tra lỗi kiểu TypeScript |
| `npm run admin:grant -- <email/SĐT>` | Cấp quyền quản trị |
| `npm run db:backup` | Sao lưu toàn bộ CSDL ra file JSON |
| `npm run db:sync-indexes` | Đồng bộ chỉ mục MongoDB |
| `npm run db:clean-orphans` | Xem dữ liệu mồ côi (thêm `:apply` để xóa) |

**Mobile** (`mobile/`)

| Lệnh | Tác dụng |
|---|---|
| `npm start` | Mở Expo dev server |
| `npm run web` | Chạy bản web |
| `npm run android` / `npm run ios` | Chạy trên Android / iOS |
| `npm run lint` | Kiểm tra mã nguồn |

## Biến môi trường backend

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `PORT` | Cổng máy chủ | `3000` |
| `TZ_DEFAULT` | Múi giờ hiển thị | `Asia/Ho_Chi_Minh` |
| `MONGODB_URI` | Chuỗi kết nối MongoDB | `mongodb://127.0.0.1:27017/medreminder` |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Tên file khóa service account | trống |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Khóa Firebase dạng biến (thay cho file) | trống |
| `ENABLE_CRON` | Bật tác vụ định kỳ nhắc thuốc | `true` |
| `DOSE_GENERATION_DAYS` | Số ngày sinh trước lần uống | `7` |
| `RELATIVE_ALERT_AFTER_MINUTES` | Số phút chưa xác nhận thì báo người thân | `10` |
| `WELLNESS_CHECK_AFTER_MINUTES` | Số phút sau khi uống thì hỏi thăm sức khỏe | `10` |
| `CORS_ORIGIN` | Nguồn được phép gọi API | `*` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Cấu hình gửi email | trống |
| `APP_PUBLIC_URL` | Địa chỉ web dùng trong liên kết email | `https://duong-mobile.vercel.app` |

## Tải ứng dụng Android (APK)

Quét mã QR hoặc bấm trực tiếp vào link bản build APK (EAS preview):

[![Mã QR Download APK app](mobile/assets/qr-download-apk.png)](mobile/assets/qr-download-apk.png)

🔗 **Link tải APK:** https://expo.dev/accounts/doduongw/projects/mobile/builds/c0a807af-a5a6-4313-96c1-4881cd871e9c  
🖼️ **Tải ảnh mã QR (PNG):** [Mã QR Download APK app.png](mobile/assets/qr-download-apk.png)

> Mã QR này lấy từ `ảnh ma nguồn/Ma QR Download APK app.png`, bản bundle dùng chung với app là `mobile/assets/qr-download-apk.png`; cũng được đặt gọn ở cuối mục **Liên hệ** trong màn hình chào mừng (`mobile/src/app/chao_mung.tsx`).

## Triển khai

- **API lên Render:** kết nối repo với Render, Render đọc `render.yaml` (thư mục gốc `backend`, build `npm ci --include=dev && npm run build`, chạy `npm start`). Điền `MONGODB_URI`, các biến Firebase và `CORS_ORIGIN` trong phần Environment. Gói miễn phí sẽ ngủ khi không dùng, lần gọi đầu có thể chậm khoảng một phút.
- **Web lên Vercel:** chọn thư mục gốc `mobile`, Vercel đọc `vercel.json` (`npx expo export --platform web`, thư mục `dist`). Đặt `EXPO_PUBLIC_API_BASE_URL` trỏ tới API trên Render.
- **File APK Android:** trong `mobile/`, chạy `npx eas build -p android --profile preview` (cần tài khoản Expo). Bản build hiện tại: [link tải APK ở trên](#tải-ứng-dụng-android-apk).

## Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Backend báo không kết nối được MongoDB | Kiểm tra MongoDB đã chạy và `MONGODB_URI` đúng |
| Đăng nhập báo lỗi xác thực ở backend | Kiểm tra file service account đúng dự án Firebase mà `mobile/app.json` đang dùng |
| Điện thoại không gọi được API | Điện thoại và máy tính phải cùng mạng Wi‑Fi; mở cổng 3000 trên tường lửa |
| Không thấy thông báo nhắc | Cho phép thông báo trên trình duyệt / điện thoại; kiểm tra `ENABLE_CRON=true` |
| Bản web trên Vercel tải dữ liệu chậm | API trên Render gói miễn phí đang khởi động lại, đợi khoảng một phút |

## Tài liệu thêm

Thư mục `docs/` có tài liệu chi tiết: kiến trúc (`ARCHITECTURE.md`), đặc tả API (`API_SPEC.md`), thiết kế CSDL (`DATABASE_PLAN.md`), quy tắc nghiệp vụ (`BUSINESS_RULES.md`), kế hoạch thông báo (`NOTIFICATION_PLAN.md`) và kế hoạch kiểm thử (`TEST_PLAN.md`).

## Tác giả

Đỗ Tùng Dương – K23CNT3 – Trường Đại học Nguyễn Trãi.
