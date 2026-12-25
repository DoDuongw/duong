import { useEffect, useState } from "react";
import { View, StyleSheet, ScrollView, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../hooks/useXacThuc";
import { Button, Input, Section, Text, DateField, TimezoneField } from "../components";
import { colors, spacing, typography, radius } from "../theme";
import { updateProfile } from "../services/diem_cuoi";
import { isValidYmd } from "../components/TruongNgay";
import { isInternalMedEmail } from "../services/firebase";
import { todayYmd } from "../utils/ngay_gio";

// Component/H?m PersonalInfoScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function PersonalInfoScreen() {
  const { user, profile, isGuest, refreshProfile, timezone: ctxTimezone } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [timezone, setTimezone] = useState("Asia/Ho_Chi_Minh");
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    setDisplayName(profile.ho_ten || "");
    setPhone(profile.so_dien_thoai || "");
    setAddress(profile.dia_chi || "");
    const dob = profile.ngay_sinh || "";
    setDateOfBirth(typeof dob === "string" && dob.length >= 10 ? dob.slice(0, 10) : dob);
    setTimezone(profile.mui_gio || ctxTimezone || "Asia/Ho_Chi_Minh");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [profile, ctxTimezone]);

  async function saveProfile() {
    if (!displayName.trim()) {
      Alert.alert("Lỗi", "Tên hiển thị không được để trống");
      return;
    }
    const dob = (dateOfBirth || "").trim().slice(0, 10);
    if (!dob) {
      Alert.alert("Thiếu thông tin", "Vui lòng chọn ngày sinh.");
      return;
    }
    if (!isValidYmd(dob)) {
      Alert.alert("Lỗi", "Ngày sinh không hợp lệ. Vui lòng chọn lại.");
      return;
    }
    const todayY = todayYmd(timezone);
    if (dob > todayY) {
      Alert.alert("Lỗi", "Ngày sinh không được lớn hơn ngày hiện tại.");
      return;
    }
    try {
      setProfileSaving(true);
      await updateProfile({
        ho_ten: displayName.trim(),
        so_dien_thoai: phone.trim() || null,
        dia_chi: address.trim() || null,
        ngay_sinh: dob,
        mui_gio: timezone.trim() || "Asia/Ho_Chi_Minh",
      });
      await refreshProfile?.();
      Alert.alert("Đã lưu", "Đã lưu thông tin cá nhân và múi giờ.");
    } catch (e: any) {
      Alert.alert("Lỗi", e?.message || "Không thể cập nhật hồ sơ");
    } finally {
      setProfileSaving(false);
    }
  }

  const rawEmail = (user as any)?.email as string | undefined;
  const loginDisplay = isGuest
    ? "Tài khoản khách (chưa liên kết)"
    : rawEmail && !isInternalMedEmail(rawEmail)
      ? rawEmail
      : profile?.so_dien_thoai || rawEmail || "—";

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Button variant="ghost" size="md" onPress={() => router.dismissTo("/(tabs)/ho_so")} style={styles.backButton}>
            <Ionicons name="arrow-back" size={19} color={colors.primary} />
            <Text style={styles.backText}>Hồ sơ</Text>
          </Button>
          <Text style={styles.eyebrow}>THÔNG TIN TÀI KHOẢN</Text>
          <Text style={styles.pageTitle}>Thông tin cá nhân</Text>
          <Text style={styles.pageSubtitle}>Cập nhật thông tin liên hệ và múi giờ để lịch nhắc thuốc hiển thị chính xác.</Text>
        </View>

        <View style={styles.accountSummary}>
          <View style={styles.accountIcon}>
            <Ionicons name="person-circle-outline" size={26} color={colors.primary} />
          </View>
          <View style={styles.accountCopy}>
            <Text style={styles.accountLabel}>Tài khoản đăng nhập</Text>
            <Text style={styles.accountValue}>{loginDisplay}</Text>
          </View>
          <View style={styles.readOnlyBadge}>
            <Ionicons name="lock-closed-outline" size={13} color={colors.muted} />
            <Text style={styles.readOnlyText}>Chỉ xem</Text>
          </View>
        </View>

        <Section title="Thông tin cơ bản" icon="👤" description="Những thông tin dùng để nhận diện và liên hệ với bạn.">
          <Text style={styles.label}>Tên hiển thị</Text>
          <Input value={displayName} onChangeText={setDisplayName} placeholder="Họ và tên" />
          <Text style={styles.label}>Số điện thoại</Text>
          <Input value={phone} onChangeText={setPhone} placeholder="0912345678" keyboardType="phone-pad" />
          <Text style={styles.helper}>Dùng để người thân liên hệ; có thể để trống nếu không muốn khai.</Text>
          <Text style={styles.label}>Địa chỉ</Text>
          <Input value={address} onChangeText={setAddress} placeholder="Số nhà, đường, quận/huyện..." />
          <DateField label="Ngày sinh" value={dateOfBirth} onChange={setDateOfBirth} maxDate={todayYmd(timezone)} />
          <Text style={styles.helper}>Ngày sinh là thông tin bắt buộc và không được lớn hơn ngày hiện tại.</Text>
        </Section>

        <Section title="Múi giờ thiết bị" icon="🌐" description="Múi giờ được sử dụng để hiển thị lịch uống thuốc và thời gian thông báo.">
          <TimezoneField label="Múi giờ" value={timezone} onChange={setTimezone} />
          <View style={styles.timezoneHint}>
            <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
            <Text style={styles.timezoneHintText}>Kiểm tra múi giờ phù hợp với nơi bạn đang sinh sống.</Text>
          </View>
        </Section>

        <Button onPress={saveProfile} loading={profileSaving} disabled={profileSaving} style={styles.saveButton}>
          <Ionicons name="checkmark-circle-outline" size={19} color="#FFFFFF" />
          <Text style={styles.saveText}>Lưu thông tin</Text>
        </Button>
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
  eyebrow: { color: colors.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  pageTitle: { color: colors.text, fontSize: 27, lineHeight: 35, fontWeight: "900", marginTop: 5 },
  pageSubtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 5 },
  accountSummary: { flexDirection: "row", alignItems: "center", gap: 11, padding: 15, borderRadius: 17, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginBottom: 17 },
  accountIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  accountCopy: { flex: 1, minWidth: 0 },
  accountLabel: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  accountValue: { color: colors.text, fontSize: 13, fontWeight: "800", marginTop: 3 },
  readOnlyBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: colors.surface2, borderRadius: radius.full },
  readOnlyText: { color: colors.muted, fontSize: 10, fontWeight: "800" },
  label: { ...typography.bodySm, fontWeight: "800", color: colors.text, marginTop: spacing.md, marginBottom: 7 },
  helper: { ...typography.caption, color: colors.muted, marginTop: 5, marginBottom: 4 },
  timezoneHint: { flexDirection: "row", alignItems: "flex-start", gap: 7, backgroundColor: colors.primarySoft, borderRadius: 13, padding: 11, marginTop: 11 },
  timezoneHintText: { flex: 1, color: colors.primaryDark, fontSize: 12, lineHeight: 18 },
  saveButton: { flexDirection: "row", gap: 7, marginTop: 4, marginBottom: 18 },
  saveText: { color: "#FFFFFF", fontSize: 15, fontWeight: "900" },
});