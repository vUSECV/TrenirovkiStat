import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppearance } from '@/theme/Appearance';
import { defaultAppearance, pickWallpaper, type Appearance, type AppearanceChange } from '@/theme/appearanceRepository';
import { themes, themeIds, themeLabels, useTheme, useThemeStyles, withOpacity, type AppTheme } from '@/theme/theme';

type Option = { label: string; value: number };
const darknessOptions: Option[] = [{ label: 'Светлее', value: 10 }, { label: 'Средне', value: 24 }, { label: 'Темнее', value: 48 }];
const blurOptions: Option[] = [{ label: 'Выкл.', value: 0 }, { label: 'Мягко', value: 14 }, { label: 'Сильнее', value: 24 }];

export default function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const { appearance, updateAppearance, source, ready, busy, onPhotoError } = useAppearance();
  const [error, setError] = useState('');
  const blocked = busy || !ready;

  async function change(choose: AppearanceChange) {
    setError('');
    try {
      await updateAppearance(choose);
    } catch {
      setError('Не удалось сохранить оформление. Попробуй ещё раз.');
    }
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  function choosePhoto() {
    void change(async (previous) => {
      const photo = await pickWallpaper();
      return photo ? { ...previous, photo, background: 'photo' } : null;
    });
  }

  function options(label: string, key: 'darkness' | 'blur' | 'panelBlur', entries: Option[]) {
    return <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {entries.map(({ label: option, value }) => {
          const selected = appearance[key] === value;
          return <Pressable key={value} accessibilityRole="button" accessibilityLabel={`${label}: ${option}`} accessibilityState={{ selected }} disabled={blocked}
            style={[styles.button, styles.grow, selected && styles.selected]}
            onPress={() => void change((previous) => ({ ...previous, [key]: value }))}>
            <Text style={[styles.buttonText, selected && styles.selectedText]}>{option}</Text>
          </Pressable>;
        })}
      </View>
    </View>;
  }

  function backgroundOption(value: Appearance['background'], label: string) {
    const selected = appearance.background === value;
    return <Pressable accessibilityRole="button" accessibilityState={{ selected }} disabled={blocked}
      style={[styles.button, styles.grow, selected && styles.selected]}
      onPress={() => void change((previous) => ({ ...previous, background: value }))}>
      <Text style={[styles.buttonText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>;
  }

  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Назад" style={styles.back} onPress={goBack}>
          <Text style={styles.backLabel}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Настройки</Text>
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.subtitle}>Тема</Text>
        <View style={styles.row}>
          {themeIds.map((id) => {
            const selected = appearance.theme === id;
            const palette = themes[id].colors;
            return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected }} disabled={blocked}
              style={[styles.themeOption, selected && styles.selected]}
              onPress={() => void change((previous) => ({ ...previous, theme: id }))}>
              <View style={[styles.swatch, { backgroundColor: palette.surface }]}>
                <View style={[styles.swatchAccent, { backgroundColor: palette.primary }]} />
                {selected && <Text style={[styles.check, { color: palette.primary }]}>✓</Text>}
              </View>
              <Text style={[styles.buttonText, selected && styles.selectedText]}>{themeLabels[id]}</Text>
            </Pressable>;
          })}
        </View>
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.subtitle}>Фон</Text>
        <View style={styles.preview} accessibilityLabel="Предпросмотр фона">
          {source !== null && <>
            <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory" accessible={false} onError={onPhotoError} />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withOpacity(colors.background, appearance.darkness / 100) }]} />
          </>}
          <View style={styles.row}>
            {[{ label: 'Кнопка', blur: appearance.blur }, { label: 'Панель', blur: appearance.panelBlur }].map(({ label, blur }) => (
              <View key={label} style={styles.sample}>
                {source !== null && blur > 0 && <Image source={source} blurRadius={blur} style={StyleSheet.absoluteFill}
                  contentFit="cover" cachePolicy="memory" accessible={false} />}
                <View style={styles.sampleShade} />
                <Text style={styles.sampleText}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={styles.row}>
          {backgroundOption('default', 'Фото зала')}
          {backgroundOption('solid', 'Однотонный')}
          {appearance.photo && backgroundOption('photo', 'Своё фото')}
        </View>
        {Platform.OS === 'android' && <Pressable accessibilityRole="button" disabled={blocked}
          style={[styles.button, styles.primary]} onPress={choosePhoto}>
          <Text style={styles.primaryLabel}>{appearance.photo ? 'Заменить своё фото' : 'Выбрать своё фото'}</Text>
        </Pressable>}
        {appearance.background !== 'solid' && <>
          {options('Затемнение фото', 'darkness', darknessOptions)}
          {options('Размытие под кнопками', 'blur', blurOptions)}
          {options('Размытие панелей', 'panelBlur', blurOptions)}
        </>}
        {(appearance.background !== defaultAppearance.background || appearance.darkness !== defaultAppearance.darkness || appearance.blur !== defaultAppearance.blur || appearance.panelBlur !== defaultAppearance.panelBlur) && (
          <Pressable accessibilityRole="button" disabled={blocked} style={styles.reset}
            onPress={() => void change((previous) => ({
              ...previous, background: defaultAppearance.background, darkness: defaultAppearance.darkness,
              blur: defaultAppearance.blur, panelBlur: defaultAppearance.panelBlur,
            }))}>
            <Text style={styles.selectedText}>Восстановить стандартный фон</Text>
          </Pressable>
        )}
      </View>
      {busy && <ActivityIndicator color={colors.primary} accessibilityLabel="Сохранение оформления" />}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </ScrollView>
  </SafeAreaView>;
}

const createStyles = ({ colors }: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: 20, paddingBottom: 28, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backLabel: { color: colors.primary, fontSize: 30, lineHeight: 34 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', flexShrink: 1 },
  section: { gap: 12, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted },
  subtitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  themeOption: { flex: 1, minWidth: 0, borderRadius: 13, borderWidth: 1, borderColor: colors.border, padding: 6, gap: 6, alignItems: 'center' },
  swatch: { width: '100%', minHeight: 42, borderRadius: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 7 },
  swatchAccent: { width: 23, height: 13, borderRadius: 5 },
  check: { fontSize: 14, fontWeight: '700' },
  preview: { height: 166, overflow: 'hidden', borderRadius: 16, justifyContent: 'flex-end', padding: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  sample: { alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 12, minHeight: 40, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1, borderColor: colors.glassBorder },
  sampleShade: { ...StyleSheet.absoluteFill, backgroundColor: withOpacity(colors.glassTint, 0.62) },
  sampleText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 6 },
  field: { gap: 7 },
  label: { color: colors.text, fontSize: 14, fontWeight: '600' },
  button: { minHeight: 44, minWidth: 0, paddingVertical: 8, paddingHorizontal: 5, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface },
  grow: { flex: 1 },
  buttonText: { color: colors.text, fontSize: 12, textAlign: 'center', fontWeight: '600' },
  selected: { backgroundColor: colors.accentWash, borderColor: colors.primary },
  selectedText: { color: colors.primary },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  primaryLabel: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
  reset: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  error: { color: colors.error, fontSize: 14 },
});
