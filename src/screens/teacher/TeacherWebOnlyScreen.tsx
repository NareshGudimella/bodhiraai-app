/**
 * Teacher · Web only — shown for teacher actions that have no teacher API
 * (quiz authoring, lesson upload, announcements). The shared WebOnlyScreen is
 * admin-specific and has no way back, so this teacher variant keeps the back
 * header. Route params: { feature: string; detail?: string }.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { useT } from '../../i18n';
import { TeacherScreen } from './teacherKit';

export const TeacherWebOnlyScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t } = useT('teacher');
  const feature: string = route.params?.feature ?? t('This feature');
  const detail: string | undefined = route.params?.detail;
  return (
    <TeacherScreen title={feature} onBack={() => navigation.goBack()}>
      <View style={styles.body}>
        <View style={styles.card}>
          <Icon name="desktop" size={48} color={Colors.primary} />
          <Text style={styles.title}>{t('{feature} is on web', { feature })}</Text>
          <Text style={styles.text}>
            {detail ?? t('This is not available in the mobile app yet.')}
          </Text>
          <Text style={styles.text}>{t('Use {site} on a computer to do it.', { site: 'bodhira.ai/login' })}</Text>
          <Button label={t('Back')} variant="outline" onPress={() => navigation.goBack()} style={styles.btn} />
        </View>
      </View>
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  body: { flex: 1, padding: 24, justifyContent: 'center' },
  card: { alignItems: 'center', gap: 10, backgroundColor: Colors.card, borderRadius: Radius.xl, borderWidth: 1, borderColor: Colors.border2, padding: 24, ...Shadow.sm },
  title: { fontSize: 18, fontWeight: '900', color: Colors.text, textAlign: 'center' },
  text: { fontSize: 13, color: Colors.text2, textAlign: 'center', lineHeight: 20 },
  link: { color: Colors.primaryDark, fontWeight: '700' },
  btn: { marginTop: 10, minWidth: 180 },
});
