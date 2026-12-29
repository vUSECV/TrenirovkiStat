import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { periodBounds, shiftPeriod, type GoalPeriod } from '@/features/progress/goals';
import ProgressSegments from './ProgressSegments';
import { useThemeStyles, type AppTheme } from '@/theme/theme';

const options = [{ value: 'month', label: 'Месяц' }, { value: 'year', label: 'Год' }] as const;

export default function GoalPeriodPicker({ period, onChange }: { period: GoalPeriod; onChange: (period: GoalPeriod) => void }) {
  const styles = useThemeStyles(createStyles);
  const previousMonth = useRef<number | null>(null);
  const { start, end } = periodBounds(period);
  const deadline = new Date(end.getFullYear(), end.getMonth(), 0);
  const label = period.kind === 'year' ? `${period.year} год` : start.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');

  return <>
    <ProgressSegments options={options} value={period.kind} onChange={(kind) => {
      if (kind === period.kind) return;
      if (period.kind === 'month') previousMonth.current = period.month;
      const today = new Date();
      onChange(kind === 'year' ? { kind, year: period.year } : {
        kind, year: period.year, month: previousMonth.current ?? (period.year === today.getFullYear() ? today.getMonth() : 0),
      });
    }} />
    <View style={styles.period}>
      <Pressable accessibilityRole="button" accessibilityLabel="Предыдущий период" style={styles.arrow} onPress={() => onChange(shiftPeriod(period, -1))}>
        <Text style={styles.arrowText}>‹</Text>
      </Pressable>
      <View style={styles.labels}>
        <Text style={styles.title}>{label.charAt(0).toUpperCase() + label.slice(1)}</Text>
        <Text style={styles.muted}>До {deadline.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Следующий период" style={styles.arrow} onPress={() => onChange(shiftPeriod(period, 1))}>
        <Text style={styles.arrowText}>›</Text>
      </Pressable>
    </View>
  </>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  period: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 15, backgroundColor: theme.colors.surfaceMuted },
  arrow: { width: 46, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  arrowText: { color: theme.colors.textSecondary, fontSize: 26 },
  labels: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  title: { color: theme.colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  muted: { color: theme.colors.textSecondary, fontSize: 12 },
});
