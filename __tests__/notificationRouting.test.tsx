/**
 * (2026-11-30) The shared NotificationsScreen opens a screen only when the
 * signed-in role's stack has it. API calls are stubbed: nothing reaches the API.
 */
import React from 'react';
import { TouchableOpacity } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NotificationsApi, type ApiNotification } from '../src/api';
import { LanguageProvider } from '../src/context/LanguageContext';
import { NotificationsScreen } from '../src/screens/student/NotificationsScreen';

const note = (over: Partial<ApiNotification>): ApiNotification => ({
  id: 'n1', type: 'submission.received', icon: null, title: 'New submission', body: null,
  meta: { assignment_id: 7 }, url: null, read_at: '2026-11-30T00:00:00Z', created_at: '2026-11-30T00:00:00Z', ...over,
});

async function tap(n: ApiNotification, routeNames: string[]) {
  jest.spyOn(NotificationsApi, 'list').mockResolvedValue({ items: [n], meta: { current_page: 1, last_page: 1, unread_count: 0 } } as never);
  const navigation = { goBack: jest.fn(), navigate: jest.fn(), addListener: jest.fn(() => () => {}), getState: () => ({ routeNames }) };
  let r: ReactTestRenderer.ReactTestRenderer | null = null;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(<LanguageProvider><NotificationsScreen navigation={navigation} /></LanguageProvider>);
  });
  await ReactTestRenderer.act(async () => { await new Promise<void>(res => setTimeout(res, 0)); });
  const row = r!.root.findAllByType(TouchableOpacity).find(x => x.props.onPress && x.findAll(c => c.props.children === n.title).length);
  await ReactTestRenderer.act(async () => row!.props.onPress());
  await ReactTestRenderer.act(async () => r!.unmount());
  return navigation.navigate;
}

afterEach(() => jest.restoreAllMocks());

test("a teacher's submission notification opens the teacher's assignment page", async () => {
  const nav = await tap(note({}), ['TeacherTabs', 'TeacherAssignmentDetail', 'Notifications']);
  expect(nav).toHaveBeenCalledWith('TeacherAssignmentDetail', { assignmentId: 7 });
});

test("a student's assignment notification still opens AssignmentDetail", async () => {
  const nav = await tap(note({ type: 'assignment.published' }), ['StudentTabs', 'AssignmentDetail']);
  expect(nav).toHaveBeenCalledWith('AssignmentDetail', { assignmentId: 7 });
});

test('a screen the stack lacks is not navigated to', async () => {
  const nav = await tap(note({ type: 'quiz.published', meta: { quiz_id: 3 } }), ['TeacherTabs', 'Notifications']);
  expect(nav).not.toHaveBeenCalled();
});

// not in legacy (2026-12-06): payment and study-note notifications open their screens.
test('a payment notification opens the invoice', async () => {
  const nav = await tap(note({ type: 'payment.received', meta: { invoice_id: 12 } }), ['StudentTabs', 'InvoiceDetail']);
  expect(nav).toHaveBeenCalledWith('InvoiceDetail', { invoiceId: 12 });
});

test('a study-note notification opens the notes', async () => {
  const nav = await tap(note({ type: 'note.published', meta: { note_id: 5, class_id: 2, subject_id: null } }), ['StudentTabs', 'Notes']);
  expect(nav).toHaveBeenCalledWith('Notes', {});
});
