import { useCallback, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  Pressable,
  Image,
  Platform,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import { Button, Text } from "../../components";
import { colors, radius } from "../../theme";
import { useAuth } from "../../hooks/useXacThuc";
import {
  answerHealthLog,
  confirmDose,
  getHealthLogs,
  getTodayDoses,
  newClientRequestId,
} from "../../services/diem_cuoi";
import {
  enablePushNotifications,
  getCurrentPushToken,
} from "../../services/thong_bao";
import type { DoseWithMedication, HealthAnswer, HealthLogItem, TodayDoses } from "../../types";
import { WELLNESS_ANSWER_OPTIONS } from "../../utils/suc_khoe";
import {
  BUOI_ICON,
  BUOI_LABEL,
  BUOIS,
  buoiOfIso,
  formatTime,
} from "../../utils/ngay_gio";
import { nextActionable } from "../../utils/trang_thai_lieu";
import { scheduleLocalWellnessCheck } from "../../services/nhac_cuc_bo";

type Period = (typeof BUOIS)[number];
type IconName = keyof typeof Ionicons.glyphMap;

// doseLabel: đổi mã trạng thái liều sang nhãn tiếng Việt cho thẻ trạng thái.
function doseLabel(status: string) {
  switch (status) {
    case "confirmed": return "Đã uống";
    case "pending":
    case "snoozed":
    case "overdue": return "Chưa uống";
    case "missed": return "Bỏ lỡ";
    case "cannot_take": return "Không thể uống";
    default: return status;
  }
}

// statusPalette: chọn màu nền/chữ cho nhãn trạng thái (đã uống, bỏ lỡ, quá giờ, chưa uống).
function statusPalette(status: string) {
  if (status === "confirmed") {
    return { backgroundColor: colors.successSoft, color: colors.success };
  }
  if (status === "missed" || status === "cannot_take") {
    return { backgroundColor: colors.dangerSoft, color: colors.danger };
  }
  if (status === "overdue") {
    return { backgroundColor: colors.warningSoft, color: colors.warning };
  }
  return { backgroundColor: colors.surface2, color: colors.muted };
}


// MetricCard: ô thống kê số liệu hôm nay (đã uống / còn lại / tổng liều) theo tông màu.
function MetricCard({
  icon,
  value,
  label,
  tone,
}: {
  icon: IconName;
  value: number;
  label: string;
  tone: "green" | "mint" | "amber";
}) {
  const palette = {
    green: { bg: "#E8F3EC", icon: colors.success, value: colors.primaryDark },
    mint: { bg: "#E6F2ED", icon: "#60977F", value: "#477C69" },
    amber: { bg: "#FBF3E6", icon: "#A47A3E", value: "#876536" },
  }[tone];

  return (
    <View style={styles.metricCard}>
      <View style={[styles.metricIcon, { backgroundColor: palette.bg }]}>
        <Ionicons name={icon} size={22} color={palette.icon} />
      </View>
      <Text style={[styles.metricValue, { color: palette.value }]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

// QuickLink: lối tắt điều hướng tới lịch, thuốc, người thân, nhật ký sức khỏe (trigger: bấm, kết quả: router.push).
function QuickLink({
  icon,
  iconFamily = "ionicons",
  title,
  description,
  onPress,
}: {
  icon: any;
  iconFamily?: "ionicons" | "material";
  title: string;
  description: string;
  onPress: () => void;
}) {
  const IconComp = iconFamily === "material" ? MaterialCommunityIcons : Ionicons;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.quickLink, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={styles.quickIcon}>
        <IconComp name={icon} size={24} color={colors.primary} />
      </View>
      <View style={styles.quickCopy}>
        <Text style={styles.quickTitle}>{title}</Text>
        <Text style={styles.quickDescription}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

// DoseRow: một dòng liều thuốc, hiện giờ theo múi giờ người dùng và trạng thái; bấm mở chi tiết liều.
function DoseRow({
  dose,
  timezone,
  onPress,
}: {
  dose: DoseWithMedication;
  timezone: string;
  onPress: () => void;
}) {
  const palette = statusPalette(dose.trang_thai);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.doseRow, pressed && styles.pressed]}
    >
      <View style={styles.doseTimeBox}>
        <Text style={styles.doseTime}>
          {formatTime(dose.thoi_gian_du_kien, timezone)}
        </Text>
      </View>
      <View style={styles.doseIcon}>
        {dose.anh_url ? (
          <Image source={{ uri: dose.anh_url }} style={styles.doseImage} />
        ) : (
          <MaterialCommunityIcons name="pill" size={22} color={colors.primary} />
        )}
      </View>
      <View style={styles.doseCopy}>
        <Text style={styles.doseName} numberOfLines={1}>
          {dose.ten_thuoc || "Thuốc"}
        </Text>
        <Text style={styles.doseMeta}>{dose.lieu_luong || "1 liều"}</Text>
      </View>
      <View style={[styles.statusPill, { backgroundColor: palette.backgroundColor }]}>
        <Text style={[styles.statusText, { color: palette.color }]}>
          {doseLabel(dose.trang_thai)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

// Component/H?m HomeScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function HomeScreen() {
  const { profile, timezone } = useAuth();
  const { width } = useWindowDimensions();

  const isWeb = Platform.OS === "web";
  const isWide = width >= 980;

  const [data, setData] = useState<TodayDoses | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [acting, setActing] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushHint, setPushHint] = useState<string | null>(null);
  // Hỏi thăm sức khỏe đang chờ trả lời: hiện thẻ chọn tình trạng ngay trong app khi có push hỏi thăm.
  const [pendingWellness, setPendingWellness] = useState<HealthLogItem | null>(null);
  const [wellnessBusy, setWellnessBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [result, logsResult] = await Promise.all([
        getTodayDoses(),
        getHealthLogs({ page: 1, pageSize: 5 }).catch(() => null),
      ]);
      setData(result);
      // Lấy lần hỏi thăm gần nhất chưa trả lời để hiển thị thẻ chọn tình trạng trên trang chủ.
      const pending = logsResult?.items?.find((x) => !x.cau_tra_loi) || null;
      setPendingWellness(pending);
    } catch {
      setData(null);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const refreshPushState = useCallback(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const NotificationApi = (globalThis as any).Notification;
    const permission = NotificationApi?.permission ?? "default";
    setPushEnabled(!!getCurrentPushToken() && permission === "granted");
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      refreshPushState();
    }, [load, refreshPushState]),
  );

  async function handleEnablePush() {
    try {
      setPushBusy(true);
      const result = await enablePushNotifications({ requestPermission: true });
      if (result.token) {
        setPushEnabled(true);
        setPushHint(null);
        Alert.alert("Đã bật thông báo", "Bạn sẽ nhận nhắc uống thuốc trên thiết bị này.");
      } else {
        const message = result.message || "Chưa bật được thông báo.";
        setPushHint(message);
        Alert.alert("Chưa bật được thông báo", message);
      }
    } catch (error: any) {
      Alert.alert("Lỗi", error?.message || "Không thể bật thông báo");
    } finally {
      setPushBusy(false);
    }
  }

  const doses: DoseWithMedication[] = data?.doses || [];
  const next = nextActionable(doses);
  const stats = data?.stats || { confirmed: 0, remaining: 0, total: 0 };
  const taken = stats.confirmed;
  const remaining = stats.remaining;
  const total = stats.total;
  const percent = total === 0 ? 0 : Math.min(100, Math.round((taken / total) * 100));

  // Tiến độ liệu trình trả về từ GET /doses/today — hiển thị ngay trên trang chủ
  const progressList = data?.lieu_trinh || [];
  const overallCourseLabel = progressList.length > 0
    ? `Bắt đầu từ ${progressList.reduce((min, p) => (p.ngay_bat_dau < min ? p.ngay_bat_dau : min), progressList[0].ngay_bat_dau)} · Đang theo dõi ${progressList.length} thuốc`
    : "";

  const displayName = profile?.ho_ten?.trim() || "bạn";
  const initial = displayName.charAt(0).toUpperCase();
  const dateLabel = new Date().toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const groups: Record<Period, DoseWithMedication[]> = {
    sang: [],
    trua: [],
    chieu: [],
    toi: [],
  };
  for (const dose of doses) {
    groups[buoiOfIso(dose.thoi_gian_du_kien, timezone)].push(dose);
  }

  async function handleConfirm(dose?: DoseWithMedication | null) {
    const target = dose ?? next;
    if (!target) return;
    try {
      setActing(true);
      await confirmDose(target.id, newClientRequestId());
      // Nhắc kiểm tra sức khỏe sau 10 phút (local trên Expo Go / backend push trên bản build thật).
      void scheduleLocalWellnessCheck(target).catch(() => {});
      await load();
      Alert.alert("Đã ghi nhận", "Lần uống thuốc đã được xác nhận thành công.");
    } catch (error: any) {
      Alert.alert("Không thể xác nhận", error?.message || "Vui lòng thử lại.");
    } finally {
      setActing(false);
    }
  }

  // Trả lời nhanh hỏi thăm sức khỏe ngay trên trang chủ rồi ẩn thẻ.
  async function handleAnswerWellness(answer: HealthAnswer) {
    if (!pendingWellness || wellnessBusy) return;
    try {
      setWellnessBusy(true);
      await answerHealthLog(pendingWellness.id, { cau_tra_loi: answer });
      setPendingWellness(null);
      Alert.alert("Đã ghi nhận", `Tình trạng sức khỏe: ${WELLNESS_ANSWER_OPTIONS.find((o) => o.value === answer)?.label ?? answer}`);
    } catch (e: any) {
      Alert.alert("Không thể lưu", e?.message || "Vui lòng thử lại.");
    } finally {
      setWellnessBusy(false);
    }
  }

  function openDose(id: string) {
    router.push(("/lan_uong/" + id + "?returnTo=" + encodeURIComponent("/(tabs)")) as any);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, isWide && styles.scrollWide]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); void load(); }}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.greeting}>
          <View style={styles.greetingCopy}>
            <Text style={styles.dateLabel}>{dateLabel}</Text>
            <Text style={styles.greetingTitle}>Xin chào, {displayName}</Text>
            <Text style={styles.greetingSubtitle}>
              Hãy cùng chăm sóc sức khỏe thật tốt hôm nay nhé.
            </Text>
          </View>
          <View style={styles.greetingActions}>
            <Pressable
              onPress={() => router.push("/(tabs)/thong_bao")}
              style={styles.notificationButton}
              accessibilityRole="button"
              accessibilityLabel="Mở thông báo"
            >
              <Ionicons name="notifications-outline" size={26} color={colors.text} />
            </Pressable>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
          </View>
        </View>

        <View style={styles.heroCard}>
          <View style={styles.heroOrbOne} />
          <View style={styles.heroOrbTwo} />
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroEyebrow}>TỔNG QUAN HÔM NAY</Text>
              <Text style={styles.heroTitle}>Tiến độ uống thuốc</Text>
            </View>
            <View style={styles.todayBadge}>
              <Ionicons name="calendar-outline" size={18} color="#E5F2EA" />
              <Text style={styles.todayBadgeText}>Hôm nay</Text>
            </View>
          </View>
          <View style={styles.heroProgressRow}>
            <View style={styles.heroProgressCopy}>
              <Text style={styles.heroPercent}>{percent}%</Text>
              <Text style={styles.heroHint}>
                {total === 0 ? "Chưa có lịch uống thuốc" : "Đã hoàn thành " + taken + " trên " + total + " liều"}
              </Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: percent + "%" }]} />
              </View>
            </View>
            <View style={styles.progressCircle}>
              <Text style={styles.progressCircleValue}>{taken}</Text>
              <Text style={styles.progressCircleLabel}>Đã uống</Text>
            </View>
          </View>
        </View>

        {/* Hỏi thăm sức khỏe: hiện ngay trong app khi có câu hỏi sau khi uống thuốc đang chờ trả lời */}
        {pendingWellness ? (
          <View style={styles.wellnessCard}>
            <View style={styles.wellnessHeader}>
              <View style={styles.wellnessIcon}>
                <Ionicons name="heart" size={20} color={colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.wellnessTitle}>Hỏi thăm sức khỏe</Text>
                <Text style={styles.wellnessSubtitle}>
                  {pendingWellness.ten_thuoc
                    ? `Sau khi uống ${pendingWellness.ten_thuoc} · ${formatTime(pendingWellness.thoi_gian_xac_nhan || pendingWellness.thoi_gian_hoi, timezone)}`
                    : formatTime(pendingWellness.thoi_gian_hoi, timezone)}
                </Text>
              </View>
            </View>
            <Text style={styles.wellnessQuestion}>{pendingWellness.cau_hoi}</Text>
            <Text style={styles.wellnessHint}>Chọn tình trạng của bạn:</Text>
            <View style={styles.wellnessOptions}>
              {WELLNESS_ANSWER_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.value}
                  disabled={wellnessBusy}
                  onPress={() => void handleAnswerWellness(opt.value)}
                  style={({ pressed }) => [
                    styles.wellnessOption,
                    { backgroundColor: opt.bg, borderColor: opt.color },
                    pressed && { opacity: 0.75 },
                    wellnessBusy && { opacity: 0.6 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={opt.label}
                >
                  <Text style={[styles.wellnessOptionText, { color: opt.color }]}>{opt.label}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => router.push("/nhat_ky_suc_khoe" as any)} style={styles.wellnessLink}>
              <Text style={styles.wellnessLinkText}>Xem nhật ký sức khỏe</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primary} />
            </Pressable>
          </View>
        ) : null}

        {/* Tiến độ liệu trình: xem nhanh đang dùng thuốc ngày thứ mấy / đã dùng bao lâu mà không cần vào lịch sử */}
        {progressList.length > 0 ? (
          <View style={styles.courseCard}>
            <View style={styles.courseHeader}>
              <View style={styles.courseIcon}>
                <Ionicons name="medkit-outline" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.courseTitle}>Tiến độ liệu trình</Text>
                <Text style={styles.courseSubtitle}>
                  {overallCourseLabel}
                </Text>
              </View>
            </View>
            {progressList.slice(0, 4).map((item) => (
              <View key={item.thuoc_id} style={styles.courseRow}>
                <Text style={styles.courseMedName} numberOfLines={1}>{item.ten_thuoc}</Text>
                <Text style={styles.courseBadge}>{item.nhan}</Text>
                <Text style={styles.courseDays}>
                  Đã dùng {item.so_ngay_da_dung} ngày{item.con_lai_ngay !== null ? ` · Còn ${item.con_lai_ngay} ngày` : ""}
                </Text>
              </View>
            ))}
            {progressList.length > 4 ? (
              <Text style={styles.courseMore}>…và {progressList.length - 4} thuốc khác</Text>
            ) : null}
          </View>
        ) : null}

        {isWeb && !pushEnabled ? (
          <View style={styles.pushCard}>
            <View style={styles.pushIcon}>
              <Ionicons name="notifications-outline" size={26} color={colors.primary} />
            </View>
            <View style={styles.pushCopy}>
              <Text style={styles.pushTitle}>Bật thông báo nhắc thuốc</Text>
              <Text style={styles.pushDescription}>
                {pushHint || "Cho phép thông báo để nhận lời nhắc khi đến giờ uống thuốc."}
              </Text>
              <Button
                size="md"
                onPress={handleEnablePush}
                loading={pushBusy}
                disabled={pushBusy}
                style={styles.pushButton}
              >
                Bật thông báo
              </Button>
            </View>
          </View>
        ) : null}

        <View style={[styles.columns, isWide && styles.columnsWide]}>
          <View style={[styles.mainColumn, isWide && styles.mainColumnWide]}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeaderCopy}>
                <Text style={styles.eyebrow}>NHẮC NHỞ QUAN TRỌNG</Text>
                <Text style={styles.sectionTitle}>Lần uống tiếp theo</Text>
                <Text style={styles.sectionSubtitle}>
                  Thông tin liều thuốc bạn cần chú ý.
                </Text>
              </View>
            </View>

            {next ? (
              <View style={styles.nextDoseCard}>
                <View style={styles.nextDoseTop}>
                  <View style={styles.nextDoseLabel}>
                    <View style={styles.liveDot} />
                    <Text style={styles.nextDoseLabelText}>CẦN UỐNG THEO LỊCH</Text>
                  </View>
                  <Text style={styles.nextDoseTime}>
                    {formatTime(next.thoi_gian_du_kien, timezone)}
                  </Text>
                </View>
                <View style={styles.nextMedicineRow}>
                  <View style={styles.medicineImageWrap}>
                    {next.anh_url ? (
                      <Image source={{ uri: next.anh_url }} style={styles.medicineImage} resizeMode="cover" />
                    ) : (
                      <MaterialCommunityIcons name="pill" size={38} color={colors.primary} />
                    )}
                  </View>
                  <View style={styles.medicineCopy}>
                    <Text style={styles.medicineName}>{next.ten_thuoc || "Thuốc"}</Text>
                    <Text style={styles.medicineDose}>{next.lieu_luong || "1 liều"}</Text>
                    {next.lieu_trinh?.nhan ? (
                      <Text style={styles.courseBadgeInline}>{next.lieu_trinh.nhan}</Text>
                    ) : null}
                    {next.huong_dan ? (
                      <Text style={styles.medicineInstruction}>{next.huong_dan}</Text>
                    ) : null}
                  </View>
                </View>
                <View style={styles.cardDivider} />
                <Button
                  onPress={() => handleConfirm()}
                  loading={acting}
                  disabled={acting}
                  block
                  style={styles.confirmButton}
                >
                  <Ionicons name="checkmark-circle-outline" size={24} color="#FFFFFF" />
                  <Text style={styles.confirmButtonText}>Đã uống thuốc</Text>
                </Button>
                <Pressable onPress={() => openDose(next.id)} style={styles.moreButton}>
                  <Text style={styles.moreButtonText}>Xem chi tiết / Nhắc lại sau</Text>
                  <Ionicons name="chevron-forward" size={20} color={colors.primary} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.completeCard}>
                <View style={styles.completeIcon}>
                  <Ionicons
                    name={total === 0 ? "calendar-outline" : "checkmark-done-outline"}
                    size={34}
                    color={colors.success}
                  />
                </View>
                <Text style={styles.completeTitle}>
                  {total === 0 ? "Chưa có lịch uống thuốc" : "Bạn đã hoàn thành lịch hôm nay"}
                </Text>
                <Text style={styles.completeDescription}>
                  {total === 0
                    ? "Các lịch uống thuốc được thiết lập sẽ hiển thị tại đây."
                    : "Rất tốt! Hãy tiếp tục duy trì thói quen chăm sóc sức khỏe."}
                </Text>
                <Button
                  variant="secondary"
                  size="md"
                  onPress={() => router.push("/(tabs)/lich_uong")}
                >
                  Xem lịch uống thuốc
                </Button>
              </View>
            )}

            <View style={styles.scheduleSection}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionHeaderCopy}>
                  <Text style={styles.eyebrow}>LỊCH TRÌNH</Text>
                  <Text style={styles.sectionTitle}>Lịch uống hôm nay</Text>
                  <Text style={styles.sectionSubtitle}>
                    Theo dõi các liều thuốc trong ngày.
                  </Text>
                </View>
                <Pressable
                  onPress={() => router.push("/(tabs)/lich_uong")}
                  style={styles.textAction}
                >
                  <Text style={styles.textActionLabel}>Xem lịch</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                </Pressable>
              </View>

              {BUOIS.map((period) => {
                const periodDoses = groups[period];
                return (
                  <View key={period} style={styles.periodCard}>
                    <View style={styles.periodHeader}>
                      <View style={styles.periodIcon}>
                        <Text style={styles.periodEmoji}>{BUOI_ICON[period]}</Text>
                      </View>
                      <View style={styles.periodHeadingCopy}>
                        <Text style={styles.periodTitle}>{BUOI_LABEL[period]}</Text>
                        <Text style={styles.periodSubtitle}>
                          {periodDoses.length === 0 ? "Không có liều thuốc" : periodDoses.length + " lần uống"}
                        </Text>
                      </View>
                      <View style={styles.periodCount}>
                        <Text style={styles.periodCountText}>{periodDoses.length}</Text>
                      </View>
                    </View>

                    {periodDoses.length === 0 ? (
                      <View style={styles.periodEmpty}>
                        <Ionicons name="leaf-outline" size={20} color={colors.muted} />
                        <Text style={styles.periodEmptyText}>Chưa có lịch trong buổi này</Text>
                      </View>
                    ) : (
                      <View style={styles.doseList}>
                        {periodDoses.map((dose) => (
                          <DoseRow
                            key={dose.id}
                            dose={dose}
                            timezone={timezone}
                            onPress={() => openDose(dose.id)}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>

          <View style={[styles.sideColumn, isWide && styles.sideColumnWide]}>
            <View style={styles.statsPanel}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionHeaderCopy}>
                  <Text style={styles.eyebrow}>THỐNG KÊ</Text>
                  <Text style={styles.sectionTitle}>Tình hình hôm nay</Text>
                  <Text style={styles.sectionSubtitle}>Tổng hợp các lần uống thuốc.</Text>
                </View>
              </View>
              <View style={styles.metricsGrid}>
                <MetricCard
                  icon="checkmark-circle-outline"
                  value={taken}
                  label="Đã uống"
                  tone="green"
                />
                <MetricCard
                  icon="time-outline"
                  value={remaining}
                  label="Còn lại"
                  tone="mint"
                />
                <MetricCard
                  icon="medical-outline"
                  value={total}
                  label="Tổng liều"
                  tone="amber"
                />
              </View>
              <View style={styles.statsFootnote}>
                <Ionicons name="information-circle-outline" size={20} color={colors.muted} />
                <Text style={styles.statsFootnoteText}>
                  Số liệu được cập nhật khi xác nhận uống thuốc.
                </Text>
              </View>
            </View>

            <View style={styles.quickPanel}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionHeaderCopy}>
                  <Text style={styles.eyebrow}>TRUY CẬP NHANH</Text>
                  <Text style={styles.sectionTitle}>Tiện ích</Text>
                </View>
              </View>
              <QuickLink
                icon="calendar-outline"
                title="Lịch uống thuốc"
                description="Xem theo ngày và tháng"
                onPress={() => router.push("/(tabs)/lich_uong")}
              />
              <QuickLink
                icon="pill"
                iconFamily="material"
                title="Danh sách thuốc"
                description="Thông tin và lịch sử thuốc"
                onPress={() => router.push("/(tabs)/thuoc")}
              />
              <QuickLink
                icon="people-outline"
                title="Người thân"
                description="Kết nối và theo dõi"
                onPress={() => router.push("/nguoi_than" as any)}
              />
              <QuickLink
                icon="heart-outline"
                title="Nhật ký sức khỏe"
                description="Theo dõi tình trạng sức khỏe"
                onPress={() => router.push("/nhat_ky_suc_khoe")}
              />
            </View>

            <View style={styles.careNote}>
              <View style={styles.careNoteIcon}>
                <Ionicons name="heart" size={22} color={colors.primary} />
              </View>
              <Text style={styles.careNoteTitle}>Một lời nhắc nhỏ</Text>
              <Text style={styles.careNoteText}>
                Hãy uống thuốc đúng liều, đúng thời gian theo hướng dẫn của nhân viên y tế.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 42,
  },
  scrollWide: {
    maxWidth: 1440,
    paddingHorizontal: 32,
    paddingTop: 24,
  },

  notificationButton: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },

  greeting: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 23,
  },
  greetingCopy: { flex: 1 },
  greetingActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dateLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "600",
    textTransform: "capitalize",
    marginBottom: 5,
  },
  greetingTitle: {
    color: colors.text,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: "900",
    letterSpacing: -0.7,
  },
  greetingSubtitle: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 5,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: "#CFE2D6",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.primaryDark, fontSize: 24, fontWeight: "900" },

  heroCard: {
    backgroundColor: colors.primaryDark,
    borderRadius: 26,
    overflow: "hidden",
    marginBottom: 24,
  },
  heroOrbOne: {
    position: "absolute",
    width: 230,
    height: 230,
    borderRadius: 115,
    right: -90,
    top: -130,
    backgroundColor: "rgba(255,255,255,0.055)",
  },
  heroOrbTwo: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    right: 90,
    bottom: -120,
    backgroundColor: "rgba(255,255,255,0.045)",
  },
  heroTop: {
    paddingHorizontal: 23,
    paddingTop: 23,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  heroEyebrow: {
    color: "#C6DFD1",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginBottom: 7,
  },
  heroTitle: { color: "#FFFFFF", fontSize: 23, fontWeight: "800" },
  todayBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  todayBadgeText: { color: "#E5F2EA", fontSize: 13, fontWeight: "700" },
  heroProgressRow: {
    padding: 23,
    paddingTop: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 22,
  },
  heroProgressCopy: { flex: 1 },
  heroPercent: {
    color: "#FFFFFF",
    fontSize: 48,
    lineHeight: 56,
    fontWeight: "900",
    letterSpacing: -1.5,
  },
  heroHint: {
    color: "#D6E9DE",
    fontSize: 16,
    lineHeight: 26,
    marginTop: 3,
    marginBottom: 15,
  },
  progressTrack: {
    height: 10,
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: radius.full,
    backgroundColor: "#B5DCC7",
  },
  progressCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  progressCircleValue: { color: "#FFFFFF", fontSize: 28, fontWeight: "900" },
  progressCircleLabel: { color: "#D6E9DE", fontSize: 12, fontWeight: "600" },

  pushCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 13,
    padding: 17,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 24,
  },
  pushIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  pushCopy: { flex: 1 },
  pushTitle: { color: colors.text, fontSize: 18, fontWeight: "800" },
  pushDescription: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 28,
    marginTop: 4,
  },
  pushButton: { alignSelf: "flex-start", marginTop: 12 },

  columns: { gap: 28 },
  columnsWide: { flexDirection: "row", alignItems: "flex-start", gap: 26 },
  mainColumn: { width: "100%" },
  mainColumnWide: { flex: 1.35, minWidth: 0 },
  sideColumn: { width: "100%", gap: 20 },
  sideColumnWide: { flex: 0.9, minWidth: 310 },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 14,
  },
  sectionHeaderCopy: { flex: 1 },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    letterSpacing: 1.2,
    fontWeight: "900",
    marginBottom: 5,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 23,
    lineHeight: 30,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  sectionSubtitle: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 26,
    marginTop: 4,
  },
  textAction: { flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: 7 },
  textActionLabel: { color: colors.primary, fontSize: 15, fontWeight: "800" },

  nextDoseCard: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 19,
    marginBottom: 27,
  },
  nextDoseTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  nextDoseLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.warningSoft,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.warning },
  nextDoseLabelText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.55,
  },
  nextDoseTime: { color: colors.primaryDark, fontSize: 24, fontWeight: "900" },
  nextMedicineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
    marginTop: 21,
    marginBottom: 20,
  },
  medicineImageWrap: {
    width: 80,
    height: 80,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  medicineImage: { width: "100%", height: "100%" },
  medicineCopy: { flex: 1 },
  medicineName: { color: colors.text, fontSize: 22, lineHeight: 30, fontWeight: "900" },
  medicineDose: { color: colors.primary, fontSize: 17, fontWeight: "700", marginTop: 4 },
  medicineInstruction: { color: colors.muted, fontSize: 15, lineHeight: 24, marginTop: 5 },
  cardDivider: { height: 1, backgroundColor: colors.border, marginBottom: 16 },
  confirmButton: {
    backgroundColor: colors.primary,
    borderRadius: 15,
    gap: 8,
  },
  confirmButtonText: { color: "#FFFFFF", fontSize: 19, fontWeight: "800" },
  moreButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 7,
  },
  moreButtonText: { color: colors.primary, fontSize: 16, fontWeight: "700" },
  completeCard: {
    alignItems: "center",
    padding: 22,
    marginBottom: 27,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: "#C9E4D2",
    borderRadius: 22,
  },
  completeIcon: {
    width: 61,
    height: 61,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  completeTitle: { color: colors.text, fontSize: 20, fontWeight: "900", textAlign: "center" },
  completeDescription: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 28,
    textAlign: "center",
    marginTop: 7,
    marginBottom: 15,
  },

  scheduleSection: { marginTop: 1 },
  periodCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 15,
    paddingTop: 15,
    paddingBottom: 12,
    marginBottom: 12,
  },
  periodHeader: { flexDirection: "row", alignItems: "center", gap: 11, marginBottom: 12 },
  periodIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  periodEmoji: { fontSize: 22 },
  periodHeadingCopy: { flex: 1 },
  periodTitle: { color: colors.text, fontSize: 18, fontWeight: "900" },
  periodSubtitle: { color: colors.muted, fontSize: 13, marginTop: 3 },
  periodCount: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  periodCountText: { color: colors.primaryDark, fontSize: 15, fontWeight: "900" },
  periodEmpty: {
    minHeight: 43,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  periodEmptyText: { color: colors.muted, fontSize: 15 },
  doseList: { borderTopWidth: 1, borderTopColor: colors.border },
  doseRow: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EDF2EE",
  },
  doseTimeBox: { minWidth: 50 },
  doseTime: { color: colors.primaryDark, fontSize: 16, fontWeight: "900" },
  doseIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  doseImage: { width: "100%", height: "100%" },
  doseCopy: { flex: 1, minWidth: 0 },
  doseName: { color: colors.text, fontSize: 16, fontWeight: "800" },
  doseMeta: { color: colors.muted, fontSize: 13, marginTop: 3 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.full },
  statusText: { fontSize: 12, fontWeight: "800" },
  pressed: { opacity: 0.72 },

  statsPanel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    padding: 17,
  },
  metricsGrid: { gap: 9 },
  metricCard: {
    minHeight: 100,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FAFCFA",
    borderWidth: 1,
    borderColor: "#E7EEE9",
    borderRadius: 16,
    padding: 12,
  },
  metricIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  metricValue: { minWidth: 38, fontSize: 30, fontWeight: "900" },
  metricLabel: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "800" },
  statsFootnote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  statsFootnoteText: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 24 },

  quickPanel: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 17,
  },
  quickLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#EDF2EE",
  },
  quickIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  quickCopy: { flex: 1 },
  quickTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  quickDescription: { color: colors.muted, fontSize: 13, marginTop: 3 },

  careNote: {
    backgroundColor: "#EAF3ED",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#D7E8DC",
    padding: 18,
  },
  careNoteIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 11,
  },
  careNoteTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: "900" },
  careNoteText: { color: colors.muted, fontSize: 15, lineHeight: 26, marginTop: 5 },

  wellnessCard: {
    backgroundColor: "#F3FBF7",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#CFE8D9",
    padding: 16,
    marginBottom: 16,
  },
  wellnessHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  wellnessIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.successSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  wellnessTitle: { color: colors.text, fontSize: 16, fontWeight: "900" },
  wellnessSubtitle: { color: colors.muted, fontSize: 12, marginTop: 2 },
  wellnessQuestion: { color: colors.text, fontSize: 14, lineHeight: 21, marginBottom: 10 },
  wellnessHint: { color: colors.muted, fontSize: 12, fontWeight: "700", marginBottom: 8 },
  wellnessOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  wellnessOption: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  wellnessOptionText: { fontSize: 13, fontWeight: "800" },
  wellnessLink: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 12, alignSelf: "flex-start" },
  wellnessLinkText: { color: colors.primary, fontSize: 13, fontWeight: "800" },

  courseCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 16,
  },
  courseHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  courseIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  courseTitle: { color: colors.text, fontSize: 16, fontWeight: "900" },
  courseSubtitle: { color: colors.muted, fontSize: 12, marginTop: 2 },
  courseRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  courseMedName: { color: colors.text, fontSize: 14, fontWeight: "800", flex: 1 },
  courseBadge: {
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 3,
    fontSize: 12,
    fontWeight: "800",
  },
  courseBadgeInline: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 4,
  },
  courseDays: { color: colors.muted, fontSize: 12, width: "100%" },
  courseMore: { color: colors.muted, fontSize: 12, marginTop: 6 },
});
