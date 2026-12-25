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

// StateView: khung hiển thị trạng thái loading/error/empty theo các props state, message, hint, emptyIcon, onRetry.
export function StateView({
  state,
  message,
  hint,
  emptyIcon,
  onRetry,
}: StateViewProps) {
  // Đang tải: hiển thị vòng xoay kèm lời nhắn chờ.
  if (state === 'loading') {
    return (
      <View style={styles.center}>
        <View style={styles.loaderCircle}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
        <Text style={styles.loadingTitle}>Đang tải dữ liệu</Text>
        <Text style={styles.muted}>Vui lòng chờ trong giây lát.</Text>
      </View>
    );
  }

  // Có lỗi: hiện biểu tượng "!", message/hint và nút Thử tải lại nếu có onRetry.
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

  // Không có dữ liệu: hiện icon (mặc định 🌿) và lời nhắn message/hint.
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

  // Trạng thái không khớp thì không render gì.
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
  loaderCircle: {
    width: 58,
    height: 58,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
    marginBottom: spacing.xs,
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
    fontWeight: '900',
  },
  emptyIcon: {
    fontSize: 28,
  },
  title: {
    ...typography.h2,
    color: colors.text,
    textAlign: 'center',
  },
  loadingTitle: {
    ...typography.body,
    color: colors.text,
    fontWeight: '800',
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