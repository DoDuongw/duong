import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { registerDevice } from './diem_cuoi';
import { disableWebPush, getCurrentWebPushToken, registerWebPush } from './webPush';
import type { WebPushOptions } from './webPush.types';
import { WELLNESS_CATEGORY_ID, WELLNESS_QUICK_ANSWERS } from '../utils/suc_khoe';

type PushPlatform = 'android' | 'ios' | 'web';

export interface PushRegistrationResult {
  token: string | null;
  platform: PushPlatform;
  message?: string;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Tạo channel Android và category có nút thao tác nhanh. Gọi sớm lúc app khởi
 * động để banner hỏi thăm sức khỏe hiện đúng kiểu heads-up và có 3 lựa chọn.
 */
export async function configureNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: AndroidImportance.MAX,
        sound: 'default',
        enableVibrate: true,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#477C69',
      });
      await Notifications.setNotificationChannelAsync('med-reminders', {
        name: 'Nhắc uống thuốc',
        importance: AndroidImportance.MAX,
        sound: 'default',
        enableVibrate: true,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#477C69',
      });
      // Channel mới: Android giữ nguyên importance/sound của channel đã tạo,
      // nên đổi id để bản cài cũ vẫn nhận được cấu hình heads-up + âm thanh.
      await Notifications.setNotificationChannelAsync('med-wellness-v2', {
        name: 'Hỏi thăm sức khỏe',
        importance: AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
        enableVibrate: true,
        lightColor: '#477C69',
      });
    }
    await Notifications.setNotificationCategoryAsync(
      WELLNESS_CATEGORY_ID,
      WELLNESS_QUICK_ANSWERS.map((item) => ({
        identifier: item.action,
        buttonTitle: item.title,
        options: { opensAppToForeground: true },
      })),
      { previewPlaceholder: 'Chọn tình trạng sức khỏe' },
    );
  } catch {
    // Thiết bị/phiên bản không hỗ trợ category không được chặn app.
  }
}

interface TokenAttempt {
  token: string | null;
  /** Lý do thân thiện khi chưa lấy được token, để giao diện hướng dẫn người dùng. */
  message?: string;
}

/**
 * Expo Go không nhận được push từ xa từ SDK 53; cần development/preview build.
 * Lưu ý: `executionEnvironment === 'storeClient'` cũng đúng với development build
 * dùng expo-dev-client, nên chỉ dựa vào các dấu hiệu riêng của Expo Go.
 */
function isExpoGoClient(): boolean {
  const c = Constants as any;
  return c?.appOwnership === 'expo' || !!c?.expoVersion || !!c?.expoGoConfig;
}

// H?m notificationsGranted: th?c hi?n "notificationsGranted" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function notificationsGranted(status: Notifications.NotificationPermissionsStatus): boolean {
  // Trên iOS, `status.status` có thể là "granted" nhưng quyền thật nằm ở `ios.status`.
  const iosStatus = status.ios?.status;
  if (iosStatus == null) return status.status === 'granted';
  // IosAuthorizationStatus: AUTHORIZED = 2, PROVISIONAL = 3, EPHEMERAL = 4.
  return Number(iosStatus) >= 2;
}

// H?m getPushTokenAsync: th?c hi?n "getPushTokenAsync" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
async function getPushTokenAsync(): Promise<TokenAttempt> {
  // `expo-notifications` không hỗ trợ web; dùng Firebase Web Push thay thế.
  if (Platform.OS === 'web') {
    const result = await registerWebPush({ requestPermission: true });
    return { token: result.token, message: result.message };
  }

  try {
    await configureNotifications();

    if (isExpoGoClient()) {
      return {
        token: null,
        message:
          'Expo Go không hỗ trợ thông báo đẩy từ xa (từ SDK 53). App sẽ dùng thông báo cục bộ trên máy để vẫn nhắc đúng giờ. Muốn nhận push cả khi app đóng hẳn, hãy cài bản development/preview build (EAS).',
      };
    }

    // Cho phép bật push trên emulator khi cần test LAN (mặc định tắt).
    const allowEmulatorPush =
      String(Constants?.expoConfig?.extra?.ALLOW_EMULATOR_PUSH ?? "").toLowerCase() === "true";
    if (!Device.isDevice && !allowEmulatorPush) {
      return {
        token: null,
        message:
          'Thiết bị giả lập chưa bật nhận thông báo đẩy. Hãy dùng điện thoại thật hoặc bật ALLOW_EMULATOR_PUSH trong app.json.',
      };
    }

    const permissions = await Notifications.getPermissionsAsync();
    let granted = notificationsGranted(permissions);
    if (!granted) {
      const requested = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      });
      granted = notificationsGranted(requested);
    }
    if (!granted) {
      return {
        token: null,
        message:
          'Ứng dụng chưa được cấp quyền thông báo. Mở Cài đặt điện thoại → Ứng dụng → Nhắc Thuốc → Thông báo → bật “Cho phép thông báo”, rồi thử lại.',
      };
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ?? (Constants as any)?.easConfig?.projectId;

    // Ưu tiên Expo Push Token để không đổi loại token của thiết bị đã đăng ký
    // trước đó (tránh gửi trùng). Nếu lỗi, Android dùng FCM token dự phòng; iOS
    // không dùng APNs token thô vì backend gửi qua FCM.
    let expoError: string | null = null;
    try {
      const tokenResult = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
      if (tokenResult.data) return { token: String(tokenResult.data) };
      expoError = 'empty_token';
    } catch (e) {
      expoError = (e as Error)?.message ?? 'expo_token_failed';
    }

    if (Platform.OS === 'android') {
      try {
        const deviceToken = await Notifications.getDevicePushTokenAsync();
        if (deviceToken?.data) return { token: String(deviceToken.data) };
      } catch {
        // Để phần thông báo bên dưới giải thích.
      }
    }

    return {
      token: null,
      message:
        Platform.OS === 'ios'
          ? 'Không lấy được mã thông báo iOS (APNs). Hãy dùng development build trên iPhone thật, bật Push Notifications capability và cấp quyền thông báo.'
          : `Không lấy được mã thông báo đẩy. Kiểm tra projectId, google-services.json và kết nối mạng; thử khởi động lại Expo với "npx expo start -c".${
              expoError ? ` (${expoError})` : ''
            }`,
    };
  } catch (e) {
    return {
      token: null,
      message: `Không lấy được token thông báo: ${(e as Error)?.message ?? 'lỗi không xác định'}`,
    };
  }
}

/**
 * Bật push cho nền tảng hiện tại và đăng ký token với backend.
 * - Native: Expo Push Token (hoặc FCM/APNs token dự phòng).
 * - Web: FCM Web Push token qua service worker + VAPID key.
 */
export async function enablePushNotifications(
  options: WebPushOptions = {},
): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') {
    return registerWebPush(options);
  }

  const { token, message } = await getPushTokenAsync();
  const platform: PushPlatform = Platform.OS === 'ios' ? 'ios' : 'android';
  if (token) {
    await registerDevice({ fcm_token: token, nen_tang: platform });
  }
  return { token, platform, message };
}

// H?m registerDevicePushToken: th?c hi?n "registerDevicePushToken" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export async function registerDevicePushToken(): Promise<void> {
  try {
    // Không tự bật hộp thoại quyền trên web; chỉ đăng ký nếu người dùng đã cấp quyền.
    await enablePushNotifications({ requestPermission: false });
  } catch {
    // best-effort: do not block app usage
  }
}

/** Tắt token của phiên hiện tại khi đăng xuất (hiện chỉ cần thiết trên web). */
export async function disablePushNotifications(): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      await disableWebPush();
    } catch {
      // best-effort
    }
  }
}

/** Token đang lưu trên thiết bị (hiện chỉ web lưu lại để hiển thị trong Hồ sơ). */
export function getCurrentPushToken(): string | null {
  if (Platform.OS === 'web') return getCurrentWebPushToken();
  return null;
}
