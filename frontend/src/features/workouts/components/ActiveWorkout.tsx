import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, AppState, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import ExerciseOrderButtons from '@/features/exercises/components/ExerciseOrderButtons';
import type { Exercise } from '@/features/exercises/types';
import { addFreeExercise, canCompleteSet, formatTime, getElapsedMs, getRestMs, moveWorkoutExercise, restDuration, togglePause, type WorkoutSession, type WorkoutSet } from '@/features/workouts/session';
import { useWorkoutStore } from '@/stores/workoutStore';
import WorkoutVideoLink from './WorkoutVideoLink';
import ExercisePicker from './ExercisePicker';
import { GlassFill, GlassScrollView } from '@/theme/Appearance';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

export default function ActiveWorkout({ session, onFinished }: { session: WorkoutSession; onFinished: () => void }) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const router = useRouter();
  const { busy, error, update, close } = useWorkoutStore();
  const [now, setNow] = useState(Date.now);
  const [expanded, setExpanded] = useState(() => Math.max(0, session.exercises.findIndex((exercise) => exercise.sets.some((set) => !set.done))));
  const [message, setMessage] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  useFocusEffect(useCallback(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 500);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') tick(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, []));

  const paused = session.pausedAt !== null;
  const disabled = busy || paused;
  const sets = session.exercises.flatMap((exercise) => exercise.sets);
  const done = sets.filter((set) => set.done).length;
  const rest = Math.ceil(getRestMs(session, now) / 1000);
  const free = !session.programName;

  function changeSet(exerciseIndex: number, setIndex: number, change: Partial<WorkoutSet>, restUntil?: number) {
    update((current) => ({
      ...current,
      restUntil: restUntil ?? current.restUntil,
      exercises: current.exercises.map((exercise, index) => index === exerciseIndex ? {
        ...exercise, sets: exercise.sets.map((set, row) => {
          if (row !== setIndex || (set.done && change.done === undefined)) return set;
          return { ...set, ...change };
        }),
      } : exercise),
    }));
  }

  function markSet(exerciseIndex: number, setIndex: number) {
    const set = useWorkoutStore.getState().session?.exercises[exerciseIndex]?.sets[setIndex];
    if (!set || disabled) return;
    if (!set.done && !canCompleteSet(set)) {
      setMessage('Укажи от 1 до 1000 повторений и корректный вес. Для упражнения без веса оставь поле пустым.');
      return;
    }
    const time = Date.now();
    setMessage(''); setNow(time);
    changeSet(exerciseIndex, setIndex, { done: !set.done }, set.done ? undefined : time + restDuration);
  }

  function addSet(exerciseIndex: number) {
    update((current) => ({ ...current, exercises: current.exercises.map((exercise, index) => {
      if (index !== exerciseIndex) return exercise;
      const last = exercise.sets.at(-1);
      return { ...exercise, sets: [...exercise.sets, { weight: last?.weight ?? '', reps: last?.reps ?? '10', done: false }] };
    }) }));
  }

  function chooseExercise(exercise: Exercise) {
    const current = useWorkoutStore.getState().session;
    if (!current || disabled) return;
    const existingIndex = current.exercises.findIndex((item) => item.exerciseId === exercise.id);
    setExpanded(existingIndex < 0 ? current.exercises.length : existingIndex);
    update((session) => addFreeExercise(session, exercise));
    setPickerOpen(false);
  }

  function moveExercise(exercise: WorkoutSession['exercises'][number], direction: -1 | 1) {
    const { session: current, busy: saving } = useWorkoutStore.getState();
    if (!current || saving) return;
    const index = current.exercises.indexOf(exercise);
    const next = moveWorkoutExercise(current, index, direction);
    if (next === current) return;

    update(() => next);
    const target = index + direction;
    setExpanded((open) => open === index ? target : open === target ? index : open);
  }

  function confirmFinish() {
    const discard = done === 0;
    Alert.alert(discard ? 'Отменить тренировку?' : 'Завершить тренировку?', discard ? 'Черновик тренировки будет удалён.' : 'Отмеченные подходы сохранятся в истории.', [
      { text: 'Продолжить занятие', style: 'cancel' },
      { text: discard ? 'Отменить тренировку' : 'Завершить', style: discard ? 'destructive' : 'default', onPress: () => {
        void close(discard).then((saved) => { if (saved && !discard) onFinished(); });
      } },
    ]);
  }

  return <>
    <GlassScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={styles.title}>{session.name}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={paused ? 'Продолжить тренировку' : 'Пауза'} disabled={busy} style={styles.pause} onPress={() => { const time = Date.now(); setNow(time); update((current) => togglePause(current, time)); }}>
          <Text style={styles.accent}>{paused ? '▶' : 'Ⅱ'}</Text>
        </Pressable>
      </View>
      <View style={styles.row}><Text style={styles.muted}>{free ? 'Без программы' : session.programName}</Text><Text style={styles.pill}>{paused ? 'Пауза' : 'В процессе'}</Text></View>
      <View style={styles.stats}>
        <View><Text style={styles.metric}>{formatTime(Math.floor(getElapsedMs(session, now) / 1000))}</Text><Text style={styles.muted}>Время</Text></View>
        <View><Text style={styles.metric}>{done} / {sets.length}</Text><Text style={styles.muted}>Подходы</Text></View>
      </View>
      <View style={styles.track}><View style={[styles.progress, { width: `${sets.length ? done / sets.length * 100 : 0}%` }]} /></View>
      {!!error && <View style={styles.section}><Text style={styles.error}>{error}</Text><Pressable style={styles.smallButton} onPress={() => update((current) => current)}><Text style={styles.accent}>Повторить сохранение</Text></Pressable></View>}
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>}
      {free && session.exercises.length === 0 && <Text style={styles.muted}>Добавь упражнение из библиотеки, чтобы записать первый подход.</Text>}
      {session.exercises.map((exercise, exerciseIndex) => {
        const open = expanded === exerciseIndex;
        return <View key={exerciseIndex} style={styles.card}><GlassFill kind="panel" />
          <View style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={[styles.row, styles.headingGroup]} onPress={() => setExpanded(open ? -1 : exerciseIndex)}>
              <View style={styles.headingGroup}><Text style={styles.muted}>УПРАЖНЕНИЕ {exerciseIndex + 1} ИЗ {session.exercises.length}</Text><Text style={styles.exerciseName}>{exercise.name}</Text></View>
              <Text style={styles.accent}>{open ? '⌃' : '⌄'}</Text>
            </Pressable>
            <ExerciseOrderButtons name={exercise.name} index={exerciseIndex} count={session.exercises.length} disabled={busy}
              onMove={(direction) => moveExercise(exercise, direction)} />
          </View>
          {open ? <>
            <WorkoutVideoLink url={exercise.videoUrl} name={exercise.name} />
            <View style={styles.setRow}><Text style={[styles.column, styles.ordinal]}>№</Text><Text style={[styles.column, styles.previous]}>ПРОШЛЫЙ</Text><Text style={[styles.column, styles.value]}>КГ</Text><Text style={[styles.column, styles.value]}>ПОВТ.</Text><Text style={[styles.column, styles.doneColumn]}>✓</Text></View>
            {exercise.sets.map((set, setIndex) => {
              const previous = exercise.previous[setIndex];
              return <View key={setIndex} style={[styles.setRow, set.done && styles.completedRow]}>
                <Text style={[styles.muted, styles.ordinal]}>{setIndex + 1}</Text>
                <Text style={[styles.muted, styles.previous]}>{previous ? `${previous.weight || '—'} × ${previous.reps}` : '—'}</Text>
                <TextInput accessibilityLabel={`Вес, подход ${setIndex + 1}`} value={set.weight} onChangeText={(weight) => changeSet(exerciseIndex, setIndex, { weight })} placeholder="—" placeholderTextColor={theme.colors.textSecondary} keyboardType="decimal-pad" maxLength={8} editable={!disabled && !set.done} style={[styles.input, styles.value]} />
                <TextInput accessibilityLabel={`Повторения, подход ${setIndex + 1}`} value={set.reps} onChangeText={(reps) => changeSet(exerciseIndex, setIndex, { reps })} keyboardType="number-pad" maxLength={4} editable={!disabled && !set.done} style={[styles.input, styles.value]} />
                <Pressable accessibilityRole="checkbox" accessibilityLabel={`Подход ${setIndex + 1} выполнен`} accessibilityState={{ checked: set.done, disabled }} disabled={disabled} style={[styles.check, set.done && styles.checked]} onPress={() => markSet(exerciseIndex, setIndex)}><Text style={styles.checkLabel}>{set.done ? '✓' : ''}</Text></Pressable>
              </View>;
            })}
            <Pressable disabled={disabled} style={styles.smallButton} onPress={() => addSet(exerciseIndex)}><Text style={styles.accent}>+ Добавить подход</Text></Pressable>
          </> : <Text style={styles.muted}>Подходов: {exercise.sets.filter((set) => set.done).length} / {exercise.sets.length}</Text>}
          {open && rest > 0 && <View style={styles.rest}>
            <View style={styles.headingGroup}><Text style={styles.muted}>ОТДЫХ ПОСЛЕ ПОДХОДА</Text><Text style={styles.restTime}>{formatTime(rest)}</Text></View>
            <Pressable disabled={disabled} style={styles.smallButton} onPress={() => update((current) => ({ ...current, restUntil: Date.now() + getRestMs(current, Date.now()) + 15_000 }))}><Text style={styles.accent}>+15 с</Text></Pressable>
            <Pressable disabled={busy} style={styles.smallButton} onPress={() => update((current) => ({ ...current, restUntil: null }))}><Text style={styles.accent}>Пропустить</Text></Pressable>
          </View>}
          {open && !paused && rest === 0 && session.restUntil !== null &&
            <Text accessibilityLiveRegion="polite" style={styles.accent}>Отдых закончился</Text>}
        </View>;
      })}
      {free && <Pressable accessibilityRole="button" disabled={disabled} style={[styles.finish, styles.cancel]} onPress={() => setPickerOpen(true)}>
        <Text style={styles.accent}>+ Добавить упражнение</Text>
      </Pressable>}
    </GlassScrollView>
    <View style={styles.footer}>
      <Pressable accessibilityRole="button" disabled={busy} style={[styles.finish, done === 0 && styles.cancel]} onPress={confirmFinish}>
        <Text style={done > 0 ? styles.finishLabel : styles.accent}>{busy ? 'Сохраняем…' : done > 0 ? 'Завершить тренировку' : 'Отменить тренировку'}</Text>
      </Pressable>
    </View>
    {pickerOpen && <ExercisePicker addedIds={session.exercises.map((exercise) => exercise.exerciseId)} onChoose={chooseExercise} onClose={() => setPickerOpen(false)} onOpenLibrary={() => { setPickerOpen(false); router.navigate('/(tabs)/programs'); }} />}
  </>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 20, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  section: { gap: 8 },
  title: { flex: 1, color: theme.colors.text, fontSize: 27, fontWeight: '700' },
  muted: { color: theme.colors.textSecondary, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  pill: { color: theme.colors.primary, backgroundColor: theme.colors.surface, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, fontSize: 12 },
  pause: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surface },
  accent: { color: theme.colors.primary, fontSize: 13, fontWeight: '600' },
  stats: { flexDirection: 'row', gap: 30 },
  metric: { color: theme.colors.text, fontSize: 28, fontVariant: ['tabular-nums'], fontWeight: '600' },
  track: { height: 4, borderRadius: 2, backgroundColor: theme.colors.border, overflow: 'hidden' },
  progress: { height: 4, backgroundColor: theme.colors.primary },
  card: { padding: 12, gap: 8, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden' },
  headingGroup: { flex: 1, gap: 5 },
  exerciseName: { color: theme.colors.text, fontSize: 18, fontWeight: '600' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, borderRadius: 10 },
  completedRow: { backgroundColor: theme.colors.accentSurface },
  column: { color: theme.colors.textSecondary, fontSize: 10, textAlign: 'center' },
  ordinal: { width: 20, textAlign: 'center' },
  previous: { width: 60, textAlign: 'center' },
  value: { flex: 1, minWidth: 0 },
  doneColumn: { width: 44 },
  input: { minHeight: 44, paddingHorizontal: 3, borderRadius: 8, backgroundColor: theme.colors.surfaceRaised, color: theme.colors.text, textAlign: 'center', fontSize: 16 },
  check: { width: 44, height: 44, borderRadius: 9, borderWidth: 1, borderColor: theme.colors.accentBorder, alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  checkLabel: { color: theme.colors.onPrimary, fontSize: 22, fontWeight: '600' },
  smallButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  rest: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 12, backgroundColor: theme.colors.accentSurface, borderRadius: 14 },
  restTime: { color: theme.colors.primary, fontSize: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  footer: { paddingHorizontal: 20, paddingVertical: 10, backgroundColor: theme.colors.background },
  finish: { minHeight: 50, justifyContent: 'center', alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: theme.colors.primary },
  finishLabel: { color: theme.colors.onPrimary, fontSize: 15, fontWeight: '700' },
  cancel: { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border },
  error: { color: theme.colors.error, fontSize: 13, lineHeight: 19 },
});
