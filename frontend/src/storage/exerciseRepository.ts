import { exerciseAnimationPrefix, exerciseSchema, type Exercise, type ExerciseInput } from '@/features/exercises/types';
import { getDatabase } from './database';

type ExerciseRow = ExerciseInput & { id: number; catalogKey: string | null };

function toExercise({ id, name, videoUrl, catalogKey }: ExerciseRow): Exercise {
  if (!catalogKey) return { id, name, videoUrl };
  const animationUrl = `${exerciseAnimationPrefix}${catalogKey}`;
  return videoUrl ? { id, name, videoUrl, animationUrl } : { id, name, videoUrl: animationUrl };
}

export async function getExercises(): Promise<Exercise[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ExerciseRow>('SELECT id, name, videoUrl, catalogKey FROM exercises ORDER BY id DESC');
  return rows.map(toExercise);
}

export async function addExercise(input: ExerciseInput): Promise<Exercise> {
  const values = exerciseSchema.parse(input);
  const db = await getDatabase();
  const result = await db.runAsync('INSERT INTO exercises (name, videoUrl) VALUES (?, ?)', values.name, values.videoUrl);
  return { id: result.lastInsertRowId, ...values };
}

export async function updateExercise(id: number, input: ExerciseInput): Promise<Exercise> {
  const values = exerciseSchema.parse(input);
  const db = await getDatabase();
  const [exercise] = await db.getAllAsync<ExerciseRow>(
    'UPDATE exercises SET name = ?, videoUrl = ? WHERE id = ? RETURNING id, name, videoUrl, catalogKey',
    values.name, values.videoUrl, id,
  );
  if (!exercise) throw new Error('Упражнение не найдено');
  return toExercise(exercise);
}
