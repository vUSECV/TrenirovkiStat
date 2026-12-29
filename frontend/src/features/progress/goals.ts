import { z } from 'zod';

import type { CompletedWorkout } from '@/features/workouts/session';

export const goalPeriodSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('month'), year: z.number().int().min(100).max(9999), month: z.number().int().min(0).max(11) }),
  z.object({ kind: z.literal('year'), year: z.number().int().min(100).max(9999) }),
]);

export const goalSchema = z.object({
  period: goalPeriodSchema,
  exercises: z.array(z.object({
    exerciseId: z.number().int().positive(),
    name: z.string().trim().min(1),
    weight: z.number().nonnegative(),
    reps: z.number().int().min(1).max(1000),
  })).min(1).refine((items) => new Set(items.map((item) => item.exerciseId)).size === items.length),
});

export type GoalPeriod = z.infer<typeof goalPeriodSchema>;
export type GoalInput = z.infer<typeof goalSchema>;
export type Goal = GoalInput & { id: number };
type Approach = { weight: number; reps: number };

export function periodForDate(kind: GoalPeriod['kind'], date = new Date()): GoalPeriod {
  const year = date.getFullYear();
  return kind === 'year' ? { kind, year } : { kind, year, month: date.getMonth() };
}

export function shiftPeriod(period: GoalPeriod, offset: number): GoalPeriod {
  const date = period.kind === 'year'
    ? new Date(period.year + offset, 0, 1)
    : new Date(period.year, period.month + offset, 1);
  const next = goalPeriodSchema.safeParse(periodForDate(period.kind, date));
  return next.success ? next.data : period;
}

export function periodBounds(period: GoalPeriod) {
  const start = period.kind === 'year' ? new Date(period.year, 0, 1) : new Date(period.year, period.month, 1);
  const end = period.kind === 'year' ? new Date(period.year + 1, 0, 1) : new Date(period.year, period.month + 1, 1);
  return { start, end };
}

export function samePeriod(a: GoalPeriod, b: GoalPeriod) {
  return a.kind === b.kind && a.year === b.year && (a.kind === 'year' || (b.kind === 'month' && a.month === b.month));
}

export function getGoalProgress(goals: Goal[], history: CompletedWorkout[], period: GoalPeriod) {
  const { start, end } = periodBounds(period);
  const periodGoals = goals.filter((goal) => samePeriod(goal.period, period));
  const exerciseIds = new Set(periodGoals.flatMap((goal) => goal.exercises.map((item) => item.exerciseId)));
  const approaches = new Map<number, Approach[]>();
  for (const workout of history) {
    if (workout.startedAt < start.getTime() || workout.startedAt >= end.getTime()) continue;
    for (const exercise of workout.exercises) {
      if (!exerciseIds.has(exercise.exerciseId)) continue;
      const sets = exercise.sets.filter((set) => set.done).map((set) => ({
        weight: Number(set.weight.replace(',', '.')), reps: Number(set.reps),
      }));
      const recorded = approaches.get(exercise.exerciseId) ?? [];
      for (const set of sets) recorded.push(set);
      approaches.set(exercise.exerciseId, recorded);
    }
  }

  for (const sets of approaches.values()) sets.sort((a, b) => b.weight - a.weight || b.reps - a.reps);

  return periodGoals.map((goal) => {
    const exercises = goal.exercises.map((target) => {
      const sets = approaches.get(target.exerciseId) ?? [];
      const qualifying = sets.find((set) => set.reps >= target.reps);
      return { target, best: qualifying ?? sets[0], reached: qualifying !== undefined && qualifying.weight >= target.weight };
    });
    return { goal, exercises, reachedCount: exercises.filter((item) => item.reached).length };
  });
}
