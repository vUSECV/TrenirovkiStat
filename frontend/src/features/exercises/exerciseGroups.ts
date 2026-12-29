import { exerciseAnimationPrefix, isExerciseAnimation, type Exercise } from './types';

const catalogGroups = [
  { id: 'chest', label: 'Грудь', folders: ['pectorals'] },
  { id: 'back', label: 'Спина', folders: ['lats', 'upper-back', 'spine', 'traps', 'levator-scapulae'] },
  { id: 'shoulders', label: 'Плечи', folders: ['delts'] },
  { id: 'biceps', label: 'Бицепс', folders: ['biceps'] },
  { id: 'triceps', label: 'Трицепс', folders: ['triceps'] },
  { id: 'forearms', label: 'Предплечья', folders: ['forearms'] },
  { id: 'abs', label: 'Пресс', folders: ['abs'] },
  { id: 'glutes', label: 'Ягодицы', folders: ['glutes'] },
  { id: 'quads', label: 'Квадрицепсы', folders: ['quads'] },
  { id: 'hamstrings', label: 'Задняя поверхность бедра', folders: ['hamstrings'] },
  { id: 'adductors', label: 'Приводящие мышцы бедра', folders: ['adductors'] },
  { id: 'abductors', label: 'Отводящие мышцы бедра', folders: ['abductors'] },
  { id: 'calves', label: 'Икры', folders: ['calves'] },
  { id: 'serratus', label: 'Передняя зубчатая мышца', folders: ['serratus-anterior'] },
  { id: 'cardio', label: 'Кардио', folders: ['cardio'] },
] as const;

export const exerciseGroups = [
  { id: 'all', label: 'Все группы' },
  ...catalogGroups,
  { id: 'unclassified', label: 'Без группы' },
] as const;

export type ExerciseGroup = (typeof exerciseGroups)[number]['id'];

const groupByFolder = new Map<string, ExerciseGroup>(
  catalogGroups.flatMap(({ id, folders }) => folders.map((folder) => [folder, id] as const)),
);

export function filterExercisesByGroup(exercises: Exercise[], group: ExerciseGroup) {
  if (group === 'all') return exercises;

  return exercises.filter(({ animationUrl, videoUrl }) => {
    const source = animationUrl ?? videoUrl;
    const folder = isExerciseAnimation(source) ? source.slice(exerciseAnimationPrefix.length).split('/', 1)[0] : '';
    return (groupByFolder.get(folder ?? '') ?? 'unclassified') === group;
  });
}
