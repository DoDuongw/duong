import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import type { StyleProp, TextInputProps, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import { useAuth } from "../hooks/useXacThuc";
import { Button, Card, Input, Text } from "../components";
import { colors, radius, spacing, typography } from "../theme";
import { updateProfile } from "../services/diem_cuoi";
import type { GioiTinh } from "../types";

type IconName = keyof typeof Ionicons.glyphMap;
type Tone = "ok" | "warn" | "danger" | "info";
interface HealthAlert { tone: Tone; icon: IconName; title: string; message: string; }

// Component/H?m parseOptionalNumber: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function parseOptionalNumber(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : NaN;
}
// Component/H?m formatUpdatedAt: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function formatUpdatedAt(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("vi-VN");
}
// Component/H?m calcAge: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function calcAge(ngaySinh?: string | null): number | null {
  if (!ngaySinh) return null;
  const d = new Date(ngaySinh);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age >= 0 && age <= 120 ? age : null;
}
// Component/H?m getBmi: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function getBmi(weightKg: number, heightCm: number): number | null {
  if (weightKg < 1 || weightKg > 500 || heightCm < 30 || heightCm > 250) return null;
  const h = heightCm / 100;
  return Math.round((weightKg / (h * h)) * 10) / 10;
}
// Component/H?m getBmiInfo: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function getBmiInfo(bmi: number): { label: string; tone: Tone } {
  if (bmi < 18.5) return { label: "Thiếu cân", tone: "warn" };
  if (bmi < 23) return { label: "Bình thường", tone: "ok" };
  if (bmi < 25) return { label: "Thừa cân nhẹ", tone: "warn" };
  if (bmi < 30) return { label: "Thừa cân / béo phì độ I", tone: "danger" };
  return { label: "Béo phì", tone: "danger" };
}
// Component/H?m parseBP: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function parseBP(raw: string): { sys: number; dia: number } | null {
  const m = raw.trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
  if (!m) return null;
  return { sys: Number(m[1]), dia: Number(m[2]) };
}
// Component/H?m buildAlerts: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function buildAlerts(input: { gender: GioiTinh | null; age: number | null; bmi: number | null; bp: { sys: number; dia: number } | null; heartRate: number | null; bloodSugar: number | null; }): HealthAlert[] {
  const alerts: HealthAlert[] = [];
  const { age, bmi, bp, heartRate, bloodSugar } = input;
  if (bmi != null) {
    if (bmi < 18.5) alerts.push({ tone: "warn", icon: "body-outline", title: `BMI ${bmi.toFixed(1)} - Thiếu cân`, message: "Chỉ số BMI hơi thấp. Bạn nên ăn đủ dinh dưỡng, theo dõi cân nặng và hỏi bác sĩ nếu sụt cân nhanh." });
    else if (bmi < 23) alerts.push({ tone: "ok", icon: "checkmark-circle-outline", title: `BMI ${bmi.toFixed(1)} - Bình thường`, message: "BMI đang ở mức phù hợp. Hãy duy trì ăn uống và vận động đều đặn." });
    else if (bmi < 25) alerts.push({ tone: "warn", icon: "alert-circle-outline", title: `BMI ${bmi.toFixed(1)} - Hơi cao`, message: "BMI hơi cao (ngưỡng tham khảo châu Á). Nên tăng vận động nhẹ và hạn chế đồ ngọt, nhiều dầu mỡ." });
    else alerts.push({ tone: "danger", icon: "warning-outline", title: `BMI ${bmi.toFixed(1)} - Cao`, message: "BMI đang cao. Bạn nên đi khám để được tư vấn cân nặng, chế độ ăn và kiểm tra thêm huyết áp, đường huyết." });
  }
  if (bp) {
    const { sys, dia } = bp;
    if (sys >= 140 || dia >= 90) alerts.push({ tone: "danger", icon: "heart-dislike-outline", title: `Huyết áp ${sys}/${dia} mmHg - Cao`, message: "Huyết áp đang cao. Hãy nghỉ ngơi, đo lại sau vài phút. Nếu vẫn cao hoặc có chóng mặt/đau đầu, nên đi gặp bác sĩ sớm." });
    else if (sys < 90 || dia < 60) alerts.push({ tone: "warn", icon: "trending-down-outline", title: `Huyết áp ${sys}/${dia} mmHg - Thấp`, message: "Huyết áp hơi thấp. Nếu có hoa mắt, mệt, chóng mặt khi đứng dậy, bạn nên theo dõi và hỏi bác sĩ." });
    else if (sys >= 130 || dia >= 85) alerts.push({ tone: "warn", icon: "alert-circle-outline", title: `Huyết áp ${sys}/${dia} mmHg - Hơi cao`, message: "Huyết áp ở mức hơi cao. Nên ăn nhạt, ngủ đủ, theo dõi thêm và kiểm tra định kỳ." });
    else alerts.push({ tone: "ok", icon: "checkmark-circle-outline", title: `Huyết áp ${sys}/${dia} mmHg - Ổn`, message: "Huyết áp đang trong khoảng tham khảo thường gặp." });
  }
  if (heartRate != null) {
    if (heartRate > 100) alerts.push({ tone: "danger", icon: "pulse-outline", title: `Nhịp tim ${heartRate} lần/phút - Nhanh`, message: "Nhịp tim đang cao lúc nghỉ. Nếu có đánh trống ngực hoặc khó thở, hãy đi khám sớm." });
    else if (heartRate < 60) alerts.push({ tone: "warn", icon: "pulse-outline", title: `Nhịp tim ${heartRate} lần/phút - Chậm`, message: "Nhịp tim hơi chậm. Có thể bình thường ở một số người, nhưng nếu mệt/chóng mặt thì nên hỏi bác sĩ." });
    else alerts.push({ tone: "ok", icon: "checkmark-circle-outline", title: `Nhịp tim ${heartRate} lần/phút - Ổn`, message: "Nhịp tim đang trong khoảng tham khảo phổ biến (60-100 lần/phút lúc nghỉ)." });
  }
  if (bloodSugar != null) {
    if (bloodSugar > 11) alerts.push({ tone: "danger", icon: "water-outline", title: `Đường huyết ${bloodSugar} mmol/L - Rất cao`, message: "Đường huyết rất cao. Bạn nên liên hệ bác sĩ để được kiểm tra và xử lý phù hợp." });
    else if (bloodSugar >= 7.1) alerts.push({ tone: "warn", icon: "water-outline", title: `Đường huyết ${bloodSugar} mmol/L - Cao`, message: "Đường huyết đang cao so với ngưỡng tham khảo. Nên đo lại đúng điều kiện (lúc đói/sau ăn) và đi khám nếu lặp lại." });
    else if (bloodSugar < 3.9) alerts.push({ tone: "danger", icon: "water-outline", title: `Đường huyết ${bloodSugar} mmol/L - Thấp`, message: "Đường huyết thấp có thể gây chóng mặt, run tay. Hãy bổ sung nhanh theo hướng dẫn và theo dõi sát." });
    else alerts.push({ tone: "ok", icon: "checkmark-circle-outline", title: `Đường huyết ${bloodSugar} mmol/L - Ổn`, message: "Đường huyết đang trong khoảng tham khảo phổ biến (kết quả còn phụ thuộc lúc đói/sau ăn)." });
  }
  if (age != null && age >= 60 && alerts.some(a => a.tone === "danger" || a.tone === "warn")) {
    alerts.push({ tone: "info", icon: "shield-checkmark-outline", title: "Nhắc nhở cho người cao tuổi", message: "Bạn từ 60 tuổi trở lên. Khi có chỉ số bất thường, hãy đo lại, ghi chú thời điểm đo và đi khám định kỳ để bác sĩ theo dõi an toàn." });
  }
  if (bmi != null && bp && bmi >= 25 && (bp.sys >= 130 || bp.dia >= 85)) {
    alerts.push({ tone: "warn", icon: "git-compare-outline", title: "Cần chú ý kết hợp", message: "BMI cao đi cùng huyết áp hơi cao/cao có thể liên quan tim mạch. Bạn nên đi khám để được tư vấn toàn diện." });
  }
  return alerts;
}

// Component/H?m toneStyle: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function toneStyle(tone: Tone) {
  switch (tone) {
    case "danger": return { bg: "#FEF2F2", border: "#FECACA", color: "#B91C1C", soft: "#FEE2E2" };
    case "warn": return { bg: "#FFFBEB", border: "#FDE68A", color: "#92400E", soft: "#FEF3C7" };
    case "ok": return { bg: "#F0FDF4", border: "#BBF7D0", color: "#166534", soft: "#DCFCE7" };
    default: return { bg: "#EFF6FF", border: "#BFDBFE", color: "#1D4ED8", soft: "#DBEAFE" };
  }
}

// Component/H?m SectionHeader: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function SectionHeader({ icon, title, subtitle }: { icon: IconName; title: string; subtitle: string }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionIcon}><Ionicons name={icon} size={20} color={colors.primary} /></View>
      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSubtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

// Component/H?m Metric: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function Metric({ label, value, unit, emptyHint, hint, tone }: { label: string; value: string; unit: string; emptyHint: string; hint?: string; tone?: Tone }) {
  const hasValue = value.trim().length > 0;
  const t = tone ? toneStyle(tone) : null;
  return (
    <View style={[styles.metricCard, t ? { borderColor: t.border, backgroundColor: t.bg } : null]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, !hasValue && styles.metricValueEmpty]} numberOfLines={1}>{hasValue ? value : "—"}</Text>
      <Text style={[styles.metricHint, t ? { color: t.color, fontWeight: "700" } : null]} numberOfLines={2}>{hasValue ? (hint || unit) : emptyHint}</Text>
    </View>
  );
}

// Component/H?m HealthField: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function HealthField({ icon, label, unit, value, onChangeText, placeholder, keyboardType = "default", style }: { icon: IconName; label: string; unit: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: TextInputProps["keyboardType"]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <View style={styles.fieldHeader}>
        <View style={styles.fieldLabelRow}><Ionicons name={icon} size={16} color={colors.primary} /><Text style={styles.fieldLabel}>{label}</Text></View>
        <Text style={styles.fieldUnit}>{unit}</Text>
      </View>
      <Input value={value} onChangeText={onChangeText} placeholder={placeholder} keyboardType={keyboardType} />
    </View>
  );
}

const GENDER_OPTIONS: { value: GioiTinh; label: string; icon: IconName }[] = [
  { value: "nam", label: "Nam", icon: "male-outline" },
  { value: "nu", label: "Nữ", icon: "female-outline" },
  { value: "khac", label: "Khác", icon: "person-outline" },
];

// Component/H?m HealthInfoScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function HealthInfoScreen() {
  const { profile, refreshProfile } = useAuth();
  const [gender, setGender] = useState<GioiTinh | null>(null);
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [bloodPressure, setBloodPressure] = useState("");
  const [heartRate, setHeartRate] = useState("");
  const [bloodSugar, setBloodSugar] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const info = profile?.thong_tin_suc_khoe;
    /* eslint-disable react-hooks/set-state-in-effect */
    setGender((info?.gioi_tinh as GioiTinh) || null);
    setWeight(info?.can_nang_kg != null ? String(info.can_nang_kg) : "");
    setHeight(info?.chieu_cao_cm != null ? String(info.chieu_cao_cm) : "");
    setBloodPressure(info?.huyet_ap || "");
    setHeartRate(info?.nhip_tim != null ? String(info.nhip_tim) : "");
    setBloodSugar(info?.duong_huyet != null ? String(info.duong_huyet) : "");
    setNotes(info?.ghi_chu || "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [profile]);

  const age = useMemo(() => calcAge(profile?.ngay_sinh), [profile?.ngay_sinh]);
  const weightNum = parseOptionalNumber(weight);
  const heightNum = parseOptionalNumber(height);
  const hrNum = parseOptionalNumber(heartRate);
  const sugarNum = parseOptionalNumber(bloodSugar);
  const bmi = useMemo(() => {
    if (weightNum == null || heightNum == null || Number.isNaN(weightNum) || Number.isNaN(heightNum)) return null;
    return getBmi(weightNum, heightNum);
  }, [weightNum, heightNum]);
  const bpParsed = useMemo(() => parseBP(bloodPressure), [bloodPressure]);
  const bmiInfo = bmi != null ? getBmiInfo(bmi) : null;
  const alerts = useMemo(() => buildAlerts({
    gender,
    age,
    bmi,
    bp: bpParsed,
    heartRate: hrNum != null && !Number.isNaN(hrNum) ? hrNum : null,
    bloodSugar: sugarNum != null && !Number.isNaN(sugarNum) ? sugarNum : null,
  }), [gender, age, bmi, bpParsed, hrNum, sugarNum]);

  const filledCount = [gender, weight, height, bloodPressure, heartRate, bloodSugar].filter((v) => (v ?? "").toString().trim().length > 0).length;
  const progressPercent = Math.round((filledCount / 6) * 100);
  const updatedAt = formatUpdatedAt(profile?.thong_tin_suc_khoe?.cap_nhat_luc);

  function goBack() { router.dismissTo("/(tabs)/ho_so"); }

  function validateNumber(label: string, raw: string, min: number, max: number, integer = false): number | null | undefined {
    const value = parseOptionalNumber(raw);
    if (value === null) return null;
    if (Number.isNaN(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      Alert.alert("Giá trị không hợp lệ", `${label} nên nằm trong khoảng ${min} - ${max}.`);
      return undefined;
    }
    return value;
  }

  async function saveHealthInfo() {
    const weightKg = validateNumber("Cân nặng", weight, 1, 500); if (weightKg === undefined) return;
    const heightCm = validateNumber("Chiều cao", height, 30, 250); if (heightCm === undefined) return;
    const heartRateValue = validateNumber("Nhịp tim", heartRate, 20, 250, true); if (heartRateValue === undefined) return;
    const bloodSugarValue = validateNumber("Đường huyết", bloodSugar, 0.5, 50); if (bloodSugarValue === undefined) return;
    const pressure = bloodPressure.trim();
    if (pressure && !/^\d{2,3}\s*\/\s*\d{2,3}$/.test(pressure)) {
      Alert.alert("Huyết áp không hợp lệ", "Vui lòng nhập theo dạng tâm thu/tâm trương, ví dụ 120/80.");
      return;
    }
    try {
      setSaving(true);
      await updateProfile({
        thong_tin_suc_khoe: {
          gioi_tinh: gender,
          can_nang_kg: weightKg,
          chieu_cao_cm: heightCm,
          huyet_ap: pressure ? pressure.replace(/\s+/g, "") : null,
          nhip_tim: heartRateValue,
          duong_huyet: bloodSugarValue,
          ghi_chu: notes.trim() || null,
        },
      });
      await refreshProfile?.();
      Alert.alert("Đã lưu thành công", "Thông tin sức khỏe của bạn đã được cập nhật.");
    } catch (e: any) {
      Alert.alert("Không thể lưu", e?.message || "Vui lòng thử lại sau.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>
            <Pressable onPress={goBack} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Quay lại hồ sơ" hitSlop={8}>
              <Ionicons name="chevron-back" size={20} color={colors.primary} />
              <Text style={styles.backText}>Hồ sơ</Text>
            </Pressable>
            <View style={styles.optionalPill}><Text style={styles.optionalText}>Không bắt buộc</Text></View>
          </View>

          <View style={styles.pageHeading}>
            <View style={styles.pageHeadingCopy}>
              <Text style={styles.eyebrow}>HỒ SƠ SỨC KHỎE</Text>
              <Text style={styles.pageTitle}>Tình trạng sức khỏe</Text>
              <Text style={styles.pageSub}>Nhập giới tính, độ tuổi và các chỉ số cơ bản. Ứng dụng sẽ gợi ý ngưỡng phù hợp và nhắc bạn khi có chỉ số cần chú ý.</Text>
            </View>
            <View style={styles.pageHeadingIcon}><Ionicons name="heart-outline" size={28} color={colors.primary} /></View>
          </View>

          <Card style={styles.overviewCard}>
            <View style={styles.overviewHeader}>
              <View style={styles.overviewIcon}><Ionicons name="heart-outline" size={22} color={colors.primary} /></View>
              <View style={styles.overviewHeading}>
                <Text style={[styles.overviewTitle, { color: "#FFFFFF" }]}>Tổng quan sức khỏe</Text>
                <Text style={[styles.overviewSub, { color: "#DCEBE2" }]}>{filledCount === 0 ? "Chưa cập nhật thông tin" : `${filledCount}/6 thông tin đã cập nhật`}</Text>
              </View>
            </View>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progressPercent}%` }]} /></View>
            <View style={styles.metricsGrid}>
              <Metric label="BMI" value={bmi != null ? bmi.toFixed(1) : ""} unit="kg/m²" hint={bmiInfo?.label} tone={bmiInfo?.tone} emptyHint="Cần cân nặng & chiều cao" />
              <Metric label="Huyết áp" value={bloodPressure} unit="mmHg" hint={bpParsed ? (bpParsed.sys >= 140 || bpParsed.dia >= 90 ? "Cao" : bpParsed.sys < 90 || bpParsed.dia < 60 ? "Thấp" : bpParsed.sys >= 130 || bpParsed.dia >= 85 ? "Hơi cao" : "Ổn") : undefined} tone={bpParsed ? (bpParsed.sys >= 140 || bpParsed.dia >= 90 ? "danger" : bpParsed.sys < 90 || bpParsed.dia < 60 ? "warn" : bpParsed.sys >= 130 || bpParsed.dia >= 85 ? "warn" : "ok") : undefined} emptyHint="Chưa cập nhật" />
              <Metric label="Nhịp tim" value={heartRate} unit="lần/phút" hint={hrNum != null && !Number.isNaN(hrNum) ? (hrNum > 100 ? "Nhanh" : hrNum < 60 ? "Chậm" : "Ổn") : undefined} tone={hrNum != null && !Number.isNaN(hrNum) ? (hrNum > 100 ? "danger" : hrNum < 60 ? "warn" : "ok") : undefined} emptyHint="Chưa cập nhật" />
              <Metric label="Đường huyết" value={bloodSugar} unit="mmol/L" hint={sugarNum != null && !Number.isNaN(sugarNum) ? (sugarNum > 11 ? "Rất cao" : sugarNum >= 7.1 ? "Cao" : sugarNum < 3.9 ? "Thấp" : "Ổn") : undefined} tone={sugarNum != null && !Number.isNaN(sugarNum) ? (sugarNum > 11 || sugarNum < 3.9 ? "danger" : sugarNum >= 7.1 ? "warn" : "ok") : undefined} emptyHint="Chưa cập nhật" />
            </View>
            <View style={styles.updatedRow}>
              <Ionicons name="time-outline" size={14} color="#DCEBE2" />
              <Text style={[styles.updatedText, { color: "#DCEBE2" }]}>{updatedAt ? `Cập nhật lần cuối: ${updatedAt}` : "Chưa lưu thông tin sức khỏe"}</Text>
            </View>
          </Card>

          <View style={styles.section}>
            <SectionHeader icon="person-outline" title="Thông tin cá nhân" subtitle="Giúp đánh giá chỉ số phù hợp hơn" />
            <Card style={styles.formCard}>
              <Text style={styles.fieldLabel}>Giới tính</Text>
              <View style={styles.genderRow}>
                {GENDER_OPTIONS.map((opt) => {
                  const active = gender === opt.value;
                  return (
                    <Pressable key={opt.value} onPress={() => setGender(opt.value)} style={[styles.genderChip, active && styles.genderChipActive]} accessibilityRole="button" accessibilityState={{ selected: active }}>
                      <Ionicons name={opt.icon} size={18} color={active ? colors.primaryDark : colors.muted} />
                      <Text style={[styles.genderChipText, active && styles.genderChipTextActive]}>{opt.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.ageRow}>
                <View style={styles.ageIcon}><Ionicons name="calendar-outline" size={18} color={colors.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.ageLabel}>Độ tuổi</Text>
                  <Text style={styles.ageValue}>{age != null ? `${age} tuổi` : "Chưa có ngày sinh"}</Text>
                  <Text style={styles.ageHint}>{age != null ? "Tự động tính từ ngày sinh trong hồ sơ." : "Hãy cập nhật ngày sinh ở mục Thông tin cá nhân để đánh giá phù hợp hơn."}</Text>
                </View>
              </View>
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader icon="alert-circle-outline" title="Nhắc nhở sức khỏe" subtitle="Gợi ý tham khảo từ chỉ số bạn nhập (không thay thế chẩn đoán của bác sĩ)" />
            {alerts.length === 0 ? (
              <Card style={styles.emptyAlertCard}>
                <Ionicons name="information-circle-outline" size={22} color={colors.muted} />
                <Text style={styles.emptyAlertText}>Nhập cân nặng, chiều cao, huyết áp, nhịp tim hoặc đường huyết để xem nhắc nhở phù hợp.</Text>
              </Card>
            ) : (
              <View style={{ gap: 10 }}>
                {alerts.map((a, idx) => {
                  const t = toneStyle(a.tone);
                  return (
                    <View key={`${a.title}-${idx}`} style={[styles.alertCard, { backgroundColor: t.bg, borderColor: t.border }]}>
                      <View style={[styles.alertIcon, { backgroundColor: t.soft }]}>
                        <Ionicons name={a.icon} size={18} color={t.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.alertTitle, { color: t.color }]}>{a.title}</Text>
                        <Text style={styles.alertMessage}>{a.message}</Text>
                      </View>
                    </View>
                  );
                })}
                <Text style={styles.disclaimer}>* Ngưỡng tham khảo phổ biến cho người lớn. Kết quả có thể khác tùy tình trạng bệnh nền, thuốc đang dùng và thời điểm đo. Khi có dấu hiệu bất thường, hãy liên hệ bác sĩ.</Text>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <SectionHeader icon="body-outline" title="Chỉ số cơ thể" subtitle="Nhập các thông tin cơ bản" />
            <Card style={styles.formCard}>
              <View style={styles.fieldRow}>
                <HealthField icon="barbell-outline" label="Cân nặng" unit="kg" value={weight} onChangeText={setWeight} placeholder="Ví dụ: 65" keyboardType="decimal-pad" style={styles.halfField} />
                <HealthField icon="resize-outline" label="Chiều cao" unit="cm" value={height} onChangeText={setHeight} placeholder="Ví dụ: 160" keyboardType="decimal-pad" style={styles.halfField} />
              </View>
              <HealthField icon="heart-outline" label="Huyết áp" unit="mmHg" value={bloodPressure} onChangeText={setBloodPressure} placeholder="Ví dụ: 120/80" keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"} />
              <HealthField icon="pulse-outline" label="Nhịp tim" unit="lần/phút" value={heartRate} onChangeText={setHeartRate} placeholder="Ví dụ: 75" keyboardType="number-pad" />
              <HealthField icon="water-outline" label="Đường huyết" unit="mmol/L" value={bloodSugar} onChangeText={setBloodSugar} placeholder="Ví dụ: 5.4" keyboardType="decimal-pad" />
              <View style={styles.infoRow}>
                <Ionicons name="information-circle-outline" size={16} color={colors.muted} />
                <Text style={styles.infoText}>Có thể bỏ trống nếu chưa có thông tin. Các cảnh báo chỉ là gợi ý tham khảo.</Text>
              </View>
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader icon="document-text-outline" title="Ghi chú sức khỏe" subtitle="Dị ứng, bệnh nền, thuốc đang dùng..." />
            <Card style={styles.notesCard}>
              <Input value={notes} onChangeText={setNotes} placeholder={"Ví dụ: Dị ứng penicillin\nTiền sử cao huyết áp\nĐang dùng thuốc huyết áp..."} multiline numberOfLines={5} maxLength={500} textAlignVertical="top" style={styles.notesInput} />
              <View style={styles.notesFooter}>
                <Text style={styles.notesHint}>Tối đa 500 ký tự</Text>
                <Text style={styles.notesCount}>{notes.length}/500</Text>
              </View>
            </Card>
          </View>

          <Button onPress={saveHealthInfo} loading={saving} disabled={saving} block style={styles.saveBtn}>Lưu thông tin sức khỏe</Button>
          <Text style={styles.saveHint}>Thông tin được lưu trong hồ sơ của bạn và có thể cập nhật lại bất cứ lúc nào.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scroll: { width: "100%", maxWidth: 820, alignSelf: "center", padding: 18, paddingBottom: 44 },
  pageHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, marginBottom: spacing.lg },
  pageHeadingCopy: { flex: 1 },
  eyebrow: { color: colors.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.2, marginBottom: 5 },
  pageHeadingIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm },
  backButton: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start", paddingVertical: 6, paddingRight: 8 },
  pressed: { opacity: 0.6 },
  backText: { ...typography.bodySm, fontWeight: "700", color: colors.primary },
  optionalPill: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 5 },
  optionalText: { fontSize: 11, lineHeight: 15, fontWeight: "700", color: colors.muted },
  pageTitle: { fontSize: 27, lineHeight: 35, fontWeight: "900", color: colors.text, marginBottom: 0 },
  pageSub: { ...typography.bodySm, color: colors.muted, lineHeight: 21, marginTop: 5, marginBottom: 0 },
  overviewCard: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark, padding: spacing.lg, marginBottom: spacing.xl, borderRadius: 22 },
  overviewHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  overviewIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  overviewHeading: { flex: 1 },
  overviewTitle: { ...typography.h3, color: colors.primaryDark },
  overviewSub: { ...typography.small, color: colors.muted, marginTop: 2 },
  progressTrack: { height: 6, borderRadius: radius.full, backgroundColor: "rgba(255,255,255,0.18)", overflow: "hidden", marginTop: spacing.md },
  progressFill: { height: 6, borderRadius: radius.full, backgroundColor: "#B7DCC8" },
  metricsGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.md },
  metricCard: { flexBasis: "45%", flexGrow: 1, minWidth: 130, minHeight: 94, backgroundColor: "rgba(255,255,255,0.98)", borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md },
  metricLabel: { fontSize: 12, lineHeight: 16, fontWeight: "700", color: colors.muted },
  metricValue: { fontSize: 22, lineHeight: 28, fontWeight: "800", color: colors.text, marginTop: 4 },
  metricValueEmpty: { color: colors.muted },
  metricHint: { fontSize: 11, lineHeight: 16, color: colors.muted, marginTop: 2 },
  updatedRow: { flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.18)", marginTop: spacing.md, paddingTop: spacing.md },
  updatedText: { ...typography.small, color: colors.muted, flex: 1 },
  section: { marginBottom: spacing.xl },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.md },
  sectionIcon: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  sectionHeading: { flex: 1 },
  sectionTitle: { ...typography.h3, color: colors.text },
  sectionSubtitle: { ...typography.small, color: colors.muted, marginTop: 2 },
  formCard: { padding: spacing.lg, gap: spacing.md, marginBottom: 0 },
  fieldRow: { flexDirection: "row", gap: spacing.md },
  halfField: { flex: 1 },
  fieldHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, marginBottom: 6 },
  fieldLabelRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  fieldLabel: { fontSize: 15, lineHeight: 20, fontWeight: "700", color: colors.text, flexShrink: 1 },
  fieldUnit: { fontSize: 11, lineHeight: 15, fontWeight: "700", color: colors.muted },
  infoRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: spacing.xs },
  infoText: { ...typography.small, color: colors.muted, flex: 1, lineHeight: 18 },
  notesCard: { padding: spacing.lg, marginBottom: 0 },
  notesInput: { minHeight: 120, paddingTop: spacing.md },
  notesFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.sm },
  notesHint: { ...typography.small, color: colors.muted },
  notesCount: { ...typography.small, fontWeight: "700", color: colors.muted },
  saveBtn: { marginTop: spacing.sm },
  saveHint: { ...typography.small, color: colors.muted, textAlign: "center", marginTop: spacing.sm, marginBottom: spacing.xl },
  genderRow: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  genderChip: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface2, minWidth: 96 },
  genderChipActive: { backgroundColor: colors.primarySoft, borderColor: "#A9D0BE" },
  genderChipText: { fontSize: 14, fontWeight: "700", color: colors.muted },
  genderChipTextActive: { color: colors.primaryDark },
  ageRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  ageIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  ageLabel: { fontSize: 12, color: colors.muted, fontWeight: "700" },
  ageValue: { fontSize: 18, fontWeight: "900", color: colors.text, marginTop: 2 },
  ageHint: { fontSize: 12, color: colors.muted, lineHeight: 18, marginTop: 4 },
  alertCard: { flexDirection: "row", gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, alignItems: "flex-start" },
  alertIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 1 },
  alertTitle: { fontSize: 14, fontWeight: "800", marginBottom: 4 },
  alertMessage: { fontSize: 13, lineHeight: 20, color: colors.text },
  emptyAlertCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  emptyAlertText: { flex: 1, fontSize: 13, lineHeight: 20, color: colors.muted },
  disclaimer: { fontSize: 11, lineHeight: 17, color: colors.muted, marginTop: 4, fontStyle: "italic" },
});
