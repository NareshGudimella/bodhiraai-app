/**
 * (2026-11-29) Institution admin people pages, class insights, billing: the academic
 * year list, the query strings the admin endpoints send, and the person page.
 * fetch is replaced and API calls are stubbed: nothing reaches the API.
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { setAuthToken, type ApiUser } from '../src/api';
import { AdminApi, type ApiAdminUserDetail, type ApiAdminUserInsights } from '../src/api/endpoints/admin';
import * as AuthContext from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import { academicYears, currentAcademicYear } from '../src/screens/admin/academicYear';
import { AdminUserDetailScreen } from '../src/screens/admin/AdminUserDetailScreen';

describe('academic years (April start, India time)', () => {
  test('the year turns at midnight IST on 1 April', () => {
    expect(currentAcademicYear(new Date('2026-03-31T18:29:59Z'))).toBe('2025-26'); // 23:59 IST, 31 Mar
    expect(currentAcademicYear(new Date('2026-03-31T18:30:00Z'))).toBe('2026-27'); // 00:00 IST, 1 Apr
    expect(currentAcademicYear(new Date('2026-11-29T10:00:00Z'))).toBe('2026-27');
    expect(currentAcademicYear(new Date('2027-01-15T10:00:00Z'))).toBe('2026-27');
  });

  test('lists 2020-21 to next year, newest first', () => {
    const years = academicYears(new Date('2026-11-29T10:00:00Z'));
    expect(years[0]).toBe('2027-28');
    expect(years[years.length - 1]).toBe('2020-21');
    expect(years).toHaveLength(8);
    expect(years).toContain('2026-27');
  });
});

describe('admin endpoints', () => {
  let urls: string[] = [];
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

  beforeEach(() => {
    urls = [];
    globalThis.fetch = jest.fn(async (url: string) => {
      urls.push(url);
      return json({ success: true, data: [], meta: { current_page: 1, last_page: 1, per_page: 100, total: 0 } });
    }) as unknown as typeof fetch;
    setAuthToken('tok', null);
  });
  afterEach(() => setAuthToken(null));

  test('users sends the people filters as the API names them', async () => {
    await AdminApi.users({ role: 'student', class_id: 'none', link: 'none', activity: 'never', sort: 'last_active', academic_year: '2026-27', per_page: 100 });
    const q = new URL(urls[0]).searchParams;
    expect(new URL(urls[0]).pathname).toMatch(/\/admin\/users$/);
    expect(Object.fromEntries(q)).toEqual({ role: 'student', class_id: 'none', link: 'none', activity: 'never', sort: 'last_active', academic_year: '2026-27', per_page: '100' });
  });

  test('subjects asks for the curricula only when wanted', async () => {
    await AdminApi.subjects(undefined, true);
    await AdminApi.subjects();
    expect(urls[0]).toMatch(/\/admin\/subjects\?include=curricula$/);
    expect(urls[1]).toMatch(/\/admin\/subjects$/);
  });

  test('insights, school and billing paths', async () => {
    await AdminApi.userInsights(5);
    await AdminApi.classInsights(9);
    await AdminApi.school();
    await AdminApi.billing();
    expect(urls.map(u => new URL(u).pathname.replace(/^.*\/admin/, '/admin'))).toEqual(['/admin/users/5/insights', '/admin/classes/9/insights', '/admin/school', '/admin/billing']);
  });
});

describe('person page', () => {
  const ADMIN = { id: 7, name: 'Meera', role: 'admin', school: { id: 1, name: 'DPS', code: 'DPS1', logo: null } } as unknown as ApiUser;
  const STUDENT: ApiAdminUserDetail = { id: 5, name: 'Asha', email: 'asha@x.in', phone: null, username: 'asha', role: 'student', gender: null, grade: '8', dob: null, status: 'active' };
  const INSIGHTS: ApiAdminUserInsights = {
    last_login_at: null,
    created_at: '2026-06-01T00:00:00.000Z',
    student: {
      classes: [{ id: 3, slug: null, label: '8-A', subjects: 5, class_teacher: 'Mr. Rao' }],
      lessons: { completed: 12, in_progress: 2, watch_minutes: 90 },
      quizzes: { attempts: 4, avg_percent: 76, best_percent: 92, pass_percent: 75 },
      recent_attempts: [],
      attendance_30d: { percent: 88, present: 20, late: 2, absent: 3, excused: 0, marked: 25 },
      assignments: { assigned: 6, submitted: 5, graded: 4, missing: 1, late: 0, avg_score_percent: 81 },
      ai_tutor: { sessions: 0, questions_30d: 0 },
    },
  };
  let renderer: ReactTestRenderer.ReactTestRenderer | null = null;

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ user: ADMIN, role: 'admin' } as never);
    globalThis.fetch = jest.fn(() => Promise.reject(new Error('network disabled in tests'))) as unknown as typeof fetch;
    jest.spyOn(AdminApi, 'user').mockResolvedValue(STUDENT);
    jest.spyOn(AdminApi, 'userInsights').mockResolvedValue(INSIGHTS);
    jest.spyOn(AdminApi, 'links').mockResolvedValue({ links: [{ id: 9, name: 'Ravi', email: null, phone: '9876543210', grade: null, role: 'parent', pivot: { relation: 'father' } }], linkable: [] });
  });
  afterEach(async () => {
    await ReactTestRenderer.act(async () => renderer?.unmount());
    renderer = null;
  });

  test("a student's page shows attendance, scores, classes and parents, with the actions", async () => {
    const navigation = { goBack: jest.fn(), navigate: jest.fn(), push: jest.fn(), addListener: jest.fn(() => () => {}) };
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <LanguageProvider>
          <AdminUserDetailScreen navigation={navigation as never} route={{ key: 'k', name: 'AdminUserDetail', params: { userId: 5, name: 'Asha', role: 'student' } }} />
        </LanguageProvider>,
      );
    });
    await ReactTestRenderer.act(async () => {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    });
    const all = renderer!.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));
    for (const s of ['88%', '76%', '92%', '8-A', 'Ravi', 'Never signed in', 'Edit details', 'Linked parents', 'Disable user']) expect(all).toContain(s);
  });
});
