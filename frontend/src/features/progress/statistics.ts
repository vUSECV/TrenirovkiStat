import { localDateKey } from '@/features/workouts/historyCalendar';
import type { CompletedWorkout } from '@/features/workouts/session';

export type WeightPoint = { date: Date; weight: number; reps: number };

function isBetterSet(candidate: WeightPoint, best: WeightPoint | null | undefined) {
  return !best || candidate.weight > best.weight || (candidate.weight === best.weight && (
    candidate.reps > best.reps || (candidate.reps === best.reps && candidate.date > best.date)
  ));
}

export function getProgress(history: CompletedWorkout[], exerciseId: number | undefined, month: Date) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1).getTime();
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime();
  const previousStart = new Date(month.getFullYear(), month.getMonth() - 1, 1).getTime();
  const daily = new Map<string, WeightPoint>();
  let monthCount = 0;
  let previousCount = 0;
  let bestWeight: number | null = null;
  let previousWeight: number | null = null;
  let record: WeightPoint | null = null;

  for (const workout of history) {
    const date = new Date(workout.startedAt);
    const currentMonth = workout.startedAt >= start && workout.startedAt < end;
    const previousMonth = workout.startedAt >= previousStart && workout.startedAt < start;
    let performed = false;

    for (const exercise of workout.exercises) {
      if (exercise.exerciseId !== exerciseId) continue;
      for (const set of exercise.sets) {
        if (!set.done) continue;
        performed = true;
        const weight = Number(set.weight.replace(',', '.'));
        const reps = Number(set.reps);
        const point = { date, weight, reps };
        if (isBetterSet(point, record)) record = point;
        if (weight <= 0) continue;
        if (previousMonth) previousWeight = Math.max(previousWeight ?? 0, weight);
        if (currentMonth) {
          bestWeight = Math.max(bestWeight ?? 0, weight);
          const key = localDateKey(date);
          if (isBetterSet(point, daily.get(key))) daily.set(key, point);
        }
      }
    }
    if (performed && currentMonth) monthCount += 1;
    if (performed && previousMonth) previousCount += 1;
  }

  return {
    points: [...daily.values()].sort((a, b) => a.date.getTime() - b.date.getTime()),
    bestWeight, previousWeight, record, monthCount, previousCount,
  };
}

export function weightLabel(weight: number) {
  return weight.toLocaleString('ru-RU', { maximumFractionDigits: 3 });
}
