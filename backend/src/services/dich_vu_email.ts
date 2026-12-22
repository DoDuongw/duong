import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { env } from '../config/moi_truong';

const APP_NAME = 'Ứng dụng Nhắc lịch uống thuốc & theo dõi sức khỏe người cao tuổi MediRemind';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  const host = env.SMTP_HOST;
  const port = env.SMTP_PORT;
  const user = env.SMTP_USER;
  const pass = env.SMTP_PASS;

  if (!host || !port || !user || !pass) {
    throw new Error(
      'Chưa cấu hình SMTP. Cần đặt SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS trong backend/.env',
    );
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: env.SMTP_SECURE ?? port === 465,
    auth: { user, pass },
  });

  return transporter;
}

function readTemplate(fileName: string): string {
  const full = path.resolve(__dirname, '../../templates', fileName);
  return fs.readFileSync(full, 'utf8');
}

function renderTemplate(fileName: string, vars: Record<string, string>): string {
  let html = readTemplate(fileName);
  for (const [key, value] of Object.entries(vars)) {
    html = html.split(`%${key}%`).join(value);
  }
  return html;
}

function fromAddress(): string {
  return env.MAIL_FROM || `"${APP_NAME}" <${env.SMTP_USER}>`;
}

function logoAttachment() {
  const logoPath = path.resolve(__dirname, '../../templates/LOGO.png');
  if (!fs.existsSync(logoPath)) return [];
  return [{ filename: 'logo.png', path: logoPath, cid: 'app-logo', contentDisposition: 'inline' as const }];
}

export async function sendVerificationEmailMail(to: string, link: string): Promise<void> {
  const html = renderTemplate('xac-minh-email.html', { LINK: link });
  await getTransporter().sendMail({
    from: fromAddress(),
    to,
    subject: 'Xác minh email cho tài khoản của bạn',
    html,
    text: `${APP_NAME}\n\nVui lòng xác minh email bằng liên kết sau:\n${link}\n\nNếu bạn không tạo tài khoản này, hãy bỏ qua email.`,
    attachments: logoAttachment(),
  });
}

export async function sendPasswordResetEmailMail(to: string, link: string): Promise<void> {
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

export function isMailConfigured(): boolean {
  return !!(env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS);
}
