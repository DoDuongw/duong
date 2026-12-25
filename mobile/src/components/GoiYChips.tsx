import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text } from './Chu';
import { colors, spacing, radius, typography } from '../theme';

export interface PresetChipItem {
  label: string;
  hint?: string;
}

// PresetChips: dãy nút gợi ý chọn nhanh (thời hạn liệu trình / khung giờ uống), nhận items, selectedIndex, onSelect, disabled.
export function PresetChips({
  label,
  items,
  selectedIndex = -1,
  onSelect,
  disabled = false,
}: {
  label?: string;
  items: PresetChipItem[];
  selectedIndex?: number;
  onSelect: (index: number) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row}>
        {items.map((item, idx) => {
          const active = idx === selectedIndex;
          return (
            <TouchableOpacity
              key={item.label}
              disabled={disabled}
              onPress={() => onSelect(idx)}
              activeOpacity={0.8}
              accessibilityRole="button"
              style={[styles.chip, active && styles.chipActive, disabled && styles.chipDisabled]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
              {item.hint ? (
                <Text style={[styles.chipHint, active && styles.chipHintActive]}>{item.hint}</Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.sm },
  label: { ...typography.bodySm, fontWeight: '700', color: colors.text, marginBottom: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    alignItems: 'center',
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  chipDisabled: { opacity: 0.5 },
  chipText: { ...typography.bodySm, fontWeight: '800', color: colors.text },
  chipTextActive: { color: colors.primary },
  chipHint: { ...typography.caption, color: colors.muted, marginTop: 1 },
  chipHintActive: { color: colors.primary },
});
