import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { backupDay, planHistoryTransfer, type CloudHistory, type HistoryBackupMode, type HistoryBackupWorkout } from '@/features/workouts/historyBackup';
import { BackupRequestError, connectHistoryBackup, fetchHistoryBackup, writeHistoryBackup, type BackupSession } from '@/features/workouts/historyBackupApi';
import { countLabel } from '@/features/workouts/historyCalendar';
import { readLocalHistoryBackup, restoreLocalHistory } from '@/storage/historyBackupRepository';
import { theme } from '@/theme/theme';

type Direction = 'upload' | 'download';
type Transfer = {
  direction: Direction;
  local: HistoryBackupWorkout[];
  remote: CloudHistory;
  plan: ReturnType<typeof planHistoryTransfer>;
};

const labels = { upload: 'Сохранить на ПК', download: 'Скачать с ПК' };

export default function HistoryBackupActions({ canUpload, onRestored }: { canUpload: boolean; onRestored: () => void }) {
  const [direction, setDirection] = useState<Direction | null>(null);
  const [connection, setConnection] = useState<BackupSession | null>(null);
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState<Transfer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const inFlight = useRef(false);

  function open(operation: Direction) {
    setPending(null);
    setError('');
    setResult('');
    setDirection(operation);
  }

  function close() {
    if (inFlight.current) return;
    setPassword('');
    setDirection(null);
  }

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (reason) {
      if (reason instanceof BackupRequestError && reason.status === 401) {
        setConnection(null);
        setPassword('');
      }
      setPending(null);
      setError(reason instanceof Error ? reason.message : 'Не удалось перенести историю.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function commit(session: BackupSession, transfer: Transfer, mode: HistoryBackupMode) {
    const { plan, remote, local } = transfer;
    const changing = mode === 'replace' ? [...plan.added, ...plan.replacements] : plan.added;
    if (changing.length === 0) {
      setPending(null);
      setResult('Новых записей для переноса нет.');
      return;
    }

    if (transfer.direction === 'upload') {
      const current = mode === 'replace'
        ? remote.workouts.filter((workout) => !plan.conflictingDays.has(backupDay(workout)))
        : remote.workouts;
      await writeHistoryBackup(session, { revision: remote.revision, workouts: [...current, ...changing] });
      setResult(`Сохранено на ПК: ${countLabel(changing.length, 'тренировка', 'тренировки', 'тренировок')}.`);
    } else {
      const count = await restoreLocalHistory(remote.workouts, local, mode);
      onRestored();
      setResult(`Загружено на телефон: ${countLabel(count, 'тренировка', 'тренировки', 'тренировок')}.`);
    }
    setPending(null);
  }

  function begin() {
    if (!direction) return;
    void run(async () => {
      const session = connection ?? await connectHistoryBackup(url, username, password);
      setConnection(session);
      setPassword('');
      const [local, remote] = await Promise.all([readLocalHistoryBackup(), fetchHistoryBackup(session)]);
      if (direction === 'download' && remote.workouts.length === 0) {
        setResult('На ПК пока нет сохранённой истории.');
        return;
      }
      const plan = direction === 'upload' ? planHistoryTransfer(remote.workouts, local) : planHistoryTransfer(local, remote.workouts);
      const transfer = { direction, local, remote, plan };
      if (plan.conflictingDays.size > 0) setPending(transfer);
      else await commit(session, transfer, 'new');
    });
  }

  return <>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={!canUpload} style={[styles.outline, !canUpload && styles.disabled]} onPress={() => open('upload')}>
        <Text style={styles.accent}>{labels.upload}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={styles.outline} onPress={() => open('download')}>
        <Text style={styles.accent}>{labels.download}</Text>
      </Pressable>
    </View>
    <Modal visible={direction !== null} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.screen}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.title}>{direction && labels[direction]}</Text>
            {pending ? <>
              <Text style={styles.text}>Разные записи за совпадающие даты</Text>
              <Text style={styles.muted}>{[...pending.plan.conflictingDays].sort().slice(0, 5).map((day) => day.split('-').reverse().join('.')).join(', ')}
                {pending.plan.conflictingDays.size > 5 ? ` и ещё ${pending.plan.conflictingDays.size - 5}` : ''}</Text>
              <Text style={styles.muted}>При замене за эти даты сохранятся записи {direction === 'upload' ? 'с телефона' : 'с ПК'}. Остальные даты сохранятся.</Text>
              <Pressable accessibilityRole="button" disabled={busy || !connection} style={styles.primary}
                onPress={() => { if (connection) void run(() => commit(connection, pending, 'new')); }}>
                <Text style={styles.primaryText}>Только новые даты</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy || !connection} style={styles.outline}
                onPress={() => { if (connection) void run(() => commit(connection, pending, 'replace')); }}>
                <Text style={styles.danger}>Заменить записи за совпадающие даты</Text>
              </Pressable>
            </> : result ? (
              <Text accessibilityRole="alert" style={styles.text}>{result}</Text>
            ) : <>
              {connection ? <>
                <Text style={styles.muted}>Вход выполнен как {username.trim()}.</Text>
                <Pressable accessibilityRole="button" disabled={busy} style={styles.secondary} onPress={() => { setConnection(null); setError(''); }}>
                  <Text style={styles.accent}>Изменить подключение</Text>
                </Pressable>
              </> : <>
                <TextInput accessibilityLabel="HTTPS-адрес сервера TrenStat" placeholder="HTTPS-адрес сервера TrenStat" placeholderTextColor={theme.colors.textSecondary}
                  style={styles.input} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" editable={!busy} />
                <TextInput accessibilityLabel="Логин" placeholder="Логин" placeholderTextColor={theme.colors.textSecondary}
                  style={styles.input} value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} editable={!busy} />
                <TextInput accessibilityLabel="Пароль" placeholder="Пароль" placeholderTextColor={theme.colors.textSecondary}
                  style={styles.input} value={password} onChangeText={setPassword} secureTextEntry editable={!busy} />
              </>}
              <Pressable accessibilityRole="button" disabled={busy || (!connection && (!url.trim() || !username.trim() || !password))}
                style={styles.primary} onPress={begin}>
                <Text style={styles.primaryText}>{connection ? 'Продолжить' : 'Войти и продолжить'}</Text>
              </Pressable>
            </>}
            {busy && <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Перенос истории" />}
            {!!error && <Text accessibilityRole="alert" style={styles.danger}>{error}</Text>}
            <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={styles.secondary}>
              <Text style={styles.text}>{result ? 'Закрыть' : 'Отмена'}</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  content: { padding: 24, gap: 14 },
  title: { color: theme.colors.text, fontSize: 25, fontWeight: '700' },
  text: { color: theme.colors.text, fontSize: 15 },
  muted: { color: theme.colors.textSecondary, fontSize: 14, lineHeight: 21 },
  accent: { color: theme.colors.primary, textAlign: 'center', fontSize: 14 },
  danger: { color: '#FFB4AB', fontSize: 14, lineHeight: 20 },
  disabled: { opacity: 0.5 },
  outline: { minHeight: 44, padding: 10, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, justifyContent: 'center' },
  input: { minHeight: 48, paddingHorizontal: 12, color: theme.colors.text, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12 },
  primary: { minHeight: 48, padding: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary, borderRadius: 12 },
  primaryText: { color: theme.colors.background, fontSize: 15, fontWeight: '600' },
  secondary: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
