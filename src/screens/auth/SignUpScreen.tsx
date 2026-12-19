/**
 * not in legacy (2026-12-06): stepped sign-up (replaces the one long form).
 * 1 contact (email or phone), 2 code, 3 the other contact (optional), 4 password, 5 photo + name +
 * board + grade, 6 more details (optional), 7 free trial or a plan. The account exists from step 1,
 * so a signed-in user with `signup_step` lands here at that step (AppNavigator) instead of the app.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';
import { Colors } from '../../theme';
import { Button } from '../../components/common/Button';
import { AuthScaffold } from '../../components/common/AuthScaffold';
import { EmailField, PhoneField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { useAuth } from '../../context/AuthContext';
import { ApiError, AuthApi, SignupApi, openExternalUrl, type SignupInfo, type SignupSent } from '../../api';
import { Env } from '../../config/env';
import { useT } from '../../i18n';
import { validateEmail, validatePhone } from '../../utils/validation';
import { RESEND_SECONDS, cooldownAfter } from '../../utils/verifyContact';
import {
  CodeEntry, ContactStep, DetailsStep, PasswordStep, PlanStep, ProfileStep, StepProgress,
  styles as s, useCooldown, useStepRequest,
} from './SignUpSteps';

// Rendered by AuthNavigator (with navigation) and, once signed in, directly by AppNavigator (without).
type Props = Partial<NativeStackScreenProps<AuthStackParamList, 'SignUp'>>;

export const SignUpScreen: React.FC<Props> = ({ navigation }) => {
  const { status, user } = useAuth();
  return status === 'authenticated' && user?.signup_step ? <SignedInSteps step={user.signup_step} /> : <StartSteps navigation={navigation} />;
};

type Contact = { email: string } | { phone: string };

/** Steps 1 and 2, before there is a session. */
const StartSteps: React.FC<Pick<Props, 'navigation'>> = ({ navigation }) => {
  const { t } = useT('auth');
  const { signupVerify } = useAuth();
  const req = useStepRequest(useCallback(async () => undefined, []));
  const [mode, setMode] = useState<'email' | 'phone'>('email');
  const [value, setValue] = useState('');
  const [sent, setSent] = useState<{ contact: Contact; info: SignupSent } | null>(null);
  const [cooldown, setCooldown] = useCooldown();
  const [registered, setRegistered] = useState(false);
  // No trial is promised until the API says there is one.
  const [trial, setTrial] = useState(false);
  useEffect(() => {
    let alive = true;
    AuthApi.signupMode().then(m => { if (alive) setTrial(m === 'trial'); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const start = async () => {
    const bad = mode === 'email' ? validateEmail(value) : validatePhone(value);
    if (bad) { req.setErrors({ [mode]: bad }); return; }
    const contact: Contact = mode === 'email' ? { email: value.trim() } : { phone: value.trim() };
    setRegistered(false);
    const r = await req.run(() => AuthApi.signupStart(contact));
    if (r.ok) { setSent({ contact, info: r.value }); setCooldown(RESEND_SECONDS); return; }
    setCooldown(cooldownAfter(r.err));
    if (r.err instanceof ApiError && r.err.code === 'already_registered') setRegistered(true);
  };

  const verify = async (code: string) => {
    if (!sent) return;
    const r = await req.run(() => signupVerify({ ...sent.contact, code }));
    // On success the session is stored and AppNavigator shows the next step.
    if (!r.ok && r.err instanceof ApiError && r.err.fieldError('code')) req.setError(r.err.fieldError('code') as string);
  };

  if (sent) {
    return (
      <AuthScaffold title={t('Verify your {what}', { what: mode === 'email' ? t('email') : t('number') })} badge="lock" onBack={() => { setSent(null); req.setError(null); }}>
        <StepProgress n={2} />
        <CodeEntry sentTo={sent.info.sent_to} devCode={sent.info.code} busy={req.busy} error={req.error} cooldown={cooldown}
          onSubmit={verify}
          onResend={async () => {
            const r = await req.run(() => AuthApi.signupStart(sent.contact));
            if (r.ok) setSent({ contact: sent.contact, info: r.value });
            setCooldown(r.ok ? RESEND_SECONDS : cooldownAfter(r.err));
          }}
          onClearError={() => req.setError(null)} />
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('Create account')} subtitle={trial ? t('Start your free trial — learn smarter with AI.') : t('Learn smarter with AI.')} badge="rocket" onBack={navigation ? () => navigation.goBack() : undefined}>
      <StepProgress n={1} />
      <View style={s.chips}>
        {(['email', 'phone'] as const).map(m => (
          <TouchableOpacity key={m} style={[s.pick, mode === m && s.pickOn]} onPress={() => { setMode(m); setValue(''); req.setErrors({}); req.setError(null); }} accessibilityRole="radio" accessibilityState={{ selected: mode === m }}>
            <Text style={[s.pickTxt, mode === m && s.pickTxtOn]}>{m === 'email' ? t('Email') : t('Phone')}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {mode === 'email' ? (
        <EmailField label={t('EMAIL ADDRESS')} value={value} onChangeText={setValue} placeholder="arjun@gmail.com" error={req.errors.email} />
      ) : (
        <PhoneField label={t('MOBILE NUMBER')} value={value} onChangeText={setValue} placeholder="98765 43210" error={req.errors.phone} />
      )}
      <Text style={s.hint}>{t('Already started? Enter the same email or phone to continue.')}</Text>
      <FormBanner message={req.error} />
      {registered && navigation ? (
        <TouchableOpacity onPress={() => navigation.navigate('Login')} style={s.link}>
          <Text style={s.linkTxt}>{t('Sign In')}</Text>
        </TouchableOpacity>
      ) : null}
      <Button label={req.busy ? t('Sending…') : t('Continue →')} variant="primary" onPress={start} loading={req.busy} disabled={req.busy || !value.trim()} />
      <Text style={styles.terms}>
        {t('By continuing you agree to the')}{' '}
        <Text style={s.linkTxt} onPress={() => openExternalUrl(`${Env.webOrigin}/terms`)}>{t('Terms of Service')}</Text> {t('and', { ctx: 'between two links: Terms of Service and Privacy Policy' })}{' '}
        <Text style={s.linkTxt} onPress={() => openExternalUrl(`${Env.webOrigin}/privacy`)}>{t('Privacy Policy')}</Text>
      </Text>
      {navigation ? (
        <View style={styles.loginRow}>
          <Text style={styles.loginText}>{t('Already have an account?')} </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Login')}>
            <Text style={s.linkTxt}>{t('Sign In')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </AuthScaffold>
  );
};

const NUMBER = { contact: 3, password: 4, profile: 5, details: 6, plan: 7 } as const;

/** Steps 3-7: the server's `signup_step` (from the user) picks the step; GET /me/signup has its data. */
const SignedInSteps: React.FC<{ step: keyof typeof NUMBER }> = ({ step }) => {
  const { t } = useT('auth');
  const { refresh, logout } = useAuth();
  const [info, setInfo] = useState<SignupInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Also the 409 handler: re-read the account and the server's step, which moves this screen.
  const reload = useCallback(async () => {
    setLoadError(null);
    try {
      const [i] = await Promise.all([SignupApi.info(), refresh()]);
      setInfo(i);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : t('Could not load. Check your connection and try again.'));
    }
  }, [refresh, t]);
  useEffect(() => { void reload(); }, [reload]);

  const titles = {
    contact: info?.contact_channel === 'phone' ? t('Add your mobile number') : t('Add your email'),
    password: t('Set a password'),
    profile: t('About you'),
    details: t('A little more about you'),
    plan: t('Choose how to start'),
  };
  const body = !info ? null : step === 'contact' ? <ContactStep info={info} reload={reload} />
    : step === 'password' ? <PasswordStep info={info} reload={reload} />
    : step === 'profile' ? <ProfileStep info={info} reload={reload} />
    : step === 'details' ? <DetailsStep info={info} reload={reload} />
    : <PlanStep info={info} reload={reload} />;

  return (
    <AuthScaffold title={titles[step]} badge="rocket">
      <StepProgress n={NUMBER[step]} />
      {body ?? (loadError ? (
        <View>
          <FormBanner message={loadError} />
          <Button label={t('Try again')} variant="primary" onPress={reload} />
        </View>
      ) : <ActivityIndicator color={Colors.primary} style={styles.loading} />)}
      <TouchableOpacity onPress={() => { void logout(); }} style={s.link}>
        <Text style={styles.signOut}>{t('Sign out')}</Text>
      </TouchableOpacity>
    </AuthScaffold>
  );
};

const styles = StyleSheet.create({
  loading: { marginVertical: 24 },
  terms: { fontSize: 11.5, color: Colors.text2, lineHeight: 17, marginTop: 14, textAlign: 'center' },
  loginRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 16 },
  loginText: { fontSize: 12, color: Colors.text2 },
  signOut: { fontSize: 12, color: Colors.text3, fontWeight: '600' },
});
