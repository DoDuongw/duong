import { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Card, Button, StateView, ReasonDialog, Text } from '../../components';
import { colors, spacing, typography } from '../../theme';
import { cannotTakeDose, confirmDose, getDose, newClientRequestId, snoozeDose } from '../../services/diem_cuoi';
import { useAuth } from '../../hooks/useXacThuc';
import type { Dose, DoseWithMedication } from '../../types';
import { formatDateTime } from '../../utils/ngay_gio';
import { DOSE_STATUS_ICON, DOSE_STATUS_LABEL, isFinal } from '../../utils/trang_thai_lieu';

// Component/H?m DoseDetailScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function DoseDetailScreen() {
  const { id, action, returnTo } = useLocalSearchParams<{ id: string; action?: string; returnTo?: string }>();
  const doseId = typeof id === 'string' ? id : Array.isArray(id) ? id[0] : '';
  const actionParam = typeof action === 'string' ? action : Array.isArray(action) ? action[0] : undefined;
  const returnToParam = typeof returnTo === 'string' ? returnTo : Array.isArray(returnTo) ? returnTo[0] : undefined;
  const { timezone, profile } = useAuth();

  const [dose, setDose] = useState<DoseWithMedication | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [reasonOpen, setReasonOpen] = useState(false);
  const handledAction = useRef(false);

  const viewTimezone = dose?.mui_gio ?? timezone;
  const canAct = dose?.canAct !== false;
  const final = dose ? isFinal(dose.trang_thai) : false;
  const snoozeMax = profile?.tuy_chon?.snoozeMax ?? 3;
  const snoozeLeft = dose ? Math.max(0, snoozeMax - (dose.so_lan_hoan || 0)) : 0;

  function goBack() {
    router.dismissTo((returnToParam as any) || '/(tabs)');
  }

  const load = useCallback(async () => {
    if (!doseId) return;
    try {
      setError('');
      const data = await getDose(doseId);
      setDose(data);
    } catch (e: any) {
      setError(e?.message || 'Không tìm thấy lần uống');
    } finally {
      setLoading(false);
    }
  }, [doseId]);

  useEffect(() => {
    handledAction.current = false;
  }, [doseId]);

  useEffect(() => {
    load();
  }, [load]);

  function snoozeMessage(fresh: Dose): string {
    return fresh.hoan_den
      ? `Đã hẹn nhắc lại lúc ${formatDateTime(fresh.hoan_den, viewTimezone)}`
      : 'Đã hẹn nhắc lại sau ít phút';
  }

  async function run(actionFn: () => Promise<Dose>, message: string | ((r: Dose) => string)) {
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      const result = await actionFn();
      setSuccess(typeof message === 'function' ? message(result) : message);
      await load();
    } catch (e: any) {
      setActionError(e?.message || 'Không gửi được — kiểm tra kết nối và thử lại');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!actionParam || !dose || !canAct || handledAction.current || isFinal(dose.trang_thai)) return;
    handledAction.current = true;
    if (actionParam === 'confirm') {
      void run(() => confirmDose(dose.id, newClientRequestId()), 'Đã xác nhận uống thuốc');
    } else if (actionParam === 'snooze') {
      void run(() => snoozeDose(dose.id), snoozeMessage);
    } else if (actionParam === 'cannot' || actionParam === 'cannot_take') {
      setReasonOpen(true);
    }
  }, [actionParam, dose, canAct]);

  if (loading) return <StateView state="loading" />;
  if (error || !dose) return <StateView state="error" message={error || 'Không tìm thấy lần uống'} onRetry={load} />;

  const statusLabel = `${DOSE_STATUS_ICON[dose.trang_thai] || ''} ${DOSE_STATUS_LABEL[dose.trang_thai] || dose.trang_thai}`.trim();

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Nhắc uống thuốc</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.doseHero}>
          <View style={styles.doseHeroTop}>
            <View style={styles.heroEyebrowRow}>
              <View style={styles.heroDot} />
              <Text style={styles.heroEyebrow}>CHI TIẾT LẦN UỐNG</Text>
            </View>
            <View style={styles.heroStatus}>
              <Text style={styles.heroStatusText}>{statusLabel}{dose.xac_nhan_tre ? " (muộn)" : ""}</Text>
            </View>
          </View>
          <View style={styles.heroMedicineRow}>
            <View style={styles.heroImageWrap}>
              {dose.anh_url ? (
                <Image source={{ uri: dose.anh_url }} style={styles.medImage} resizeMode="cover" />
              ) : (
                <MaterialCommunityIcons name="pill" size={38} color="#DDEFE5" />
              )}
            </View>
            <View style={styles.heroMedicineCopy}>
              <Text style={styles.medName}>{dose.ten_thuoc ?? "(thuốc đã xóa)"}</Text>
              <Text style={styles.heroDoseText}>{dose.lieu_luong || "Liều dùng theo lịch"}</Text>
              {dose.lieu_trinh?.nhan ? (
                <Text style={styles.courseBadge}>
                  {dose.lieu_trinh.nhan} · Đã dùng {dose.lieu_trinh.so_ngay_da_dung} ngày
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.timeHero}>
            <View style={styles.timeHeroIcon}>
              <Ionicons name="alarm-outline" size={22} color="#FFFFFF" />
            </View>
            <View style={styles.timeHeroCopy}>
              <Text style={styles.timeHeroLabel}>THỜI GIAN DỰ KIẾN</Text>
              <Text style={styles.timeHeroValue}>{formatDateTime(dose.thoi_gian_du_kien, viewTimezone)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.detailPanel}>
          <View style={styles.panelHeading}>
            <View style={styles.panelHeadingIcon}>
              <Ionicons name="document-text-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.panelHeadingCopy}>
              <Text style={styles.panelTitle}>Thông tin liều thuốc</Text>
              <Text style={styles.panelSubtitle}>Hướng dẫn và trạng thái ghi nhận</Text>
            </View>
          </View>
          {dose.huong_dan ? (
            <View style={styles.instructionBox}>
              <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
              <Text style={styles.instructionText}>{dose.huong_dan}</Text>
            </View>
          ) : null}
          {dose.thoi_gian_xac_nhan ? (
            <View style={styles.detailRow}>
              <View style={styles.detailRowIcon}>
                <Ionicons name="checkmark-circle-outline" size={20} color={colors.success} />
              </View>
              <View style={styles.detailRowCopy}>
                <Text style={styles.detailLabel}>Thời gian xác nhận</Text>
                <Text style={styles.detailValue}>{formatDateTime(dose.thoi_gian_xac_nhan, viewTimezone)}</Text>
              </View>
            </View>
          ) : null}
          {dose.hoan_den ? (
            <View style={styles.detailRow}>
              <View style={styles.detailRowIcon}>
                <Ionicons name="time-outline" size={20} color={colors.warning} />
              </View>
              <View style={styles.detailRowCopy}>
                <Text style={styles.detailLabel}>Thời gian nhắc lại</Text>
                <Text style={styles.detailValue}>{formatDateTime(dose.hoan_den, viewTimezone)}</Text>
              </View>
            </View>
          ) : null}
          {dose.ly_do_khong_uong ? (
            <View style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>Lý do không thể uống</Text>
              <Text style={styles.reasonText}>{dose.ly_do_khong_uong}</Text>
            </View>
          ) : null}
        </View>

        {success ? (
          <Card style={styles.successCard}>
            <Text style={styles.successText}>{success}</Text>
          </Card>
        ) : null}
        {actionError && !reasonOpen ? (
          <Card style={styles.errorCard}>
            <Text style={styles.errorText}>{actionError}</Text>
          </Card>
        ) : null}

        {!canAct ? (
          <Card style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>👀 Chỉ xem</Text>
            <Text style={styles.muted}>Bạn đang xem lần uống này với tư cách người thân. Việc xác nhận phải do chủ hồ sơ thực hiện.</Text>
          </Card>
        ) : final ? (
          <Card style={styles.noticeCard}>
            <Text style={styles.muted}>Lần uống này đã kết thúc nên không thể thay đổi.</Text>
          </Card>
        ) : (
          <View style={styles.actions}>
            <Text style={styles.actionsTitle}>Thao tác xác nhận</Text>
            <Text style={styles.actionsHint}>Chọn đúng tình trạng thực tế của lần uống này.</Text>
            <Button block loading={busy && !reasonOpen} disabled={busy} onPress={() => void run(() => confirmDose(dose.id, newClientRequestId()), "Đã xác nhận uống thuốc")}>
              <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>Đã uống thuốc</Text>
            </Button>
            <Button
              block
              variant="secondary"
              disabled={busy || snoozeLeft <= 0}
              onPress={() => void run(() => snoozeDose(dose.id), snoozeMessage)}
              style={styles.actionBtn}
            >
              {snoozeLeft > 0 ? "Nhắc lại sau (" + snoozeLeft + " lần còn lại)" : "Nhắc lại sau"}
            </Button>
            {snoozeLeft <= 0 ? <Text style={styles.mutedSmall}>Đã nhắc lại tối đa {snoozeMax} lần cho lần uống này.</Text> : null}
            <Button
              block
              variant="danger"
              disabled={busy}
              onPress={() => { setActionError(null); setReasonOpen(true); }}
              style={styles.actionBtn}
            >
              Không thể uống
            </Button>
          </View>
        )}

        <Button variant="ghost" block style={{ marginTop: spacing.md }} onPress={goBack}>
          ← Quay lại
        </Button>
      </ScrollView>

      <ReasonDialog
        title="Không thể uống"
        visible={reasonOpen}
        loading={busy}
        error={actionError}
        onCancel={() => setReasonOpen(false)}
        onConfirm={(reason) => {
          setReasonOpen(false);
          void run(() => cannotTakeDose(dose.id, reason), 'Đã ghi nhận: không thể uống');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 700, alignSelf: "center", padding: 18, paddingBottom: 42 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 17 },
  backBtn: { width: 43, height: 43, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 22, fontWeight: "900" },
  doseHero: { backgroundColor: colors.primaryDark, borderRadius: 24, padding: 20, marginBottom: 16 },
  doseHeroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  heroEyebrowRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  heroDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#B7DCC8" },
  heroEyebrow: { color: "#D8E9DF", fontSize: 12, fontWeight: "900", letterSpacing: 1.2 },
  heroStatus: { backgroundColor: "rgba(255,255,255,0.14)", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  heroStatusText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  heroMedicineRow: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 20 },
  heroImageWrap: { width: 78, height: 78, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  medImage: { width: "100%", height: "100%" },
  heroMedicineCopy: { flex: 1 },
  medName: { color: "#FFFFFF", fontSize: 26, lineHeight: 34, fontWeight: "900" },
  heroDoseText: { color: "#E6F1EA", fontSize: 16, lineHeight: 22, fontWeight: "700", marginTop: 6 },
  courseBadge: {
    alignSelf: "flex-start",
    color: "#FFFFFF",
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 3,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 8,
  },
  timeHero: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 20, padding: 15, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.11)" },
  timeHeroIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.13)", alignItems: "center", justifyContent: "center" },
  timeHeroCopy: { flex: 1 },
  timeHeroLabel: { color: "#D3E7DB", fontSize: 11, letterSpacing: 1.1, fontWeight: "900" },
  timeHeroValue: { color: "#FFFFFF", fontSize: 17, lineHeight: 24, fontWeight: "800", marginTop: 4 },
  detailPanel: { backgroundColor: colors.surface, borderRadius: 22, borderWidth: 1, borderColor: colors.border, padding: 18, marginBottom: 16 },
  panelHeading: { flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 14, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  panelHeadingIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  panelHeadingCopy: { flex: 1 },
  panelTitle: { color: colors.text, fontSize: 20, fontWeight: "900" },
  panelSubtitle: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 3 },
  instructionBox: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: colors.primarySoft, borderRadius: 14, padding: 14, marginBottom: 12 },
  instructionText: { flex: 1, color: colors.primaryDark, fontSize: 15, lineHeight: 22, fontWeight: "600" },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  detailRowIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" },
  detailRowCopy: { flex: 1 },
  detailLabel: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  detailValue: { color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: "800", marginTop: 3 },
  reasonBox: { backgroundColor: colors.dangerSoft, borderRadius: 14, padding: 14, marginTop: 10 },
  reasonLabel: { color: colors.danger, fontSize: 14, fontWeight: "900" },
  reasonText: { color: colors.text, fontSize: 15, lineHeight: 22, marginTop: 5 },
  muted: { ...typography.bodySm, color: colors.muted, marginTop: 4 },
  mutedSmall: { ...typography.caption, color: colors.muted, marginTop: 4 },
  successCard: { marginBottom: spacing.md, backgroundColor: colors.successSoft, borderColor: "#C9E4D2" },
  successText: { ...typography.body, color: colors.success, fontWeight: "800" },
  errorCard: { marginBottom: spacing.md, backgroundColor: colors.dangerSoft, borderColor: "#F0CECE" },
  errorText: { ...typography.body, color: "#8F3838" },
  noticeCard: { marginBottom: spacing.md },
  noticeTitle: { ...typography.body, fontWeight: "900", color: colors.text, marginBottom: 4 },
  actions: { gap: 0, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 16 },
  actionsTitle: { color: colors.text, fontSize: 18, fontWeight: "900" },
  actionsHint: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 14 },
  actionButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" },
  actionBtn: { marginTop: spacing.sm },
});
