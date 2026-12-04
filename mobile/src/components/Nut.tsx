import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  TouchableOpacityProps,
  ActivityIndicator,
} from 'react-native';
import { colors, radius, spacing, typography } from '../theme';
import { useFontScale } from '../store/co_chu';

interface ButtonProps extends TouchableOpacityProps {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
  children: React.ReactNode;
}

/** Keep plain text children safe inside React Native touchables. */
function renderChildren(children: React.ReactNode, textStyle: any): React.ReactNode {
  if (children == null || typeof children === 'boolean') return null;

  if (typeof children === 'string' || typeof children === 'number') {
    return <Text style={textStyle}>{children}</Text>;
  }

  if (Array.isArray(children)) {
    return children.map((child, index) => {
      if (child == null || typeof child === 'boolean') return null;

      if (typeof child === 'string' || typeof child === 'number') {
        return <Text key={index} style={textStyle}>{child}</Text>;
      }

      return child;
    });
  }

  return children;
}

export function Button({
  variant = 'primary',
  size = 'lg',
  loading,
  block,
  disabled,
  children,
  style,
  ...props
}: ButtonProps) {
  const { multiplier } = useFontScale();
  const fontSize = Math.round((typography.body.fontSize ?? 18) * multiplier);
  const textStyle = [
    styles.text,
    styles[`${variant}Text` as const],
    { fontSize },
  ];

  const spinnerColor =
    variant === 'primary' || variant === 'danger' ? '#FFFFFF' : colors.primary;

  return (
    <TouchableOpacity
      style={[
        styles.base,
        styles[variant],
        styles[size],
        block && styles.block,
        (disabled || loading) && styles.disabled,
        style,
      ]}
      disabled={disabled || loading}
      activeOpacity={0.82}
      accessibilityRole="button"
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={spinnerColor} />
      ) : (
        renderChildren(children, textStyle)
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    paddingHorizontal: spacing.xl,
  },
  block: {
    alignSelf: 'stretch',
  },
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  danger: {
    backgroundColor: colors.danger,
  },
  md: {
    minHeight: 50,
  },
  lg: {
    minHeight: 58,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    ...typography.body,
    fontWeight: '700',
  },
  primaryText: {
    color: '#FFFFFF',
  },
  secondaryText: {
    color: colors.primaryDark,
  },
  ghostText: {
    color: colors.primaryDark,
  },
  dangerText: {
    color: '#FFFFFF',
  },
});
