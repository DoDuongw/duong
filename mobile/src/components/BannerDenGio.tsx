import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import { Text } from './Chu';
import { router } from 'expo-router';
import { useDueReminder } from '../hooks/useNhacLieu';
import { notifyDoseNowLocal, scheduleLocalWellnessCheck } from '../services/nhac_cuc_bo';
import { confirmDose, newClientRequestId } from '../services/diem_cuoi';
import { useAuth } from '../hooks/useXacThuc';
import { formatTime } from '../utils/ngay_gio';
import { spacing, typography } from '../theme';
import { Button } from './Nut';

import * as Speech from 'expo-speech';

// speakDueReminder: đọc thông báo đến giờ bằng giọng Việt (ưu tiên giọng có sẵn), bỏ qua lỗi TTS.
async function speakDueReminder(message: string) {
  try {
    // Dừng lời nói cũ trước khi đọc nội dung mới.
    Speech.stop();
    // Try to pick a Vietnamese voice when available (improves laptop/browser TTS)
    let voice: string | undefined;
    try {
      // Tìm giọng tiếng Việt trong danh sách giọng mà thiết bị hỗ trợ.
      const voices = await Speech.getAvailableVoicesAsync?.();
      const vi = (voices || []).find((v: any) =>
        /vi|vietnam/i.test(String(v?.language || v?.identifier || v?.name || '')),
      );
      if (vi?.identifier) voice = vi.identifier;
    } catch {}
    // Đọc câu nhắc với ngôn ngữ vi-VN, tốc độ 0.95.
    Speech.speak(message, { language: 'vi-VN', voice, rate: 0.95, pitch: 1.0 } as any);
  } catch {
    // no-op
    // Không làm gián đoạn luồng nhắc liều nếu thiết bị không hỗ trợ đọc tiếng nói.
  }
}

// Component/H?m DueBanner: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export function DueBanner({ enabled = true }: { enabled?: boolean }) {
  const { timezone } = useAuth();
  const { due, dismiss, reload } = useDueReminder(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const announcedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!due?.id) return;
    if (announcedRef.current === due.id) return;
    announcedRef.current = due.id;
    const name = due.ten_thuoc ? `, ${due.ten_thuoc}` : '';
    const course = due.lieu_trinh?.nhan ? `. ${due.lieu_trinh.nhan} của liệu trình` : '';
    void speakDueReminder(`Đến giờ uống thuốc${name}${course}. Vui lòng kiểm tra và xác nhận.`);
    // Bắn thông báo nổi local ngay khi đến giờ (kể cả đang treo app/mở app).
    void notifyDoseNowLocal(due);
  }, [due, due?.id, due?.ten_thuoc]);

  if (!due) return null;

  async function confirm() {
    if (!due) return;
    setBusy(true);
    setError(null);
    try {
      await confirmDose(due.id, newClientRequestId());
      void scheduleLocalWellnessCheck(due).catch(() => {});
      dismiss(due.id);
      reload();
    } catch (e: any) {
      setError(e?.message || 'Không gửi được, thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <Text style={styles.title}>⏰ Đến giờ uống thuốc</Text>
      <View style={styles.bodyRow}>
        {due.anh_url ? <Image source={{ uri: due.anh_url }} style={styles.thumb} /> : null}
        <Text style={styles.body}>
          <Text style={styles.bold}>{formatTime(due.thoi_gian_du_kien, timezone)}</Text> - {due.ten_thuoc ?? 'Thuốc'}
          {due.lieu_luong ? ` - ${due.lieu_luong}` : ''}
          {due.lieu_trinh?.nhan ? ` • ${due.lieu_trinh.nhan}` : ''}
        </Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Button size="md" loading={busy} disabled={busy} onPress={() => void confirm()} style={{ flex: 1 }}>
          Đã uống
        </Button>
        <Button
          size="md"
          variant="secondary"
          disabled={busy}
          onPress={() => router.push(`/lan_uong/${due.id}?returnTo=${encodeURIComponent('/(tabs)')}` as any)}
          style={{ flex: 1 }}
        >
          Chi tiết
        </Button>
        <Button size="md" variant="ghost" disabled={busy} onPress={() => dismiss(due.id)} style={{ flex: 1 }}>
          Để sau
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#fffbeb',
    borderBottomWidth: 1,
    borderBottomColor: '#fcd34d',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  title: { ...typography.body, fontWeight: '800', color: '#92400e' },
  bodyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  thumb: { width: 36, height: 36, borderRadius: 8, backgroundColor: '#fde68a' },
  body: { ...typography.bodySm, color: '#78350f', flex: 1 },
  bold: { fontWeight: '800' },
  error: { ...typography.caption, color: '#b91c1c', marginTop: 2 },
  actions: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm },
});
