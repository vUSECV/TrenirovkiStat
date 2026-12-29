import { weekdays, weekdayLabels, type Weekday } from './types';

export function getLocalWeekday(date = new Date()): Weekday {
  return weekdays[(date.getDay() + 6) % 7]!;
}

export function getWorkoutDayLabel(weekday: Weekday | null | undefined, today: Weekday): string {
  if (!weekday) return 'День не назначен';
  return weekday === today ? 'Сегодня' : weekdayLabels[weekday];
}

export function getDayRefreshDelay(now = new Date()): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(100, Math.min(60_000, midnight.getTime() - now.getTime() + 50));
}
