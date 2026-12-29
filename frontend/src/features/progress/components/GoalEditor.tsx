import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { goalSchema, type Goal, type GoalPeriod } from '@/features/progress/goals';
import ExercisePicker from '@/features/workouts/components/ExercisePicker';
import { addGoal, updateGoal } from '@/storage/goalRepository';
import GoalPeriodPicker from './GoalPeriodPicker';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

type TargetDraft = { exerciseId: number; name: string; weight: string; reps: string };
type Props = {
  initialPeriod: GoalPeriod;
  initialGoal?: Goal;
  exerciseNames: ReadonlyMap<number, string>;
  onClose: () => void;
  onSave: (goal: Goal) => void;
};

export default function GoalEditor({ initialPeriod, initialGoal, exerciseNames, onClose, onSave }: Props) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const [period, setPeriod] = useState(initialGoal?.period ?? initialPeriod);
  const [targets, setTargets] = useState<TargetDraft[]>(() =>
    initialGoal?.exercises.map(({ exerciseId, name, weight, reps }) => ({
      exerciseId,
      name: exerciseNames.get(exerciseId) ?? name,
      weight: weight.toLocaleString('ru-RU', { useGrouping: false, maximumFractionDigits: 3 }),
      reps: String(reps),
    })) ?? [],
  );
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);

  function updateTarget(exerciseId: number, key: 'weight' | 'reps', value: string) {
    setTargets((items) => items.map((item) => item.exerciseId === exerciseId ? { ...item, [key]: value } : item));
    setError('');
  }

  function close() {
    if (inFlight.current) return;
    if (picker) setPicker(false);
    else onClose();
  }

  async function save() {
    if (inFlight.current) return;
    if (targets.length === 0) {
      setError('Добавь хотя бы одно упражнение.');
      return;
    }
    const result = goalSchema.safeParse({ period, exercises: targets.map((target) => ({
      ...target,
      weight: /^\d+(?:[.,]\d{1,3})?$/.test(target.weight.trim()) ? Number(target.weight.replace(',', '.')) : NaN,
      reps: /^\d+$/.test(target.reps.trim()) ? Number(target.reps) : NaN,
    })) });
    if (!result.success) {
      setError('Укажи вес от 0 кг и число повторений от 1 до 1000 для каждого упражнения. В весе можно указать до трёх знаков после запятой.');
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      const saved = initialGoal ? await updateGoal(initialGoal.id, result.data) : await addGoal(result.data);
      onSave(saved);
    } catch {
      inFlight.current = false;
      setSaving(false);
      setError('Не удалось сохранить цель. Попробуй ещё раз.');
    }
  }

  return <Modal visible animationType="slide" onRequestClose={close}>
    {picker ? <ExercisePicker embedded addedIds={targets.map((target) => target.exerciseId)} onClose={close} onChoose={(exercise) => {
      setTargets((items) => items.some((item) => item.exerciseId === exercise.id) ? items : [...items, {
        exerciseId: exercise.id, name: exercise.name, weight: '', reps: '',
      }]);
      setError('');
      setPicker(false);
    }} /> : <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.layout} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <Pressable accessibilityRole="button" accessibilityLabel="Назад" disabled={saving} onPress={close} style={styles.iconButton}>
              <Text style={styles.back}>‹</Text>
            </Pressable>
            <Text accessibilityRole="header" style={styles.title}>{initialGoal ? 'Редактирование цели' : 'Новая цель'}</Text>
          </View>
          <Text style={styles.muted}>Задай результат для каждого упражнения.</Text>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Период</Text>
          <GoalPeriodPicker period={period} onChange={(value) => { if (!inFlight.current) setPeriod(value); }} />
          <Text accessibilityRole="header" style={styles.sectionTitle}>Упражнения</Text>
          {targets.map((target) => <View key={target.exerciseId} style={styles.card}>
            <View style={styles.heading}>
              <Text style={styles.exercise}>{target.name}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Убрать ${target.name}`} disabled={saving} style={styles.remove}
                onPress={() => { setTargets((items) => items.filter((item) => item.exerciseId !== target.exerciseId)); setError(''); }}>
                <Text style={styles.removeText}>×</Text>
              </Pressable>
            </View>
            <View style={styles.fields}>
              <View style={styles.field}>
                <Text style={styles.muted}>Вес, кг</Text>
                <TextInput accessibilityLabel={`Вес в килограммах, ${target.name}`} value={target.weight} onChangeText={(value) => updateTarget(target.exerciseId, 'weight', value)}
                  keyboardType="decimal-pad" editable={!saving} placeholder="0" placeholderTextColor={theme.colors.textSecondary} style={styles.input} />
              </View>
              <View style={styles.field}>
                <Text style={styles.muted}>Повторения</Text>
                <TextInput accessibilityLabel={`Повторения, ${target.name}`} value={target.reps} onChangeText={(value) => updateTarget(target.exerciseId, 'reps', value)}
                  keyboardType="number-pad" editable={!saving} placeholder="8" placeholderTextColor={theme.colors.textSecondary} style={styles.input} />
              </View>
            </View>
          </View>)}
          <Pressable accessibilityRole="button" style={styles.add} disabled={saving} onPress={() => setPicker(true)}>
            <Text style={styles.accent}>＋ Добавить упражнение</Text>
          </Pressable>
        </ScrollView>
        <View style={styles.footer}>
          {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ busy: saving, disabled: saving }} disabled={saving} style={styles.save} onPress={() => void save()}>
            {saving ? <ActivityIndicator color={theme.colors.background} /> : <Text style={styles.saveText}>Сохранить цель</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>}
  </Modal>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  layout: { flex: 1 },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: 20, gap: 14 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted },
  back: { color: theme.colors.text, fontSize: 25 },
  title: { flex: 1, color: theme.colors.text, fontSize: 28, fontWeight: '700' },
  muted: { color: theme.colors.textSecondary, fontSize: 13, lineHeight: 19 },
  sectionTitle: { marginTop: 5, color: theme.colors.text, fontSize: 18, fontWeight: '700' },
  card: { gap: 5, paddingHorizontal: 14, paddingBottom: 14, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 16, backgroundColor: theme.colors.surface },
  exercise: { flex: 1, color: theme.colors.text, fontSize: 16, fontWeight: '700' },
  remove: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: theme.colors.textSecondary, fontSize: 22 },
  fields: { flexDirection: 'row', gap: 12 },
  field: { flex: 1, gap: 5 },
  input: { minHeight: 44, paddingHorizontal: 12, color: theme.colors.text, fontSize: 16, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, backgroundColor: theme.colors.surfaceMuted },
  add: { minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 10, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 13, backgroundColor: theme.colors.surfaceMuted },
  accent: { color: theme.colors.primary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  footer: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted },
  save: { minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 10, borderRadius: 13, backgroundColor: theme.colors.primary },
  saveText: { color: theme.colors.onPrimary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
