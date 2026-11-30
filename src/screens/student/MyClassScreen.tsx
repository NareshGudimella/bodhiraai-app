import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Avatar } from '../../components/common/Avatar';
import { Chip } from '../../components/common/Chip';
import { Icon } from '../../components/common/Icon';
import { TeacherScreen, kit } from '../teacher/teacherKit';
import { useApi } from '../../hooks/useApi';
import { StudentApi, mailtoUrl, openExternalUrl } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { subjectIconName } from '../../utils/ui';
import { useT } from '../../i18n';

/** not in legacy (2026-11-29): the student's class, class teacher and who teaches each subject (school students only). */
export const MyClassScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('student');
  const { isB2C } = useAuth();
  const res = useApi(signal => (isB2C ? Promise.resolve([]) : StudentApi.myClass(signal)), [isB2C]);
  const main = res.data?.[0];

  const body = () => {
    if (isB2C) return <EmptyState icon="school" title={t('My class is for school students')} />;
    if (res.loading && !res.data) return <LoadingState />;
    if (res.error || !res.data) return <ErrorState message={res.error} onRetry={res.refetch} />;
    const classes = res.data;
    if (!classes.length) return <EmptyState icon="school" title={t('Not in a class yet')} sub={t('Your school adds you to a class. You can still learn from your subjects.')} />;
    return (
      <ScrollView contentContainerStyle={kit.scroll} refreshControl={<RefreshControl refreshing={res.refreshing} onRefresh={res.refetch} tintColor={Colors.primary} />}>
        {classes.map(c => (
          <View key={c.id} style={styles.block}>
            <View style={[kit.card, styles.stats]}>
              <Stat value={c.rollNo ?? '–'} label={t('Roll number')} />
              <Stat value={String(Math.max(0, c.students - 1))} label={t('Classmates')} />
              <Stat value={String(c.subjects.length)} label={t('Subjects')} />
            </View>

            <Text style={kit.sectionTitle}>{classes.length > 1 ? `${t('Class teacher')} · ${c.label}` : t('Class teacher')}</Text>
            <View style={[kit.card, styles.row]}>
              {c.classTeacher ? (
                <>
                  <Avatar name={c.classTeacher.name} style={styles.avatar} textStyle={styles.avatarTxt} />
                  <View style={styles.flex}>
                    <Text style={styles.name}>{c.classTeacher.name}</Text>
                    {c.classTeacher.email ? (
                      <Text style={styles.link} onPress={() => openExternalUrl(mailtoUrl(c.classTeacher?.email), { allowMailto: true })}>{c.classTeacher.email}</Text>
                    ) : null}
                  </View>
                </>
              ) : (
                <Text style={kit.muted}>{t('Not assigned yet.')}</Text>
              )}
            </View>

            <Text style={kit.sectionTitle}>{t('Subjects & teachers')}</Text>
            {c.subjects.length === 0 ? (
              <Text style={kit.muted}>{t('No subjects yet')}</Text>
            ) : (
              c.subjects.map(s => (
                <View key={s.name} style={[kit.card, styles.row]}>
                  <View style={styles.subjectIcon}><Icon name={subjectIconName(s.icon)} size={18} color={Colors.primaryDark} /></View>
                  <View style={styles.flex}>
                    <Text style={styles.name} numberOfLines={1}>{s.name}</Text>
                    <Text style={kit.muted} numberOfLines={1}>{s.teacher ?? t('Teacher to be assigned')}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        ))}
      </ScrollView>
    );
  };

  return (
    <TeacherScreen title={main ? main.label : t('My class')} subtitle={main?.academicYear ?? undefined} onBack={() => navigation.goBack()}
      headerChildren={main?.academicYear ? <Chip small variant="gold" label={t('Academic year {year}', { year: main.academicYear })} /> : undefined}>
      {body()}
    </TeacherScreen>
  );
};

const Stat: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <View style={styles.stat}>
    <Text style={styles.statVal}>{value}</Text>
    <Text style={styles.statLbl}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  block: { gap: 12 },
  stats: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statVal: { fontSize: 18, fontWeight: '900', color: Colors.text },
  statLbl: { fontSize: 10.5, color: Colors.text2, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  avatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { fontSize: 16, fontWeight: '900', color: Colors.brand },
  name: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  link: { fontSize: 12, color: Colors.primaryDark, marginTop: 2 },
  subjectIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
});
