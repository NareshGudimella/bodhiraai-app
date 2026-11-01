import type { ApiStudentAssignment } from '../../api';
import type { TFn } from './studentFormat';

/** "Jun 5" in UTC: due dates are stored as the wall-clock the teacher typed (same as the web). */
export function shortDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** "Jun 5, 2026 · 10:00 AM" in UTC. */
export function longDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const date = d.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const time = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
  return `${date} · ${time}`;
}

export type Group = 'submitted' | 'pending' | 'overdue';

/** Graded counts as submitted; `missed` is shown as overdue (legacy's word). */
export const groupOf = (status: string): Group =>
  status === 'graded' || status === 'submitted' ? 'submitted' : status === 'missed' ? 'overdue' : 'pending';

export const groupLabel = (g: Group, t: TFn): string =>
  g === 'submitted'
    ? t('Submitted', { ctx: 'assignment status' })
    : g === 'pending'
      ? t('Pending', { ctx: 'assignment status, not yet submitted' })
      : t('Overdue', { ctx: 'assignment status, past the due date' });

/** "3 days left", "Due today", "2 days overdue" (legacy assignments.blade.php). */
export function daysMessage(a: Pick<ApiStudentAssignment, 'due_date'>, t: TFn): string {
  if (!a.due_date) return '';
  const day = (ms: number) => Math.floor(ms / 86_400_000);
  const diff = day(new Date(a.due_date).getTime()) - day(Date.now());
  if (diff === 0) return t('Due today');
  if (diff === 1) return t('1 day left');
  if (diff > 0) return t('{n} days left', { n: diff });
  if (diff === -1) return t('Due yesterday');
  return t('{n} days overdue', { n: Math.abs(diff) });
}
