import { useEffect } from "react";
import { Platform } from "react-native";
import { Slot, router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import { AuthProvider } from "../store/xac_thuc";
import { FontScaleProvider } from "../store/co_chu";
import { configureNotifications } from "../services/thong_bao";
import { parseWellnessAction } from "../utils/suc_khoe";

const handledResponses = new Set<string>();

function navigateFromNotification(response: Notifications.NotificationResponse) {
  const data = response.notification?.request?.content?.data as Record<string, any> | undefined | null;
  if (!data) return;

  // Tránh xử lý trùng khi vừa lấy last response vừa nhận listener.
  const responseKey = `${response.notification?.request?.identifier ?? ""}:${response.actionIdentifier ?? ""}`;
  if (handledResponses.has(responseKey)) return;
  handledResponses.add(responseKey);
  try {
    Notifications.clearLastNotificationResponse();
  } catch {}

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

  if (typeof data.url === "string" && (data.url.startsWith("/nhat_ky_suc_khoe") || data.url.startsWith("/health-journal"))) {
    const url = data.url.replace(/^\/health-journal/, "/nhat_ky_suc_khoe");
    run(url);
    return;
  }

  const doseId = data.doseId || data.dose_id || data.id;
  const action = data.action || data.click_action;
  if (typeof doseId === "string" && doseId) {
    const path = action ? `/lan_uong/${doseId}?action=${encodeURIComponent(String(action))}` : `/lan_uong/${doseId}`;
    run(path);
    return;
  }
  if (typeof data.url === "string") {
    const m = data.url.match(/\/(?:dose|lan_uong)\/([^/?#]+)/);
    if (m?.[1]) {
      run(`/lan_uong/${m[1]}`);
      return;
    }
  }
  run("/(tabs)");
}

function NotificationListeners() {
  useEffect(() => {
    // Web dùng service worker/FCM riêng, không dùng expo-notifications.
    if (Platform.OS === "web") return;

    void configureNotifications();

    // Handle tap that launched the app from killed state.
    Notifications.getLastNotificationResponseAsync()
      .then((res) => {
        if (res) navigateFromNotification(res);
      })
      .catch(() => {});

    const response = Notifications.addNotificationResponseReceivedListener((res) => {
      navigateFromNotification(res);
    });
    return () => {
      response.remove();
    };
  }, []);
  return null;
}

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
