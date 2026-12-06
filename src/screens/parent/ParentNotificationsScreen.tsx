/**
 * Parent · Notifications — the parent's notification feed. Premium gradient-header
 * sheet over a live list of notifications.
 *
 * Live data: NotificationsApi.list (the generic, role-agnostic notifications feed),
 * 25 per page with "Load older". Tapping a notification marks it read (optimistically)
 * and opens its in-app target from `meta` / `type` (a chat, assignments, attendance,
 * reports), falling back to its link; "Mark all" clears every unread item.
 * 2026-11-29: All / Unread / Assignments / Grades / Other filters with unread counts, as on the web.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Entrance } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { Icon } from '../../components/common/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { NotificationsApi, resolveMediaUrl, type ApiMeta, type ApiNotification, openExternalUrl } from '../../api';
import { useParentChild } from './ParentChildContext';
import { useT, translate, type TOptions } from '../../i18n';

/** "2h ago" style relative-past label; older than a week falls back to a date in the app language. */
function timeAgo(t: (text: string, opts?: TOptions) => string, locale: string, iso?: string | null): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (isNaN(then)) return '';
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t('just now');
  if (mins < 60) return t('{n}m ago', { n: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('{n}h ago', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('{n}d ago', { n: days });
  return new Date(then).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** `meta` is `[]` (not `{}`) when a notification has none. */
const metaOf = (n: ApiNotification): Record<string, unknown> =>
  n.meta && !Array.isArray(n.meta) && typeof n.meta === 'object' ? n.meta : {};
const numOf = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

type Category = 'assignments' | 'grades' | 'live' | 'other';
type Counts = Partial<Record<string, { total: number; unread: number }>>;

export const ParentNotificationsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('parent');
  const { select } = useParentChild();
  const [items, setItems] = useState<ApiNotification[]>([]);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [category, setCategory] = useState<Category | null>(null);
  const [counts, setCounts] = useState<Counts>({});
  const filter = { unread: onlyUnread, category };
  const alive = useRef(true);
  // The latest page-1 request; an older one that finishes later is dropped.
  const req = useRef(0);
  useEffect(() => () => { alive.current = false; }, []);

  const loadFirst = useCallback(async (isRefresh: boolean) => {
    const id = ++req.current;
    if (isRefresh) setRefreshing(true); else { setLoading(true); setItems([]); setMeta(null); }
    setError(null);
    try {
      const res = await NotificationsApi.list(1, undefined, { unread: onlyUnread, category });
      if (!alive.current || id !== req.current) return;
      setItems(res.items);
      setMeta(res.meta);
      setCounts(res.categories ?? {});
    } catch (e) {
      if (alive.current && id === req.current) setError(e instanceof Error ? e.message : translate('parent', 'Could not load notifications.'));
    } finally {
      if (alive.current && id === req.current) { setLoading(false); setRefreshing(false); }
    }
  }, [onlyUnread, category]);
  useEffect(() => { void loadFirst(false); }, [loadFirst]);

  const page = meta?.current_page ?? 1;
  const hasMore = !!meta && page < (meta.last_page ?? 1);

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await NotificationsApi.list(page + 1, undefined, filter);
      if (!alive.current) return;
      // Pages can overlap when new items arrive meanwhile: keep each id once.
      setItems(prev => [...prev, ...res.items.filter(n => !prev.some(p => p.id === n.id))]);
      setMeta(res.meta);
    } catch {
      /* the button stays, so they can retry */
    } finally {
      if (alive.current) setLoadingMore(false);
    }
  };

  const unread = meta?.unread_count ?? items.filter(n => !n.read_at).length;

  const markOneLocally = (id: string) => {
    setItems(prev => prev.map(n => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    setMeta(prev => (prev && prev.unread_count ? { ...prev, unread_count: prev.unread_count - 1 } : prev));
  };

  /** Open the in-app screen a notification is about; false when it has none. */
  const openTarget = (n: ApiNotification): boolean => {
    const m = metaOf(n);
    const type = n.type ?? '';
    const child = numOf(m.student_id) ?? numOf(m.child_id);
    if (child != null) select(child);
    const conversation = numOf(m.conversation_id);
    if (conversation != null) {
      navigation.navigate('ChatThread', { conversationId: conversation });
      return true;
    }
    if (/^(chat|message)/.test(type)) { navigation.navigate('PMessages'); return true; }
    if (/^attendance/.test(type)) { navigation.navigate('PAttendance'); return true; }
    if (/^(performance|quiz|report)/.test(type)) { navigation.navigate('PReports'); return true; }
    // not in legacy (2026-12-06): a study note opens the child's notes.
    if (type === 'note.published' || numOf(m.note_id) != null) { navigation.navigate('ParentNotes'); return true; }
    if (/^(assignment|submission)/.test(type) || numOf(m.assignment_id) != null) {
      navigation.navigate('ParentAssignments');
      return true;
    }
    return false;
  };

  const onTap = (n: ApiNotification) => {
    if (!n.read_at) {
      markOneLocally(n.id); // optimistic
      NotificationsApi.markRead(n.id).catch(() => {});
    }
    if (openTarget(n)) return;
    if (n.url) {
      openExternalUrl(resolveMediaUrl(n.url)).catch(() => {});
    }
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await NotificationsApi.markAllRead();
      setItems(prev => prev.map(n => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
      setMeta(prev => (prev ? { ...prev, unread_count: 0 } : prev));
      setCounts({}); // only unread counts are shown, so none now
    } catch {
      /* ignore */
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <View style={styles.topbar}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Back')}><Text style={styles.backIcon}>‹</Text></TouchableOpacity>
            <TouchableOpacity onPress={markAll} disabled={markingAll || unread === 0} hitSlop={8}>
              <Text style={[styles.markAll, (markingAll || unread === 0) && styles.markAllDisabled]}>{t('Mark all', { ctx: 'button: mark all notifications as read' })}</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.title}>{t('Notifications')}</Text>
          <Text style={styles.subtitle}>{unread > 0 ? t('{n} unread', { n: unread }) : t('You’re all caught up')}</Text>
        </SafeAreaView>
      </LinearGradient>

      <View style={styles.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {[
            { key: 'all', label: t('All', { ctx: 'notification filter' }), on: !onlyUnread && !category, press: () => { setOnlyUnread(false); setCategory(null); } },
            { key: 'unread', label: unread > 0 ? `${t('Unread')} · ${unread}` : t('Unread'), on: onlyUnread, press: () => setOnlyUnread(!onlyUnread) },
            ...([
              ['assignments', t('Assignments')],
              ['grades', t('Grades')],
              ['live', t('Live classes', { ctx: 'notification group' })],
              ['other', t('Other', { ctx: 'notification group' })],
            ] as const).map(([key, label]) => {
              const n = counts[key]?.unread ?? 0;
              return { key, label: n > 0 ? `${label} · ${n}` : label, on: category === key, press: () => setCategory(category === key ? null : key) };
            }),
          ].map(c => (
            <TouchableOpacity key={c.key} onPress={c.press} style={[styles.chip, c.on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: c.on }}>
              <Text style={[styles.chipTxt, c.on && styles.chipTxtOn]}>{c.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && items.length === 0 ? (
        <View style={styles.sheet}><LoadingState /></View>
      ) : error && items.length === 0 ? (
        <View style={styles.sheet}><ErrorState message={error} onRetry={() => loadFirst(false)} /></View>
      ) : items.length === 0 ? (
        <View style={styles.sheet}>
          {onlyUnread || category
            ? <EmptyState icon="bell" title={t('Nothing here')} sub={t('No notifications match this filter.')} />
            : <EmptyState icon="bell" title={t('You’re all caught up')} sub={t('New notifications will show up here.')} />}
        </View>
      ) : (
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadFirst(true)} tintColor={Colors.primary} />}
        >
          {items.map((n, i) => {
            const isUnread = !n.read_at;
            return (
              <Entrance key={n.id} index={i}>
                <TouchableOpacity
                  style={[styles.row, isUnread && styles.rowUnread]}
                  activeOpacity={0.85}
                  onPress={() => onTap(n)}
                >
                  {isUnread && <View style={styles.unreadDot} />}
                  <View style={styles.rowIcon}>
                    {n.icon ? <Text style={styles.rowEmoji}>{n.icon}</Text> : <Icon name="bell" size={18} color={Colors.primaryDark} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{n.title}</Text>
                      <Text style={styles.time}>{timeAgo(t, locale, n.created_at)}</Text>
                    </View>
                    {n.body ? <Text style={styles.rowSub} numberOfLines={2}>{n.body}</Text> : null}
                  </View>
                </TouchableOpacity>
              </Entrance>
            );
          })}
          {hasMore ? (
            <TouchableOpacity style={styles.moreBtn} onPress={loadMore} disabled={loadingMore} activeOpacity={0.8}>
              {loadingMore
                ? <ActivityIndicator color={Colors.primary} />
                : <Text style={styles.moreTxt}>{t('Load more')}</Text>}
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 26, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -70, right: -40, opacity: 0.8 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(196,149,96,0.15)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 26, color: Colors.primary, fontWeight: '300', marginTop: -2 },
  markAll: { fontSize: 12.5, fontWeight: '800', color: Colors.primary },
  markAllDisabled: { color: 'rgba(245,232,208,0.4)' },
  title: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.4, marginTop: 8 },
  subtitle: { fontSize: 12.5, color: 'rgba(245,232,208,0.65)', marginTop: 4 },

  // The filter bar takes the sheet's rounded top; the list sits flush under it.
  filterWrap: { backgroundColor: Colors.bg, marginTop: -16, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 16 },
  filters: { paddingHorizontal: 16, gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: Radius.full, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border2 },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipTxt: { fontSize: 12, fontWeight: '700', color: Colors.text2 },
  chipTxtOn: { color: Colors.brand },
  sheet: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: 16, paddingTop: 12, gap: 8, paddingBottom: 32 },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2,
    padding: 12, paddingLeft: 14, ...Shadow.sm,
  },
  rowUnread: { backgroundColor: Colors.primaryLight, borderColor: 'rgba(196,149,96,0.25)' },
  unreadDot: { position: 'absolute', left: 5, top: '50%', width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.primary },
  rowIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  rowEmoji: { fontSize: 18 },
  moreBtn: { alignSelf: 'center', marginTop: 8, minWidth: 140, height: 42, borderRadius: Radius.full, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border2, alignItems: 'center', justifyContent: 'center' },
  moreTxt: { fontSize: 12.5, fontWeight: '800', color: Colors.primaryDark },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowTitle: { flex: 1, fontSize: 13.5, fontWeight: '700', color: Colors.text },
  time: { fontSize: 10, color: Colors.text3 },
  rowSub: { fontSize: 11, color: Colors.text2, marginTop: 3, lineHeight: 16 },
});
