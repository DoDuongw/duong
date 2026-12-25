import { View, StyleSheet } from "react-native";
import { useState } from "react";
import { Tabs } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "../../hooks/useXacThuc";
import { useCanhBaoNguoiThan } from "../../hooks/useCanhBaoNguoiThan";
import { DueBanner, Notice, Button, Text } from "../../components";
import { isInternalMedEmail } from "../../services/firebase";
import { colors, spacing } from "../../theme";

// EmailVerificationBanner: hiện banner yêu cầu xác minh email cho tài khoản thường chưa xác minh;
// ẩn ngay nếu là khách, email nội bộ nhân viên y tế hoặc đã xác minh (trigger: thay đổi user/auth, kết quả: hiện/ẩn banner).
function EmailVerificationBanner() {
  const { user, resendVerification, reloadUser } = useAuth();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || user.emailVerified || !user.email || isInternalMedEmail(user.email)) return null;

  // handleResend: khi bấm "Gửi lại email", gọi resendVerification (POST /users/me/send-verification-email) rồi báo đã gửi/lỗi.
  async function handleResend() {
    setSending(true);
    setSent(false);
    setError(null);
    try {
      await resendVerification?.();
      setSent(true);
    } catch (e: any) {
      setError(e?.message ?? "Không gửi được email xác minh");
    } finally {
      setSending(false);
    }
  }

  // handleCheck: khi bấm "Tôi đã xác minh", tải lại hồ sơ Firebase (reloadUser); nếu emailVerified=true thì banner tự ẩn.
  async function handleCheck() {
    setChecking(true);
    setError(null);
    try {
      await reloadUser?.();
    } catch (e: any) {
      setError(e?.message ?? "Không kiểm tra được");
    } finally {
      setChecking(false);
    }
  }

  return (
    <View style={styles.verifyWrap}>
      <Notice tone="info" icon={false}>
        <Text style={styles.verifyTitle}>Xác minh email</Text>
        <Text style={styles.verifyText}>Mở email và bấm link xác minh để bảo vệ tài khoản. Sau đó bấm “Tôi đã xác minh”.</Text>
        {error ? <Text style={styles.verifyError}>{error}</Text> : null}
        {sent ? <Text style={styles.verifyOk}>Đã gửi email xác minh.</Text> : null}
        <View style={styles.verifyActions}>
          <Button size="md" variant="secondary" onPress={handleResend} loading={sending} disabled={sending || checking}>
            Gửi lại email
          </Button>
          <Button size="md" onPress={handleCheck} loading={checking} disabled={sending || checking}>
            Tôi đã xác minh
          </Button>
        </View>
      </Notice>
    </View>
  );
}

// TabsLayout: khung điều hướng 6 tab; gắn banner xác minh email, DueBanner (đến giờ + TTS, thông báo nổi,
// hẹn hỏi thăm sức khỏe) và phân quyền tab vận hành chỉ cho admin/manager (trigger: đăng nhập/đổi vai trò).
export default function TabsLayout() {
  const { user, profile } = useAuth();
  // useCanhBaoNguoiThan: định kỳ hỏi GET /family/alerts trên Expo Go để bắn cảnh báo người thân bỏ lỡ thuốc.
  useCanhBaoNguoiThan();
  const role = profile?.vai_tro;
  // Phân quyền: chỉ admin/manager mới mở được tab vận hành/quản trị, vai trò user bị ẩn (href: null).
  const canAccessOps = role === "admin" || role === "manager";
  return (
    <View style={{ flex: 1 }}>
      <EmailVerificationBanner />
      <DueBanner enabled={!!user} />
      <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: "#FFFFFF",
          borderTopColor: "#DCE9E1",
          borderTopWidth: 1,
          height: 82,
          paddingBottom: 12,
          paddingTop: 12,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarItemStyle: {
          paddingHorizontal: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Trang chủ",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.tabIconWrap, focused && styles.tabIconWrapActive]}>
              <Ionicons name="home-outline" size={30} color={color as any} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="lich_uong"
        options={{
          title: "Lịch",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.tabIconWrap, focused && styles.tabIconWrapActive]}>
              <Ionicons name="calendar-outline" size={30} color={color as any} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="thuoc"
        options={{
          title: "Thuốc",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.tabIconWrap, focused && styles.tabIconWrapActive]}>
              <MaterialCommunityIcons name="pill" size={30} color={color as any} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="thong_bao"
        options={{
          title: "Thông báo",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.tabIconWrap, focused && styles.tabIconWrapActive]}>
              <Ionicons name="notifications-outline" size={30} color={color as any} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="van_hanh"
        options={{
          title: role === "admin" ? "Quản trị" : "Vận hành",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.tabIconWrap, focused && styles.tabIconWrapActive]}>
              <Ionicons name="shield-checkmark-outline" size={30} color={color as any} />
            </View>
          ),
          href: canAccessOps ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="ho_so"
        options={{
          title: "Hồ sơ",
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.tabIconWrap, focused && styles.tabIconWrapActive]}>
              <Ionicons name="person-circle-outline" size={32} color={color as any} />
            </View>
          ),
        }}
      />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  tabIconWrap: {
    minWidth: 62,
    minHeight: 44,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  tabIconWrapActive: {
    backgroundColor: colors.primarySoft,
  },
  verifyWrap: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  verifyTitle: { fontWeight: "800", color: colors.text, marginBottom: 2 },
  verifyText: { color: colors.text, marginBottom: 6 },
  verifyError: { color: colors.danger, marginBottom: 4 },
  verifyOk: { color: colors.success, marginBottom: 4, fontWeight: "700" },
  verifyActions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", marginTop: 4 },
});
