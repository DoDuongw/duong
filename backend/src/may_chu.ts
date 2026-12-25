// Nạp biến môi trường từ backend/.env TRƯỚC khi đọc config (phải đứng đầu file)
import 'dotenv/config';
import { createApp } from './ung_dung';
import { initDb } from './models';
import { startJobs } from './jobs/lap_lich';
import { env } from './config/moi_truong';

// main: khởi tạo kết nối DB, chạy cron, tạo app Express và lắng nghe tại cổng env.PORT
async function main() {
  // Kết nối MongoDB trước khi nhận request
  await initDb();
  // Kích hoạt các tác vụ định kỳ (tạo liều uống thuốc, nhắc nhở...)
  startJobs();
  // Tạo app Express đã gắn middleware và các router
  const app = createApp();
  // Lắng nghe trên mọi interface (0.0.0.0) để thiết bị trong LAN truy cập được
  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`Backend chạy tại http://0.0.0.0:${env.PORT} (LAN: dùng IP máy + cổng ${env.PORT})`);
  });
}

// Nếu khởi động thất bại, in lỗi và thoát tiến trình với mã 1
main().catch((err) => {
  console.error('Không khởi động được server:', err);
  process.exit(1);
});
