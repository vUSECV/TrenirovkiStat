import type { SQLiteDatabase } from 'expo-sqlite';

import { workoutSessionSchema, type CompletedWorkout, type WorkoutDraft, type WorkoutSession } from '@/features/workouts/session';
import { buildPastWorkout, type PastWorkoutInput } from '@/features/workouts/pastWorkout';
import { getDatabase } from './database';

type WorkoutRow = { id: number; payload: string; completedAt: number | null };

function readSession(row: WorkoutRow): WorkoutSession {
  return { id: row.id, ...workoutSessionSchema.parse(JSON.parse(row.payload)) };
}

export async function getActiveWorkout(): Promise<WorkoutSession | null> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<WorkoutRow>('SELECT id, payload, completedAt FROM workout_sessions WHERE completedAt IS NULL');
  return rows[0] ? readSession(rows[0]) : null;
}

export async function beginWorkout(draft: WorkoutDraft): Promise<WorkoutSession> {
  const values = workoutSessionSchema.parse(draft);
  const db = await getDatabase();
  const result = await db.runAsync('INSERT INTO workout_sessions (payload) VALUES (?) ON CONFLICT DO NOTHING', JSON.stringify(values));
  if (result.changes === 1) return { id: result.lastInsertRowId, ...values };
  const existing = await getActiveWorkout();
  if (!existing) throw new Error('Не удалось начать тренировку');
  return existing;
}

export async function saveWorkout(session: WorkoutSession): Promise<void> {
  const payload = JSON.stringify(workoutSessionSchema.parse(session));
  const db = await getDatabase();
  const result = await db.runAsync('UPDATE workout_sessions SET payload = ? WHERE id = ? AND completedAt IS NULL', payload, session.id);
  if (result.changes !== 1) throw new Error('Активная тренировка не найдена');
}

export async function finishWorkout(session: WorkoutSession, now = Date.now()): Promise<void> {
  const values = workoutSessionSchema.parse(session);
  const exercises = values.exercises.map((exercise) => ({ ...exercise, sets: exercise.sets.filter((set) => set.done) }))
    .filter((exercise) => exercise.sets.length > 0);
  if (exercises.length === 0) throw new Error('Отметь хотя бы один подход');
  const payload = JSON.stringify({ ...values, exercises, restUntil: null });
  const db = await getDatabase();
  const result = await db.runAsync('UPDATE workout_sessions SET payload = ?, completedAt = ? WHERE id = ? AND completedAt IS NULL', payload, now, session.id);
  if (result.changes !== 1) throw new Error('Активная тренировка не найдена');
}

export async function discardWorkout(id: number): Promise<void> {
  const db = await getDatabase();
  const result = await db.runAsync('DELETE FROM workout_sessions WHERE id = ? AND completedAt IS NULL', id);
  if (result.changes !== 1) throw new Error('Активная тренировка не найдена');
}

export async function deleteCompletedWorkout(id: number): Promise<void> {
  const db = await getDatabase();
  const result = await db.runAsync('DELETE FROM workout_sessions WHERE id = ? AND completedAt IS NOT NULL', id);
  if (result.changes !== 1) throw new Error('Завершённая тренировка не найдена');
}

export async function addPastWorkout(input: PastWorkoutInput): Promise<CompletedWorkout> {
  const { completedAt, ...workout } = buildPastWorkout(input);
  const db = await getDatabase();
  const result = await db.runAsync(
    'INSERT INTO workout_sessions (payload, completedAt) VALUES (?, ?)', JSON.stringify(workout), completedAt,
  );
  return { id: result.lastInsertRowId, ...workout, completedAt };
}

export async function updateCompletedWorkout(original: CompletedWorkout, input: PastWorkoutInput): Promise<CompletedWorkout> {
  const { completedAt, ...draft } = buildPastWorkout(input, original);
  const workout = workoutSessionSchema.parse(draft);
  const db = await getDatabase();
  const [row] = await db.getAllAsync<WorkoutRow>(
    'SELECT id, payload, completedAt FROM workout_sessions WHERE id = ? AND completedAt IS NOT NULL', original.id,
  );
  const staleMessage = 'Запись изменилась или была удалена. Закрой форму и открой тренировку заново.';
  if (!row || row.completedAt !== original.completedAt ||
      JSON.stringify(readSession(row)) !== JSON.stringify({ id: original.id, ...workoutSessionSchema.parse(original) })) {
    throw new Error(staleMessage);
  }
  const result = await db.runAsync(
    'UPDATE workout_sessions SET payload = ?, completedAt = ? WHERE id = ? AND completedAt = ? AND payload = ?',
    JSON.stringify(workout), completedAt, original.id, original.completedAt, row.payload,
  );
  if (result.changes !== 1) throw new Error(staleMessage);
  return { id: original.id, ...workout, completedAt };
}

export async function getWorkoutHistory(limit?: number): Promise<CompletedWorkout[]> {
  return readWorkoutHistory(await getDatabase(), limit);
}

export async function readWorkoutHistory(db: SQLiteDatabase, limit?: number): Promise<CompletedWorkout[]> {
  const sql = 'SELECT id, payload, completedAt FROM workout_sessions WHERE completedAt IS NOT NULL ORDER BY completedAt DESC, id DESC';
  const rows = limit === undefined ? await db.getAllAsync<WorkoutRow>(sql) : await db.getAllAsync<WorkoutRow>(`${sql} LIMIT ?`, limit);
  return rows.flatMap((row) => row.completedAt === null ? [] : [{ ...readSession(row), completedAt: row.completedAt }]);
}
