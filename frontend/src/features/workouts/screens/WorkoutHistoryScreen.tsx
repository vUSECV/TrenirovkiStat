import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import HistoryCalendar from '@/features/workouts/components/HistoryCalendar';
import PastWorkoutEditor, { type PastWorkoutEntry } from '@/features/workouts/components/PastWorkoutEditor';
import { countLabel, durationLabel, groupHistory, localDateKey, searchHistory, summarizeSets, workoutDuration } from '@/features/workouts/historyCalendar';
import type { CompletedWorkout } from '@/features/workouts/session';
import { deleteCompletedWorkout, getWorkoutHistory } from '@/storage/workoutRepository';
import { GlassFill, GlassScrollContext, useGlassScroll } from '@/theme/Appearance';
import { useThemeStyles, useTheme, type AppTheme } from '@/theme/theme';

const HistoryList = Animated.createAnimatedComponent(SectionList<CompletedWorkout, ReturnType<typeof groupHistory>[number]>);

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function newestFirst(a: CompletedWorkout, b: CompletedWorkout) {
  return b.completedAt - a.completedAt || b.id - a.id;
}

function WorkoutCard({ workout, expanded, deleting, onToggle, onEdit, onDelete }: {
  workout: CompletedWorkout;
  expanded: boolean;
  deleting: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const styles = useThemeStyles(createStyles);
  const exerciseCount = countLabel(workout.exercises.length, 'упражнение', 'упражнения', 'упражнений');
  return <View style={styles.card}>
    <GlassFill kind="panel" />
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${workout.name}. ${expanded ? 'Свернуть' : 'Показать все подходы'}`}
      onPress={onToggle} style={({ pressed }) => [styles.cardContent, pressed && styles.pressed]}>
      <View style={styles.cardHeading}>
        <Text style={styles.name}>{workout.name}</Text>
        <Text style={styles.chevron}>{expanded ? '⌃' : '›'}</Text>
      </View>
      <Text style={styles.muted}>{exerciseCount} · {durationLabel(workoutDuration(workout))}</Text>
      {expanded && <Text style={styles.muted}>{workout.programName ? `${workout.programName} · ` : ''}Начало в {new Date(workout.startedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</Text>}
      <View style={styles.preview}>
        {(expanded ? workout.exercises : workout.exercises.slice(0, 2)).map((exercise, index) => <View key={index} style={styles.exercise}>
          <Text style={styles.exerciseName}>{exercise.name}</Text>
          {expanded ? exercise.sets.map((set, setIndex) => <Text key={setIndex} style={styles.muted}>{setIndex + 1}. {set.weight ? `${set.weight} кг · ` : ''}{set.reps} повт.</Text>) : <Text style={styles.muted}>{summarizeSets(exercise.sets)}</Text>}
        </View>)}
        {!expanded && workout.exercises.length > 2 && <Text style={styles.muted}>Ещё упражнений: {workout.exercises.length - 2}</Text>}
      </View>
    </Pressable>
    {expanded && <Pressable accessibilityRole="button" disabled={deleting}
      onPress={onEdit} style={({ pressed }) => [styles.cardAction, (pressed || deleting) && styles.pressed]}>
      <Text style={styles.accent}>Редактировать тренировку</Text>
    </Pressable>}
    {expanded && <Pressable accessibilityRole="button" accessibilityState={{ disabled: deleting }} disabled={deleting}
      onPress={onDelete} style={({ pressed }) => [styles.cardAction, (pressed || deleting) && styles.pressed]}>
      <Text style={styles.deleteLabel}>{deleting ? 'Удаляем…' : 'Удалить тренировку'}</Text>
    </Pressable>}
  </View>;
}

export default function WorkoutHistoryScreen() {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const router = useRouter();
  const scroll = useGlassScroll();
  const { workoutId } = useLocalSearchParams<{ workoutId?: string }>();
  const [workouts, setWorkouts] = useState<CompletedWorkout[]>([]);
  const [month, setMonth] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [entry, setEntry] = useState<PastWorkoutEntry | null>(null);
  const deletionPending = useRef(false);
  const latestSeen = useRef<number | null | undefined>(undefined);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError(false);
    void getWorkoutHistory().then((items) => {
      if (!active) return;
      setWorkouts(items);
      const latest = items[0];
      const latestId = latest?.id ?? null;
      const requested = workoutId ? items.find((item) => String(item.id) === workoutId) : undefined;
      if (requested || latestSeen.current !== latestId) {
        latestSeen.current = latestId;
        const selected = requested ?? latest;
        const date = selected ? new Date(selected.startedAt) : new Date();
        setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
        setSelectedDay(selected ? localDateKey(date) : null);
      }
      if (requested) {
        setQuery('');
        setExpanded(requested.id);
      }
      if (workoutId) router.setParams({ workoutId: undefined });
    }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry, router, workoutId]));

  const days = useMemo(() => groupHistory(workouts), [workouts]);
  const counts = useMemo(() => new Map(days.map((day) => [day.key, day.data.length])), [days]);
  const monthDays = days.filter(({ date }) => date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth());
  const monthWorkouts = monthDays.flatMap((day) => day.data);
  const searching = query.trim().length > 0;
  const sections = searching ? groupHistory(searchHistory(workouts, query)) : monthDays.filter((day) => !selectedDay || day.key === selectedDay);
  const monthDuration = durationLabel(monthWorkouts.reduce((total, workout) => total + workoutDuration(workout), 0));

  function goToToday() {
    const now = new Date();
    setQuery('');
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDay(localDateKey(now));
    setExpanded(null);
  }

  function shiftMonth(direction: number) {
    setMonth((value) => new Date(value.getFullYear(), value.getMonth() + direction, 1));
    setSelectedDay(null);
    setExpanded(null);
  }

  async function removeWorkout(id: number) {
    if (deletionPending.current) return;
    deletionPending.current = true;
    setDeleting(true);
    try {
      await deleteCompletedWorkout(id);
      setWorkouts((items) => items.filter((item) => item.id !== id));
      setExpanded((value) => value === id ? null : value);
    } catch {
      Alert.alert('Не удалось удалить тренировку', 'Попробуй ещё раз.');
    } finally {
      deletionPending.current = false;
      setDeleting(false);
    }
  }

  function confirmDelete(workout: CompletedWorkout) {
    const when = new Date(workout.startedAt).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
    Alert.alert('Удалить тренировку?', `«${workout.name}» · ${when}\nЗапись и её подходы будут удалены.`, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Удалить', style: 'destructive', onPress: () => void removeWorkout(workout.id) },
    ]);
  }

  function showSavedWorkout(workout: CompletedWorkout) {
    const date = new Date(workout.startedAt);
    const newest = workouts.find((item) => item.id !== workout.id);
    latestSeen.current = newest && newestFirst(newest, workout) < 0 ? newest.id : workout.id;
    setWorkouts((items) => [...items.filter((item) => item.id !== workout.id), workout].sort(newestFirst));
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    setSelectedDay(localDateKey(date));
    setExpanded(workout.id);
    setQuery('');
    setEntry(null);
  }

  return <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, styles.tabBackground]}>
    <GlassScrollContext.Provider value={scroll.context}>
      <HistoryList
        style={styles.list}
        removeClippedSubviews={false}
        onScroll={scroll.onScroll}
        onContentSizeChange={scroll.onContentSizeChange}
        scrollEventThrottle={16}
        sections={loading || error ? [] : sections}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
        keyExtractor={(item) => String(item.id)}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={<View style={styles.header}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header" style={styles.title}>История</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Перейти к сегодняшней дате" style={styles.calendarButton} onPress={goToToday}>
              <View style={styles.calendarIcon}><View style={styles.calendarLine} /></View>
            </Pressable>
          </View>
          <View style={styles.search}>
            <View style={styles.lens}><View style={styles.lensHandle} /></View>
            <TextInput accessibilityLabel="Найти тренировку" placeholder="Найти тренировку" placeholderTextColor={theme.colors.textSecondary}
              value={query} onChangeText={(value) => { setQuery(value); setExpanded(null); }} autoCorrect={false} returnKeyType="search" style={styles.searchInput} />
            {!!query && <Pressable accessibilityRole="button" accessibilityLabel="Очистить поиск" style={styles.clear} onPress={() => setQuery('')}><Text style={styles.chevron}>×</Text></Pressable>}
          </View>
          {!loading && !error && (searching ? <Text accessibilityRole="header" style={styles.results}>Результаты поиска</Text> : <>
            <HistoryCalendar month={month} selectedDay={selectedDay} counts={counts} onShift={shiftMonth}
              onSelect={(key) => { setSelectedDay((day) => day === key ? null : key); setExpanded(null); }} />
            <Text style={styles.monthStats}>{countLabel(monthWorkouts.length, 'тренировка', 'тренировки', 'тренировок')} · {monthDuration} в зале</Text>
          </>)}
        </View>}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Загрузка истории" /> : error ? <View style={styles.empty}>
          <Text style={styles.muted}>Не удалось загрузить историю.</Text>
          <Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)}><Text style={styles.accent}>Повторить</Text></Pressable>
        </View> : <View style={styles.empty}>
          <Text style={styles.name}>{searching ? 'Ничего не найдено' : workouts.length === 0 ? 'Пока нет тренировок' : selectedDay ? 'В этот день тренировок нет' : 'В этом месяце тренировок нет'}</Text>
          <Text style={styles.muted}>{searching ? 'Попробуй другое название тренировки или упражнения.' : workouts.length === 0 ? 'Завершённые тренировки появятся здесь.' : 'Выбери другой день или месяц в календаре.'}</Text>
        </View>}
        renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={styles.dateTitle}>{capitalize(section.date.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', ...(searching ? { year: 'numeric' } : {}) }))}</Text>}
        renderItem={({ item }) => <WorkoutCard workout={item} expanded={expanded === item.id} deleting={deleting}
          onToggle={() => setExpanded(expanded === item.id ? null : item.id)}
          onEdit={() => setEntry({ workout: item })} onDelete={() => confirmDelete(item)} />}
      />
    </GlassScrollContext.Provider>
    <Pressable accessibilityRole="button" disabled={loading || error} style={[styles.addButton, (loading || error) && styles.pressed]}
      onPress={() => setEntry({ date: (selectedDay ?? localDateKey(new Date())).split('-').reverse().join('.') })}>
      <Text style={styles.accent}>+ Записать прошедшую тренировку</Text>
    </Pressable>
    {entry && <PastWorkoutEditor entry={entry} onClose={() => setEntry(null)} onSaved={showSavedWorkout} />}
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  tabBackground: { backgroundColor: 'transparent' },
  list: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 },
  header: { paddingBottom: 16, marginBottom: 6, gap: 10, borderBottomWidth: 1, borderColor: theme.colors.border },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, color: theme.colors.text, fontSize: 28, fontWeight: '700' },
  calendarButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center' },
  calendarIcon: { width: 18, height: 17, borderWidth: 1.5, borderRadius: 3, borderColor: theme.colors.primary },
  calendarLine: { marginTop: 4, borderTopWidth: 1, borderColor: theme.colors.primary },
  search: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 14, borderRadius: 13, backgroundColor: theme.colors.surface },
  lens: { width: 14, height: 14, borderWidth: 1, borderColor: theme.colors.textSecondary, borderRadius: 7 },
  lensHandle: { position: 'absolute', width: 6, height: 1, bottom: -2, right: -4, backgroundColor: theme.colors.textSecondary, transform: [{ rotate: '45deg' }] },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, color: theme.colors.text, fontSize: 14 },
  clear: { minWidth: 32, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  monthStats: { marginTop: 5, color: theme.colors.textSecondary, fontSize: 12, lineHeight: 18 },
  results: { marginTop: 8, color: theme.colors.text, fontSize: 16, fontWeight: '600' },
  dateTitle: { color: theme.colors.text, fontSize: 15, fontWeight: '600', paddingTop: 15, paddingBottom: 12 },
  separator: { height: 10 },
  card: { padding: 18, gap: 10, overflow: 'hidden', borderRadius: 20, borderWidth: 1, borderColor: theme.colors.glassBorder },
  cardContent: { gap: 10 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flexShrink: 1, color: theme.colors.text, fontSize: 20, fontWeight: '600' },
  chevron: { marginLeft: 'auto', color: theme.colors.textSecondary, fontSize: 25, lineHeight: 28 },
  muted: { color: theme.colors.textSecondary, fontSize: 12, lineHeight: 18 },
  accent: { color: theme.colors.primary, fontSize: 14 },
  addButton: { marginHorizontal: 20, marginVertical: 10, minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 13 },
  preview: { borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 14, marginTop: 4, gap: 12 },
  exercise: { gap: 4 },
  exerciseName: { color: theme.colors.text, fontSize: 14, fontWeight: '500' },
  empty: { paddingTop: 15, gap: 10 },
  cardAction: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderTopWidth: 1, borderColor: theme.colors.border },
  deleteLabel: { color: theme.colors.error, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});
