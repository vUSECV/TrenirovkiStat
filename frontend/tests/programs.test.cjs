const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const ts = require('typescript');

function setup({ catalogVersion = 2, notificationModules } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE exercises (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, videoUrl TEXT NOT NULL)');
  if (catalogVersion >= 2) sqlite.exec('ALTER TABLE exercises ADD COLUMN catalogKey TEXT');
  sqlite.exec(`PRAGMA user_version = ${catalogVersion}`);
  sqlite.prepare('INSERT INTO exercises (name, videoUrl) VALUES (?, ?)').run('Жим лёжа', 'https://example.com/bench.mp4');
  const connection = {
    execAsync: async (sql) => { sqlite.exec(sql); },
    getAllAsync: async (sql, ...params) => sqlite.prepare(sql).all(...params),
    runAsync: async (sql, ...params) => {
      const result = sqlite.prepare(sql).run(...params);
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
    withExclusiveTransactionAsync: async (callback) => {
      sqlite.exec('BEGIN EXCLUSIVE');
      try { await callback(connection); sqlite.exec('COMMIT'); }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
    withTransactionAsync: async (callback) => connection.withExclusiveTransactionAsync(callback),
  };
  const cache = new Map();
  function load(filename) {
    filename = path.resolve(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const module = { exports: {} };
    cache.set(filename, module);
    const resolve = (name) => {
      if (name === 'expo-sqlite') return { openDatabaseAsync: async () => connection };
      if (notificationModules && Object.hasOwn(notificationModules, name)) return notificationModules[name];
      if (name.startsWith('@/') && name.endsWith('.json')) return require(path.join(__dirname, '../src', name.slice(2)));
      if (name.startsWith('@/')) return load(path.join(__dirname, '../src', name.slice(2)) + '.ts');
      if (name.startsWith('.')) return load(path.resolve(path.dirname(filename), name) + '.ts');
      return require(name);
    };
    new Function('require', 'module', 'exports', compiled)(resolve, module, module.exports);
    return module.exports;
  }
  return {
    sqlite,
    reopenDatabase: () => {
      const database = path.join(__dirname, '../src/storage/database.ts');
      cache.delete(database);
      return load(database).getDatabase();
    },
    schedule: load(path.join(__dirname, '../src/features/programs/schedule.ts')),
    homeSchedule: load(path.join(__dirname, '../src/features/home/schedule.ts')),
    homeWorkoutSummary: load(path.join(__dirname, '../src/features/home/workoutSummary.ts')),
    programs: load(path.join(__dirname, '../src/storage/programRepository.ts')),
    workoutTemplates: load(path.join(__dirname, '../src/storage/workoutTemplateRepository.ts')),
    exercises: load(path.join(__dirname, '../src/storage/exerciseRepository.ts')),
    workouts: load(path.join(__dirname, '../src/storage/workoutRepository.ts')),
    historyBackup: load(path.join(__dirname, '../src/storage/historyBackupRepository.ts')),
    workoutSession: load(path.join(__dirname, '../src/features/workouts/session.ts')),
    pastWorkout: load(path.join(__dirname, '../src/features/workouts/pastWorkout.ts')),
    historyCalendar: load(path.join(__dirname, '../src/features/workouts/historyCalendar.ts')),
    progress: load(path.join(__dirname, '../src/features/progress/statistics.ts')),
    workoutStore: load(path.join(__dirname, '../src/stores/workoutStore.ts')).useWorkoutStore,
    loadRestNotifications: () => load(path.join(__dirname, '../src/features/workouts/restNotifications.ts')),
  };
}

function input() {
  return {
    name: '  Верх / Низ  ',
    workouts: [
      { name: ' Верх A ', exercises: [{ exerciseId: 1, sets: 3, repetitions: 10 }] },
      { name: 'Верх B', exercises: [{ exerciseId: 1, sets: 4, repetitions: 8 }] },
    ],
  };
}

test('upgrading the exercise catalog translates existing entries and preserves IDs, videos and edits', async () => {
  const { sqlite, exercises, programs, reopenDatabase } = setup({ catalogVersion: 1 });
  try {
    sqlite.prepare('INSERT INTO exercises (name, videoUrl) VALUES (?, ?)').run('barbell curl', 'https://example.com/curl.mp4');
    sqlite.prepare('INSERT INTO exercises (name, videoUrl) VALUES (?, ?)').run('Lever Seated Hip Abduction', '');
    const seed = sqlite.prepare('INSERT INTO exercises (name, videoUrl) VALUES (?, ?)');
    for (const { englishName } of require('../src/features/exercises/exerciseGymGifsCatalog.json')) {
      if (englishName === 'Barbell Curl' || englishName === 'Lever Seated Hip Abduction') continue;
      seed.run(englishName === 'Pull Up' ? 'Мои подтягивания' : englishName, '');
    }
    sqlite.exec(`CREATE TABLE programs (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, workouts TEXT NOT NULL);
      INSERT INTO programs (name, workouts) VALUES ('Ноги', '[{"name":"Низ","exercises":[{"exerciseId":3,"sets":3,"repetitions":10}]}]');`);
    const library = await exercises.getExercises();
    assert.equal(library.length, 1324);
    assert.deepEqual(library.filter((exercise) => exercise.name.toLowerCase() === 'barbell curl').map((exercise) => ({ ...exercise })), [
      { id: 2, name: 'barbell curl', videoUrl: 'https://example.com/curl.mp4', animationUrl: 'gymgif:biceps/barbell-curl.gif' },
    ]);
    assert.ok(library.some(({ name }) => name === 'Мои подтягивания'));
    const imported = library.find((exercise) => exercise.id === 3);
    const animation = 'gymgif:abductors/lever-seated-hip-abduction.gif';
    assert.match(imported.name, /[А-Яа-яЁё]/);
    assert.equal(imported.videoUrl, animation);
    const renamed = await exercises.updateExercise(imported.id, { name: 'Отведение бедра', videoUrl: '' });
    assert.equal(renamed.videoUrl, animation);
    await reopenDatabase();
    const afterRestart = await exercises.getExercises();
    assert.equal(afterRestart.length, 1324);
    assert.deepEqual({ ...afterRestart.find((exercise) => exercise.id === imported.id) }, renamed);
    assert.equal((await programs.getPrograms())[0].workouts[0].exercises[0].exerciseId, imported.id);
  } finally { sqlite.close(); }
});

test('a fresh local database gets the complete Russian catalog with offline animation references', async () => {
  const { sqlite, exercises } = setup({ catalogVersion: 0 });
  try {
    const library = await exercises.getExercises();
    const imported = library.filter(({ videoUrl }) => videoUrl.startsWith('gymgif:'));
    assert.equal(imported.length, 1323);
    assert.equal(new Set(imported.map(({ videoUrl }) => videoUrl)).size, 1323);
    assert.equal(new Set(imported.map(({ name }) => name.toLowerCase().replaceAll('ё', 'е'))).size, 1323);
    assert.ok(imported.every(({ name }) => /[А-Яа-яЁё]/.test(name)));
  } finally { sqlite.close(); }
});

test('an exercise without a video is persisted and remains selectable for a program', async () => {
  const { sqlite, exercises, programs } = setup();
  try {
    const created = await exercises.addExercise({ name: 'Приседания', videoUrl: '  ' });
    assert.equal(created.videoUrl, '');
    assert.deepEqual({ ...(await exercises.getExercises())[0] }, created);
    const plan = input();
    plan.workouts[0].exercises[0].exerciseId = created.id;
    await programs.addProgram(plan);
    assert.equal((await programs.getPrograms())[0].workouts[0].exercises[0].exerciseId, created.id);
    await assert.rejects(() => exercises.addExercise({ name: 'Тяга', videoUrl: 'wrong-url' }));
    assert.equal((await exercises.getExercises()).length, 2);
  } finally { sqlite.close(); }
});

test('existing exercise data survives initialization and a multi-workout program round trip', async () => {
  const { sqlite, programs, exercises } = setup();
  try {
    assert.equal((await exercises.getExercises())[0].name, 'Жим лёжа');
    const created = await programs.addProgram(input());
    const restored = await programs.getPrograms();
    assert.deepEqual(restored, [created]);
    assert.equal(restored[0].name, 'Верх / Низ');
    assert.equal(restored[0].workouts[0].name, 'Верх A');
    assert.deepEqual(restored[0].workouts[1].exercises, [{ exerciseId: 1, sets: 4, repetitions: 8 }]);
    assert.equal((await exercises.getExercises()).length, 1);
  } finally { sqlite.close(); }
});

test('invalid plans cannot be saved', async () => {
  const { sqlite, programs } = setup();
  try {
    for (const invalid of [
      { ...input(), name: ' ' },
      { ...input(), workouts: [] },
      { ...input(), workouts: [{ name: 'A', exercises: [] }] },
      ...[0, -1, 1.5, 101].map((sets) => ({ ...input(), workouts: [{ name: 'A', exercises: [{ exerciseId: 1, sets, repetitions: 10 }] }] })),
      { ...input(), workouts: [{ name: 'A', exercises: [{ exerciseId: 1, sets: 3, repetitions: 0 }] }] },
    ]) await assert.rejects(() => programs.addProgram(invalid));
    assert.deepEqual(await programs.getPrograms(), []);
  } finally { sqlite.close(); }
});

test('missing exercise rolls back the entire program and later saves still work', async () => {
  const { sqlite, programs } = setup();
  try {
    const missing = input();
    missing.workouts[1].exercises[0].exerciseId = 999;
    await assert.rejects(() => programs.addProgram(missing), /упражнения недоступны/);
    assert.deepEqual(await programs.getPrograms(), []);
    const first = await programs.addProgram(input());
    const second = await programs.addProgram({ ...input(), name: 'Вторая программа' });
    assert.deepEqual((await programs.getPrograms()).map((item) => item.id), [second.id, first.id]);
  } finally { sqlite.close(); }
});

test('editing replaces the selected program without duplicating it or changing other programs', async () => {
  const { sqlite, programs } = setup();
  try {
    const original = await programs.addProgram(input());
    const other = await programs.addProgram({ ...input(), name: 'Другая программа' });
    const changed = input();
    changed.name = 'Новый план';
    changed.workouts[0].weekday = 'tuesday';
    changed.workouts[0].exercises[0].sets = 5;
    changed.workouts.splice(1, 1);
    const updated = await programs.updateProgram(original.id, changed);
    assert.equal(updated.id, original.id);
    assert.deepEqual(await programs.getPrograms(), [other, updated]);
    assert.equal(updated.workouts[0].weekday, 'tuesday');
    assert.equal(updated.workouts[0].exercises[0].sets, 5);
    assert.equal(updated.workouts.length, 1);
  } finally { sqlite.close(); }
});

test('failed edits leave the saved program intact and an unknown id never creates a program', async () => {
  const { sqlite, programs } = setup();
  try {
    const original = await programs.addProgram(input());
    const changed = input();
    changed.workouts[0].exercises[0].exerciseId = 999;
    await assert.rejects(() => programs.updateProgram(original.id, changed));
    await assert.rejects(() => programs.updateProgram(999, input()), /Программа не найдена/);
    assert.deepEqual(await programs.getPrograms(), [original]);
  } finally { sqlite.close(); }
});

test('weekday selection validates, survives editing, and can be cleared', async () => {
  const { sqlite, programs } = setup();
  try {
    const legacy = await programs.addProgram(input());
    assert.equal((await programs.getPrograms())[0].workouts[0].weekday, undefined);
    for (const weekday of ['invalid', '', 1, 'Понедельник']) {
      const changed = input();
      changed.workouts[0].weekday = weekday;
      await assert.rejects(() => programs.updateProgram(legacy.id, changed));
    }
    for (const weekday of ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']) {
      const changed = input();
      changed.workouts[0].weekday = weekday;
      await programs.updateProgram(legacy.id, changed);
      assert.equal((await programs.getPrograms())[0].workouts[0].weekday, weekday);
    }
    const cleared = input();
    cleared.workouts[0].weekday = null;
    await programs.updateProgram(legacy.id, cleared);
    assert.equal((await programs.getPrograms())[0].workouts[0].weekday, null);
    assert.equal((await programs.getPrograms()).length, 1);
  } finally { sqlite.close(); }
});

test('stored dates become weekdays without changing program selection or exercise data', async () => {
  const { sqlite, programs } = setup();
  try {
    const original = await programs.addProgram(input());
    await programs.setCurrentProgram(original.id);
    const workouts = input().workouts;
    workouts[0].date = '04.11.2026';
    workouts[1].date = '08.11.2026';
    sqlite.prepare('UPDATE programs SET workouts = ? WHERE id = ?').run(JSON.stringify(workouts), original.id);
    const migrated = (await programs.getPrograms())[0];
    assert.equal(migrated.workouts[0].weekday, 'wednesday');
    assert.equal(migrated.workouts[1].weekday, 'sunday');
    assert.equal('date' in migrated.workouts[0], false);
    assert.deepEqual(migrated.workouts[0].exercises, original.workouts[0].exercises);
    assert.equal(await programs.getCurrentProgramId(), original.id);
    await programs.updateProgram(original.id, migrated);
    const stored = JSON.parse(sqlite.prepare('SELECT workouts FROM programs WHERE id = ?').get(original.id).workouts);
    assert.equal(stored[0].weekday, 'wednesday');
    assert.equal('date' in stored[0], false);
    assert.equal((await programs.getPrograms()).length, 1);
  } finally { sqlite.close(); }
});

test('existing program workouts become reusable without changing IDs, schedules, or execution', async () => {
  const { sqlite, programs, workoutTemplates, workouts, workoutSession, exercises, reopenDatabase } = setup();
  try {
    sqlite.exec(`CREATE TABLE programs (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, workouts TEXT NOT NULL);
      CREATE TABLE program_selection (id INTEGER PRIMARY KEY, programId INTEGER NOT NULL);
      INSERT INTO program_selection VALUES (1, 50)`);
    const workout = { name: 'Верх', exercises: [{ exerciseId: 1, sets: 2, repetitions: 8 }] };
    sqlite.prepare('INSERT INTO programs (id, name, workouts) VALUES (?, ?, ?)').run(50, 'Программа', JSON.stringify([
      { ...workout, date: '04.11.2026' }, { ...workout, weekday: 'saturday' },
    ]));
    const [program] = await programs.getPrograms();
    const library = await workoutTemplates.getWorkoutTemplates();
    assert.equal(program.id, 50);
    assert.equal(await programs.getCurrentProgramId(), 50);
    assert.deepEqual(program.workouts.map(({ weekday }) => weekday), ['wednesday', 'saturday']);
    assert.equal(new Set(program.workouts.map(({ workoutTemplateId }) => workoutTemplateId)).size, 2);
    assert.deepEqual(program.workouts.map(({ workoutTemplateId }) => library.find(({ id }) => id === workoutTemplateId)?.exercises),
      [workout.exercises, workout.exercises]);
    const draft = workoutSession.createWorkoutDraft(program, 0, await exercises.getExercises(), []);
    const started = await workouts.beginWorkout(draft);
    assert.equal(started.name, workout.name);
    assert.equal(started.exercises[0].sets.length, 2);
    await reopenDatabase();
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM workout_templates').get().count, 2);
    assert.deepEqual(await programs.getPrograms(), [program]);
  } finally { sqlite.close(); }
});

test('one library workout can be shared across programs or detached while preserving each schedule', async () => {
  const { sqlite, programs, workoutTemplates } = setup();
  try {
    const original = await workoutTemplates.addWorkoutTemplate(input().workouts[0]);
    const { id, ...plan } = original;
    const link = { ...plan, workoutTemplateId: id };
    const first = await programs.addProgram({ name: 'Первая', workouts: [{ ...link, weekday: 'monday' }, { ...link, weekday: 'friday' }] });
    const second = await programs.addProgram({ name: 'Вторая', workouts: [{ ...link, weekday: 'wednesday' }] });
    const shared = { ...plan, name: 'Общая версия', exercises: [{ ...plan.exercises[0], sets: 5 }] };
    await programs.updateProgram(first.id, first, [{ original, values: shared }]);
    let saved = await programs.getPrograms();
    assert.deepEqual(saved.flatMap(({ workouts: items }) => items.map(({ name, weekday }) => [name, weekday])),
      [['Общая версия', 'wednesday'], ['Общая версия', 'monday'], ['Общая версия', 'friday']]);
    assert.deepEqual(await workoutTemplates.getWorkoutTemplates(), [{ ...shared, id }]);

    await programs.updateProgram(second.id, { ...second, workouts: [{ ...shared, name: 'Локальная версия', weekday: 'wednesday' }] });
    const updated = await workoutTemplates.updateWorkoutTemplate({ ...shared, id }, { ...shared, name: 'Правка из библиотеки' });
    saved = await programs.getPrograms();
    assert.equal(saved[0].workouts[0].workoutTemplateId, undefined);
    assert.deepEqual(saved[0].workouts[0], { ...shared, name: 'Локальная версия', weekday: 'wednesday' });
    assert.ok(saved[1].workouts.every(({ name, workoutTemplateId }) => name === updated.name && workoutTemplateId === id));
    assert.deepEqual(saved[1].workouts.map(({ weekday }) => weekday), ['monday', 'friday']);
  } finally { sqlite.close(); }
});

test('a failed program save rolls back shared changes and an outdated workout edit cannot overwrite a newer one', async () => {
  const { sqlite, programs, workoutTemplates } = setup();
  try {
    const original = await workoutTemplates.addWorkoutTemplate(input().workouts[0]);
    const link = { ...original, workoutTemplateId: original.id };
    const program = await programs.addProgram({ name: 'Программа', workouts: [link] });
    const edits = [{ original, values: { ...original, name: 'Общие правки' } }];
    const missingExercise = { name: 'Другая тренировка', exercises: [{ exerciseId: 404, sets: 2, repetitions: 8 }] };
    await assert.rejects(() => programs.updateProgram(program.id, { ...program, workouts: [link, missingExercise] }, edits), /упражнения недоступны/);
    await assert.rejects(() => programs.updateProgram(404, program, edits), /Программа не найдена/);
    assert.deepEqual(await workoutTemplates.getWorkoutTemplates(), [original]);
    assert.deepEqual(await programs.getPrograms(), [program]);

    const updated = await workoutTemplates.updateWorkoutTemplate(original, { ...original, name: 'Новая версия' });
    await assert.rejects(() => programs.updateProgram(program.id, program, edits), /Тренировка изменилась/);
    assert.deepEqual(await workoutTemplates.getWorkoutTemplates(), [updated]);
    const saved = await programs.updateProgram(program.id, program);
    assert.equal(saved.workouts[0].name, updated.name);
  } finally { sqlite.close(); }
});

test('current program is unique, persists in SQLite, and sorts first after subsequent saves', async () => {
  const { sqlite, programs } = setup();
  try {
    assert.equal(await programs.getCurrentProgramId(), null);
    const first = await programs.addProgram(input());
    const second = await programs.addProgram({ ...input(), name: 'Вторая' });
    await programs.setCurrentProgram(first.id);
    assert.equal(await programs.getCurrentProgramId(), first.id);
    assert.deepEqual((await programs.getPrograms()).map((item) => item.id), [first.id, second.id]);
    const third = await programs.addProgram({ ...input(), name: 'Третья' });
    await programs.updateProgram(first.id, { ...input(), name: 'Изменённая текущая' });
    assert.equal(await programs.getCurrentProgramId(), first.id);
    assert.deepEqual((await programs.getPrograms()).map((item) => item.id), [first.id, third.id, second.id]);
    await programs.setCurrentProgram(second.id);
    await programs.setCurrentProgram(second.id);
    assert.equal(await programs.getCurrentProgramId(), second.id);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM program_selection').get().count, 1);
    assert.equal(sqlite.prepare('SELECT programId FROM program_selection WHERE id = 1').get().programId, second.id);
    assert.deepEqual((await programs.getPrograms()).map((item) => item.id), [second.id, third.id, first.id]);
  } finally { sqlite.close(); }
});

test('choosing a missing program does not clear the previous selection', async () => {
  const { sqlite, programs } = setup();
  try {
    const first = await programs.addProgram(input());
    await programs.setCurrentProgram(first.id);
    await assert.rejects(() => programs.setCurrentProgram(999), /Программа не найдена/);
    await assert.rejects(() => programs.setCurrentProgram(-1));
    assert.equal(await programs.getCurrentProgramId(), first.id);
    assert.equal((await programs.getPrograms()).length, 1);
  } finally { sqlite.close(); }
});

test('today label applies to all matching workouts while other days remain named', () => {
  const { sqlite, schedule } = setup();
  try {
    const days = ['monday', 'wednesday', 'wednesday', null, undefined];
    assert.deepEqual(days.map((day) => schedule.getWorkoutDayLabel(day, 'wednesday')),
      ['Понедельник', 'Сегодня', 'Сегодня', 'День не назначен', 'День не назначен']);
    assert.equal(schedule.getLocalWeekday(new Date(2026, 10, 8, 12)), 'sunday');
    assert.equal(schedule.getLocalWeekday(new Date(2026, 10, 9, 0)), 'monday');
  } finally { sqlite.close(); }
});

test('local weekday follows the device timezone rather than UTC and refreshes at midnight', () => {
  const { sqlite, schedule } = setup();
  const previousTimezone = process.env.TZ;
  try {
    const instant = new Date('2026-11-05T01:00:00Z');
    process.env.TZ = 'America/Los_Angeles';
    assert.equal(schedule.getLocalWeekday(instant), 'wednesday');
    process.env.TZ = 'Europe/Moscow';
    assert.equal(schedule.getLocalWeekday(instant), 'thursday');
    assert.equal(schedule.getDayRefreshDelay(new Date(2026, 10, 4, 23, 59, 59, 500)), 550);
    assert.equal(schedule.getDayRefreshDelay(new Date(2026, 10, 4, 12)), 60_000);
    assert.equal(schedule.getLocalWeekday(new Date(2026, 10, 4, 23, 59, 59)), 'wednesday');
    assert.equal(schedule.getLocalWeekday(new Date(2026, 10, 5, 0)), 'thursday');
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
    sqlite.close();
  }
});

test('home rhythm spans month boundaries and counts multiple scheduled workouts per day', () => {
  const { sqlite, homeSchedule } = setup();
  try {
    const program = { id: 1, ...input() };
    program.workouts.forEach((workout) => { workout.weekday = 'monday'; });
    const days = homeSchedule.getRhythmDays(program, new Date(2026, 10, 2, 1));
    assert.deepEqual(days.map((day) => day.day), [27, 28, 29, 30, 31, 1, 2]);
    assert.equal(days[6].weekday, 'monday');
    assert.equal(days[6].today, true);
    assert.equal(days[6].planned, 2);
    assert.equal(days.filter((day) => day.today).length, 1);
    assert.equal(days.reduce((total, day) => total + day.planned, 0), 2);
  } finally { sqlite.close(); }
});

test('home rhythm handles no current program and the new year without inventing completed workouts', () => {
  const { sqlite, homeSchedule } = setup();
  try {
    const days = homeSchedule.getRhythmDays(null, new Date(2027, 0, 1));
    assert.deepEqual(days.map((day) => day.day), [26, 27, 28, 29, 30, 31, 1]);
    assert.equal(new Set(days.map((day) => day.key)).size, 7);
    assert.equal(days.every((day) => day.planned === 0), true);
    assert.equal(days[6].weekday, 'friday');
  } finally { sqlite.close(); }
});

test('active workouts restore recorded sets and completion stores only finished sets once', async () => {
  const { sqlite, programs, exercises, workouts, workoutSession } = setup();
  try {
    const program = await programs.addProgram(input());
    const library = await exercises.getExercises();
    const draft = workoutSession.createWorkoutDraft(program, 0, library, [], 1000);
    const active = await workouts.beginWorkout(draft);
    assert.deepEqual(await workouts.beginWorkout({ ...draft, name: 'Другой запуск' }), active);
    await assert.rejects(() => workouts.finishWorkout(active, 5000), /хотя бы один/);
    active.exercises[0].sets[0] = { weight: '42,5', reps: '8', done: true };
    active.restUntil = 93000;
    await workouts.saveWorkout(active);
    assert.deepEqual(await workouts.getActiveWorkout(), active);
    await workouts.finishWorkout(active, 5000);
    assert.equal(await workouts.getActiveWorkout(), null);
    await assert.rejects(() => workouts.finishWorkout(active, 6000));
    const history = await workouts.getWorkoutHistory();
    assert.equal(history.length, 1);
    assert.deepEqual(history[0].exercises[0].sets, [{ weight: '42,5', reps: '8', done: true }]);
    const nextDraft = workoutSession.createWorkoutDraft(program, 0, library, history, 9000);
    assert.equal(nextDraft.exercises[0].sets[0].weight, '42,5');
    assert.equal(nextDraft.exercises[0].sets[0].done, false);
    const next = await workouts.beginWorkout(nextDraft);
    assert.notEqual(next.id, active.id);
    await workouts.discardWorkout(next.id);
    assert.equal(await workouts.getActiveWorkout(), null);
    assert.equal((await workouts.getWorkoutHistory()).length, 1);
  } finally { sqlite.close(); }
});

test('pause freezes elapsed and rest timers, including after SQLite restore', async () => {
  const { sqlite, programs, exercises, workouts, workoutSession } = setup();
  try {
    const program = await programs.addProgram(input());
    const draft = workoutSession.createWorkoutDraft(program, 0, await exercises.getExercises(), [], 1000);
    const active = await workouts.beginWorkout({ ...draft, restUntil: 95000 });
    const paused = workoutSession.togglePause(active, 10000);
    await workouts.saveWorkout(paused);
    const restored = await workouts.getActiveWorkout();
    assert.equal(workoutSession.getElapsedMs(restored, 40000), 9000);
    assert.equal(workoutSession.getRestMs(restored, 40000), 85000);
    const resumed = workoutSession.togglePause(restored, 40000);
    assert.equal(workoutSession.getElapsedMs(resumed, 45000), 14000);
    assert.equal(workoutSession.getRestMs(resumed, 45000), 80000);
    assert.equal(workoutSession.getRestMs(resumed, 130000), 0);
  } finally { sqlite.close(); }
});

test('finishing drains pending edits and keeps the latest weight and reps', async () => {
  const { sqlite, programs, exercises, workouts, workoutSession, workoutStore } = setup();
  try {
    const program = await programs.addProgram(input());
    const draft = workoutSession.createWorkoutDraft(program, 0, await exercises.getExercises(), []);
    await workoutStore.getState().load();
    await workoutStore.getState().start(draft);
    for (const weight of ['4', '40', '40,5']) {
      workoutStore.getState().update((current) => ({ ...current, exercises: current.exercises.map((exercise) => ({
        ...exercise, sets: exercise.sets.map((set, index) => index === 0 ? { weight, reps: '9', done: true } : set),
      })) }));
    }
    assert.equal(await workoutStore.getState().close(), true);
    assert.equal(workoutStore.getState().session, null);
    assert.deepEqual((await workouts.getWorkoutHistory())[0].exercises[0].sets, [{ weight: '40,5', reps: '9', done: true }]);
  } finally { sqlite.close(); }
});

test('moving an exercise keeps its sets and the rest timer and persists the order in history', async () => {
  const { sqlite, workouts, workoutSession } = setup();
  try {
    const startedAt = Date.now();
    const first = { exerciseId: 1, name: 'Жим', videoUrl: '', previous: [], sets: [{ weight: '50', reps: '8', done: true }] };
    const second = { exerciseId: 2, name: 'Подтягивания', videoUrl: '', previous: [], sets: [{ weight: '', reps: '6', done: true }] };
    const active = await workouts.beginWorkout({
      ...workoutSession.createFreeWorkoutDraft(startedAt),
      restUntil: startedAt + workoutSession.restDuration,
      exercises: [first, second],
    });
    assert.strictEqual(workoutSession.moveWorkoutExercise(active, 0, -1), active);
    const moved = workoutSession.moveWorkoutExercise(active, 1, -1);
    assert.deepEqual(active.exercises, [first, second]);
    assert.deepEqual(moved.exercises, [second, first]);
    assert.equal(moved.restUntil, active.restUntil);

    await workouts.saveWorkout(moved);
    assert.deepEqual(await workouts.getActiveWorkout(), moved);
    await workouts.finishWorkout(moved, startedAt + 60_000);
    assert.deepEqual((await workouts.getWorkoutHistory())[0].exercises, [second, first]);
  } finally { sqlite.close(); }
});

test('rest notifications replace the previous timer and cancel on pause, skip and workout finish', async () => {
  const requests = new Map();
  let permissionRequests = 0;
  let schedules = 0;
  let handler = null;
  let onAppState = null;
  let granted = false;
  const notificationModules = {
    'react-native': { Platform: { OS: 'android' }, AppState: {
      addEventListener: (_event, callback) => {
        onAppState = callback;
        return { remove() {} };
      },
    } },
    'expo-notifications': {
      AndroidImportance: { HIGH: 4 },
      SchedulableTriggerInputTypes: { DATE: 'date' },
      getAllScheduledNotificationsAsync: async () => [...requests.values()],
      cancelScheduledNotificationAsync: async (id) => { requests.delete(id); },
      setNotificationChannelAsync: async () => {},
      getPermissionsAsync: async () => ({ granted, canAskAgain: true }),
      requestPermissionsAsync: async () => { permissionRequests += 1; granted = true; return { granted }; },
      scheduleNotificationAsync: async (request) => { schedules += 1; requests.set(request.identifier, request); },
      setNotificationHandler: (value) => { handler = value; },
    },
  };
  const { sqlite, workoutStore, workoutSession, loadRestNotifications } = setup({ notificationModules });
  const unsubscribe = loadRestNotifications().bindRestNotifications();
  const settle = () => new Promise(setImmediate);
  const scheduled = () => [...requests.values()][0];
  const setDeadline = (restUntil) => workoutStore.getState().update((session) => ({ ...session, restUntil }));
  try {
    await workoutStore.getState().load();
    await workoutStore.getState().start(workoutSession.createFreeWorkoutDraft());
    const start = Date.now();
    const deadline = start + workoutSession.restDuration;
    setDeadline(deadline);
    await settle();
    const first = scheduled();
    assert.equal(first.trigger.date, deadline);
    assert.equal(permissionRequests, 1);
    assert.equal((await handler.handleNotification({ request: first })).shouldPlaySound, true);
    onAppState('background');
    onAppState('active');
    await settle();
    assert.equal(schedules, 1);

    setDeadline(deadline + 15_000);
    await settle();
    assert.equal(requests.size, 1);
    assert.equal(scheduled().trigger.date, deadline + 15_000);
    assert.equal((await handler.handleNotification({ request: first })).shouldShowBanner, false);

    workoutStore.getState().update((session) => workoutSession.togglePause(session, start + 500));
    await settle();
    assert.equal(requests.size, 0);
    workoutStore.getState().update((session) => workoutSession.togglePause(session, start + 10_500));
    await settle();
    assert.equal(scheduled().trigger.date, deadline + 25_000);

    setDeadline(null);
    await settle();
    assert.equal(requests.size, 0);
    workoutStore.getState().update((session) => {
      const workout = workoutSession.addFreeExercise(session, { id: 1, name: 'Жим лёжа', videoUrl: '' });
      const exercises = workout.exercises.map((exercise) => ({ ...exercise, sets: [{ weight: '20', reps: '8', done: true }] }));
      return { ...workout, exercises, restUntil: deadline };
    });
    await settle();
    assert.equal(requests.size, 1);
    assert.equal(await workoutStore.getState().close(), true);
    await settle();
    assert.equal(requests.size, 0);
    assert.equal(permissionRequests, 1);
  } finally { unsubscribe(); sqlite.close(); }
});

test('a free workout starts empty, saves manually added exercises, and leaves the current plan intact', async () => {
  const { sqlite, programs, exercises, workouts, workoutSession, workoutStore } = setup();
  try {
    const program = await programs.addProgram(input());
    await programs.setCurrentProgram(program.id);
    await workoutStore.getState().load();
    await workoutStore.getState().start(workoutSession.createFreeWorkoutDraft(1000));
    const blank = await workouts.getActiveWorkout();
    assert.equal(blank.programName, '');
    assert.deepEqual(blank.exercises, []);
    const [exercise] = await exercises.getExercises();
    const prepared = workoutSession.addFreeExercise(blank, exercise);
    assert.deepEqual(prepared.exercises[0].sets, [{ weight: '', reps: '', done: false }]);
    assert.equal(workoutSession.addFreeExercise(prepared, exercise).exercises.length, 1);
    assert.equal(workoutSession.canCompleteSet(prepared.exercises[0].sets[0]), false);
    prepared.exercises[0].sets[0] = { weight: '', reps: '12', done: true };
    prepared.restUntil = 2000 + workoutSession.restDuration;
    workoutStore.getState().update(() => prepared);
    assert.equal(workoutSession.getRestMs(prepared, 2000), 150_000);
    assert.equal(await workoutStore.getState().close(), true);
    const [completed] = await workouts.getWorkoutHistory();
    assert.equal(completed.name, 'Свободная тренировка');
    assert.equal(completed.exercises[0].sets[0].reps, '12');
    assert.equal(await programs.getCurrentProgramId(), program.id);
    assert.deepEqual(await programs.getPrograms(), [program]);
    await workoutStore.getState().start(workoutSession.createFreeWorkoutDraft(3000));
    assert.notEqual(workoutStore.getState().session.id, blank.id);
    assert.deepEqual(workoutStore.getState().session.exercises, []);
  } finally { sqlite.close(); }
});

test('history calendar places leap-year dates in Monday-first weeks', () => {
  const { sqlite, historyCalendar } = setup();
  try {
    const weeks = historyCalendar.calendarWeeks(new Date(2028, 1, 17));
    assert.ok(weeks.every((week) => week.length === 7));
    assert.equal(weeks[0][0], null);
    assert.equal(weeks[0][1].getDate(), 1);
    assert.equal(weeks.flat().filter(Boolean).length, 29);
    assert.equal(weeks.at(-1)[1].getDate(), 29);
    assert.equal(weeks.at(-1)[2], null);
  } finally { sqlite.close(); }
});

test('history groups sessions by start day and finds exercises across months', () => {
  const { sqlite, historyCalendar, workoutSession } = setup();
  try {
    const evening = new Date(2026, 9, 31, 23, 45).getTime();
    const afterMidnight = new Date(2026, 10, 1, 0, 15).getTime();
    const older = { id: 1, ...workoutSession.createFreeWorkoutDraft(evening - 3_600_000), completedAt: evening };
    const later = {
      id: 2, ...workoutSession.createFreeWorkoutDraft(evening), completedAt: afterMidnight,
      exercises: [{ exerciseId: 1, name: 'Жим лёжа', videoUrl: '', sets: [], previous: [] }],
    };
    const nextMonth = { id: 3, ...workoutSession.createFreeWorkoutDraft(afterMidnight), completedAt: afterMidnight + 1000 };
    const history = [older, later, nextMonth];
    assert.deepEqual(historyCalendar.groupHistory(history).map((day) => [day.key, day.data.map((item) => item.id)]),
      [['2026-11-01', [3]], ['2026-10-31', [2, 1]]]);
    assert.deepEqual(historyCalendar.searchHistory(history, ' ЖИМ лежа '), [later]);
  } finally { sqlite.close(); }
});

test('history totals account for decimal weights, unweighted sets and paused time', () => {
  const { sqlite, historyCalendar, workoutSession } = setup();
  try {
    const sets = [
      { weight: '42,5', reps: '8', done: true },
      { weight: '42,5', reps: '8', done: true },
      { weight: '', reps: '12', done: true },
    ];
    const workout = {
      id: 1, ...workoutSession.createFreeWorkoutDraft(1000), completedAt: 601000, pausedMs: 120000,
      exercises: [{ exerciseId: 1, name: 'Жим', videoUrl: '', sets, previous: [] }],
    };
    assert.equal(historyCalendar.workoutVolume(workout), 680);
    assert.equal(historyCalendar.durationLabel(historyCalendar.workoutDuration(workout)), '8 мин');
    assert.equal(historyCalendar.summarizeSets(sets), '2 × 8 · 42,5 кг  /  1 × 12');
  } finally { sqlite.close(); }
});

test('home summary totals seven local start dates and shows the latest completed workout', () => {
  const { sqlite, homeWorkoutSummary, workoutSession } = setup();
  try {
    function recorded(id, date, minutes, pausedMinutes, sets) {
      const startedAt = date.getTime();
      return {
        id, ...workoutSession.createFreeWorkoutDraft(startedAt), completedAt: startedAt + minutes * 60_000,
        pausedMs: pausedMinutes * 60_000,
        exercises: [{ exerciseId: 1, name: 'Жим', videoUrl: '', previous: [], sets }],
      };
    }
    const weighted = [{ weight: '42,5', reps: '8', done: true }, { weight: '100', reps: '5', done: false }];
    const older = recorded(1, new Date(2025, 11, 30, 23, 45), 30, 0, weighted);
    const first = recorded(2, new Date(2025, 11, 31), 50, 10, weighted);
    const last = recorded(3, new Date(2026, 0, 6, 9), 62, 0, weighted);
    assert.deepEqual(homeWorkoutSummary.getHomeWorkoutSummary([first, last, older], new Date(2026, 0, 6, 12)), {
      count: 2, duration: 102 * 60_000, latest: last,
    });
    assert.deepEqual(homeWorkoutSummary.getHomeWorkoutSummary([last], new Date(2026, 0, 14)), {
      count: 0, duration: 0, latest: last,
    });
  } finally { sqlite.close(); }
});

test('progress uses daily peaks, compares local calendar months and keeps the all-time record', () => {
  const { sqlite, progress, workoutSession } = setup();
  try {
    function recorded(id, date, exerciseId, sets) {
      return {
        id, ...workoutSession.createFreeWorkoutDraft(date.getTime()), completedAt: date.getTime() + 60000,
        exercises: [{ exerciseId, name: 'Жим', videoUrl: '', previous: [], sets }],
      };
    }
    const history = [
      recorded(1, new Date(2025, 11, 31, 23, 55), 1, [{ weight: '40', reps: '10', done: true }]),
      recorded(2, new Date(2026, 0, 1, 8), 1, [{ weight: '42,5', reps: '12', done: true }, { weight: '45', reps: '9', done: true }]),
      recorded(3, new Date(2026, 0, 1, 20), 1, [{ weight: '45', reps: '8', done: true }, { weight: '45', reps: '6', done: true }, { weight: '100', reps: '1', done: false }]),
      recorded(4, new Date(2026, 0, 24), 1, [{ weight: '45', reps: '10', done: true }, { weight: '47,5', reps: '6', done: true }]),
      recorded(5, new Date(2026, 0, 27), 2, [{ weight: '120', reps: '5', done: true }]),
      recorded(6, new Date(2026, 1, 1), 1, [{ weight: '50', reps: '6', done: true }]),
      recorded(7, new Date(2026, 1, 3), 1, [{ weight: '50', reps: '7', done: true }]),
      recorded(8, new Date(2025, 11, 29), 2, [{ weight: '110', reps: '5', done: true }]),
      recorded(9, new Date(2026, 0, 28), 1, [{ weight: '100', reps: '1', done: false }]),
    ];
    const stats = progress.getProgress(history, 1, new Date(2026, 0, 12));
    assert.deepEqual(stats.points.map(({ date, weight, reps }) => [date.getDate(), weight, reps]), [[1, 45, 9], [24, 47.5, 6]]);
    assert.equal(stats.bestWeight, 47.5);
    assert.equal(stats.previousWeight, 40);
    assert.equal(stats.monthCount, 3);
    assert.equal(stats.previousCount, 1);
    assert.equal(stats.record.weight, 50);
    assert.equal(stats.record.reps, 7);
    const other = progress.getProgress(history, 2, new Date(2026, 0, 12));
    assert.equal(other.monthCount, 1);
    assert.equal(other.previousCount, 1);
  } finally { sqlite.close(); }
});

test('bodyweight-only exercises have repetition records without a fabricated weight chart', () => {
  const { sqlite, progress, workoutSession } = setup();
  try {
    const date = new Date(2026, 0, 10);
    const history = [{
      id: 1, ...workoutSession.createFreeWorkoutDraft(date.getTime()), completedAt: date.getTime() + 60000,
      exercises: [{ exerciseId: 1, name: 'Подтягивания', videoUrl: '', previous: [], sets: [{ weight: '', reps: '12', done: true }] }],
    }];
    const stats = progress.getProgress(history, 1, date);
    assert.deepEqual(stats.points, []);
    assert.equal(stats.bestWeight, null);
    assert.equal(stats.record.reps, 12);
    assert.equal(stats.monthCount, 1);
    assert.equal(progress.getProgress(history, 2, date).record, null);
  } finally { sqlite.close(); }
});

test('deleting a completed workout removes only the selected result and excludes it from progress', async () => {
  const { sqlite, programs, exercises, workouts, workoutSession, progress } = setup();
  try {
    const program = await programs.addProgram(input());
    const library = await exercises.getExercises();
    const day = new Date(2026, 0, 10, 12);
    const start = day.getTime();
    async function record(weight, time) {
      const session = await workouts.beginWorkout(workoutSession.createWorkoutDraft(program, 0, library, [], time));
      session.exercises[0].sets[0] = { weight, reps: '8', done: true };
      await workouts.finishWorkout(session, time + 60000);
      return session;
    }
    const remaining = await record('40', start);
    const removed = await record('50', start + 120000);
    const active = await workouts.beginWorkout(workoutSession.createFreeWorkoutDraft(start + 240000));
    await assert.rejects(() => workouts.deleteCompletedWorkout(active.id));
    assert.deepEqual(await workouts.getActiveWorkout(), active);
    await workouts.deleteCompletedWorkout(removed.id);
    const history = await workouts.getWorkoutHistory();
    assert.deepEqual(history.map((item) => item.id), [remaining.id]);
    assert.equal(progress.getProgress(history, library[0].id, day).record.weight, 40);
    assert.deepEqual(await programs.getPrograms(), [program]);
    assert.deepEqual(await exercises.getExercises(), library);
  } finally { sqlite.close(); }
});

function pastWorkoutInput() {
  return {
    name: '  Вечерняя тренировка  ',
    date: '31.10.2025',
    time: '23:45',
    duration: '50',
    exercises: [{ exerciseId: 1, name: 'Жим лёжа', videoUrl: '', sets: [{ weight: '42,5', reps: '8' }] }],
  };
}

test('recording past workouts preserves the active session and uses the start date in history and progress', async () => {
  const { sqlite, workouts, workoutSession, historyCalendar, progress } = setup();
  try {
    const active = await workouts.beginWorkout(workoutSession.createFreeWorkoutDraft());
    const values = pastWorkoutInput();
    const morning = await workouts.addPastWorkout({ ...values, time: '09:00' });
    const evening = await workouts.addPastWorkout(values);

    assert.equal(evening.name, 'Вечерняя тренировка');
    assert.equal(evening.completedAt, new Date(2025, 10, 1, 0, 35).getTime());
    assert.deepEqual(await workouts.getActiveWorkout(), active);
    const history = await workouts.getWorkoutHistory();
    assert.deepEqual(history, [evening, morning]);
    const groups = historyCalendar.groupHistory(history);
    assert.deepEqual(groups.map(({ key, data }) => [key, data.length]), [['2025-10-31', 2]]);
    assert.equal(historyCalendar.workoutDuration(evening), 50 * 60_000);

    const stats = progress.getProgress(history, 1, new Date(2025, 9, 31));
    assert.equal(stats.monthCount, 2);
    assert.equal(stats.record.weight, 42.5);
    assert.equal(stats.record.reps, 8);
  } finally { sqlite.close(); }
});

test('editing a completed workout preserves timing until changed and updates the same history record', async () => {
  const { sqlite, programs, exercises, workouts, workoutSession, pastWorkout, historyCalendar, progress } = setup();
  try {
    const program = await programs.addProgram(input());
    const library = await exercises.getExercises();
    const startedAt = new Date(2025, 9, 31, 23, 10, 35, 123).getTime();
    const session = await workouts.beginWorkout(workoutSession.createWorkoutDraft(program, 0, library, [], startedAt));
    session.pausedMs = 60_000;
    session.pausedAt = startedAt + 90_000;
    session.exercises[0].sets[0] = { weight: '40', reps: '8', done: true };
    session.exercises[0].previous = [{ weight: '38', reps: '8', done: true }];
    await workouts.finishWorkout(session, startedAt + 100_000);
    const active = await workouts.beginWorkout(workoutSession.createFreeWorkoutDraft());
    const [original] = await workouts.getWorkoutHistory();
    const fields = pastWorkout.completedWorkoutInput(original);
    assert.equal(fields.date, '31.10.2025');
    assert.equal(fields.time, '23:10');
    assert.equal(fields.duration, '0');
    fields.name = 'Исправленная тренировка';
    fields.exercises[0].sets[0] = { weight: '42,5', reps: '9' };
    const corrected = await workouts.updateCompletedWorkout(original, fields);
    assert.equal(corrected.startedAt, original.startedAt);
    assert.equal(corrected.completedAt, original.completedAt);
    assert.equal(corrected.pausedAt, original.pausedAt);
    assert.equal(historyCalendar.workoutDuration(corrected), 30_000);
    await assert.rejects(() => workouts.updateCompletedWorkout(original, fields), /Запись изменилась/);

    const newValues = { ...fields, date: '02.11.2025', time: '11:15', duration: '45' };
    await assert.rejects(() => workouts.updateCompletedWorkout(corrected, { ...newValues, date: '02.11.2099' }));
    const moved = await workouts.updateCompletedWorkout(corrected, newValues);
    assert.equal(moved.id, session.id);
    assert.equal(moved.programName, program.name);
    assert.deepEqual(moved.exercises[0].previous, session.exercises[0].previous);
    assert.equal(historyCalendar.workoutDuration(moved), 45 * 60_000);
    assert.deepEqual(await workouts.getActiveWorkout(), active);
    const history = await workouts.getWorkoutHistory();
    assert.deepEqual(history, [moved]);
    assert.equal(historyCalendar.groupHistory(history)[0].key, '2025-11-02');
    assert.equal(progress.getProgress(history, library[0].id, new Date(2025, 10, 2)).record.weight, 42.5);
  } finally { sqlite.close(); }
});

test('past workout entry rejects invalid dates, future workouts and missing results before persisting', async () => {
  const { sqlite, workouts } = setup();
  try {
    const values = pastWorkoutInput();
    for (const invalid of [
      { date: '31.02.2025' },
      { time: '24:00' },
      { date: '01.01.2099' },
      { exercises: [] },
      { exercises: [{ ...values.exercises[0], sets: [] }] },
      { exercises: [{ ...values.exercises[0], sets: [{ weight: '42,5', reps: '0' }] }] },
    ]) {
      await assert.rejects(() => workouts.addPastWorkout({ ...values, ...invalid }));
    }
    assert.deepEqual(await workouts.getWorkoutHistory(), []);
  } finally { sqlite.close(); }
});

function backupWorkoutInput(name, date, time, exerciseId = 1) {
  return {
    name, date, time, duration: '40',
    exercises: [{ exerciseId, name: 'Жим лёжа', videoUrl: '', sets: [{ weight: '42,5', reps: '8' }] }],
  };
}

test('backups preserve multiple workouts on a day and new-only restore skips conflicting dates', async () => {
  const source = setup();
  const destination = setup();
  try {
    await source.workouts.addPastWorkout(backupWorkoutInput('Утром', '04.11.2026', '08:00'));
    await source.workouts.addPastWorkout(backupWorkoutInput('Вечером', '04.11.2026', '19:00'));
    await source.workouts.addPastWorkout(backupWorkoutInput('Новая дата', '05.11.2026', '08:00'));
    const snapshot = await source.historyBackup.readLocalHistoryBackup();
    const active = await destination.workouts.beginWorkout(destination.workoutSession.createFreeWorkoutDraft());
    await destination.workouts.addPastWorkout(backupWorkoutInput('Местная запись', '04.11.2026', '10:00'));
    await destination.workouts.addPastWorkout(backupWorkoutInput('Другая дата', '06.11.2026', '10:00'));
    const initial = await destination.historyBackup.readLocalHistoryBackup();

    assert.equal(await destination.historyBackup.restoreLocalHistory(snapshot, initial, 'new'), 1);
    assert.deepEqual((await destination.workouts.getWorkoutHistory()).map(({ name }) => name), ['Другая дата', 'Новая дата', 'Местная запись']);
    const afterMerge = await destination.historyBackup.readLocalHistoryBackup();
    assert.equal(await destination.historyBackup.restoreLocalHistory(snapshot, afterMerge, 'new'), 0);
    assert.equal(await destination.historyBackup.restoreLocalHistory(snapshot, afterMerge, 'replace'), 2);
    assert.deepEqual((await destination.workouts.getWorkoutHistory()).map(({ name }) => name), ['Другая дата', 'Новая дата', 'Вечером', 'Утром']);
    const merged = await destination.historyBackup.readLocalHistoryBackup();
    assert.equal(await destination.historyBackup.restoreLocalHistory(snapshot, merged, 'replace'), 0);
    assert.equal((await destination.workouts.getActiveWorkout()).id, active.id);
  } finally { source.sqlite.close(); destination.sqlite.close(); }
});

test('backup restore preserves distinct custom exercise identities when local numeric IDs differ', async () => {
  const source = setup();
  const destination = setup();
  try {
    const duplicate = await source.exercises.addExercise({ name: 'Жим лёжа', videoUrl: 'https://example.com/bench.mp4' });
    await source.workouts.addPastWorkout(backupWorkoutInput('Одна тренировка', '04.11.2026', '08:00', 1));
    await source.workouts.addPastWorkout(backupWorkoutInput('Вторая тренировка', '05.11.2026', '08:00', duplicate.id));
    const exported = await source.historyBackup.readLocalHistoryBackup();
    assert.equal(new Set(exported.map(({ exercises }) => exercises[0].customKey)).size, 2);
    assert.deepEqual(await source.historyBackup.readLocalHistoryBackup(), exported);

    await destination.exercises.addExercise({ name: 'Подтягивания', videoUrl: '' });
    assert.equal(await destination.historyBackup.restoreLocalHistory(exported, [], 'new'), 2);
    const imported = await destination.workouts.getWorkoutHistory();
    assert.equal(new Set(imported.map(({ exercises }) => exercises[0].exerciseId)).size, 2);
    assert.ok(imported.every(({ exercises }) => exercises[0].exerciseId > 2 && exercises[0].sets[0].weight === '42,5'));
    assert.deepEqual(await destination.historyBackup.readLocalHistoryBackup(), exported);
  } finally { source.sqlite.close(); destination.sqlite.close(); }
});

test('restore rejects stale previews and rolls back an invalid replacement', async () => {
  const { sqlite, workouts, historyBackup } = setup();
  try {
    await workouts.addPastWorkout(backupWorkoutInput('Сохранённая', '04.11.2026', '10:00'));
    const original = await historyBackup.readLocalHistoryBackup();
    const incoming = [{ ...original[0], name: 'Замена', exercises: [
      { ...original[0].exercises[0], customKey: null, catalogKey: 'next-version/test.gif' },
    ] }];
    await assert.rejects(() => historyBackup.restoreLocalHistory(incoming, original, 'replace'), /более новой версии/);
    assert.deepEqual(await historyBackup.readLocalHistoryBackup(), original);

    await workouts.addPastWorkout(backupWorkoutInput('Добавлена после предпросмотра', '05.11.2026', '10:00'));
    await assert.rejects(() => historyBackup.restoreLocalHistory(incoming, original, 'replace'), /История на телефоне изменилась/);
    assert.equal((await workouts.getWorkoutHistory()).length, 2);
  } finally { sqlite.close(); }
});

test('editing an exercise keeps program references and validates changes before saving', async () => {
  const { sqlite, exercises, programs } = setup();
  try {
    const program = await programs.addProgram(input());
    const [original] = await exercises.getExercises();
    await assert.rejects(() => exercises.updateExercise(original.id, { name: '', videoUrl: '' }));
    await assert.rejects(() => exercises.updateExercise(original.id, { name: 'Жим', videoUrl: 'invalid' }));
    assert.deepEqual({ ...(await exercises.getExercises())[0] }, { ...original });
    const changed = await exercises.updateExercise(original.id, { name: ' Жим штанги ', videoUrl: ' ' });
    assert.deepEqual(changed, { id: original.id, name: 'Жим штанги', videoUrl: '' });
    assert.deepEqual((await exercises.getExercises()).map((item) => ({ ...item })), [changed]);
    assert.deepEqual(await programs.getPrograms(), [program]);
    await assert.rejects(() => exercises.updateExercise(999, changed), /Упражнение не найдено/);
  } finally { sqlite.close(); }
});
