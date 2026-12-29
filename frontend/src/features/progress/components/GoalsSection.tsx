import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { getGoalProgress, periodBounds, periodForDate, type Goal, type GoalPeriod } from '@/features/progress/goals';
import { weightLabel } from '@/features/progress/statistics';
import { countLabel } from '@/features/workouts/historyCalendar';
import type { CompletedWorkout } from '@/features/workouts/session';
import { getGoals } from '@/storage/goalRepository';
import GoalEditor from './GoalEditor';
import GoalPeriodPicker from './GoalPeriodPicker';
import { GlassFill, GlassScrollView } from '@/theme/Appearance';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

type Props = {
  history: CompletedWorkout[];
  exerciseNames: ReadonlyMap<number, string>;
  historyLoading: boolean;
  historyError: boolean;
  onRetryHistory: () => void;
};

function approachLabel(approach: { weight: number; reps: number }) {
  return `${weightLabel(approach.weight)} кг × ${approach.reps}`;
}

export default function GoalsSection({ history, exerciseNames, historyLoading, historyError, onRetryHistory }: Props) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [period, setPeriod] = useState<GoalPeriod>(() => periodForDate('month'));
  const [editor, setEditor] = useState<Goal | 'create' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    void getGoals().then((items) => { if (active) setGoals(items); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);

  const progress = useMemo(() => getGoalProgress(goals, history, period), [goals, history, period]);
  const pending = loading || historyLoading;
  const { start, end } = periodBounds(period);
  const now = Date.now();
  const periodEnded = end.getTime() <= now;
  const periodUpcoming = start.getTime() > now;
  const groups = [
    { title: periodEnded ? 'Незавершённые цели' : periodUpcoming ? 'Запланированные цели' : 'Активные цели', items: progress.filter((item) => item.reachedCount < item.exercises.length) },
    { title: 'Достигнутые цели', items: progress.filter((item) => item.reachedCount === item.exercises.length) },
  ];

  return <>
    <GlassScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <GoalPeriodPicker period={period} onChange={setPeriod} />
      {pending ? <ActivityIndicator accessibilityLabel="Загрузка целей" color={theme.colors.primary} /> : error || historyError ? <View style={styles.card}><GlassFill kind="panel" />
        <Text style={styles.muted}>Не удалось загрузить {error ? 'цели' : 'историю тренировок'}.</Text>
        <Pressable accessibilityRole="button" style={styles.retry} onPress={() => {
          if (error) setRetry((value) => value + 1);
          if (historyError) onRetryHistory();
        }}><Text style={styles.accent}>Повторить</Text></Pressable>
      </View> : <>
        {progress.length === 0 && <View style={styles.card}><GlassFill kind="panel" />
          <Text style={styles.title}>На этот период пока нет целей</Text>
          <Text style={styles.muted}>Добавь упражнения и задай вес и повторы для каждого.</Text>
        </View>}
        {groups.filter((group) => group.items.length > 0).map((group) => <View key={group.title} style={styles.group}>
          <View style={styles.row}>
            <Text accessibilityRole="header" style={styles.title}>{group.title}</Text>
            <Text style={styles.muted}>{countLabel(group.items.length, 'цель', 'цели', 'целей')}</Text>
          </View>
          {group.items.map(({ goal, exercises, reachedCount }) => <View key={goal.id} style={styles.card}><GlassFill kind="panel" />
            <View style={styles.row}>
              <Text style={styles.count}>{countLabel(exercises.length, 'упражнение', 'упражнения', 'упражнений')}</Text>
              <Text style={styles.accent}>{reachedCount === exercises.length ? 'Достигнута' : reachedCount > 0 ? `${reachedCount} из ${exercises.length} выполнено` : periodEnded ? 'Период завершён' : periodUpcoming ? 'Запланирована' : 'В работе'}</Text>
            </View>
            {exercises.map(({ target, best, reached }) => <View key={target.exerciseId} style={styles.exercise}>
              <View style={styles.row}>
                <Text style={styles.exerciseName}>{exerciseNames.get(target.exerciseId) ?? target.name}</Text>
                {reached && <Text accessibilityLabel="Упражнение выполнено" style={styles.accent}>✓</Text>}
              </View>
              <View style={styles.row}>
                <View style={styles.measure}>
                  <Text style={styles.muted}>{reached ? 'Достигнуто' : 'Лучший подход'}</Text>
                  <Text style={[styles.value, reached && styles.primary]}>{best ? approachLabel(best) : '—'}</Text>
                </View>
                <View style={styles.measure}>
                  <Text style={[styles.muted, styles.right]}>Цель</Text>
                  <Text style={[styles.value, styles.primary, styles.right]}>{approachLabel(target)}</Text>
                </View>
              </View>
            </View>)}
            <Pressable accessibilityRole="button" accessibilityLabel="Редактировать цель" style={styles.edit} onPress={() => setEditor(goal)}>
              <Text style={styles.accent}>Редактировать</Text>
            </Pressable>
          </View>)}
        </View>)}
        <View style={styles.hint}><GlassFill kind="panel" />
          <Text style={styles.accent}>◎</Text>
          <View style={styles.hintBody}>
            <Text style={styles.count}>Прогресс берётся из истории</Text>
            <Text style={styles.muted}>Вес и повторы берутся из одного подхода.</Text>
          </View>
        </View>
      </>}
    </GlassScrollView>
    {!loading && !error && <View style={styles.footer}>
      <Pressable accessibilityRole="button" style={styles.create} onPress={() => setEditor('create')}>
        <Text style={styles.createLabel}>＋ Новая цель</Text>
      </Pressable>
    </View>}
    {editor !== null && <GoalEditor initialPeriod={period} initialGoal={editor === 'create' ? undefined : editor}
      exerciseNames={exerciseNames} onClose={() => setEditor(null)} onSave={(goal) => {
        setGoals((items) => editor === 'create' ? [goal, ...items] : items.map((item) => item.id === goal.id ? goal : item));
        setPeriod(goal.period);
        setEditor(null);
      }} />}
  </>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 14 },
  group: { gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  title: { color: theme.colors.text, fontSize: 18, fontWeight: '700', flexShrink: 1 },
  card: { padding: 14, gap: 10, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 18, overflow: 'hidden' },
  exercise: { borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: 10, gap: 6 },
  count: { color: theme.colors.text, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  exerciseName: { flex: 1, color: theme.colors.text, fontSize: 16, fontWeight: '700' },
  measure: { flex: 1, gap: 2 },
  muted: { color: theme.colors.textSecondary, fontSize: 12, lineHeight: 18 },
  accent: { color: theme.colors.primary, fontSize: 13, fontWeight: '700' },
  value: { color: theme.colors.text, fontSize: 19, fontWeight: '700' },
  primary: { color: theme.colors.primary },
  right: { textAlign: 'right' },
  hint: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10, borderRadius: 13, overflow: 'hidden' },
  hintBody: { flex: 1, gap: 2 },
  retry: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
  edit: { alignSelf: 'flex-end', justifyContent: 'center', minHeight: 44, paddingHorizontal: 8 },
  footer: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 8 },
  create: { minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 10, borderRadius: 13, backgroundColor: theme.colors.primary },
  createLabel: { color: theme.colors.onPrimary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
