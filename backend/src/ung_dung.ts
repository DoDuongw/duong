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

export function createApp() {
  const app = express();

  // Render/Railway/Vercel đặt backend sau proxy HTTPS. Cần trust proxy để
  // req.protocol là https và URL ảnh upload trả về không bị mixed content.
  app.set('trust proxy', 1);

  app.use(cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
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

  app.use('/api/v1', authMiddleware);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/medications', medicationsRouter);
  app.use('/api/v1/doses', dosesRouter);
  app.use('/api/v1/history', historyRouter);
  app.use('/api/v1/health-logs', healthLogsRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/uploads', uploadsRouter);
  app.use('/api/v1/family', familyRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(errorHandler);
  return app;
}
