import { getElapsedMs, type CompletedWorkout, type WorkoutSet } from './session';

export function localDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function calendarWeeks(month: Date): (Date | null)[][] {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const length = new Date(year, monthIndex + 1, 0).getDate();
  return Array.from({ length: Math.ceil((offset + length) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = week * 7 + column - offset + 1;
      return day >= 1 && day <= length ? new Date(year, monthIndex, day) : null;
    }),
  );
}

export function groupHistory(workouts: CompletedWorkout[]) {
  const days = new Map<string, { key: string; date: Date; data: CompletedWorkout[] }>();
  const ordered = [...workouts].sort((a, b) => b.startedAt - a.startedAt || b.id - a.id);
  for (const workout of ordered) {
    const date = new Date(workout.startedAt);
    const key = localDateKey(date);
    const day = days.get(key);
    if (day) day.data.push(workout);
    else days.set(key, { key, date, data: [workout] });
  }
  return [...days.values()];
}

function normalizeSearch(value: string) {
  return value.trim().toLowerCase().replaceAll('ё', 'е');
}

export function searchHistory(workouts: CompletedWorkout[], query: string) {
  const search = normalizeSearch(query);
  return workouts.filter((workout) => [workout.name, workout.programName, ...workout.exercises.map((exercise) => exercise.name)]
    .some((name) => normalizeSearch(name).includes(search)));
}

export function workoutVolume(workout: CompletedWorkout) {
  return workout.exercises.reduce((total, exercise) => total + exercise.sets.reduce((sum, set) =>
    set.done ? sum + Number(set.weight.replace(',', '.')) * Number(set.reps) : sum, 0), 0);
}

export function workoutDuration(workout: CompletedWorkout) {
  return getElapsedMs(workout, workout.completedAt);
}

export function durationLabel(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  if (minutes === 0 && milliseconds > 0) return '< 1 мин';
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} ч ${minutes % 60} мин` : `${minutes} мин`;
}

export function countLabel(count: number, one: string, few: string, many: string) {
  const last = count % 10;
  const teens = count % 100 >= 11 && count % 100 <= 14;
  const noun = !teens && last === 1 ? one : !teens && last >= 2 && last <= 4 ? few : many;
  return `${count} ${noun}`;
}

export function summarizeSets(sets: WorkoutSet[]) {
  const groups: { count: number; reps: string; weight: string }[] = [];
  for (const set of sets) {
    const previous = groups.at(-1);
    if (previous && previous.reps === set.reps && previous.weight === set.weight) previous.count += 1;
    else groups.push({ count: 1, reps: set.reps, weight: set.weight });
  }
  return groups.map(({ count, reps, weight }) => `${count} × ${reps}${weight ? ` · ${weight} кг` : ''}`).join('  /  ');
}
