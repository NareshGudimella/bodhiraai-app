/**
 * 2026-11-29: parent adapters for /progress, /class and the home's "Coming up" /
 * "Latest test results". fetch is replaced: nothing reaches the API.
 */
import { ParentApi } from '../src/api';
import { pickDue, type ParentAssignment } from '../src/api/endpoints/parent';

const json = (body: unknown) =>
  new Response(JSON.stringify({ success: true, data: body }), { status: 200, headers: { 'Content-Type': 'application/json' } });

let routes: Record<string, unknown> = {};
beforeEach(() => {
  routes = {};
  globalThis.fetch = jest.fn(async (url: string) => {
    const path = new URL(url).pathname.replace(/^.*\/api\/v1/, '');
    return json(routes[path] ?? null);
  }) as unknown as typeof fetch;
});

const asg = (id: number, status: string, dueDate: string): ParentAssignment => ({
  id, title: `A${id}`, subject: 'Maths', className: '10-A', dueDate, maxMarks: 10, status, score: null, feedback: null, submittedAt: null,
});

test('pickDue keeps pending and missed work, soonest first, undated last', () => {
  const out = pickDue([
    asg(1, 'graded', '2026-11-01'),
    asg(2, 'pending', ''),
    asg(3, 'missed', '2026-11-20'),
    asg(4, 'pending', '2026-11-10'),
    asg(5, 'submitted', '2026-11-05'),
  ]);
  expect(out.map(a => a.id)).toEqual([4, 3, 2]);
  expect(pickDue(Array.from({ length: 9 }, (_, i) => asg(i, 'pending', `2026-12-0${i + 1}`)))).toHaveLength(6);
});

test('progress maps the insights shape and passes null through', async () => {
  expect(await ParentApi.progress(7)).toBeNull();
  routes['/parent/children/7/progress'] = {
    lessons: { completed: 3, in_progress: 2, watch_minutes: 40 },
    quizzes: { attempts: 4, avg_percent: 68, best_percent: 90, pass_percent: 75 },
    recent_attempts: [{ id: 1, quiz: 'Algebra', subject: 'Maths', percent: 80, passed: true, submitted_at: '2026-11-28T10:00:00Z' }],
    recent_lessons: [{ id: 9, title: 'Fractions', status: 'in_progress', progress: null, at: null }],
    attendance_30d: { percent: 90, present: 9, late: 0, absent: 1, excused: 0, marked: 10 },
    assignments: { assigned: 5, submitted: 4, graded: 3, missing: 1, late: 0, avg_score_percent: null },
    activity_30d: [{ date: '2026-11-28', lessons: 1, quizzes: 2 }],
  };
  const p = await ParentApi.progress(7);
  expect(p?.tests).toEqual({ attempts: 4, avgPercent: 68, bestPercent: 90, passPercent: 75 });
  expect(p?.recentTests[0].title).toBe('Algebra');
  expect(p?.recentLessons[0].progress).toBe(0);
  expect(p?.activity).toEqual([{ date: '2026-11-28', lessons: 1, tests: 2 }]);
  expect(p?.assignments.avgScorePercent).toBeNull();
});

test('classes counts classmates without the child', async () => {
  routes['/parent/children/7/class'] = [{
    id: 2, slug: 'x', label: 'Grade 10 A', academic_year: '2026-27', roll_no: '12',
    class_teacher: { name: 'Ms. Rao', email: null }, students: 1,
    subjects: [{ name: 'Maths', icon: null, teacher: null }],
  }];
  const [c] = await ParentApi.classes(7);
  expect(c).toMatchObject({ label: 'Grade 10 A', academicYear: '2026-27', rollNo: '12', classmates: 0 });
  expect(c.classTeacher?.name).toBe('Ms. Rao');
  expect(c.subjects).toHaveLength(1);
});

test('recent merges assignments due and the latest tests', async () => {
  routes['/parent/children/7/assignments'] = {
    assignments: [
      { id: 1, title: 'Essay', subject: 'English', class: '10-A', due_date: '2026-12-02', max_marks: 10, status: 'pending', score: null, feedback: null, submitted_at: null },
      { id: 2, title: 'Lab', subject: 'Science', class: '10-A', due_date: '2026-11-01', max_marks: 10, status: 'graded', score: 9, feedback: null, submitted_at: null },
    ],
    totals: {},
  };
  routes['/parent/children/7'] = {
    student: { id: 7, name: 'Asha', grade: '10', avatar: null, gender: null },
    stats: {},
    recent_lessons: [],
    recent_quizzes: [{ title: 'Algebra', subject: 'Maths', score: 8, total: 10, percent: 80, submitted_at: '2 days ago' }],
  };
  const r = await ParentApi.recent(7);
  expect(r.due.map(a => a.id)).toEqual([1]);
  expect(r.tests).toEqual([{ title: 'Algebra', subject: 'Maths', percent: 80, submittedAt: '2 days ago' }]);
});
