import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';

/**
 * Super Admin and Bodhira staff (content manager, web admin) work on the web;
 * the auth layer refuses them, and this is the defensive fallback (webapp-flows
 * §1, §9) with a single way out: sign out. Institution Admins and Branch Managers use the app.
 */
export const WebOnlyScreen: React.FC = () => {
  const { user, logout } = useAuth();
  const { t } = useT('common');

  return (
    <LinearGradient colors={Colors.heroGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bg}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.card}>
          <Icon name="desktop" size={48} color={Colors.primary} style={styles.icon} />
          <Text style={styles.title}>{user?.role === 'super_admin' ? t('Super Admin tools are on web') : t('Staff tools are on web')}</Text>
          <Text style={styles.body}>
            {t('Manage the platform and website content on the web. The mobile app is for students, teachers, parents, Institution Admins and Branch Managers.')}{'\n'}
            <Text style={styles.link}>bodhiraai.com</Text>
          </Text>
          <Button label={t('Sign out')} variant="gold" onPress={logout} style={styles.btn} />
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
  link: { color: Colors.primary, fontWeight: '700' },
  btn: { marginTop: 14, minWidth: 200 },
});
