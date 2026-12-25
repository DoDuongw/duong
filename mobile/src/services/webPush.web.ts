import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
  type Messaging,
  type Unsubscribe,
} from 'firebase/messaging';
import { getFirebaseApp } from './firebase';
import { isFirebaseConfigured, vapidKey } from '../config';
import { registerDevice, unregisterDevice } from './diem_cuoi';
import type { WebPushOptions, WebPushRegistrationResult } from './webPush.types';
import { WELLNESS_QUICK_ANSWERS } from '../utils/suc_khoe';

/**
 * Web Push (FCM for Web) cho bản Expo web của mobile/.
 *
 * `expo-notifications` không hỗ trợ web, nên trên web ta dùng Firebase JS SDK:
 * xin quyền → đăng ký service worker → lấy FCM token bằng VAPID → gửi token
 * lên backend. Backend vẫn gửi push qua Firebase Admin như các token FCM khác.
 */

const TOKEN_KEY = 'medreminder.webPushToken';
const SW_PATH = '/sw.js';
const ICON_PATH = '/notification-icon.png';
const WELLNESS_ACTIONS = WELLNESS_QUICK_ANSWERS.map(({ action, title }) => ({ action, title }));

let messaging: Messaging | null = null;
let foregroundUnsubscribe: Unsubscribe | null = null;
let audioContext: any = null;

/**
 * Web Push không cho service worker phát file âm thanh tuỳ chỉnh. Khi tab đang
 * mở, ta phát một tiếng bíp ngắn bằng Web Audio để người dùng chú ý ngay.
 * Trình duyệt có thể chặn nếu chưa có tương tác — khi đó bỏ qua, không chặn push.
 */
function playForegroundBeep(): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioContextCtor = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextCtor) return;
    audioContext = audioContext || new AudioContextCtor();
    const ctx = audioContext;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.2, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  } catch {
    // Trình duyệt chặn autoplay — vẫn hiển thị notification.
  }
}

// H?m pushSupported: th?c hi?n "pushSupported" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

// H?m isIosDevice: th?c hi?n "isIosDevice" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

// H?m isStandalonePwa: th?c hi?n "isStandalonePwa" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as any).standalone === true
  );
}

// H?m iosPwaMessage: th?c hi?n "iosPwaMessage" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function iosPwaMessage(): string {
  return 'Trên iPhone/iPad, Web Push chỉ hoạt động sau khi thêm app vào màn hình chính (iOS 16.4+). Mở bằng Safari → nút Chia sẻ → “Thêm vào màn hình chính”, rồi mở app từ icon mới và bật lại thông báo. Tab Safari thường sẽ báo unsupported-browser.';
}

// H?m getMessagingInstance: th?c hi?n "getMessagingInstance" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function getMessagingInstance(): Messaging | null {
  if (messaging) return messaging;
  const app = getFirebaseApp();
  if (!app) return null;
  try {
    messaging = getMessaging(app);
    return messaging;
  } catch {
    return null;
  }
}

// H?m getCurrentWebPushToken: th?c hi?n "getCurrentWebPushToken" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export function getCurrentWebPushToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

// H?m registerServiceWorker: th?c hi?n "registerServiceWorker" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.register(SW_PATH);
    // Chờ worker active (có timeout để không treo UI nếu trình duyệt chậm).
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<void>((resolve) => setTimeout(resolve, 3000)),
    ]);
    return registration;
  } catch (e) {
    console.warn('Không đăng ký được Service Worker:', e);
    return null;
  }
}

// H?m showForegroundNotification: th?c hi?n "showForegroundNotification" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
async function showForegroundNotification(payload: MessagePayload): Promise<void> {
  const data = { ...(payload.data ?? {}) } as Record<string, string>;
  const title = data.title || payload.notification?.title || 'Nhắc uống thuốc';
  const body = data.body || payload.notification?.body || '';
  const isWellness = data.type === 'wellness_check';
  const healthLogId = data.healthLogId || data.health_log_id || null;
  const url = isWellness
    ? `/nhat_ky_suc_khoe${healthLogId ? `?logId=${encodeURIComponent(healthLogId)}` : ''}`
    : data.url || (data.doseId ? `/lan_uong/${data.doseId}` : '/');
  const options: any = {
    body,
    icon: ICON_PATH,
    badge: ICON_PATH,
    tag: data.tag,
    renotify: Boolean(data.tag),
    silent: false,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: { url, doseId: data.doseId || null, healthLogId, type: data.type || null },
  };
  if (isWellness) options.actions = WELLNESS_ACTIONS;

  playForegroundBeep();

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration(SW_PATH);
      if (registration) {
        await registration.showNotification(title, options);
        return;
      }
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, options);
    }
  } catch {
    // Không hiển thị được notification — vẫn có thể xem trong mục Thông báo.
  }
}

// H?m setupForegroundNotifications: th?c hi?n "setupForegroundNotifications" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function setupForegroundNotifications(instance: Messaging): void {
  if (foregroundUnsubscribe) return;
  try {
    foregroundUnsubscribe = onMessage(instance, (payload) => {
      void showForegroundNotification(payload);
    });
  } catch {
    foregroundUnsubscribe = null;
  }
}

/**
 * Bật Web Push. Trả về `token` nếu thành công; nếu chưa thành công thì trả về
 * `message` để giao diện hướng dẫn người dùng (quyền bị chặn, thiếu VAPID...).
 */
export async function registerWebPush(
  options: WebPushOptions = {},
): Promise<WebPushRegistrationResult> {
  if (typeof window === 'undefined') {
    return { token: null, platform: 'web', message: 'Web Push chỉ chạy trong trình duyệt.' };
  }
  if (!isFirebaseConfigured) {
    return {
      token: null,
      platform: 'web',
      message: 'Chưa cấu hình Firebase cho ứng dụng web.',
    };
  }
  if (!vapidKey) {
    return {
      token: null,
      platform: 'web',
      message:
        'Chưa có VAPID key. Vào Firebase Console → Project settings → Cloud Messaging → Web Push certificates, rồi điền FIREBASE_VAPID_KEY trong mobile/app.json.',
    };
  }
  // Safari trên iPhone/iPad chỉ có Push API khi web app đã được thêm vào màn
  // hình chính (iOS 16.4+). Trong tab Safari thường, Firebase sẽ báo
  // messaging/unsupported-browser; chặn trước để hiện hướng dẫn dễ hiểu.
  if (isIosDevice() && !isStandalonePwa()) {
    return { token: null, platform: 'web', message: iosPwaMessage() };
  }
  if (!pushSupported()) {
    return {
      token: null,
      platform: 'web',
      message: isIosDevice()
        ? 'iPhone/iPad này chưa hỗ trợ Web Push. Hãy dùng iOS 16.4+ và thêm app vào màn hình chính, hoặc dùng APK/TestFlight để nhận thông báo ổn định.'
        : 'Trình duyệt này không hỗ trợ Web Push (cần Chrome/Edge/Firefox hoặc Safari 16.4+).',
    };
  }
  if (!window.isSecureContext) {
    return {
      token: null,
      platform: 'web',
      message: 'Web Push chỉ hoạt động trên localhost hoặc HTTPS. Hãy mở app qua http://localhost:8081.',
    };
  }
  // iOS/Safari yêu cầu Notification.requestPermission() phải nằm trong user
  // gesture. Gọi trước mọi await (isSupported/registerServiceWorker) để không
  // mất gesture và tránh lỗi permission-blocked trên PWA iOS 16.4+.
  let permission = Notification.permission;
  if (permission === 'default' && options.requestPermission !== false) {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return {
      token: null,
      platform: 'web',
      message:
        permission === 'denied'
          ? 'Trình duyệt đang chặn thông báo. Bấm biểu tượng ổ khóa cạnh địa chỉ → Notifications → Allow, rồi thử lại.'
          : 'Bạn cần bấm nút này và chọn “Cho phép” khi trình duyệt hỏi quyền thông báo.',
    };
  }

  if (!(await isSupported().catch(() => false))) {
    return {
      token: null,
      platform: 'web',
      message: 'Trình duyệt này không hỗ trợ Firebase Messaging.',
    };
  }

  const registration = await registerServiceWorker();
  if (!registration) {
    return {
      token: null,
      platform: 'web',
      message: 'Không đăng ký được Service Worker. Hãy tải lại trang và thử lại.',
    };
  }

  const instance = getMessagingInstance();
  if (!instance) {
    return {
      token: null,
      platform: 'web',
      message: 'Chưa khởi tạo được dịch vụ thông báo Firebase.',
    };
  }

  try {
    const token = await getToken(instance, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      return {
        token: null,
        platform: 'web',
        message: 'Không lấy được mã nhận thông báo từ Firebase.',
      };
    }
    await registerDevice({
      fcm_token: token,
      nen_tang: 'web',
      trinh_duyet: navigator.userAgent.slice(0, 255),
    });
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // Không lưu được token — vẫn dùng được trong phiên này.
    }
    setupForegroundNotifications(instance);
    return { token, platform: 'web' };
  } catch (e: any) {
    console.warn('Không lấy được token Web Push:', e);
    const code = String(e?.code || '');
    const rawMessage = String(e?.message || '');
    let message = 'Không lấy được mã nhận thông báo Web Push. Kiểm tra kết nối mạng và thử lại.';
    if (code.includes('permission')) {
      message = 'Trình duyệt đang chặn quyền thông báo. Hãy mở quyền cho trang này rồi thử lại.';
    } else if (code.includes('unsupported-browser') || rawMessage.includes('unsupported-browser')) {
      message = isIosDevice()
        ? iosPwaMessage()
        : 'Trình duyệt này không hỗ trợ Firebase Web Push. Hãy dùng Chrome/Edge/Firefox hoặc Safari 16.4+ (iPhone cần thêm vào màn hình chính).';
    } else if (code.includes('vapid')) {
      message = 'VAPID key không hợp lệ hoặc đã bị tạo lại. Kiểm tra FIREBASE_VAPID_KEY trong mobile/app.json.';
    } else if (code.includes('token-subscribe')) {
      message = 'Không đăng ký được với Firebase Cloud Messaging. Kiểm tra VAPID key và kết nối mạng.';
    }
    return { token: null, platform: 'web', message };
  }
}

/** Tắt Web Push khi đăng xuất: hủy token ở backend + FCM, đóng notification. */
export async function disableWebPush(): Promise<void> {
  if (typeof window === 'undefined') return;

  foregroundUnsubscribe?.();
  foregroundUnsubscribe = null;

  const token = getCurrentWebPushToken();
  if (token) {
    try {
      await unregisterDevice(token);
    } catch {
      // Backend có thể đã mất token — bỏ qua.
    }
  }

  const instance = getMessagingInstance();
  if (instance) {
    try {
      await deleteToken(instance);
    } catch {
      // Bỏ qua.
    }
  }

  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Bỏ qua.
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration(SW_PATH);
      registration?.active?.postMessage({ type: 'close-notifications' });
    } catch {
      // Bỏ qua.
    }
  }
}
