import { workoutDuration } from '@/features/workouts/historyCalendar';
import type { CompletedWorkout } from '@/features/workouts/session';

export function getHomeWorkoutSummary(history: CompletedWorkout[], today = new Date()) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6).getTime();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  let count = 0;
  let duration = 0;
  let latest: CompletedWorkout | undefined;

  for (const workout of history) {
    if (!latest || workout.completedAt > latest.completedAt || (workout.completedAt === latest.completedAt && workout.id > latest.id)) {
      latest = workout;
    }
    if (workout.startedAt < start || workout.startedAt >= end) continue;
    count += 1;
    duration += workoutDuration(workout);
  }

  return { count, duration, latest };
}
