import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { env } from '../config/moi_truong';

// APP_NAME: tên ứng dụng dùng trong tiêu đề/nội dung email
const APP_NAME = 'Ứng dụng Nhắc lịch uống thuốc & theo dõi sức khỏe người cao tuổi MediRemind';

// transporter: cache singleton của nodemailer để tái sử dụng kết nối SMTP
let transporter: Transporter | null = null;

// getTransporter: khởi tạo và cache transporter SMTP từ biến môi trường; ném lỗi nếu thiếu cấu hình; trả về Transporter
function getTransporter(): Transporter {
  if (transporter) return transporter;

  const host = env.SMTP_HOST;
  const port = env.SMTP_PORT;
  const user = env.SMTP_USER;
  const pass = env.SMTP_PASS;

  // Bắt buộc đủ host/port/user/pass mới tạo được kết nối SMTP
  if (!host || !port || !user || !pass) {
    throw new Error(
      'Chưa cấu hình SMTP. Cần đặt SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS trong backend/.env',
    );
  }

  // Cấu hình transporter SMTP: secure mặc định bật cho port 465 (TLS trực tiếp), xác thực bằng user/pass
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: env.SMTP_SECURE ?? port === 465,
    auth: { user, pass },
  });

  return transporter;
}

// readTemplate: đọc file template HTML trong thư mục templates; trả về nội dung UTF-8
function readTemplate(fileName: string): string {
  const full = path.resolve(__dirname, '../../templates', fileName);
  return fs.readFileSync(full, 'utf8');
}

// renderTemplate: thay lần lượt các placeholder %KEY% bằng giá trị vars; trả về HTML sau khi render
function renderTemplate(fileName: string, vars: Record<string, string>): string {
  let html = readTemplate(fileName);
  for (const [key, value] of Object.entries(vars)) {
    html = html.split(`%${key}%`).join(value);
  }
  return html;
}

// fromAddress: lấy địa chỉ người gửi; mặc định là tên app + SMTP_USER khi chưa đặt MAIL_FROM
function fromAddress(): string {
  return env.MAIL_FROM || `"${APP_NAME}" <${env.SMTP_USER}>`;
}

// logoAttachment: đính kèm logo inline (cid 'app-logo') nếu có templates/LOGO.png; trả về mảng attachment
function logoAttachment() {
  const logoPath = path.resolve(__dirname, '../../templates/LOGO.png');
  if (!fs.existsSync(logoPath)) return [];
  return [{ filename: 'logo.png', path: logoPath, cid: 'app-logo', contentDisposition: 'inline' as const }];
}

// sendVerificationEmailMail: gửi email xác minh tới `to` với `link` do Firebase Auth tạo; render xac-minh-email.html, tác dụng phụ là gửi qua SMTP
export async function sendVerificationEmailMail(to: string, link: string): Promise<void> {
  // %LINK% trong template là liên kết xác minh email do Firebase sinh ra
  const html = renderTemplate('xac-minh-email.html', { LINK: link });
  // Gửi mail kèm bản text dự phòng và logo inline
  await getTransporter().sendMail({
    from: fromAddress(),
    to,
    subject: 'Xác minh email cho tài khoản của bạn',
    html,
    text: `${APP_NAME}\n\nVui lòng xác minh email bằng liên kết sau:\n${link}\n\nNếu bạn không tạo tài khoản này, hãy bỏ qua email.`,
    attachments: logoAttachment(),
  });
}

// sendPasswordResetEmailMail: gửi email đặt lại mật khẩu tới `to` với `link` do Firebase Auth tạo; render dat-lai-mat-khau.html, tác dụng phụ là gửi qua SMTP
export async function sendPasswordResetEmailMail(to: string, link: string): Promise<void> {
  // %LINK% trong template là liên kết đặt lại mật khẩu do Firebase sinh ra
  const html = renderTemplate('dat-lai-mat-khau.html', { LINK: link });
  await getTransporter().sendMail({
    from: fromAddress(),
    to,
    subject: 'Đặt lại mật khẩu cho tài khoản của bạn',
    html,
    text: `${APP_NAME}\n\nĐặt lại mật khẩu bằng liên kết sau:\n${link}\n\nNếu bạn không yêu cầu, hãy bỏ qua email.`,
    attachments: logoAttachment(),
  });
}

// isMailConfigured: kiểm tra đã cấu hình đủ 4 biến SMTP chưa; trả về boolean
export function isMailConfigured(): boolean {
  return !!(env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS);
}
