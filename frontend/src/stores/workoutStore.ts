import { create } from 'zustand';

import type { WorkoutDraft, WorkoutSession } from '@/features/workouts/session';
import { beginWorkout, discardWorkout, finishWorkout, getActiveWorkout, saveWorkout } from '@/storage/workoutRepository';

type WorkoutStore = {
  session: WorkoutSession | null | undefined;
  busy: boolean;
  error: string;
  load: () => Promise<void>;
  start: (draft: WorkoutDraft) => Promise<void>;
  update: (change: (session: WorkoutSession) => WorkoutSession) => void;
  close: (discard?: boolean) => Promise<boolean>;
};

let loading: Promise<void> | undefined;
let writes = Promise.resolve();

export const useWorkoutStore = create<WorkoutStore>((set, get) => ({
  session: undefined,
  busy: false,
  error: '',
  load: async () => {
    if (get().session !== undefined) return;
    loading ??= getActiveWorkout().then((session) => set({ session })).finally(() => { loading = undefined; });
    await loading;
  },
  start: async (draft) => {
    if (get().busy || get().session !== null) return;
    set({ busy: true, error: '' });
    try { set({ session: await beginWorkout(draft) }); }
    catch { set({ error: 'Не удалось начать тренировку. Попробуй ещё раз.' }); }
    finally { set({ busy: false }); }
  },
  update: (change) => {
    const { session, busy } = get();
    if (!session || busy) return;
    const next = change(session);
    set({ session: next });
    writes = writes.then(() => saveWorkout(next)).then(
      () => set({ error: '' }),
      () => set({ error: 'Не удалось сохранить изменения. Повтори сохранение.' }),
    );
  },
  close: async (discard = false) => {
    const { session, busy } = get();
    if (!session || busy) return false;
    set({ busy: true, error: '' });
    try {
      await writes;
      if (discard) await discardWorkout(session.id);
      else await finishWorkout(session);
      set({ session: null, error: '' });
      return true;
    } catch {
      set({ error: 'Не удалось закрыть тренировку. Попробуй ещё раз.' });
      return false;
    } finally { set({ busy: false }); }
  },
}));
