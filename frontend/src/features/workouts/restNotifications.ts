import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import type { WorkoutSession } from '@/features/workouts/session';
import { useWorkoutStore } from '@/stores/workoutStore';

const identifier = 'trenstat-rest-finished';
const channelId = 'workout-rest';
let pending = Promise.resolve();
let revision = 0;
let permissionRequested = false;

function deadlineFor(session: WorkoutSession | null | undefined) {
  return session?.pausedAt === null ? session.restUntil : null;
}

function syncNotification(deadline: number | null, requestPermission = false) {
  const current = ++revision;
  pending = pending.then(async () => {
    if (current !== revision) return;
    const scheduled = (await Notifications.getAllScheduledNotificationsAsync()).find((item) => item.identifier === identifier);
    if (current !== revision) return;
    const future = deadline !== null && deadline > Date.now();
    if (future && scheduled?.content.data?.deadline === deadline) return;
    if (scheduled) await Notifications.cancelScheduledNotificationAsync(identifier);
    if (!future || current !== revision) return;

    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Отдых между подходами',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      enableVibrate: true,
    });
    let permissions = await Notifications.getPermissionsAsync();
    if (current !== revision) return;
    if (!permissions.granted && permissions.canAskAgain && requestPermission && !permissionRequested) {
      permissionRequested = true;
      permissions = await Notifications.requestPermissionsAsync();
    }
    if (!permissions.granted || current !== revision || deadline <= Date.now()) return;
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: 'Отдых закончился',
        body: 'Можно начинать следующий подход.',
        sound: 'default',
        data: { deadline },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: deadline, channelId },
    });
  }).catch(() => {});
}

export function bindRestNotifications() {
  if (Platform.OS !== 'android') return;

  Notifications.setNotificationHandler({
    handleNotification: async ({ request }) => {
      const deadline = deadlineFor(useWorkoutStore.getState().session);
      const show = request.identifier === identifier && deadline !== null && request.content.data?.deadline === deadline;
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
    },
  });
  const unsubscribe = useWorkoutStore.subscribe(({ session }, previous) => {
    if (session === undefined) return;
    const deadline = deadlineFor(session);
    if (previous.session === undefined || deadline !== deadlineFor(previous.session)) {
      syncNotification(deadline, previous.session !== undefined);
    }
  });
  const restore = () => {
    const { session, load } = useWorkoutStore.getState();
    if (session === undefined) void load().catch(() => {});
    else syncNotification(deadlineFor(session));
  };
  restore();
  const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') restore(); });

  return () => {
    subscription.remove();
    unsubscribe();
    Notifications.setNotificationHandler(null);
  };
}
