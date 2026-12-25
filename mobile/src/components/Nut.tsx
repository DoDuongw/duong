import React from 'react';
import { TouchableOpacity, Text, StyleSheet, TouchableOpacityProps, ActivityIndicator } from 'react-native';
import { colors, radius, spacing, typography } from '../theme';
import { useFontScale } from '../store/co_chu';

interface ButtonProps extends TouchableOpacityProps {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
  children: React.ReactNode;
}

// renderChildren: bọc chuỗi/số trong children bằng Text để áp cỡ chữ, giữ nguyên component con.
function renderChildren(children: React.ReactNode, textStyle: any): React.ReactNode {
  // Bỏ qua giá trị rỗng hoặc boolean.
  if (children == null || typeof children === 'boolean') return null;
  // Chữ/số đơn lẻ được bọc bằng Text theo style truyền vào.
  if (typeof children === 'string' || typeof children === 'number') return <Text style={textStyle}>{children}</Text>;
  // Với mảng: bọc từng đoạn chữ/số, giữ nguyên các phần tử React.
  if (Array.isArray(children)) {
    return children.map((child, index) => {
      if (child == null || typeof child === 'boolean') return null;
      if (typeof child === 'string' || typeof child === 'number') return <Text key={index} style={textStyle}>{child}</Text>;
      return child;
    });
  }
  return children;
}

// Button: nút bấm với variant primary/secondary/ghost/danger, size md/lg, hỗ trợ loading và block.
export function Button({ variant = 'primary', size = 'lg', loading, block, disabled, children, style, ...props }: ButtonProps) {
  // Lấy hệ số phóng to chữ từ cài đặt cỡ chữ.
  const { multiplier } = useFontScale();
  // Tính cỡ chữ động theo hệ số phóng to.
  const fontSize = Math.round((typography.body.fontSize ?? 18) * multiplier);
  // Ghép style chữ chung, style theo biến thể và cỡ chữ vừa tính.
  const textStyle = [styles.text, styles[`${variant}Text` as const], { fontSize }];
  // Spinner trắng trên nền đậm (primary/danger), xanh lá trên nền nhạt.
  const spinnerColor = variant === 'primary' || variant === 'danger' ? '#FFFFFF' : colors.primary;

  // Vô hiệu hóa khi disabled hoặc loading; khi loading hiện ActivityIndicator thay children.
  return (
    <TouchableOpacity
      style={[styles.base, styles[variant], styles[size], block && styles.block, (disabled || loading) && styles.disabled, style]}
      disabled={disabled || loading}
      activeOpacity={0.82}
      accessibilityRole="button"
      {...props}
    >
      {loading ? <ActivityIndicator color={spinnerColor} /> : renderChildren(children, textStyle)}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingHorizontal: spacing.xl },
  block: { alignSelf: 'stretch' },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: colors.danger },
  md: { minHeight: 50 },
  lg: { minHeight: 58 },
  disabled: { opacity: 0.5 },
  text: { ...typography.body, fontWeight: '700' },
  primaryText: { color: '#FFFFFF' },
  secondaryText: { color: colors.primaryDark },
  ghostText: { color: colors.primaryDark },
  dangerText: { color: '#FFFFFF' },
});