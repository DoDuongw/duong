import { View, StyleSheet, ScrollView, Pressable, Alert, Platform, useWindowDimensions, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useAuth } from "../../hooks/useXacThuc";
import { Button, Text } from "../../components";
import { colors, radius } from "../../theme";
import { isInternalMedEmail } from "../../services/firebase";

interface MenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  route: string;
  tone: string;
  group: "profile" | "care" | "settings";
}

const MENU: MenuItem[] = [
  { icon: "person-outline", title: "Thông tin cá nhân", subtitle: "Họ tên, ngày sinh, địa chỉ và múi giờ", route: "/thong_tin_ca_nhan", tone: colors.primary, group: "profile" },
  { icon: "heart-outline", title: "Tình trạng sức khỏe", subtitle: "Cân nặng, chiều cao và huyết áp", route: "/thong_tin_suc_khoe", tone: colors.danger, group: "care" },
  { icon: "pulse-outline", title: "Nhật ký sức khỏe", subtitle: "Xem lại các lần hỏi thăm sức khỏe", route: "/nhat_ky_suc_khoe", tone: colors.success, group: "care" },
  { icon: "book-outline", title: "Hướng dẫn sử dụng", subtitle: "Cách dùng ứng dụng, công năng và lợi ích", route: "/huong_dan", tone: colors.primary, group: "settings" },
  { icon: "settings-outline", title: "Cài đặt ứng dụng", subtitle: "Bảo mật, cỡ chữ và thông báo", route: "/cai_dat", tone: colors.warning, group: "settings" },
];

// Component/H?m MenuRow: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function MenuRow({ item }: { item: MenuItem }) {
  return (
    <Pressable
      onPress={() => router.push(item.route as any)}
      style={({ pressed }) => [styles.menuRow, pressed && styles.menuPressed]}
      accessibilityRole="button"
    >
      <View style={[styles.menuIcon, { backgroundColor: item.tone + "18" }]}>
        <Ionicons name={item.icon} size={24} color={item.tone} />
      </View>
      <View style={styles.menuCopy}>
        <Text style={styles.menuTitle}>{item.title}</Text>
        <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

// Component/H?m ProfileScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function ProfileScreen() {
  const { user, profile, isGuest, logout } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  const displayName = profile?.ho_ten || (isGuest ? "Khách" : "Người dùng");
  const rawEmail = user?.email;
  const login = isGuest
    ? "Chưa liên kết tài khoản"
    : rawEmail && !isInternalMedEmail(rawEmail)
      ? rawEmail
      : profile?.so_dien_thoai || rawEmail || "—";
  const initial = displayName.trim().charAt(0).toUpperCase() || "?";
  const role = profile?.vai_tro;
  const roleLabel = isGuest
    ? "Tài khoản khách"
    : role === "admin"
      ? "Quản trị viên"
      : role === "manager"
        ? "Quản lý"
        : "Thành viên";

  function handleLogout() {
    const doLogout = async () => {
      try { await logout(); } catch {}
      try { router.dismissAll(); } catch {}
      router.replace("/chao_mung" as any);
    };

    if (isGuest) {
      const guestMessage =
        "Tài khoản khách chưa được liên kết. Nếu đăng xuất, bạn sẽ không thể đăng nhập lại và dữ liệu trên thiết bị này sẽ bị mất.\n\nNên liên kết tài khoản trước khi đăng xuất.";
      if (Platform.OS === "web") {
        // Trên web không có hộp thoại nhiều nút: đưa thẳng tới trang liên kết để
        // tránh người dùng bấm nhầm và mất dữ liệu khách.
        if (
          typeof window !== "undefined" &&
          window.confirm(`${guestMessage}\n\nBấm OK để mở trang liên kết tài khoản.`)
        ) {
          router.push("/lien_ket_tai_khoan" as any);
        }
      } else {
        Alert.alert("Tài khoản khách chưa liên kết", guestMessage, [
          { text: "Hủy", style: "cancel" },
          { text: "Liên kết ngay", onPress: () => router.push("/lien_ket_tai_khoan" as any) },
          { text: "Vẫn đăng xuất", style: "destructive", onPress: () => void doLogout() },
        ]);
      }
      return;
    }

    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.confirm("Bạn chắc chắn muốn đăng xuất?")) void doLogout();
    } else {
      Alert.alert("Đăng xuất?", "Bạn chắc chắn muốn đăng xuất?", [
        { text: "Hủy", style: "cancel" },
        { text: "Đăng xuất", style: "destructive", onPress: () => void doLogout() },
      ]);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <ScrollView contentContainerStyle={[styles.scroll, wide && styles.scrollWide]} showsVerticalScrollIndicator={false}>
        <View style={styles.pageHeader}>
          <Text style={styles.eyebrow}>TÀI KHOẢN CỦA BẠN</Text>
          <Text style={styles.pageTitle}>Hồ sơ</Text>
          <Text style={styles.pageSubtitle}>Quản lý thông tin cá nhân và các thiết lập chăm sóc sức khỏe.</Text>
        </View>

        <View style={[styles.profileLayout, wide && styles.profileLayoutWide]}>
          <View style={[styles.profileMain, wide && styles.profileMainWide]}>
            {isGuest ? (
              <Pressable
                onPress={() => router.push("/lien_ket_tai_khoan" as any)}
                style={({ pressed }) => [styles.guestCard, pressed && styles.menuPressed]}
                accessibilityRole="button"
                accessibilityLabel="Liên kết tài khoản để giữ dữ liệu khi đổi máy"
              >
                <View style={styles.guestIcon}>
                  <Ionicons name="link-outline" size={25} color={colors.primaryDark} />
                </View>
                <View style={styles.guestCopy}>
                  <Text style={styles.guestTitle}>Đang dùng tài khoản khách</Text>
                  <Text style={styles.guestText}>
                    Liên kết tài khoản ngay để giữ dữ liệu khi đổi máy hoặc mất máy.
                  </Text>
                </View>
                <View style={styles.guestAction}>
                  <Text style={styles.guestActionText}>Liên kết</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.primaryDark} />
                </View>
              </Pressable>
            ) : null}

            <View style={styles.identityCard}>
              <View style={styles.identityTop}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initial}</Text>
                </View>
                <View style={styles.identityCopy}>
                  <Text style={styles.helloLabel}>Xin chào,</Text>
                  <Text style={styles.name} numberOfLines={2}>{displayName}</Text>
                  <Text style={styles.login} numberOfLines={2}>{login}</Text>
                </View>
              </View>
              <View style={styles.identityFooter}>
                <View style={styles.roleBadge}>
                  <Ionicons name="shield-checkmark-outline" size={16} color={colors.primaryDark} />
                  <Text style={styles.roleText}>{roleLabel}</Text>
                </View>
                <View style={styles.activeBadge}>
                  <View style={styles.activeDot} />
                  <Text style={styles.activeText}>Đang hoạt động</Text>
                </View>
              </View>
            </View>

            <View style={styles.menuGroup}>
              <View style={styles.groupHeader}>
                <View>
                  <Text style={styles.groupTitle}>Thông tin tài khoản</Text>
                  <Text style={styles.groupDescription}>Thông tin nhận diện và liên hệ.</Text>
                </View>
                <View style={styles.groupIcon}>
                  <Ionicons name="person-circle-outline" size={21} color={colors.primary} />
                </View>
              </View>
              {MENU.filter((item) => item.group === "profile").map((item) => <MenuRow key={item.route} item={item} />)}
            </View>

            <View style={styles.menuGroup}>
              <View style={styles.groupHeader}>
                <View>
                  <Text style={styles.groupTitle}>Chăm sóc sức khỏe</Text>
                  <Text style={styles.groupDescription}>Thông tin và nhật ký theo dõi sức khỏe.</Text>
                </View>
                <View style={[styles.groupIcon, styles.groupIconMint]}>
                  <Ionicons name="heart-outline" size={21} color={colors.success} />
                </View>
              </View>
              {MENU.filter((item) => item.group === "care").map((item) => <MenuRow key={item.route} item={item} />)}
            </View>
          </View>

          <View style={[styles.profileSide, wide && styles.profileSideWide]}>
            <View style={styles.menuGroup}>
              <View style={styles.groupHeader}>
                <View>
                  <Text style={styles.groupTitle}>Thiết lập ứng dụng</Text>
                  <Text style={styles.groupDescription}>Tùy chỉnh trải nghiệm sử dụng.</Text>
                </View>
                <View style={[styles.groupIcon, styles.groupIconAmber]}>
                  <Ionicons name="options-outline" size={21} color={colors.warning} />
                </View>
              </View>
              {MENU.filter((item) => item.group === "settings").map((item) => <MenuRow key={item.route} item={item} />)}
            </View>

            <View style={styles.helpCard}>
              <View style={styles.helpIcon}>
                <Image
                  source={require("../../../assets/LOGO.png")}
                  style={styles.helpLogo}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.helpTitle}>Ứng dụng nhắc lịch uống thuốc và theo dõi sức khỏe người cao tuổi MediRemind</Text>
              <Text style={styles.helpText}>
                Hãy cập nhật thông tin cá nhân và sức khỏe để việc theo dõi hằng ngày được thuận tiện hơn.
              </Text>
              <Pressable onPress={() => router.push("/nguoi_than" as any)} style={styles.familyLink}>
                <Ionicons name="people-outline" size={17} color={colors.primary} />
                <Text style={styles.familyLinkText}>Quản lý người thân</Text>
                <Ionicons name="arrow-forward" size={15} color={colors.primary} />
              </Pressable>
            </View>

            <View style={styles.logoutCard}>
              <View style={styles.logoutCopy}>
                <Text style={styles.logoutTitle}>Đăng xuất</Text>
                <Text style={styles.logoutDescription}>Kết thúc phiên sử dụng trên thiết bị này.</Text>
              </View>
              <Button variant="danger" size="md" onPress={handleLogout} style={styles.logoutButton}>
                <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
                <Text style={styles.logoutButtonText}>Đăng xuất</Text>
              </Button>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 780, alignSelf: "center", padding: 18, paddingBottom: 42 },
  scrollWide: { maxWidth: 1200, paddingHorizontal: 32, paddingTop: 26 },
  pageHeader: { marginBottom: 24 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: "900", letterSpacing: 1.3, marginBottom: 6 },
  pageTitle: { color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: "900" },
  pageSubtitle: { color: colors.muted, fontSize: 16, lineHeight: 24, marginTop: 6 },
  profileLayout: { gap: 18 },
  profileLayoutWide: { flexDirection: "row", alignItems: "flex-start", gap: 22 },
  profileMain: { width: "100%", gap: 17 },
  profileMainWide: { flex: 1.2, minWidth: 0 },
  profileSide: { width: "100%", gap: 17 },
  profileSideWide: { flex: 0.8, minWidth: 300 },
  guestCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    backgroundColor: "#FFF7E6",
    borderWidth: 1,
    borderColor: "#F0D9A8",
    borderRadius: 20,
    padding: 16,
  },
  guestIcon: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: "#FBE7BE",
    alignItems: "center",
    justifyContent: "center",
  },
  guestCopy: { flex: 1, minWidth: 0 },
  guestTitle: { color: "#7A4D00", fontSize: 17, fontWeight: "900" },
  guestText: { color: "#8A6420", fontSize: 14, lineHeight: 20, marginTop: 3 },
  guestAction: { flexDirection: "row", alignItems: "center", gap: 2 },
  guestActionText: { color: colors.primaryDark, fontSize: 14, fontWeight: "900" },
  identityCard: { borderRadius: 24, backgroundColor: colors.primaryDark, padding: 24, overflow: "hidden" },
  identityTop: { flexDirection: "row", alignItems: "center", gap: 16 },
  avatar: { width: 82, height: 82, borderRadius: 28, backgroundColor: "#DCEDE3", alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "rgba(255,255,255,0.24)" },
  avatarText: { color: colors.primaryDark, fontSize: 32, fontWeight: "900" },
  identityCopy: { flex: 1 },
  helloLabel: { color: "#C6DFD1", fontSize: 13, fontWeight: "600" },
  name: { color: "#FFFFFF", fontSize: 23, lineHeight: 29, fontWeight: "900", marginTop: 2 },
  login: { color: "#D8E9DF", fontSize: 13, marginTop: 5 },
  identityFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.16)", marginTop: 20, paddingTop: 16 },
  roleBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#E2F0E7", borderRadius: radius.full, paddingHorizontal: 12, paddingVertical: 7 },
  roleText: { color: colors.primaryDark, fontSize: 13, fontWeight: "800" },
  activeBadge: { flexDirection: "row", alignItems: "center", gap: 7 },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#9FD4B2" },
  activeText: { color: "#E4F1E9", fontSize: 14, fontWeight: "700" },
  menuGroup: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 22, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 6 },
  groupHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  groupTitle: { color: colors.text, fontSize: 20, fontWeight: "900" },
  groupDescription: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  groupIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  groupIconMint: { backgroundColor: colors.successSoft },
  groupIconAmber: { backgroundColor: colors.warningSoft },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 15, borderTopWidth: 1, borderTopColor: "#EDF2EE" },
  menuPressed: { opacity: 0.68 },
  menuIcon: { width: 48, height: 48, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  menuCopy: { flex: 1 },
  menuTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  menuSubtitle: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  helpCard: { backgroundColor: "#EAF3ED", borderWidth: 1, borderColor: "#D7E8DC", borderRadius: 22, padding: 20 },
  helpIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", marginBottom: 12, padding: 6, borderWidth: 1, borderColor: "#D7E8DC" },
  helpLogo: { width: "100%", height: "100%" },
  helpTitle: { color: colors.primaryDark, fontSize: 18, lineHeight: 25, fontWeight: "900" },
  helpText: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 6 },
  familyLink: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 },
  familyLinkText: { color: colors.primary, fontSize: 15, fontWeight: "900" },
  logoutCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: "#EBDADA", borderRadius: 22, padding: 18, gap: 14 },
  logoutCopy: {},
  logoutTitle: { color: colors.text, fontSize: 18, fontWeight: "900" },
  logoutDescription: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  logoutButton: { alignSelf: "flex-start", flexDirection: "row", gap: 6, minWidth: 140 },
  logoutButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});