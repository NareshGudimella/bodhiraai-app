/**
 * (2026-11-29) Academic years as "2026-27", like the web (lib/academic-year.ts): a
 * year starts in April, counted in India time (IST, UTC+5:30, no daylight saving).
 */
const FIRST = 2020;
const IST_MS = 330 * 60_000;
const label = (start: number) => `${start}-${String(start + 1).slice(-2)}`;

/** The academic year `now` falls in: April 2026 to March 2027 is "2026-27". */
export function currentAcademicYear(now = new Date()): string {
  const ist = new Date(now.getTime() + IST_MS);
  const y = ist.getUTCFullYear();
  return label(ist.getUTCMonth() >= 3 ? y : y - 1);
}

/** Every year from 2020-21 to next year, newest first. */
export function academicYears(now = new Date()): string[] {
  const start = Number(currentAcademicYear(now).slice(0, 4)) + 1;
  return Array.from({ length: start - FIRST + 1 }, (_, i) => label(start - i));
}
