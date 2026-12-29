import { z } from 'zod';

export const exerciseAnimationPrefix = 'gymgif:';

export const exerciseSchema = z.object({
  name: z.string().trim().min(1, 'Укажи название упражнения').max(120, 'Не больше 120 символов'),
  videoUrl: z.string().trim().refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
      return false;
    }
  }, 'Укажи корректную ссылку с https:// или оставь поле пустым'),
});

export type ExerciseInput = z.infer<typeof exerciseSchema>;
export type Exercise = ExerciseInput & { id: number; animationUrl?: string };

export function isExerciseAnimation(source: string) {
  return source.startsWith(exerciseAnimationPrefix);
}

export function filterExercises<T extends Pick<Exercise, 'name'>>(exercises: T[], query: string) {
  const text = query.trim().toLowerCase().replaceAll('ё', 'е');
  return text ? exercises.filter((exercise) => exercise.name.toLowerCase().replaceAll('ё', 'е').includes(text)) : exercises;
}

export function isDirectVideo(url: string) {
  if (!url) return false;
  return /\.(mp4|m3u8|mov|webm)$/i.test(new URL(url).pathname);
}
