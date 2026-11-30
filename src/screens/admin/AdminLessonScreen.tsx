/**
 * School Admin · Watch a lesson from the content library. Uses the shared
 * <LessonPlayer> (encrypted HLS or a plain URL, both through
 * GET /lessons/:id/playback, which allows School Admins for curricula their
 * school uses; 403 otherwise). An admin's viewing is a preview: no progress is
 * reported.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';
import { Colors, Radius } from '../../theme';
import { Icon } from '../../components/common/Icon';
import { Entrance } from '../../components/common/anim';
import { LessonPlayer, formatVideoTime } from '../../components/common/LessonPlayer';
import { useT } from '../../i18n';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminLesson'>;

export const AdminLessonScreen: React.FC<Props> = ({ navigation, route }) => {
  const { lessonId, title, subjectName, playback } = route.params;
  const { t } = useT('admin');
  const insets = useSafeAreaInsets();
  const [duration, setDuration] = useState(0);

  return (
    <View style={styles.root}>
      <LessonPlayer
        lessonId={lessonId}
        fetchPlayback={playback !== null}
        title={title}
        subjectName={subjectName}
        onBack={() => navigation.goBack()}
        onDuration={setDuration}
      />
      <ScrollView style={styles.panel} contentContainerStyle={[styles.panelContent, { paddingBottom: insets.bottom + 32 }]}>
        <Entrance index={0}>
          <View style={styles.chipRow}>
            {subjectName ? <View style={styles.chip}><Icon name="book" size={11} color={Colors.primaryDark} /><Text style={styles.chipTxt}>{subjectName}</Text></View> : null}
            {duration > 0 ? <View style={styles.chip}><Icon name="clock" size={11} color={Colors.primaryDark} /><Text style={styles.chipTxt}>{formatVideoTime(duration)}</Text></View> : null}
          </View>
          <Text style={styles.title}>{title}</Text>
        </Entrance>
        <Text style={styles.hint}>{t('You are watching as an Institution Admin. This doesn’t count towards any student’s progress.')}</Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  panel: { flex: 1 },
  panelContent: { padding: 18, gap: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: Colors.primaryLight, borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 5 },
  chipTxt: { fontSize: 10.5, fontWeight: '800', color: Colors.primaryDark, letterSpacing: 0.2 },
  title: { fontSize: 20, fontWeight: '900', color: Colors.text, letterSpacing: -0.5, lineHeight: 26 },
  hint: { fontSize: 11, color: Colors.text3, textAlign: 'center' },
});
