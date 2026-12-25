import { Text as RNText, TextProps, StyleSheet, StyleProp, TextStyle } from 'react-native';
import { colors, typography } from '../theme';
import { useFontScale } from '../store/co_chu';

interface Props extends TextProps {
  strong?: boolean;
  muted?: boolean;
  as?: any;
}

// scaleTextStyle: nhân fontSize và lineHeight với hệ số m để phóng to chữ theo cài đặt.
function scaleTextStyle(style: StyleProp<TextStyle>, m: number): StyleProp<TextStyle> {
  // Không cần xử lý khi hệ số bằng 1 hoặc không có style.
  if (m === 1 || !style) return style;
  const flat = StyleSheet.flatten(style);
  if (!flat) return style;
  const out: any = { ...flat };
  // Chỉ co giãn các kích thước được khai báo bằng số.
  if (typeof out.fontSize === 'number') out.fontSize = Math.round(out.fontSize * m);
  if (typeof out.lineHeight === 'number') out.lineHeight = Math.round(out.lineHeight * m);
  return out as TextStyle;
}

// Text: thành phần chữ dùng chung, hỗ trợ strong, muted và tự co giãn theo cỡ chữ cài đặt.
export function Text({ strong, muted, style, children, ...props }: Props) {
  // Lấy hệ số phóng to chữ từ cài đặt cỡ chữ.
  const { multiplier } = useFontScale();
  // Ghép style cơ bản, style đậm/mờ và style do nơi gọi truyền vào.
  const combined = [styles.base, strong && styles.strong, muted && styles.muted, style];
  // Áp dụng cỡ chữ đã co giãn trước khi render.
  return (
    <RNText style={scaleTextStyle(combined as any, multiplier)} {...props}>
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  base: {
    ...typography.body,
    color: colors.text,
  },
  strong: {
    fontWeight: '700',
  },
  muted: {
    color: colors.muted,
  },
});

