/**
 * Not in legacy (2026-12-05): study notes. The /student/notes and /parent/children/{id}/notes calls,
 * the search and by-subject grouping, and Open / Download handing the signed link to
 * openExternalUrl. fetch is replaced: nothing reaches the API.
 */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ParentApi, StudentApi, setAuthToken, type ApiStudyNote } from '../src/api';
import { openExternalUrl } from '../src/api/urls';
import { LanguageProvider } from '../src/context/LanguageContext';
import { NotesScreen, groupNotes, matchNote } from '../src/screens/student/NotesScreen';

jest.mock('../src/api/urls', () => ({ ...jest.requireActual('../src/api/urls'), openExternalUrl: jest.fn(async () => true) }));

const note = (over: Partial<ApiStudyNote>): ApiStudyNote => ({
  id: 1,
  public_id: 'abc',
  title: 'Algebra basics',
  description: null,
  class: 'Grade 9 - A',
  subject: 'Mathematics',
  chapter: null,
  file_type: 'pdf',
  file_name: 'algebra.pdf',
  size: 2048,
  file_url: 'https://bodhiraai.com/files/notes/1/algebra.pdf?exp=1&sig=x',
  created_by: 'Anita',
  created_at: '2026-12-05T10:00:00+00:00',
  ...over,
});
const NOTES = [
  note({ id: 3, title: 'Cells', subject: 'Science', file_type: 'docx', file_name: 'cells.docx', file_url: 'https://bodhiraai.com/files/notes/1/cells.docx?exp=1&sig=y' }),
  note({ id: 2, title: 'Poems', subject: null, file_type: 'png' }),
  note({ id: 1 }),
];

let urls: string[] = [];
const json = (body: unknown) => new Response(JSON.stringify({ success: true, data: body }), { status: 200, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  urls = [];
  (openExternalUrl as jest.Mock).mockClear();
  globalThis.fetch = jest.fn(async (url: string) => {
    urls.push(url);
    return json(NOTES);
  }) as unknown as typeof fetch;
  setAuthToken('access-1', '7.r');
});
afterEach(() => setAuthToken(null));

test('the student and parent calls use the notes paths', async () => {
  await StudentApi.notes({ subject_id: 4 });
  await ParentApi.notes(12);
  const paths = urls.map(u => new URL(u).pathname.replace(/^.*\/api\/v1/, '') + new URL(u).search);
  expect(paths).toEqual(['/student/notes?subject_id=4', '/parent/children/12/notes']);
});

test('search matches title, description, subject and file name; groups are by subject, general last', () => {
  expect(matchNote(NOTES[0], 'CELL')).toBe(true);
  expect(matchNote(NOTES[0], 'algebra')).toBe(false);
  expect(matchNote(NOTES[2], 'algebra.pdf')).toBe(true);
  expect(matchNote(NOTES[2], '  ')).toBe(true);
  expect(groupNotes(NOTES, 'General').map(([s, rows]) => [s, rows.length])).toEqual([
    ['Mathematics', 1],
    ['Science', 1],
    ['General', 1],
  ]);
});

test('the screen lists notes by subject and opens the signed link', async () => {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <LanguageProvider>
        <NotesScreen navigation={{ goBack: jest.fn() }} />
      </LanguageProvider>,
    );
  });
  const texts = () => r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));
  expect(urls[0]).toContain('/student/notes');
  expect(texts()).toEqual(expect.arrayContaining(['Mathematics', 'Science', 'General', 'Algebra basics', 'Cells', 'Poems']));
  // PDF and images open; documents download.
  expect(texts().filter(t => t === 'Open')).toHaveLength(2);
  expect(texts().filter(t => t === 'Download')).toHaveLength(1);

  const download = r.root.findAllByType(TouchableOpacity).find(b => b.props.accessibilityLabel === 'Download: Cells')!;
  await ReactTestRenderer.act(async () => download.props.onPress());
  expect(openExternalUrl).toHaveBeenCalledWith('https://bodhiraai.com/files/notes/1/cells.docx?exp=1&sig=y');
  await ReactTestRenderer.act(async () => r.unmount());
});
