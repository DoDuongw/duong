import { View, StyleSheet, Image } from 'react-native';
import { Text } from './Chu';
import type { DoseWithMedication } from '../types';
import { formatDate, formatTime } from '../utils/ngay_gio';
import { DOSE_STATUS_ICON, DOSE_STATUS_LABEL, RELATIVE_ALERT_AFTER_MINUTES, unconfirmedAlerts } from '../utils/trang_thai_lieu';
import { spacing, radius, typography } from '../theme';

interface Props {
  ownerName: string;
  timeZone: string;
  doses: DoseWithMedication[];
  date: string;
  today: string;
}

// RelativeUnconfirmedAlert: cảnh báo người thân chưa xác nhận liều quá hạn, nhận ownerName, timeZone, doses, date, today.
export function RelativeUnconfirmedAlert({ ownerName, timeZone, doses, date, today }: Props) {
  // Chỉ cảnh báo trong ngày hôm nay.
  if (date !== today) return null;
  // Lọc các liều chưa xác nhận quá số phút cho phép.
  const items = unconfirmedAlerts(doses);
  // Không hiển thị cảnh báo nếu không có liều nào quá hạn.
  if (items.length === 0) return null;

  // Chia số ít/số nhiều cho số lần uống trong câu cảnh báo.
  const noun = items.length === 1 ? '1 lần uống thuốc' : `${items.length} lần uống thuốc`;
  // Phân biệt đúng hành động: báo không thể uống / bỏ lỡ / hẹn nhắc lại / chưa xác nhận.
  const allCannotTake = items.every((d) => d.trang_thai === 'cannot_take');
  const allMissed = items.every((d) => d.trang_thai === 'missed');
  const actionText = allCannotTake ? 'báo không thể uống' : allMissed ? 'đã bỏ lỡ' : 'chưa xác nhận';
  // Nhãn thời gian: "hôm nay" hoặc ngày định dạng theo múi giờ.
  const when = date === today ? 'hôm nay' : formatDate(date, timeZone);

  // Hiện tối đa 4 liều kèm ảnh, giờ dự kiến, icon/nhãn trạng thái và lý do; các liều còn lại gộp thành một dòng.
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <Text style={styles.title}>
        ⚠️ {ownerName} {actionText} {noun} {when}
      </Text>
      <Text style={styles.hint}>
        Đã quá {RELATIVE_ALERT_AFTER_MINUTES} phút kể từ giờ dự kiến (hoặc giờ nhắc lại). Hãy liên hệ để nhắc.
      </Text>
      <View style={styles.list}>
        {/* Chỉ liệt kê 4 liều đầu; với cannot_take thì nối thêm lý do không uống */}
        {items.slice(0, 4).map((dose) => (
          <View key={dose.id} style={styles.item}>
            {dose.anh_url ? <Image source={{ uri: dose.anh_url }} style={styles.thumb} /> : null}
            <Text style={styles.itemText}>
              {DOSE_STATUS_ICON[dose.trang_thai] || ''} {dose.ten_thuoc ?? 'Thuốc'} — {formatTime(dose.thoi_gian_du_kien, timeZone)} · {DOSE_STATUS_LABEL[dose.trang_thai]}
              {dose.trang_thai === 'cannot_take' && dose.ly_do_khong_uong ? ` · ${dose.ly_do_khong_uong}` : ''}
            </Text>
          </View>
        ))}
        {/* Nếu còn quá 4 liều thì hiển thị số liều chưa được liệt kê */}
        {items.length > 4 ? <Text style={styles.more}>…và {items.length - 4} lần khác</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  title: { ...typography.body, fontWeight: '800', color: '#92400e' },
  hint: { ...typography.bodySm, color: '#92400e', marginTop: 4 },
  list: { marginTop: spacing.xs },
  item: { paddingVertical: 2, flexDirection: 'row', alignItems: 'center', gap: 8 },
  thumb: { width: 28, height: 28, borderRadius: 6, backgroundColor: '#fde68a' },
  itemText: { ...typography.bodySm, color: '#78350f', fontWeight: '600', flex: 1 },
  more: { ...typography.bodySm, color: '#92400e', marginTop: 2 },
});
