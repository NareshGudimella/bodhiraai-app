import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '../../theme';
import { useT } from '../../i18n';
import { passwordRules } from '../../utils/inputLimits';

/** Live length check for a new password (not used on sign-in). Hidden until something is typed. */
export const PasswordChecklist: React.FC<{ value: string }> = ({ value }) => {
  const { t } = useT('common');
  if (!value) return null;
  // 2026-12-22: simple passwords, so only the length is shown.
  const label: Record<string, string> = { len: t('6 to 128 characters') };
  return (
    <View style={styles.box} accessibilityLabel={t('Password requirements')}>
      {passwordRules(value).map(r => (
        <Text key={r.key} style={[styles.row, r.ok && styles.ok]}>
          {r.ok ? '✓' : '○'} {label[r.key]}
        </Text>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { marginBottom: 12, gap: 2 },
  row: { fontSize: 11.5, color: Colors.text3 },
  ok: { color: Colors.success, fontWeight: '600' },
});
