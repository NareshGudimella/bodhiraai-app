/**
 * School Admin · Users: one section per role (Students, Teachers, Parents and, for
 * the institution admin, Admins & managers), a search (name, email or phone) and a
 * list with status. Wired to GET /admin/users (role-filtered, `q` search, paginated
 * server-side; the first 100 are shown).
 * (2026-11-29) Like the web people pages: filters by sign-in activity, status and
 * links, sort, class and academic year (students); rows show each role's details;
 * a row opens the person's page (AdminUserDetail).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl, TextInput } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useApi } from '../../hooks/useApi';
import { AdminApi, type ApiAdminUser, type ApiAdminUsersQuery } from '../../api/endpoints/admin';
import { useAuth } from '../../context/AuthContext';
import { ChipPicker, FilterRow, useBranches, useSince } from './AdminShell';
import { academicYears, currentAcademicYear } from './academicYear';
import { useT } from '../../i18n';
import { LIMITS } from '../../utils/inputLimits';

/** (2026-11-29) A people section; `admins` lists institution admins or branch managers. */
type Section = 'student' | 'teacher' | 'parent' | 'admins';
const SECTIONS: Section[] = ['student', 'teacher', 'parent'];
// Only the institution admin sees Admins & managers (the API never lists them to a branch manager).
const ADMIN_SECTIONS: Section[] = [...SECTIONS, 'admins'];
type PeopleView = '' | 'active_7d' | 'inactive_30d' | 'never' | 'unlinked' | 'inactive';
const VIEW_QUERY: Record<PeopleView, Partial<ApiAdminUsersQuery>> = {
  '': {},
  active_7d: { activity: 'active_7d' },
  inactive_30d: { activity: 'inactive_30d' },
  never: { activity: 'never' },
  unlinked: { link: 'none' },
  inactive: { status: 'inactive' },
};
const PER_PAGE = 100;

const ini = (n: string) => n.replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.)\s*/, '').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

export const AdminUsersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('admin');
  const since = useSince();
  const [section, setSection] = useState<Section>('student');
  const [adminRole, setAdminRole] = useState<'admin' | 'branch_manager'>('admin');
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [branchId, setBranchId] = useState('');
  const [view, setView] = useState<PeopleView>('');
  const [sort, setSort] = useState<'' | 'newest' | 'last_active'>('');
  const [classId, setClassId] = useState('');
  const years = useMemo(() => academicYears(), []);
  const [year, setYear] = useState(currentAcademicYear);
  const { user } = useAuth();
  const tabs = user?.role === 'admin' ? ADMIN_SECTIONS : SECTIONS;
  const { branches } = useBranches();
  const role = section === 'admins' ? adminRole : section;
  const isStudent = section === 'student';

  // Search after a short pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  // A view or class of one section means nothing in another.
  const pick = (s: Section) => {
    setSection(s);
    setView('');
    setClassId('');
  };

  const classes = useApi(signal => (isStudent ? AdminApi.classes(signal) : Promise.resolve(null)), [isStudent]);
  const yearClasses = (classes.data ?? []).filter(c => year === 'all' || c.academic_year === year);

  const page = useApi(
    signal =>
      AdminApi.users(
        {
          role,
          per_page: PER_PAGE,
          ...(q ? { q } : {}),
          ...(branchId ? { branch_id: Number(branchId) } : {}),
          ...VIEW_QUERY[view],
          ...(sort ? { sort } : {}),
          ...(isStudent && classId ? { class_id: classId === 'none' ? 'none' : Number(classId) } : {}),
          // "Not in a class" has no year.
          ...(isStudent && year !== 'all' && classId !== 'none' ? { academic_year: year } : {}),
        },
        signal,
      ),
    [role, q, branchId, view, sort, classId, year, isStudent],
  );
  const { refetch } = page;

  // Refresh after returning from the add / edit form.
  useEffect(() => navigation.addListener('focus', () => refetch()), [navigation, refetch]);

  const list: ApiAdminUser[] = page.data?.users ?? [];
  const total = page.data?.meta?.total ?? list.length;

  const tabLabel: Record<Section, string> = { student: t('Students'), teacher: t('Teachers'), parent: t('Parents'), admins: t('Admins & managers') };
  const addLabel: Record<Section, string | null> = {
    student: t('Add student'),
    teacher: t('Add teacher'),
    parent: t('Add parent'),
    // The API creates branch managers only; institution admins are set up by Bodhira.
    admins: adminRole === 'branch_manager' ? t('Add branch manager') : null,
  };
  const searchLabel: Record<Section, string> = { student: t('Search students…'), teacher: t('Search teachers…'), parent: t('Search parents…'), admins: adminRole === 'admin' ? t('Search admins…') : t('Search branch managers…') };
  const emptyLabel: Record<Section, string> = { student: t('No students yet'), teacher: t('No teachers yet'), parent: t('No parents yet'), admins: adminRole === 'admin' ? t('No institution admins') : t('No branch managers yet') };

  const views: Array<{ value: PeopleView; label: string }> = [
    { value: '', label: t('Everyone') },
    { value: 'active_7d', label: t('Active this week') },
    { value: 'inactive_30d', label: t('Away 30+ days') },
    { value: 'never', label: t('Never signed in') },
    ...(isStudent ? [{ value: 'unlinked' as const, label: t('No parent linked') }] : section === 'parent' ? [{ value: 'unlinked' as const, label: t('No child linked') }] : []),
    { value: 'inactive', label: t('Not active') },
  ];
  const sorts: Array<{ value: typeof sort; label: string }> = [
    { value: '', label: t('Name A–Z') },
    { value: 'newest', label: t('Newest first') },
    { value: 'last_active', label: t('Recently active') },
  ];

  const userMeta = (u: ApiAdminUser) =>
    [u.role === 'student' && u.grade ? t('Grade {grade}', { grade: u.grade }) : null, u.branch?.name, u.email ?? u.phone].filter(Boolean).join(' · ') || '—';
  /** (2026-11-29) The role's details from the list (user-row-details) and the last sign-in. */
  const userDetails = (u: ApiAdminUser) => {
    const parts: string[] = [];
    if (u.role === 'student') {
      parts.push(u.classes?.length ? u.classes.map(c => c.label).join(', ') : t('Not in a class'));
      if (u.parents_count === 0) parts.push(t('No parent linked'));
      if (u.avg_quiz_percent != null) parts.push(t('Quiz avg {pct}%', { pct: u.avg_quiz_percent }));
    } else if (u.role === 'teacher' && u.classes_count != null) {
      parts.push(u.classes_count === 1 ? t('{n} class', { n: 1 }) : t('{n} classes', { n: u.classes_count }));
      parts.push(u.subjects_count === 1 ? t('{n} subject', { n: 1 }) : t('{n} subjects', { n: u.subjects_count ?? 0 }));
    } else if (u.role === 'parent' && u.children) {
      parts.push(u.children.length ? u.children.map(c => c.name).join(', ') : t('No child linked'));
    }
    if (u.last_login_at !== undefined) parts.push(since(u.last_login_at));
    return parts.join(' · ');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <Text style={styles.heading}>{t('Users')}</Text>
          <Entrance index={0} style={styles.heroCard}>
            <Shimmer />
            {tabs.map((r, i) => (
              <React.Fragment key={r}>
                {i > 0 && <View style={styles.statSep} />}
                <PressableScale style={styles.heroStat} onPress={() => pick(r)} accessibilityRole="tab" accessibilityState={{ selected: section === r }}>
                  <AnimatedCounter value={section === r ? total.toLocaleString(locale) : '—'} style={[styles.heroStatVal, section === r && styles.heroStatActive]} />
                  <Text style={styles.heroStatLbl} numberOfLines={1}>{tabLabel[r]}</Text>
                </PressableScale>
              </React.Fragment>
            ))}
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={page.refreshing} onRefresh={page.refetch} tintColor={Colors.primary} />}
      >
        {section === 'admins' ? (
          <FilterRow
            options={[{ value: 'admin' as const, label: t('Institution admins') }, { value: 'branch_manager' as const, label: t('Branch Managers') }]}
            value={adminRole}
            onChange={setAdminRole}
          />
        ) : null}

        <Entrance index={0}>
          {addLabel[section] ? (
            <Button label={addLabel[section]!} variant="primary" icon={<Icon name="user" size={15} color={Colors.brand} />} onPress={() => navigation.navigate('AdminUserForm', { role: role as 'student' | 'teacher' | 'parent' | 'branch_manager' })} />
          ) : (
            <Text style={styles.moreHint}>{t('Institution admins are added by the BODHIRA AI team.')}</Text>
          )}
          {isStudent ? (
            <Button label={t('Import students')} variant="outline" icon={<Icon name="upload" size={15} color={Colors.brand} />} onPress={() => navigation.navigate('AdminImport')} style={styles.mt8} />
          ) : null}
        </Entrance>

        <Entrance index={2}>
          <View style={styles.searchBar}>
            <Icon name="search" size={16} color={Colors.text3} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder={searchLabel[section]}
              placeholderTextColor={Colors.text3}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              maxLength={LIMITS.search}
            />
          </View>
        </Entrance>

        {branches.length > 0 ? (
          <ChipPicker
            label={t('BRANCH')}
            options={[{ value: '', label: t('All branches') }, ...branches.map(b => ({ value: String(b.id), label: b.name }))]}
            value={branchId}
            onChange={setBranchId}
          />
        ) : null}

        <FilterRow options={views} value={view} onChange={setView} />
        <FilterRow options={sorts} value={sort} onChange={setSort} />
        {isStudent ? (
          <>
            <FilterRow
              options={[{ value: 'all', label: t('All years') }, ...years.map(y => ({ value: y, label: y }))]}
              value={year}
              onChange={y => { setYear(y); setClassId(''); }}
            />
            <FilterRow
              options={[{ value: '', label: t('All classes') }, { value: 'none', label: t('Not in a class') }, ...yearClasses.map(c => ({ value: String(c.id), label: c.label }))]}
              value={classId}
              onChange={setClassId}
            />
          </>
        ) : null}

        <Entrance index={3}><Text style={styles.sectionTitle}>{section === 'admins' ? (adminRole === 'admin' ? t('Institution admins') : t('Branch Managers')) : tabLabel[section]}</Text></Entrance>

        {page.loading && !page.data ? (
          <LoadingState />
        ) : page.error && !page.data ? (
          <ErrorState message={page.error} onRetry={page.refetch} />
        ) : list.length === 0 ? (
          q || view || classId ? <EmptyState icon="search" title={t('No matches')} sub={t('Try a different name, email or phone, or another filter.')} />
            : <EmptyState icon="user" title={emptyLabel[section]} sub={t('Users you add will appear here.')} />
        ) : (
          <>
            {list.map((u, i) => {
              const active = u.status === 'active';
              return (
                <Entrance key={u.id} index={4 + Math.min(i, 10)}>
                  <PressableScale style={styles.userRow} onPress={() => navigation.navigate('AdminUserDetail', { userId: u.id, name: u.name, role: u.role ?? role })}>
                    <View style={styles.userAvatar}><Text style={styles.userInitials}>{ini(u.name)}</Text></View>
                    <View style={styles.flex1}>
                      <Text style={styles.userName}>{u.name}</Text>
                      <Text style={styles.userMeta} numberOfLines={1}>{userMeta(u)}</Text>
                      {userDetails(u) ? <Text style={styles.userMeta} numberOfLines={1}>{userDetails(u)}</Text> : null}
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: active ? Colors.successLight : Colors.bg2 }]}>
                      <Text style={[styles.statusTxt, { color: active ? Colors.success : Colors.text2 }]}>{active ? t('Active', { ctx: 'user account status' }) : t('Inactive', { ctx: 'user account status' })}</Text>
                    </View>
                  </PressableScale>
                </Entrance>
              );
            })}
            {total > list.length ? (
              <Text style={styles.moreHint}>{t('Showing {shown} of {total}. Search to find someone else.', { shown: list.length.toLocaleString(locale), total: total.toLocaleString(locale) })}</Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 28, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, right: -40, opacity: 0.8 },
  heading: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.4, paddingTop: 6 },
  heroCard: { flexDirection: 'row', alignItems: 'center', marginTop: 16, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.22)', borderRadius: Radius.xl, paddingVertical: 18, overflow: 'hidden' },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatVal: { fontSize: 21, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.5 },
  heroStatLbl: { fontSize: 10, color: 'rgba(245,232,208,0.6)', fontWeight: '600', marginTop: 3 },
  statSep: { width: 1, height: 34, backgroundColor: 'rgba(196,149,96,0.2)' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -16, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 12, paddingBottom: 32 },

  pendingCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.warningLight, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.warning + '33', padding: 12 },
  pendingIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  pendingTxt: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.text },

  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 14, paddingVertical: 12 },
  searchInput: { flex: 1, fontSize: 13, color: Colors.text, padding: 0 },
  heroStatActive: { color: Colors.primary },
  flex1: { flex: 1 },
  moreHint: { fontSize: 11, color: Colors.text3, textAlign: 'center', marginTop: 4 },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 11, ...Shadow.sm },
  userAvatar: { width: 42, height: 42, borderRadius: 13, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  userInitials: { fontSize: 14, fontWeight: '900', color: Colors.text2 },
  userName: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  userMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  statusTxt: { fontSize: 10.5, fontWeight: '800' },
  chevron: { fontSize: 20, color: Colors.text3 },
  mt8: { marginTop: 8 },
});
