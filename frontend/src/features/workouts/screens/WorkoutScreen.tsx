import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Exercise } from '@/features/exercises/types';
import { getWorkoutDayLabel } from '@/features/programs/schedule';
import type { Program } from '@/features/programs/types';
import ActiveWorkout from '@/features/workouts/components/ActiveWorkout';
import WorkoutVideoLink from '@/features/workouts/components/WorkoutVideoLink';
import { createWorkoutDraft, formatTime, restDuration } from '@/features/workouts/session';
import { useCurrentWeekday } from '@/hooks/useCurrentWeekday';
import { getExercises } from '@/storage/exerciseRepository';
import { getCurrentProgramId, getPrograms } from '@/storage/programRepository';
import { getWorkoutHistory } from '@/storage/workoutRepository';
import { useWorkoutStore } from '@/stores/workoutStore';
import { GlassFill, GlassScrollView } from '@/theme/Appearance';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

export default function WorkoutScreen() {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const router = useRouter();
  const today = useCurrentWeekday();
  const { programId, workoutIndex } = useLocalSearchParams<{ programId?: string; workoutIndex?: string }>();
  const requestedId = typeof programId === 'string' && /^\d+$/.test(programId) ? Number(programId) : null;
  const requestedIndex = typeof workoutIndex === 'string' && /^\d+$/.test(workoutIndex) ? Number(workoutIndex) : null;
  const { session, busy, error: saveError, load, start } = useWorkoutStore();
  const [program, setProgram] = useState<Program | null>(null);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [startError, setStartError] = useState(false);
  const [starting, setStarting] = useState(false);
  const [retry, setRetry] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError(false);
    void Promise.all([getPrograms(), getCurrentProgramId(), getExercises(), load()]).then(([programs, id, exercises]) => {
      if (!active) return;
      setProgram(programs.find((item) => item.id === (requestedId ?? id)) ?? null);
      setLibrary(exercises);
    }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestedId, retry, load]));

  const scheduledToday = program?.workouts.map((workout, index) => ({ workout, index })).filter(({ workout }) => workout.weekday === today) ?? [];
  const automaticIndex = scheduledToday.length === 1 ? scheduledToday[0]?.index : undefined;
  const index = requestedIndex ?? automaticIndex;
  const workout = index === undefined ? undefined : program?.workouts[index];
  const canStart = !!program && !!workout && index !== undefined && !loading && !error;

  async function begin() {
    if (!program || index === undefined || !canStart || starting || busy) return;
    setStarting(true);
    setStartError(false);
    try {
      const history = await getWorkoutHistory(30);
      await start(createWorkoutDraft(program, index, library, history));
    } catch { setStartError(true); }
    finally { setStarting(false); }
  }

  function showPlan(index: number) {
    if (program) router.setParams({ programId: String(program.id), workoutIndex: String(index) });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, styles.tabBackground]}>
      {session ? <ActiveWorkout key={session.id} session={session} onFinished={() => router.navigate('/(tabs)/history')} /> : <>
        <GlassScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={styles.heading}>Тренировка</Text>
          {loading ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Загрузка тренировки" /> : error ? <>
            <Text style={styles.muted}>Не удалось загрузить тренировку.</Text>
            <Pressable accessibilityRole="button" style={styles.outline} onPress={() => setRetry((value) => value + 1)}><Text style={styles.accent}>Повторить</Text></Pressable>
          </> : workout && program ? <>
            <View style={styles.row}><Text style={styles.eyebrow}>ТВОЯ ПРОГРАММА · {program.name}</Text><Text style={styles.pill}>{getWorkoutDayLabel(workout.weekday, today)}</Text></View>
            <Text style={styles.workoutName}>{workout.name}</Text>
            <View style={styles.stats}><Text style={styles.muted}>Упражнений: {workout.exercises.length}</Text><Text style={styles.muted}>Подходов: {workout.exercises.reduce((total, exercise) => total + exercise.sets, 0)}</Text></View>
            <Text accessibilityRole="header" style={styles.sectionTitle}>План занятия</Text>
            {workout.exercises.map((planned, exerciseIndex) => {
              const exercise = library.find((item) => item.id === planned.exerciseId);
              const name = exercise?.name ?? 'Упражнение недоступно';
              return <View key={exerciseIndex} style={styles.card}><GlassFill kind="panel" />
                <View style={styles.badge}><Text style={styles.accent}>{exerciseIndex + 1}</Text></View>
                <View style={styles.details}><Text style={styles.name}>{name}</Text><Text style={styles.muted}>Подходы: {planned.sets} · Повторения: {planned.repetitions}</Text><WorkoutVideoLink url={exercise?.videoUrl ?? ''} name={name} /></View>
              </View>;
            })}
            <View style={styles.rest}><GlassFill kind="panel" /><Text style={styles.name}>Отдых между подходами</Text><Text style={styles.muted}>Автоматический таймер · {formatTime(restDuration / 1000)}</Text></View>
            {program.workouts.length > 1 && <><Text style={styles.sectionTitle}>Другие тренировки</Text>{program.workouts.map((item, itemIndex) => itemIndex !== index && <Pressable accessibilityRole="button" key={itemIndex} style={styles.card} onPress={() => showPlan(itemIndex)}><GlassFill kind="panel" /><View style={styles.details}><Text style={styles.name}>{item.name}</Text><Text style={styles.muted}>{getWorkoutDayLabel(item.weekday, today)}</Text></View><Text style={styles.accent}>›</Text></Pressable>)}</>}
          </> : program && requestedIndex === null ? <>
            <Text style={styles.muted}>{program.name} · Выбери тренировку</Text>
            {program.workouts.map((item, itemIndex) => <Pressable accessibilityRole="button" key={itemIndex} style={styles.card} onPress={() => showPlan(itemIndex)}><GlassFill kind="panel" /><View style={styles.details}><Text style={styles.name}>{item.name}</Text><Text style={styles.muted}>{getWorkoutDayLabel(item.weekday, today)}</Text></View><Text style={styles.accent}>›</Text></Pressable>)}
          </> : <>
            <Text style={styles.muted}>{requestedId !== null || requestedIndex !== null ? 'Эта тренировка больше недоступна.' : 'Выбери текущую программу, чтобы открыть план тренировки.'}</Text>
            <Pressable accessibilityRole="button" style={styles.outline} onPress={() => router.navigate('/(tabs)/programs')}><Text style={styles.accent}>К программам</Text></Pressable>
          </>}
          {!!saveError && <Text style={styles.error}>{saveError}</Text>}
          {startError && <Text style={styles.error}>Не удалось подготовить тренировку. Попробуй ещё раз.</Text>}
        </GlassScrollView>
        {canStart && <View style={styles.footer}>
          <Pressable accessibilityRole="button" disabled={busy || starting} style={[styles.start, (busy || starting) && styles.disabled]} onPress={() => void begin()}>
            <Text style={styles.startLabel}>{busy || starting ? 'Начинаем…' : 'Начать тренировку'}</Text><Text style={styles.arrow}>→</Text>
          </Pressable>
        </View>}
      </>}
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  tabBackground: { backgroundColor: 'transparent' },
  scroll: { flex: 1 },
  content: { padding: 20, gap: 16 },
  heading: { color: theme.colors.text, fontSize: 25, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  eyebrow: { flex: 1, color: theme.colors.textSecondary, fontSize: 11, letterSpacing: 0.5 },
  pill: { maxWidth: '50%', color: theme.colors.primary, backgroundColor: theme.colors.surface, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, fontSize: 12 },
  workoutName: { color: theme.colors.text, fontSize: 32, lineHeight: 39, fontWeight: '700' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, paddingBottom: 16, borderBottomWidth: 1, borderColor: theme.colors.border },
  sectionTitle: { color: theme.colors.text, fontSize: 17, fontWeight: '600' },
  card: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, overflow: 'hidden', borderWidth: 1, borderColor: theme.colors.glassBorder, borderRadius: 18 },
  badge: { width: 38, height: 42, borderRadius: 9, backgroundColor: theme.colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1, gap: 5 },
  name: { color: theme.colors.text, fontSize: 16, fontWeight: '600' },
  muted: { color: theme.colors.textSecondary, fontSize: 13, lineHeight: 20 },
  rest: { overflow: 'hidden', padding: 14, gap: 5, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14 },
  accent: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  outline: { minHeight: 48, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: 20, paddingVertical: 10 },
  start: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, minHeight: 50, borderRadius: 14, backgroundColor: theme.colors.primary },
  startLabel: { flex: 1, color: theme.colors.onPrimary, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  arrow: { color: theme.colors.onPrimary, fontSize: 24, lineHeight: 25 },
  disabled: { opacity: 0.5 },
  error: { color: theme.colors.error, lineHeight: 20 },
});
