import type { SQLiteDatabase } from 'expo-sqlite';

import { exerciseSchema } from '@/features/exercises/types';
import { backupDay, backupWorkoutsSchema, planHistoryTransfer, sameBackupHistory, type HistoryBackupMode, type HistoryBackupWorkout } from '@/features/workouts/historyBackup';
import { workoutSessionSchema } from '@/features/workouts/session';
import { getDatabase } from './database';
import { readWorkoutHistory } from './workoutRepository';

type BackupExercise = HistoryBackupWorkout['exercises'][number];
type LibraryExercise = { id: number; catalogKey: string | null; name: string; videoUrl: string };
type ExerciseKey = { exerciseId: number; backupKey: string };

function backupExerciseKey({ catalogKey, customKey }: Pick<BackupExercise, 'catalogKey' | 'customKey'>) {
  return catalogKey ? `catalog:${catalogKey}` : `custom:${customKey}`;
}

async function readHistory(db: SQLiteDatabase) {
  await db.execAsync(`CREATE TABLE IF NOT EXISTS history_backup_exercise_keys (
    exerciseId INTEGER PRIMARY KEY,
    backupKey TEXT NOT NULL UNIQUE
  )`);
  const library = await db.getAllAsync<LibraryExercise>('SELECT id, catalogKey, name, videoUrl FROM exercises');
  const existingKeys = await db.getAllAsync<ExerciseKey>('SELECT exerciseId, backupKey FROM history_backup_exercise_keys');
  const completed = await readWorkoutHistory(db);
  const byId = new Map(library.map((exercise) => [exercise.id, exercise]));
  const keys = new Map(existingKeys.map(({ exerciseId, backupKey }) => [exerciseId, backupKey]));
  const historyIds = new Set(completed.flatMap(({ exercises }) => exercises.map(({ exerciseId }) => exerciseId)));
  for (const id of historyIds) {
    if (byId.get(id)?.catalogKey || keys.has(id)) continue;
    const [row] = await db.getAllAsync<ExerciseKey>(
      'INSERT INTO history_backup_exercise_keys (exerciseId, backupKey) VALUES (?, lower(hex(randomblob(16)))) RETURNING backupKey', id,
    );
    if (!row) throw new Error('Не удалось подготовить идентификатор упражнения.');
    keys.set(id, row.backupKey);
  }
  const backup = backupWorkoutsSchema.parse(completed.map(({ exercises, ...workout }) => ({
    ...workout,
    exercises: exercises.map(({ exerciseId, ...exercise }) => {
      const current = byId.get(exerciseId);
      const catalogKey = current?.catalogKey ?? null;
      return {
        ...exercise,
        catalogKey,
        customKey: catalogKey ? null : keys.get(exerciseId),
        libraryName: current?.name ?? exercise.name,
        libraryVideoUrl: current?.videoUrl ?? exercise.videoUrl,
      };
    }),
  })));
  const ids = new Map<string, number>();
  for (const [id, customKey] of keys) {
    ids.set(backupExerciseKey({ catalogKey: null, customKey }), id);
  }
  for (const { id, catalogKey } of library) {
    if (catalogKey) ids.set(backupExerciseKey({ catalogKey, customKey: null }), id);
  }
  return { ids, completed, backup };
}

export async function readLocalHistoryBackup() {
  const db = await getDatabase();
  let snapshot: HistoryBackupWorkout[] = [];
  await db.withExclusiveTransactionAsync(async (transaction) => {
    snapshot = (await readHistory(transaction)).backup;
  });
  return snapshot;
}

async function mapExercise(db: SQLiteDatabase, ids: Map<string, number>, exercise: BackupExercise) {
  const key = backupExerciseKey(exercise);
  const existing = ids.get(key);
  if (existing !== undefined) return existing;
  if (!exercise.customKey) throw new Error('В копии есть упражнение из более новой версии каталога.');

  const name = exercise.libraryName.trim() || exercise.name.trim() || 'Упражнение из копии';
  const fallback = exerciseSchema.safeParse({ name, videoUrl: exercise.libraryVideoUrl });
  const workoutExercise = fallback.success ? fallback.data : { name: name.slice(0, 120), videoUrl: '' };
  const result = await db.runAsync('INSERT INTO exercises (name, videoUrl) VALUES (?, ?)', workoutExercise.name, workoutExercise.videoUrl);
  await db.runAsync(
    'INSERT INTO history_backup_exercise_keys (exerciseId, backupKey) VALUES (?, ?)', result.lastInsertRowId, exercise.customKey,
  );
  ids.set(key, result.lastInsertRowId);
  return result.lastInsertRowId;
}

export async function restoreLocalHistory(
  snapshot: HistoryBackupWorkout[],
  expected: HistoryBackupWorkout[],
  mode: HistoryBackupMode,
) {
  const db = await getDatabase();
  let restored = 0;
  await db.withExclusiveTransactionAsync(async (transaction) => {
    const { backup, completed, ids } = await readHistory(transaction);
    if (!sameBackupHistory(backup, expected)) {
      throw new Error('История на телефоне изменилась. Повтори загрузку и снова проверь даты.');
    }
    const plan = planHistoryTransfer(backup, snapshot);
    if (mode === 'replace') {
      for (const workout of completed) {
        if (plan.conflictingDays.has(backupDay(workout))) {
          await transaction.runAsync('DELETE FROM workout_sessions WHERE id = ? AND completedAt IS NOT NULL', workout.id);
        }
      }
    }
    const incoming = mode === 'replace' ? [...plan.added, ...plan.replacements] : plan.added;
    for (const { completedAt, exercises, ...workout } of incoming) {
      const mapped = [];
      for (const exercise of exercises) {
        const { catalogKey, customKey, libraryName, libraryVideoUrl, ...recorded } = exercise;
        const exerciseId = await mapExercise(transaction, ids, { ...recorded, catalogKey, customKey, libraryName, libraryVideoUrl });
        mapped.push({ ...recorded, exerciseId });
      }
      const payload = JSON.stringify(workoutSessionSchema.parse({ ...workout, exercises: mapped }));
      await transaction.runAsync('INSERT INTO workout_sessions (payload, completedAt) VALUES (?, ?)', payload, completedAt);
    }
    restored = incoming.length;
  });
  return restored;
}
