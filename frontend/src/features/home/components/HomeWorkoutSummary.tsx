import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { getHomeWorkoutSummary } from '@/features/home/workoutSummary';
import { countLabel, durationLabel, workoutDuration } from '@/features/workouts/historyCalendar';
import type { CompletedWorkout } from '@/features/workouts/session';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

export default function HomeWorkoutSummary({ history }: { history: CompletedWorkout[] }) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const router = useRouter();
  const { count, duration, latest } = getHomeWorkoutSummary(history);
  const minutes = Math.floor(duration / 60_000);
  const clock = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  const metrics = [
    [String(count), countLabel(count, 'тренировка', 'тренировки', 'тренировок').split(' ')[1]],
    [clock, 'время в зале'],
  ];

  return <View style={styles.summary}>
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>За последние 7 дней</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Открыть прогресс" style={({ pressed }) => [styles.arrow, pressed && styles.pressed]} onPress={() => router.navigate('/(tabs)/progress')}>
        <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M5 19 19 5M7 5h12v12" stroke={theme.colors.textSecondary} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
      </Pressable>
    </View>
    <View style={styles.metrics}>
      {metrics.map(([value, label], index) => <View key={index} style={[styles.metric, index > 0 && styles.divider]}>
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.muted}>{label}</Text>
      </View>)}
    </View>
    <View style={styles.latest}>
      <Text accessibilityRole="header" style={styles.caption}>ПОСЛЕДНЯЯ ТРЕНИРОВКА</Text>
      {latest ? <Pressable accessibilityRole="button" accessibilityLabel={`Открыть тренировку ${latest.name}`}
        style={({ pressed }) => [styles.latestRow, pressed && styles.pressed]}
        onPress={() => router.navigate({ pathname: '/(tabs)/history', params: { workoutId: String(latest.id) } })}>
        <View style={styles.badge}>
          <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="m5 12 4 4L19 6" stroke={theme.colors.primary} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
        </View>
        <View style={styles.details}>
          <Text style={styles.name}>{latest.name}</Text>
          <Text style={styles.muted}>{new Date(latest.startedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} · {durationLabel(workoutDuration(latest))}</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable> : <Text style={styles.muted}>Пока нет завершённых тренировок.</Text>}
    </View>
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  summary: { gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flexShrink: 1, color: theme.colors.text, fontSize: 18, fontWeight: '600' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  metrics: { flexDirection: 'row' },
  metric: { flex: 1, gap: 4, paddingRight: 8 },
  divider: { borderLeftWidth: 1, borderLeftColor: theme.colors.border, paddingLeft: 12 },
  value: { color: theme.colors.text, fontSize: 27, fontWeight: '700', fontVariant: ['tabular-nums'] },
  muted: { color: theme.colors.textSecondary, fontSize: 13, lineHeight: 18 },
  latest: { marginTop: 4, paddingTop: 14, borderTopWidth: 1, borderTopColor: theme.colors.border, gap: 10 },
  caption: { color: theme.colors.textSecondary, fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
  latestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  badge: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: theme.colors.surface },
  details: { flex: 1, gap: 3 },
  name: { color: theme.colors.text, fontSize: 16, fontWeight: '600' },
  chevron: { color: theme.colors.textSecondary, fontSize: 25 },
  pressed: { opacity: 0.7 },
});
