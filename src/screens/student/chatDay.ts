import type { TFn } from './studentFormat';

/**
 * Day labels for the shared chat screens (teacher and parent). The API sends
 * `created_at` as ISO-8601 plus a UTC `time` ("6:37 AM"), so days are computed in
 * UTC too, which keeps a divider consistent with the times under it. Same wording
 * as the legacy chat: Today, Yesterday, else "June 19, 2026".
 */
const dayNumber = (d: Date) => Math.floor(d.getTime() / 86_400_000);

/** Today / Yesterday / "June 19, 2026" for the thread's day dividers; null when unparseable. */
export function chatDayLabel(
  iso: string | null | undefined,
  t: TFn,
  locale: string,
  now: Date = new Date(),
): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const diff = dayNumber(now) - dayNumber(d);
  if (diff === 0) return t('Today');
  if (diff === 1) return t('Yesterday');
  return d.toLocaleDateString(locale, { month: 'long', day: '2-digit', year: 'numeric', timeZone: 'UTC' });
}

/**
 * The stamp on a conversation row: the time for today's last message, "Yesterday",
 * else a short date ("Jun 19", plus the year when it isn't this year).
 */
export function chatListStamp(
  iso: string | null | undefined,
  time: string | null | undefined,
  t: TFn,
  locale: string,
  now: Date = new Date(),
): string {
  const label = chatDayLabel(iso, t, locale, now);
  if (label === null) return time ?? '';
  const d = new Date(iso as string);
  const diff = dayNumber(now) - dayNumber(d);
  if (diff === 0) return time ?? '';
  if (diff === 1) return label;
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear();
  return d.toLocaleDateString(locale, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }), timeZone: 'UTC' });
}
