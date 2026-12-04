import { useCallback, useState } from "react";
import {
  View, StyleSheet, ScrollView, RefreshControl, Alert, Image, Platform, Pressable, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Card, Button, StateView, Notice, Segmented, HistoryPanel, Text } from "../../components";
import { colors, spacing, typography, radius } from "../../theme";
import { discontinueMedication, listMedications } from "../../services/diem_cuoi";
import { useOwnerView } from "../../hooks/useXemChuSoHuu";
import type { Medication, MedicationStatus } from "../../types";

type MedTab = MedicationStatus | "history";

const TAB_OPTIONS = [
  { value: "active", label: "Đang dùng" },
  { value: "discontinued", label: "Đã ngừng" },
  { value: "history", label: "Lịch sử" },
];

export default function MedicationsScreen() {
  const { ownerId, isViewingOther, ownerName } = useOwnerView();
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  const [tab, setTab] = useState<MedTab>("active");
  const [items, setItems] = useState<Medication[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (tab === "history") {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      setError(null);
      const data = await listMedications(tab, ownerId);
      setItems(Array.isArray(data) ? data : (data as any)?.items || []);
    } catch (e: any) {
      setError(e?.message || "Không thể tải danh sách thuốc");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, ownerId]);

  useFocusEffect(
    useCallback(() => {
      if (tab === "history") return;
      setLoading(true);
      void load();
    }, [load, tab]),
  );

  async function doDiscontinue(med: Medication) {
    try {
      await discontinueMedication(med.id);
      await load();
    } catch (e: any) {
      const message = e?.message || "Không thể ngừng thuốc";
      if (Platform.OS === "web" && typeof window !== "undefined") window.alert(message);
      else Alert.alert("Lỗi", message);
    }
  }

  async function handleDiscontinue(med: Medication) {
    if (isViewingOther) return;
    const message = "Ngừng “" + med.ten_thuoc + "”? Các lần uống sắp tới sẽ bị hủy, lịch sử vẫn giữ nguyên.";
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.confirm(message)) void doDiscontinue(med);
      return;
    }
    Alert.alert("Ngừng thuốc", message, [
      { text: "Hủy", style: "cancel" },
      { text: "Ngừng thuốc", style: "destructive", onPress: () => void doDiscontinue(med) },
    ]);
  }

  function onRefresh() {
    if (tab === "history") {
      setRefreshing(true);
      setHistoryRefreshKey((key) => key + 1);
      setRefreshing(false);
      return;
    }
    setRefreshing(true);
    void load();
  }

  const activeCount = items.filter((item) => item.trang_thai === "active").length;
  const discontinuedCount = items.length - activeCount;

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, wide && styles.scrollWide]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pageHeader}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>QUẢN LÝ ĐIỀU TRỊ</Text>
            <Text style={styles.pageTitle}>{isViewingOther ? "Tủ thuốc gia đình" : "Tủ thuốc của bạn"}</Text>
            <Text style={styles.pageSub}>
              {isViewingOther ? "Danh sách thuốc của " + ownerName : "Quản lý thuốc, lịch uống và xem lại lịch sử sử dụng."}
            </Text>
          </View>
          {!isViewingOther && tab === "active" ? (
            <Button size="md" onPress={() => router.push("/them_thuoc" as any)} style={styles.addButton}>
              <Ionicons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.addButtonText}>Thêm thuốc</Text>
            </Button>
          ) : null}
        </View>

        <View style={styles.overviewStrip}>
          <View style={styles.overviewItem}>
            <View style={styles.overviewIcon}>
              <Ionicons name="medkit-outline" size={20} color={colors.primary} />
            </View>
            <View>
              <Text style={styles.overviewValue}>{items.length}</Text>
              <Text style={styles.overviewLabel}>Thuốc trong danh sách</Text>
            </View>
          </View>
          <View style={styles.overviewDivider} />
          <View style={styles.overviewItem}>
            <View style={[styles.overviewIcon, styles.overviewIconMint]}>
              <Ionicons name="checkmark-circle-outline" size={20} color={colors.success} />
            </View>
            <View>
              <Text style={styles.overviewValue}>{activeCount}</Text>
              <Text style={styles.overviewLabel}>Đang sử dụng</Text>
            </View>
          </View>
          <View style={styles.overviewDivider} />
          <View style={styles.overviewItem}>
            <View style={[styles.overviewIcon, styles.overviewIconAmber]}>
              <Ionicons name="archive-outline" size={20} color={colors.warning} />
            </View>
            <View>
              <Text style={styles.overviewValue}>{discontinuedCount}</Text>
              <Text style={styles.overviewLabel}>Đã ngừng</Text>
            </View>
          </View>
        </View>

        {isViewingOther ? (
          <Notice tone="info" icon="👀">
            <Text style={{ color: colors.text }}>
              Bạn đang xem thuốc của {ownerName}. Chỉ có thể xem thông tin, không thể thêm, sửa hoặc ngừng thuốc.
            </Text>
            <Button variant="ghost" size="md" onPress={() => router.push("/nguoi_than")} style={styles.returnButton}>
              Về danh sách người thân
            </Button>
          </Notice>
        ) : null}

        <View style={styles.tabWrap}>
          <Segmented value={tab} onChange={(value) => setTab(value as MedTab)} options={TAB_OPTIONS} />
        </View>

        {tab === "history" ? (
          <HistoryPanel refreshKey={historyRefreshKey} ownerId={ownerId} />
        ) : loading ? (
          <StateView state="loading" />
        ) : error ? (
          <StateView state="error" message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name="medkit-outline" size={31} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>
              {tab === "active" ? "Chưa có thuốc đang dùng" : "Chưa có thuốc đã ngừng"}
            </Text>
            <Text style={styles.emptyDescription}>
              {tab === "active"
                ? "Thêm thông tin thuốc và lịch uống để MedReminder nhắc bạn đúng giờ."
                : "Những thuốc đã ngừng sẽ được lưu lại tại đây để tiện tra cứu."}
            </Text>
            {tab === "active" && !isViewingOther ? (
              <Button onPress={() => router.push("/them_thuoc" as any)} style={styles.emptyAction}>
                <Ionicons name="add" size={20} color="#FFFFFF" />
                <Text style={styles.addButtonText}>Thêm thuốc đầu tiên</Text>
              </Button>
            ) : null}
          </View>
        ) : (
          <View style={[styles.medGrid, wide && styles.medGridWide]}>
            {items.map((med) => {
              const times = (med.schedules || [])
                .map((schedule) => String(schedule.gio_uong || "").slice(0, 5))
                .filter(Boolean)
                .join(" · ");
              const active = med.trang_thai === "active";
              return (
                <View key={med.id} style={[styles.medCard, wide && styles.medCardWide]}>
                  <View style={styles.medCardTop}>
                    <View style={styles.medArtwork}>
                      {med.anh_url ? (
                        <Image source={{ uri: med.anh_url }} style={styles.medImage} resizeMode="cover" />
                      ) : (
                        <Ionicons name="medkit-outline" size={29} color={colors.primary} />
                      )}
                    </View>
                    <View style={styles.medTitleWrap}>
                      <Text style={styles.medName}>{med.ten_thuoc}</Text>
                      <View style={[styles.medStatus, active ? styles.medStatusActive : styles.medStatusStopped]}>
                        <View style={[styles.medStatusDot, active ? styles.activeDot : styles.stoppedDot]} />
                        <Text style={[styles.medStatusText, active ? styles.activeText : styles.stoppedText]}>
                          {active ? "Đang dùng" : "Đã ngừng"}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => router.push(("/thuoc/" + med.id) as any)}
                      style={styles.detailIcon}
                      accessibilityRole="button"
                      accessibilityLabel="Xem chi tiết thuốc"
                    >
                      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
                    </Pressable>
                  </View>

                  <View style={styles.medInfoGrid}>
                    <View style={styles.medInfoItem}>
                      <Ionicons name="flask-outline" size={16} color={colors.primary} />
                      <View style={styles.medInfoCopy}>
                        <Text style={styles.medInfoLabel}>Liều dùng</Text>
                        <Text style={styles.medInfoValue}>{med.lieu_luong || "Chưa cập nhật"}</Text>
                      </View>
                    </View>
                    <View style={styles.medInfoItem}>
                      <Ionicons name="time-outline" size={16} color={colors.primary} />
                      <View style={styles.medInfoCopy}>
                        <Text style={styles.medInfoLabel}>Giờ uống</Text>
                        <Text style={styles.medInfoValue}>{times || "Chưa có lịch"}</Text>
                      </View>
                    </View>
                    <View style={styles.medInfoItem}>
                      <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                      <View style={styles.medInfoCopy}>
                        <Text style={styles.medInfoLabel}>Thời gian dùng</Text>
                        <Text style={styles.medInfoValue}>
                          {med.ngay_bat_dau}{med.ngay_ket_thuc ? " – " + med.ngay_ket_thuc : " – Không hạn"}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {med.huong_dan ? (
                    <View style={styles.instructionBox}>
                      <Ionicons name="information-circle-outline" size={17} color={colors.muted} />
                      <Text style={styles.instructionText}>{med.huong_dan}</Text>
                    </View>
                  ) : null}

                  {active && !isViewingOther ? (
                    <View style={styles.cardActions}>
                      <Button variant="secondary" size="md" style={styles.actionButton} onPress={() => router.push(("/thuoc/" + med.id) as any)}>
                        <Ionicons name="create-outline" size={17} color={colors.primary} />
                        <Text style={styles.editButtonText}>Chỉnh sửa</Text>
                      </Button>
                      <Button variant="danger" size="md" style={styles.actionButton} onPress={() => handleDiscontinue(med)}>
                        <Ionicons name="pause-circle-outline" size={17} color="#FFFFFF" />
                        <Text style={styles.addButtonText}>Ngừng thuốc</Text>
                      </Button>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}

        {tab !== "history" && !isViewingOther && items.length > 0 ? (
          <View style={styles.helperNote}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
            <Text style={styles.hint}>
              Ngừng thuốc sẽ hủy các lần uống trong tương lai nhưng vẫn giữ nguyên lịch sử đã ghi nhận.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 780, alignSelf: "center", padding: 18, paddingBottom: 44 },
  scrollWide: { maxWidth: 1440, paddingHorizontal: 32, paddingTop: 26 },
  pageHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 15, marginBottom: 22, flexWrap: "wrap" },
  headerCopy: { flex: 1, minWidth: 230 },
  eyebrow: { color: colors.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.3, marginBottom: 5 },
  pageTitle: { color: colors.text, fontSize: 27, lineHeight: 34, fontWeight: "900", letterSpacing: -0.6 },
  pageSub: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 5 },
  addButton: { minWidth: 145, flexDirection: "row", gap: 5 },
  addButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  overviewStrip: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 19 },
  overviewItem: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  overviewIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  overviewIconMint: { backgroundColor: colors.successSoft },
  overviewIconAmber: { backgroundColor: colors.warningSoft },
  overviewValue: { color: colors.text, fontSize: 19, fontWeight: "900" },
  overviewLabel: { color: colors.muted, fontSize: 10, marginTop: 1 },
  overviewDivider: { width: 1, height: 34, backgroundColor: colors.border },
  returnButton: { alignSelf: "flex-start", marginTop: 6 },
  tabWrap: { marginBottom: 17 },
  medGrid: { gap: 13 },
  medGridWide: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch" },
  medCard: { width: "100%", backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 16 },
  medCardWide: { width: "48.8%" },
  medCardTop: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 15 },
  medArtwork: { width: 58, height: 58, borderRadius: 17, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  medImage: { width: "100%", height: "100%" },
  medTitleWrap: { flex: 1, minWidth: 0 },
  medName: { color: colors.text, fontSize: 18, fontWeight: "900", lineHeight: 24 },
  medStatus: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full, marginTop: 6 },
  medStatusActive: { backgroundColor: colors.successSoft },
  medStatusStopped: { backgroundColor: colors.surface2 },
  medStatusDot: { width: 6, height: 6, borderRadius: 3 },
  activeDot: { backgroundColor: colors.success },
  stoppedDot: { backgroundColor: colors.muted },
  medStatusText: { fontSize: 11, fontWeight: "800" },
  activeText: { color: colors.success },
  stoppedText: { color: colors.muted },
  detailIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" },
  medInfoGrid: { gap: 11, paddingVertical: 13, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  medInfoItem: { flexDirection: "row", alignItems: "flex-start", gap: 9 },
  medInfoCopy: { flex: 1 },
  medInfoLabel: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  medInfoValue: { color: colors.text, fontSize: 13, fontWeight: "700", marginTop: 2 },
  instructionBox: { flexDirection: "row", alignItems: "flex-start", gap: 7, backgroundColor: colors.surface2, borderRadius: 12, padding: 10, marginTop: 12 },
  instructionText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
  cardActions: { flexDirection: "row", gap: 8, marginTop: 14 },
  actionButton: { flex: 1, gap: 5, paddingHorizontal: 8 },
  editButtonText: { color: colors.primaryDark, fontSize: 13, fontWeight: "800" },
  emptyState: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 28, alignItems: "center" },
  emptyIcon: { width: 68, height: 68, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  emptyTitle: { color: colors.text, fontSize: 19, fontWeight: "900", textAlign: "center" },
  emptyDescription: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 6, maxWidth: 420 },
  emptyAction: { flexDirection: "row", gap: 5, marginTop: 17 },
  helperNote: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 18, padding: 13, borderRadius: 14, backgroundColor: colors.primarySoft },
  hint: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
});