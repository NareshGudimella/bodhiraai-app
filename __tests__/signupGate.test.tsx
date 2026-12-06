/** not in legacy (2026-12-06): a signed-in user with signup_step lands on that sign-up step, not the app. */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SignupApi, type ApiUser } from '../src/api';
import * as AuthContext from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import { AppNavigator } from '../src/navigation/AppNavigator';

const texts = (r: ReactTestRenderer.ReactTestRenderer) => r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));

test.each([
  ['password', 'Set a password', 'Step 4 of 7'],
  ['plan', 'Choose how to start', 'Step 7 of 7'],
])('signup_step %s opens the sign-up flow at that step', async (step, title, progress) => {
  const user = { id: 5, name: 'Asha', role: 'student', school: null, locale: 'en', signup_step: step } as unknown as ApiUser;
  jest.spyOn(SignupApi, 'info').mockResolvedValue({ step, contact_channel: 'phone', plans: [], syllabi: [] } as never);
  jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ status: 'authenticated', role: 'student', user, refresh: jest.fn(() => Promise.resolve()), logout: jest.fn(), setUser: jest.fn() } as never);
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(<LanguageProvider><AppNavigator /></LanguageProvider>);
  });
  expect(texts(r)).toEqual(expect.arrayContaining([title, progress]));
  await ReactTestRenderer.act(async () => r.unmount());
});
