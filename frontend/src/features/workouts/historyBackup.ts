import { z } from 'zod';

import { localDateKey } from './historyCalendar';
import { workoutSessionSchema } from './session';

const backupExerciseSchema = workoutSessionSchema.shape.exercises.element.omit({ exerciseId: true }).extend({
  catalogKey: z.string().min(1).nullable(),
  customKey: z.string().regex(/^[a-f0-9]{32}$/).nullable(),
  libraryName: z.string(),
  libraryVideoUrl: z.string(),
}).refine(({ catalogKey, customKey }) => Boolean(catalogKey) !== Boolean(customKey));

const backupWorkoutSchema = z.object({
  ...workoutSessionSchema.shape,
  completedAt: z.number().int().nonnegative(),
  exercises: z.array(backupExerciseSchema).min(1),
}).refine((workout) => workout.exercises.every(({ sets }) => sets.length > 0));

export const backupWorkoutsSchema = z.array(backupWorkoutSchema);
export const cloudHistorySchema = z.object({
  revision: z.number().int().nonnegative(),
  workouts: backupWorkoutsSchema,
});

export type HistoryBackupWorkout = z.infer<typeof backupWorkoutSchema>;
export type CloudHistory = z.infer<typeof cloudHistorySchema>;
export type HistoryBackupMode = 'new' | 'replace';

export function backupDay(workout: Pick<HistoryBackupWorkout, 'startedAt'>) {
  return localDateKey(new Date(workout.startedAt));
}

function groupByDay(workouts: HistoryBackupWorkout[]) {
  const groups = new Map<string, HistoryBackupWorkout[]>();
  for (const workout of workouts) {
    const day = backupDay(workout);
    const group = groups.get(day);
    if (group) group.push(workout);
    else groups.set(day, [workout]);
  }
  return groups;
}

export function sameBackupHistory(left: HistoryBackupWorkout[], right: HistoryBackupWorkout[]) {
  if (left.length !== right.length) return false;
  const leftRecords = left.map((workout) => JSON.stringify(workout)).sort();
  const rightRecords = right.map((workout) => JSON.stringify(workout)).sort();
  return leftRecords.every((record, index) => record === rightRecords[index]);
}

export function planHistoryTransfer(destination: HistoryBackupWorkout[], incoming: HistoryBackupWorkout[]) {
  const destinationByDay = groupByDay(destination);
  const added: HistoryBackupWorkout[] = [];
  const replacements: HistoryBackupWorkout[] = [];
  const conflictingDays = new Set<string>();

  for (const [day, workouts] of groupByDay(incoming)) {
    const existing = destinationByDay.get(day);
    if (!existing) added.push(...workouts);
    else if (!sameBackupHistory(existing, workouts)) {
      conflictingDays.add(day);
      replacements.push(...workouts);
    }
  }

  return { added, replacements, conflictingDays };
}
