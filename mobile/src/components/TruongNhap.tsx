import { TextInput, TextInputProps, StyleSheet } from 'react-native';
import { colors, radius, spacing, typography } from '../theme';
import { useFontScale } from '../store/co_chu';

// Input: ô nhập liệu TextInput dùng chung, nhận toàn bộ TextInputProps từ nơi gọi.
export function Input(props: TextInputProps) {
  // Lấy hệ số phóng to chữ từ cài đặt cỡ chữ.
  const { multiplier } = useFontScale();
  // Co giãn cỡ chữ và chiều cao dòng theo hệ số đó.
  const fontSize = Math.round((typography.body.fontSize ?? 18) * multiplier);
  const lineHeight = Math.round((typography.body.lineHeight ?? 28) * multiplier);
  // Gộp style mặc định, cỡ chữ động và style truyền vào; placeholder/selection lấy từ theme.
  return (
    <TextInput
      style={[styles.input, { fontSize, lineHeight }, props.style]}
      placeholderTextColor={colors.muted}
      selectionColor={colors.primary}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    width: '100%', minHeight: 56, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, color: colors.text,
  },
});