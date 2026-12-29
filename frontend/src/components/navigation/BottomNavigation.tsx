import type { BottomTabBarProps } from 'expo-router/tabs';
import { useRef } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';

import { GlassFill } from '@/theme/Appearance';
import { createFreeWorkoutDraft } from '@/features/workouts/session';
import { useWorkoutStore } from '@/stores/workoutStore';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

const icons: Record<string, ImageSourcePropType> = {
  index: require('../../../assets/images/navigation/home.png'),
  programs: require('../../../assets/images/navigation/programs.png'),
  history: require('../../../assets/images/navigation/history.png'),
  progress: require('../../../assets/images/navigation/progress.png'),
};

export default function BottomNavigation({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const openingFreeWorkout = useRef(false);

  async function openFreeWorkout() {
    if (openingFreeWorkout.current || useWorkoutStore.getState().busy) return;
    openingFreeWorkout.current = true;
    try {
      await useWorkoutStore.getState().load();
      const { session, start } = useWorkoutStore.getState();
      if (session) {
        Alert.alert('Тренировка уже идёт', 'Заверши текущую тренировку, чтобы начать новую.');
        return;
      }
      await start(createFreeWorkoutDraft());
      const { error } = useWorkoutStore.getState();
      if (error) Alert.alert('Тренировка', error);
    } catch {
      Alert.alert('Не удалось открыть тренировку', 'Нажми плюс и попробуй ещё раз.');
    } finally {
      openingFreeWorkout.current = false;
    }
  }

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, 8), paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.row}>
        <GlassFill kind="panel" strength={0.76} />
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const options = descriptors[route.key]?.options;
          const label = options?.title ?? route.name;
          const color = focused ? theme.colors.primary : theme.colors.textSecondary;
          const icon = icons[route.name];

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={route.name === 'workout' ? 'Новая свободная тренировка' : label}
              accessibilityState={{ selected: focused }}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (event.defaultPrevented) return;
                if (!focused) navigateToTab(route.key);
                if (route.name === 'workout') void openFreeWorkout();
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => [styles.button, focused && styles.highlight, pressed && styles.pressed]}
            >
              <View style={styles.iconSlot}>
                {route.name === 'workout' ? (
                  <View style={[styles.workout, focused && styles.workoutSelected]}>
                    <View style={styles.plusHorizontal} />
                    <View style={styles.plusVertical} />
                  </View>
                ) : icon ? (
                  <Image source={icon} style={[styles.icon, { tintColor: color }]} />
                ) : null}
              </View>
              <Text numberOfLines={1} style={[styles.label, { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: { paddingHorizontal: 10, paddingTop: 4 },
  row: { flexDirection: 'row', marginHorizontal: 10, padding: 3, borderRadius: 20, borderWidth: 1, borderColor: theme.colors.glassBorder, overflow: 'hidden' },
  button: { flex: 1, minWidth: 0, minHeight: 53, alignItems: 'center', paddingBottom: 3, borderRadius: 15 },
  highlight: { backgroundColor: theme.colors.accentWash },
  pressed: { opacity: 0.65 },
  iconSlot: { height: 34, width: 38, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 22, height: 22 },
  label: { fontSize: 10, lineHeight: 16, fontWeight: '500' },
  workout: { width: 30, height: 30, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.glassBorder, backgroundColor: theme.colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  workoutSelected: { borderColor: theme.colors.primary },
  plusHorizontal: { position: 'absolute', width: 14, height: 2, borderRadius: 1, backgroundColor: theme.colors.primary },
  plusVertical: { position: 'absolute', width: 2, height: 14, borderRadius: 1, backgroundColor: theme.colors.primary },
});
