/**
 * 2026-11-29: student extras. The /student/tests paths, the response adapters
 * (features, attendance, insights, subjects by grade) and the grade-locking and
 * attendance-month rules. fetch is replaced: nothing reaches the API.
 */
import { ApiError, StudentApi, setAuthToken } from '../src/api';
import { mapFeatures, mapGradeSubject, mapInsights } from '../src/api/endpoints/student';
import { attendanceMonths, gradeView, isPlanUpgrade, monthGrid } from '../src/screens/student/studentExtras';

let urls: string[] = [];
let answer: unknown = null;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  urls = [];
  globalThis.fetch = jest.fn(async (url: string) => {
    urls.push(url);
    return json(200, { success: true, data: answer });
  }) as unknown as typeof fetch;
  setAuthToken('access-1', '7.r');
});
afterEach(() => setAuthToken(null));

test('tests use the /student/tests paths', async () => {
  answer = [];
  await StudentApi.quizzes();
  answer = { attempt: { id: 9 } };
  await StudentApi.startQuiz(4);
  answer = null;
  await StudentApi.answer(9, { question_id: 1, answer: { selected_keys: ['A'] } });
  await StudentApi.submit(9);
  const paths = urls.map(u => new URL(u).pathname.replace(/^.*\/student\//, '/student/'));
  expect(paths).toEqual(['/student/tests', '/student/tests/4/start', '/student/tests/attempts/9/answer', '/student/tests/attempts/9/submit']);
});

test('attendance and subjects send their query', async () => {
  answer = { since: '2026-06-01', summary: { marked: 2, present: 1, late: 1, absent: 0, excused: 0, percent: 100 }, records: [{ date: '2026-11-02', status: 'late', remarks: null, class: '8 A' }] };
  const a = await StudentApi.attendance(90);
  expect(urls[0]).toContain('/student/attendance?days=90');
  expect(a.records[0]).toEqual({ date: '2026-11-02', status: 'late', remarks: null, className: '8 A' });
  answer = [];
  await StudentApi.subjectsAllGrades();
  expect(urls[1]).toContain('/student/subjects?grades=all');
});

test('mapFeatures reads the plan flags', () => {
  expect(mapFeatures({ source: 'individual', plan: 'individual_basic', ai_tutor: false, ai_unlimited: false, pdf_downloads: false })).toEqual({
    source: 'individual',
    plan: 'individual_basic',
    aiTutor: false,
    aiUnlimited: false,
    pdfDownloads: false,
  });
  expect(mapFeatures({ source: 'school', plan: null, ai_tutor: true, pdf_downloads: true }).aiTutor).toBe(true);
});

test('mapInsights renames quizzes to tests and keeps nulls', () => {
  const r = mapInsights({
    lessons: { completed: 3, in_progress: 1, watch_minutes: 40 },
    quizzes: { attempts: 2, avg_percent: 75, best_percent: 90, pass_percent: null },
    recent_attempts: [{ id: 1, quiz: 'Algebra', subject: 'Maths', percent: 90, passed: true, submitted_at: '2026-11-20T10:00:00Z' }],
    attendance_30d: { percent: null, marked: 0 },
    assignments: { assigned: 4, submitted: 3, graded: 2, missing: 1, late: 0, avg_score_percent: 80 },
    ai_tutor: { sessions: 1, questions_30d: 5 },
    activity_30d: [{ date: '2026-11-20', lessons: 1, quizzes: 1 }],
  });
  expect(r?.tests).toEqual({ attempts: 2, avgPercent: 75, bestPercent: 90, passPercent: null });
  expect(r?.recentAttempts[0].test).toBe('Algebra');
  expect(r?.attendance30d).toEqual({ marked: 0, present: 0, late: 0, absent: 0, excused: 0, percent: null });
  expect(r?.activity30d).toEqual([{ date: '2026-11-20', lessons: 1, tests: 1 }]);
  expect(mapInsights(null)).toBeNull();
});

const subj = (id: number, grade: string | null, own: boolean, year?: string) =>
  mapGradeSubject({ id, name: `S${id}`, icon: null, color: null, grade, chapters_count: 1, own_grade: own, syllabus: year ? { name: 'CBSE', academic_year: year } : null });

test('gradeView picks the own grade and locks the others', () => {
  const all = [subj(1, '10', false), subj(2, '8', true, '2026-27'), subj(3, '9', false), subj(4, null, true)];
  const v = gradeView(all);
  expect(v.grades).toEqual(['8', '9', '10', 'All']);
  expect(v.ownGrade).toBe('8');
  expect(v.grade).toBe('8');
  expect(v.locked).toBe(false);
  expect(v.years).toEqual(['2026-27']);
  const other = gradeView(all, '10');
  expect(other.locked).toBe(true);
  expect(other.shown.map(s => s.id)).toEqual([1]);
  expect(gradeView(all, 'nope').grade).toBe('8');
  // Ungraded subjects are open to everyone.
  expect(gradeView(all, 'All').locked).toBe(false);
});

// 2026-12-22: a student with no subject of their own grade (e.g. Class 9, school offers only Class 10).
test('gradeView locks everything when no subject is the student\'s', () => {
  const v = gradeView([subj(1, '10', false), subj(2, '10', false)]);
  expect(v.ownGrade).toBe('');
  expect(v.grade).toBe('10');
  expect(v.locked).toBe(true);
  expect(gradeView([]).locked).toBe(false);
});

test('without the grades flag every subject is the own grade', () => {
  expect(mapGradeSubject({ id: 1, grade: '8' }).ownGrade).toBe(true);
});

test('attendanceMonths keeps months with records and the current one, newest first', () => {
  expect(attendanceMonths('2026-06-04', '2026-11-29', ['2026-11-02', '2026-07-10', '2026-07-11'])).toEqual(['2026-11', '2026-07']);
  expect(attendanceMonths('2025-12-01', '2026-01-05', ['2025-12-24'])).toEqual(['2026-01', '2025-12']);
});

test('monthGrid counts days and the Monday-first offset', () => {
  expect(monthGrid('2026-11')).toEqual({ daysIn: 30, offset: 6 }); // 1 Nov 2026 is a Sunday
  expect(monthGrid('2028-02')).toEqual({ daysIn: 29, offset: 1 }); // 1 Feb 2028 is a Tuesday
});

test('isPlanUpgrade matches only the plan code', () => {
  expect(isPlanUpgrade(new ApiError('Upgrade', { status: 403, kind: 'forbidden', code: 'plan_upgrade_required' }))).toBe(true);
  expect(isPlanUpgrade(new ApiError('No', { status: 403, kind: 'forbidden' }))).toBe(false);
  expect(isPlanUpgrade(new Error('x'))).toBe(false);
});
