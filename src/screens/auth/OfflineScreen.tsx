import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';

/**
 * 2026-11-29: signed in, but the account couldn't be loaded at start (no connection or the
 * server is down). Nothing about the user is kept on the device, so there is nothing to
 * show yet. The session is kept: Retry (also automatic on return and every 30 s), or sign out.
 */
export const OfflineScreen: React.FC = () => {
  const { retry, logout } = useAuth();
  const { t } = useT('auth');
  const [busy, setBusy] = useState(false);

  const onRetry = async () => {
    setBusy(true);
    try {
      await retry();
    } finally {
      setBusy(false);
    }
  };

  return (
    <LinearGradient colors={Colors.heroGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bg}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.card} accessibilityRole="alert">
          <Icon name="signal" size={48} color={Colors.primary} style={styles.icon} />
          <Text style={styles.title}>{t('Can’t connect')}</Text>
          <Text style={styles.body}>{t('Check your internet connection. You are still signed in; we’ll try again automatically.')}</Text>
          <Button label={t('Try again')} variant="gold" onPress={onRetry} loading={busy} style={styles.btn} />
          <Button label={t('Sign out')} variant="ghost" onPress={logout} style={styles.signOut} />
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  bg: { flex: 1 },
  safe: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    backgroundColor: 'rgba(196,149,96,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(196,149,96,0.25)',
    borderRadius: Radius.xl,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  icon: { marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '900', color: '#F5E8D0', textAlign: 'center' },
  body: { fontSize: 13, color: 'rgba(245,232,208,0.75)', textAlign: 'center', lineHeight: 20 },
  btn: { marginTop: 14, minWidth: 200 },
  signOut: { minWidth: 200 },
});
