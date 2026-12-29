import { useState } from 'react';
import { Alert, Linking, Modal, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ExerciseVideo from '@/features/exercises/components/ExerciseVideo';
import { isDirectVideo, isExerciseAnimation } from '@/features/exercises/types';
import { useThemeStyles, type AppTheme } from '@/theme/theme';

export default function WorkoutVideoLink({ url, name }: { url: string; name: string }) {
  const styles = useThemeStyles(createStyles);
  const [open, setOpen] = useState(false);
  if (!url) return null;
  const label = isExerciseAnimation(url) ? 'Анимация выполнения' : 'Видео выполнения';

  async function showVideo() {
    try {
      if (isExerciseAnimation(url) || isDirectVideo(url)) setOpen(true);
      else await Linking.openURL(url);
    } catch { Alert.alert('Не удалось открыть видео', 'Проверь доступность ссылки.'); }
  }

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${name}`} onPress={() => void showVideo()} style={styles.link}>
      <Text style={styles.accent}>▷ {label}</Text>
    </Pressable>
    {open && <Modal visible animationType="slide" onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={styles.modal}>
        <Pressable accessibilityRole="button" style={styles.link} onPress={() => setOpen(false)}><Text style={styles.accent}>Закрыть</Text></Pressable>
        <Text style={styles.title}>{name}</Text>
        <ExerciseVideo url={url} />
      </SafeAreaView>
    </Modal>}
  </>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  accent: { color: theme.colors.primary, fontSize: 13 },
  modal: { flex: 1, backgroundColor: theme.colors.background, padding: 24, gap: 16 },
  title: { color: theme.colors.text, fontSize: 24, fontWeight: '600' },
});
