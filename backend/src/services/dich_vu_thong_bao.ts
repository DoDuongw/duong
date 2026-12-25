import { LanUongThuoc, DoseOccurrenceDoc } from '../models/LanUongThuoc';
import { Thuoc, MedicationDoc } from '../models/Thuoc';
import { NguoiDung, UserDoc } from '../models/NguoiDung';
import { ThietBi } from '../models/ThietBi';
import { KetNoiNguoiThan } from '../models/KetNoiNguoiThan';
import { NhatKyThongBao } from '../models/NhatKyThongBao';
import { LichSuThongBao } from '../models/LichSuThongBao';
import { NhatKySucKhoe } from '../models/NhatKySucKhoe';
import { getMessagingOrNull } from '../config/firebase';
import { env } from '../config/moi_truong';
import { addMinutes, localYmd, todayLocal } from '../utils/thoi_gian';
import { treatmentInfo, treatmentSuffix } from '../utils/lieu_trinh';
import { MISSED_AFTER_MINUTES } from './dich_vu_lan_uong';

/** Loại thông báo do server chủ động gửi (khớp `notificationlogs.loai`). */
type PushKind = 'scheduled_reminder' | 'overdue' | 'snooze' | 'relative_alert' | 'wellness_check';

/** Nội dung push — gửi dạng data-only để Service Worker tự hiển thị (kiểm soát actions). */
export interface PushPayload {
  title: string;
  body: string;
  tag: string;
  /** Android notification channel; mặc định `med-reminders`. */
  channelId?: string;
  /** Category đã đăng ký ở app để hiện nút thao tác nhanh (iOS/Android). */
  categoryId?: string;
  data: Record<string, string>;
}

export interface PushResult {
  token: string;
  ok: boolean;
  /** Token không còn hiệu lực (unregistered/invalid) → đánh dấu device `invalid`, không thử lại. */
  invalid: boolean;
  error?: string;
}

/** Hàm gửi thật; tiêm được để test dùng sender giả (không gọi FCM thật). */
export type PushSender = (tokens: string[], payload: PushPayload) => Promise<PushResult[]>;

export interface NotifyDeps {
  sender: PushSender;
  /** Đồng hồ tiêm được (test dùng mốc cố định). */
  now?: Date;
  /** Hàm chờ tiêm được (test không chờ thật). */
  sleep?: (ms: number) => Promise<void>;
  /** Số lần thử tối đa cho một lần gửi (mặc định 3 — không retry vô hạn). */
  maxAttempts?: number;
}

export interface NotifyOutcome {
  status: 'sent' | 'failed' | 'expired' | 'skipped';
  reason?: string;
  sent?: number;
  invalid?: number;
}

export const DEFAULT_MAX_ATTEMPTS = 3;
/** Backoff giữa các lần thử: 1s / 5s / 15s (NOTIFICATION_PLAN §4). */
const RETRY_BACKOFF_MS = [1000, 5000, 15000];
/** Cửa sổ gửi push trễ tối đa (phút) — tránh "dội" thông báo cũ khi server vừa bật lại. */
const NOTIFY_WINDOW_MINUTES = 30;

/**
 * Chỉ trạng thái `confirmed` là đã xác nhận uống thuốc → không báo người thân.
 * Mọi trạng thái còn lại (pending/snoozed/overdue/missed/cannot_take) đều báo.
 */
const RELATIVE_ALERT_SKIP_STATUS = 'confirmed';

const DEFAULT_SLEEP = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
/** Kênh Android mặc định cho nhắc lịch / quá giờ / nhắc lại / báo người thân. */
const DEFAULT_CHANNEL_ID = 'med-reminders';

// H?m isInvalidTokenError: th?c hi?n nghi?p v? "isInvalidTokenError" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
function isInvalidTokenError(code: string | undefined): boolean {
  if (!code) return false;
  return (
    code === 'messaging/registration-token-not-registered' ||
    code === 'messaging/invalid-registration-token' ||
    code === 'messaging/invalid-argument'
  );
}

// H?m isExpoPushToken: th?c hi?n nghi?p v? "isExpoPushToken" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
function isExpoPushToken(token: string): boolean {
  return /^Expo(nent)?PushToken\[.+\]$/.test(token);
}

// H?m isExpoInvalidError: th?c hi?n nghi?p v? "isExpoInvalidError" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
function isExpoInvalidError(error: string | undefined): boolean {
  return error === 'DeviceNotRegistered' || error === 'InvalidCredentials';
}

// H?m sendViaExpo: th?c hi?n nghi?p v? "sendViaExpo" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function sendViaExpo(tokens: string[], payload: PushPayload): Promise<PushResult[]> {
  try {
    const fetchFn: typeof fetch | undefined = (globalThis as any).fetch;
    if (!fetchFn) {
      return tokens.map((token) => ({ token, ok: false, invalid: false, error: 'fetch_unavailable' }));
    }
    const messages = tokens.map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      data: payload.data,
      sound: 'default',
      priority: 'high',
      channelId: payload.channelId || 'med-reminders',
      categoryId: payload.categoryId,
    }));
    const res = await fetchFn('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Accept-encoding': 'gzip, deflate', 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
    });
    const json: any = await res.json().catch(() => ({}));
    const tickets: any[] = Array.isArray(json?.data) ? json.data : [];
    return tokens.map((token, i) => {
      const t = tickets[i] || {};
      const ok = t.status === 'ok';
      const err = t.details?.error || t.message;
      return { token, ok, invalid: !ok && isExpoInvalidError(err), error: ok ? undefined : String(err || 'expo_push_failed') };
    });
  } catch (e) {
    return tokens.map((token) => ({ token, ok: false, invalid: false, error: (e as Error).message }));
  }
}

// H?m sendViaFcm: th?c hi?n nghi?p v? "sendViaFcm" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function sendViaFcm(tokens: string[], payload: PushPayload): Promise<PushResult[]> {
  const messaging = getMessagingOrNull();
  if (!messaging) {
    return tokens.map((token) => ({ token, ok: false, invalid: false, error: 'FIREBASE_NOT_CONFIGURED' }));
  }
  const response = await messaging.sendEachForMulticast({
    tokens,
    notification: { title: payload.title, body: payload.body },
    data: payload.data,
    android: {
      priority: 'high',
      notification: {
        channelId: payload.channelId || 'med-reminders',
        sound: 'default',
        tag: payload.tag,
      },
    },
    apns: {
      headers: { 'apns-priority': '10', 'apns-push-type': 'alert' },
      payload: {
        aps: {
          alert: { title: payload.title, body: payload.body },
          sound: 'default',
          'thread-id': payload.tag,
          ...(payload.categoryId ? { category: payload.categoryId } : {}),
        },
      },
    },
    webpush: {
      headers: { Urgency: 'high', TTL: '600' },
      notification: { title: payload.title, body: payload.body, tag: payload.tag },
      data: payload.data,
      fcmOptions: payload.data.url ? { link: payload.data.url } : undefined,
    },
  });
  return response.responses.map((r, i) => ({
    token: tokens[i],
    ok: r.success,
    invalid: isInvalidTokenError(r.error?.code),
    error: r.error ? r.error.code ?? r.error.message : undefined,
  }));
}

/**
 * Sender thật: hỗ trợ cả Expo Push Token (Expo Push Service, phù hợp Expo Go/dev)
 * và token FCM/native (Firebase Admin). Nếu Firebase Admin chưa cấu hình, vẫn gửi được
 * các token Expo Push; token FCM sẽ ghi lỗi `FIREBASE_NOT_CONFIGURED`.
 */
export const firebasePushSender: PushSender = async (tokens, payload) => {
  const expoTokens = tokens.filter(isExpoPushToken);
  const fcmTokens = tokens.filter((t) => !isExpoPushToken(t));
  const results: PushResult[] = [];
  if (expoTokens.length) results.push(...(await sendViaExpo(expoTokens, payload)));
  if (fcmTokens.length) results.push(...(await sendViaFcm(fcmTokens, payload)));
  // preserve input order
  const byToken = new Map<string, PushResult[]>();
  for (const r of results) {
    const arr = byToken.get(r.token) || [];
    arr.push(r);
    byToken.set(r.token, arr);
  }
  return tokens.map((t) => (byToken.get(t) || [{ token: t, ok: false, invalid: false, error: 'missing_result' }]).shift()!);
};

interface DoseContext {
  dose: DoseOccurrenceDoc;
  medication: MedicationDoc | null;
  owner: UserDoc | null;
  timezone: string;
}

// H?m loadDoseContext: th?c hi?n nghi?p v? "loadDoseContext" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function loadDoseContext(doseId: string): Promise<DoseContext | null> {
  const dose = await LanUongThuoc.findById(doseId);
  if (!dose) return null;
  const [medication, owner] = await Promise.all([
    Thuoc.findById(dose.thuoc_id),
    NguoiDung.findById(dose.nguoi_dung_id),
  ]);
  return { dose, medication, owner, timezone: owner?.mui_gio || env.TZ_DEFAULT };
}

// reminderPayload: tạo push nhắc đến giờ kèm tên thuốc, giờ, liều, hướng dẫn và "ngày thứ mấy" của liệu trình
function reminderPayload(ctx: DoseContext, tz: string): PushPayload {
  const dose = ctx.dose;
  const name = ctx.medication?.ten_thuoc ?? 'Thuốc';
  const time = new Intl.DateTimeFormat('vi-VN', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dose.thoi_gian_du_kien);
  const dosage = ctx.medication?.lieu_luong ? ` — ${ctx.medication.lieu_luong}` : '';
  const instructions = ctx.medication?.huong_dan ? ` (${ctx.medication.huong_dan})` : '';
  // progress: nhãn tiến độ liệu trình tại ngày của liều, ví dụ " • Ngày thứ 3/14"
  const progress = treatmentSuffix(ctx.medication, dose.thoi_gian_du_kien, tz);
  const shortBody = `${name} — ${time}${dosage}${progress}`;
  return {
    title: 'Đến giờ uống thuốc',
    body: `${name} — ${time}${dosage}${instructions}${progress}`,
    tag: `dose-${dose.id}`,
    channelId: DEFAULT_CHANNEL_ID,
    data: {
      type: 'dose_reminder',
      doseId: dose.id,
      title: 'Đến giờ uống thuốc',
      body: shortBody,
      tag: `dose-${dose.id}`,
      url: `/lan_uong/${dose.id}`,
    },
  };
}

// overduePayload: tạo push quá giờ kèm tên thuốc và ngày thứ mấy của liệu trình
function overduePayload(ctx: DoseContext): PushPayload {
  const dose = ctx.dose;
  const name = ctx.medication?.ten_thuoc ?? 'Thuốc';
  const progress = treatmentSuffix(ctx.medication, dose.thoi_gian_du_kien, ctx.timezone);
  const body = `Bạn chưa xác nhận đã uống ${name}.${progress}`;
  return {
    title: 'Quá giờ uống thuốc',
    body,
    tag: `dose-overdue-${dose.id}`,
    channelId: DEFAULT_CHANNEL_ID,
    data: {
      type: 'dose_overdue',
      doseId: dose.id,
      title: 'Quá giờ uống thuốc',
      body,
      tag: `dose-overdue-${dose.id}`,
      url: `/lan_uong/${dose.id}`,
    },
  };
}

// snoozePayload: tạo push nhắc lại kèm tên thuốc và ngày thứ mấy của liệu trình
function snoozePayload(ctx: DoseContext): PushPayload {
  const dose = ctx.dose;
  const name = ctx.medication?.ten_thuoc ?? 'Thuốc';
  const progress = treatmentSuffix(ctx.medication, dose.thoi_gian_du_kien, ctx.timezone);
  const body = `Đến giờ uống lại ${name}.${progress}`;
  return {
    title: 'Nhắc lại: uống thuốc',
    body,
    tag: `dose-snooze-${dose.id}`,
    channelId: DEFAULT_CHANNEL_ID,
    data: {
      type: 'dose_snooze',
      doseId: dose.id,
      title: 'Nhắc lại: uống thuốc',
      body,
      tag: `dose-snooze-${dose.id}`,
      url: `/lan_uong/${dose.id}`,
    },
  };
}

// wellnessCheckBody: nội dung hỏi thăm sức khỏe sau khi uống, kèm tên thuốc và tiến độ liệu trình
function wellnessCheckBody(ctx: DoseContext): string {
  const name = ctx.medication?.ten_thuoc ?? 'thuốc';
  const progress = treatmentSuffix(ctx.medication, ctx.dose.thoi_gian_du_kien, ctx.timezone);
  return `Bạn cảm thấy thế nào sau khi uống ${name}?${progress} Hãy theo dõi sức khỏe và báo cho người thân nếu thấy bất thường.`;
}

// H?m wellnessCheckPayload: th?c hi?n nghi?p v? "wellnessCheckPayload" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
function wellnessCheckPayload(ctx: DoseContext, healthLogId: string): PushPayload {
  const dose = ctx.dose;
  const body = wellnessCheckBody(ctx);
  const url = `/nhat_ky_suc_khoe?logId=${encodeURIComponent(healthLogId)}`;
  return {
    title: 'Hỏi thăm sức khỏe',
    body,
    tag: `dose-wellness-${dose.id}`,
    // Channel mới để thiết bị đã cài bản cũ nhận được cấu hình heads-up/sound mới
    // (Android không cho đổi importance/sound của channel đã tạo).
    channelId: 'med-wellness-v2',
    // App đăng ký category này để hiện nút chọn nhanh tình trạng sức khỏe.
    categoryId: 'wellness_check',
    data: {
      type: 'wellness_check',
      doseId: dose.id,
      healthLogId,
      title: 'Hỏi thăm sức khỏe',
      body,
      tag: `dose-wellness-${dose.id}`,
      url,
    },
  };
}

// relativeAlertPayload: tạo push cho người thân phản ánh ĐÚNG trạng thái/lý do người dùng đã chọn (không gộp chung thành "không khỏe")
function relativeAlertPayload(ctx: DoseContext, cannotTake = false): PushPayload {
  const dose = ctx.dose;
  const name = ctx.medication?.ten_thuoc ?? 'Thuốc';
  const ownerName = ctx.owner?.ho_ten ?? 'Người thân';
  const fmtTime = (date: Date) =>
    new Intl.DateTimeFormat('vi-VN', {
      timeZone: ctx.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  const time = fmtTime(dose.thoi_gian_du_kien);
  // progress: " • Ngày thứ X/Y" để người thân cũng biết đang ở ngày nào của liệu trình
  const progress = treatmentSuffix(ctx.medication, dose.thoi_gian_du_kien, ctx.timezone);
  const reason = dose.ly_do_khong_uong?.trim() ?? '';

  let title: string;
  let body: string;
  if (cannotTake || dose.trang_thai === 'cannot_take') {
    title = 'Người thân không thể uống thuốc';
    body = `${ownerName} báo không thể uống ${name} lúc ${time}. Lý do: ${reason || 'Không nêu rõ'}${progress}`;
  } else if (dose.trang_thai === 'snoozed') {
    title = 'Người thân hẹn nhắc lại thuốc';
    const snoozeAt = dose.hoan_den ? ` (hẹn nhắc lại lúc ${fmtTime(dose.hoan_den)})` : '';
    body = `${ownerName} đã hẹn nhắc lại ${name} lúc ${time}${snoozeAt} nhưng chưa xác nhận đã uống.${progress}`;
  } else if (dose.trang_thai === 'overdue') {
    title = 'Người thân quá giờ uống thuốc';
    body = `${ownerName} chưa xác nhận đã uống ${name} lúc ${time} (đã quá giờ).${progress}`;
  } else if (dose.trang_thai === 'missed') {
    title = 'Người thân bỏ lỡ lần uống thuốc';
    body = `${ownerName} đã bỏ lỡ lần uống ${name} lúc ${time}.${progress}`;
  } else {
    title = 'Người thân chưa uống thuốc';
    body = `${ownerName} chưa uống thuốc ${name} lúc ${time}.${progress}`;
  }
  const tag = `dose-relative-${dose.id}`;
  return {
    title,
    body,
    tag,
    channelId: DEFAULT_CHANNEL_ID,
    data: {
      type: 'relative_alert',
      doseId: dose.id,
      title,
      body,
      tag,
      // Trạng thái + lý do gốc để app người thân hiển thị đúng lựa chọn của người dùng
      trang_thai: dose.trang_thai,
      ly_do_khong_uong: reason,
      lieu_trinh: progress.replace(/^ • /, ''),
      url: `/lan_uong/${dose.id}`,
    },
  };
}

/** Token của mọi thiết bị đang hoạt động của một người dùng. */
async function activeTokensForUser(userId: string): Promise<string[]> {
  const devices = await ThietBi.find({
    nguoi_dung_id: userId,
    trang_thai: 'active',
    bat_thong_bao: true,
  });
  return devices.map((d) => d.fcm_token);
}

/** Token của mọi thiết bị đang hoạt động của nhiều người dùng. */
async function activeTokensForUsers(userIds: string[]): Promise<string[]> {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return [];
  const devices = await ThietBi.find({
    nguoi_dung_id: { $in: ids },
    trang_thai: 'active',
    bat_thong_bao: true,
  });
  return devices.map((d) => d.fcm_token);
}

/**
 * Ghi lịch sử thông báo cho người nhận. Dùng `event_key` để gộp các lần retry/cron
 * của cùng một sự kiện, nhưng vẫn cập nhật trạng thái mới nhất (failed → sent).
 */
async function recordNotificationHistory(params: {
  recipientUserIds: string[];
  doseId: string;
  kind: PushKind;
  payload: PushPayload;
  status: 'sent' | 'failed' | 'expired';
  error: string | null;
  sentAt: Date;
}): Promise<void> {
  const userIds = Array.from(new Set(params.recipientUserIds.filter(Boolean)));
  if (userIds.length === 0) return;
  const eventKey = params.payload.tag || `${params.doseId}:${params.kind}`;
  // Dùng tên field thật trong MongoDB (giờ là tiếng Việt).
  try {
    await LichSuThongBao.bulkWrite(
      userIds.map((nguoi_dung_id) => ({
        updateOne: {
          filter: { nguoi_dung_id, event_key: eventKey },
          update: {
            $set: {
              lan_uong_thuoc_id: params.doseId,
              loai: params.kind,
              tieu_de: params.payload.title,
              noi_dung: params.payload.body,
              du_lieu: params.payload.data ?? null,
              trang_thai: params.status,
              loi: params.error,
              gui_luc: params.sentAt,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  } catch {
    // Lịch sử chỉ để hiển thị; lỗi ghi lịch sử không được làm hỏng luồng gửi nhắc thuốc.
  }
}

/**
 * Xác định trạng thái gửi cho từng người nhận dựa trên kết quả từng token.
 * Giúp trường hợp nhiều người thân: người có token lỗi vẫn thấy "chưa gửi được",
 * người nhận thành công thấy "đã gửi".
 */
async function resolveRecipientStatuses(
  tokens: string[],
  results: PushResult[],
  explicitRecipientUserIds: string[],
  overallStatus: 'sent' | 'failed' | 'expired',
  overallError: string | null,
): Promise<Array<{ userId: string; status: 'sent' | 'failed' | 'expired'; error: string | null }>> {
  if (explicitRecipientUserIds.length === 0) {
    const lookupTokens = overallStatus === 'sent' ? results.filter((r) => r.ok).map((r) => r.token) : tokens;
    const devices =
      lookupTokens.length > 0
        ? await ThietBi.find({ fcm_token: { $in: lookupTokens } }).select('nguoi_dung_id')
        : [];
    const ids = Array.from(new Set(devices.map((d) => d.nguoi_dung_id.toString())));
    return ids.map((userId) => ({ userId, status: overallStatus, error: overallError }));
  }

  const devices =
    tokens.length > 0 ? await ThietBi.find({ fcm_token: { $in: tokens } }).select('nguoi_dung_id fcm_token') : [];
  const tokenToUser = new Map(devices.map((d) => [d.fcm_token, d.nguoi_dung_id.toString()]));
  const resultsByUser = new Map<string, PushResult[]>();
  for (const r of results) {
    const uid = tokenToUser.get(r.token);
    if (!uid) continue;
    const list = resultsByUser.get(uid) ?? [];
    list.push(r);
    resultsByUser.set(uid, list);
  }

  return Array.from(new Set(explicitRecipientUserIds.filter(Boolean))).map((userId) => {
    const userResults = resultsByUser.get(userId) ?? [];
    if (userResults.length === 0) {
      return { userId, status: 'failed' as const, error: 'no_active_device' };
    }
    const ok = userResults.some((r) => r.ok);
    const allInvalid = userResults.every((r) => r.invalid);
    const status: 'sent' | 'failed' | 'expired' = ok ? 'sent' : allInvalid ? 'expired' : 'failed';
    const error = ok
      ? null
      : userResults.find((r) => !r.ok && r.error)?.error ?? (status === 'expired' ? 'token_invalid' : overallError);
    return { userId, status, error };
  });
}

// H?m sendPushToTokens: th?c hi?n nghi?p v? "sendPushToTokens" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function sendPushToTokens(
  tokens: string[],
  doseId: string,
  kind: PushKind,
  payload: PushPayload,
  deps: NotifyDeps,
  options: {
    maxAttempts: number;
    alreadySent: boolean;
    markReminded?: boolean;
    /** Người dùng dự kiến nhận thông báo (kể cả khi chưa có thiết bị/token). */
    recipientUserIds?: string[];
  },
): Promise<NotifyOutcome> {
  if (options.alreadySent) return { status: 'skipped', reason: 'already_sent' };

  const now = deps.now ?? new Date();
  const sleep = deps.sleep ?? DEFAULT_SLEEP;

  if (tokens.length === 0) {
    // Chỉ ghi một log "không có thiết bị" cho mỗi dose+kind để tránh spam mỗi phút,
    // nhưng vẫn cho phép cron thử lại khi người dùng đăng ký thiết bị trong cửa sổ cảnh báo.
    const existingNoDevice = await NhatKyThongBao.exists({
      lan_uong_thuoc_id: doseId,
      loai: kind,
      loi: 'no_active_device',
    });
    if (!existingNoDevice) {
      await NhatKyThongBao.create({
        lan_uong_thuoc_id: doseId,
        thiet_bi_id: null,
        kenh: 'fcm',
        loai: kind,
        gui_luc: now,
        trang_thai: 'failed',
        loi: 'no_active_device',
      });
    }
    await recordNotificationHistory({
      recipientUserIds: options.recipientUserIds ?? [],
      doseId,
      kind,
      payload,
      status: 'failed',
      error: 'no_active_device',
      sentAt: now,
    });
    return { status: 'failed', reason: 'no_active_device' };
  }

  let results: PushResult[] = [];
  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    try {
      results = await deps.sender(tokens, payload);
    } catch (e) {
      results = tokens.map((token) => ({ token, ok: false, invalid: false, error: (e as Error).message }));
    }
    const retryable = results.some((r) => !r.ok && !r.invalid);
    if (!retryable) break;
    if (attempt < options.maxAttempts) await sleep(RETRY_BACKOFF_MS[attempt - 1]);
  }

  const invalidTokens = results.filter((r) => r.invalid).map((r) => r.token);
  if (invalidTokens.length > 0) {
    await ThietBi.updateMany({ fcm_token: { $in: invalidTokens } }, { $set: { trang_thai: 'invalid' } });
  }

  const sent = results.filter((r) => r.ok).length;
  const status = sent > 0 ? 'sent' : invalidTokens.length === tokens.length ? 'expired' : 'failed';
  const error =
    status === 'sent'
      ? null
      : results.find((r) => !r.ok && r.error)?.error ?? (status === 'expired' ? 'token_invalid' : 'send_failed');

  await NhatKyThongBao.create({
    lan_uong_thuoc_id: doseId,
    thiet_bi_id: null,
    kenh: 'fcm',
    loai: kind,
    gui_luc: now,
    trang_thai: status,
    loi: error,
  });

  // Lịch sử thông báo cho người dùng: ghi cả khi gửi lỗi để tab "Thông báo"
  // phản ánh đúng thực tế (ví dụ chưa có thiết bị nhận push).
  const recipientStatuses = await resolveRecipientStatuses(
    tokens,
    results,
    options.recipientUserIds ?? [],
    status,
    error,
  );
  for (const recipient of recipientStatuses) {
    await recordNotificationHistory({
      recipientUserIds: [recipient.userId],
      doseId,
      kind,
      payload,
      status: recipient.status,
      error: recipient.error,
      sentAt: now,
    });
  }

  if (status === 'sent' && options.markReminded) {
    await LanUongThuoc.updateOne({ _id: doseId }, { $set: { thoi_gian_nhac: now } });
  }

  return { status, sent, invalid: invalidTokens.length };
}

/** Gửi push tới thiết bị của chủ hồ sơ (dùng cho nhắc giờ uống / snooze / quá giờ). */
async function sendDosePush(
  ctx: DoseContext,
  kind: PushKind,
  payload: PushPayload,
  deps: NotifyDeps,
  options: { maxAttempts: number; alreadySent: boolean },
): Promise<NotifyOutcome> {
  const tokens = await activeTokensForUser(ctx.dose.nguoi_dung_id);
  return sendPushToTokens(tokens, ctx.dose.id, kind, payload, deps, {
    maxAttempts: options.maxAttempts,
    alreadySent: options.alreadySent,
    markReminded: true,
    recipientUserIds: [ctx.dose.nguoi_dung_id],
  });
}

/** Số lần đã gửi thành công (chỉ tính 'sent') cho một dose + kind. */
async function sentCount(doseId: string, kind: PushKind): Promise<number> {
  return NhatKyThongBao.countDocuments({ lan_uong_thuoc_id: doseId, loai: kind, trang_thai: 'sent' });
}

// H?m terminalSent: th?c hi?n nghi?p v? "terminalSent" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function terminalSent(doseId: string, kind: PushKind): Promise<boolean> {
  const count = await NhatKyThongBao.countDocuments({
    lan_uong_thuoc_id: doseId,
    loai: kind,
    trang_thai: { $in: ['sent', 'expired'] },
  });
  return count > 0;
}

// H?m attemptCount: th?c hi?n nghi?p v? "attemptCount" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function attemptCount(doseId: string, kind: PushKind): Promise<number> {
  return NhatKyThongBao.countDocuments({ lan_uong_thuoc_id: doseId, loai: kind });
}

/**
 * Nhắc giờ uống: chỉ gửi khi lần uống còn `pending` và thuốc còn hoạt động.
 * Đã xác nhận / không thể uống / ngừng thuốc → bỏ qua (N2).
 */
export async function notifyDoseReminder(doseId: string, deps: NotifyDeps): Promise<NotifyOutcome> {
  const ctx = await loadDoseContext(doseId);
  if (!ctx) return { status: 'skipped', reason: 'not_found' };
  if (ctx.dose.trang_thai !== 'pending') return { status: 'skipped', reason: `status:${ctx.dose.trang_thai}` };
  if (!ctx.medication || ctx.medication.trang_thai !== 'active') {
    return { status: 'skipped', reason: 'medication_inactive' };
  }
  const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const alreadySent = (await terminalSent(doseId, 'scheduled_reminder')) || (await attemptCount(doseId, 'scheduled_reminder')) >= maxAttempts;
  return sendDosePush(ctx, 'scheduled_reminder', reminderPayload(ctx, ctx.timezone), deps, {
    maxAttempts,
    alreadySent,
  });
}

/** Nhắc lại sau snooze: gửi khi đã tới `hoan_den`; mỗi lần snooze một push mới. */
export async function notifyDoseSnooze(doseId: string, deps: NotifyDeps): Promise<NotifyOutcome> {
  const ctx = await loadDoseContext(doseId);
  if (!ctx) return { status: 'skipped', reason: 'not_found' };
  const dose = ctx.dose;
  if (dose.trang_thai !== 'snoozed') return { status: 'skipped', reason: `status:${dose.trang_thai}` };
  const now = deps.now ?? new Date();
  if (dose.hoan_den && dose.hoan_den.getTime() > now.getTime()) {
    return { status: 'skipped', reason: 'not_due' };
  }
  if (!ctx.medication || ctx.medication.trang_thai !== 'active') {
    return { status: 'skipped', reason: 'medication_inactive' };
  }
  const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const sent = await sentCount(doseId, 'snooze');
  const alreadySent = sent >= dose.so_lan_hoan || (await attemptCount(doseId, 'snooze')) >= maxAttempts * Math.max(1, dose.so_lan_hoan);
  return sendDosePush(ctx, 'snooze', snoozePayload(ctx), deps, { maxAttempts, alreadySent });
}

/** Nhắc khi quá giờ (trạng thái `overdue`) — mỗi lần uống chỉ gửi một lần. */
export async function notifyDoseOverdue(doseId: string, deps: NotifyDeps): Promise<NotifyOutcome> {
  const ctx = await loadDoseContext(doseId);
  if (!ctx) return { status: 'skipped', reason: 'not_found' };
  if (ctx.dose.trang_thai !== 'overdue') return { status: 'skipped', reason: `status:${ctx.dose.trang_thai}` };
  if (!ctx.medication || ctx.medication.trang_thai !== 'active') {
    return { status: 'skipped', reason: 'medication_inactive' };
  }
  const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const alreadySent = (await terminalSent(doseId, 'overdue')) || (await attemptCount(doseId, 'overdue')) >= maxAttempts;
  return sendDosePush(ctx, 'overdue', overduePayload(ctx), deps, { maxAttempts, alreadySent });
}

/**
 * Thông báo người thân (NOTIFICATION_PLAN §3.4): chỉ bỏ qua khi lần uống đã
 * `confirmed` (đã xác nhận uống thuốc). Mọi trạng thái còn lại — kể cả
 * `cannot_take` (không uống được / đang bận) — đều gửi push tới thiết bị của
 * mọi người thân có kết nối `active` và `quyen.canh_bao_nguoi_than = true`.
 * Chống trùng theo từng người nhận (dose + kind + user): người đã nhận thành công
 * sẽ không nhận lại; người chưa nhận (chưa có thiết bị, token lỗi) vẫn được thử lại
 * trong cửa sổ cảnh báo của cron.
 */
export async function notifyRelativeAlert(
  doseId: string,
  deps: NotifyDeps,
): Promise<NotifyOutcome> {
  const ctx = await loadDoseContext(doseId);
  if (!ctx) return { status: 'skipped', reason: 'not_found' };
  const isCannotTake = ctx.dose.trang_thai === 'cannot_take';
  if (ctx.dose.trang_thai === RELATIVE_ALERT_SKIP_STATUS) {
    return { status: 'skipped', reason: `status:${ctx.dose.trang_thai}` };
  }
  if (!ctx.medication || ctx.medication.trang_thai !== 'active') {
    return { status: 'skipped', reason: 'medication_inactive' };
  }

  const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  // Dotted path với alias tiếng Việt: không dùng dạng object `{ quyen: { ... } }`.
  // Hỗ trợ cả hai chiều kết nối: người uống thuốc có thể là chủ hồ sơ (người tạo
  // mã mời) hoặc là người thân (người nhập mã), tuỳ cách hai bên kết nối.
  const doseOwnerId = ctx.dose.nguoi_dung_id.toString();
  const connections = await KetNoiNguoiThan.find({
    trang_thai: 'active',
    'quyen.canh_bao_nguoi_than': true,
    $or: [{ chu_so_huu_id: ctx.dose.nguoi_dung_id }, { nguoi_than_id: ctx.dose.nguoi_dung_id }],
  });
  if (connections.length === 0) return { status: 'skipped', reason: 'no_relative' };

  const relativeIds = Array.from(
    new Set(
      connections
        .map((conn) =>
          conn.chu_so_huu_id.toString() === doseOwnerId
            ? conn.nguoi_than_id.toString()
            : conn.chu_so_huu_id.toString(),
        )
        .filter((id) => id !== doseOwnerId),
    ),
  );
  if (relativeIds.length === 0) return { status: 'skipped', reason: 'no_relative' };
  // Theo dõi thành công theo từng người nhận: người thân đăng ký thiết bị muộn vẫn
  // nhận được cảnh báo nếu người thân khác đã nhận trước đó.
  const sentHistories = await LichSuThongBao.find({
    lan_uong_thuoc_id: doseId,
    loai: 'relative_alert',
    trang_thai: 'sent',
  }).select('nguoi_dung_id');
  const sentIds = new Set(sentHistories.map((h) => h.nguoi_dung_id.toString()));
  const pendingIds = relativeIds.filter((id) => !sentIds.has(id));
  if (pendingIds.length === 0) return { status: 'skipped', reason: 'already_sent' };

  // Chỉ giới hạn các lần gửi thất bại thực sự (đã có thiết bị nhưng gửi lỗi).
  // Lỗi no_active_device không tính để cron còn thử lại khi người thân đăng ký máy.
  const failedAttempts = await NhatKyThongBao.countDocuments({
    lan_uong_thuoc_id: doseId,
    loai: 'relative_alert',
    trang_thai: { $ne: 'sent' },
    loi: { $nin: ['no_active_device'] },
  });
  if (failedAttempts >= maxAttempts) return { status: 'skipped', reason: 'already_sent' };

  const tokens = await activeTokensForUsers(pendingIds);
  const payload = relativeAlertPayload(ctx, isCannotTake);
  return sendPushToTokens(tokens, ctx.dose.id, 'relative_alert', payload, deps, {
    maxAttempts,
    alreadySent: false,
    markReminded: false,
    recipientUserIds: pendingIds,
  });
}

/** Cửa sổ "bắt kịp" cho push hỏi thăm sức khỏe (phút) — tránh gửi muộn sau khi server downtime dài. */
const WELLNESS_CATCHUP_MINUTES = 5;

/**
 * Push hỏi thăm sức khỏe: gửi tới chủ hồ sơ sau khi đã xác nhận uống thuốc
 * `WELLNESS_CHECK_AFTER_MINUTES` phút. Mỗi lần uống chỉ gửi một lần
 * (chống trùng theo dose+kind='wellness_check').
 */
export async function notifyDoseWellnessCheck(doseId: string, deps: NotifyDeps): Promise<NotifyOutcome> {
  const ctx = await loadDoseContext(doseId);
  if (!ctx) return { status: 'skipped', reason: 'not_found' };
  const dose = ctx.dose;
  if (dose.trang_thai !== 'confirmed') return { status: 'skipped', reason: `status:${dose.trang_thai}` };
  if (!dose.thoi_gian_xac_nhan) return { status: 'skipped', reason: 'not_confirmed_at' };
  const now = deps.now ?? new Date();
  const dueAt = addMinutes(dose.thoi_gian_xac_nhan, env.WELLNESS_CHECK_AFTER_MINUTES);
  if (dueAt.getTime() > now.getTime()) return { status: 'skipped', reason: 'not_due' };
  if (!ctx.medication || ctx.medication.trang_thai !== 'active') {
    return { status: 'skipped', reason: 'medication_inactive' };
  }

  const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const alreadySent =
    (await terminalSent(doseId, 'wellness_check')) ||
    (await attemptCount(doseId, 'wellness_check')) >= maxAttempts;
  if (alreadySent) return { status: 'skipped', reason: 'already_sent' };

  const tokens = await activeTokensForUser(dose.nguoi_dung_id);
  // Lưu vào nhật ký sức khỏe trước khi gửi push: mục vẫn còn để xem/trả lời
  // ngay cả khi thiết bị chưa đăng ký nhận thông báo. Lấy lại id để nhét vào
  // push, giúp nút thao tác nhanh trả lời đúng mục ngay từ banner.
  const healthLog = await NhatKySucKhoe.findOneAndUpdate(
    { lan_uong_thuoc_id: dose.id },
    {
      $setOnInsert: {
        nguoi_dung_id: dose.nguoi_dung_id,
        lan_uong_thuoc_id: dose.id,
        thuoc_id: dose.thuoc_id,
        ten_thuoc: ctx.medication?.ten_thuoc ?? null,
        loai: 'wellness_check',
        thoi_gian_du_kien: dose.thoi_gian_du_kien,
        thoi_gian_xac_nhan: dose.thoi_gian_xac_nhan,
        thoi_gian_hoi: now,
        cau_hoi: wellnessCheckBody(ctx),
        cau_tra_loi: null,
        ghi_chu_tra_loi: null,
        thoi_gian_tra_loi: null,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  if (!healthLog) return { status: 'failed', reason: 'health_log_not_saved' };

  const payload = wellnessCheckPayload(ctx, String(healthLog._id));
  return sendPushToTokens(tokens, dose.id, 'wellness_check', payload, deps, {
    maxAttempts,
    alreadySent: false,
    // Không đụng `thoi_gian_nhac` của liều uống.
    markReminded: false,
    recipientUserIds: [dose.nguoi_dung_id],
  });
}

export interface ProcessResult {
  reminders: number;
  snoozes: number;
  overdue: number;
  relativeAlerts: number;
  wellnessChecks: number;
  scanned: number;
}

/**
 * Job cron (mỗi phút): quét lần uống đến hạn và gửi push.
 * - `pending` trong cửa sổ NOTIFY_WINDOW_MINUTES → nhắc giờ uống
 * - `snoozed` đã tới `hoan_den` → nhắc lại
 * - `overdue` mới chuyển (trong MISSED_AFTER_MINUTES) → nhắc quá giờ
 * - chưa xác nhận quá `RELATIVE_ALERT_AFTER_MINUTES` → báo người thân có bật `canh_bao_nguoi_than`
 * - `cannot_take` (không uống được / đang bận) → báo người thân, kể cả khi push tức thời lúc bấm bị lỗi
 * - `missed` mới chuyển → lưới an toàn: vẫn báo người thân nếu lúc tới ngưỡng server đang tắt
 */
export async function processDueNotifications(deps: NotifyDeps): Promise<ProcessResult> {
  const now = deps.now ?? new Date();
  const windowStart = addMinutes(now, -NOTIFY_WINDOW_MINUTES);
  const overdueStart = addMinutes(now, -MISSED_AFTER_MINUTES);
  const missedStart = addMinutes(now, -(MISSED_AFTER_MINUTES + NOTIFY_WINDOW_MINUTES));
  const alertThreshold = addMinutes(now, -env.RELATIVE_ALERT_AFTER_MINUTES);
  const alertWindowStart = addMinutes(
    now,
    -(env.RELATIVE_ALERT_AFTER_MINUTES + NOTIFY_WINDOW_MINUTES),
  );

  const pendingDue = await LanUongThuoc.find({
    trang_thai: 'pending', // Đến giờ uống thuốc
    thoi_gian_du_kien: { $lte: now, $gt: windowStart },
  }).limit(200);

  const snoozedDue = await LanUongThuoc.find({
    trang_thai: 'snoozed', // Đang hoãn nhắc lại
    hoan_den: { $lte: now, $gt: overdueStart },
  }).limit(200);

  const overdueDue = await LanUongThuoc.find({
    trang_thai: 'overdue', // Qúa giờ uống thuốc
    thoi_gian_du_kien: { $lte: now, $gt: overdueStart },
  }).limit(200);

  const missedDue = await LanUongThuoc.find({
    trang_thai: 'missed', //Bỏ lỡ thuốc
    thoi_gian_du_kien: { $lte: overdueStart, $gt: missedStart },
  }).limit(200);

  // Chưa xác nhận quá ngưỡng: mốc tính là giờ nhắc lại cuối (`hoan_den`) nếu đã nhắc lại.
  const alertOverdueDue = await LanUongThuoc.find({
    trang_thai: 'overdue',
    thoi_gian_du_kien: { $lte: alertThreshold, $gt: alertWindowStart },
  }).limit(200);

  const alertSnoozedDue = await LanUongThuoc.find({
    trang_thai: 'snoozed',
    hoan_den: { $lte: alertThreshold, $gt: alertWindowStart },
  }).limit(200);

  const alertPendingDue = await LanUongThuoc.find({
    trang_thai: 'pending',
    thoi_gian_du_kien: { $lte: alertThreshold, $gt: alertWindowStart },
  }).limit(200);

  // Lưới an toàn cho trường hợp bấm "không thể uống" nhưng push tức thời thất bại
  // (ví dụ người thân chưa đăng ký thiết bị); cron sẽ thử lại khi có thiết bị.
  const alertCannotTakeDue = await LanUongThuoc.find({
    trang_thai: 'cannot_take',
    thoi_gian_du_kien: { $lte: alertThreshold, $gt: alertWindowStart },
  }).limit(200);

  // Đã xác nhận đủ lâu → push hỏi thăm sức khỏe (chống trùng theo dose+kind).
  const wellnessThreshold = addMinutes(now, -env.WELLNESS_CHECK_AFTER_MINUTES);
  const wellnessWindowStart = addMinutes(
    now,
    -(env.WELLNESS_CHECK_AFTER_MINUTES + WELLNESS_CATCHUP_MINUTES),
  );
  const wellnessDue = await LanUongThuoc.find({
    trang_thai: 'confirmed',
    thoi_gian_xac_nhan: { $lte: wellnessThreshold, $gt: wellnessWindowStart },
  }).limit(200);

  let reminders = 0;
  let snoozes = 0;
  let overdue = 0;
  let relativeAlerts = 0;
  let wellnessChecks = 0;

  for (const dose of pendingDue) {
    const r = await notifyDoseReminder(dose.id, deps);
    if (r.status === 'sent') reminders++;
  }
  for (const dose of snoozedDue) {
    const r = await notifyDoseSnooze(dose.id, deps);
    if (r.status === 'sent') snoozes++;
  }
  for (const dose of overdueDue) {
    const r = await notifyDoseOverdue(dose.id, deps);
    if (r.status === 'sent') overdue++;
  }

  // Gộp các nhóm "chưa xác nhận quá ngưỡng" (kể cả cannot_take) rồi báo người thân
  // (chống trùng theo dose+kind).
  const alertCandidates = [
    ...alertPendingDue,
    ...alertSnoozedDue,
    ...alertOverdueDue,
    ...alertCannotTakeDue,
  ];
  const seenAlertIds = new Set<string>();
  for (const dose of alertCandidates) {
    const id = dose.id as string;
    if (seenAlertIds.has(id)) continue;
    seenAlertIds.add(id);
    const r = await notifyRelativeAlert(id, deps);
    if (r.status === 'sent') relativeAlerts++;
  }
  for (const dose of missedDue) {
    const r = await notifyRelativeAlert(dose.id, deps);
    if (r.status === 'sent') relativeAlerts++;
  }

  for (const dose of wellnessDue) {
    const r = await notifyDoseWellnessCheck(dose.id, deps);
    if (r.status === 'sent') wellnessChecks++;
  }

  return {
    reminders,
    snoozes,
    overdue,
    relativeAlerts,
    wellnessChecks,
    scanned:
      pendingDue.length +
      snoozedDue.length +
      overdueDue.length +
      missedDue.length +
      alertCandidates.length +
      wellnessDue.length,
  };
}
