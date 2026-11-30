/**
 * Parent · Class & teachers (2026-11-29, not in legacy): the selected child's classes,
 * the class teacher (with "Message", which opens the chat with the class teacher)
 * and who teaches each subject, as the web's child Class tab.
 *
 * Live data: ParentApi.classes(studentId) (GET /parent/children/{id}/class).
 * Chat: ChatApi.startWithTeacher(studentId). The API only opens a chat with the
 * class teacher, so subject teachers have no Message action.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Alert } from 'react-native';
import { Colors, Radius } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Avatar } from '../../components/common/Avatar';
import { Button } from '../../components/common/Button';
import { TeacherScreen, kit } from '../teacher/teacherKit';
import { useApi } from '../../hooks/useApi';
import { ApiError, ChatApi, ParentApi } from '../../api';
import { useParentChild } from './ParentChildContext';
import { useT } from '../../i18n';

export const ParentClassScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { t } = useT('parent');
  const { child, childId } = useParentChild();
  const id: number | null = route?.params?.childId ?? childId;
  const [opening, setOpening] = useState(false);

  const q = useApi(
    signal => (id == null ? Promise.reject(new Error(t('No child linked to this account.'))) : ParentApi.classes(id, signal)),
    [id],
  );

  const message = async () => {
    if (id == null || opening) return;
    setOpening(true);
    try {
      const res = await ChatApi.startWithTeacher(id);
      navigation.navigate('ChatThread', { conversationId: res.id, partnerName: res.partner?.name });
    } catch (e) {
      Alert.alert(t('Couldn’t open the chat'), e instanceof ApiError ? e.message : t('Please try again.'));
    } finally {
      setOpening(false);
    }
  };

  return (
    <TeacherScreen title={t('Class & teachers')} subtitle={child?.name} onBack={() => navigation.goBack()}>
      {q.loading && !q.data ? (
        <LoadingState />
      ) : q.error && !q.data ? (
        <ErrorState message={q.error} onRetry={q.refetch} />
      ) : !q.data?.length ? (
        <EmptyState icon="school" title={t('Not in a class yet')} sub={t('The school adds your child to a class.')} />
      ) : (
        <ScrollView
          contentContainerStyle={kit.scroll}
          refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refetch} tintColor={Colors.primary} />}
        >
          {q.data.map(c => (
            <React.Fragment key={c.id}>
              <View style={kit.card}>
                <Text style={kit.sectionTitle}>{c.label}</Text>
                <Text style={kit.muted}>
                  {[
                    c.academicYear,
                    c.rollNo ? t('Roll no. {n}', { n: c.rollNo }) : null,
                    t('{n} classmates', { n: c.classmates }),
                  ].filter(Boolean).join(' · ')}
                </Text>
              </View>

              <View style={kit.card}>
                <Text style={styles.label}>{t('Class teacher')}</Text>
                {c.classTeacher ? (
                  <>
                    <View style={styles.teacher}>
                      <Avatar name={c.classTeacher.name} style={styles.avatar} textStyle={styles.avatarTxt} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.name} numberOfLines={1}>{c.classTeacher.name}</Text>
                        {c.classTeacher.email ? <Text style={kit.muted} numberOfLines={1}>{c.classTeacher.email}</Text> : null}
                      </View>
                    </View>
                    <Text style={[kit.muted, styles.gap]}>{t('Your first contact for attendance, behaviour and anything about the class.')}</Text>
                    <Button label={t('Message the teacher')} onPress={message} loading={opening} style={styles.gap} />
                  </>
                ) : (
                  <Text style={kit.muted}>{t('The school hasn’t assigned a class teacher yet.')}</Text>
                )}
              </View>

              <View style={kit.card}>
                <Text style={styles.label}>{t('Subjects & teachers')}</Text>
                {c.subjects.length === 0 ? (
                  <Text style={kit.muted}>{t('No subjects yet')}</Text>
                ) : c.subjects.map(s => (
                  <View key={s.name} style={styles.row}>
                    <Text style={styles.icon}>{s.icon ?? '📘'}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.name} numberOfLines={1}>{s.name}</Text>
                      <Text style={kit.muted} numberOfLines={1}>{s.teacher ?? t('Teacher to be assigned')}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </React.Fragment>
          ))}
        </ScrollView>
      )}
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  label: { fontSize: 11, fontWeight: '800', color: Colors.text3, letterSpacing: 0.5, marginBottom: 8 },
  teacher: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 15, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarTxt: { fontSize: 18, fontWeight: '900', color: Colors.brand },
  name: { fontSize: 14, fontWeight: '800', color: Colors.text },
  gap: { marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: Colors.border2 },
  icon: { fontSize: 20, width: 36, height: 36, textAlign: 'center', lineHeight: 36, backgroundColor: Colors.primaryLight, borderRadius: Radius.md, overflow: 'hidden' },
});
