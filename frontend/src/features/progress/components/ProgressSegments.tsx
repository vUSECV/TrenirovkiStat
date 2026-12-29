import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeStyles, type AppTheme } from '@/theme/theme';


type Props<T extends string> = {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
};

export default function ProgressSegments<T extends string>({ options, value, onChange }: Props<T>) {
  const styles = useThemeStyles(createStyles);
  return <View style={styles.group}>
    {options.map((option) => {
      const selected = option.value === value;
      return <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected }}
        style={[styles.button, selected && styles.selected]} onPress={() => onChange(option.value)}>
        <Text style={[styles.label, selected && styles.selectedLabel]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  group: { flexDirection: 'row', gap: 4, padding: 4, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 15, backgroundColor: theme.colors.surfaceMuted },
  button: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, paddingHorizontal: 8, paddingVertical: 5 },
  selected: { backgroundColor: theme.colors.primary },
  label: { color: theme.colors.textSecondary, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  selectedLabel: { color: theme.colors.onPrimary },
});
