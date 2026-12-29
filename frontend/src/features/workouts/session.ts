import { z } from 'zod';

import type { Exercise } from '@/features/exercises/types';
import type { Program } from '@/features/programs/types';

export const restDuration = 150_000;

const setSchema = z.object({ weight: z.string(), reps: z.string(), done: z.boolean() });
export type WorkoutSet = z.infer<typeof setSchema>;

export function canCompleteSet(set: WorkoutSet) {
  const weightValid = set.weight === '' || (/^\d+(?:[.,]\d+)?$/.test(set.weight) && Number.isFinite(Number(set.weight.replace(',', '.'))));
  return weightValid && /^\d+$/.test(set.reps) && Number(set.reps) >= 1 && Number(set.reps) <= 1000;
}

export const workoutSessionSchema = z.object({
  name: z.string(),
  programName: z.string(),
  startedAt: z.number().int().nonnegative(),
  pausedAt: z.number().int().nonnegative().nullable(),
  pausedMs: z.number().int().nonnegative(),
  restUntil: z.number().int().nonnegative().nullable(),
  exercises: z.array(z.object({
    exerciseId: z.number().int().positive(),
    name: z.string(),
    videoUrl: z.string(),
    sets: z.array(setSchema.refine((set) => !set.done || canCompleteSet(set))),
    previous: z.array(setSchema),
  })),
}).refine((session) => session.programName === '' || session.exercises.length > 0);

export type WorkoutDraft = z.infer<typeof workoutSessionSchema>;
export type WorkoutSession = WorkoutDraft & { id: number };
export type CompletedWorkout = WorkoutSession & { completedAt: number };

export function createFreeWorkoutDraft(now = Date.now()): WorkoutDraft {
  return {
    name: 'Свободная тренировка', programName: '', startedAt: now,
    pausedAt: null, pausedMs: 0, restUntil: null, exercises: [],
  };
}

export function addFreeExercise(session: WorkoutSession, exercise: Exercise): WorkoutSession {
  if (session.programName || session.exercises.some((item) => item.exerciseId === exercise.id)) return session;
  return {
    ...session,
    exercises: [...session.exercises, {
      exerciseId: exercise.id, name: exercise.name, videoUrl: exercise.videoUrl,
      sets: [{ weight: '', reps: '', done: false }], previous: [],
    }],
  };
}

export function moveWorkoutExercise(session: WorkoutSession, index: number, direction: -1 | 1): WorkoutSession {
  const target = index + direction;
  const exercise = session.exercises[index];
  const neighbor = session.exercises[target];
  if (!exercise || !neighbor) return session;

  const exercises = [...session.exercises];
  exercises[index] = neighbor;
  exercises[target] = exercise;
  return { ...session, exercises };
}

export function createWorkoutDraft(program: Program, index: number, library: Exercise[], history: CompletedWorkout[], now = Date.now()): WorkoutDraft {
  const workout = program.workouts[index];
  if (!workout) throw new Error('Тренировка не найдена');
  return {
    name: workout.name, programName: program.name, startedAt: now, pausedAt: null, pausedMs: 0, restUntil: null,
    exercises: workout.exercises.map((plan) => {
      const exercise = library.find((item) => item.id === plan.exerciseId);
      const previous = history.flatMap((session) => session.exercises).find((item) => item.exerciseId === plan.exerciseId)?.sets ?? [];
      return {
        exerciseId: plan.exerciseId, name: exercise?.name ?? 'Упражнение недоступно', videoUrl: exercise?.videoUrl ?? '', previous,
        sets: Array.from({ length: plan.sets }, (_, setIndex) => ({ weight: previous[setIndex]?.weight ?? '', reps: String(plan.repetitions), done: false })),
      };
    }),
  };
}

export function getElapsedMs(session: WorkoutDraft, now: number) {
  return Math.max(0, (session.pausedAt ?? now) - session.startedAt - session.pausedMs);
}

export function getRestMs(session: WorkoutDraft, now: number) {
  return session.restUntil === null ? 0 : Math.max(0, session.restUntil - (session.pausedAt ?? now));
}

export function togglePause(session: WorkoutSession, now: number): WorkoutSession {
  if (session.pausedAt === null) return { ...session, pausedAt: now };
  const pause = Math.max(0, now - session.pausedAt);
  return {
    ...session, pausedAt: null, pausedMs: session.pausedMs + pause,
    restUntil: session.restUntil === null ? null : session.restUntil + pause,
  };
}

export function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
