import type { TOptions } from '../../i18n';

/** The `t` from `useT('student')`. */
export type TFn = (text: string, opts?: TOptions) => string;

const parse = (iso?: string | null): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
};

/** Local time like "10:00 AM" in the app language; '' if unparseable. */
export function clockTime(iso: string | null | undefined, locale: string): string {
  const d = parse(iso);
  return d ? d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) : '';
}

/** "Jun 5, 2026 · 10:00 AM" in the app language; '' if unparseable. */
export function dateTimeLabel(iso: string | null | undefined, locale: string): string {
  const d = parse(iso);
  if (!d) return '';
  return `${d.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' })} · ${clockTime(iso, locale)}`;
}

/** "in 2h 15m", "in 45m", "Starting now"; '' for past or unparseable times. */
export function relativeUntil(iso: string | null | undefined, t: TFn, now: number = Date.now()): string {
  const d = parse(iso);
  if (!d) return '';
  const diffMs = d.getTime() - now;
  if (diffMs <= 0) return t('Starting now');
  const mins = Math.round(diffMs / 60000);
  if (mins < 60) return t('in {m}m', { m: mins, ctx: 'time until a class starts, m = minutes' });
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours < 24) {
    return rem
      ? t('in {h}h {m}m', { h: hours, m: rem, ctx: 'time until a class starts, h = hours, m = minutes' })
      : t('in {h}h', { h: hours, ctx: 'time until a class starts, h = hours' });
  }
  return t('in {d}d', { d: Math.floor(hours / 24), ctx: 'time until a class starts, d = days' });
}

/** Badge text for a lesson's type (video, text, pdf, quiz); unknown types pass through. */
export function lessonTypeLabel(type: string, t: TFn): string {
  switch (type) {
    case 'video':
      return t('VIDEO', { ctx: 'lesson type badge' });
    case 'text':
      return t('TEXT', { ctx: 'lesson type badge: reading material' });
    case 'pdf':
      return t('PDF', { ctx: 'lesson type badge' });
    case 'quiz':
      return t('QUIZ', { ctx: 'lesson type badge' });
    default:
      return type.toUpperCase();
  }
}
