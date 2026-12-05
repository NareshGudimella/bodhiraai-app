/**
 * 2026-12-05: while staff's temporary password is set (must_change_password) the app shows the
 * change-password screen instead of the dashboard; changing it reloads the account (network mocked).
 */
import React from 'react';
import { Text, TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import type { ApiUser } from '../src/api';
import { AuthApi } from '../src/api';
import * as AuthContext from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import { AppNavigator } from '../src/navigation/AppNavigator';

const USER = { id: 7, name: 'Ravi', role: 'parent', locale: 'en', must_change_password: true } as unknown as ApiUser;
const texts = (r: ReactTestRenderer.ReactTestRenderer) => r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));

test('a user with a temporary password must change it before the app opens', async () => {
  const refresh = jest.fn(() => Promise.resolve());
  const change = jest.spyOn(AuthApi, 'changePassword').mockResolvedValue(undefined);
  jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ status: 'authenticated', role: 'parent', user: USER, refresh, logout: jest.fn() } as never);
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <LanguageProvider>
        <AppNavigator />
      </LanguageProvider>,
    );
  });
  expect(texts(r)).toContain('Your school gave you a temporary password. Choose your own to continue.');
  const inputs = r.root.findAllByType(TextInput);
  expect(inputs).toHaveLength(3);
  await ReactTestRenderer.act(async () => {
    inputs[0].props.onChangeText('Temp#Pass9');
    inputs[1].props.onChangeText('Fresh#Pass2');
    inputs[2].props.onChangeText('Fresh#Pass2');
  });
  const save = r.root.findAll(n => typeof n.props.onPress === 'function' && texts({ root: n } as never).includes('Change password'))[0];
  await ReactTestRenderer.act(async () => {
    await save.props.onPress();
  });
  expect(change).toHaveBeenCalledWith({ current_password: 'Temp#Pass9', password: 'Fresh#Pass2', password_confirmation: 'Fresh#Pass2' });
  expect(refresh).toHaveBeenCalled();
  await ReactTestRenderer.act(async () => r.unmount());
});
