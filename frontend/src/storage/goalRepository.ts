import { goalSchema, type Goal, type GoalInput } from '@/features/progress/goals';
import { getDatabase } from './database';

export async function getGoals(): Promise<Goal[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ id: number; payload: string }>('SELECT id, payload FROM strength_goals ORDER BY id DESC');
  return rows.map(({ id, payload }) => ({ ...goalSchema.parse(JSON.parse(payload)), id }));
}

export async function addGoal(input: GoalInput): Promise<Goal> {
  const goal = goalSchema.parse(input);
  const db = await getDatabase();
  const result = await db.runAsync('INSERT INTO strength_goals (payload) VALUES (?)', JSON.stringify(goal));
  return { ...goal, id: result.lastInsertRowId };
}

export async function updateGoal(id: number, input: GoalInput): Promise<Goal> {
  const goal = goalSchema.parse(input);
  const db = await getDatabase();
  const result = await db.runAsync('UPDATE strength_goals SET payload = ? WHERE id = ?', JSON.stringify(goal), id);
  if (result.changes !== 1) throw new Error('Цель не найдена');
  return { ...goal, id };
}
