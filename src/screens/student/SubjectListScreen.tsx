import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { SearchBar } from '../../components/common/SearchBar';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { StudentApi, type ApiSubject } from '../../api';
import { ChoiceRow } from '../teacher/teacherKit';
import { ALL_GRADES, gradeView } from './studentExtras';
import { useAuth } from '../../context/AuthContext';
import { Icon } from '../../components/common/Icon';
import { subjectIconName, subjectColor, subjectTint } from '../../utils/ui';
import { useT } from '../../i18n';

export const SubjectListScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const { t } = useT('student');
  // 2026-11-29: every grade's subjects (?grades=all). Other grades show locked: opening one is refused (403).
  const { data, loading, error, refetch, refreshing } = useApi(signal => StudentApi.subjectsAllGrades(signal), []);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const view = useMemo(() => gradeView(data ?? [], picked), [data, picked]);
  const gradeLabel = (g: string) => (g === ALL_GRADES ? t('All grades') : t('Grade {grade}', { grade: g, ctx: 'school year, e.g. Grade 10' }));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? view.shown.filter(s => s.name.toLowerCase().includes(q)) : view.shown;
  }, [view, search]);

  const open = (s: ApiSubject) =>
    navigation.navigate('ChapterList', {
      subjectId: s.id,
      subjectName: s.name,
      icon: s.icon,
      color: s.color,
    });

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <Text style={s.backIcon}>‹</Text>
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.headerSub}>
            {view.grade ? gradeLabel(view.grade) : user?.grade ? t('Grade {grade}', { grade: user.grade, ctx: 'school year, e.g. Grade 10' }) : t('All subjects')}
            {view.years.length === 1 ? ` · ${view.years[0]}` : ''}
          </Text>
          <Text style={s.headerTitle}>{t('My Subjects')}</Text>
        </View>
        <View style={{ width: 36 }} />
      </View>

      <View style={s.searchWrap}>
        <SearchBar placeholder={t('Search subjects, topics…')} value={search} onChangeText={setSearch} />
      </View>

      {view.grades.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.gradesScroll} contentContainerStyle={s.grades}>
          <ChoiceRow
            choices={view.grades.map(g => ({ value: g, label: g === view.ownGrade ? `${gradeLabel(g)} · ${t('yours', { ctx: 'your own grade' })}` : `🔒 ${gradeLabel(g)}` }))}
            value={view.grade}
            onChange={setPicked}
          />
        </ScrollView>
      )}

      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (
        <ScrollView
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
        >
          {view.locked && (
            <View style={s.lockNote}>
              <Icon name="lock" size={14} color={Colors.text2} />
              <Text style={s.lockTxt}>{t('These are another grade’s subjects. Only your grade’s subjects open; ask your school if you need access.')}</Text>
            </View>
          )}
          {filtered.length === 0 ? (
            <EmptyState
              icon="search"
              title={t('No subjects found')}
              sub={search ? t('Try a different search term.') : t('Subjects will appear here once assigned.')}
            />
          ) : (
            filtered.map(sub => (
              <TouchableOpacity key={sub.id} style={[s.row, !sub.ownGrade && s.rowLocked]} activeOpacity={0.85} disabled={!sub.ownGrade} onPress={() => open(sub)}>
                <View style={[s.icon, { backgroundColor: subjectTint(sub.color) }]}>
                  <Icon name={subjectIconName(sub.icon)} size={22} color={subjectColor(sub.color)} />
                </View>
                <View style={s.content}>
                  <Text style={s.name}>{sub.name}</Text>
                  <Text style={s.meta}>
                    {sub.chapters_count === 1 ? t('1 chapter') : t('{n} chapters', { n: sub.chapters_count })}
                    {sub.grade ? ` · ${t('Grade {grade}', { grade: sub.grade, ctx: 'school year, e.g. Grade 10' })}` : ''}
                    {sub.academicYear ? ` · ${sub.academicYear}` : ''}
                  </Text>
                </View>
                {sub.ownGrade ? <Text style={s.chevron}>›</Text> : <Icon name="lock" size={16} color={Colors.text3} />}
              </TouchableOpacity>
            ))
          )}
          <View style={{ height: 16 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.bg2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: { fontSize: 26, color: Colors.text },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerSub: { fontSize: 10, fontWeight: '600', color: Colors.text3, letterSpacing: 0.4 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: Colors.text, marginTop: 2 },
  searchWrap: { paddingHorizontal: 16, paddingBottom: 10 },
  listContent: { paddingHorizontal: 16, paddingTop: 6, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border2,
    ...Shadow.sm,
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  content: { flex: 1 },
  name: { fontSize: 13, fontWeight: '700', color: Colors.text },
  meta: { fontSize: 11, color: Colors.text2, marginTop: 3 },
  chevron: { fontSize: 24, color: Colors.text3 },
  rowLocked: { opacity: 0.7 },
  gradesScroll: { flexGrow: 0 },
  grades: { paddingHorizontal: 16, paddingBottom: 10 },
  lockNote: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: Radius.md, backgroundColor: Colors.bg2 },
  lockTxt: { flex: 1, fontSize: 12, color: Colors.text2, lineHeight: 17 },
});
