import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, typography } from "../theme";
import { Text } from "./Chu";
import { Button } from "./Nut";

const WHEEL_ITEM_HEIGHT = 48;
const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));

// Component/H?m clamp: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

// Component/H?m pad2: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function pad2(n: number) {
  return String(n).padStart(2, "0");
}

// Component/H?m isValidYmd: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export function isValidYmd(ymd: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd || "").trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

// Component/H?m parseYmd: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function parseYmd(value: string | undefined | null): { year: number; month: number; day: number } {
  const current = new Date();
  const fallback = { year: Math.max(1900, current.getFullYear() - 30), month: 1, day: 1 };
  if (!value) return fallback;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return fallback;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

// Component/H?m daysInMonth: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// Component/H?m ymd: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function ymd(year: number, month: number, day: number) {
  return year + "-" + pad2(month) + "-" + pad2(day);
}

// Component/H?m displayYmd: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function displayYmd(value: string) {
  if (!isValidYmd(value)) return value;
  const parts = value.split("-");
  return parts[2] + "/" + parts[1] + "/" + parts[0];
}

type WheelColumnProps = {
  label: string;
  values: string[];
  selected: string;
  onSelect: (value: string) => void;
  formatValue?: (value: string) => string;
};

// Component/H?m WheelColumn: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function WheelColumn({ label, values, selected, onSelect, formatValue }: WheelColumnProps) {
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
                  const index = values.indexOf(item);
                  scrollRef.current?.scrollTo({ y: index * WHEEL_ITEM_HEIGHT, animated: true });
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={label + " " + (formatValue ? formatValue(item) : item)}
              >
                <Text style={[styles.wheelItemText, active && styles.wheelItemTextSelected]}>
                  {formatValue ? formatValue(item) : item}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

// Component/H?m DateField: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export function DateField({
  label,
  value,
  onChange,
  error,
  disabled,
  minYear = 1900,
  maxDate,
  containerStyle,
  placeholder = "Chọn ngày",
  clearable = false,
  defaultValue,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  disabled?: boolean;
  minYear?: number;
  /** Giới hạn ngày tối đa, dùng cho ngày sinh để không chọn ngày trong tương lai. */
  maxDate?: string;
  containerStyle?: any;
  placeholder?: string;
  clearable?: boolean;
  defaultValue?: string;
}) {
  const nowYear = new Date().getFullYear();
  const validMaxDate = maxDate && isValidYmd(maxDate) ? parseYmd(maxDate) : null;
  const maxYear = validMaxDate ? validMaxDate.year : nowYear + 1;

  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Math.max(minYear, nowYear - 30));
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState(1);

  const yearValues = useMemo(
    () => Array.from({ length: Math.max(1, maxYear - minYear + 1) }, (_, index) => String(minYear + index)),
    [minYear, maxYear],
  );
  const monthValues = useMemo(() => {
    const lastMonth = validMaxDate && year === validMaxDate.year ? validMaxDate.month : 12;
    return MONTHS.slice(0, lastMonth);
  }, [year, validMaxDate?.year, validMaxDate?.month]);
  const dayValues = useMemo(() => {
    let lastDay = daysInMonth(year, month);
    if (validMaxDate && year === validMaxDate.year && month === validMaxDate.month) {
      lastDay = Math.min(lastDay, validMaxDate.day);
    }
    return Array.from({ length: lastDay }, (_, index) => pad2(index + 1));
  }, [year, month, validMaxDate?.year, validMaxDate?.month, validMaxDate?.day]);

  function normalizeParts(nextYear: number, nextMonth: number, nextDay: number) {
    const safeYear = clamp(nextYear, minYear, maxYear);
    let safeMonth = clamp(nextMonth, 1, 12);
    if (validMaxDate && safeYear === validMaxDate.year) {
      safeMonth = Math.min(safeMonth, validMaxDate.month);
    }
    let safeDay = clamp(nextDay, 1, daysInMonth(safeYear, safeMonth));
    if (validMaxDate && safeYear === validMaxDate.year && safeMonth === validMaxDate.month) {
      safeDay = Math.min(safeDay, validMaxDate.day);
    }
    return { year: safeYear, month: safeMonth, day: safeDay };
  }

  function setParts(nextYear: number, nextMonth: number, nextDay: number) {
    const safe = normalizeParts(nextYear, nextMonth, nextDay);
    setYear(safe.year);
    setMonth(safe.month);
    setDay(safe.day);
  }

  function openPicker() {
    if (disabled) return;
    const initial = parseYmd(value || defaultValue);
    setParts(initial.year, initial.month, initial.day);
    setOpen(true);
  }

  function commit() {
    onChange(ymd(year, month, day));
    setOpen(false);
  }

  const selectedDate = ymd(year, month, day);
  const displayValue = value ? displayYmd(value.slice(0, 10)) : "";

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <Pressable
        onPress={openPicker}
        disabled={disabled}
        style={[styles.field, !!error && styles.fieldError, disabled && styles.fieldDisabled]}
        accessibilityRole="button"
        accessibilityLabel={(label || "Chọn ngày") + ", " + (displayValue || "chưa chọn")}
      >
        <View style={styles.fieldIcon}>
          <Ionicons name="calendar-outline" size={21} color={disabled ? colors.muted : colors.primary} />
        </View>
        <Text style={[styles.value, !displayValue && styles.placeholder]} numberOfLines={1}>
          {displayValue || placeholder}
        </Text>
        {clearable && value ? (
          <Pressable
            onPress={(event) => {
              event.stopPropagation?.();
              onChange("");
            }}
            style={styles.clearBtn}
            accessibilityRole="button"
            accessibilityLabel="Xóa ngày"
          >
            <Ionicons name="close-circle" size={20} color={colors.muted} />
          </Pressable>
        ) : (
          <Ionicons name="chevron-down" size={18} color={colors.muted} />
        )}
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        {open ? (
          <View style={styles.overlay}>
            <View style={styles.modal}>
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleWrap}>
                  <Text style={styles.modalTitle}>{label || "Chọn ngày"}</Text>
                  <Text style={styles.modalSubtitle}>Cuộn từng cột để chọn ngày, tháng và năm</Text>
                </View>
                <Pressable onPress={() => setOpen(false)} style={styles.closeBtn} accessibilityLabel="Đóng">
                  <Ionicons name="close" size={22} color={colors.text} />
                </Pressable>
              </View>

              <View style={styles.previewBox}>
                <Text style={styles.previewCaption}>NGÀY ĐÃ CHỌN</Text>
                <Text style={styles.previewText}>{pad2(day) + "/" + pad2(month) + "/" + year}</Text>
              </View>

              <View style={styles.wheelsRow}>
                <WheelColumn
                  label="NGÀY"
                  values={dayValues}
                  selected={pad2(day)}
                  onSelect={(next) => setParts(year, month, Number(next))}
                />
                <WheelColumn
                  label="THÁNG"
                  values={monthValues}
                  selected={pad2(month)}
                  onSelect={(next) => setParts(year, Number(next), day)}
                  formatValue={(item) => "Tháng " + item}
                />
                <WheelColumn
                  label="NĂM"
                  values={yearValues}
                  selected={String(year)}
                  onSelect={(next) => setParts(Number(next), month, day)}
                />
              </View>

              {validMaxDate ? (
                <Text style={styles.helperText}>Ngày chọn không được vượt quá ngày hiện tại.</Text>
              ) : null}

              <View style={styles.actions}>
                <Button variant="ghost" onPress={() => setOpen(false)} style={{ flex: 1 }}>
                  Hủy
                </Button>
                <Button onPress={commit} style={{ flex: 1 }}>
                  Xác nhận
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
    minHeight: 56,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  fieldIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  fieldError: { borderColor: colors.danger },
  fieldDisabled: { opacity: 0.6, backgroundColor: colors.surface2 },
  value: { ...typography.body, color: colors.text, flex: 1, fontWeight: "800", fontSize: 18 },
  placeholder: { color: colors.muted, fontWeight: "600" },
  clearBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  error: { color: colors.danger, fontSize: 13, fontWeight: "600", marginTop: 4 },
  overlay: { flex: 1, backgroundColor: "rgba(19,42,33,0.42)", justifyContent: "center", padding: spacing.md },
  modal: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm },
  modalTitleWrap: { flex: 1, paddingRight: spacing.sm },
  modalTitle: { ...typography.h2, color: colors.text },
  modalSubtitle: { ...typography.caption, color: colors.muted, marginTop: 3 },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: colors.surface2 },
  previewBox: { alignItems: "center", paddingVertical: spacing.md, marginBottom: spacing.md, backgroundColor: colors.primarySoft, borderRadius: 16 },
  previewCaption: { ...typography.caption, color: colors.primaryDark, fontWeight: "800", letterSpacing: 1 },
  previewText: { color: colors.primaryDark, fontSize: 32, fontWeight: "900", letterSpacing: 0.5, marginTop: 3 },
  wheelsRow: { flexDirection: "row", gap: spacing.xs, marginBottom: spacing.sm },
  wheelColumn: { flex: 1, minWidth: 0, alignItems: "center" },
  wheelLabel: { ...typography.caption, color: colors.muted, fontWeight: "900", letterSpacing: 0.8, marginBottom: spacing.xs },
  wheelViewport: { width: "100%", height: WHEEL_ITEM_HEIGHT * 5, overflow: "hidden", borderRadius: 14, backgroundColor: "rgba(237,245,240,0.38)" },
  wheelSelection: {
    position: "absolute",
    top: WHEEL_ITEM_HEIGHT * 2,
    left: 4,
    right: 4,
    height: WHEEL_ITEM_HEIGHT,
    borderRadius: 11,
    backgroundColor: "rgba(130,182,162,0.09)",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "rgba(71,124,105,0.55)",
  },
  wheelContent: { paddingVertical: WHEEL_ITEM_HEIGHT * 2 },
  wheelItem: { height: WHEEL_ITEM_HEIGHT, alignItems: "center", justifyContent: "center", zIndex: 2 },
  wheelItemText: { color: colors.muted, fontSize: 18, fontWeight: "700" },
  wheelItemTextSelected: { color: colors.primaryDark, fontSize: 21, fontWeight: "900" },
  helperText: { ...typography.caption, color: colors.muted, textAlign: "center", marginTop: spacing.xs },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
});
