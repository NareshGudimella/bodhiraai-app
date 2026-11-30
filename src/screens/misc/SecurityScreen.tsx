/**
 * Security (2026-11-29, every role): change the password and see where the account is
 * signed in, sign one device out, or every other device. GET /auth/sessions,
 * DELETE /auth/sessions/{id}, POST /auth/logout-others. The password form is the
 * shared ChangePassword screen.
 */
import React, { useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius } from '../../theme';
import { AccountApi, type SignInSession } from '../../api';
import { useApi } from '../../hooks/useApi';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { PressableScale } from '../../components/common/anim';
import { ErrorState, LoadingState } from '../../components/common/ScreenStates';
import { TeacherScreen, dateTimeLoc, kit } from '../teacher/teacherKit';
import { useT } from '../../i18n';

const deviceIcon = (d: string) => (d === 'web' || d === 'web-handoff' ? 'desktop' : 'phone');

export const SecurityScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('common');
  const { data, loading, error, refetch, refreshing } = useApi(signal => AccountApi.sessions(signal), []);
  const [busy, setBusy] = useState<number | 'others' | null>(null);

  const deviceName = (s: SignInSession) =>
    s.device === 'web' || s.device === 'web-handoff'
      ? t('Web browser')
      : s.device === 'ios'
        ? t('iPhone or iPad')
        : s.device === 'android'
          ? t('Android phone')
          : s.device === 'impersonation'
            ? t('Viewed by an administrator')
            : s.device;

  const run = async (key: number | 'others', fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      refetch();
    } catch (e) {
      Alert.alert(t('Something went wrong'), e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const others = (data ?? []).filter(s => !s.current);

  return (
    <TeacherScreen title={t('Security')} subtitle={t('Password and signed-in devices')} onBack={() => navigation.goBack()}>
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (
        <ScrollView
          contentContainerStyle={kit.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
        >
          <PressableScale onPress={() => navigation.navigate('ChangePassword')} style={[kit.card, styles.row]} accessibilityRole="button">
            <Icon name="lock" size={20} color={Colors.primary} />
            <View style={styles.grow}>
              <Text style={styles.name}>{t('Change password')}</Text>
              <Text style={kit.muted}>{t('Signs you out of every other device')}</Text>
            </View>
          </PressableScale>

          <Text style={kit.sectionTitle}>{t('Where you’re signed in')}</Text>
          {(data ?? []).map(s => (
            <View key={s.id} style={[kit.card, styles.row]}>
              <Icon name={deviceIcon(s.device)} size={20} color={Colors.text2} />
              <View style={styles.grow}>
                <Text style={styles.name}>
                  {deviceName(s)}
                  {s.current ? <Text style={styles.current}>{'  '}{t('This device')}</Text> : null}
                </Text>
                <Text style={kit.muted}>
                  {s.lastUsedAt ? t('Last active {when}', { when: dateTimeLoc(s.lastUsedAt, locale) }) : t('Signed in {when}', { when: dateTimeLoc(s.createdAt, locale) })}
                </Text>
              </View>
              {!s.current ? (
                <Button
                  label={t('Sign out')}
                  variant="outline"
                  fullWidth={false}
                  loading={busy === s.id}
                  onPress={() => run(s.id, () => AccountApi.revokeSession(s.id))}
                />
              ) : null}
            </View>
          ))}

          {others.length > 0 ? (
            <Button
              label={t('Sign out of all other devices')}
              variant="danger"
              loading={busy === 'others'}
              onPress={() =>
                Alert.alert(t('Sign out of all other devices?'), t('You stay signed in on this device.'), [
                  { text: t('Cancel'), style: 'cancel' },
                  { text: t('Sign out'), style: 'destructive', onPress: () => run('others', () => AccountApi.logoutOthers()) },
                ])
              }
            />
          ) : (
            <Text style={[kit.muted, styles.center]}>{t('You’re not signed in anywhere else.')}</Text>
          )}
        </ScrollView>
      )}
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '800', color: Colors.text },
  current: { fontSize: 11, fontWeight: '800', color: Colors.success },
  center: { textAlign: 'center', marginTop: 4, borderRadius: Radius.md },
});
