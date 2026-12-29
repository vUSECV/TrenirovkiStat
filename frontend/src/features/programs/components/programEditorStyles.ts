import { StyleSheet } from 'react-native';

import type { AppTheme } from '@/theme/theme';

export const createProgramEditorStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 24, gap: 16 },
  section: { gap: 10 },
  card: { padding: 16, gap: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: '600' },
  cardTitle: { color: theme.colors.text, fontSize: 18, fontWeight: '600', flexShrink: 1 },
  text: { color: theme.colors.text, fontSize: 15 },
  muted: { color: theme.colors.textSecondary, fontSize: 14, lineHeight: 22 },
  error: { color: theme.colors.error, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'space-between' },
  numberField: { flex: 1, minWidth: 0, gap: 8 },
  input: { minHeight: 48, padding: 12, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, color: theme.colors.text, fontSize: 16 },
  exerciseName: { flex: 1 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, padding: 12, maxWidth: '100%' },
  selectedChoice: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  smallButton: { paddingVertical: 12 },
  primary: { minHeight: 48, padding: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.colors.primary },
  primaryLabel: { color: theme.colors.onPrimary, fontSize: 15, fontWeight: '600' },
  secondary: { minHeight: 48, padding: 12, alignItems: 'center' },
  accent: { color: theme.colors.primary, fontSize: 15 },
  disabled: { opacity: 0.5 },
});
