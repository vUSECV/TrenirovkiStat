import type { SQLiteDatabase } from 'expo-sqlite';

import { workoutTemplateSchema, type WorkoutTemplate, type WorkoutTemplateEdit, type WorkoutTemplateInput } from '@/features/programs/types';
import { getDatabase } from './database';

export const workoutNotFound = 'Тренировка изменилась. Открой её заново и повтори правки.';

export async function getWorkoutTemplates(connection?: SQLiteDatabase): Promise<WorkoutTemplate[]> {
  const db = connection ?? await getDatabase();
  const rows = await db.getAllAsync<{ id: number; name: string; exercises: string }>(
    'SELECT id, name, exercises FROM workout_templates ORDER BY id DESC',
  );
  return rows.map(({ id, name, exercises }) => ({ id, ...workoutTemplateSchema.parse({ name, exercises: JSON.parse(exercises) }) }));
}

export async function checkWorkoutExercises(db: SQLiteDatabase, workouts: WorkoutTemplateInput[]) {
  const exercises = await db.getAllAsync<{ id: number }>('SELECT id FROM exercises');
  const availableIds = new Set(exercises.map(({ id }) => id));
  if (workouts.some((workout) => workout.exercises.some(({ exerciseId }) => !availableIds.has(exerciseId)))) {
    throw new Error('Некоторые упражнения недоступны. Выбери упражнения из библиотеки.');
  }
}

export async function applyWorkoutTemplateEdit(db: SQLiteDatabase, { original, values }: WorkoutTemplateEdit): Promise<WorkoutTemplate> {
  const before = workoutTemplateSchema.parse(original);
  const workout = workoutTemplateSchema.parse(values);
  const result = await db.runAsync(
    'UPDATE workout_templates SET name = ?, exercises = ? WHERE id = ? AND name = ? AND exercises = ?',
    workout.name, JSON.stringify(workout.exercises), original.id, before.name, JSON.stringify(before.exercises),
  );
  if (result.changes !== 1) throw new Error(workoutNotFound);
  return { ...workout, id: original.id };
}

export async function addWorkoutTemplate(input: WorkoutTemplateInput): Promise<WorkoutTemplate> {
  const workout = workoutTemplateSchema.parse(input);
  const db = await getDatabase();
  let id = 0;
  await db.withExclusiveTransactionAsync(async (transaction) => {
    await checkWorkoutExercises(transaction, [workout]);
    const result = await transaction.runAsync(
      'INSERT INTO workout_templates (name, exercises) VALUES (?, ?)', workout.name, JSON.stringify(workout.exercises),
    );
    id = result.lastInsertRowId;
  });
  return { ...workout, id };
}

export async function updateWorkoutTemplate(original: WorkoutTemplate, values: WorkoutTemplateInput): Promise<WorkoutTemplate> {
  const workout = workoutTemplateSchema.parse(values);
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    await checkWorkoutExercises(transaction, [workout]);
    await applyWorkoutTemplateEdit(transaction, { original, values: workout });
  });
  return { ...workout, id: original.id };
}
