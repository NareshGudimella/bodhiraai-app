/** The Super Admin's sign-up switch: in direct-payment mode step 7 offers no free trial. */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import * as AuthContext from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import { PlanStep } from '../src/screens/auth/SignUpSteps';

const plans = [{ key: 'individual_basic', name: 'Individual Basic', tagline: null, monthly_price: 299, yearly_price: 2499, trial_days: 7, is_featured: false }];

async function shown(signup_mode?: 'trial' | 'direct') {
  jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ setUser: jest.fn() } as never);
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(<LanguageProvider><PlanStep info={{ plans, signup_mode } as never} reload={async () => undefined} /></LanguageProvider>);
  });
  const texts = r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));
  await ReactTestRenderer.act(async () => r.unmount());
  return texts;
}

test('direct payment: a plan is picked and no trial is offered', async () => {
  const texts = await shown('direct');
  expect(texts).toEqual(expect.arrayContaining(['Individual Basic', 'Continue to payment →']));
  expect(texts).not.toContain('Free trial');
});

test.each(['trial', undefined] as const)('mode %s: the free trial is the default', async mode => {
  expect(await shown(mode)).toEqual(expect.arrayContaining(['Free trial', 'Start free trial →', 'Individual Basic']));
});
