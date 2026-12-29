import { z } from 'zod';

const nameSchema = z.string().trim().min(1, 'Укажи название').max(120, 'Не больше 120 символов');

export const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type Weekday = typeof weekdays[number];
export const weekdayLabels: Record<Weekday, string> = {
  monday: 'Понедельник', tuesday: 'Вторник', wednesday: 'Среда', thursday: 'Четверг',
  friday: 'Пятница', saturday: 'Суббота', sunday: 'Воскресенье',
};

export const workoutTemplateSchema = z.object({
  name: nameSchema,
  exercises: z.array(z.object({
    exerciseId: z.number().int().positive('Выбери упражнение'),
    sets: z.number().int().min(1, 'Минимум 1 подход').max(100, 'Не больше 100 подходов'),
    repetitions: z.number().int().min(1, 'Минимум 1 повторение').max(1000, 'Не больше 1000 повторений'),
  })).min(1, 'Добавь хотя бы одно упражнение'),
});

const programWorkoutSchema = workoutTemplateSchema.extend({
  weekday: z.enum(weekdays).nullable().optional(),
  workoutTemplateId: z.number().int().positive().optional(),
});

export const programSchema = z.object({
  name: nameSchema,
  workouts: z.array(programWorkoutSchema).min(1, 'Добавь хотя бы одну тренировку'),
});

export type WorkoutTemplateInput = z.infer<typeof workoutTemplateSchema>;
export type WorkoutTemplate = WorkoutTemplateInput & { id: number };
export type WorkoutTemplateEdit = { original: WorkoutTemplate; values: WorkoutTemplateInput };
export type ProgramWorkout = z.infer<typeof programWorkoutSchema>;
export type ProgramInput = z.infer<typeof programSchema>;
export type Program = ProgramInput & { id: number };

export function sameWorkoutContent(a: WorkoutTemplateInput, b: WorkoutTemplateInput) {
  return a.name === b.name && JSON.stringify(a.exercises) === JSON.stringify(b.exercises);
}
