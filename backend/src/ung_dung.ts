import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';
import { getFirebaseProjectId, isFirebaseReady } from './config/firebase';
import { authMiddleware } from './middlewares/xac_thuc';
import { errorHandler } from './middlewares/xu_ly_loi';
import usersRouter from './routes/nguoi_dung';
import { medicationsRouter } from './routes/thuoc';
import { dosesRouter } from './routes/lan_uong_thuoc';
import { historyRouter } from './routes/lich_su';
import { healthLogsRouter } from './routes/nhat_ky_suc_khoe';
import { notificationsRouter } from './routes/thong_bao';
import { uploadsRouter } from './routes/tai_len';
import { familyRouter } from './routes/nguoi_than';
import adminRouter from './routes/quan_tri';
import { env } from './config/moi_truong';

// createApp: khởi tạo Express app, gắn CORS/parser/health/static/auth/router/error handler và trả về app
export function createApp() {
  const app = express();

  // Render/Railway/Vercel đặt backend sau proxy HTTPS. Cần trust proxy để
  // req.protocol là https và URL ảnh upload trả về không bị mixed content.
  app.set('trust proxy', 1);

  // CORS: '*' thì cho phép mọi origin, ngược lại chỉ danh sách origin tách bằng dấu phẩy
  app.use(cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') }));
  // Parse JSON body của request, giới hạn 1MB
  app.use(express.json({ limit: '1mb' }));

  // Endpoint /health: trả về trạng thái sống của server để giám sát
  app.get('/health', (_req, res) => {
    // Trả về success, uptime, trạng thái kết nối MongoDB và thông tin Firebase
    res.json({
      success: true,
      data: {
        status: 'ok',
        uptime: process.uptime(),
        db: mongoose.connection.readyState,
        firebase: isFirebaseReady(),
        firebaseProjectId: getFirebaseProjectId(),
      },
    });
  });

  // Ảnh thuốc do backend lưu cục bộ (không cần Firebase Storage).
  // Phục vụ file ảnh đã upload (ổn định theo thư mục backend, không phụ thuộc cwd).
  app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: '7d' }));

  // Guard xác thực bắt buộc cho toàn bộ API dưới /api/v1
  app.use('/api/v1', authMiddleware);
  // Các router nghiệp vụ được gắn dưới tiền tố /api/v1
  app.use('/api/v1/users', usersRouter); // Quản lý người dùng/hồ sơ
  app.use('/api/v1/medications', medicationsRouter); // Quản lý thuốc
  app.use('/api/v1/doses', dosesRouter); // Quản lý liều uống thuốc
  app.use('/api/v1/history', historyRouter); // Lịch sử uống thuốc/thông báo
  app.use('/api/v1/health-logs', healthLogsRouter); // Nhật ký sức khỏe
  app.use('/api/v1/notifications', notificationsRouter); // Thông báo và cài đặt nhắc nhở
  app.use('/api/v1/uploads', uploadsRouter); // Upload ảnh thuốc
  app.use('/api/v1/family', familyRouter); // Người thân / mời người thân
  app.use('/api/v1/admin', adminRouter); // Chức năng quản trị

  // Middleware bắt lỗi đặt cuối cùng để chuyển exception thành JSON lỗi
  app.use(errorHandler);
  // Trả về app cho may_chu.ts gọi listen
  return app;
}
