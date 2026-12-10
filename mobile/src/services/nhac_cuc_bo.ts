import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { configureNotifications } from './thong_bao';
import { WELLNESS_CATEGORY_ID } from '../utils/suc_khoe';
import type { DoseWithMedication } from '../types';

/**
 * Nhắc thuốc cục bộ (local notification) — dành cho Expo Go.
 *
 * Expo Go trên Android từ SDK 53 không nhận được push từ xa, nhưng vẫn đăng ký
 * và hiển thị thông báo cục bộ bình thường. Vì vậy khi chạy trong Expo Go, app
 * tự hẹn giờ thông báo trên máy để người dùng vẫn nhận được "tin nhắn nổi" đúng
 * giờ. Trên web và development/preview build, push từ xa vẫn là kênh chính nên
 * phần này tự tắt để tránh trùng thông báo.
 */

const DOSE_PREFIX = 'local-dose-v3:';
const TEST_ID = 'local-test-v3:';
const CHANNEL_ID = 'med-reminders';
const WELLNESS_CHANNEL_ID = 'med-wellness-v2';
const WELLNESS_PREFIX = 'local-wellness-v3:';

export function isLocalReminderMode(): boolean {
  if (Platform.OS === 'web') return false;
  const c = Constants as any;
  return c?.appOwnership === 'expo' || !!c?.expoVersion || !!c?.expoGoConfig;
}

function isGranted(status: Notifications.NotificationPermissionsStatus): boolean {
  const iosStatus = status.ios?.status;
  if (iosStatus == null) return status.status === 'granted';
  // IosAuthorizationStatus: AUTHORIZED = 2, PROVISIONAL = 3, EPHEMERAL = 4.
  return Number(iosStatus) >= 2;
}

/** Bảo đảm app có quyền hiển thị thông báo (hỏi người dùng nếu cần). */
export async function ensureLocalNotificationPermission(): Promise<boolean> {
  await configureNotifications();
  const current = await Notifications.getPermissionsAsync();
  if (isGranted(current)) return true;
  const requested = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  return isGranted(requested);
}

function reminderTimestamp(dose: DoseWithMedication): number | null {
  const raw = dose.trang_thai === 'snoozed' && dose.hoan_den ? dose.hoan_den : dose.thoi_gian_du_kien;
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : null;
}

async function scheduleAt(opts: {
  identifier: string;
  date: Date;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  channelId?: string;
  categoryIdentifier?: string;
}): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(opts.identifier);
  } catch {
    // Không có lịch cũ cũng không sao.
  }
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: opts.identifier,
      content: {
        title: opts.title,
        body: opts.body,
        sound: 'default',
        data: opts.data ?? {},
        ...(opts.categoryIdentifier ? { categoryIdentifier: opts.categoryIdentifier } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: opts.date,
        ...(Platform.OS === 'android' ? { channelId: opts.channelId ?? CHANNEL_ID } : {}),
      },
    });
  } catch {
    // Bỏ qua một mốc lỗi để không chặn các mốc còn lại.
  }
}

let lastSignature = '';

/**
 * Hẹn thông báo cục bộ cho các lần uống chưa xác nhận của hôm nay.
 * Gọi lại nhiều lần cũng an toàn: mốc đã uống/đã đổi giờ sẽ được huỷ.
 */
export async function scheduleDoseReminders(doses: DoseWithMedication[]): Promise<void> {
  if (!isLocalReminderMode() || doses.length === 0) return;
  try {
    const allowed = await ensureLocalNotificationPermission();
    if (!allowed) return;

    const now = Date.now();
    const wanted = new Map<string, { dose: DoseWithMedication; when: number; sigWhen: number }>();
    for (const dose of doses) {
      if (!['pending', 'snoozed', 'overdue'].includes(dose.trang_thai)) continue;
      const when = reminderTimestamp(dose);
      if (when == null) continue;
      // Chỉ hẹn mốc còn ở tương lai; mốc vừa qua do banner trong app xử lý.
      if (when - now < 15_000) continue;
      wanted.set(`${DOSE_PREFIX}${dose.id}`, { dose, when });
    }

    // Huỷ các mốc cũ không còn cần nhắc (đã uống, đã đổi giờ, đã bỏ lỡ...).
    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const item of scheduled) {
        if (!item.identifier.startsWith(DOSE_PREFIX)) continue;
        if (!wanted.has(item.identifier)) {
          await Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
        }
      }
    } catch {
      // ignore
    }

    const signature = Array.from(wanted.entries())
      .map(([id, value]) => `${id}@${value.sigWhen}`)
      .sort()
      .join('|');
    if (signature === lastSignature) return;
    lastSignature = signature;

    for (const [identifier, { dose, when }] of wanted) {
      const ten = dose.ten_thuoc || 'Thu\u1ed1c';
      const lieu = dose.lieu_luong ? ` - ${dose.lieu_luong}` : '';
      await scheduleAt({
        identifier,
        date: new Date(when),
        title: '\u0110\u1ebfn gi\u1edd u\u1ed1ng thu\u1ed1c',
        body: `${ten}${lieu}. M\u1edf \u1ee9ng d\u1ee5ng \u0111\u1ec3 x\u00e1c nh\u1eadn \u0111\u00e3 u\u1ed1ng thu\u1ed1c.`,
        data: { type: 'scheduled_reminder', doseId: dose.id, url: `/lan_uong/${dose.id}` },
      });
    }
  } catch {
    // Không để lỗi thông báo làm hỏng việc tải lịch uống thuốc.
  }
}

/** Hẹn một thông báo thử vài giây sau để kiểm tra thông báo nổi trên máy. */
export async function scheduleLocalTestNotification(delaySeconds = 3): Promise<boolean> {
  if (!isLocalReminderMode()) return false;
  const allowed = await ensureLocalNotificationPermission();
  if (!allowed) return false;
  await scheduleAt({
    identifier: TEST_ID,
    date: new Date(Date.now() + Math.max(1, delaySeconds) * 1000),
    title: 'Th\u00f4ng b\u00e1o th\u1eed',
    body: 'N\u1ebfu b\u1ea1n th\u1ea5y th\u00f4ng b\u00e1o n\u00e0y, th\u00f4ng b\u00e1o tr\u00ean thi\u1ebft b\u1ecb \u0111\u00e3 ho\u1ea1t \u0111\u1ed9ng.',
    data: { type: 'test', url: '/thong_bao' },
  });
  return true;
}

/** Báo người thân có lần uống chưa xác nhận / không uống được (dự phòng Expo Go). */
export async function notifyRelativeAlertLocal(alert: {
  id: string;
  lan_uong_thuoc_id: string;
  ownerName: string;
  ten_thuoc: string;
  trang_thai: string;
  ly_do_khong_uong: string | null;
}): Promise<boolean> {
  if (!isLocalReminderMode()) return false;
  const allowed = await ensureLocalNotificationPermission();
  if (!allowed) return false;
  const cannotTake = alert.trang_thai === 'cannot_take';
  const reason = cannotTake && alert.ly_do_khong_uong ? ` Lý do: ${alert.ly_do_khong_uong}.` : '';
  await scheduleAt({
    identifier: `relative-alert:${alert.lan_uong_thuoc_id}:${alert.id}`,
    date: new Date(Date.now() + 1500),
    title: cannotTake ? 'Ng\u01b0\u1eddi th\u00e2n kh\u00f4ng u\u1ed1ng \u0111\u01b0\u1ee3c thu\u1ed1c' : 'Ng\u01b0\u1eddi th\u00e2n ch\u01b0a u\u1ed1ng thu\u1ed1c',
    body: `${alert.ownerName} - ${alert.ten_thuoc}.${reason}`,
    data: { type: 'relative_alert', doseId: alert.lan_uong_thuoc_id, url: '/nguoi_than' },
  });
  return true;
}


/**
 * H?n th?ng b?o h?i th?m s?c kh?e sau khi x?c nh?n u?ng thu?c (fallback Expo Go).
 * Backend m?i t?o health log + push wellness; tr?n Expo Go push kh?ng t?i n?n h?n local.
 */
export async function scheduleLocalWellnessCheck(dose: DoseWithMedication, delayMinutes = 10): Promise<boolean> {
  if (!isLocalReminderMode()) return false;
  const allowed = await ensureLocalNotificationPermission();
  if (!allowed) return false;
  const ten = dose.ten_thuoc || 'thu\u1ed1c';
  await scheduleAt({
    identifier: `${WELLNESS_PREFIX}${dose.id}`,
    date: new Date(Date.now() + Math.max(1, delayMinutes) * 60_000),
    title: 'Nh\u1eadt k\u00fd s\u1ee9c kh\u1ecfe',
    body: `B\u1ea1n c\u1ea3m th\u1ea5y th\u1ebf n\u00e0o sau khi u\u1ed1ng ${ten}? H\u00e3y m\u1edf nh\u1eadt k\u00fd s\u1ee9c kh\u1ecfe \u0111\u1ec3 ghi nh\u1eadn t\u00ecnh tr\u1ea1ng.`,
    data: { type: 'wellness_check', doseId: dose.id, url: '/nhat_ky_suc_khoe' },
    channelId: WELLNESS_CHANNEL_ID,
    categoryIdentifier: WELLNESS_CATEGORY_ID,
  });
  return true;
}


/** B?n th?ng b?o n?i ngay khi ??n gi? u?ng thu?c (d?ng khi app ?ang m?/treo). */
export async function notifyDoseNowLocal(dose: DoseWithMedication): Promise<boolean> {
  if (!isLocalReminderMode()) return false;
  const allowed = await ensureLocalNotificationPermission();
  if (!allowed) return false;
  const ten = dose.ten_thuoc || 'Thu\u1ed1c';
  const lieu = dose.lieu_luong ? ` - ${dose.lieu_luong}` : '';
  await scheduleAt({
    identifier: `${DOSE_PREFIX}now:${dose.id}`,
    date: new Date(Date.now() + 1000),
    title: '\u0110\u1ebfn gi\u1edd u\u1ed1ng thu\u1ed1c',
    body: `${ten}${lieu}. H\u00e3y x\u00e1c nh\u1eadn \u0111\u00e3 u\u1ed1ng thu\u1ed1c.`,
    data: { type: 'scheduled_reminder', doseId: dose.id, url: `/lan_uong/${dose.id}` },
  });
  return true;
}
