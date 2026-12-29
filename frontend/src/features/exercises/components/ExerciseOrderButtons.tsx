import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeStyles, type AppTheme } from '@/theme/theme';


export default function ExerciseOrderButtons({ name, index, count, disabled, onMove }: {
  name: string;
  index: number;
  count: number;
  disabled: boolean;
  onMove: (direction: -1 | 1) => void;
}) {
  const styles = useThemeStyles(createStyles);
  if (count < 2) return null;

  return <View style={styles.row}>
    {([-1, 1] as const).map((direction) => {
      const target = index + direction;
      const unavailable = disabled || target < 0 || target >= count;
      return <Pressable key={direction} accessibilityRole="button" disabled={unavailable}
        accessibilityLabel={`Переместить «${name}» ${direction === -1 ? 'вверх' : 'вниз'}`}
        style={({ pressed }) => [styles.button, (pressed || unavailable) && styles.dimmed]}
        onPress={() => onMove(direction)}>
        <Text style={styles.arrow}>{direction === -1 ? '↑' : '↓'}</Text>
      </Pressable>;
    })}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border },
  arrow: { color: theme.colors.primary, fontSize: 19 },
  dimmed: { opacity: 0.4 },
});
