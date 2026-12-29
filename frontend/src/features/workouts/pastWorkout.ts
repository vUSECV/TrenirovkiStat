import { z } from 'zod';

import { localDateKey, workoutDuration } from './historyCalendar';
import { canCompleteSet, createFreeWorkoutDraft, type CompletedWorkout } from './session';

const minute = 60_000;

function parseLocalStart(date: string, time: string): number | null {
  if (!/^\d{2}\.\d{2}\.\d{4}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [day = 0, month = 0, year = 0] = date.split('.').map(Number);
  const [hours = -1, minutes = -1] = time.split(':').map(Number);
  const local = new Date(year, month - 1, day, hours, minutes);
  if (local.getFullYear() !== year || local.getMonth() !== month - 1 || local.getDate() !== day || local.getHours() !== hours || local.getMinutes() !== minutes) return null;
  return local.getTime() >= 0 ? local.getTime() : null;
}

const pastWorkoutFields = z.object({
  name: z.string().trim().min(1, 'Укажи название тренировки').max(120, 'Не больше 120 символов'),
  date: z.string().regex(/^\d{2}\.\d{2}\.\d{4}$/, 'Укажи дату в формате ДД.ММ.ГГГГ'),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Укажи время в формате ЧЧ:ММ'),
  duration: z.string().regex(/^\d+$/, 'Укажи длительность в минутах'),
  exercises: z.array(z.object({
    exerciseId: z.number().int().positive(),
    name: z.string().min(1),
    videoUrl: z.string(),
    sets: z.array(z.object({ weight: z.string().trim(), reps: z.string().trim() }).refine(
      (set) => canCompleteSet({ ...set, done: true }),
      { path: ['reps'], message: 'Укажи корректный вес и от 1 до 1000 повторений' },
    )).min(1, 'Добавь хотя бы один подход'),
  })).min(1, 'Добавь хотя бы одно упражнение'),
});

export type PastWorkoutInput = z.infer<typeof pastWorkoutFields>;

function timingFields(workout: CompletedWorkout) {
  const date = new Date(workout.startedAt);
  const time = [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
  return {
    date: localDateKey(date).split('-').reverse().join('.'),
    time,
    duration: String(Math.floor(workoutDuration(workout) / minute)),
  };
}

export function completedWorkoutInput(workout: CompletedWorkout): PastWorkoutInput {
  return {
    ...timingFields(workout),
    name: workout.name,
    exercises: workout.exercises.map(({ exerciseId, name, videoUrl, sets }) => ({
      exerciseId, name, videoUrl,
      sets: sets.filter((set) => set.done).map(({ weight, reps }) => ({ weight, reps })),
    })),
  };
}

function workoutTiming(values: PastWorkoutInput, original?: CompletedWorkout) {
  const fields = original && timingFields(original);
  const sameStart = original && fields?.date === values.date && fields.time === values.time;
  const sameDuration = fields && Number(fields.duration) === Number(values.duration);
  const startedAt = sameStart ? original.startedAt : parseLocalStart(values.date, values.time);
  if (startedAt === null) return null;

  const elapsed = original ? workoutDuration(original) : 0;
  const duration = sameDuration ? elapsed : Number(values.duration) * minute;
  const excluded = original ? original.completedAt - original.startedAt - elapsed : 0;
  return { startedAt, completedAt: startedAt + duration + excluded };
}

export function getPastWorkoutSchema(original?: CompletedWorkout) {
  const originalDuration = original && Number(timingFields(original).duration);
  return pastWorkoutFields.superRefine((value, context) => {
    const duration = Number(value.duration);
    if (duration !== originalDuration && (duration < 1 || duration > 1440)) {
      context.addIssue({ code: 'custom', path: ['duration'], message: 'Допустимо от 1 до 1440 минут' });
      return;
    }
    const timing = workoutTiming(value, original);
    if (!timing) {
      context.addIssue({ code: 'custom', path: ['date'], message: 'Проверь дату и время начала' });
    } else if (timing.completedAt !== original?.completedAt && timing.completedAt > Date.now()) {
      context.addIssue({ code: 'custom', path: ['duration'], message: 'Тренировка должна уже закончиться' });
    }
  });
}

export function buildPastWorkout(input: PastWorkoutInput, original?: CompletedWorkout) {
  const values = getPastWorkoutSchema(original).parse(input);
  const timing = workoutTiming(values, original);
  if (!timing) throw new Error('Некорректное время начала');
  const { programName, pausedAt, pausedMs } = original ?? createFreeWorkoutDraft(timing.startedAt);
  const completionShift = original ? timing.completedAt - original.completedAt : 0;
  return {
    ...timing,
    name: values.name,
    programName,
    pausedAt: pausedAt === null ? null : pausedAt + completionShift,
    pausedMs,
    restUntil: null,
    exercises: values.exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => ({ ...set, done: true })),
      previous: original?.exercises.find((item) => item.exerciseId === exercise.exerciseId)?.previous ?? [],
    })),
  };
}
