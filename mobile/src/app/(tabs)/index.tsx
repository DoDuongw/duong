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
import { Ionicons } from "@expo/vector-icons";

import { Button, Notice, Text } from "../../components";
import { colors, spacing, typography, radius } from "../../theme";
import { useAuth } from "../../hooks/useXacThuc";
import {
  confirmDose,
  getTodayDoses,
  newClientRequestId,
} from "../../services/diem_cuoi";
import {
  enablePushNotifications,
  getCurrentPushToken,
} from "../../services/thong_bao";
import type { DoseWithMedication, TodayDoses } from "../../types";
import {
  BUOI_ICON,
  BUOI_LABEL,
  BUOIS,
  buoiOfIso,
  formatTime,
} from "../../utils/ngay_gio";
import { nextActionable } from "../../utils/trang_thai_lieu";

type Period = (typeof BUOIS)[number];
type IconName = keyof typeof Ionicons.glyphMap;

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

function SectionHeader({
  eyebrow,
  title,
  subtitle,
  action,
  onAction,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionHeaderText}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action && onAction ? (
        <Pressable onPress={onAction} style={styles.textAction}>
          <Text style={styles.textActionLabel}>{action}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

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
        <Ionicons name={icon} size={19} color={palette.icon} />
      </View>
      <Text style={[styles.metricValue, { color: palette.value }]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function QuickLink({
  icon,
  title,
  description,
  onPress,
}: {
  icon: IconName;
  title: string;
  description: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.quickLink, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={styles.quickIcon}>
        <Ionicons name={icon} size={21} color={colors.primary} />
      </View>
      <View style={styles.quickCopy}>
        <Text style={styles.quickTitle}>{title}</Text>
        <Text style={styles.quickDescription}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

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
          <Ionicons name="medkit-outline" size={19} color={colors.primary} />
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
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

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

  const load = useCallback(async () => {
    try {
      const result = await getTodayDoses();
      setData(result);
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
      await load();
      Alert.alert("Đã ghi nhận", "Lần uống thuốc đã được xác nhận thành công.");
    } catch (error: any) {
      Alert.alert("Không thể xác nhận", error?.message || "Vui lòng thử lại.");
    } finally {
      setActing(false);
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
        <View style={styles.topBar}>
          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <Ionicons name="leaf-outline" size={22} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.brandName}>MedReminder</Text>
              <Text style={styles.brandCaption}>CHĂM SÓC SỨC KHỎE MỖI NGÀY</Text>
            </View>
          </View>
          <Pressable
            onPress={() => router.push("/(tabs)/thong_bao")}
            style={styles.notificationButton}
            accessibilityRole="button"
            accessibilityLabel="Mở thông báo"
          >
            <Ionicons name="notifications-outline" size={23} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.greeting}>
          <View style={styles.greetingCopy}>
            <Text style={styles.dateLabel}>{dateLabel}</Text>
            <Text style={styles.greetingTitle}>Xin chào, {displayName}</Text>
            <Text style={styles.greetingSubtitle}>
              Hãy cùng chăm sóc sức khỏe thật tốt hôm nay nhé.
            </Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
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
              <Ionicons name="calendar-outline" size={15} color="#E5F2EA" />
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

        {isWeb && !pushEnabled ? (
          <View style={styles.pushCard}>
            <View style={styles.pushIcon}>
              <Ionicons name="notifications-outline" size={23} color={colors.primary} />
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
                      <Ionicons name="medkit-outline" size={34} color={colors.primary} />
                    )}
                  </View>
                  <View style={styles.medicineCopy}>
                    <Text style={styles.medicineName}>{next.ten_thuoc || "Thuốc"}</Text>
                    <Text style={styles.medicineDose}>{next.lieu_luong || "1 liều"}</Text>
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
                  <Ionicons name="checkmark-circle-outline" size={21} color="#FFFFFF" />
                  <Text style={styles.confirmButtonText}>Đã uống thuốc</Text>
                </Button>
                <Pressable onPress={() => openDose(next.id)} style={styles.moreButton}>
                  <Text style={styles.moreButtonText}>Xem chi tiết / Nhắc lại sau</Text>
                  <Ionicons name="chevron-forward" size={17} color={colors.primary} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.completeCard}>
                <View style={styles.completeIcon}>
                  <Ionicons
                    name={total === 0 ? "calendar-outline" : "checkmark-done-outline"}
                    size={30}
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
                  <Ionicons name="chevron-forward" size={16} color={colors.primary} />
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
                        <Ionicons name="leaf-outline" size={17} color={colors.muted} />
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
                <Ionicons name="information-circle-outline" size={17} color={colors.muted} />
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
                icon="medkit-outline"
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
                <Ionicons name="heart" size={19} color={colors.primary} />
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

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 27,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 11 },
  brandMark: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  brandCaption: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.1,
    marginTop: 3,
  },
  notificationButton: {
    width: 46,
    height: 46,
    borderRadius: 15,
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
    width: 55,
    height: 55,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: "#CFE2D6",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.primaryDark, fontSize: 22, fontWeight: "900" },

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
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginBottom: 7,
  },
  heroTitle: { color: "#FFFFFF", fontSize: 21, fontWeight: "800" },
  todayBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  todayBadgeText: { color: "#E5F2EA", fontSize: 12, fontWeight: "700" },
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
    fontSize: 43,
    lineHeight: 50,
    fontWeight: "900",
    letterSpacing: -1.5,
  },
  heroHint: {
    color: "#D6E9DE",
    fontSize: 14,
    lineHeight: 20,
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
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  progressCircleValue: { color: "#FFFFFF", fontSize: 25, fontWeight: "900" },
  progressCircleLabel: { color: "#D6E9DE", fontSize: 11, fontWeight: "600" },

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
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  pushCopy: { flex: 1 },
  pushTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  pushDescription: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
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
    fontSize: 10,
    letterSpacing: 1.2,
    fontWeight: "900",
    marginBottom: 5,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  sectionSubtitle: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  textAction: { flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: 7 },
  textActionLabel: { color: colors.primary, fontSize: 13, fontWeight: "800" },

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
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.55,
  },
  nextDoseTime: { color: colors.primaryDark, fontSize: 22, fontWeight: "900" },
  nextMedicineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
    marginTop: 21,
    marginBottom: 20,
  },
  medicineImageWrap: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  medicineImage: { width: "100%", height: "100%" },
  medicineCopy: { flex: 1 },
  medicineName: { color: colors.text, fontSize: 20, lineHeight: 26, fontWeight: "900" },
  medicineDose: { color: colors.primary, fontSize: 15, fontWeight: "700", marginTop: 4 },
  medicineInstruction: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  cardDivider: { height: 1, backgroundColor: colors.border, marginBottom: 16 },
  confirmButton: {
    backgroundColor: colors.primary,
    borderRadius: 15,
    gap: 8,
  },
  confirmButtonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800" },
  moreButton: {
    minHeight: 43,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 7,
  },
  moreButtonText: { color: colors.primary, fontSize: 14, fontWeight: "700" },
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
  completeTitle: { color: colors.text, fontSize: 18, fontWeight: "900", textAlign: "center" },
  completeDescription: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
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
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  periodEmoji: { fontSize: 20 },
  periodHeadingCopy: { flex: 1 },
  periodTitle: { color: colors.text, fontSize: 16, fontWeight: "900" },
  periodSubtitle: { color: colors.muted, fontSize: 12, marginTop: 3 },
  periodCount: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  periodCountText: { color: colors.primaryDark, fontSize: 13, fontWeight: "900" },
  periodEmpty: {
    minHeight: 43,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  periodEmptyText: { color: colors.muted, fontSize: 13 },
  doseList: { borderTopWidth: 1, borderTopColor: colors.border },
  doseRow: {
    minHeight: 67,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EDF2EE",
  },
  doseTimeBox: { minWidth: 50 },
  doseTime: { color: colors.primaryDark, fontSize: 14, fontWeight: "900" },
  doseIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  doseImage: { width: "100%", height: "100%" },
  doseCopy: { flex: 1, minWidth: 0 },
  doseName: { color: colors.text, fontSize: 14, fontWeight: "800" },
  doseMeta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.full },
  statusText: { fontSize: 10, fontWeight: "800" },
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
    minHeight: 94,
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
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  metricValue: { minWidth: 38, fontSize: 27, fontWeight: "900" },
  metricLabel: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "800" },
  statsFootnote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  statsFootnoteText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },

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
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  quickCopy: { flex: 1 },
  quickTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  quickDescription: { color: colors.muted, fontSize: 12, marginTop: 3 },

  careNote: {
    backgroundColor: "#EAF3ED",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#D7E8DC",
    padding: 18,
  },
  careNoteIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 11,
  },
  careNoteTitle: { color: colors.primaryDark, fontSize: 15, fontWeight: "900" },
  careNoteText: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 5 },
});
