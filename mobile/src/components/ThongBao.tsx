import { View, StyleSheet } from 'react-native';
import { Text } from './Chu';
import { colors, spacing, radius, typography } from '../theme';

interface NoticeProps {
  tone?: 'success' | 'error' | 'info' | 'warning';
  icon?: string | false;
  children: React.ReactNode;
}

// Notice: hộp thông báo trong card, nhận tone (success/error/info/warning), icon và children.
export function Notice({ tone = 'info', icon, children }: NoticeProps) {
  // Bảng màu viền/nền/chữ ứng với từng mức thông báo.
  const toneStyles = {
    success: { borderColor: '#C9E4D2', backgroundColor: colors.successSoft, textColor: '#315B43' },
    error: { borderColor: '#F0CECE', backgroundColor: colors.dangerSoft, textColor: '#8F3838' },
    info: { borderColor: '#C9E0D4', backgroundColor: colors.primarySoft, textColor: colors.primaryDark },
    warning: { borderColor: '#EBDDBF', backgroundColor: colors.warningSoft, textColor: colors.warning },
  };
  // Chọn bảng màu theo tone hiện tại.
  const currentTone = toneStyles[tone];

  // Mặc định hiện icon ℹ️, ẩn icon khi truyền icon={false}.
  return (
    <View style={[styles.notice, { borderColor: currentTone.borderColor, backgroundColor: currentTone.backgroundColor }]}>
      {icon !== false ? <Text style={styles.icon}>{icon === undefined ? 'ℹ️' : icon}</Text> : null}
      <Text style={[styles.text, { color: currentTone.textColor }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, marginBottom: spacing.md },
  icon: { fontSize: 18 },
  text: { ...typography.bodySm, flex: 1 },
});