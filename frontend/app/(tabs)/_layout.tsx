import { Tabs } from 'expo-router';
import BottomNavigation from '@/components/navigation/BottomNavigation';
import { WallpaperBackdrop } from '@/theme/Appearance';

export default function TabsLayout() {
  return (
    <WallpaperBackdrop>
      <Tabs
        tabBar={(props) => <BottomNavigation {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
      >
        <Tabs.Screen name="index" options={{ title: 'Главная' }} />
        <Tabs.Screen name="programs" options={{ title: 'Программы' }} />
        <Tabs.Screen name="workout" options={{ title: 'Тренировка' }} />
        <Tabs.Screen name="history" options={{ title: 'История' }} />
        <Tabs.Screen name="progress" options={{ title: 'Прогресс' }} />
      </Tabs>
    </WallpaperBackdrop>
  );
}
