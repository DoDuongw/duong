import { View, ViewProps, StyleSheet } from 'react-native';
import { colors, radius, spacing, shadows } from '../theme';

// Card: khung thẻ bo góc dùng chung, nhận style và props của View, bọc nội dung children.
export function Card({ style, children, ...props }: ViewProps) {
  // Gộp style mặc định với style truyền vào để tùy chỉnh từng nơi dùng.
  return (
    <View style={[styles.card, style]} {...props}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.md,
    ...shadows.sm,
  },
});