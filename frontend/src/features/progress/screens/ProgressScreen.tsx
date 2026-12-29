import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { filterExercises, type Exercise } from '@/features/exercises/types';
import GoalsSection from '@/features/progress/components/GoalsSection';
import ProgressSegments from '@/features/progress/components/ProgressSegments';
import WeightChart from '@/features/progress/components/WeightChart';
import { getProgress, weightLabel } from '@/features/progress/statistics';
import { countLabel } from '@/features/workouts/historyCalendar';
import type { CompletedWorkout } from '@/features/workouts/session';
import { getExercises } from '@/storage/exerciseRepository';
import { getWorkoutHistory } from '@/storage/workoutRepository';
import { GlassFill, GlassScrollView } from '@/theme/Appearance';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

function monthStart(date: Date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

const sections = [{ value: 'statistics', label: 'Статистика' }, { value: 'goals', label: 'Цели' }] as const;

export default function ProgressScreen() {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const [section, setSection] = useState<'statistics' | 'goals'>('statistics');
  const [history, setHistory] = useState<CompletedWorkout[]>([]);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [exerciseId, setExerciseId] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [exerciseQuery, setExerciseQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const initialized = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError(false);
    void Promise.all([getWorkoutHistory(), getExercises()]).then(([workouts, exercises]) => {
      if (!active) return;
      setHistory(workouts);
      setLibrary(exercises);
      if (!initialized.current && workouts[0]) {
        setMonth(monthStart(new Date(workouts[0].startedAt)));
        initialized.current = true;
      }
    }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]));

  const options = useMemo(() => {
    const names = new Map<number, string>();
    for (const workout of history) {
      for (const exercise of workout.exercises) {
        if (!names.has(exercise.exerciseId)) names.set(exercise.exerciseId, exercise.name);
      }
    }
    for (const exercise of library) names.set(exercise.id, exercise.name);
    return [...names].map(([id, name]) => ({ id, name }));
  }, [history, library]);
  const exerciseNames = useMemo(() => new Map(library.map(({ id, name }) => [id, name])), [library]);

  const selected = options.find((option) => option.id === exerciseId) ?? options[0];
  const { points, bestWeight, previousWeight, record, monthCount, previousCount } = useMemo(
    () => getProgress(history, selected?.id, month), [history, selected?.id, month],
  );
  const delta = bestWeight === null || previousWeight === null ? null : bestWeight - previousWeight;
  const countDelta = monthCount - previousCount;
  const monthTitle = month.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');

  return <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, styles.tabBackground]}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>Прогресс</Text>
      <ProgressSegments options={sections} value={section} onChange={setSection} />
    </View>
    {section === 'goals' ? <GoalsSection history={history} exerciseNames={exerciseNames} historyLoading={loading} historyError={error}
      onRetryHistory={() => setRetry((value) => value + 1)} /> : <GlassScrollView contentContainerStyle={[styles.content, styles.statistics]}>
      {loading ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Загрузка прогресса" /> : error ? <View style={styles.card}><GlassFill kind="panel" />
        <Text style={styles.muted}>Не удалось загрузить прогресс.</Text>
        <Pressable accessibilityRole="button" style={styles.monthButton} onPress={() => setRetry((value) => value + 1)}><Text style={styles.accent}>Повторить</Text></Pressable>
      </View> : <>
        {selected ? <Pressable accessibilityRole="button" accessibilityLabel={`Выбрать упражнение. ${selected.name}`} style={styles.selector}
          onPress={() => { setExerciseQuery(''); setPickerOpen(true); }}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M8 12h8M8 7H5v10h3zM19 7h-3v10h3zM5 9H2v6h3m14-6h3v6h-3" stroke={theme.colors.primary} fill="none" strokeWidth={1.5} strokeLinejoin="round" /></Svg>
          <Text style={styles.selectorName}>{selected.name}</Text><Text style={styles.chevron}>⌄</Text>
        </Pressable> : <View style={styles.card}><GlassFill kind="panel" /><Text style={styles.muted}>Добавь упражнения и запиши тренировку, чтобы увидеть прогресс.</Text></View>}

        <View style={styles.card}><GlassFill kind="panel" />
          <Text style={styles.muted}>Лучший рабочий вес</Text>
          <View style={styles.row}>
            <Text style={styles.weight}>{bestWeight === null ? '—' : `${weightLabel(bestWeight)} кг`}</Text>
            {delta !== null && <Text style={styles.delta}>{delta === 0 ? 'Как в прошлом месяце' : `${delta > 0 ? '+' : '−'}${weightLabel(Math.abs(delta))} кг к прошлому месяцу`}</Text>}
          </View>
          <View style={styles.monthRow}>
            <Text style={styles.monthTitle}>{monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Предыдущий месяц" style={styles.monthButton} onPress={() => setMonth((date) => monthStart(date, -1))}><Text style={styles.chevron}>‹</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Следующий месяц" style={styles.monthButton} onPress={() => setMonth((date) => monthStart(date, 1))}><Text style={styles.chevron}>›</Text></Pressable>
          </View>
          {points.length > 0 ? <WeightChart key={`${selected?.id}-${month.getTime()}`} points={points} /> : <View style={styles.emptyChart}><Text style={styles.muted}>За этот месяц нет подходов с записанным весом.</Text></View>}
        </View>

        <Text accessibilityRole="header" style={styles.sectionTitle}>Личные рекорды</Text>
        <View style={styles.record}><GlassFill kind="panel" />
          <View style={styles.recordIcon}><Svg width={21} height={21} viewBox="0 0 24 24"><Path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v2a3 3 0 0 0 4 3m8-5h4v2a3 3 0 0 1-4 3m-4 3v5m-4 1h8" stroke={theme.colors.primary} fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" /></Svg></View>
          <View style={styles.recordBody}>
            <Text style={styles.recordTitle}>Лучший подход</Text>
            <Text style={styles.muted}>{record && selected ? `${selected.name} · ${record.date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Запиши первый подход'}</Text>
          </View>
          {record && <Text style={styles.recordValue}>{record.weight > 0 ? `${weightLabel(record.weight)} кг × ${record.reps}` : `${record.reps} повт.`}</Text>}
        </View>

        <View style={styles.monthSummary}>
          <View style={styles.row}><Text style={[styles.muted, styles.summaryLabel]}>Тренировок с упражнением за месяц</Text><Text style={styles.total}>{monthCount}</Text></View>
          <Text style={styles.muted}>{countDelta === 0 ? 'Столько же, сколько в прошлом месяце' : `На ${countLabel(Math.abs(countDelta), 'тренировку', 'тренировки', 'тренировок')} ${countDelta > 0 ? 'больше' : 'меньше'}, чем в прошлом месяце`}</Text>
        </View>
      </>}
    </GlassScrollView>}
    {pickerOpen && <Modal visible animationType="slide" onRequestClose={() => setPickerOpen(false)}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.pickerHeader}><Text accessibilityRole="header" style={styles.sectionTitle}>Выбери упражнение</Text><Pressable accessibilityRole="button" style={styles.monthButton} onPress={() => setPickerOpen(false)}><Text style={styles.accent}>Закрыть</Text></Pressable></View>
        <View style={styles.searchRow}>
          <TextInput accessibilityLabel="Найти упражнение" placeholder="Найти упражнение"
            placeholderTextColor={theme.colors.textSecondary} style={styles.searchInput}
            value={exerciseQuery} onChangeText={setExerciseQuery} autoCorrect={false} />
        </View>
        <FlatList data={filterExercises(options, exerciseQuery)} keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.muted}>Упражнения не найдены.</Text>}
          renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: selected?.id === item.id }} style={styles.selector} onPress={() => { setExerciseId(item.id); setPickerOpen(false); }}>
            <Text style={styles.selectorName}>{item.name}</Text>{selected?.id === item.id && <Text style={styles.accent}>✓</Text>}
          </Pressable>}
        />
      </SafeAreaView>
    </Modal>}
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  tabBackground: { backgroundColor: 'transparent' },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: 20, gap: 15 },
  header: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingTop: 20, paddingHorizontal: 20, gap: 12 },
  statistics: { paddingTop: 14 },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: '700' },
  selector: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 13, backgroundColor: theme.colors.surface },
  selectorName: { flex: 1, color: theme.colors.text, fontSize: 15, fontWeight: '600' },
  chevron: { color: theme.colors.textSecondary, fontSize: 26, lineHeight: 28 },
  card: { gap: 8, padding: 18, borderWidth: 1, borderColor: theme.colors.glassBorder, borderRadius: 22, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  muted: { color: theme.colors.textSecondary, fontSize: 13, lineHeight: 19 },
  weight: { flexShrink: 1, color: theme.colors.text, fontSize: 34, fontWeight: '700' },
  delta: { maxWidth: '48%', color: theme.colors.primary, fontSize: 11, textAlign: 'right', lineHeight: 16 },
  monthRow: { flexDirection: 'row', alignItems: 'center' },
  monthTitle: { flex: 1, color: theme.colors.textSecondary, fontSize: 12 },
  monthButton: { minWidth: 40, minHeight: 40, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  emptyChart: { minHeight: 92, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderColor: theme.colors.border },
  sectionTitle: { color: theme.colors.text, fontSize: 18, fontWeight: '600' },
  record: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 15, overflow: 'hidden' },
  recordIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.accentSurface },
  recordBody: { flex: 1, gap: 4 },
  recordTitle: { color: theme.colors.text, fontSize: 14, fontWeight: '600' },
  recordValue: { maxWidth: '38%', color: theme.colors.primary, fontSize: 15, fontWeight: '700', textAlign: 'right' },
  monthSummary: { paddingTop: 14, gap: 8, borderTopWidth: 1, borderColor: theme.colors.border },
  summaryLabel: { flexShrink: 1 },
  total: { color: theme.colors.text, fontSize: 23, fontWeight: '700' },
  accent: { color: theme.colors.primary, fontSize: 14 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingVertical: 10 },
  searchRow: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20 },
  searchInput: { minHeight: 46, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 12, color: theme.colors.text, fontSize: 16 },
});
