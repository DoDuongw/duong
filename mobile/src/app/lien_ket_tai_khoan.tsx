import { useState } from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../hooks/useXacThuc";
import { Button, Input, Section, Text } from "../components";
import { colors, spacing, typography, radius } from "../theme";
import { isValidPhone, looksLikePhone } from "../utils/dien_thoai";

// LinkGuestAccountScreen: liên kết tài khoản khách với email/SĐT + mật khẩu để giữ dữ liệu khi đổi máy; lấy linkGuestAccount từ useAuth.
export default function LinkGuestAccountScreen() {
  const { isGuest, profile, linkGuestAccount } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.ho_ten || "");
  const [identifier, setIdentifier] = useState(profile?.so_dien_thoai || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function validate(): string | null {
    const value = identifier.trim();
    if (!value) return "Vui lòng nhập email hoặc số điện thoại để liên kết.";
    if (looksLikePhone(value)) {
      if (!isValidPhone(value)) return "Số điện thoại không hợp lệ (10 chữ số, ví dụ 0912345678).";
    } else if (!/^\S+@\S+\.\S+$/.test(value)) {
      return "Email không hợp lệ.";
    }
    if (password.length < 6) return "Mật khẩu phải có ít nhất 6 ký tự.";
    if (password !== confirmPassword) return "Mật khẩu nhập lại không khớp.";
    return null;
  }

  async function handleSubmit() {
    setError(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    try {
      setBusy(true);
      await linkGuestAccount(identifier.trim(), password, {
        ho_ten: displayName.trim() || undefined,
        so_dien_thoai: looksLikePhone(identifier.trim()) ? identifier.trim() : undefined,
      });
      setDone(true);
    } catch (e: any) {
      setError(e?.message || "Không liên kết được tài khoản. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  function goBack() {
    router.dismissTo("/(tabs)/ho_so" as any);
  }

  if (done) {
    return (
      <SafeAreaView style={styles.safe} edges={["left", "right"]}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.successCard}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark-circle" size={46} color={colors.success} />
            </View>
            <Text style={styles.successTitle}>Đã liên kết tài khoản</Text>
            <Text style={styles.successText}>
              Từ bây giờ bạn có thể đăng nhập bằng email/số điện thoại và mật khẩu vừa tạo trên máy khác.
              Toàn bộ thuốc, lịch uống và người thân đã thiết lập vẫn được giữ nguyên.
            </Text>
            <Button onPress={goBack} style={styles.successButton}>
              <Ionicons name="arrow-back" size={19} color="#FFFFFF" />
              <Text style={styles.successButtonText}>Quay lại Hồ sơ</Text>
            </Button>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!isGuest) {
    return (
      <SafeAreaView style={styles.safe} edges={["left", "right"]}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Button variant="ghost" size="md" onPress={goBack} style={styles.backButton}>
              <Ionicons name="arrow-back" size={19} color={colors.primary} />
              <Text style={styles.backText}>Hồ sơ</Text>
            </Button>
            <Text style={styles.eyebrow}>BẢO VỆ DỮ LIỆU</Text>
            <Text style={styles.pageTitle}>Liên kết tài khoản</Text>
          </View>
          <View style={styles.infoCard}>
            <View style={styles.infoIcon}>
              <Ionicons name="shield-checkmark-outline" size={27} color={colors.primary} />
            </View>
            <Text style={styles.infoTitle}>Tài khoản đã được liên kết</Text>
            <Text style={styles.infoText}>
              Tài khoản này đã có email/số điện thoại đăng nhập, không cần liên kết thêm. Dữ liệu của bạn đã
              được bảo vệ khi đổi máy.
            </Text>
            <Button onPress={goBack} style={styles.infoButton}>
              Quay lại Hồ sơ
            </Button>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Button variant="ghost" size="md" onPress={goBack} style={styles.backButton}>
            <Ionicons name="arrow-back" size={19} color={colors.primary} />
            <Text style={styles.backText}>Hồ sơ</Text>
          </Button>
          <Text style={styles.eyebrow}>BẢO VỆ DỮ LIỆU</Text>
          <Text style={styles.pageTitle}>Liên kết tài khoản</Text>
          <Text style={styles.pageSubtitle}>
            Bạn đang dùng tài khoản khách. Liên kết với email hoặc số điện thoại để có thể đăng nhập lại khi
            đổi máy hoặc mất máy.
          </Text>
        </View>

        <View style={styles.heroCard}>
          <View style={styles.heroIcon}>
            <Ionicons name="link-outline" size={28} color={colors.primaryDark} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>Giữ lại toàn bộ dữ liệu</Text>
            <Text style={styles.heroText}>
              Thuốc, lịch uống, lịch sử và người thân đã kết nối sẽ được giữ nguyên sau khi liên kết.
            </Text>
          </View>
        </View>

        <View style={styles.benefitRow}>
          <View style={styles.benefit}>
            <Ionicons name="phone-portrait-outline" size={18} color={colors.success} />
            <Text style={styles.benefitText}>Đổi máy vẫn dùng tiếp</Text>
          </View>
          <View style={styles.benefit}>
            <Ionicons name="cloud-done-outline" size={18} color={colors.success} />
            <Text style={styles.benefitText}>Không lo mất dữ liệu</Text>
          </View>
          <View style={styles.benefit}>
            <Ionicons name="people-outline" size={18} color={colors.success} />
            <Text style={styles.benefitText}>Giữ kết nối người thân</Text>
          </View>
        </View>

        <Section
          title="Thông tin đăng nhập mới"
          icon="🔐"
          description="Đây sẽ là email/số điện thoại và mật khẩu bạn dùng để đăng nhập trên máy khác."
        >
          {!profile?.ho_ten ? (
            <>
              <Text style={styles.label}>Họ và tên (không bắt buộc)</Text>
              <Input value={displayName} onChangeText={setDisplayName} placeholder="Nguyễn Văn A" />
            </>
          ) : null}
          <Text style={styles.label}>Email hoặc số điện thoại</Text>
          <Input
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="ten@vi-du.com hoặc 0912345678"
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Text style={styles.helper}>Chưa từng dùng cho ứng dụng này.</Text>
          <Text style={styles.label}>Mật khẩu</Text>
          <Input
            value={password}
            onChangeText={setPassword}
            placeholder="Tối thiểu 6 ký tự"
            secureTextEntry
          />
          <Text style={styles.label}>Nhập lại mật khẩu</Text>
          <Input
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Nhập lại mật khẩu"
            secureTextEntry
          />
        </Section>

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={19} color="#B91C1C" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Button onPress={handleSubmit} loading={busy} disabled={busy} style={styles.submitButton}>
          <Ionicons name="link-outline" size={19} color="#FFFFFF" />
          <Text style={styles.submitText}>Liên kết tài khoản</Text>
        </Button>

        <View style={styles.noteBox}>
          <Ionicons name="information-circle-outline" size={18} color={colors.muted} />
          <Text style={styles.noteText}>
            Sau khi liên kết, hãy ghi nhớ email/số điện thoại và mật khẩu này. Nếu quên, bạn có thể dùng
            “Quên mật khẩu” ở màn hình đăng nhập.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 18, paddingBottom: 44 },
  header: { marginBottom: 18 },
  backButton: { alignSelf: "flex-start", flexDirection: "row", gap: 7, paddingHorizontal: 5, marginBottom: 15 },
  backText: { color: colors.primary, fontSize: 14, fontWeight: "800" },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: "900", letterSpacing: 1.2 },
  pageTitle: { color: colors.text, fontSize: 29, lineHeight: 37, fontWeight: "900", marginTop: 5 },
  pageSubtitle: { color: colors.muted, fontSize: 16, lineHeight: 24, marginTop: 7 },

  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.primaryDark,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 17,
    backgroundColor: "#DCEDE3",
    alignItems: "center",
    justifyContent: "center",
  },
  heroCopy: { flex: 1, minWidth: 0 },
  heroTitle: { color: "#FFFFFF", fontSize: 19, fontWeight: "900" },
  heroText: { color: "#D8E9DF", fontSize: 14, lineHeight: 21, marginTop: 4 },

  benefitRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 20 },
  benefit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  benefitText: { color: colors.text, fontSize: 13, fontWeight: "700" },

  label: { ...typography.bodySm, fontWeight: "800", color: colors.text, marginTop: spacing.md, marginBottom: 7 },
  helper: { ...typography.caption, color: colors.muted, marginTop: 5, marginBottom: 4 },

  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: "#F3C9C9",
    borderRadius: 14,
    padding: 13,
    marginLeft: 0,
    marginRight: 0,
    marginTop: 14,
  },
  errorText: { flex: 1, color: "#991B1B", fontSize: 14, lineHeight: 20, fontWeight: "700" },

  submitButton: { flexDirection: "row", gap: 8, marginTop: 18, minHeight: 52 },
  submitText: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" },

  noteBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: colors.surface2,
    borderRadius: 14,
    padding: 13,
    marginTop: 16,
  },
  noteText: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 20 },

  infoCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 22, alignItems: "center" },
  infoIcon: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  infoTitle: { color: colors.text, fontSize: 21, fontWeight: "900", textAlign: "center" },
  infoText: { color: colors.muted, fontSize: 15, lineHeight: 23, textAlign: "center", marginTop: 8 },
  infoButton: { marginTop: 18, alignSelf: "stretch" },

  successCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 26, alignItems: "center", marginTop: 40 },
  successIcon: { width: 78, height: 78, borderRadius: 24, backgroundColor: colors.successSoft, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  successTitle: { color: colors.text, fontSize: 25, fontWeight: "900", textAlign: "center" },
  successText: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: "center", marginTop: 10 },
  successButton: { marginTop: 22, alignSelf: "stretch", flexDirection: "row", gap: 8 },
  successButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" },
});
