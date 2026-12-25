import cron from 'node-cron';
import { transitionOverdueAndMissed, generateUpcomingDoses } from '../services/dich_vu_lan_uong';
import { processDueNotifications, firebasePushSender } from '../services/dich_vu_thong_bao';
import { env } from '../config/moi_truong';

// startJobs: đăng ký 3 cron nền (chỉ chạy khi ENABLE_CRON=true); gọi khi server khởi động trong may_chu.ts
export function startJobs(): void {
  // Nếu môi trường tắt cron (ví dụ khi chạy nhiều instance) thì thoát sớm
  if (!env.ENABLE_CRON) return;

  // Cron mỗi phút: chuyển pending -> overdue (quá 15') và pending/snoozed/overdue -> missed (quá 30')
  cron.schedule('* * * * *', () => {
    void transitionOverdueAndMissed().catch((err) => console.error('[cron] transition error', err));
  });

  // Cron mỗi phút: quét các liều đến hạn và gửi push (nhắc giờ, snooze, quá giờ, cảnh báo người thân, hỏi thăm sức khỏe)
  cron.schedule('* * * * *', () => {
    // firebasePushSender: sender thật (Expo Push + FCM) được truyền vào để service không phụ thuộc trực tiếp vào cron
    void processDueNotifications({ sender: firebasePushSender }).catch((err) =>
      console.error('[cron] notification error', err),
    );
  });

  // Cron 00:00 mỗi ngày: tự sinh các lần uống thuốc cho N ngày tới (mặc định 7 ngày)
  cron.schedule('0 0 * * *', () => {
    void generateUpcomingDoses(env.DOSE_GENERATION_DAYS, env.TZ_DEFAULT).catch((err) =>
      console.error('[cron] generation error', err),
    );
  });
}
