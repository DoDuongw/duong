import { useCallback, useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Alert,
  TouchableOpacity,
  Platform,
  Image,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { StateView, Button, Notice, ReasonDialog, Text } from "../../components";
import { colors, radius } from "../../theme";
import { useAuth } from "../../hooks/useXacThuc";
import { useOwnerView } from "../../hooks/useXemChuSoHuu";
import {
  cannotTakeDose,
  confirmDose,
  getDoseRange,
  getDosesByDate,
  newClientRequestId,
  snoozeDose,
} from "../../services/diem_cuoi";
import type { DoseRangeDay, DoseWithMedication } from "../../types";
import {
  BUOI_ICON,
  BUOI_LABEL,
  BUOIS,
  buoiOfIso,
  formatDisplayDate,
  formatTime,
  formatTimezoneLabel,
  shiftYmd,
  todayYmd,
  type Buoi,
} from "../../utils/ngay_gio";
import { DOSE_STATUS_ICON, DOSE_STATUS_LABEL, isActionable } from "../../utils/trang_thai_lieu";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

// Component/H?m pad2: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function pad2(n: number) {
  return String(n).padStart(2, "0");
}

// Component/H?m ymd: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function ymd(y: number, m: number, d: number) {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

// Component/H?m daysInMonth: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function daysInMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Thứ Hai = 0 ... Chủ Nhật = 6 */
function firstWeekdayMonday(y: number, m: number) {
  return (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
}

// Component/H?m monthTitle: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function monthTitle(y: number, m: number) {
  return `Tháng ${m} / ${y}`;
}

// Component/H?m ScheduleScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function ScheduleScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { timezone } = useAuth();
  const { ownerId, isViewingOther, ownerName, ownerTimezone } = useOwnerView();
  const viewTimezone = ownerTimezone ?? timezone;

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const effectiveDate = selectedDate ?? todayYmd(viewTimezone);
  const today = todayYmd(viewTimezone);
  const isToday = effectiveDate === today;

  const initialYear = Number(effectiveDate.slice(0, 4)) || new Date().getFullYear();
  const initialMonth = Number(effectiveDate.slice(5, 7)) || new Date().getMonth() + 1;
  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth);

  const [doses, setDoses] = useState<DoseWithMedication[]>([]);
  const [monthDays, setMonthDays] = useState<Record<string, DoseRangeDay>>({});
  const [loading, setLoading] = useState(true);
  const [monthLoading, setMonthLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [cannotTarget, setCannotTarget] = useState<DoseWithMedication | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadDay = useCallback(async () => {
    try {
      setError(null);
      const res = await getDosesByDate(effectiveDate, ownerId);
      setDoses(res?.doses || []);
    } catch (e: any) {
      setError(e?.message || "Không thể tải lịch");
    } finally {
      setLoading(false);
    }
  }, [effectiveDate, ownerId]);

  const loadMonth = useCallback(async () => {
    try {
      setMonthLoading(true);
      const from = ymd(viewYear, viewMonth, 1);
      const to = ymd(viewYear, viewMonth, daysInMonth(viewYear, viewMonth));
      const res = await getDoseRange(from, to, ownerId);
      const map: Record<string, DoseRangeDay> = {};
      for (const item of res?.days || []) map[item.date] = item;
      setMonthDays(map);
    } catch {
      setMonthDays({});
    } finally {
      setMonthLoading(false);
    }
  }, [viewYear, viewMonth, ownerId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadDay();
    }, [loadDay]),
  );

  useFocusEffect(
    useCallback(() => {
      void loadMonth();
    }, [loadMonth]),
  );

  function shiftDate(days: number) {
    const next = shiftYmd(effectiveDate, days);
    setSelectedDate(next);
    setViewYear(Number(next.slice(0, 4)));
    setViewMonth(Number(next.slice(5, 7)));
  }

  function goToday() {
    setSelectedDate(today);
    setViewYear(Number(today.slice(0, 4)));
    setViewMonth(Number(today.slice(5, 7)));
  }

  function changeMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    const ny = next.getUTCFullYear();
    const nm = next.getUTCMonth() + 1;
    setViewYear(ny);
    setViewMonth(nm);
    const [ty, tm] = today.split("-").map(Number);
    setSelectedDate(ny === ty && nm === tm ? today : ymd(ny, nm, 1));
  }

  function chooseDay(day: number) {
    setSelectedDate(ymd(viewYear, viewMonth, day));
  }

  const leadingBlanks = firstWeekdayMonday(viewYear, viewMonth);
  const totalDays = daysInMonth(viewYear, viewMonth);
  const calendarCells = useMemo(
    () => [
      ...Array.from({ length: leadingBlanks }, () => null as number | null),
      ...Array.from({ length: totalDays }, (_, i) => i + 1),
    ],
    [leadingBlanks, totalDays],
  );

  const monthPrefix = `${viewYear}-${pad2(viewMonth)}-`;
  const monthSummary = useMemo(() => {
    let total = 0;
    let confirmed = 0;
    let remaining = 0;
    for (const [date, item] of Object.entries(monthDays)) {
      if (!date.startsWith(monthPrefix)) continue;
      total += item.total;
      confirmed += item.confirmed;
      remaining += item.remaining;
    }
    return { total, confirmed, remaining };
  }, [monthDays, monthPrefix]);

  const groups: Record<Buoi, DoseWithMedication[]> = { sang: [], trua: [], chieu: [], toi: [] };
  for (const d of doses) groups[buoiOfIso(d.thoi_gian_du_kien, viewTimezone)].push(d);

  const confirmedCount = doses.filter((d) => d.trang_thai === "confirmed").length;
  const remainingCount = doses.filter(
    (d) => !["confirmed", "cannot_take", "missed"].includes(d.trang_thai),
  ).length;

  function canAct(d: DoseWithMedication) {
    return !isViewingOther && d.canAct !== false && isActionable(d.trang_thai);
  }

  function showError(msg: string) {
    if (Platform.OS === "web" && typeof window !== "undefined" && typeof window.alert === "function") {
      window.alert(msg);
    } else {
      Alert.alert("Lỗi", msg);
    }
  }

  async function actConfirm(d: DoseWithMedication) {
    try {
      setActingId(d.id);
      setActionError(null);
      await confirmDose(d.id, newClientRequestId());
      await loadDay();
      void loadMonth();
    } catch (e: any) {
      showError(e?.message || "Không thể xác nhận");
    } finally {
      setActingId(null);
    }
  }

  async function actSnooze(d: DoseWithMedication) {
    try {
      setActingId(d.id);
      setActionError(null);
      await snoozeDose(d.id);
      await loadDay();
      void loadMonth();
    } catch (e: any) {
      showError(e?.message || "Không thể hoãn");
    } finally {
      setActingId(null);
    }
  }

  async function submitCannotTake(reason: string) {
    if (!cannotTarget) return;
    try {
      setActingId(cannotTarget.id);
      setActionError(null);
      await cannotTakeDose(cannotTarget.id, reason);
      setCannotTarget(null);
      await loadDay();
      void loadMonth();
    } catch (e: any) {
      setActionError(e?.message || "Không thể ghi nhận");
    } finally {
      setActingId(null);
    }
  }

  function dayDotColor(item: DoseRangeDay | undefined) {
    if (!item || item.total === 0) return null;
    if (item.missed + item.cannotTake > 0) return colors.danger;
    if (item.confirmed === item.total) return colors.success ?? "#15803d";
    return colors.primary;
  }


  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, wide && styles.scrollWide]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void Promise.all([loadDay(), loadMonth()]).finally(() => setRefreshing(false));
            }}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pageHeader}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>KẾ HOẠCH ĐIỀU TRỊ</Text>
            <Text style={styles.pageTitle}>{isViewingOther ? "Lịch uống thuốc gia đình" : "Lịch uống thuốc"}</Text>
            <Text style={styles.pageSub}>
              {isViewingOther ? "Đang xem lịch của " + ownerName + " · Chỉ xem" : "Chọn ngày để theo dõi và xác nhận các liều thuốc."}
            </Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons name="calendar-outline" size={27} color={colors.primary} />
          </View>
        </View>

        {isViewingOther ? (
          <Notice tone="info" icon="👀">
            <Text style={{ color: colors.text }}>
              Đang xem lịch của {ownerName}. Bạn chỉ xem được, không thay đổi được lịch uống thuốc.
            </Text>
            <Button variant="ghost" size="md" style={styles.returnButton} onPress={() => router.push("/nguoi_than")}>
              Về danh sách người thân
            </Button>
          </Notice>
        ) : null}

        <View style={[styles.calendarCard, wide && styles.calendarCardWide]}>
          <View style={styles.calendarHeading}>
            <View>
              <Text style={styles.sectionEyebrow}>LỊCH THEO THÁNG</Text>
              <Text style={styles.sectionTitle}>Chọn ngày</Text>
              <Text style={styles.calendarCaption}>
                {monthLoading
                  ? "Đang tải lịch tháng…"
                  : monthSummary.total > 0
                    ? monthSummary.total + " lần uống · " + monthSummary.confirmed + " đã hoàn thành"
                    : "Chưa có lần uống trong tháng"}
              </Text>
            </View>
            <Button variant="secondary" size="md" onPress={goToday} style={styles.todayButton}>
              Hôm nay
            </Button>
          </View>

          <View style={styles.monthRow}>
            <Pressable
              onPress={() => changeMonth(-1)}
              style={styles.monthNavBtn}
              accessibilityRole="button"
              accessibilityLabel="Tháng trước"
            >
              <Ionicons name="chevron-back" size={21} color={colors.primary} />
            </Pressable>
            <View style={styles.monthCenter}>
              <Text style={styles.monthTitle}>{monthTitle(viewYear, viewMonth)}</Text>
            </View>
            <Pressable
              onPress={() => changeMonth(1)}
              style={styles.monthNavBtn}
              accessibilityRole="button"
              accessibilityLabel="Tháng sau"
            >
              <Ionicons name="chevron-forward" size={21} color={colors.primary} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((weekday) => (
              <Text key={weekday} style={styles.weekday}>{weekday}</Text>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {calendarCells.map((day, index) => {
              if (day === null) return <View key={"blank-" + index} style={styles.dayCell} />;
              const cellDate = ymd(viewYear, viewMonth, day);
              const selected = cellDate === effectiveDate;
              const isTodayCell = cellDate === today;
              const item = monthDays[cellDate];
              const dotColor = dayDotColor(item);
              return (
                <Pressable
                  key={cellDate}
                  onPress={() => chooseDay(day)}
                  style={[
                    styles.dayCell,
                    isTodayCell && styles.dayToday,
                    selected && styles.daySelected,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={formatDisplayDate(cellDate) + (item?.total ? ", " + item.total + " lần uống" : "")}
                  accessibilityState={{ selected }}
                >
                  <Text style={[
                    styles.dayText,
                    isTodayCell && styles.dayTodayText,
                    selected && styles.daySelectedText,
                  ]}>
                    {day}
                  </Text>
                  {dotColor ? (
                    <View style={[
                      styles.dayDot,
                      { backgroundColor: selected ? "#FFFFFF" : dotColor },
                    ]} />
                  ) : <View style={styles.dayDotPlaceholder} />}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.calendarFooter}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
              <Text style={styles.legendText}>Đã uống đủ</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
              <Text style={styles.legendText}>Còn liều</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
              <Text style={styles.legendText}>Bỏ lỡ</Text>
            </View>
          </View>
          <Text style={styles.timezoneText}>{formatTimezoneLabel(viewTimezone)}</Text>
        </View>

        <View style={styles.daySummaryCard}>
          <View style={styles.daySummaryTop}>
            <View style={styles.daySummaryCopy}>
              <Text style={styles.daySummaryEyebrow}>CHI TIẾT NGÀY</Text>
              <Text style={styles.selectedDate}>{formatDisplayDate(effectiveDate)}</Text>
              <Text style={styles.selectedSub}>
                {doses.length > 0
                  ? doses.length + " lần uống · " + confirmedCount + " đã uống · " + remainingCount + " chưa uống"
                  : "Không có lịch uống nào trong ngày này"}
              </Text>
            </View>
            <View style={styles.dayNav}>
              <Pressable onPress={() => shiftDate(-1)} style={styles.dayNavBtn} accessibilityRole="button" accessibilityLabel="Ngày trước">
                <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => shiftDate(1)} style={styles.dayNavBtn} accessibilityRole="button" accessibilityLabel="Ngày sau">
                <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {doses.length > 0 ? (
            <View style={styles.progressArea}>
              <View style={styles.progressTrack}>
                <View style={[
                  styles.progressFill,
                  { width: (Math.round((confirmedCount / doses.length) * 100)) + "%" },
                ]} />
              </View>
              <Text style={styles.progressLabel}>
                {Math.round((confirmedCount / doses.length) * 100)}% hoàn thành
              </Text>
            </View>
          ) : null}

          {!isToday ? (
            <Pressable onPress={goToday} style={styles.backToday}>
              <Ionicons name="today-outline" size={16} color="#FFFFFF" />
              <Text style={styles.backTodayText}>Quay về hôm nay</Text>
            </Pressable>
          ) : null}
        </View>

        {loading ? (
          <StateView state="loading" />
        ) : error ? (
          <StateView state="error" message={error} onRetry={loadDay} />
        ) : doses.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="calendar-clear-outline" size={30} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>Không có lần uống nào</Text>
            <Text style={styles.emptyText}>
              {isToday
                ? "Hôm nay chưa có lịch uống thuốc. Bạn có thể thêm thuốc mới."
                : "Ngày " + formatDisplayDate(effectiveDate) + " chưa có lần uống nào."}
            </Text>
            {!isViewingOther ? (
              <Button onPress={() => router.push("/them_thuoc")} style={styles.emptyAction}>
                Thêm thuốc
              </Button>
            ) : null}
          </View>
        ) : (
          <View style={[styles.scheduleColumns, wide && styles.scheduleColumnsWide]}>
            <View style={styles.scheduleMain}>
              <View style={styles.doseListHeading}>
                <Text style={styles.sectionTitle}>Các lần uống</Text>
                <Text style={styles.doseListCount}>{doses.length} liều</Text>
              </View>
              {BUOIS.map((period) => {
                if (groups[period].length === 0) return null;
                return (
                  <View key={period} style={styles.group}>
                    <View style={styles.groupHeader}>
                      <View style={styles.groupIcon}>
                        <Text style={styles.groupEmoji}>{BUOI_ICON[period]}</Text>
                      </View>
                      <View style={styles.groupHeadingCopy}>
                        <Text style={styles.groupTitle}>{BUOI_LABEL[period]}</Text>
                        <Text style={styles.groupCount}>{groups[period].length} lần uống</Text>
                      </View>
                    </View>

                    {groups[period].map((dose) => (
                      <View key={dose.id} style={styles.doseCard}>
                        <TouchableOpacity
                          style={styles.doseRow}
                          onPress={() => {
                            if (!isViewingOther) {
                              router.push(("/lan_uong/" + dose.id + "?returnTo=" +
                                encodeURIComponent("/(tabs)/lich_uong")) as any);
                            }
                          }}
                          activeOpacity={isViewingOther ? 1 : 0.75}
                          disabled={isViewingOther}
                          accessibilityRole="button"
                        >
                          <View style={styles.timeBadge}>
                            <Text style={styles.doseTime}>{formatTime(dose.thoi_gian_du_kien, viewTimezone)}</Text>
                          </View>
                          {dose.anh_url ? (
                            <Image source={{ uri: dose.anh_url }} style={styles.doseThumb} />
                          ) : (
                            <View style={styles.doseThumbPlaceholder}>
                              <MaterialCommunityIcons name="pill" size={20} color={colors.primary} />
                            </View>
                          )}
                          <View style={styles.doseCopy}>
                            <Text style={styles.doseName}>{dose.ten_thuoc || "Thuốc"}</Text>
                            <Text style={styles.doseMeta}>
                              {dose.lieu_luong ? dose.lieu_luong + " · " : ""}
                              {DOSE_STATUS_ICON[dose.trang_thai] || ""} {DOSE_STATUS_LABEL[dose.trang_thai] || dose.trang_thai}
                              {dose.xac_nhan_tre ? " (muộn)" : ""}
                              {dose.lieu_trinh?.nhan ? " · " + dose.lieu_trinh.nhan : ""}
                            </Text>
                            {dose.huong_dan ? (
                              <Text style={styles.doseInstruction} numberOfLines={1}>{dose.huong_dan}</Text>
                            ) : null}
                          </View>
                          {!isViewingOther ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null}
                        </TouchableOpacity>

                        {canAct(dose) ? (
                          <View style={styles.actionRow}>
                            <Button size="md" loading={actingId === dose.id} disabled={!!actingId} onPress={() => actConfirm(dose)} style={styles.actionBtn}>
                              Đã uống
                            </Button>
                            <Button variant="secondary" size="md" disabled={!!actingId} onPress={() => actSnooze(dose)} style={styles.actionBtn}>
                              Hoãn
                            </Button>
                            <Button variant="secondary" size="md" disabled={!!actingId} onPress={() => { setCannotTarget(dose); setActionError(null); }} style={styles.actionBtn}>
                              Không thể
                            </Button>
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </View>
                );
              })}
            </View>

            <View style={styles.scheduleSide}>
              <View style={styles.sideInfoCard}>
                <View style={styles.sideInfoIcon}>
                  <Ionicons name="time-outline" size={21} color={colors.primary} />
                </View>
                <Text style={styles.sideInfoTitle}>Tổng quan ngày</Text>
                <View style={styles.sideMetricRow}>
                  <Text style={styles.sideMetricLabel}>Tổng số liều</Text>
                  <Text style={styles.sideMetricValue}>{doses.length}</Text>
                </View>
                <View style={styles.sideMetricRow}>
                  <Text style={styles.sideMetricLabel}>Đã uống</Text>
                  <Text style={[styles.sideMetricValue, { color: colors.success }]}>{confirmedCount}</Text>
                </View>
                <View style={styles.sideMetricRow}>
                  <Text style={styles.sideMetricLabel}>Chưa uống</Text>
                  <Text style={[styles.sideMetricValue, { color: colors.warning }]}>{remainingCount}</Text>
                </View>
              </View>
              <View style={styles.sideNoteCard}>
                <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
                <Text style={styles.sideNoteTitle}>Lưu ý</Text>
                <Text style={styles.sideNoteText}>
                  Chọn một lần uống để xem chi tiết, hoãn nhắc hoặc ghi nhận tình trạng không thể uống.
                </Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      <ReasonDialog
        title="Không thể uống thuốc"
        visible={!!cannotTarget}
        loading={!!actingId}
        error={actionError}
        onCancel={() => {
          setCannotTarget(null);
          setActionError(null);
        }}
        onConfirm={(reason) => void submitCannotTake(reason)}
      />
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 780, alignSelf: "center", padding: 18, paddingBottom: 44 },
  scrollWide: { maxWidth: 1440, paddingHorizontal: 32, paddingTop: 25 },
  pageHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 14, marginBottom: 22 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: "900", letterSpacing: 1.3, marginBottom: 6 },
  pageTitle: { color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: "900" },
  pageSub: { color: colors.muted, fontSize: 16, lineHeight: 24, marginTop: 6 },
  headerIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  returnButton: { alignSelf: "flex-start", marginTop: 7 },
  calendarCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 17, marginBottom: 15 },
  calendarCardWide: { padding: 23 },
  calendarHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 15 },
  sectionEyebrow: { color: colors.primary, fontSize: 12, fontWeight: "900", letterSpacing: 1.2, marginBottom: 5 },
  sectionTitle: { color: colors.text, fontSize: 22, lineHeight: 28, fontWeight: "900" },
  calendarCaption: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  todayButton: { minWidth: 91 },
  monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  monthNavBtn: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  monthCenter: { flex: 1, alignItems: "center" },
  monthTitle: { color: colors.text, fontSize: 19, fontWeight: "900" },
  weekRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 8, marginBottom: 7 },
  weekday: { width: "14.285%", textAlign: "center", color: colors.muted, fontSize: 13, fontWeight: "800" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: { width: "14.285%", minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 13, paddingVertical: 6 },
  dayToday: { borderWidth: 1.5, borderColor: colors.primary },
  daySelected: { backgroundColor: colors.primary },
  dayText: { color: colors.text, fontSize: 16, fontWeight: "700" },
  dayTodayText: { color: colors.primaryDark, fontWeight: "900" },
  daySelectedText: { color: "#FFFFFF", fontWeight: "900" },
  dayDot: { width: 5, height: 5, borderRadius: 3, marginTop: 3 },
  dayDotPlaceholder: { width: 5, height: 5, marginTop: 3 },
  calendarFooter: { flexDirection: "row", flexWrap: "wrap", gap: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { color: colors.muted, fontSize: 13 },
  timezoneText: { color: colors.muted, fontSize: 12, marginTop: 10, textAlign: "right" },
  daySummaryCard: { backgroundColor: colors.primaryDark, borderRadius: 22, padding: 20, marginBottom: 21, borderWidth: 1, borderColor: "#3E7A5D" },
  daySummaryTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  daySummaryCopy: { flex: 1 },
  daySummaryEyebrow: { color: "#D6EADF", fontSize: 13, fontWeight: "800", letterSpacing: 1.1, marginBottom: 6 },
  selectedDate: { color: "#FFFFFF", fontSize: 26, lineHeight: 34, fontWeight: "900", textTransform: "capitalize" },
  selectedSub: { color: "#EAF4EE", fontSize: 15, lineHeight: 22, marginTop: 8 },
  dayNav: { flexDirection: "row", gap: 8, marginTop: 2 },
  dayNavBtn: { width: 42, height: 42, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  progressArea: { marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  progressTrack: { flex: 1, height: 10, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.18)", overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 10, backgroundColor: "#C7E7D4" },
  progressLabel: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", minWidth: 94, textAlign: "right" },
  backToday: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.12)", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  backTodayText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  emptyCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 28, alignItems: "center" },
  emptyIcon: { width: 62, height: 62, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  emptyTitle: { color: colors.text, fontSize: 21, fontWeight: "900" },
  emptyText: { color: colors.muted, fontSize: 15, lineHeight: 23, textAlign: "center", marginTop: 6 },
  emptyAction: { marginTop: 16 },
  scheduleColumns: { gap: 20 },
  scheduleColumnsWide: { flexDirection: "row", alignItems: "flex-start", gap: 22 },
  scheduleMain: { flex: 1.35, minWidth: 0 },
  scheduleSide: { gap: 14 },
  doseListHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  doseListCount: { color: colors.primaryDark, backgroundColor: colors.primarySoft, borderRadius: radius.full, overflow: "hidden", paddingHorizontal: 12, paddingVertical: 6, fontSize: 13, fontWeight: "800" },
  group: { marginBottom: 18 },
  groupHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  groupIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  groupEmoji: { fontSize: 20 },
  groupHeadingCopy: { flex: 1 },
  groupTitle: { color: colors.text, fontSize: 18, fontWeight: "900" },
  groupCount: { color: colors.muted, fontSize: 14, marginTop: 2 },
  doseCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 14, marginBottom: 10 },
  doseRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  timeBadge: { minWidth: 64, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 12, backgroundColor: "#E7F2EC", borderWidth: 1, borderColor: "#D2E6DA", alignItems: "center" },
  doseTime: { color: colors.primaryDark, fontSize: 16, fontWeight: "900" },
  doseThumb: { width: 50, height: 50, borderRadius: 14, backgroundColor: colors.surface2 },
  doseThumbPlaceholder: { width: 50, height: 50, borderRadius: 14, backgroundColor: "#EEF6F1", borderWidth: 1, borderColor: "#DCEBE3", alignItems: "center", justifyContent: "center" },
  doseCopy: { flex: 1, minWidth: 0 },
  doseName: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: "900" },
  doseMeta: { color: "#556A61", fontSize: 14, lineHeight: 20, marginTop: 4 },
  doseInstruction: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 3 },
  actionRow: { flexDirection: "row", gap: 7, marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 11 },
  actionBtn: { flex: 1, minWidth: 0, paddingHorizontal: 6 },
  sideInfoCard: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 17, minWidth: 260 },
  sideInfoIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  sideInfoTitle: { color: colors.text, fontSize: 18, fontWeight: "900", marginBottom: 12 },
  sideMetricRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  sideMetricLabel: { color: colors.muted, fontSize: 14 },
  sideMetricValue: { color: colors.text, fontSize: 18, fontWeight: "900" },
  sideNoteCard: { backgroundColor: colors.primarySoft, borderRadius: 18, borderWidth: 1, borderColor: "#D7E8DC", padding: 16, minWidth: 260 },
  sideNoteTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: "900", marginTop: 7 },
  sideNoteText: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 5 },
});

