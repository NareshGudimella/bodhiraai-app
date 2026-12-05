/**
 * 2026-12-05: a student added by their school (onboarding_required) sees the "finish setting
 * up" screen instead of the app; its button opens /app/onboarding on the web (hand-off).
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import type { ApiUser } from '../src/api';
import * as AuthContext from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import { AppNavigator } from '../src/navigation/AppNavigator';

jest.mock('../src/api/webLink', () => ({ openWebPage: jest.fn(() => Promise.resolve()) }));
 
const { openWebPage } = require('../src/api/webLink') as { openWebPage: jest.Mock };

const STUDENT = { id: 5, name: 'Asha', role: 'student', school: { id: 1, name: 'DPS' }, locale: 'en', onboarding_required: true } as unknown as ApiUser;

const texts = (r: ReactTestRenderer.ReactTestRenderer) => r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));

test('a student who still needs onboarding is sent to finish it on the web', async () => {
  const retry = jest.fn(() => Promise.resolve());
  jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ status: 'authenticated', role: 'student', user: STUDENT, retry, logout: jest.fn() } as never);
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <LanguageProvider>
        <AppNavigator />
      </LanguageProvider>,
    );
  });
  expect(texts(r)).toContain('Finish setting up your account');

  const press = async (label: string) => {
    const button = r.root.findAll(n => typeof n.props.onPress === 'function' && texts({ root: n } as never).includes(label))[0];
    await ReactTestRenderer.act(async () => {
      await button.props.onPress();
    });
  };
  await press('Continue on the web');
  expect(openWebPage).toHaveBeenCalledWith('/app/onboarding');
  await press('I’ve finished');
  expect(retry).toHaveBeenCalled();
  await ReactTestRenderer.act(async () => r.unmount());
});
