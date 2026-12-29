import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Exercise } from '@/features/exercises/types';
import type { Program, WorkoutTemplate } from '@/features/programs/types';
import { getWorkoutDayLabel } from '@/features/programs/schedule';
import { useCurrentWeekday } from '@/hooks/useCurrentWeekday';
import { getCurrentProgramId, getPrograms, setCurrentProgram } from '@/storage/programRepository';
import { getWorkoutTemplates } from '@/storage/workoutTemplateRepository';
import ProgramEditor from './ProgramEditor';
import { createProgramEditorStyles } from './programEditorStyles';
import { GlassFill, GlassFlatList } from '@/theme/Appearance';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

export default function ProgramCatalog({ exercises, exercisesLoading, exercisesError, onAddExercise, onRetryExercises }: {
  exercises: Exercise[]; exercisesLoading: boolean; exercisesError: boolean; onAddExercise: () => void; onRetryExercises: () => void;
}) {
  const theme = useTheme();
  const currentStyles = useThemeStyles(createCurrentStyles);
  const styles = useThemeStyles(createProgramEditorStyles);
  const today = useCurrentWeekday();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Program | null>(null);
  const [selected, setSelected] = useState<Program | null>(null);
  const [selectedWorkoutIndex, setSelectedWorkoutIndex] = useState<number | null>(null);
  const [currentId, setCurrentId] = useState<number | null>(null);
  const [changing, setChanging] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  const selecting = useRef(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [items, id, library] = await Promise.all([getPrograms(), getCurrentProgramId(), getWorkoutTemplates()]);
      setPrograms(items); setCurrentId(id); setTemplates(library);
    } catch { setError(true); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const blocked = loading || error || exercisesLoading || exercisesError || exercises.length === 0;
  const current = programs.find((program) => program.id === currentId);
  const otherPrograms = programs.filter((program) => program.id !== currentId);
  function openProgram(program: Program) {
    setSelectedWorkoutIndex(null);
    setSelected(program);
  }
  async function chooseCurrent(id: number) {
    if (selecting.current) return;
    selecting.current = true;
    setChanging(true); setSelectionError('');
    try { await setCurrentProgram(id); setCurrentId(id); }
    catch { setSelectionError('Не удалось выбрать текущую программу. Попробуй ещё раз.'); }
    finally { selecting.current = false; setChanging(false); }
  }
  return (
    <>
      <GlassFlatList
        style={currentStyles.list}
        data={otherPrograms}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={currentStyles.content}
        ListHeaderComponent={<View style={styles.section}>
          {current && <View style={currentStyles.section}>
            <Text style={currentStyles.caption}>ТЕКУЩАЯ ПРОГРАММА</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Текущая программа ${current.name}. Открыть`} style={currentStyles.card} onPress={() => openProgram(current)}>
              <GlassFill kind="panel" />
              <View style={currentStyles.programHeading}>
                <Text style={currentStyles.title}>{current.name}</Text>
                <Text style={currentStyles.arrow}>›</Text>
              </View>
              <Text style={styles.muted}>Тренировок: {current.workouts.length} · Упражнений: {current.workouts.reduce((total, workout) => total + workout.exercises.length, 0)}</Text>
            </Pressable>
            <View style={currentStyles.workoutSection}>
              <View style={currentStyles.programHeading}>
                <Text accessibilityRole="header" style={currentStyles.sectionTitle}>Тренировки в программе</Text>
                <Text style={currentStyles.count}>{current.workouts.length}</Text>
              </View>
              {current.workouts.map((workout, index) => (
                <Pressable key={index} accessibilityRole="button" accessibilityLabel={`${workout.name}. ${getWorkoutDayLabel(workout.weekday, today)}. Открыть тренировку`} style={({ pressed }) => [currentStyles.workoutCard, pressed && styles.disabled]} onPress={() => { setSelectedWorkoutIndex(index); setSelected(current); }}>
                  <GlassFill kind="panel" />
                  <View style={[currentStyles.workoutBadge, workout.weekday === today && currentStyles.todayWorkoutBadge]}>
                    <Text style={[currentStyles.badgeLabel, workout.weekday === today && currentStyles.todayBadgeLabel]}>{index < 26 ? String.fromCharCode(65 + index) : index + 1}</Text>
                  </View>
                  <View style={currentStyles.workoutInfo}>
                    <Text style={currentStyles.workoutTitle}>{workout.name}</Text>
                    <Text style={currentStyles.workoutMeta}>Упражнений: {workout.exercises.length}</Text>
                  </View>
                  <View style={currentStyles.workoutDate}>
                    <Text style={[currentStyles.dateLabel, workout.weekday === today && currentStyles.todayDateLabel]}>{getWorkoutDayLabel(workout.weekday, today)}</Text>
                    <Text style={currentStyles.arrow}>›</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>}
          {!!selectionError && <Text style={styles.error}>{selectionError}</Text>}
          {!exercisesLoading && !exercisesError && exercises.length === 0 && <><Text style={styles.muted}>Сначала добавь упражнения в библиотеку — затем выбери их для программы.</Text><Pressable style={styles.secondary} onPress={onAddExercise}><Text style={styles.accent}>Добавить упражнение</Text></Pressable></>}
          {exercisesError && <><Text style={styles.error}>Не удалось загрузить библиотеку упражнений.</Text><Pressable style={styles.secondary} onPress={onRetryExercises}><Text style={styles.accent}>Повторить загрузку упражнений</Text></Pressable></>}
          {exercisesLoading && <ActivityIndicator color={theme.colors.primary} />}
          {otherPrograms.length > 0 && <Text accessibilityRole="header" style={currentStyles.sectionTitle}>{current ? 'Другие программы' : 'Мои программы'}</Text>}
        </View>}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.primary} /> : error ? <View style={styles.section}><Text style={styles.error}>Не удалось загрузить программы.</Text><Pressable style={styles.secondary} onPress={() => void load()}><Text style={styles.accent}>Повторить</Text></Pressable></View> : programs.length === 0 ? <View style={currentStyles.otherCard}><GlassFill kind="panel" /><Text style={styles.cardTitle}>Пока нет программ</Text><Text style={styles.muted}>Создай программу и добавь в неё свои тренировки.</Text></View> : undefined}
        renderItem={({ item }) => <View style={currentStyles.otherCard}>
          <GlassFill kind="panel" />
          <Pressable accessibilityRole="button" accessibilityLabel={`Открыть программу ${item.name}`} style={styles.section} onPress={() => openProgram(item)}>
            <Text style={styles.cardTitle}>{item.name}</Text><Text style={styles.muted}>Тренировок: {item.workouts.length} · Упражнений: {item.workouts.reduce((total, workout) => total + workout.exercises.length, 0)}</Text><Text style={styles.accent}>Открыть программу →</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Сделать текущей программу ${item.name}`} disabled={changing} style={[currentStyles.choose, changing && styles.disabled]} onPress={() => void chooseCurrent(item.id)}><Text style={styles.accent}>{changing ? 'Сохраняем выбор…' : 'Сделать текущей'}</Text></Pressable>
        </View>}
      />
      <View style={currentStyles.footer}>
        <Pressable accessibilityRole="button" disabled={blocked} onPress={() => setCreating(true)} style={({ pressed }) => [currentStyles.createButton, (blocked || pressed) && styles.disabled]}>
          <Text style={currentStyles.createLabel}>+ Создать программу</Text>
        </Pressable>
      </View>
      {(creating || editing) && <ProgramEditor exercises={exercises} templates={templates} initialProgram={editing ?? undefined}
        onWorkoutCreated={(workout) => setTemplates((items) => [workout, ...items])} onClose={() => { setCreating(false); setEditing(null); }} onSaved={(program) => {
        setPrograms((items) => editing ? items.map((item) => item.id === program.id ? program : item) : [program, ...items]);
        setCreating(false); setEditing(null); setSelectedWorkoutIndex(null); setSelected(program);
        void load();
      }} />}
      <Modal visible={selected !== null && !editing} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.content}>
            <Pressable style={styles.secondary} onPress={() => setSelected(null)}><Text style={styles.text}>{selectedWorkoutIndex === null ? 'Закрыть программу' : 'Закрыть тренировку'}</Text></Pressable>
            {selected && <>
              <Text style={styles.title}>{selectedWorkoutIndex === null ? selected.name : selected.workouts[selectedWorkoutIndex]?.name}</Text>
              {selectedWorkoutIndex !== null && <Text style={styles.muted}>{selected.name}</Text>}
              <Pressable disabled={blocked} style={[styles.primary, blocked && styles.disabled]} onPress={() => setEditing(selected)}><Text style={styles.primaryLabel}>Редактировать программу</Text></Pressable>
              {selected.workouts.map((workout, index) => selectedWorkoutIndex !== null && selectedWorkoutIndex !== index ? null : <View key={index} style={styles.card}>
                <Text style={styles.cardTitle}>{index + 1}. {workout.name}</Text>
                <Text style={styles.muted}>{getWorkoutDayLabel(workout.weekday, today)}</Text>
                {workout.exercises.map((exercise, exerciseIndex) => <View key={exerciseIndex} style={styles.section}><Text style={styles.text}>{exercises.find((item) => item.id === exercise.exerciseId)?.name ?? 'Упражнение недоступно'}</Text><Text style={styles.muted}>Подходы: {exercise.sets} · Повторения: {exercise.repetitions}</Text></View>)}
              </View>)}
            </>}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const createCurrentStyles = (theme: AppTheme) => StyleSheet.create({
  list: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24, gap: 12 },
  footer: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 16 },
  createButton: { minHeight: 48, padding: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.accentBorder, borderRadius: 14, backgroundColor: theme.colors.background },
  createLabel: { color: theme.colors.primary, fontSize: 14, fontWeight: '400' },
  section: { gap: 12, marginBottom: 8 },
  caption: { color: theme.colors.textSecondary, fontSize: 11, fontWeight: '500' },
  card: { padding: 22, gap: 16, borderRadius: 24, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden' },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: '700', flex: 1 },
  programHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  workoutSection: { gap: 10, marginTop: 12 },
  sectionTitle: { color: theme.colors.text, fontSize: 17, fontWeight: '600', flexShrink: 1 },
  count: { color: theme.colors.textSecondary, fontSize: 12 },
  workoutCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 84, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 16, overflow: 'hidden' },
  workoutBadge: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: theme.colors.surfaceRaised },
  todayWorkoutBadge: { backgroundColor: theme.colors.primary },
  badgeLabel: { color: theme.colors.textSecondary, fontSize: 15, fontWeight: '600' },
  todayBadgeLabel: { color: theme.colors.onPrimary },
  workoutInfo: { flex: 1, gap: 6 },
  workoutTitle: { color: theme.colors.text, fontSize: 15, fontWeight: '600' },
  workoutMeta: { color: theme.colors.textSecondary, fontSize: 12 },
  workoutDate: { maxWidth: 94, alignItems: 'flex-end', gap: 6 },
  dateLabel: { color: theme.colors.textSecondary, fontSize: 11, textAlign: 'right' },
  todayDateLabel: { color: theme.colors.primary },
  arrow: { color: theme.colors.textSecondary, fontSize: 26, lineHeight: 28 },
  otherCard: { padding: 18, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden' },
  choose: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 12 },
});

