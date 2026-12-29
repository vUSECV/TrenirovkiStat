import * as Updates from 'expo-updates';
import { Alert, AppState, Platform } from 'react-native';

import { useWorkoutStore } from '@/stores/workoutStore';

const checkIntervalMs = 60_000;

export function bindUpdatePrompt() {
  if (Platform.OS !== 'android' || !Updates.isEnabled) return;

  let disposed = false;
  let checking = false;
  let prompted = false;
  let lastCheck = -Infinity;

  function canShowPrompt() {
    return !disposed && AppState.currentState === 'active' && useWorkoutStore.getState().session === null;
  }

  async function downloadUpdate() {
    if (disposed) return;

    try {
      const result = await Updates.fetchUpdateAsync();
      if (!result.isNew && !result.isRollBackToEmbedded) throw new Error('No update downloaded');
      if (canShowPrompt()) {
        Alert.alert('Обновление скачано', 'Оно установится, когда ты полностью закроешь и снова откроешь TrenStat.');
      }
    } catch {
      if (canShowPrompt()) {
        Alert.alert('Не удалось скачать обновление', 'Попробуй снова при следующем запуске с интернетом.');
      }
    }
  }

  async function checkForUpdate() {
    const now = Date.now();
    if (!canShowPrompt() || checking || prompted || now - lastCheck < checkIntervalMs) return;

    lastCheck = now;
    checking = true;
    try {
      const result = await Updates.checkForUpdateAsync();
      if ((!result.isAvailable && !result.isRollBackToEmbedded) || !canShowPrompt()) return;

      prompted = true;
      Alert.alert(
        'Доступно обновление',
        'Скачать обновление TrenStat? Оно установится при следующем запуске.',
        [
          { text: 'Позже', style: 'cancel' },
          { text: 'Установить', onPress: () => { void downloadUpdate(); } },
        ],
        { cancelable: true },
      );
    } catch {
      return;
    } finally {
      checking = false;
    }
  }

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') void checkForUpdate();
  });
  const unsubscribe = useWorkoutStore.subscribe(({ session }, previous) => {
    if (session === null && previous.session !== null) void checkForUpdate();
  });
  void checkForUpdate();

  return () => {
    disposed = true;
    subscription.remove();
    unsubscribe();
  };
}
