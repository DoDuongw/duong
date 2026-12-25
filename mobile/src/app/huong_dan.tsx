import { View, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Text } from "../components";
import { colors, radius } from "../theme";

const BENEFITS = [
  {
    icon: "alarm-outline" as const,
    title: "Nhắc uống thuốc đúng giờ",
    text: "Ứng dụng gửi nhắc nhở theo lịch bạn đã đặt để hạn chế quên liều.",
  },
  {
    icon: "heart-outline" as const,
    title: "Theo dõi sức khỏe hằng ngày",
    text: "Ghi nhận tình trạng sức khỏe và xem lại nhật ký khi cần.",
  },
  {
    icon: "people-outline" as const,
    title: "Người thân yên tâm hơn",
    text: "Kết nối với người thân để cùng theo dõi và hỗ trợ khi cần thiết.",
  },
];

const FEATURES = [
  { icon: "pill", iconFamily: "material" as const, title: "Quản lý thuốc", text: "Thêm thuốc, liều dùng, hướng dẫn và hình ảnh." },
  { icon: "calendar-outline", iconFamily: "ion" as const, title: "Lịch uống thuốc", text: "Xem lịch theo ngày/tháng và các lần uống sắp tới." },
  { icon: "notifications-outline", iconFamily: "ion" as const, title: "Thông báo nhắc nhở", text: "Nhận nhắc khi đến giờ và xem lại lịch sử thông báo." },
  { icon: "checkmark-circle-outline", iconFamily: "ion" as const, title: "Xác nhận lần uống", text: "Ghi nhận Đã uống, Hoãn hoặc Không thể uống kèm lý do." },
  { icon: "pulse-outline", iconFamily: "ion" as const, title: "Nhật ký sức khỏe", text: "Trả lời hỏi thăm sức khỏe và theo dõi lịch sử." },
  { icon: "settings-outline", iconFamily: "ion" as const, title: "Cài đặt cá nhân", text: "Tùy chỉnh bảo mật, cỡ chữ và thông báo." },
];

const STEPS = [
  {
    step: "01",
    title: "Bắt đầu sử dụng",
    text: "Đăng nhập bằng số điện thoại/email, hoặc chọn “Dùng ngay, không cần đăng ký” để dùng tài khoản khách. Sau đó có thể liên kết tài khoản trong Hồ sơ để giữ dữ liệu khi đổi máy.",
  },
  {
    step: "02",
    title: "Cập nhật hồ sơ",
    text: "Vào Hồ sơ để điền thông tin cá nhân và tình trạng sức khỏe (cân nặng, chiều cao, huyết áp...).",
  },
  {
    step: "03",
    title: "Thêm thuốc và lịch uống",
    text: "Vào tab Thuốc, bấm “Thêm thuốc”, nhập tên thuốc, liều dùng, hướng dẫn và chọn giờ uống.",
  },
  {
    step: "04",
    title: "Bật thông báo",
    text: "Cho phép ứng dụng gửi thông báo trên thiết bị để nhận nhắc đúng giờ. Kiểm tra lại trong mục Cài đặt nếu cần.",
  },
  {
    step: "05",
    title: "Xác nhận khi đến giờ",
    text: "Khi có nhắc, mở thông báo/lần uống và chọn Đã uống, Hoãn hoặc Không thể uống để hệ thống ghi nhận chính xác.",
  },
  {
    step: "06",
    title: "Theo dõi và kết nối người thân",
    text: "Xem lịch, lịch sử thông báo, nhật ký sức khỏe và kết nối người thân để được hỗ trợ tốt hơn.",
  },
];

// FeatureIcon: component phụ chọn bộ icon MaterialCommunityIcons hoặc Ionicons theo iconFamily.
function FeatureIcon({ icon, iconFamily }: { icon: string; iconFamily: "ion" | "material" }) {
  if (iconFamily === "material") {
    return <MaterialCommunityIcons name={icon as any} size={22} color={colors.primary} />;
  }
  return <Ionicons name={icon as any} size={22} color={colors.primary} />;
}

// GuideScreen: màn hướng dẫn tĩnh gồm lợi ích, công năng chính và 6 bước sử dụng; nút quay lại gọi router.back().
export default function GuideScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          {/* Bấm quay lại màn trước bằng router.back(). */}
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Quay lại">
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Hướng dẫn sử dụng</Text>
          <View style={{ width: 44 }} />
        </View>

        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="book-outline" size={28} color="#FFFFFF" />
          </View>
          <Text style={styles.heroEyebrow}>BẮT ĐẦU DỄ DÀNG</Text>
          <Text style={styles.heroTitle}>Dùng MediRemind mỗi ngày</Text>
          <Text style={styles.heroText}>
            Đây là nơi hướng dẫn nhanh cách sử dụng ứng dụng, các công năng chính và lợi ích khi bạn dùng đều đặn.
          </Text>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionIcon}>
              <Ionicons name="sparkles-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Lợi ích</Text>
              <Text style={styles.sectionSub}>Vì sao nên dùng ứng dụng</Text>
            </View>
          </View>
          {BENEFITS.map((item) => (
            <View key={item.title} style={styles.benefitCard}>
              <View style={styles.benefitIcon}>
                <Ionicons name={item.icon} size={22} color={colors.primary} />
              </View>
              <View style={styles.benefitCopy}>
                <Text style={styles.benefitTitle}>{item.title}</Text>
                <Text style={styles.benefitText}>{item.text}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, styles.sectionIconMint]}>
              <Ionicons name="grid-outline" size={20} color={colors.success} />
            </View>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Công năng chính</Text>
              <Text style={styles.sectionSub}>Những gì bạn có thể làm trong ứng dụng</Text>
            </View>
          </View>
          <View style={styles.featureGrid}>
            {FEATURES.map((item) => (
              <View key={item.title} style={styles.featureCard}>
                <View style={styles.featureIconWrap}>
                  <FeatureIcon icon={item.icon} iconFamily={item.iconFamily} />
                </View>
                <Text style={styles.featureTitle}>{item.title}</Text>
                <Text style={styles.featureText}>{item.text}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, styles.sectionIconAmber]}>
              <Ionicons name="list-outline" size={20} color={colors.warning} />
            </View>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Các bước sử dụng</Text>
              <Text style={styles.sectionSub}>Làm theo từng bước đơn giản</Text>
            </View>
          </View>
          {STEPS.map((item, index) => (
            <View key={item.step} style={styles.stepRow}>
              <View style={styles.stepRail}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>{item.step}</Text>
                </View>
                {index !== STEPS.length - 1 ? <View style={styles.stepLine} /> : null}
              </View>
              <View style={styles.stepCard}>
                <Text style={styles.stepTitle}>{item.title}</Text>
                <Text style={styles.stepText}>{item.text}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.noteCard}>
          <View style={styles.noteIcon}>
            <Ionicons name="bulb-outline" size={22} color={colors.primary} />
          </View>
          <Text style={styles.noteTitle}>Mẹo nhỏ</Text>
          <Text style={styles.noteText}>
            Hãy bật thông báo và cập nhật lịch thuốc khi bác sĩ thay đổi đơn. Nếu cần hỗ trợ người thân, dùng mục “Quản lý người thân” trong Hồ sơ.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 860, alignSelf: "center", padding: 18, paddingBottom: 44 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  backBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 22, fontWeight: "900" },

  hero: { backgroundColor: colors.primaryDark, borderRadius: 24, padding: 22, marginBottom: 20 },
  heroIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center", marginBottom: 14 },
  heroEyebrow: { color: "#D6EADF", fontSize: 12, fontWeight: "800", letterSpacing: 1.1, marginBottom: 6 },
  heroTitle: { color: "#FFFFFF", fontSize: 28, lineHeight: 36, fontWeight: "900" },
  heroText: { color: "#E6F1EA", fontSize: 16, lineHeight: 24, marginTop: 10 },

  section: { marginBottom: 20 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  sectionIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  sectionIconMint: { backgroundColor: colors.successSoft },
  sectionIconAmber: { backgroundColor: colors.warningSoft },
  sectionCopy: { flex: 1 },
  sectionTitle: { color: colors.text, fontSize: 22, fontWeight: "900" },
  sectionSub: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 3 },

  benefitCard: { flexDirection: "row", gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 16, marginBottom: 10 },
  benefitIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  benefitCopy: { flex: 1 },
  benefitTitle: { color: colors.text, fontSize: 17, fontWeight: "900" },
  benefitText: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 4 },

  featureGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  featureCard: { width: "48%", minWidth: 150, flexGrow: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 16 },
  featureIconWrap: { width: 46, height: 46, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  featureTitle: { color: colors.text, fontSize: 16, fontWeight: "900", marginBottom: 4 },
  featureText: { color: colors.muted, fontSize: 14, lineHeight: 20 },

  stepRow: { flexDirection: "row", gap: 12 },
  stepRail: { width: 44, alignItems: "center" },
  stepBadge: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryDark, alignItems: "center", justifyContent: "center" },
  stepBadgeText: { color: "#FFFFFF", fontSize: 13, fontWeight: "900" },
  stepLine: { flex: 1, width: 2, backgroundColor: "#D7E7DD", marginVertical: 6 },
  stepCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 16, marginBottom: 12 },
  stepTitle: { color: colors.text, fontSize: 17, fontWeight: "900" },
  stepText: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 5 },

  noteCard: { backgroundColor: "#EAF3ED", borderWidth: 1, borderColor: "#D7E8DC", borderRadius: 20, padding: 20 },
  noteIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  noteTitle: { color: colors.primaryDark, fontSize: 18, fontWeight: "900" },
  noteText: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 6 },
});
