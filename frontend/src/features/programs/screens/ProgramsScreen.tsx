import { zodResolver } from '@hookform/resolvers/zod';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ExerciseGroupPicker from '@/features/exercises/components/ExerciseGroupPicker';
import ExerciseVideo from '@/features/exercises/components/ExerciseVideo';
import { filterExercisesByGroup, type ExerciseGroup } from '@/features/exercises/exerciseGroups';
import { exerciseSchema, filterExercises, isDirectVideo, isExerciseAnimation, type Exercise, type ExerciseInput } from '@/features/exercises/types';
import ProgramCatalog from '@/features/programs/components/ProgramCatalog';
import WorkoutLibrary from '@/features/programs/components/WorkoutLibrary';
import { addExercise, getExercises, updateExercise } from '@/storage/exerciseRepository';
import { GlassFill, GlassFlatList } from '@/theme/Appearance';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

const tabs = [
  { value: 'programs', label: 'Программы' },
  { value: 'workouts', label: 'Тренировки' },
  { value: 'exercises', label: 'Упражнения' },
] as const;

export default function ProgramsScreen() {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const [tab, setTab] = useState<(typeof tabs)[number]['value']>('programs');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [exerciseQuery, setExerciseQuery] = useState('');
  const [exerciseGroup, setExerciseGroup] = useState<ExerciseGroup>('all');
  const visibleExercises = useMemo(() => filterExercises(filterExercisesByGroup(exercises, exerciseGroup), exerciseQuery),
    [exercises, exerciseGroup, exerciseQuery]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [form, setForm] = useState<'create' | Exercise | null>(null);
  const [selected, setSelected] = useState<Exercise | null>(null);
  const [videoError, setVideoError] = useState('');
  const { control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<ExerciseInput>({
    resolver: zodResolver(exerciseSchema), defaultValues: { name: '', videoUrl: '' },
  });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setExercises(await getExercises());
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useFocusEffect(useCallback(() => () => { setSelected(null); }, []));

  function openExerciseForm(exercise?: Exercise) {
    const url = exercise?.videoUrl ?? '';
    reset({ name: exercise?.name ?? '', videoUrl: isExerciseAnimation(url) ? '' : url });
    setVideoError('');
    setForm(exercise ?? 'create');
  }

  const save = handleSubmit(async (values) => {
    if (form === null) return;
    try {
      if (form === 'create') {
        const exercise = await addExercise(values);
        setExercises((items) => [exercise, ...items]);
      } else {
        const exercise = await updateExercise(form.id, values);
        setExercises((items) => items.map((item) => item.id === exercise.id ? exercise : item));
      }
      setForm(null);
      reset();
    } catch {
      setError('root', { message: 'Не удалось сохранить упражнение. Попробуй ещё раз.' });
    }
  });

  async function openVideo(exercise: Exercise) {
    if (!exercise.videoUrl) return;
    setVideoError('');
    if (isExerciseAnimation(exercise.videoUrl) || isDirectVideo(exercise.videoUrl)) {
      setSelected(exercise);
      return;
    }
    try {
      await Linking.openURL(exercise.videoUrl);
    } catch {
      setVideoError('Не удалось открыть ссылку на видео.');
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, styles.tabBackground]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Программы</Text>
        <View accessibilityRole="tablist" style={styles.tabs}>
          {tabs.map(({ value, label }) => (
            <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[styles.tab, tab === value && styles.activeTab]}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.tabLabel, tab === value && styles.activeLabel]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {tab === 'programs' ? (
        <ProgramCatalog exercises={exercises} exercisesLoading={loading} exercisesError={loadError} onRetryExercises={() => void load()} onAddExercise={() => { setTab('exercises'); openExerciseForm(); }} />
      ) : tab === 'workouts' ? (
        <WorkoutLibrary exercises={exercises} exercisesLoading={loading} exercisesError={loadError} onRetryExercises={() => void load()} />
      ) : (
        <GlassFlatList
          data={visibleExercises}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          ListHeaderComponent={<View style={styles.section}>
            <TextInput accessibilityLabel="Найти упражнение" placeholder="Найти упражнение" placeholderTextColor={theme.colors.textSecondary}
              style={styles.input} value={exerciseQuery} onChangeText={setExerciseQuery} autoCorrect={false} />
            {!loading && !loadError && exercises.length > 0 && <ExerciseGroupPicker group={exerciseGroup} onChange={setExerciseGroup} />}
            <Pressable disabled={loading || loadError} style={[styles.primary, (loading || loadError) && styles.disabled]} onPress={() => openExerciseForm()}><Text style={styles.primaryLabel}>+ Добавить упражнение</Text></Pressable>
            {!!videoError && <Text style={styles.error}>{videoError}</Text>}
          </View>}
          ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.primary} /> : loadError ? <View style={styles.section}><Text style={styles.error}>Не удалось загрузить упражнения.</Text><Pressable style={styles.secondary} onPress={() => void load()}><Text style={styles.text}>Повторить</Text></Pressable></View> : exercises.length > 0 ? <Text style={styles.muted}>Упражнения не найдены.</Text> : <View style={styles.card}><GlassFill kind="panel" /><Text style={styles.cardTitle}>Пока нет упражнений</Text><Text style={styles.muted}>Добавь название упражнения. Видео с примером можно указать по желанию.</Text></View>}
          renderItem={({ item }) => {
            const mediaLabel = isExerciseAnimation(item.videoUrl) ? 'Смотреть GIF' : 'Смотреть видео';
            return (
              <View style={styles.card}><GlassFill kind="panel" />
                <Pressable disabled={!item.videoUrl} accessibilityRole={item.videoUrl ? 'button' : undefined} accessibilityLabel={item.videoUrl ? `${item.name}. ${mediaLabel}` : item.name} style={styles.exerciseDetails} onPress={() => void openVideo(item)}>
                  <Text style={styles.cardTitle}>{item.name}</Text>
                  {item.videoUrl ? <Text style={styles.watch}>▶ {mediaLabel}</Text> : <Text style={styles.muted}>Без видео</Text>}
                </Pressable>
                {item.animationUrl && <Pressable accessibilityRole="button" style={styles.editButton}
                  onPress={() => void openVideo({ ...item, videoUrl: item.animationUrl ?? '' })}>
                  <Text style={styles.watch}>Смотреть GIF</Text>
                </Pressable>}
                <Pressable accessibilityRole="button" accessibilityLabel={`Редактировать ${item.name}`} style={styles.editButton} onPress={() => openExerciseForm(item)}>
                  <Text style={styles.watch}>Редактировать</Text>
                </Pressable>
              </View>
            );
          }}
        />
      )}
      <Modal visible={form !== null} animationType="slide" onRequestClose={() => { if (!isSubmitting) setForm(null); }}>
        <SafeAreaView style={styles.screen}>
          <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
              <Text accessibilityRole="header" style={styles.title}>{form && form !== 'create' ? 'Редактировать упражнение' : 'Новое упражнение'}</Text>
              <Text style={styles.text}>Название</Text>
              <Controller control={control} name="name" render={({ field: { onChange, onBlur, value } }) => <TextInput accessibilityLabel="Название упражнения" placeholder="Например, жим лёжа" placeholderTextColor={theme.colors.textSecondary} style={styles.input} value={value} onChangeText={onChange} onBlur={onBlur} maxLength={120} editable={!isSubmitting} />} />
              {errors.name && <Text style={styles.error}>{errors.name.message}</Text>}
              <Text style={styles.text}>Видео с примером</Text>
              <Controller control={control} name="videoUrl" render={({ field: { onChange, onBlur, value } }) => <TextInput accessibilityLabel="Ссылка на видео" placeholder="https://…" placeholderTextColor={theme.colors.textSecondary} style={styles.input} value={value} onChangeText={onChange} onBlur={onBlur} autoCapitalize="none" autoCorrect={false} keyboardType="url" editable={!isSubmitting} />} />
              {errors.videoUrl && <Text style={styles.error}>{errors.videoUrl.message}</Text>}
              {form && form !== 'create' && (form.animationUrl || isExerciseAnimation(form.videoUrl)) && <Text style={styles.muted}>Встроенная GIF-анимация доступна независимо от ссылки.</Text>}
              <Text style={styles.muted}>Прямая ссылка на MP4, MOV, WebM или M3U8 откроется в плеере. Ссылки на видеосервисы откроются в приложении или браузере. Для просмотра нужен интернет.</Text>
              {errors.root && <Text style={styles.error}>{errors.root.message}</Text>}
              <Pressable disabled={isSubmitting} style={[styles.primary, isSubmitting && styles.disabled]} onPress={() => void save()}><Text style={styles.primaryLabel}>{isSubmitting ? 'Сохраняем…' : 'Сохранить'}</Text></Pressable>
              <Pressable disabled={isSubmitting} style={styles.secondary} onPress={() => setForm(null)}><Text style={styles.text}>Отмена</Text></Pressable>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
      <Modal visible={selected !== null} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.content}>
            <Pressable style={styles.secondary} onPress={() => setSelected(null)}><Text style={styles.text}>Закрыть</Text></Pressable>
            {selected && <><Text style={styles.title}>{selected.name}</Text><ExerciseVideo key={selected.id} url={selected.videoUrl} /></>}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  tabBackground: { backgroundColor: 'transparent' },
  header: { padding: 24, paddingBottom: 8, gap: 20 },
  title: { fontSize: 28, fontWeight: '600', color: theme.colors.text },
  tabs: { flexDirection: 'row', flexWrap: 'nowrap', gap: 8 },
  tab: { flex: 1, minWidth: 0, paddingVertical: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: theme.colors.surface },
  activeTab: { backgroundColor: theme.colors.primary },
  tabLabel: { color: theme.colors.textSecondary, fontSize: 13, fontWeight: '400', lineHeight: 18 },
  activeLabel: { color: theme.colors.onPrimary },
  content: { padding: 24, gap: 16 },
  section: { gap: 16, marginBottom: 8 },
  card: { padding: 20, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.glassBorder, overflow: 'hidden', gap: 12 },
  cardTitle: { color: theme.colors.text, fontSize: 18, fontWeight: '600' },
  exerciseDetails: { gap: 12 },
  editButton: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10 },
  muted: { color: theme.colors.textSecondary, fontSize: 14, lineHeight: 22 },
  text: { color: theme.colors.text, fontSize: 16 },
  watch: { color: theme.colors.primary, fontSize: 14 },
  primary: { minHeight: 48, padding: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.colors.primary },
  primaryLabel: { color: theme.colors.onPrimary, fontWeight: '600', fontSize: 15 },
  secondary: { minHeight: 48, padding: 12, alignItems: 'center' },
  disabled: { opacity: 0.5 },
  input: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, color: theme.colors.text, fontSize: 16, padding: 14, minHeight: 50 },
  error: { color: theme.colors.error, lineHeight: 22 },
});
