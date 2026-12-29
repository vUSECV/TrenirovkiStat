import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Exercise } from '@/features/exercises/types';
import type { WorkoutTemplate, WorkoutTemplateInput } from '@/features/programs/types';
import { addWorkoutTemplate, getWorkoutTemplates, updateWorkoutTemplate } from '@/storage/workoutTemplateRepository';
import { createProgramEditorStyles } from './programEditorStyles';
import WorkoutEditor from './WorkoutEditor';
import { GlassFill, GlassFlatList } from '@/theme/Appearance';
import { useTheme, useThemeStyles } from '@/theme/theme';

type Props = {
  exercises: Exercise[];
  exercisesLoading: boolean;
  exercisesError: boolean;
  onRetryExercises: () => void;
};

export default function WorkoutLibrary({ exercises, exercisesLoading, exercisesError, onRetryExercises }: Props) {
  const theme = useTheme();
  const styles = useThemeStyles(createProgramEditorStyles);
  const [workouts, setWorkouts] = useState<WorkoutTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState<WorkoutTemplate | 'new' | null>(null);
  const blocked = loading || error || exercisesLoading || exercisesError || exercises.length === 0;
  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setWorkouts(await getWorkoutTemplates());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(input: WorkoutTemplateInput) {
    if (!editing) return;
    if (editing === 'new') {
      const workout = await addWorkoutTemplate(input);
      setWorkouts((items) => [workout, ...items]);
    } else {
      const workout = await updateWorkoutTemplate(editing, input);
      setWorkouts((items) => items.map((item) => item.id === workout.id ? workout : item));
    }
    setEditing(null);
  }

  return <>
    <GlassFlatList style={libraryStyles.list} data={workouts} keyExtractor={({ id }) => String(id)} contentContainerStyle={styles.content}
      ListHeaderComponent={exercisesError ? <View style={styles.section}>
        <Text style={styles.error}>Не удалось загрузить упражнения.</Text>
        <Pressable accessibilityRole="button" style={styles.secondary} onPress={onRetryExercises}>
          <Text style={styles.accent}>Повторить загрузку упражнений</Text>
        </Pressable>
      </View> : undefined}
      ListEmptyComponent={loading || exercisesLoading ? <ActivityIndicator color={theme.colors.primary} /> : error ? <View style={styles.section}>
        <Text style={styles.error}>Не удалось загрузить тренировки.</Text>
        <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => void load()}><Text style={styles.accent}>Повторить</Text></Pressable>
      </View> : <Text style={styles.muted}>Создай тренировку, чтобы добавлять её в программы.</Text>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`Редактировать тренировку ${item.name}`}
        disabled={blocked} style={[styles.card, libraryStyles.glassCard]} onPress={() => setEditing(item)}>
        <GlassFill kind="panel" />
        <Text style={styles.cardTitle}>{item.name}</Text>
        <Text style={styles.muted}>Упражнений: {item.exercises.length}</Text>
        <Text style={styles.accent}>Редактировать</Text>
      </Pressable>}
    />
    <View style={libraryStyles.footer}>
      <Pressable accessibilityRole="button" disabled={blocked} style={[styles.primary, blocked && styles.disabled]} onPress={() => setEditing('new')}>
        <Text style={styles.primaryLabel}>+ Создать тренировку</Text>
      </Pressable>
    </View>
    {editing && <WorkoutEditor exercises={exercises} initialWorkout={editing === 'new' ? undefined : editing}
      inLibrary onClose={() => setEditing(null)} onSave={save} />}
  </>;
}

const libraryStyles = StyleSheet.create({
  glassCard: { backgroundColor: 'transparent', overflow: 'hidden' },
  list: { flex: 1 },
  footer: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 16 },
});
