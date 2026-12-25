import { useCallback, useState } from "react";
import { View, StyleSheet, ScrollView, RefreshControl, Pressable, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button, Notice, StateView, Text } from "../../components";
import { colors, radius } from "../../theme";
import { getNotificationHistory } from "../../services/diem_cuoi";
import type { NotificationHistoryItem } from "../../types";
import { formatDateTime } from "../../utils/ngay_gio";
import { useAuth } from "../../hooks/useXacThuc";

const PAGE_SIZE = 20;

const KIND_META: Record<string, { icon: keyof typeof Ionicons.glyphMap; label: string; tone: string }> = {
  scheduled_reminder: { icon: "alarm-outline", label: "Nhắc uống thuốc", tone: colors.primary },
  overdue: { icon: "alert-circle-outline", label: "Quá giờ uống thuốc", tone: colors.warning },
  snooze: { icon: "time-outline", label: "Nhắc lại sau khi hoãn", tone: colors.accent },
  relative_alert: { icon: "people-outline", label: "Cảnh báo người thân", tone: colors.danger },
  wellness_check: { icon: "heart-outline", label: "Hỏi thăm sức khỏe", tone: colors.success },
  sync: { icon: "sync-outline", label: "Đồng bộ", tone: colors.muted },
};

// Component/H?m errorLabel: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function errorLabel(error: string | null): string {
  if (!error) return "Chưa gửi được";
  if (error === "no_active_device") return "Chưa có thiết bị nhận thông báo";
  if (error === "token_invalid") return "Thiết bị không còn hợp lệ";
  if (error === "FIREBASE_NOT_CONFIGURED") return "Máy chủ chưa cấu hình Firebase";
  if (error === "DeviceNotRegistered") return "Thiết bị chưa đăng ký nhận push";
  return error;
}

// Component/H?m NotificationsScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function NotificationsScreen() {
  const { timezone } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [items, setItems] = useState<NotificationHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const result = await getNotificationHistory({ page, pageSize: PAGE_SIZE });
      setItems(result?.items || []);
      setTotal(result?.total || 0);
    } catch (e: any) {
      setError(e?.message || "Không thể tải lịch sử thông báo");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page]);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    void load();
  }, [load]));

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const failedCount = items.filter((item) => item.trang_thai !== "sent").length;
  const sentCount = items.length - failedCount;

  function openItem(item: NotificationHistoryItem) {
    if (item.loai === "wellness_check") {
      router.push("/nhat_ky_suc_khoe" as any);
      return;
    }
    if (item.lan_uong_thuoc_id) {
      router.push(("/lan_uong/" + item.lan_uong_thuoc_id + "?returnTo=" +
        encodeURIComponent("/(tabs)/thong_bao")) as any);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, wide && styles.scrollWide]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>TRUNG TÂM CẬP NHẬT</Text>
            <Text style={styles.pageTitle}>Thông báo</Text>
            <Text style={styles.pageSub}>Theo dõi lời nhắc thuốc, cảnh báo và những lần hỏi thăm sức khỏe.</Text>
          </View>
          <View style={styles.headerIllustration}>
            <Ionicons name="notifications" size={30} color={colors.primary} />
          </View>
        </View>

        <View style={styles.summaryGrid}>
          <View style={styles.summaryCard}>
            <View style={styles.summaryIcon}>
              <Ionicons name="notifications-outline" size={22} color={colors.primary} />
            </View>
            <Text style={styles.summaryValue}>{total}</Text>
            <Text style={styles.summaryLabel}>Tổng thông báo</Text>
          </View>
          <View style={styles.summaryCard}>
            <View style={[styles.summaryIcon, styles.successIcon]}>
              <Ionicons name="checkmark-circle-outline" size={22} color={colors.success} />
            </View>
            <Text style={styles.summaryValue}>{sentCount}</Text>
            <Text style={styles.summaryLabel}>Đã gửi trong trang</Text>
          </View>
          <View style={styles.summaryCard}>
            <View style={[styles.summaryIcon, styles.warningIcon]}>
              <Ionicons name="alert-circle-outline" size={22} color={colors.warning} />
            </View>
            <Text style={styles.summaryValue}>{failedCount}</Text>
            <Text style={styles.summaryLabel}>Gửi chưa thành công</Text>
          </View>
        </View>

        {failedCount > 0 ? (
          <View style={styles.warningBlock}>
            <Notice tone="warning" icon="⚠️">
              Có {failedCount} thông báo chưa gửi thành công trong trang hiện tại. Kiểm tra quyền thông báo trên thiết bị của bạn.
            </Notice>
            <Button variant="secondary" size="md" onPress={() => router.push("/cai_dat" as any)} style={styles.settingsButton}>
              <Ionicons name="settings-outline" size={18} color={colors.primary} />
              <Text style={styles.settingsButtonText}>Mở cài đặt thông báo</Text>
            </Button>
          </View>
        ) : null}

        <View style={styles.listHeader}>
          <View>
            <Text style={styles.listTitle}>Dòng thời gian</Text>
            <Text style={styles.listSubtitle}>Trang {page} / {totalPages}</Text>
          </View>
          <View style={styles.pageCount}>
            <Text style={styles.pageCountText}>{items.length} mục</Text>
          </View>
        </View>

        {loading ? (
          <StateView state="loading" />
        ) : error ? (
          <StateView state="error" message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name="mail-open-outline" size={32} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>Bạn chưa có thông báo nào</Text>
            <Text style={styles.emptyText}>Khi có nhắc uống thuốc, cảnh báo hoặc câu hỏi sức khỏe, thông tin sẽ xuất hiện tại đây.</Text>
          </View>
        ) : (
          <View style={[styles.timeline, wide && styles.timelineWide]}>
            {items.map((item, index) => {
              const meta = KIND_META[item.loai] || {
                icon: "notifications-outline" as const,
                label: "Thông báo",
                tone: colors.muted,
              };
              const canOpen = item.loai === "wellness_check" || !!item.lan_uong_thuoc_id;
              const sent = item.trang_thai === "sent";

              return (
                <View key={item.id} style={styles.timelineEntry}>
                  <View style={styles.timelineRail}>
                    <View style={[styles.timelineIcon, { backgroundColor: meta.tone + "18" }]}>
                      <Ionicons name={meta.icon} size={21} color={meta.tone} />
                    </View>
                    {index !== items.length - 1 ? <View style={styles.timelineLine} /> : null}
                  </View>

                  <Pressable
                    onPress={() => openItem(item)}
                    disabled={!canOpen}
                    style={({ pressed }) => [styles.notificationCard, pressed && canOpen && styles.cardPressed]}
                  >
                    <View style={styles.notificationTop}>
                      <View style={styles.kindPill}>
                        <Text style={[styles.kindText, { color: meta.tone }]}>{meta.label}</Text>
                      </View>
                      <Text style={styles.timeText}>{formatDateTime(item.gui_luc, timezone)}</Text>
                    </View>
                    <Text style={styles.notificationTitle}>{item.tieu_de}</Text>
                    <Text style={styles.notificationBody}>{item.noi_dung}</Text>

                    <View style={styles.notificationFooter}>
                      <View style={[styles.deliveryStatus, sent ? styles.delivered : styles.failed]}>
                        <Ionicons
                          name={sent ? "checkmark-circle" : "alert-circle"}
                          size={14}
                          color={sent ? colors.success : colors.warning}
                        />
                        <Text style={[styles.deliveryText, sent ? styles.deliveredText : styles.failedText]}>
                          {sent ? "Đã gửi" : errorLabel(item.loi)}
                        </Text>
                      </View>
                      {canOpen ? (
                        <View style={styles.openDetail}>
                          <Text style={styles.openDetailText}>
                            {item.loai === "wellness_check" ? "Trả lời" : "Xem chi tiết"}
                          </Text>
                          <Ionicons name="arrow-forward" size={15} color={colors.primary} />
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        {!loading && !error && total > 0 ? (
          <View style={styles.pagination}>
            <Button variant="secondary" size="md" disabled={page <= 1} onPress={() => setPage((value) => Math.max(1, value - 1))} style={styles.pageButton}>
              Trang trước
            </Button>
            <Button variant="secondary" size="md" disabled={page >= totalPages} onPress={() => setPage((value) => Math.min(totalPages, value + 1))} style={styles.pageButton}>
              Trang sau
            </Button>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 780, alignSelf: "center", padding: 18, paddingBottom: 44 },
  scrollWide: { maxWidth: 1100, paddingHorizontal: 30, paddingTop: 25 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 14, marginBottom: 23 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: "900", letterSpacing: 1.3, marginBottom: 6 },
  pageTitle: { color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: "900", letterSpacing: -0.6 },
  pageSub: { color: colors.muted, fontSize: 16, lineHeight: 24, marginTop: 6, maxWidth: 580 },
  headerIllustration: { width: 66, height: 66, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  summaryGrid: { flexDirection: "row", gap: 10, marginBottom: 20 },
  summaryCard: { flex: 1, minWidth: 0, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, paddingVertical: 16, paddingHorizontal: 10, alignItems: "center" },
  summaryIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  successIcon: { backgroundColor: colors.successSoft },
  warningIcon: { backgroundColor: colors.warningSoft },
  summaryValue: { color: colors.text, fontSize: 26, fontWeight: "900", textAlign: "center" },
  summaryLabel: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 4, textAlign: "center" },
  warningBlock: { marginBottom: 15 },
  settingsButton: { alignSelf: "flex-start", flexDirection: "row", gap: 6, marginTop: -5 },
  settingsButtonText: { color: colors.primaryDark, fontSize: 14, fontWeight: "800" },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 5, marginBottom: 15 },
  listTitle: { color: colors.text, fontSize: 22, fontWeight: "900" },
  listSubtitle: { color: colors.muted, fontSize: 14, marginTop: 4 },
  pageCount: { backgroundColor: colors.primarySoft, borderRadius: radius.full, paddingHorizontal: 12, paddingVertical: 8 },
  pageCountText: { color: colors.primaryDark, fontSize: 13, fontWeight: "800" },
  timeline: { gap: 0 },
  timelineWide: { maxWidth: 900 },
  timelineEntry: { flexDirection: "row", gap: 12, minHeight: 120 },
  timelineRail: { width: 46, alignItems: "center" },
  timelineIcon: { width: 44, height: 44, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  timelineLine: { flex: 1, width: 2, backgroundColor: "#D8E6DD", marginTop: 6, marginBottom: 4 },
  notificationCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 16, marginBottom: 14 },
  cardPressed: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  notificationTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  kindPill: { backgroundColor: colors.surface2, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 6 },
  kindText: { fontSize: 12, fontWeight: "800" },
  timeText: { color: colors.muted, fontSize: 13 },
  notificationTitle: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: "900", marginTop: 10 },
  notificationBody: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 6 },
  notificationFooter: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 14, paddingTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  deliveryStatus: { flexDirection: "row", alignItems: "center", gap: 6 },
  delivered: { },
  failed: { },
  deliveryText: { fontSize: 13, fontWeight: "800" },
  deliveredText: { color: colors.success },
  failedText: { color: colors.warning },
  openDetail: { flexDirection: "row", alignItems: "center", gap: 4 },
  openDetailText: { color: colors.primary, fontSize: 14, fontWeight: "800" },
  emptyState: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 30, alignItems: "center" },
  emptyIcon: { width: 72, height: 72, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  emptyTitle: { color: colors.text, fontSize: 22, fontWeight: "900", textAlign: "center" },
  emptyText: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: "center", marginTop: 8, maxWidth: 430 },
  pagination: { flexDirection: "row", gap: 10, marginTop: 20 },
  pageButton: { flex: 1 },
});