import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, typography } from "../theme";
import { Text } from "./Chu";
import { Button } from "./Nut";

const QUICK_TIMES = ["08:00", "12:00", "16:00", "20:00"];
const HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, "0"));
const WHEEL_ITEM_HEIGHT = 44;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function normalizeTimeInput(value: string): string {
  const raw = (value || "").trim();
  if (!raw) return "";
  const match = raw.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
  if (!match) return raw;
  const hour = clamp(parseInt(match[1], 10), 0, 23);
  const minute = clamp(parseInt(match[2], 10), 0, 59);
  return pad2(hour) + ":" + pad2(minute);
}

function parseTime(value: string): { hour: number; minute: number } {
  const normalized = normalizeTimeInput(value);
  const match = normalized.match(/^(\d{2}):(\d{2})$/);
  if (!match) return { hour: 8, minute: 0 };
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

type TimeWheelProps = {
  label: string;
  values: string[];
  selected: string;
  onSelect: (value: string) => void;
};

function TimeWheel({ label, values, selected, onSelect }: TimeWheelProps) {
  const scrollRef = useRef<ScrollView>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestOffset = useRef(0);
  const selectedIndex = Math.max(0, values.indexOf(selected));

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: selectedIndex * WHEEL_ITEM_HEIGHT, animated: false });
  }, [selectedIndex, values.length]);

  useEffect(() => () => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
  }, []);

  function commitOffset(rawOffset: number) {
    const index = clamp(
      Math.round(rawOffset / WHEEL_ITEM_HEIGHT),
      0,
      Math.max(0, values.length - 1),
    );
    const next = values[index];
    const snappedOffset = index * WHEEL_ITEM_HEIGHT;

    // Align the chosen value with the highlighted center row.
    if (Math.abs(rawOffset - snappedOffset) > 1) {
      scrollRef.current?.scrollTo({ y: snappedOffset, animated: true });
    }
    if (next && next !== selected) onSelect(next);
  }

  function handleScroll(event: any) {
    const rawOffset =
      event?.nativeEvent?.contentOffset?.y ??
      event?.nativeEvent?.target?.scrollTop ??
      0;
    const offset = Number(rawOffset);
    if (!Number.isFinite(offset)) return;

    latestOffset.current = offset;
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      commitOffset(latestOffset.current);
    }, 140);
  }

  function handleMomentumEnd(event: any) {
    const rawOffset = Number(event?.nativeEvent?.contentOffset?.y ?? latestOffset.current);
    if (Number.isFinite(rawOffset)) {
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
      latestOffset.current = rawOffset;
      commitOffset(rawOffset);
    }
  }

  return (
    <View style={styles.wheelColumn}>
      <Text style={styles.wheelLabel}>{label}</Text>
      <View style={styles.wheelViewport}>
        <View pointerEvents="none" style={styles.wheelSelection} />
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          snapToInterval={WHEEL_ITEM_HEIGHT}
          snapToAlignment="start"
          decelerationRate="fast"
          bounces={false}
          nestedScrollEnabled
          contentContainerStyle={styles.wheelContent}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          onMomentumScrollEnd={handleMomentumEnd}
        >
          {values.map((item) => {
            const active = item === selected;
            return (
              <Pressable
                key={item}
                style={styles.wheelItem}
                onPress={() => {
                  onSelect(item);
                  scrollRef.current?.scrollTo({ y: values.indexOf(item) * WHEEL_ITEM_HEIGHT, animated: true });
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={label + " " + item}
              >
                <Text style={[styles.wheelItemText, active && styles.wheelItemTextSelected]}>{item}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

export function TimeField({
  label,
  value,
  onChange,
  error,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [hour, setHour] = useState(8);
  const [minute, setMinute] = useState(0);

  const preview = useMemo(() => pad2(hour) + ":" + pad2(minute), [hour, minute]);
  const display = normalizeTimeInput(value);

  function setTime(nextHour: number, nextMinute: number) {
    setHour(clamp(nextHour, 0, 23));
    setMinute(clamp(nextMinute, 0, 59));
  }

  function openPicker() {
    if (disabled) return;
    const parsed = parseTime(value || "08:00");
    setTime(parsed.hour, parsed.minute);
    setShowCustom(!QUICK_TIMES.includes(pad2(parsed.hour) + ":" + pad2(parsed.minute)));
    setOpen(true);
  }

  function chooseQuickTime(time: string) {
    const parsed = parseTime(time);
    setTime(parsed.hour, parsed.minute);
    setShowCustom(false);
  }

  function commit() {
    onChange(preview);
    setOpen(false);
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={openPicker}
        disabled={disabled}
        style={[styles.field, !!error && styles.fieldError, disabled && styles.fieldDisabled]}
        accessibilityRole="button"
        accessibilityLabel={label + ", " + (display || "chưa chọn giờ")}
      >
        <View style={styles.fieldIcon}>
          <Ionicons name="time-outline" size={21} color={disabled ? colors.muted : colors.primary} />
        </View>
        <View style={styles.fieldCopy}>
          <Text style={[styles.value, !display && styles.placeholder]}>{display || "Chọn giờ"}</Text>
          <Text style={styles.fieldHint}>Chạm để thay đổi giờ uống</Text>
        </View>
        <Ionicons name="chevron-down" size={18} color={colors.muted} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        {open ? (
          <View style={styles.overlay}>
            <View style={styles.modal}>
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleWrap}>
                  <Text style={styles.modalTitle}>Chọn giờ uống</Text>
                  <Text style={styles.modalSubtitle}>Chọn mốc có sẵn hoặc tùy chỉnh theo lịch của bạn</Text>
                </View>
                <Pressable onPress={() => setOpen(false)} style={styles.closeBtn} accessibilityLabel="Đóng">
                  <Ionicons name="close" size={22} color={colors.text} />
                </Pressable>
              </View>

              <View style={styles.previewBox}>
                <View style={styles.previewIcon}>
                  <Ionicons name="alarm-outline" size={22} color={colors.primaryDark} />
                </View>
                <Text style={styles.previewCaption}>GIỜ ĐANG CHỌN</Text>
                <Text style={styles.previewText}>{preview}</Text>
                <Text style={styles.previewHint}>Định dạng 24 tiếng</Text>
              </View>

              <Text style={styles.sectionLabel}>GỢI Ý NHANH</Text>
              <View style={styles.quickGrid}>
                {QUICK_TIMES.map((time) => {
                  const selected = time === preview && !showCustom;
                  return (
                    <Pressable
                      key={time}
                      onPress={() => chooseQuickTime(time)}
                      style={[styles.quickCard, selected && styles.quickCardSelected]}
                      accessibilityRole="button"
                      accessibilityLabel={"Chọn " + time}
                      accessibilityState={{ selected }}
                    >
                      <Ionicons
                        name="time-outline"
                        size={17}
                        color={selected ? colors.primaryDark : colors.muted}
                      />
                      <Text style={[styles.quickText, selected && styles.quickTextSelected]}>{time}</Text>
                      {selected ? <Ionicons name="checkmark-circle" size={17} color={colors.primary} /> : null}
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={() => setShowCustom((previous) => !previous)}
                style={styles.customToggle}
                accessibilityRole="button"
                accessibilityState={{ expanded: showCustom }}
              >
                <View style={styles.customToggleCopy}>
                  <View style={styles.customIcon}>
                    <Ionicons name="options-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.customTitle}>Chọn giờ khác</Text>
                    <Text style={styles.customSubtitle}>Tùy chỉnh giờ và phút</Text>
                  </View>
                </View>
                <Ionicons name={showCustom ? "chevron-up" : "chevron-down"} size={19} color={colors.primary} />
              </Pressable>

              {showCustom ? (
                <View style={styles.customPanel}>
                  <TimeWheel
                    label="GIỜ"
                    values={HOURS}
                    selected={pad2(hour)}
                    onSelect={(next) => setTime(Number(next), minute)}
                  />
                  <View style={styles.timeColon}>
                    <Text style={styles.timeColonText}>:</Text>
                  </View>
                  <TimeWheel
                    label="PHÚT"
                    values={MINUTES}
                    selected={pad2(minute)}
                    onSelect={(next) => setTime(hour, Number(next))}
                  />
                </View>
              ) : null}

              <View style={styles.actions}>
                <Button variant="ghost" onPress={() => setOpen(false)} style={{ flex: 1 }}>
                  Hủy
                </Button>
                <Button onPress={commit} style={{ flex: 1 }}>
                  Xác nhận giờ
                </Button>
              </View>
            </View>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.sm },
  label: { ...typography.bodySm, fontWeight: "700", color: colors.text, marginBottom: 6, marginTop: spacing.xs },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 62,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  fieldIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  fieldCopy: { flex: 1 },
  fieldHint: { ...typography.caption, color: colors.muted, marginTop: 1 },
  fieldError: { borderColor: colors.danger },
  fieldDisabled: { opacity: 0.6, backgroundColor: colors.surface2 },
  value: { ...typography.body, color: colors.text, fontWeight: "900", fontSize: 20 },
  placeholder: { color: colors.muted, fontWeight: "600" },
  error: { color: colors.danger, fontSize: 13, fontWeight: "600", marginTop: 4 },
  overlay: { flex: 1, backgroundColor: "rgba(19,42,33,0.42)", justifyContent: "center", padding: spacing.md },
  modal: { width: "100%", maxWidth: 420, alignSelf: "center", backgroundColor: colors.surface, borderRadius: 24, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md },
  modalTitleWrap: { flex: 1, paddingRight: spacing.sm },
  modalTitle: { ...typography.h2, color: colors.text },
  modalSubtitle: { ...typography.caption, color: colors.muted, marginTop: 3 },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: colors.surface2 },
  previewBox: { alignItems: "center", paddingVertical: spacing.md, marginBottom: spacing.md, backgroundColor: colors.primarySoft, borderRadius: 18 },
  previewIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", marginBottom: 5 },
  previewCaption: { ...typography.caption, color: colors.primaryDark, fontWeight: "900", letterSpacing: 1 },
  previewText: { color: colors.primaryDark, fontSize: 42, fontWeight: "900", letterSpacing: 1, marginTop: 1 },
  previewHint: { ...typography.caption, color: colors.primaryDark, marginTop: 1 },
  sectionLabel: { ...typography.caption, color: colors.muted, fontWeight: "900", letterSpacing: 0.8, marginBottom: spacing.xs },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md },
  quickCard: { width: "48%", minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface2, paddingHorizontal: spacing.xs },
  quickCardSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1.5 },
  quickText: { color: colors.text, fontSize: 18, fontWeight: "800" },
  quickTextSelected: { color: colors.primaryDark, fontWeight: "900" },
  customToggle: { minHeight: 62, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 15, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.sm, backgroundColor: colors.surface },
  customToggleCopy: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1 },
  customIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  customTitle: { ...typography.bodySm, color: colors.text, fontWeight: "900" },
  customSubtitle: { ...typography.caption, color: colors.muted, marginTop: 2 },
  customPanel: { flexDirection: "row", alignItems: "center", gap: spacing.xs, padding: spacing.sm, marginTop: spacing.sm, borderRadius: 15, backgroundColor: colors.surface2 },
  wheelColumn: { flex: 1, alignItems: "center", minWidth: 0 },
  wheelLabel: { ...typography.caption, color: colors.muted, fontWeight: "900", letterSpacing: 0.8, marginBottom: 4 },
  wheelViewport: { width: "100%", height: WHEEL_ITEM_HEIGHT * 3, overflow: "hidden", borderRadius: 12, backgroundColor: "rgba(255,255,255,0.34)" },
  wheelSelection: { position: "absolute", top: WHEEL_ITEM_HEIGHT, left: 3, right: 3, height: WHEEL_ITEM_HEIGHT, borderRadius: 9, backgroundColor: "rgba(130,182,162,0.09)", borderTopWidth: 1, borderBottomWidth: 1, borderColor: "rgba(71,124,105,0.55)" },
  wheelContent: { paddingVertical: WHEEL_ITEM_HEIGHT },
  wheelItem: { height: WHEEL_ITEM_HEIGHT, alignItems: "center", justifyContent: "center", zIndex: 2 },
  wheelItemText: { color: colors.muted, fontSize: 18, fontWeight: "700" },
  wheelItemTextSelected: { color: colors.primaryDark, fontSize: 21, fontWeight: "900" },
  timeColon: { paddingTop: 19 },
  timeColonText: { color: colors.primaryDark, fontSize: 30, fontWeight: "900" },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
});
