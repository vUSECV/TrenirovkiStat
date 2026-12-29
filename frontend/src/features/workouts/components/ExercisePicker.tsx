import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { filterExercises, type Exercise } from '@/features/exercises/types';
import { getExercises } from '@/storage/exerciseRepository';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

type Props = {
  addedIds: number[];
  onChoose: (exercise: Exercise) => void;
  onClose: () => void;
  onOpenLibrary?: () => void;
  embedded?: boolean;
};

export default function ExercisePicker({ addedIds, onChoose, onClose, onOpenLibrary, embedded = false }: Props) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    void getExercises().then((items) => { if (active) setExercises(items); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);

  const content = <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        {embedded && <Pressable accessibilityRole="button" accessibilityLabel="Назад" style={styles.back} onPress={onClose}><Text style={styles.backText}>‹</Text></Pressable>}
        <Text accessibilityRole="header" style={styles.title}>{embedded ? 'Выбор упражнения' : 'Выбери упражнение'}</Text>
        {!embedded && <Pressable accessibilityRole="button" style={styles.button} onPress={onClose}><Text style={styles.accent}>Закрыть</Text></Pressable>}
      </View>
      {embedded && <Text style={styles.subtitle}>Добавь упражнение из своего списка.</Text>}
      {loading ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Загрузка упражнений" /> : error ? <View style={styles.content}>
        <Text style={styles.muted}>Не удалось загрузить упражнения.</Text>
        <Pressable accessibilityRole="button" style={styles.button} onPress={() => setRetry((value) => value + 1)}><Text style={styles.accent}>Повторить</Text></Pressable>
      </View> : <FlatList data={filterExercises(exercises, query)} keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, embedded && styles.embeddedContent]}
        ListHeaderComponent={<TextInput accessibilityLabel="Найти упражнение" placeholder="Найти упражнение"
          placeholderTextColor={theme.colors.textSecondary} style={styles.search} value={query} onChangeText={setQuery} autoCorrect={false} />}
        ListEmptyComponent={<View style={styles.empty}>
          <Text style={styles.muted}>{exercises.length > 0 ? 'Упражнения не найдены.' : 'В библиотеке пока нет упражнений.'}</Text>
          {exercises.length === 0 && onOpenLibrary && <Pressable accessibilityRole="button" style={styles.button} onPress={onOpenLibrary}><Text style={styles.accent}>К программам</Text></Pressable>}
        </View>}
        renderItem={({ item }) => {
          const added = addedIds.includes(item.id);
          return <Pressable accessibilityRole="button" accessibilityState={{ disabled: added }} disabled={added} style={styles.item} onPress={() => onChoose(item)}>
            <Text style={styles.name}>{item.name}</Text><Text style={added ? styles.muted : styles.accent}>{added ? 'Добавлено' : '+'}</Text>
          </Pressable>;
        }}
      />}
    </SafeAreaView>;
  return embedded ? content : <Modal visible animationType="slide" onRequestClose={onClose}>{content}</Modal>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10 },
  title: { flex: 1, color: theme.colors.text, fontSize: 22, fontWeight: '600' },
  subtitle: { paddingHorizontal: 20, color: theme.colors.textSecondary, fontSize: 14 },
  back: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted },
  backText: { color: theme.colors.text, fontSize: 25 },
  content: { padding: 20, gap: 12 },
  embeddedContent: { width: '100%', maxWidth: 600, alignSelf: 'center' },
  search: { minHeight: 46, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 12, color: theme.colors.text, fontSize: 16 },
  empty: { gap: 12 },
  button: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  name: { flex: 1, color: theme.colors.text, fontSize: 16 },
  accent: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  muted: { color: theme.colors.textSecondary, fontSize: 13, lineHeight: 20 },
});
