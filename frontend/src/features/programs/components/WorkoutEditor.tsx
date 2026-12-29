import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ExerciseOrderButtons from '@/features/exercises/components/ExerciseOrderButtons';
import type { Exercise } from '@/features/exercises/types';
import { sameWorkoutContent, workoutTemplateSchema, type WorkoutTemplateInput } from '@/features/programs/types';
import ExercisePicker from '@/features/workouts/components/ExercisePicker';
import { createProgramEditorStyles } from './programEditorStyles';
import { useTheme, useThemeStyles } from '@/theme/theme';

type NumberPath = `exercises.${number}.sets` | `exercises.${number}.repetitions`;
export type WorkoutEditScope = 'copy' | 'shared';

type Props = {
  exercises: Exercise[];
  initialWorkout?: WorkoutTemplateInput;
  chooseScope?: boolean;
  inLibrary?: boolean;
  onClose: () => void;
  onSave: (workout: WorkoutTemplateInput, scope: WorkoutEditScope) => void | Promise<void>;
};

export default function WorkoutEditor({ exercises, initialWorkout, chooseScope, inLibrary, onClose, onSave }: Props) {
  const theme = useTheme();
  const styles = useThemeStyles(createProgramEditorStyles);
  const form = useForm<WorkoutTemplateInput>({
    resolver: zodResolver(workoutTemplateSchema),
    defaultValues: {
      name: initialWorkout?.name ?? '',
      exercises: initialWorkout?.exercises.map((exercise) => ({ ...exercise })) ?? [],
    },
  });
  const { control, formState: { errors } } = form;
  const { fields, append, move, remove } = useFieldArray({ control, name: 'exercises' });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [scopeDraft, setScopeDraft] = useState<WorkoutTemplateInput | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  function close() {
    if (inFlight.current) return;
    if (pickerOpen) setPickerOpen(false);
    else if (scopeDraft) setScopeDraft(null);
    else onClose();
  }

  async function save(values: WorkoutTemplateInput, scope: WorkoutEditScope) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    form.clearErrors('root');
    try {
      await onSave(values, scope);
    } catch (error) {
      setScopeDraft(null);
      form.setError('root', { message: error instanceof Error ? error.message : 'Не удалось сохранить тренировку.' });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const submit = form.handleSubmit(async (values) => {
    if (chooseScope && initialWorkout && !sameWorkoutContent(values, initialWorkout)) setScopeDraft(values);
    else await save(values, 'copy');
  });

  function numberField(name: NumberPath, label: string) {
    return <Controller control={control} name={name} render={({ field, fieldState }) => (
      <View style={styles.numberField}>
        <Text style={styles.muted}>{label}</Text>
        <TextInput accessibilityLabel={label} style={styles.input} keyboardType="number-pad"
          value={field.value > 0 ? String(field.value) : ''} onChangeText={(value) => field.onChange(/^\d+$/.test(value) ? Number(value) : 0)}
          onBlur={field.onBlur} editable={!saving} maxLength={4} />
        {fieldState.error && <Text style={styles.error}>{fieldState.error.message}</Text>}
      </View>
    )} />;
  }

  return <Modal visible animationType="slide" onRequestClose={close}>
    {pickerOpen ? <ExercisePicker embedded addedIds={fields.map(({ exerciseId }) => exerciseId)} onClose={close}
      onChoose={({ id }) => { append({ exerciseId: id, sets: 3, repetitions: 10 }); setPickerOpen(false); }} />
      : <SafeAreaView style={styles.screen}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {scopeDraft ? <>
              <Text accessibilityRole="header" style={styles.title}>Где применить изменения?</Text>
              <View style={styles.card}>
                <Pressable accessibilityRole="button" disabled={saving} style={styles.primary} onPress={() => void save(scopeDraft, 'copy')}>
                  <Text style={styles.primaryLabel}>Только эта копия</Text>
                </Pressable>
                <Text style={styles.muted}>У тренировки в этой программе появится собственная версия.</Text>
                <Pressable accessibilityRole="button" disabled={saving} style={styles.primary} onPress={() => void save(scopeDraft, 'shared')}>
                  <Text style={styles.primaryLabel}>Во всех связанных программах</Text>
                </Pressable>
                <Text style={styles.muted}>Изменения попадут в библиотеку и все программы после сохранения программы.</Text>
              </View>
              <Pressable accessibilityRole="button" disabled={saving} style={styles.secondary} onPress={close}><Text style={styles.text}>Назад</Text></Pressable>
            </> : <>
              <Text accessibilityRole="header" style={styles.title}>{initialWorkout ? 'Редактировать тренировку' : 'Новая тренировка'}</Text>
              {inLibrary && initialWorkout && <Text style={styles.muted}>Изменения применятся во всех связанных программах.</Text>}
              <Controller control={control} name="name" render={({ field, fieldState }) => (
                <View style={styles.section}>
                  <Text style={styles.text}>Название тренировки</Text>
                  <TextInput accessibilityLabel="Название тренировки" style={styles.input} placeholder="Название тренировки"
                    placeholderTextColor={theme.colors.textSecondary} value={field.value} onChangeText={field.onChange}
                    onBlur={field.onBlur} editable={!saving} maxLength={120} />
                  {fieldState.error && <Text style={styles.error}>{fieldState.error.message}</Text>}
                </View>
              )} />
              {fields.map((field, index) => {
                const name = exercises.find(({ id }) => id === field.exerciseId)?.name ?? 'Упражнение недоступно';
                return <View key={field.id} style={styles.card}>
                  <View style={styles.row}>
                    <Text style={[styles.text, styles.exerciseName]}>{name}</Text>
                    <ExerciseOrderButtons name={name} index={index} count={fields.length} disabled={saving}
                      onMove={(direction) => move(index, index + direction)} />
                  </View>
                  <View style={styles.row}>
                    {numberField(`exercises.${index}.sets`, 'Подходы')}
                    {numberField(`exercises.${index}.repetitions`, 'Повторения')}
                  </View>
                  <Pressable accessibilityRole="button" disabled={saving} style={styles.smallButton} onPress={() => remove(index)}>
                    <Text style={styles.muted}>Убрать упражнение</Text>
                  </Pressable>
                </View>;
              })}
              {(errors.exercises?.root?.message || errors.exercises?.message) &&
                <Text style={styles.error}>{errors.exercises.root?.message ?? errors.exercises.message}</Text>}
              <Pressable accessibilityRole="button" disabled={saving} style={styles.secondary} onPress={() => setPickerOpen(true)}>
                <Text style={styles.accent}>+ Добавить упражнение</Text>
              </Pressable>
              {errors.root && <Text accessibilityRole="alert" style={styles.error}>{errors.root.message}</Text>}
              <Pressable accessibilityRole="button" disabled={saving} style={[styles.primary, saving && styles.disabled]} onPress={() => void submit()}>
                <Text style={styles.primaryLabel}>{saving ? 'Сохраняем…' : inLibrary ? 'Сохранить в библиотеку' : 'Применить изменения'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} style={styles.secondary} onPress={close}><Text style={styles.text}>Отмена</Text></Pressable>
            </>}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>}
  </Modal>;
}
