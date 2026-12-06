import type { ApiNotification } from '../api';

export interface Target {
  name: string;
  params: object;
}

/**
 * The in-app screen a notification's `meta` points at, if any (student, teacher and admin stacks;
 * moved here from NotificationsScreen so a tapped push opens the same screen).
 */
export function notificationTarget(type: string | null | undefined, m: Record<string, unknown>): Target | null {
  const num = (k: string) => (typeof m[k] === 'number' ? (m[k] as number) : null);
  // Live classes left the app (2026-11-29): their notifications just open as text.
  // Teachers reuse this screen: a submission notification opens their own assignment page.
  if (num('assignment_id') != null) return { name: type === 'submission.received' ? 'TeacherAssignmentDetail' : 'AssignmentDetail', params: { assignmentId: num('assignment_id') } };
  if (num('quiz_id') != null) return { name: 'QuizDetail', params: { quizId: num('quiz_id') } };
  if (num('lesson_id') != null) return { name: 'LessonDetail', params: { lessonId: num('lesson_id') } };
  // not in legacy (2026-12-06): "Payment received" opens the invoice, "New study note" the notes.
  if (num('invoice_id') != null) return { name: 'InvoiceDetail', params: { invoiceId: num('invoice_id') } };
  if (num('note_id') != null || type === 'note.published') return { name: 'Notes', params: {} };
  return null;
}

export const targetOf = (n: ApiNotification) => notificationTarget(n.type, n.meta ?? {});

/** Parents have their own screens (mirrors ParentNotificationsScreen; it also picks the child there). */
export function parentTarget(type: string | null | undefined, m: Record<string, unknown>): Target | null {
  const t = type ?? '';
  if (typeof m.conversation_id === 'number') return { name: 'ChatThread', params: { conversationId: m.conversation_id } };
  if (/^(chat|message)/.test(t)) return { name: 'PMessages', params: {} };
  if (/^attendance/.test(t)) return { name: 'PAttendance', params: {} };
  if (/^(performance|quiz|report)/.test(t)) return { name: 'PReports', params: {} };
  if (t === 'note.published' || typeof m.note_id === 'number') return { name: 'ParentNotes', params: {} };
  if (/^(assignment|submission)/.test(t) || typeof m.assignment_id === 'number') return { name: 'ParentAssignments', params: {} };
  return null;
}

/** FCM data values are all strings: turn `"7"` back into 7 so the routing above can use it. */
export function dataToMeta(data: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data ?? {})) out[k] = typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : v;
  return out;
}

/** Where a tapped push goes for this role, or null (the app just opens). */
export function pushTarget(role: string | null | undefined, data: Record<string, unknown> | undefined): Target | null {
  const meta = dataToMeta(data);
  const type = typeof meta.type === 'string' ? meta.type : null;
  return role === 'parent' ? parentTarget(type, meta) : notificationTarget(type, meta);
}
