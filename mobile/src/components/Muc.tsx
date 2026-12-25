import { View, StyleSheet } from 'react-native';
import { Card } from './The';
import { Text } from './Chu';
import { colors, spacing, typography, radius } from '../theme';

interface SectionProps {
  title: string;
  icon?: string;
  description?: string;
  children: React.ReactNode;
}

// Section: nhóm nội dung trong Card với tiêu đề, icon tùy chọn và mô tả ngắn.
export function Section({ title, icon, description, children }: SectionProps) {
  // Hiện đầu mục có đường kẻ ngăn cách rồi mới render các children bên dưới.
  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          {icon ? (
            <View style={styles.iconWrap}>
              <Text style={styles.icon}>{icon}</Text>
            </View>
          ) : null}
          <View style={styles.headingCopy}>
            <Text style={styles.title}>{title}</Text>
            {description ? <Text style={styles.description}>{description}</Text> : null}
          </View>
        </View>
      </View>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 20,
  },
  headingCopy: {
    flex: 1,
  },
  title: {
    ...typography.h3,
    color: colors.text,
    fontWeight: '900',
  },
  description: {
    ...typography.caption,
    color: colors.muted,
    marginTop: 2,
    lineHeight: 19,
  },
});