import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  TZ_DEFAULT: z.string().default('Asia/Ho_Chi_Minh'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/medreminder'),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  /** Cách 2: đường dẫn file JSON service account (ưu tiên hơn 3 biến rời) */
  FIREBASE_SERVICE_ACCOUNT_PATH: z.string().optional(),
  // Bật cron mặc định, chỉ tắt khi biến môi trường bằng đúng 'false'
  ENABLE_CRON: z
    .string()
    .transform((v) => v !== 'false')
    .default('true'),
  DOSE_GENERATION_DAYS: z.coerce.number().default(7),
  /** Số phút chưa xác nhận uống thuốc thì báo người thân (NOTIFICATION_PLAN §3.4). */
  RELATIVE_ALERT_AFTER_MINUTES: z.coerce.number().default(10),
  /** So phut sau khi xac nhan uong thuoc thi gui push hoi tham suc khoe. */
  WELLNESS_CHECK_AFTER_MINUTES: z.coerce.number().default(10),
  CORS_ORIGIN: z.string().default('*'),

  // Email (Nodemailer) - dùng để gửi mail xác minh/đặt lại mật khẩu bằng mẫu HTML riêng.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  // Chuyển chuỗi 'true' thành boolean bật TLS cho SMTP
  SMTP_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  /** URL web/app để Firebase quay về sau khi người dùng bấm link trong email. */
  APP_PUBLIC_URL: z.string().default('https://duong-mobile.vercel.app'),
});

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);
