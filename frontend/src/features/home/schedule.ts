import { getLocalWeekday } from '@/features/programs/schedule';
import type { Program } from '@/features/programs/types';

export function getRhythmDays(program: Program | null, today = new Date()) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + index - 6);
    const weekday = getLocalWeekday(date);
    return {
      key: date.toDateString(),
      day: date.getDate(),
      weekday,
      today: index === 6,
      planned: program?.workouts.filter((workout) => workout.weekday === weekday).length ?? 0,
    };
  });
}
