import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../theme';
import { Button } from '../../components/common/Button';
import { PasswordField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AuthApi, ApiError } from '../../api';
import { useT } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { checkNewPassword } from '../../utils/inputLimits';
import { PasswordChecklist } from '../../components/common/PasswordChecklist';

/**
 * `POST /me/password`: current password, then a new one (6+ with upper, lower, digit and symbol; different; confirmed).
 * not in legacy (2026-12-05): `forced` is the gate AppNavigator shows while staff's temporary password is set
 * (`must_change_password`): no back button, a sign-out link, and the app opens once the account reloads.
 */
export const ChangePasswordScreen: React.FC<{ navigation?: any; forced?: boolean }> = ({ navigation, forced }) => {
  const { t } = useT('student');
  const { refresh, logout } = useAuth();
  const action = useAsyncAction();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});

  const api = action.errorObject instanceof ApiError ? action.errorObject : null;
  const err = (f: string) => local[f] ?? api?.fieldError(f);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!current) e.current_password = t('Enter your current password.');
    const pwErr = checkNewPassword(next);
    if (pwErr) e.password = pwErr;
    else if (next === current) e.password = t('The new password must be different from the current one.');
    if (confirm !== next) e.password_confirmation = t('The passwords do not match.');
    setLocal(e);
    if (Object.keys(e).length) return;
    const done = await action.run(async () => {
      await AuthApi.changePassword({ current_password: current, password: next, password_confirmation: confirm });
      return true;
    });
    if (done && forced) await refresh();
    else if (done) Alert.alert(t('Password changed'), t('Your password has been updated.'), [{ text: t('OK'), onPress: () => navigation.goBack() }]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />
      <View style={styles.topbar}>
        {forced ? (
          <View style={styles.spacer} />
        ) : (
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backIcon}>‹</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.topTitle}>{t('Change password')}</Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        {forced && <Text style={styles.note}>{t('Your school gave you a temporary password. Choose your own to continue.')}</Text>}
        <FormBanner message={api?.kind === 'validation' ? null : action.error} />
        <PasswordField label={t('CURRENT PASSWORD')} value={current} onChangeText={setCurrent} placeholder="••••••••••" error={err('current_password')} />
        <PasswordField label={t('NEW PASSWORD')} value={next} onChangeText={setNext} placeholder={t('At least 6 characters')} newPassword error={err('password')} />
        <PasswordChecklist value={next} />
        <PasswordField label={t('CONFIRM NEW PASSWORD')} value={confirm} onChangeText={setConfirm} placeholder="••••••••••" newPassword error={err('password_confirmation')} />
        <Button label={action.submitting ? t('Saving…') : t('Change password')} loading={action.submitting} onPress={save} style={styles.btn} />
        {forced && <Button label={t('Sign out')} variant="ghost" onPress={logout} style={styles.btn} />}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 26, color: Colors.text },
  topTitle: { fontSize: 18, fontWeight: '800', color: Colors.text },
  spacer: { width: 36 },
  scroll: { padding: 20, paddingBottom: 40 },
  btn: { marginTop: 8 },
  note: { fontSize: 14, color: Colors.text, marginBottom: 12 },
});
