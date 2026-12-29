import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { getExerciseAnimation } from '@/features/exercises/exerciseAnimations';
import { exerciseAnimationPrefix, isExerciseAnimation } from '@/features/exercises/types';
import { useThemeStyles, useTheme, type AppTheme } from '@/theme/theme';

export default function ExerciseVideo({ url }: { url: string }) {
  const styles = useThemeStyles(createStyles);
  if (isExerciseAnimation(url)) {
    const source = getExerciseAnimation(url.slice(exerciseAnimationPrefix.length));
    return source === undefined
      ? <Text style={styles.error}>Анимация недоступна.</Text>
      : <Image accessibilityLabel="Анимация выполнения упражнения" source={source} style={styles.animation} contentFit="contain" />;
  }
  return <Video url={url} />;
}

function Video({ url }: { url: string }) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const player = useVideoPlayer(url);
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  return (
    <View style={styles.container}>
      <VideoView player={player} style={styles.video} contentFit="contain" nativeControls fullscreenOptions={{ enable: true }} />
      {status === 'loading' && <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Загрузка видео" />}
      {status === 'error' && <Text style={styles.error}>Не удалось загрузить видео. Проверь подключение и доступность ссылки.</Text>}
    </View>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: { gap: 12 },
  video: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
  animation: { width: '100%', aspectRatio: 1, backgroundColor: theme.colors.surface },
  error: { color: theme.colors.textSecondary, lineHeight: 22 },
});
