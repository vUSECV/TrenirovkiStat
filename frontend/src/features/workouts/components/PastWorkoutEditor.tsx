import { zodResolver } from '@hookform/resolvers/zod';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Controller, FormProvider, useFieldArray, useForm, useFormContext } from 'react-hook-form';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ExerciseOrderButtons from '@/features/exercises/components/ExerciseOrderButtons';
import { completedWorkoutInput, getPastWorkoutSchema, type PastWorkoutInput } from '@/features/workouts/pastWorkout';
import type { CompletedWorkout } from '@/features/workouts/session';
import { addPastWorkout, updateCompletedWorkout } from '@/storage/workoutRepository';
import ExercisePicker from './ExercisePicker';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

type InputName = 'name' | 'date' | 'time' | 'duration' | `exercises.${number}.sets.${number}.${'weight' | 'reps'}`;

function digitsWithSeparators(value: string, lengths: number[], separator: string) {
  const digits = value.replace(/\D/g, '');
  let offset = 0;
  return lengths.map((length) => {
    const part = digits.slice(offset, offset + length);
    offset += length;
    return part;
  }).filter(Boolean).join(separator);
}

function Field({ name, label, placeholder, keyboardType, maxLength, format }: {
  name: InputName;
  label: string;
  placeholder?: string;
  keyboardType?: TextInputProps['keyboardType'];
  maxLength?: number;
  format?: (value: string) => string;
}) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const { control, formState: { isSubmitting } } = useFormContext<PastWorkoutInput>();
  return <Controller control={control} name={name} render={({ field, fieldState }) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={field.value}
        onChangeText={(value) => field.onChange(format ? format(value) : value)}
        onBlur={field.onBlur}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textSecondary}
        editable={!isSubmitting}
        keyboardType={keyboardType}
        maxLength={maxLength}
        style={styles.input}
      />
      {fieldState.error && <Text style={styles.error}>{fieldState.error.message}</Text>}
    </View>
  )} />;
}

function ExerciseFields({ index, count, name, onRemove, onMove }: {
  index: number;
  count: number;
  name: string;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  const styles = useThemeStyles(createStyles);
  const { control, formState: { errors, isSubmitting } } = useFormContext<PastWorkoutInput>();
  const { fields, append, remove } = useFieldArray({ control, name: `exercises.${index}.sets` });
  const setErrors = errors.exercises?.[index]?.sets;
  const message = setErrors?.root?.message ?? setErrors?.message;

  return <View style={styles.card}>
    <View style={styles.row}>
      <Text style={styles.exerciseName}>{name}</Text>
      <ExerciseOrderButtons name={name} index={index} count={count} disabled={isSubmitting} onMove={onMove} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Убрать ${name}`} disabled={isSubmitting} style={styles.link} onPress={onRemove}>
        <Text style={styles.muted}>Убрать</Text>
      </Pressable>
    </View>
    {fields.map((field, setIndex) => <View key={field.id} style={styles.set}>
      <View style={styles.row}>
        <Text style={styles.label}>Подход {setIndex + 1}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Убрать подход ${setIndex + 1}`} disabled={isSubmitting} style={styles.link} onPress={() => remove(setIndex)}>
          <Text style={styles.muted}>Убрать</Text>
        </Pressable>
      </View>
      <View style={styles.fieldsRow}>
        <Field name={`exercises.${index}.sets.${setIndex}.weight`} label="Вес, кг" placeholder="—" keyboardType="decimal-pad" maxLength={8} />
        <Field name={`exercises.${index}.sets.${setIndex}.reps`} label="Повторения" keyboardType="number-pad" maxLength={4} />
      </View>
    </View>)}
    {!!message && <Text style={styles.error}>{message}</Text>}
    <Pressable accessibilityRole="button" disabled={isSubmitting} style={styles.link} onPress={() => append({ weight: '', reps: '' })}>
      <Text style={styles.accent}>+ Добавить подход</Text>
    </Pressable>
  </View>;
}

export type PastWorkoutEntry = { date: string; workout?: never } | { workout: CompletedWorkout; date?: never };

export default function PastWorkoutEditor({ entry, onClose, onSaved }: {
  entry: PastWorkoutEntry;
  onClose: () => void;
  onSaved: (workout: CompletedWorkout) => void;
}) {
  const styles = useThemeStyles(createStyles);
  const router = useRouter();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [focused, setFocused] = useState(true);
  const saving = useRef(false);
  const workout = entry.workout;
  const form = useForm<PastWorkoutInput>({
    resolver: zodResolver(getPastWorkoutSchema(workout)),
    defaultValues: workout ? completedWorkoutInput(workout) : { name: '', date: entry.date, time: '', duration: '', exercises: [] },
  });
  const { fields, append, remove, move } = useFieldArray({ control: form.control, name: 'exercises' });
  const { errors, isSubmitting, isDirty } = form.formState;
  const exerciseError = errors.exercises?.root?.message ?? errors.exercises?.message;

  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));

  function close() {
    if (saving.current || isSubmitting) return;
    if (!isDirty) { onClose(); return; }
    Alert.alert('Закрыть без сохранения?', 'Несохранённые изменения будут потеряны.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Закрыть', style: 'destructive', onPress: onClose },
    ]);
  }

  const save = form.handleSubmit(async (values) => {
    if (saving.current) return;
    saving.current = true;
    try {
      onSaved(await (workout ? updateCompletedWorkout(workout, values) : addPastWorkout(values)));
    } catch {
      form.setError('root', { message: workout
        ? 'Не удалось сохранить изменения. Чтобы обновить запись, вернись в «Историю» через другую вкладку.'
        : 'Не удалось сохранить тренировку. Попробуй ещё раз.' });
    } finally {
      saving.current = false;
    }
  });

  if (!focused) return null;
  if (pickerOpen) return <ExercisePicker
    addedIds={fields.map((field) => field.exerciseId)}
    onChoose={(exercise) => {
      if (!form.getValues('exercises').some((item) => item.exerciseId === exercise.id)) {
        append({ exerciseId: exercise.id, name: exercise.name, videoUrl: exercise.videoUrl, sets: [{ weight: '', reps: '' }] });
      }
      setPickerOpen(false);
    }}
    onClose={() => setPickerOpen(false)}
    onOpenLibrary={() => { setPickerOpen(false); router.navigate('/(tabs)/programs'); }}
  />;

  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <FormProvider {...form}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text accessibilityRole="header" style={styles.title}>{workout ? 'Редактирование тренировки' : 'Прошедшая тренировка'}</Text>
            <Field name="name" label="Название" placeholder="Например, Верх тела A" maxLength={120} />
            <View style={styles.fieldsRow}>
              <Field name="date" label="Дата" placeholder="ДД.ММ.ГГГГ" keyboardType="number-pad" maxLength={10} format={(value) => digitsWithSeparators(value, [2, 2, 4], '.')} />
              <Field name="time" label="Время начала" placeholder="ЧЧ:ММ" keyboardType="number-pad" maxLength={5} format={(value) => digitsWithSeparators(value, [2, 2], ':')} />
            </View>
            <Field name="duration" label="Длительность, мин" keyboardType="number-pad" maxLength={4} />
            <Text style={styles.sectionTitle}>Выполненные упражнения</Text>
            {fields.map((field, index) => <ExerciseFields key={`${field.id}:${index}`} index={index} count={fields.length} name={field.name}
              onRemove={() => remove(index)} onMove={(direction) => move(index, index + direction)} />)}
            {!!exerciseError && <Text style={styles.error}>{exerciseError}</Text>}
            <Pressable accessibilityRole="button" disabled={isSubmitting} style={styles.outline} onPress={() => setPickerOpen(true)}>
              <Text style={styles.accent}>+ Добавить упражнение</Text>
            </Pressable>
            {errors.root && <Text style={styles.error}>{errors.root.message}</Text>}
            <Pressable accessibilityRole="button" disabled={isSubmitting} style={[styles.primary, isSubmitting && styles.disabled]} onPress={() => void save()}>
              <Text style={styles.primaryLabel}>{isSubmitting ? 'Сохраняем…' : workout ? 'Сохранить изменения' : 'Сохранить в историю'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={isSubmitting} style={styles.link} onPress={close}><Text style={styles.label}>Отмена</Text></Pressable>
          </ScrollView>
        </FormProvider>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 20, gap: 16 },
  title: { color: theme.colors.text, fontSize: 27, fontWeight: '700' },
  sectionTitle: { color: theme.colors.text, fontSize: 18, fontWeight: '600' },
  label: { color: theme.colors.text, fontSize: 14 },
  muted: { color: theme.colors.textSecondary, fontSize: 13 },
  field: { flex: 1, minWidth: 0, gap: 6 },
  input: { minHeight: 46, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.text, fontSize: 16 },
  fieldsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  card: { padding: 14, gap: 12, backgroundColor: theme.colors.surface, borderRadius: 16 },
  exerciseName: { flex: 1, color: theme.colors.text, fontSize: 16, fontWeight: '600' },
  set: { borderTopWidth: 1, borderColor: theme.colors.border, gap: 4, paddingTop: 5 },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5 },
  accent: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  outline: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border },
  primary: { minHeight: 48, padding: 12, justifyContent: 'center', alignItems: 'center', borderRadius: 14, backgroundColor: theme.colors.primary },
  primaryLabel: { color: theme.colors.onPrimary, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.5 },
  error: { color: theme.colors.error, fontSize: 13, lineHeight: 18 },
});
