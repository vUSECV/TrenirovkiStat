import { Pressable, StyleSheet, Text, View } from 'react-native';

import { calendarWeeks, localDateKey } from '@/features/workouts/historyCalendar';
import { GlassFill } from '@/theme/Appearance';
import { useThemeStyles, type AppTheme } from '@/theme/theme';

const weekdayLabels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

type Props = {
  month: Date;
  selectedDay: string | null;
  counts: Map<string, number>;
  onShift: (direction: number) => void;
  onSelect: (key: string) => void;
};

export default function HistoryCalendar({ month, selectedDay, counts, onShift, onSelect }: Props) {
  const styles = useThemeStyles(createStyles);
  const title = month.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
  return <View style={styles.calendar}>
    <GlassFill kind="panel" />
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>{title.charAt(0).toUpperCase() + title.slice(1)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Предыдущий месяц" style={styles.arrow} onPress={() => onShift(-1)}><Text style={styles.arrowText}>‹</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Следующий месяц" style={styles.arrow} onPress={() => onShift(1)}><Text style={styles.arrowText}>›</Text></Pressable>
    </View>
    <View style={styles.row}>
      {weekdayLabels.map((day) => <Text key={day} style={styles.weekday}>{day}</Text>)}
    </View>
    {calendarWeeks(month).map((week, index) => <View key={index} style={styles.row}>
      {week.map((date, column) => {
        if (!date) return <View key={column} style={styles.cell} />;
        const key = localDateKey(date);
        const count = counts.get(key) ?? 0;
        const selected = selectedDay === key;
        return <Pressable key={column} accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={`${date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}. Тренировок: ${count}`}
          onPress={() => onSelect(key)} style={styles.cell}>
          <View style={[styles.day, count > 0 && styles.marked, selected && styles.selected]}>
            <Text style={[styles.number, count > 0 && styles.markedText, selected && styles.selectedText]}>{date.getDate()}</Text>
          </View>
          <View style={[styles.dot, count > 0 && !selected && styles.markedDot]} />
        </Pressable>;
      })}
    </View>)}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  calendar: { gap: 3, padding: 8, borderRadius: 19, overflow: 'hidden', borderWidth: 1, borderColor: theme.colors.glassBorder },
  heading: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, color: theme.colors.text, fontSize: 19, fontWeight: '600' },
  arrow: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  arrowText: { color: theme.colors.textSecondary, fontSize: 30, lineHeight: 34 },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, color: theme.colors.textSecondary, fontSize: 12, textAlign: 'center', paddingBottom: 5 },
  cell: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', gap: 2 },
  day: { width: '85%', maxWidth: 40, minHeight: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  number: { color: theme.colors.textSecondary, fontSize: 13, fontVariant: ['tabular-nums'] },
  marked: { backgroundColor: theme.colors.accentSurface },
  markedText: { color: theme.colors.primary, fontWeight: '600' },
  selected: { backgroundColor: theme.colors.primary },
  selectedText: { color: theme.colors.onPrimary, fontWeight: '700' },
  dot: { width: 3, height: 3, borderRadius: 2 },
  markedDot: { backgroundColor: theme.colors.primary },
});
