import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import exerciseCatalog from '@/features/exercises/exerciseGymGifsCatalog.json';
import { workoutTemplateSchema } from '@/features/programs/types';

let database: Promise<SQLiteDatabase> | undefined;

export function getDatabase() {
  database ??= (async () => {
    const db = await openDatabaseAsync('trenstat.db');
    await db.execAsync(`CREATE TABLE IF NOT EXISTS exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      videoUrl TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      workouts TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workout_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      exercises TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS program_selection (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      programId INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS workout_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payload TEXT NOT NULL,
      completedAt INTEGER
    );
    CREATE TABLE IF NOT EXISTS strength_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payload TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_workout ON workout_sessions ((1)) WHERE completedAt IS NULL;`);
    const [version] = await db.getAllAsync<{ user_version: number }>('PRAGMA user_version');
    if (version && version.user_version < 2) {
      await db.withTransactionAsync(async () => {
        const [current] = await db.getAllAsync<{ user_version: number }>('PRAGMA user_version');
        if (!current || current.user_version >= 2) return;
        await db.execAsync('ALTER TABLE exercises ADD COLUMN catalogKey TEXT');
        const catalog = JSON.stringify(exerciseCatalog);
        await db.runAsync(
          `WITH catalog AS (
             SELECT json_extract(value, '$.englishName') AS englishName,
                    json_extract(value, '$.name') AS name,
                    json_extract(value, '$.animation') AS animation
             FROM json_each(?)
           ), matches AS MATERIALIZED (
             SELECT catalog.*, (
               SELECT id FROM exercises
               WHERE trim(exercises.name) = catalog.englishName COLLATE NOCASE
                  OR trim(exercises.name) = catalog.name
               ORDER BY (trim(exercises.name) = catalog.englishName COLLATE NOCASE) DESC, (videoUrl = '') DESC, id
               LIMIT 1
             ) AS exerciseId
             FROM catalog
           )
           UPDATE exercises
           SET catalogKey = matches.animation,
               name = CASE WHEN exercises.videoUrl = '' AND exercises.name = matches.englishName
                           THEN matches.name ELSE exercises.name END
           FROM matches
           WHERE exercises.id = matches.exerciseId`,
          catalog,
        );
        if (current.user_version === 0) await db.runAsync(
          `INSERT INTO exercises (name, videoUrl, catalogKey)
           SELECT json_extract(catalog.value, '$.name'), '', json_extract(catalog.value, '$.animation')
           FROM json_each(?) AS catalog
           WHERE NOT EXISTS (
             SELECT 1 FROM exercises WHERE catalogKey = json_extract(catalog.value, '$.animation')
           )
           ORDER BY catalog.key DESC`,
          catalog,
        );
        await db.execAsync('PRAGMA user_version = 2');
      });
    }
    if (version && version.user_version < 3) {
      await db.withTransactionAsync(async () => {
        const [current] = await db.getAllAsync<{ user_version: number }>('PRAGMA user_version');
        if (!current || current.user_version >= 3) return;
        const programs = await db.getAllAsync<{ id: number; workouts: string }>(
          'SELECT id, workouts FROM programs WHERE json_valid(workouts) ORDER BY id',
        );
        for (const program of programs) {
          const workouts: unknown = JSON.parse(program.workouts);
          if (!Array.isArray(workouts)) continue;
          let changed = false;
          for (const workout of workouts) {
            const parsed = workoutTemplateSchema.safeParse(workout);
            if (!parsed.success || workout.workoutTemplateId !== undefined) continue;
            const { name, exercises } = parsed.data;
            const result = await db.runAsync(
              'INSERT INTO workout_templates (name, exercises) VALUES (?, ?)', name, JSON.stringify(exercises),
            );
            workout.workoutTemplateId = result.lastInsertRowId;
            changed = true;
          }
          if (changed) {
            await db.runAsync('UPDATE programs SET workouts = ? WHERE id = ?', JSON.stringify(workouts), program.id);
          }
        }
        await db.execAsync('PRAGMA user_version = 3');
      });
    }
    return db;
  })().catch((error: unknown) => {
    database = undefined;
    throw error;
  });
  return database;
}
