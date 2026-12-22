/**
 * Pure helpers for the student extras (2026-11-29): plan upgrade errors,
 * subjects by grade, and attendance months. No React here, so Jest tests them directly.
 */
import { ApiError } from '../../api';
import type { GradeSubject } from '../../api/endpoints/student';

/** The API refused because the plan lacks the feature (403 `plan_upgrade_required`). */
export const isPlanUpgrade = (e: unknown): boolean => e instanceof ApiError && e.code === 'plan_upgrade_required';

/** Subjects with no grade go under this key. */
export const ALL_GRADES = 'All';
const gradeKey = (s: GradeSubject) => s.grade ?? ALL_GRADES;
const gradeOrder = (a: string, b: string) => (Number(a) || 99) - (Number(b) || 99) || a.localeCompare(b);

/**
 * Same rules as the web subjects page: grades in number order, the student's own grade
 * picked by default, and another grade locked when none of its subjects is the student's.
 */
export function gradeView(subjects: GradeSubject[], picked?: string | null) {
  const grades = [...new Set(subjects.map(gradeKey))].sort(gradeOrder);
  // Own grade only when some subject is the student's (2026-12-22 fix: no longer the first grade shown).
  const ownGrade = subjects.find(s => s.ownGrade && s.grade)?.grade ?? (subjects.some(s => s.ownGrade) ? ALL_GRADES : '');
  const grade = picked && grades.includes(picked) ? picked : ownGrade || grades[0] || '';
  const shown = subjects.filter(s => gradeKey(s) === grade);
  const locked = shown.length > 0 && shown.every(s => !s.ownGrade);
  const years = [...new Set(shown.map(s => s.academicYear).filter((y): y is string => !!y))].sort().reverse();
  return { grades, ownGrade, grade, shown, locked, years };
}

/** "2026-11" keys from `since`'s month to `today`'s, newest first, keeping only months with a record and the current one. */
export function attendanceMonths(since: string, today: string, dates: string[]): string[] {
  const out: string[] = [];
  let [y, m] = since.slice(0, 7).split('-').map(Number);
  const end = today.slice(0, 7);
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key > end) break;
    if (key === end || dates.some(d => d.startsWith(key))) out.push(key);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out.reverse();
}

/** Days in the month and the blank cells before day 1 in a Monday-first week. */
export function monthGrid(key: string): { daysIn: number; offset: number } {
  const [y, m] = key.split('-').map(Number);
  return { daysIn: new Date(y, m, 0).getDate(), offset: (new Date(y, m - 1, 1).getDay() + 6) % 7 };
}
