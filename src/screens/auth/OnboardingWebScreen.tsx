import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { openWebPage } from '../../api';
import { Colors, Radius } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';

/**
 * not in legacy (2026-12-05): a student added by their school finishes onboarding (profile,
 * language, parent contact) on the web first. The button opens /app/onboarding already signed
 * in (web hand-off); "I've finished" reloads the account, which lets them into the app.
 */
export const OnboardingWebScreen: React.FC = () => {
  const { retry, logout } = useAuth();
  const { t } = useT('auth');
  const [busy, setBusy] = useState<'open' | 'check' | null>(null);

  const run = async (what: 'open' | 'check', fn: () => Promise<void>) => {
    setBusy(what);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <LinearGradient colors={Colors.heroGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bg}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.card}>
          <Icon name="user" size={48} color={Colors.primary} style={styles.icon} />
          <Text style={styles.title} accessibilityRole="header">{t('Finish setting up your account')}</Text>
          <Text style={styles.body}>{t('Confirm your profile, pick your language and add a parent contact. It takes a minute.')}</Text>
          <Button label={t('Continue on the web')} variant="gold" onPress={() => run('open', () => openWebPage('/app/onboarding'))} loading={busy === 'open'} style={styles.btn} />
          <Button label={t('I’ve finished')} variant="ghost" onPress={() => run('check', retry)} loading={busy === 'check'} style={styles.btn} />
          <Button label={t('Sign out')} variant="ghost" onPress={logout} style={styles.btn} />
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
  btn: { minWidth: 220 },
});
