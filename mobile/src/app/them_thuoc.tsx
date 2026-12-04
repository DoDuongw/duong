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
import { Card, Button, DateField, Input, Text, TimeField } from '../components';
import { colors, spacing, typography } from '../theme';
import { createMedication, uploadMedicationImage } from '../services/diem_cuoi';
import { todayYmd } from '../utils/ngay_gio';
import { validateMedicationForm } from '../utils/xac_thuc_du_lieu';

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

  async function pickAndUploadImage() {
    setImageError('');
    try {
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
      const downloadUrl = await uploadMedicationImage(uri);
      setImageUrl(downloadUrl);
    } catch (e: any) {
      setImageError(e?.message || 'Không tải ảnh lên được. Vui lòng thử lại.');
    } finally {
      setImageUploading(false);
    }
  }

  function updateTime(index: number, value: string) {
    setTimes((prev) => prev.map((t, i) => (i === index ? value : t)));
  }

  function addTime() {
    setTimes((prev) => [...prev, '20:00']);
  }

  function removeTime(index: number) {
    setTimes((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  }

  async function handleSave() {
    setError('');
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
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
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
