// Nạp biến môi trường từ backend/.env TRƯỚC khi đọc config (phải đứng đầu file)
import 'dotenv/config';
import { createApp } from './ung_dung';
import { initDb } from './models';
import { startJobs } from './jobs/lap_lich';
import { env } from './config/moi_truong';

async function main() {
  await initDb();
  startJobs();
  const app = createApp();
  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`Backend chạy tại http://0.0.0.0:${env.PORT} (LAN: dùng IP máy + cổng ${env.PORT})`);
  });
}

main().catch((err) => {
  console.error('Không khởi động được server:', err);
  process.exit(1);
});
