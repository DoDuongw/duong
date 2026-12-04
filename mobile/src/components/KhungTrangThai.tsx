import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { colors, spacing, typography, radius } from '../theme';
import { Button } from './Nut';
import { Text } from './Chu';

interface StateViewProps {
  state: 'loading' | 'error' | 'empty';
  message?: string;
  hint?: string;
  emptyIcon?: string;
  onRetry?: () => void;
}

export function StateView({
  state,
  message,
  hint,
  emptyIcon,
  onRetry,
}: StateViewProps) {
  if (state === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Đang tải dữ liệu…</Text>
      </View>
    );
  }

  if (state === 'error') {
    return (
      <View style={styles.center}>
        <View style={[styles.iconCircle, styles.errorCircle]}>
          <Text style={styles.icon}>!</Text>
        </View>
        <Text style={styles.title}>Đã xảy ra lỗi</Text>
        {message ? <Text style={styles.muted}>{message}</Text> : null}
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        {onRetry ? (
          <Button onPress={onRetry} style={styles.btn}>
            Thử tải lại
          </Button>
        ) : null}
      </View>
    );
  }

  if (state === 'empty') {
    return (
      <View style={styles.center}>
        <View style={styles.iconCircle}>
          <Text style={styles.emptyIcon}>{emptyIcon || '🌿'}</Text>
        </View>
        <Text style={styles.title}>{message || 'Chưa có dữ liệu'}</Text>
        {hint ? <Text style={styles.muted}>{hint}</Text> : null}
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginVertical: spacing.md,
  },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: radius.full,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  errorCircle: {
    backgroundColor: colors.dangerSoft,
  },
  icon: {
    color: colors.danger,
    fontSize: 30,
    fontWeight: '800',
  },
  emptyIcon: {
    fontSize: 28,
  },
  title: {
    ...typography.h2,
    color: colors.text,
    textAlign: 'center',
  },
  loadingText: {
    ...typography.body,
    color: colors.muted,
  },
  muted: {
    ...typography.bodySm,
    color: colors.muted,
    textAlign: 'center',
  },
  hint: {
    ...typography.bodySm,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  btn: {
    marginTop: spacing.md,
  },
});
