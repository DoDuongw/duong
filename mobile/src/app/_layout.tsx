import { useEffect } from "react";
import { Platform } from "react-native";
import { Slot, router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import { AuthProvider } from "../store/xac_thuc";
import { FontScaleProvider } from "../store/co_chu";
import { configureNotifications } from "../services/thong_bao";
import { parseWellnessAction } from "../utils/suc_khoe";

// Tập hợp khóa phản hồi đã xử lý để tránh điều hướng trùng giữa last response và listener.
const handledResponses = new Set<string>();

// navigateFromNotification: xử lý cú chạm thông báo (từ nền/killed hoặc đang mở app), đọc deep link trong payload và điều hướng tới màn tương ứng bằng Expo Router.
function navigateFromNotification(response: Notifications.NotificationResponse) {
  // Đọc dữ liệu đính kèm thông báo; không có dữ liệu thì bỏ qua.
  const data = response.notification?.request?.content?.data as Record<string, any> | undefined | null;
  if (!data) return;

  // Tránh xử lý trùng khi vừa lấy last response vừa nhận listener.
  const responseKey = `${response.notification?.request?.identifier ?? ""}:${response.actionIdentifier ?? ""}`;
  if (handledResponses.has(responseKey)) return;
  handledResponses.add(responseKey);
  try {
    Notifications.clearLastNotificationResponse();
  } catch {}

  // run: trì hoãn 300ms để router sẵn sàng rồi router.push(path), dự phòng router.navigate nếu push lỗi.
  const run = (path: string) => {
    // Delay nhẹ để router sẵn sàng khi app vừa được mở từ nền/killed.
    setTimeout(() => {
      try {
        router.push(path as any);
      } catch {
        try {
          router.navigate(path as any);
        } catch {}
      }
    }, 300);
  };

  // Nhánh hỏi thăm sức khỏe: ưu tiên nút nhanh trên thông báo (parseWellnessAction), kèm logId/answer để auto-answer.
  const kind = data.type || data.kind;
  const wellnessAnswer = parseWellnessAction(response.actionIdentifier);
  if (kind === "wellness_check" || wellnessAnswer) {
    const healthLogId = data.healthLogId || data.health_log_id;
    const params: string[] = [];
    if (typeof healthLogId === "string" && healthLogId) {
      params.push(`logId=${encodeURIComponent(healthLogId)}`);
    }
    if (wellnessAnswer) params.push(`answer=${wellnessAnswer}`);
    const path = `/nhat_ky_suc_khoe${params.length > 0 ? `?${params.join("&")}` : ""}`;
    run(path);
    return;
  }

  // Deep link tới nhật ký sức khỏe (/health-journal được chuẩn hóa thành /nhat_ky_suc_khoe).
  if (typeof data.url === "string" && (data.url.startsWith("/nhat_ky_suc_khoe") || data.url.startsWith("/health-journal"))) {
    const url = data.url.replace(/^\/health-journal/, "/nhat_ky_suc_khoe");
    run(url);
    return;
  }

  // Deep link liều uống: mở /lan_uong/{doseId}, kèm action nếu có.
  const doseId = data.doseId || data.dose_id || data.id;
  const action = data.action || data.click_action;
  if (typeof doseId === "string" && doseId) {
    const path = action ? `/lan_uong/${doseId}?action=${encodeURIComponent(String(action))}` : `/lan_uong/${doseId}`;
    run(path);
    return;
  }
  // Deep link dạng URL chứa /dose/ hoặc /lan_uong/: trích xuất id liều.
  if (typeof data.url === "string") {
    const m = data.url.match(/\/(?:dose|lan_uong)\/([^/?#]+)/);
    if (m?.[1]) {
      run(`/lan_uong/${m[1]}`);
      return;
    }
  }
  // Mặc định về tab chính khi không khớp deep link nào.
  run("/(tabs)");
}

// NotificationListeners: cấu hình thông báo, xử lý cú chạm mở app từ killed và đăng ký listener lúc mount; gỡ listener lúc unmount.
function NotificationListeners() {
  useEffect(() => {
    // Web dùng service worker/FCM riêng, không dùng expo-notifications.
    if (Platform.OS === "web") return;

    // Gọi configureNotifications() để xin quyền/thiết lập kênh thông báo expo-notifications.
    void configureNotifications();

    // Handle tap that launched the app from killed state.
    // Lấy phản hồi thông báo gần nhất khi app bị mở từ trạng thái killed rồi điều hướng.
    Notifications.getLastNotificationResponseAsync()
      .then((res) => {
        if (res) navigateFromNotification(res);
      })
      .catch(() => {});

    // Đăng ký listener nhận cú chạm thông báo khi app đang chạy, gỡ khi unmount.
    const response = Notifications.addNotificationResponseReceivedListener((res) => {
      navigateFromNotification(res);
    });
    return () => {
      response.remove();
    };
  }, []);
  return null;
}

// RootLayout: bọc SafeAreaProvider → FontScaleProvider → AuthProvider → NotificationListeners → Slot của Expo Router.
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <FontScaleProvider>
        <AuthProvider>
          <NotificationListeners />
          <Slot />
        </AuthProvider>
      </FontScaleProvider>
    </SafeAreaProvider>
  );
}
