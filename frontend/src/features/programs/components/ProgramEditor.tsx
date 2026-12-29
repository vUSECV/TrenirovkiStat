import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { Alert, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Exercise } from '@/features/exercises/types';
import { programSchema, sameWorkoutContent, weekdays, weekdayLabels, type Program, type ProgramInput, type WorkoutTemplate, type WorkoutTemplateEdit, type WorkoutTemplateInput } from '@/features/programs/types';
import { addProgram, updateProgram } from '@/storage/programRepository';
import { addWorkoutTemplate } from '@/storage/workoutTemplateRepository';
import { createProgramEditorStyles } from './programEditorStyles';
import WorkoutEditor, { type WorkoutEditScope } from './WorkoutEditor';
import { useTheme, useThemeStyles } from '@/theme/theme';

type Props = {
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  initialProgram?: Program;
  onWorkoutCreated: (workout: WorkoutTemplate) => void;
  onSaved: (program: Program) => void;
  onClose: () => void;
};

export default function ProgramEditor({ exercises, templates, initialProgram, onWorkoutCreated, onSaved, onClose }: Props) {
  const theme = useTheme();
  const styles = useThemeStyles(createProgramEditorStyles);
  const form = useForm<ProgramInput>({
    resolver: zodResolver(programSchema),
    defaultValues: {
      name: initialProgram?.name ?? '',
      workouts: initialProgram?.workouts.map((workout) => ({
        ...workout, weekday: workout.weekday ?? null, exercises: workout.exercises.map((exercise) => ({ ...exercise })),
      })) ?? [],
    },
  });
  const { fields, append, remove, replace, update } = useFieldArray({ control: form.control, name: 'workouts' });
  const [choosing, setChoosing] = useState(false);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [sharedEdits, setSharedEdits] = useState<WorkoutTemplateEdit[]>([]);
  const saving = useRef(false);
  const { isSubmitting, isDirty, errors } = form.formState;
  const activeSharedEdits = sharedEdits.filter((edit) => fields.some((workout) => workout.workoutTemplateId === edit.original.id));
  const editedWorkout = typeof editing === 'number' ? form.getValues(`workouts.${editing}`) : undefined;

  function close() {
    if (saving.current || isSubmitting) return;
    if (!isDirty && activeSharedEdits.length === 0) { onClose(); return; }
    Alert.alert('Закрыть без сохранения?', 'Введённые изменения программы ещё не сохранены.', [
      { text: 'Продолжить', style: 'cancel' }, { text: 'Закрыть', style: 'destructive', onPress: onClose },
    ]);
  }

  function addToProgram(template: WorkoutTemplate) {
    const { id, ...workout } = template;
    const pending = activeSharedEdits.find((edit) => edit.original.id === id);
    append({ ...(pending?.values ?? workout), workoutTemplateId: id, weekday: null });
    setChoosing(false);
    setEditing(null);
  }

  function forgetSharedEdit(workoutIndex: number) {
    const templateId = fields[workoutIndex]?.workoutTemplateId;
    if (templateId === undefined || fields.some((workout, index) => index !== workoutIndex && workout.workoutTemplateId === templateId)) return;
    setSharedEdits((items) => items.filter((edit) => edit.original.id !== templateId));
  }

  async function saveWorkout(values: WorkoutTemplateInput, scope: WorkoutEditScope) {
    if (editing === 'new') {
      const workout = await addWorkoutTemplate(values);
      onWorkoutCreated(workout);
      addToProgram(workout);
      return;
    }
    if (editing === null || !editedWorkout) return;
    const { workoutTemplateId, weekday, name, exercises: plan } = editedWorkout;
    if (sameWorkoutContent(values, editedWorkout)) {
      setEditing(null);
      return;
    }
    if (scope === 'shared' && workoutTemplateId !== undefined) {
      setSharedEdits((items) => {
        const original = items.find((edit) => edit.original.id === workoutTemplateId)?.original
          ?? { id: workoutTemplateId, name, exercises: plan };
        const otherEdits = items.filter((edit) => edit.original.id !== workoutTemplateId);
        return sameWorkoutContent(values, original) ? otherEdits : [...otherEdits, { original, values }];
      });
      replace(form.getValues('workouts').map((workout) =>
        workout.workoutTemplateId === workoutTemplateId ? { ...workout, ...values } : workout,
      ));
    } else {
      forgetSharedEdit(editing);
      update(editing, { ...values, weekday });
    }
    setEditing(null);
  }

  const save = form.handleSubmit(async (values) => {
    if (saving.current) return;
    saving.current = true;
    form.clearErrors('root');
    try {
      const program = initialProgram
        ? await updateProgram(initialProgram.id, values, activeSharedEdits)
        : await addProgram(values, activeSharedEdits);
      onSaved(program);
    } catch (error) {
      form.setError('root', { message: error instanceof Error ? error.message : 'Не удалось сохранить программу.' });
    } finally {
      saving.current = false;
    }
  });

  return <>
    <Modal visible={!choosing && editing === null} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.screen}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text accessibilityRole="header" style={styles.title}>{initialProgram ? 'Редактировать программу' : 'Новая программа'}</Text>
            <Controller control={form.control} name="name" render={({ field, fieldState }) => (
              <View style={styles.section}>
                <Text style={styles.text}>Название программы</Text>
                <TextInput accessibilityLabel="Название программы" style={styles.input} placeholder="Название программы"
                  placeholderTextColor={theme.colors.textSecondary} value={field.value} onChangeText={field.onChange}
                  onBlur={field.onBlur} editable={!isSubmitting} maxLength={120} />
                {fieldState.error && <Text style={styles.error}>{fieldState.error.message}</Text>}
              </View>
            )} />
            <Text accessibilityRole="header" style={styles.cardTitle}>Тренировки в программе</Text>
            {fields.map((workout, index) => <View key={workout.id} style={styles.card}>
              <Text style={styles.cardTitle}>{workout.name}</Text>
              <Text style={styles.muted}>Упражнений: {workout.exercises.length}{workout.workoutTemplateId === undefined ? ' · Локальная копия' : ''}</Text>
              <Controller control={form.control} name={`workouts.${index}.weekday`} render={({ field }) => (
                <View style={styles.section}>
                  <Text style={styles.text}>День недели</Text>
                  <View accessibilityRole="radiogroup" style={styles.choices}>
                    {weekdays.map((day) => <Pressable key={day} accessibilityRole="radio" accessibilityState={{ checked: field.value === day }}
                      disabled={isSubmitting} style={[styles.choice, field.value === day && styles.selectedChoice]} onPress={() => field.onChange(day)}>
                      <Text style={field.value === day ? styles.primaryLabel : styles.text}>{weekdayLabels[day]}</Text>
                    </Pressable>)}
                    <Pressable accessibilityRole="radio" accessibilityState={{ checked: !field.value }} disabled={isSubmitting}
                      style={[styles.choice, !field.value && styles.selectedChoice]} onPress={() => field.onChange(null)}>
                      <Text style={!field.value ? styles.primaryLabel : styles.text}>Не назначен</Text>
                    </Pressable>
                  </View>
                </View>
              )} />
              <View style={[styles.row, styles.choices]}>
                <Pressable accessibilityRole="button" disabled={isSubmitting} style={styles.smallButton}
                  onPress={() => { Keyboard.dismiss(); setEditing(index); }}><Text style={styles.accent}>Редактировать тренировку</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Убрать ${workout.name} из программы`}
                  disabled={isSubmitting} style={styles.smallButton} onPress={() => { forgetSharedEdit(index); remove(index); }}><Text style={styles.muted}>Убрать</Text></Pressable>
              </View>
            </View>)}
            {(errors.workouts?.root?.message || errors.workouts?.message) &&
              <Text style={styles.error}>{errors.workouts.root?.message ?? errors.workouts.message}</Text>}
            <Pressable accessibilityRole="button" disabled={isSubmitting} style={styles.secondary}
              onPress={() => { Keyboard.dismiss(); setChoosing(true); }}><Text style={styles.accent}>+ Добавить тренировку</Text></Pressable>
            {activeSharedEdits.length > 0 && <Text style={styles.muted}>Общие правки тренировок будут применены при сохранении программы.</Text>}
            {errors.root && <Text accessibilityRole="alert" style={styles.error}>{errors.root.message}</Text>}
            <Pressable accessibilityRole="button" disabled={isSubmitting} style={[styles.primary, isSubmitting && styles.disabled]} onPress={() => void save()}>
              <Text style={styles.primaryLabel}>{isSubmitting ? 'Сохраняем…' : 'Сохранить программу'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={isSubmitting} style={styles.secondary} onPress={close}><Text style={styles.text}>Отмена</Text></Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
    <Modal visible={choosing} animationType="slide" onRequestClose={() => setChoosing(false)}>
      <SafeAreaView style={styles.screen}>
        <FlatList data={templates} keyExtractor={({ id }) => String(id)} contentContainerStyle={styles.content}
          ListHeaderComponent={<View style={styles.section}>
            <Text accessibilityRole="header" style={styles.title}>Выбрать тренировку</Text>
            <Pressable accessibilityRole="button" style={styles.primary} onPress={() => { setChoosing(false); setEditing('new'); }}>
              <Text style={styles.primaryLabel}>+ Создать тренировку</Text>
            </Pressable>
          </View>}
          ListEmptyComponent={<Text style={styles.muted}>В библиотеке пока нет тренировок.</Text>}
          renderItem={({ item }) => {
            const workout = activeSharedEdits.find((edit) => edit.original.id === item.id)?.values ?? item;
            return <Pressable accessibilityRole="button" style={styles.card} onPress={() => addToProgram(item)}>
              <Text style={styles.cardTitle}>{workout.name}</Text>
              <Text style={styles.muted}>Упражнений: {workout.exercises.length}</Text>
            </Pressable>;
          }}
          ListFooterComponent={<Pressable accessibilityRole="button" style={styles.secondary} onPress={() => setChoosing(false)}>
            <Text style={styles.text}>Назад к программе</Text>
          </Pressable>}
        />
      </SafeAreaView>
    </Modal>
    {editing !== null && <WorkoutEditor
      exercises={exercises} initialWorkout={editedWorkout} chooseScope={editedWorkout?.workoutTemplateId !== undefined}
      inLibrary={editing === 'new'} onClose={() => { setEditing(null); if (editing === 'new') setChoosing(true); }} onSave={saveWorkout}
    />}
  </>;
}
