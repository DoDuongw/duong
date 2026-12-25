import { useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Card, Button, DateField, Input, PresetChips, Text, TimeField } from '../components';
import { colors, spacing, typography } from '../theme';
import { createMedication, uploadMedicationImage } from '../services/diem_cuoi';
import { todayYmd } from '../utils/ngay_gio';
import { DURATION_PRESETS, TIME_PRESETS, durationPresetRange } from '../utils/goi_y_lich_trinh';
import { validateMedicationForm } from '../utils/xac_thuc_du_lieu';

// MedicationNewScreen: form thêm thuốc mới (tên, liều, hướng dẫn, ảnh, ngày bắt đầu/kết thúc, nhiều giờ uống), validate rồi gọi POST /medications.
export default function MedicationNewScreen() {
  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [dosageText, setDosageText] = useState('');
  const [instructions, setInstructions] = useState('');
  const [startDate, setStartDate] = useState(todayYmd());
  const [endDate, setEndDate] = useState('');
  const [times, setTimes] = useState<string[]>(['08:00']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [imageUploading, setImageUploading] = useState(false);
  const [imageError, setImageError] = useState('');

  // pickAndUploadImage: xin quyền thư viện ảnh, chọn ảnh rồi tải lên POST /uploads/medication-image, lưu URL vào imageUrl; lỗi vào imageError.
  async function pickAndUploadImage() {
    setImageError('');
    try {
      // Xin quyền truy cập thư viện ảnh; nếu bị từ chối thì báo lỗi và dừng.
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setImageError('Cần quyền truy cập thư viện ảnh để chọn ảnh thuốc.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
        aspect: [4, 3],
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      setImageUploading(true);
      const uri = result.assets[0].uri;
      // Tải ảnh lên backend qua POST /uploads/medication-image và nhận URL công khai.
      const downloadUrl = await uploadMedicationImage(uri);
      setImageUrl(downloadUrl);
    } catch (e: any) {
      setImageError(e?.message || 'Không tải ảnh lên được. Vui lòng thử lại.');
    } finally {
      setImageUploading(false);
    }
  }

  // updateTime: cập nhật giờ uống tại vị trí index trong mảng times.
  function updateTime(index: number, value: string) {
    setTimes((prev) => prev.map((t, i) => (i === index ? value : t)));
  }

  // applyDurationPreset: chọn nhanh 1 tuần / 2 tuần / 1 tháng / 3 tháng / không hạn → tự điền ngày bắt đầu và kết thúc.
  function applyDurationPreset(index: number) {
    const days = DURATION_PRESETS[index]?.days ?? null;
    const range = durationPresetRange(days, startDate);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setFieldErrors((prev) => ({ ...prev, startDate: '', endDate: '' }));
  }

  // applyTimePreset: chọn nhanh lịch mẫu (Sáng, Sáng–Tối, 3 lần/ngày...) → tự điền sẵn các giờ uống.
  function applyTimePreset(index: number) {
    const preset = TIME_PRESETS[index];
    if (!preset) return;
    setTimes([...preset.times]);
    setFieldErrors((prev) => ({ ...prev, times: '' }));
  }

  // addTime: thêm một khung giờ uống mới mặc định '20:00'.
  function addTime() {
    setTimes((prev) => [...prev, '20:00']);
  }

  // removeTime: xóa giờ uống tại index, luôn giữ lại ít nhất 1 giờ.
  function removeTime(index: number) {
    setTimes((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  }

  // handleSave: chuẩn hóa giờ HH:mm, validate form (tên 1-200 ký tự, giờ hợp lệ/không trùng, ngày bắt đầu hợp lệ, ngày kết thúc >= bắt đầu), gọi POST /medications kèm lịch daily rồi dismissTo('/(tabs)/thuoc'); lỗi vào fieldErrors/error.
  async function handleSave() {
    setError('');
    // Đệm số 0 cho giờ 1 chữ số để đúng định dạng HH:mm.
    const normalizedTimes = times.map((t) => {
      const v = t.trim();
      return /^\d{1}:\d{2}$/.test(v) ? `0${v}` : v;
    });
    const found = validateMedicationForm({
      name,
      times: normalizedTimes,
      startDate: startDate.trim(),
      endDate: endDate.trim() || undefined,
    });
    setFieldErrors(found);
    // Dừng ngay nếu validate còn lỗi.
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      // Tạo thuốc và lịch lặp hằng ngày qua POST /medications.
      await createMedication({
        ten_thuoc: name.trim(),
        anh_url: imageUrl.trim() || undefined,
        lieu_luong: dosageText.trim() || undefined,
        huong_dan: instructions.trim() || undefined,
        ngay_bat_dau: startDate.trim(),
        ngay_ket_thuc: endDate.trim() || undefined,
        schedules: normalizedTimes.map((gio_uong) => ({ gio_uong, quy_tac_lap: 'daily' })),
      });
      // Tự động quay lại danh sách sau khi thêm thành công
      // Quay về danh sách thuốc; trên web bổ sung window.alert báo đã thêm.
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert('Đã thêm thuốc mới.');
        router.dismissTo('/(tabs)/thuoc');
      } else {
        router.dismissTo('/(tabs)/thuoc');
      }
    } catch (e: any) {
      setError(e?.message || 'Không thể thêm thuốc');
    } finally {
      setSaving(false);
    }
  }

  // Đánh dấu nút gợi ý đang khớp với giá trị người dùng đã chọn/điền tay.
  const selectedDurationIndex = DURATION_PRESETS.findIndex((p) =>
    p.days === null ? !endDate.trim() : endDate.trim() === durationPresetRange(p.days, startDate).endDate,
  );
  const selectedTimeIndex = TIME_PRESETS.findIndex(
    (p) => p.times.length === times.length && p.times.every((t, i) => t === times[i]),
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <TouchableOpacity onPress={() => router.dismissTo('/(tabs)/thuoc')} style={styles.backBtn} accessibilityRole="button">
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.title}>Thêm thuốc</Text>
            <View style={{ width: 40 }} />
          </View>

          <View style={styles.formIntro}>
            <View style={styles.formIntroIcon}>
              <MaterialCommunityIcons name="pill" size={25} color="#FFFFFF" />
            </View>
            <Text style={styles.formIntroTitle}>Thiết lập thuốc mới</Text>
            <Text style={styles.formIntroText}>Nhập thông tin thuốc và các khung giờ sử dụng để tạo lịch nhắc phù hợp.</Text>
          </View>

          <Card style={styles.card}>
            <View style={styles.cardHeading}>
              <View style={styles.cardStep}><Text style={styles.cardStepText}>01</Text></View>
              <View style={styles.cardHeadingCopy}>
                <Text style={styles.cardHeadingTitle}>Thông tin thuốc</Text>
                <Text style={styles.cardHeadingSub}>Tên thuốc, liều dùng và hướng dẫn</Text>
              </View>
            </View>
            <Text style={styles.label}>Tên thuốc <Text style={styles.req}>*</Text></Text>
            <Input value={name} onChangeText={setName} placeholder="Ví dụ: Thuốc huyết áp" />
            {fieldErrors.name ? <Text style={styles.error}>{fieldErrors.name}</Text> : null}

            <Text style={styles.label}>Liều dùng</Text>
            <Input value={dosageText} onChangeText={setDosageText} placeholder="Ví dụ: 1 viên/lần" />

            <Text style={styles.label}>Hướng dẫn</Text>
            <Input value={instructions} onChangeText={setInstructions} placeholder="Ví dụ: Uống sau ăn sáng" />

            <Text style={styles.label}>Ảnh thuốc (không bắt buộc)</Text>
            {imageUrl ? (
              <View style={styles.imagePreviewWrap}>
                <Image source={{ uri: imageUrl }} style={styles.imagePreview} resizeMode="cover" />
                <TouchableOpacity
                  onPress={() => setImageUrl('')}
                  style={styles.imageRemoveBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Xóa ảnh"
                >
                  <Ionicons name="close-circle" size={26} color={colors.danger} />
                </TouchableOpacity>
              </View>
            ) : null}
            <View style={styles.imageActions}>
              <Button
                variant="secondary"
                onPress={() => void pickAndUploadImage()}
                loading={imageUploading}
                disabled={imageUploading || saving}
                style={{ flex: 1 }}
              >
                {imageUrl ? 'Đổi ảnh' : 'Chọn ảnh'}
              </Button>
            </View>
            {imageError ? <Text style={styles.error}>{imageError}</Text> : null}
            <Text style={[styles.label, { marginTop: spacing.xs }]}>Hoặc dán đường dẫn ảnh</Text>
            <Input value={imageUrl} onChangeText={setImageUrl} placeholder="https://…" autoCapitalize="none" />

            <PresetChips
              label="Gợi ý thời hạn liệu trình (tự điền ngày bắt đầu – kết thúc)"
              items={DURATION_PRESETS}
              selectedIndex={selectedDurationIndex}
              onSelect={applyDurationPreset}
            />
            <DateField
              label="Ngày bắt đầu *"
              value={startDate}
              onChange={setStartDate}
              error={fieldErrors.startDate}
            />
            <DateField
              label="Ngày kết thúc"
              value={endDate}
              onChange={setEndDate}
              placeholder="Để trống nếu dùng không có hạn"
              error={fieldErrors.endDate}
              defaultValue={startDate}
              clearable
            />
          </Card>

          <Card style={styles.card}>
            <View style={styles.cardHeading}>
              <View style={styles.cardStep}><Text style={styles.cardStepText}>02</Text></View>
              <View style={styles.cardHeadingCopy}>
                <Text style={styles.cardHeadingTitle}>Lịch uống thuốc</Text>
                <Text style={styles.cardHeadingSub}>Thiết lập một hoặc nhiều giờ uống trong ngày</Text>
              </View>
            </View>
            <PresetChips
              label="Gợi ý khung giờ uống (chọn nhanh để set sẵn lịch)"
              items={TIME_PRESETS}
              selectedIndex={selectedTimeIndex}
              onSelect={applyTimePreset}
            />
            <View style={styles.timesHeader}>
              <Text style={styles.sectionTitle}>Giờ uống</Text>
              <TouchableOpacity onPress={addTime} style={styles.addTimeBtn}>
                <Ionicons name="add" size={18} color={colors.primary} />
                <Text style={styles.addTimeText}>Thêm giờ</Text>
              </TouchableOpacity>
            </View>
            {times.map((t, idx) => (
              <View key={idx} style={styles.timeRow}>
                <View style={{ flex: 1 }}>
                  <TimeField label={`Giờ ${idx + 1}`} value={t} onChange={(v) => updateTime(idx, v)} error={idx === 0 ? fieldErrors.times : null} />
                </View>
                {times.length > 1 ? (
                  <TouchableOpacity onPress={() => removeTime(idx)} style={styles.removeBtn} accessibilityLabel={`Xóa giờ ${idx + 1}`}>
                    <Ionicons name="trash-outline" size={20} color={colors.danger} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}

          </Card>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button onPress={handleSave} loading={saving} disabled={saving} style={styles.saveBtn}>
            Lưu thuốc
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 18, paddingBottom: 44 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, letterSpacing: -0.4 },
  card: { marginBottom: 15, borderRadius: 21, padding: 19 },
  formIntro: { backgroundColor: colors.primaryDark, borderRadius: 22, padding: 20, marginBottom: 17 },
  formIntroIcon: { width: 43, height: 43, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  formIntroTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  formIntroText: { color: '#DCEBE2', fontSize: 13, lineHeight: 20, marginTop: 5 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 14, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  cardStep: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cardStepText: { color: colors.primary, fontSize: 12, fontWeight: '900' },
  cardHeadingCopy: { flex: 1 },
  cardHeadingTitle: { color: colors.text, fontSize: 16, fontWeight: '900' },
  cardHeadingSub: { color: colors.muted, fontSize: 11, marginTop: 2 },
  label: { ...typography.bodySm, fontWeight: '700', color: colors.text, marginBottom: 6, marginTop: spacing.sm },
  req: { color: colors.danger },
  sectionTitle: { ...typography.body, fontWeight: '800', color: colors.text },
  timesHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  addTimeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addTimeText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  timeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  removeBtn: { padding: 10, marginTop: 30 },
  error: { color: colors.danger, marginBottom: spacing.sm, fontWeight: '600' },
  saveBtn: { marginTop: spacing.xs },
  imagePreviewWrap: { marginTop: spacing.xs, marginBottom: spacing.sm, alignSelf: 'flex-start' },
  imagePreview: { width: 140, height: 105, borderRadius: 12, backgroundColor: colors.bg },
  imageRemoveBtn: { position: 'absolute', top: -8, right: -8, backgroundColor: colors.surface, borderRadius: 13 },
  imageActions: { flexDirection: 'row', gap: spacing.sm },
});
