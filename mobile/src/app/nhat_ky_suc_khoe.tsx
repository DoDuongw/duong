import { useCallback, useEffect, useRef, useState } from "react";
import { View, StyleSheet, ScrollView, RefreshControl, Pressable, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Card, Button, Input, StateView, Text, Notice } from "../components";
import { colors, spacing, typography, radius } from "../theme";
import { answerHealthLog, getHealthLogs } from "../services/diem_cuoi";
import type { HealthAnswer, HealthLogItem } from "../types";
import { formatDateTime } from "../utils/ngay_gio";
import { useAuth } from "../hooks/useXacThuc";
import { isHealthAnswer, WELLNESS_ANSWER_LABELS } from "../utils/suc_khoe";

const PAGE_SIZE = 20;

const ANSWER_OPTIONS: { value: HealthAnswer; label: string; color: string; bg: string }[] = [
  { value: "good", label: "😊 Bình thường", color: colors.success, bg: colors.successSoft },
  { value: "tired", label: "😴 Hơi mệt", color: colors.warning, bg: colors.warningSoft },
  { value: "dizzy", label: "😵 Chóng mặt", color: colors.warning, bg: colors.warningSoft },
  { value: "unwell", label: "🤢 Khó chịu", color: colors.danger, bg: colors.dangerSoft },
  { value: "other", label: "📝 Khác", color: colors.muted, bg: colors.surface2 },
];

export default function HealthJournalScreen() {
  const { timezone, user, initializing } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const params = useLocalSearchParams<{ logId?: string | string[]; answer?: string | string[] }>();
  const autoLogId = Array.isArray(params.logId) ? params.logId[0] : params.logId;
  const autoAnswerParam = Array.isArray(params.answer) ? params.answer[0] : params.answer;
  const autoAnswer = isHealthAnswer(autoAnswerParam) ? autoAnswerParam : null;
  const autoAnswerKeyRef = useRef<string | null>(null);
  const [items, setItems] = useState<HealthLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await getHealthLogs({ page, pageSize: PAGE_SIZE });
      setItems(res?.items || []);
      setTotal(res?.total || 0);
    } catch (e: any) {
      setError(e?.message || "Không thể tải nhật ký sức khỏe");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page]);

  // Nút chọn nhanh trên banner push mở màn này kèm `logId` + `answer`.
  // Chờ auth xong rồi tự gửi câu trả lời một lần, sau đó tải lại danh sách.
  useEffect(() => {
    if (!autoLogId || !autoAnswer || initializing || !user) return;
    const key = `${autoLogId}:${autoAnswer}`;
    if (autoAnswerKeyRef.current === key) return;
    autoAnswerKeyRef.current = key;

    let cancelled = false;
    void (async () => {
      try {
        await answerHealthLog(autoLogId, { cau_tra_loi: autoAnswer });
      } catch (e: any) {
        autoAnswerKeyRef.current = null;
        if (!cancelled) {
          setNotice({
            tone: "error",
            text: e?.message || "Không lưu được câu trả lời từ thông báo. Bạn có thể chọn lại bên dưới.",
          });
        }
        return;
      }
      if (cancelled) return;
      setNotice({ tone: "success", text: `Đã ghi nhận tình trạng: ${WELLNESS_ANSWER_LABELS[autoAnswer]}` });
      await load();
    })();

    return () => {
      cancelled = true;
    };
  }, [autoLogId, autoAnswer, initializing, user, load]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const answeredCount = items.filter((item) => !!item.cau_tra_loi).length;
  const pendingCount = items.length - answeredCount;

  function onRefresh() {
    setRefreshing(true);
    load();
  }

  function handleAnswered(updated: HealthLogItem) {
    setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setNotice(null);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, wide && styles.scrollWide]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <Button
            variant="ghost"
            onPress={() => router.dismissTo("/(tabs)/ho_so")}
          >
            ← Quay lại
          </Button>
        </View>
        <View style={styles.pageHeader}>
          <View style={styles.pageHeaderCopy}>
            <Text style={styles.eyebrow}>THEO DÕI HẰNG NGÀY</Text>
            <Text style={styles.pageTitle}>Nhật ký sức khỏe</Text>
            <Text style={styles.pageSub}>
              Sau khi xác nhận uống thuốc 10 phút, hệ thống sẽ gửi câu hỏi thăm và lưu câu trả lời tại đây.
            </Text>
          </View>
          <View style={styles.headerIcon}>
            <Text style={styles.headerIconText}>♥</Text>
          </View>
        </View>
        <View style={styles.summaryGrid}>
          <View style={styles.summaryTile}>
            <Text style={styles.summaryValue}>{total}</Text>
            <Text style={styles.summaryLabel}>Tổng nhật ký</Text>
          </View>
          <View style={styles.summaryTile}>
            <Text style={[styles.summaryValue, { color: colors.success }]}>{answeredCount}</Text>
            <Text style={styles.summaryLabel}>Đã trả lời trang này</Text>
          </View>
          <View style={styles.summaryTile}>
            <Text style={[styles.summaryValue, { color: colors.warning }]}>{pendingCount}</Text>
            <Text style={styles.summaryLabel}>Chờ phản hồi trang này</Text>
          </View>
        </View>

        {notice ? (
          <Notice tone={notice.tone} icon={notice.tone === "success" ? "✅" : "⚠️"}>
            {notice.text}
          </Notice>
        ) : null}

        {loading ? (
          <StateView state="loading" />
        ) : error ? (
          <StateView state="error" message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <Card>
            <Text style={styles.empty}>Chưa có nhật ký sức khỏe</Text>
            <Text style={styles.emptyHint}>
              Hãy xác nhận uống thuốc trên trang chủ hoặc lịch uống. Sau 10 phút, câu hỏi thăm sẽ xuất hiện ở đây.
            </Text>
          </Card>
        ) : (
          <>
            <View style={styles.listHeading}>
              <View>
                <Text style={styles.listTitle}>Các lần hỏi thăm</Text>
                <Text style={styles.listSubtitle}>Trang {page}/{totalPages}</Text>
              </View>
              <View style={styles.listCount}>
                <Text style={styles.listCountText}>{items.length} mục</Text>
              </View>
            </View>
            <View style={[styles.logGrid, wide && styles.logGridWide]}>
              {items.map((item) => (
                <View key={item.id} style={[styles.logCardWrap, wide && styles.logCardWrapWide]}>
                  <HealthLogCard item={item} timezone={timezone} onAnswered={handleAnswered} />
                </View>
              ))}
            </View>

            <View style={styles.pagination}>
              <Button variant="secondary" disabled={page <= 1} onPress={() => setPage((p) => Math.max(1, p - 1))} style={styles.pageBtn}>
                ← Trước
              </Button>
              <Button
                variant="secondary"
                disabled={page >= totalPages}
                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                style={styles.pageBtn}
              >
                Sau →
              </Button>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function HealthLogCard({
  item,
  timezone,
  onAnswered,
}: {
  item: HealthLogItem;
  timezone: string;
  onAnswered: (updated: HealthLogItem) => void;
}) {
  const [selected, setSelected] = useState<HealthAnswer | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const answered = !!item.cau_tra_loi;
  const option = item.cau_tra_loi ? ANSWER_OPTIONS.find((o) => o.value === item.cau_tra_loi) : null;

  async function save() {
    if (!selected) return;
    try {
      setSaving(true);
      setError(null);
      const updated = await answerHealthLog(item.id, {
        cau_tra_loi: selected,
        ghi_chu_tra_loi: note.trim() || null,
      });
      onAnswered(updated);
    } catch (e: any) {
      setError(e?.message || "Không lưu được câu trả lời");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card style={styles.logCard}>
      <View style={styles.logTop}>
        <Text style={styles.medName} numberOfLines={2}>
          {item.ten_thuoc || "Thuốc"}
        </Text>
        <View style={[styles.statusPill, answered ? styles.statusDone : styles.statusPending]}>
          <Text style={[styles.statusText, answered ? styles.statusTextDone : styles.statusTextPending]}>
            {answered ? "Đã trả lời" : "Chờ trả lời"}
          </Text>
        </View>
      </View>

      <Text style={styles.time}>🕒 {formatDateTime(item.thoi_gian_hoi, timezone)}</Text>
      {item.thoi_gian_du_kien ? (
        <Text style={styles.meta}>Giờ uống dự kiến: {formatDateTime(item.thoi_gian_du_kien, timezone)}</Text>
      ) : null}
      <Text style={styles.question}>{item.cau_hoi}</Text>

      {answered ? (
        <View style={[styles.answerBox, { backgroundColor: option?.bg || colors.surface2, borderColor: option?.color || colors.border }]}>
          <Text style={[styles.answerLabel, { color: option?.color || colors.text }]}>
            {option?.label || WELLNESS_ANSWER_LABELS[item.cau_tra_loi as HealthAnswer]}
          </Text>
          {item.ghi_chu_tra_loi ? <Text style={styles.answerNote}>{item.ghi_chu_tra_loi}</Text> : null}
          {item.thoi_gian_tra_loi ? (
            <Text style={styles.answerAt}>Trả lời lúc {formatDateTime(item.thoi_gian_tra_loi, timezone)}</Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.answerForm}>
          <Text style={styles.answerPrompt}>Bạn cảm thấy thế nào?</Text>
          <View style={styles.chips}>
            {ANSWER_OPTIONS.map((o) => {
              const active = selected === o.value;
              return (
                <Pressable
                  key={o.value}
                  onPress={() => setSelected(o.value)}
                  style={[styles.chip, active && { backgroundColor: o.bg, borderColor: o.color }]}
                  accessibilityRole="button"
                  accessibilityLabel={o.label}
                >
                  <Text style={[styles.chipText, active && { color: o.color, fontWeight: "800" }]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {selected ? (
            <>
              <Input
                value={note}
                onChangeText={setNote}
                placeholder="Ghi chú thêm (không bắt buộc)"
                maxLength={500}
                style={styles.noteInput}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button onPress={() => void save()} loading={saving} disabled={saving} style={styles.saveBtn}>
                Lưu câu trả lời
              </Button>
            </>
          ) : null}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 800, alignSelf: "center", padding: 18, paddingBottom: 44 },
  scrollWide: { maxWidth: 1280, paddingHorizontal: 30, paddingTop: 25 },
  header: { marginBottom: 6 },
  pageHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 17 },
  pageHeaderCopy: { flex: 1 },
  eyebrow: { color: colors.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.2, marginBottom: 5 },
  pageTitle: { color: colors.text, fontSize: 28, lineHeight: 35, fontWeight: "900" },
  pageSub: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 5, marginBottom: 0 },
  headerIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  headerIconText: { color: colors.primary, fontSize: 30, fontWeight: "900" },
  summaryGrid: { flexDirection: "row", gap: 10, marginBottom: 18 },
  summaryTile: { flex: 1, minWidth: 0, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 13 },
  summaryValue: { color: colors.text, fontSize: 24, fontWeight: "900" },
  summaryLabel: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  summaryCard: { marginBottom: spacing.md },
  summaryText: { ...typography.body, fontWeight: "800", color: colors.text },
  empty: { ...typography.body, color: colors.muted, textAlign: "center", fontWeight: "800" },
  emptyHint: { ...typography.bodySm, color: colors.muted, textAlign: "center", marginTop: 5 },
  listHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4, marginBottom: 13 },
  listTitle: { color: colors.text, fontSize: 20, fontWeight: "900" },
  listSubtitle: { color: colors.muted, fontSize: 12, marginTop: 3 },
  listCount: { backgroundColor: colors.primarySoft, paddingHorizontal: 11, paddingVertical: 6, borderRadius: radius.full },
  listCountText: { color: colors.primaryDark, fontSize: 11, fontWeight: "800" },
  logGrid: { gap: 0 },
  logGridWide: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  logCardWrap: { width: "100%" },
  logCardWrapWide: { width: "48.8%" },
  logCard: { marginBottom: spacing.md, borderRadius: 19 },
  logTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, marginBottom: 7 },
  medName: { ...typography.h3, color: colors.text, flex: 1 },
  statusPill: { borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1 },
  statusDone: { backgroundColor: colors.successSoft, borderColor: "#C9E4D2" },
  statusPending: { backgroundColor: colors.warningSoft, borderColor: "#EBDDBF" },
  statusText: { ...typography.caption, fontWeight: "800" },
  statusTextDone: { color: colors.success },
  statusTextPending: { color: colors.warning },
  time: { ...typography.bodySm, color: colors.primaryDark, fontWeight: "800", marginTop: 2 },
  meta: { ...typography.bodySm, color: colors.muted, marginTop: 3 },
  question: { ...typography.body, color: colors.text, marginTop: spacing.md, backgroundColor: colors.surface2, padding: 12, borderRadius: 13 },
  answerForm: { marginTop: spacing.md },
  answerPrompt: { ...typography.bodySm, fontWeight: "800", color: colors.text, marginBottom: 9 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipText: { ...typography.bodySm, color: colors.text, fontWeight: "700" },
  noteInput: { marginTop: spacing.sm },
  saveBtn: { marginTop: spacing.sm },
  error: { ...typography.bodySm, color: colors.danger, marginTop: spacing.xs },
  answerBox: { marginTop: spacing.md, borderWidth: 1, borderRadius: 15, padding: spacing.md },
  answerLabel: { ...typography.body, fontWeight: "900" },
  answerNote: { ...typography.bodySm, color: colors.text, marginTop: 5 },
  answerAt: { ...typography.caption, color: colors.muted, marginTop: 5 },
  pagination: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  pageBtn: { flex: 1 },
});
