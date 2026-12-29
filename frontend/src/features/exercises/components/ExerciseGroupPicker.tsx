import { useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseGroups, type ExerciseGroup } from '@/features/exercises/exerciseGroups';
import { useThemeStyles, type AppTheme } from '@/theme/theme';

type Props = {
  group: ExerciseGroup;
  onChange: (group: ExerciseGroup) => void;
};

export default function ExerciseGroupPicker({ group, onChange }: Props) {
  const styles = useThemeStyles(createStyles);
  const [open, setOpen] = useState(false);
  const label = exerciseGroups.find(({ id }) => id === group)?.label;

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Группа мышц. ${label}`} accessibilityState={{ expanded: open }}
      onPress={() => { Keyboard.dismiss(); setOpen(true); }} style={styles.trigger}>
      <View style={styles.triggerLabels}>
        <Text style={styles.muted}>Группа мышц</Text>
        <Text style={styles.label}>{label}</Text>
      </View>
      <Text importantForAccessibility="no" style={styles.chevron}>⌄</Text>
    </Pressable>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Группа мышц</Text>
          <Pressable accessibilityRole="button" style={styles.close} onPress={() => setOpen(false)}>
            <Text style={styles.muted}>Закрыть</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {exerciseGroups.map(({ id, label: option }) => (
            <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: id === group }} accessibilityLabel={option}
              style={[styles.row, id === group && styles.selected]} onPress={() => { onChange(id); setOpen(false); }}>
              <Text style={styles.label}>{option}</Text>
              {id === group && <Text importantForAccessibility="no" style={styles.check}>✓</Text>}
            </Pressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  trigger: { minHeight: 52, paddingVertical: 8, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, backgroundColor: theme.colors.surface },
  triggerLabels: { flex: 1, gap: 2 },
  muted: { color: theme.colors.textSecondary, fontSize: 14 },
  label: { flexShrink: 1, color: theme.colors.text, fontSize: 16, fontWeight: '600' },
  chevron: { color: theme.colors.textSecondary, fontSize: 23 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8 },
  title: { flex: 1, color: theme.colors.text, fontSize: 24, fontWeight: '600' },
  close: { minHeight: 44, justifyContent: 'center' },
  content: { paddingHorizontal: 24, paddingBottom: 24, gap: 8 },
  row: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, backgroundColor: theme.colors.surface },
  selected: { borderColor: theme.colors.primary },
  check: { color: theme.colors.primary, fontSize: 16, fontWeight: '700' },
});
