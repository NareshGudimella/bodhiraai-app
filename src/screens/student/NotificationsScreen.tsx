import React, { useState } from 'react';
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
import { Icon } from '../../components/common/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { NotificationsApi, resolveMediaUrl, openWebPage, type ApiNotification, openExternalUrl } from '../../api';
import type { NotificationCategory } from '../../api/endpoints/notifications';
import { Env } from '../../config/env';
import { useT } from '../../i18n';
import { relativeUntil, dateTimeLabel, type TFn } from './studentFormat';

// Public website pages that need no sign-in.
const PUBLIC_PATHS = /^\/(faq|contact|terms|privacy|about|pricing)(\/|$|\?)/;

/** "2h ago" style relative-past label. */
function timeAgo(iso: string | null | undefined, t: TFn, locale: string): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (isNaN(then)) return '';
  const diff = Date.now() - then;
  if (diff < 0) return relativeUntil(iso, t);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t('just now');
  if (mins < 60) return t('{n}m ago', { n: mins, ctx: 'minutes ago, short' });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('{n}h ago', { n: hours, ctx: 'hours ago, short' });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('{n}d ago', { n: days, ctx: 'days ago, short' });
  return dateTimeLabel(iso, locale);
}

export const NotificationsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('student');
  // 2026-11-29: All / Unread and a group (assignments, grades, other), as on the web.
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [category, setCategory] = useState<NotificationCategory | null>(null);
  const filter = { unread: onlyUnread, category };
  const { data, loading, error, refetch, refreshing, setData } = useApi(
    signal => NotificationsApi.list(1, signal, filter),
    [onlyUnread, category],
  );
  // A new filter starts again from page 1.
  const choose = (next: { unread?: boolean; category?: NotificationCategory | null }) => {
    setExtra([]);
    setPage(1);
    if (next.unread !== undefined) setOnlyUnread(next.unread);
    if (next.category !== undefined) setCategory(next.category);
  };
  const groups: { key: NotificationCategory; label: string }[] = [
    { key: 'assignments', label: t('Assignments') },
    { key: 'grades', label: t('Grades') },
    { key: 'live', label: t('Live classes', { ctx: 'notification group' }) },
    { key: 'other', label: t('Other', { ctx: 'notification group' }) },
  ];
  const [markingAll, setMarkingAll] = useState(false);
  // Pages after the first, appended by "Load more".
  const [extra, setExtra] = useState<ApiNotification[]>([]);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  // A pull-to-refresh reloads page 1: drop the later pages.
  const reload = () => {
    setExtra([]);
    setPage(1);
    refetch();
  };

  const items = [...(data?.items ?? []), ...extra];
  const lastPage = data?.meta?.last_page ?? 1;

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = await NotificationsApi.list(page + 1, undefined, filter);
      setExtra(prev => [...prev, ...next.items]);
      setPage(page + 1);
    } catch {
      /* the button stays, so the student can retry */
    } finally {
      setLoadingMore(false);
    }
  };
  const unread = data?.meta?.unread_count ?? items.filter(n => !n.read_at).length;

  const markOneLocally = (id: string) => {
    const now = new Date().toISOString();
    setExtra(prev => prev.map(n => (n.id === id ? { ...n, read_at: now } : n)));
    setData(prev =>
      prev
        ? {
            ...prev,
            items: prev.items.map(n => (n.id === id ? { ...n, read_at: now } : n)),
          }
        : prev,
    );
  };

  /** The in-app screen a notification's `meta` points at, if any. */
  const target = (n: ApiNotification): { name: string; params: object } | null => {
    const m = n.meta ?? {};
    const num = (k: string) => (typeof m[k] === 'number' ? (m[k] as number) : null);
    // Live classes left the app (2026-11-29): their notifications just open as text.
    // Teachers reuse this screen: a submission notification opens their own assignment page.
    if (num('assignment_id') != null) return { name: n.type === 'submission.received' ? 'TeacherAssignmentDetail' : 'AssignmentDetail', params: { assignmentId: num('assignment_id') } };
    if (num('quiz_id') != null) return { name: 'QuizDetail', params: { quizId: num('quiz_id') } };
    if (num('lesson_id') != null) return { name: 'LessonDetail', params: { lessonId: num('lesson_id') } };
    // not in legacy (2026-12-06): "Payment received" opens the invoice, "New study note" the notes.
    if (num('invoice_id') != null) return { name: 'InvoiceDetail', params: { invoiceId: num('invoice_id') } };
    if (num('note_id') != null || n.type === 'note.published') return { name: 'Notes', params: {} };
    return null;
  };

  const onTap = (n: ApiNotification) => {
    if (!n.read_at) {
      markOneLocally(n.id); // optimistic
      NotificationsApi.markRead(n.id).catch(() => {});
    }
    const dest = target(n);
    // Only screens this role's stack has; otherwise fall back to the web link.
    if (dest && (navigation.getState?.()?.routeNames ?? [dest.name]).includes(dest.name)) {
      navigation.navigate(dest.name, dest.params);
    } else if (n.url) {
      const url = resolveMediaUrl(n.url);
      if (!url) return;
      const site = `${Env.webOrigin}/`;
      const path = url.startsWith(site) ? url.slice(site.length - 1) : null;
      // A signed-in page of the website opens without asking to sign in again.
      if (path && !PUBLIC_PATHS.test(path)) openWebPage(path).catch(() => {});
      else openExternalUrl(url).catch(() => {});
    }
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await NotificationsApi.markAllRead();
      const now = new Date().toISOString();
      setExtra(prev => prev.map(n => ({ ...n, read_at: n.read_at ?? now })));
      setData(prev =>
        prev ? { ...prev, items: prev.items.map(n => ({ ...n, read_at: n.read_at ?? now })) } : prev,
      );
    } catch {
      /* ignore */
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <View style={styles.titleBlock}>
          <Text style={styles.topTitle}>{t('Notifications')}</Text>
          {unread > 0 ? <Text style={styles.unreadCount}>{t('{n} unread', { n: unread })}</Text> : null}
        </View>
        <TouchableOpacity onPress={markAll} disabled={markingAll || unread === 0}>
          <Text style={[styles.markAll, (markingAll || unread === 0) && styles.markAllDisabled]}>{t('Mark all', { ctx: 'button: mark all notifications as read' })}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={styles.filterBar}>
        {[
          { key: 'all', label: t('All', { ctx: 'notification filter' }), on: !onlyUnread && !category, press: () => choose({ unread: false, category: null }) },
          { key: 'unread', label: unread > 0 ? `${t('Unread')} · ${unread}` : t('Unread'), on: onlyUnread, press: () => choose({ unread: !onlyUnread }) },
          ...groups.map(g => {
            const n = data?.categories?.[g.key]?.unread ?? 0;
            return { key: g.key, label: n > 0 ? `${g.label} · ${n}` : g.label, on: category === g.key, press: () => choose({ category: category === g.key ? null : g.key }) };
          }),
        ].map(c => (
          <TouchableOpacity key={c.key} onPress={c.press} style={[styles.chip, c.on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: c.on }}>
            <Text style={[styles.chipTxt, c.on && styles.chipTxtOn]}>{c.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : items.length === 0 ? (
        onlyUnread || category ? (
          <EmptyState icon="bell" title={t('Nothing here')} sub={t('No notifications match this filter.')} />
        ) : (
          <EmptyState icon="bell" title={t("You're all caught up")} sub={t('New notifications will show up here.')} />
        )
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={Colors.primary} />}
        >
          {items.map(n => {
            const isUnread = !n.read_at;
            return (
              <TouchableOpacity
                key={n.id}
                style={[styles.row, isUnread && styles.rowUnread]}
                activeOpacity={0.85}
                onPress={() => onTap(n)}
              >
                {isUnread && <View style={styles.unreadDot} />}
                <View style={styles.iconBox}>
                  {n.icon ? <Text style={styles.iconEmoji}>{n.icon}</Text> : <Icon name="bell" size={20} color={Colors.primary} />}
                </View>
                <View style={styles.info}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title} numberOfLines={1}>
                      {n.title}
                    </Text>
                    <Text style={styles.time}>{timeAgo(n.created_at, t, locale)}</Text>
                  </View>
                  {n.body ? (
                    <Text style={styles.body} numberOfLines={2}>
                      {n.body}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
          {page < lastPage ? (
            <TouchableOpacity style={styles.more} onPress={loadMore} disabled={loadingMore}>
              <Text style={styles.moreTxt}>{loadingMore ? t('Loading…') : t('Load more')}</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  iconEmoji: { fontSize: 20 },
  more: { alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999, backgroundColor: Colors.bg2, marginTop: 8 },
  moreTxt: { fontSize: 12, fontWeight: '800', color: Colors.text2 },
  safe: { flex: 1, backgroundColor: Colors.bg },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border2,
  },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 26, color: Colors.text },
  titleBlock: { flex: 1, alignItems: 'center' },
  topTitle: { fontSize: 17, fontWeight: '800', color: Colors.text },
  unreadCount: { fontSize: 10, color: Colors.primary, fontWeight: '700', marginTop: 1 },
  markAll: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  markAllDisabled: { color: Colors.text3 },
  scroll: { padding: 16, gap: 8, paddingBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border2,
    padding: 12,
    paddingLeft: 14,
    ...Shadow.sm,
  },
  rowUnread: { backgroundColor: Colors.primaryLight, borderColor: 'rgba(196,149,96,0.25)' },
  unreadDot: { position: 'absolute', left: 5, top: '50%', width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.primary },
  iconBox: { width: 42, height: 42, borderRadius: 12, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.text },
  time: { fontSize: 10, color: Colors.text3 },
  body: { fontSize: 11, color: Colors.text2, marginTop: 3, lineHeight: 16 },
  filterBar: { flexGrow: 0 },
  filters: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card, paddingHorizontal: 12, paddingVertical: 6 },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipTxt: { fontSize: 12.5, fontWeight: '700', color: Colors.text2 },
  chipTxtOn: { color: Colors.brand },
});
