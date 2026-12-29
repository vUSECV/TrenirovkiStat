import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Exercise } from '@/features/exercises/types';
import HomeWorkoutSummary from '@/features/home/components/HomeWorkoutSummary';
import { getRhythmDays } from '@/features/home/schedule';
import type { Program } from '@/features/programs/types';
import type { CompletedWorkout } from '@/features/workouts/session';
import { useCurrentWeekday } from '@/hooks/useCurrentWeekday';
import { getExercises } from '@/storage/exerciseRepository';
import { getCurrentProgramId, getPrograms } from '@/storage/programRepository';
import { getWorkoutHistory } from '@/storage/workoutRepository';
import { GlassFill, GlassScrollView } from '@/theme/Appearance';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

const shortDays = { monday: 'Пн', tuesday: 'Вт', wednesday: 'Ср', thursday: 'Чт', friday: 'Пт', saturday: 'Сб', sunday: 'Вс' };

export default function HomeScreen() {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const router = useRouter();
  const today = useCurrentWeekday();
  const { height } = useWindowDimensions();
  const date = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const [program, setProgram] = useState<Program | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [history, setHistory] = useState<CompletedWorkout[] | null>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError(false);
    void Promise.all([getPrograms(), getCurrentProgramId(), getExercises()]).then(([programs, id, library]) => {
      if (active) { setProgram(programs.find((item) => item.id === id) ?? null); setExercises(library); }
    }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    void getWorkoutHistory().then((items) => {
      if (active) setHistory(items);
    }).catch(() => { if (active) setHistory(null); });
    return () => { active = false; };
  }, [today, retry]));

  const days = getRhythmDays(program);
  const workouts = program?.workouts.map((workout, index) => ({ workout, index })).filter(({ workout }) => workout.weekday === today) ?? [];
  const openPrograms = () => router.navigate('/(tabs)/programs');

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <GlassScrollView contentContainerStyle={styles.content}>
        <View style={[styles.hero, { minHeight: Math.min(290, Math.max(188, height * 0.30)) }]}>
          <View style={styles.row}>
            <Text accessibilityRole="header" style={styles.brand}>TrenStat</Text>
            <Pressable accessibilityRole="button" hitSlop={4} style={styles.heroButton} onPress={() => router.push('/settings')}>
              <GlassFill strength={0.48} />
              <Svg width={22} height={22} viewBox="0 0 24 24" stroke={theme.colors.primary} strokeWidth={1.6} fill="none">
                <Path d="M4 6h16M4 12h16M4 18h16M9 4v4m6 2v4m-7 2v4" strokeLinecap="round" />
              </Svg>
              <Text style={styles.settingsLabel}>Настройки</Text>
            </Pressable>
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.date}>{date}</Text>
            <Text accessibilityRole="header" style={styles.heroTitle}>{workouts.length > 0 ? 'Тренировка\nпо плану' : program ? 'День отдыха' : 'Твой план'}</Text>
          </View>
        </View>
        {loading ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Загрузка плана" /> : error ? (
          <View style={styles.card}><GlassFill kind="panel" /><Text style={styles.title}>Не удалось загрузить план</Text><Pressable style={styles.start} onPress={() => setRetry((value) => value + 1)}><Text style={styles.startLabel}>Повторить</Text></Pressable></View>
        ) : <>
          {!program ? (
            <View style={styles.card}><GlassFill kind="panel" /><Text style={styles.title}>Выбери свой план</Text><Text style={styles.description}>Назначь текущую программу, чтобы видеть здесь свои тренировки.</Text><Pressable style={styles.start} onPress={openPrograms}><Text style={styles.startLabel}>Выбрать программу</Text><Text style={styles.startArrow}>→</Text></Pressable></View>
          ) : workouts.length === 0 ? (
            <View style={styles.card}><GlassFill kind="panel" /><Text style={styles.programName}>Твоя программа · {program.name}</Text><Text style={styles.title}>День отдыха</Text><Text style={styles.description}>На сегодня тренировок не запланировано.</Text><Pressable style={styles.outline} onPress={openPrograms}><Text style={styles.accent}>Посмотреть программу →</Text></Pressable></View>
          ) : workouts.map(({ workout, index }) => (
            <View key={`${program.id}-${index}`} style={styles.card}>
              <GlassFill kind="panel" strength={0.59} />
              <View style={styles.row}>
                <Text style={styles.programName}>Твоя программа · {program.name}</Text>
                <View style={styles.dumbbell} accessible={false}><View style={styles.bar} /><View style={styles.plateLeft} /><View style={styles.plateRight} /></View>
              </View>
              <Text accessibilityRole="header" style={styles.title}>{workout.name}</Text>
              <View style={styles.meta}><Text style={styles.muted}>Упражнений: {workout.exercises.length}</Text><Text style={styles.muted}>Подходов: {workout.exercises.reduce((total, exercise) => total + exercise.sets, 0)}</Text></View>
              <View style={styles.preview}>
                {workout.exercises.slice(0, 2).map((exercise, exerciseIndex) => <View key={exerciseIndex} style={styles.row}>
                  <Text style={styles.exerciseName}>{exercises.find((item) => item.id === exercise.exerciseId)?.name ?? 'Упражнение недоступно'}</Text>
                  <Text style={styles.prescription}>{exercise.sets} × {exercise.repetitions}</Text>
                </View>)}
                {workout.exercises.length > 2 && <Text style={styles.muted}>Ещё упражнений: {workout.exercises.length - 2}</Text>}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Начать тренировку ${workout.name}`} style={({ pressed }) => [styles.start, pressed && styles.pressed]} onPress={() => router.push({ pathname: '/(tabs)/workout', params: { programId: String(program.id), workoutIndex: String(index) } })}>
                <Text style={styles.startLabel}>Начать тренировку</Text><Text style={styles.startArrow}>→</Text>
              </Pressable>
            </View>
          ))}
          <View style={styles.rhythm}>
            <GlassFill kind="panel" />
            <View style={styles.row}><Text accessibilityRole="header" style={styles.sectionTitle}>Твой ритм</Text><Text style={styles.muted}>По плану: {days.reduce((total, day) => total + day.planned, 0)}</Text></View>
            <View style={styles.days}>
              {days.map((day) => <View key={day.key} style={styles.day} accessibilityLabel={`${shortDays[day.weekday]}, ${day.day}${day.today ? ', сегодня' : ''}. Тренировок по плану: ${day.planned}`}>
                <Text style={styles.dayLabel}>{shortDays[day.weekday]}</Text>
                <View style={[styles.circle, day.planned > 0 && styles.plannedCircle, day.today && styles.todayCircle]}>
                  <Text style={[styles.dayNumber, day.planned > 0 && styles.plannedNumber, day.today && styles.todayNumber]}>{day.day}</Text>
                </View>
                <View style={[styles.dot, day.today && styles.todayDot]} />
              </View>)}
            </View>
            <Text style={styles.legend}>Дни тренировок по текущей программе</Text>
          </View>
        </>}
        <View style={styles.quickLinks}>
          <Pressable accessibilityRole="button" style={styles.outline} onPress={openPrograms}>
            <GlassFill strength={0.47} /><Text style={styles.accent}>Программы</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.outline} onPress={() => router.navigate('/(tabs)/history')}>
            <GlassFill strength={0.47} /><Text style={styles.accent}>История</Text>
          </Pressable>
        </View>
        {history && <View style={styles.card}><GlassFill kind="panel" /><HomeWorkoutSummary history={history} /></View>}
        {history === null && <View style={styles.preview}>
          <Text style={styles.muted}>Не удалось загрузить сводку тренировок.</Text>
          <Pressable accessibilityRole="button" style={styles.outline} onPress={() => setRetry((value) => value + 1)}><Text style={styles.accent}>Повторить</Text></Pressable>
        </View>}
      </GlassScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, gap: 12, width: '100%', maxWidth: 600, alignSelf: 'center' },
  hero: { justifyContent: 'space-between', paddingBottom: 14, gap: 18 },
  heroCopy: { gap: 8 },
  brand: { color: theme.colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.75 },
  heroTitle: { color: theme.colors.text, fontSize: 42, fontWeight: '800', letterSpacing: -1.6, lineHeight: 46 },
  date: { color: theme.colors.primary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  heroButton: { flexDirection: 'row', gap: 7, minHeight: 44, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.glassBorder, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  settingsLabel: { color: theme.colors.text, fontSize: 13, fontWeight: '600' },
  rhythm: { gap: 9, padding: 14, borderRadius: 21, borderWidth: 1, borderColor: theme.colors.glassBorder, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { color: theme.colors.text, fontSize: 18, fontWeight: '600' },
  muted: { color: theme.colors.textSecondary, fontSize: 13, lineHeight: 20 },
  days: { flexDirection: 'row', gap: 8 },
  day: { flex: 1, alignItems: 'center', gap: 8 },
  dayLabel: { color: theme.colors.textSecondary, fontSize: 12 },
  circle: { width: '100%', maxWidth: 44, aspectRatio: 1, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surface, borderWidth: 2, borderColor: 'transparent' },
  dayNumber: { color: theme.colors.textSecondary, fontWeight: '600', fontSize: 14 },
  plannedCircle: { backgroundColor: theme.colors.primary },
  plannedNumber: { color: theme.colors.onPrimary },
  todayCircle: { backgroundColor: theme.colors.surface, borderColor: theme.colors.primary },
  todayNumber: { color: theme.colors.primary },
  dot: { width: 4, height: 4, borderRadius: 2 },
  todayDot: { backgroundColor: theme.colors.primary },
  legend: { color: theme.colors.textSecondary, fontSize: 11 },
  card: { padding: 17, gap: 13, borderRadius: 25, borderWidth: 1, borderColor: theme.colors.glassBorder, overflow: 'hidden' },
  quickLinks: { flexDirection: 'row', gap: 8 },
  programName: { color: theme.colors.textSecondary, fontSize: 13, flexShrink: 1 },
  title: { color: theme.colors.text, fontSize: 32, fontWeight: '700', lineHeight: 38 },
  description: { color: theme.colors.textSecondary, fontSize: 15, lineHeight: 24 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  preview: { borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 16, gap: 12 },
  exerciseName: { color: theme.colors.text, fontSize: 14, flex: 1 },
  prescription: { color: theme.colors.textSecondary, fontSize: 13 },
  start: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: theme.colors.primary },
  startLabel: { color: theme.colors.onPrimary, fontSize: 15, fontWeight: '600', flex: 1, textAlign: 'center' },
  startArrow: { color: theme.colors.onPrimary, fontSize: 27, lineHeight: 28 },
  pressed: { opacity: 0.7 },
  outline: { flexGrow: 1, minHeight: 48, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: theme.colors.glassBorder, overflow: 'hidden' },
  accent: { color: theme.colors.primary, fontSize: 14 },
  dumbbell: { width: 24, height: 20, alignItems: 'center', justifyContent: 'center' },
  bar: { width: 22, height: 2, backgroundColor: theme.colors.primary },
  plateLeft: { position: 'absolute', left: 4, width: 4, height: 14, borderWidth: 1, borderColor: theme.colors.primary, borderRadius: 1 },
  plateRight: { position: 'absolute', right: 4, width: 4, height: 14, borderWidth: 1, borderColor: theme.colors.primary, borderRadius: 1 },
});
