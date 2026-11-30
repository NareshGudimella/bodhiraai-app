/**
 * 2026-11-29: the teacher grading queue, students overview and class reports.
 * fetch is replaced: nothing reaches the API.
 */
import { TeacherApi, setAuthToken } from '../src/api';
import { needsAttention, sortStudents, type TeacherStudentStanding } from '../src/api/endpoints/teacher';

let urls: string[] = [];
let answer: unknown;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  urls = [];
  globalThis.fetch = jest.fn(async (url: string) => {
    urls.push(url);
    return json(answer);
  }) as unknown as typeof fetch;
  setAuthToken('access-1', '7.r');
});
afterEach(() => setAuthToken(null));

const raw = (over: object = {}) => ({
  id: 1, name: 'Asha', avatar: null, roll_no: '7', last_login_at: null,
  attendance_30d_percent: 90, avg_quiz_percent: 80, lessons_completed: 3, parents_count: 1, assignments_handed_in: 2,
  ...over,
});

test('submissions: sends status and page, adapts rows and the queue counts', async () => {
  answer = {
    success: true,
    data: [{
      id: 5, status: 'submitted', score: null, feedback: null, note: 'hi', file_url: 'https://f/x.pdf',
      submitted_at: '2026-11-20T10:00:00Z', graded_at: null, late: true,
      assignment: { id: 9, slug: 'a', title: 'Essay', subject: 'English', due_date: null, max_marks: null, class: 'Grade 9 - A' },
      student: { id: 3, public_id: 'p', name: 'Ravi', avatar: null },
    }],
    meta: { current_page: 2, per_page: 20, total: 25, last_page: 2, pending: 25, graded: 4 },
  };
  const page = await TeacherApi.submissions('pending', 2);
  expect(urls[0]).toMatch(/\/teacher\/submissions\?status=pending&page=2$/);
  expect(page).toMatchObject({ page: 2, lastPage: 2, pending: 25, graded: 4 });
  expect(page.items[0]).toEqual({
    id: 5, score: null, feedback: null, note: 'hi', fileUrl: 'https://f/x.pdf', submittedAt: '2026-11-20T10:00:00Z',
    graded: false, late: true,
    assignment: { id: 9, title: 'Essay', subject: 'English', maxMarks: 100, className: 'Grade 9 - A' },
    student: { id: 3, public_id: 'p', name: 'Ravi', avatar: null },
  });
});

test('students: adapts snake_case standing and keeps the class', async () => {
  answer = { success: true, data: [raw({ class: { id: 4, slug: '9-a', label: 'Grade 9 - A' } })] };
  const [s] = await TeacherApi.students();
  expect(urls[0]).toMatch(/\/teacher\/students$/);
  expect(s).toEqual({
    id: 1, name: 'Asha', avatar: null, rollNo: '7', lastLoginAt: null, attendance30dPercent: 90, avgTestPercent: 80,
    lessonsCompleted: 3, parentsCount: 1, assignmentsHandedIn: 2, class: { id: 4, slug: '9-a', label: 'Grade 9 - A' },
  });
});

test('tests list and analytics use the /teacher/tests paths', async () => {
  answer = { success: true, data: [] };
  await TeacherApi.quizzes();
  answer = { success: true, data: { quiz: { id: 2, title: 'T' }, stats: { attempts: 0, avg_percent: 0, pass_rate: 0, highest: 0, lowest: 0 }, attempts: [] } };
  await TeacherApi.quizAnalytics(2);
  expect(urls[0]).toMatch(/\/teacher\/tests$/);
  expect(urls[1]).toMatch(/\/teacher\/tests\/2\/analytics$/);
});

const st = (name: string, att: number | null, test: number | null): TeacherStudentStanding => ({
  id: name.length, name, avatar: null, rollNo: null, lastLoginAt: null, attendance30dPercent: att, avgTestPercent: test,
  lessonsCompleted: 0, parentsCount: 0, assignmentsHandedIn: 0,
});

test('needs attention: under 60% attendance or test average; unknowns count as fine', () => {
  expect(needsAttention(st('a', 59, 90))).toBe(true);
  expect(needsAttention(st('b', 90, 59))).toBe(true);
  expect(needsAttention(st('c', 60, 60))).toBe(false);
  expect(needsAttention(st('d', null, null))).toBe(false);
});

test('sorting: name, most worrying first, best first with unknowns last', () => {
  const rows = [st('Cara', 50, null), st('Abe', null, 70), st('Bo', 95, 40)];
  const names = (by: Parameters<typeof sortStudents>[1]) => sortStudents(rows, by).map(s => s.name);
  expect(names('name')).toEqual(['Abe', 'Bo', 'Cara']);
  expect(names('attention')).toEqual(['Bo', 'Cara', 'Abe']);
  expect(names('test')).toEqual(['Abe', 'Bo', 'Cara']);
  expect(names('attendance')).toEqual(['Bo', 'Cara', 'Abe']);
  expect(rows.map(s => s.name)).toEqual(['Cara', 'Abe', 'Bo']); // input untouched
});
