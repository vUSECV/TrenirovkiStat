import { z } from 'zod';

import { programSchema, weekdays, type Weekday, type Program, type ProgramInput, type WorkoutTemplateEdit } from '@/features/programs/types';
import { getDatabase } from './database';
import { applyWorkoutTemplateEdit, checkWorkoutExercises, getWorkoutTemplates, workoutNotFound } from './workoutTemplateRepository';

const storedProgramSchema = programSchema.extend({ id: z.number().int().positive() });
const legacyWorkoutSchema = programSchema.shape.workouts.element.extend({ date: z.string().optional() });

function legacyDateToWeekday(value?: string): Weekday | undefined {
  if (!value || !/^\d{2}\.\d{2}\.\d{4}$/.test(value)) return undefined;
  const [day, month, year] = value.split('.').map(Number);
  if (!day || !month || !year) return undefined;
  const date = new Date(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T12:00:00Z`);
  if (date.getUTCDate() !== day || date.getUTCMonth() + 1 !== month || date.getUTCFullYear() !== year) return undefined;
  return weekdays[(date.getUTCDay() + 6) % 7];
}

export async function getPrograms(): Promise<Program[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ id: number; name: string; workouts: string }>(
    `SELECT programs.id, programs.name, (
       SELECT json_group_array(json(CASE WHEN template.id IS NULL THEN entry.value
         ELSE json_set(entry.value, '$.name', template.name, '$.exercises', json(template.exercises)) END) ORDER BY entry.key)
       FROM json_each(programs.workouts) AS entry
       LEFT JOIN workout_templates AS template ON template.id = json_extract(entry.value, '$.workoutTemplateId')
     ) AS workouts
     FROM programs
     ORDER BY CASE WHEN programs.id = (SELECT programId FROM program_selection WHERE id = 1) THEN 0 ELSE 1 END, programs.id DESC`,
  );
  return rows.map((row) => {
    const workouts = z.array(legacyWorkoutSchema).parse(JSON.parse(row.workouts)).map(({ date, ...workout }) => {
      const weekday = workout.weekday !== undefined ? workout.weekday : legacyDateToWeekday(date);
      return weekday ? { ...workout, weekday } : workout;
    });
    return storedProgramSchema.parse({ ...row, workouts });
  });
}

async function saveProgram(input: ProgramInput, sharedEdits: WorkoutTemplateEdit[], programId?: number): Promise<Program> {
  if (programId !== undefined) z.number().int().positive().parse(programId);
  const values = programSchema.parse(input);
  const db = await getDatabase();
  let id = programId ?? 0;
  await db.withExclusiveTransactionAsync(async (transaction) => {
    const linkedIds = new Set(values.workouts.flatMap(({ workoutTemplateId }) => workoutTemplateId === undefined ? [] : [workoutTemplateId]));
    for (const edit of sharedEdits) {
      if (linkedIds.has(edit.original.id)) await applyWorkoutTemplateEdit(transaction, edit);
    }
    if (linkedIds.size > 0) {
      const templates = new Map((await getWorkoutTemplates(transaction)).map((template) => [template.id, template]));
      values.workouts = values.workouts.map((workout) => {
        if (workout.workoutTemplateId === undefined) return workout;
        const template = templates.get(workout.workoutTemplateId);
        if (!template) throw new Error(workoutNotFound);
        return { ...workout, name: template.name, exercises: template.exercises };
      });
    }
    await checkWorkoutExercises(transaction, values.workouts);
    if (programId !== undefined) {
      const result = await transaction.runAsync(
        'UPDATE programs SET name = ?, workouts = ? WHERE id = ?', values.name, JSON.stringify(values.workouts), programId,
      );
      if (result.changes !== 1) throw new Error('Программа не найдена');
    } else {
      const result = await transaction.runAsync(
        'INSERT INTO programs (name, workouts) VALUES (?, ?)', values.name, JSON.stringify(values.workouts),
      );
      id = result.lastInsertRowId;
    }
  });
  return { id, ...values };
}

export function addProgram(input: ProgramInput, sharedEdits: WorkoutTemplateEdit[] = []): Promise<Program> {
  return saveProgram(input, sharedEdits);
}

export function updateProgram(id: number, input: ProgramInput, sharedEdits: WorkoutTemplateEdit[] = []): Promise<Program> {
  return saveProgram(input, sharedEdits, id);
}

export async function getCurrentProgramId(): Promise<number | null> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ programId: number }>(
    'SELECT programId FROM program_selection JOIN programs ON programs.id = program_selection.programId WHERE program_selection.id = 1',
  );
  return rows[0]?.programId ?? null;
}

export async function setCurrentProgram(id: number): Promise<void> {
  z.number().int().positive().parse(id);
  const db = await getDatabase();
  const result = await db.runAsync(
    `INSERT INTO program_selection (id, programId) SELECT 1, id FROM programs WHERE id = ?
     ON CONFLICT(id) DO UPDATE SET programId = excluded.programId`, id,
  );
  if (result.changes !== 1) throw new Error('Программа не найдена');
}
