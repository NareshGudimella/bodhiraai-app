/**
 * not in legacy (2026-12-06): the pieces of the stepped sign-up. SignUpScreen owns the order;
 * the signed-in steps (3-7) call /me/signup/* and hand the returned user to AuthContext, whose
 * `signup_step` decides the next step.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { OtpInput, OtpInputRef } from 'react-native-otp-entry';
import { Colors, Radius } from '../../theme';
import { Button } from '../../components/common/Button';
import { Avatar } from '../../components/common/Avatar';
import { ProgressBar } from '../../components/common/ProgressBar';
import { FormBanner } from '../../components/common/FormBanner';
import { AuthField, EmailField, NameField, PasswordField, PhoneField } from '../../components/common/AuthField';
import { PasswordChecklist } from '../../components/common/PasswordChecklist';
import { useAuth } from '../../context/AuthContext';
import { useAvatarPicker } from '../../hooks/useAvatarPicker';
import { ApiError, SignupApi, openWebPage, type PublicPlan, type SignupInfo, type SignupSent } from '../../api';
import { Env } from '../../config/env';
import { useT } from '../../i18n';
import { LIMITS, checkDob, checkOtp } from '../../utils/inputLimits';
import { validateConfirm, validateEmail, validateName, validatePassword, validatePhone } from '../../utils/validation';
import { RESEND_SECONDS, cooldownAfter } from '../../utils/verifyContact';

export const SIGNUP_STEPS = 7;
const CODE_LENGTH = 6;

/** "Step n of 7" with a bar. */
export const StepProgress: React.FC<{ n: number }> = ({ n }) => {
  const { t } = useT('auth');
  return (
    <View style={styles.progress}>
      <Text style={styles.progressTxt}>{t('Step {n} of {total}', { n, total: SIGNUP_STEPS })}</Text>
      <ProgressBar value={(n / SIGNUP_STEPS) * 100} height={5} />
    </View>
  );
};

/**
 * Runs one step request. A 409 (out of order) reloads the server's step; a 422 fills `errors`
 * per field; anything else (429, 503 WhatsApp unavailable, network) is the banner `error`.
 */
export function useStepRequest(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const run = useCallback(
    async <T,>(call: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; err: unknown }> => {
      setBusy(true);
      setError(null);
      setErrors({});
      try {
        return { ok: true, value: await call() };
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && err.code === 'signup_step') {
          await reload().catch(() => undefined);
        } else if (err instanceof ApiError && err.kind === 'validation' && err.errors) {
          const next: Record<string, string> = {};
          Object.entries(err.errors).forEach(([k, v]) => { if (v[0]) next[k] = v[0]; });
          if (alive.current) setErrors(next);
          if (alive.current && Object.keys(next).length === 0) setError(err.message);
        } else if (alive.current) {
          setError(err instanceof Error ? err.message : '');
        }
        return { ok: false, err };
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    [reload],
  );
  return { busy, error, errors, run, setError, setErrors };
}

/** The 6-digit code box with resend (cooldown) used by steps 2 and 3. */
export const CodeEntry: React.FC<{
  sentTo: string;
  devCode?: string;
  busy: boolean;
  error: string | null;
  cooldown: number;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onClearError: () => void;
}> = ({ sentTo, devCode, busy, error, cooldown, onSubmit, onResend, onClearError }) => {
  const { t } = useT('auth');
  const [code, setCode] = useState('');
  const ref = useRef<OtpInputRef>(null);
  const shake = useRef(new Animated.Value(0)).current;
  const submit = (v: string) => {
    if (busy || checkOtp(v, CODE_LENGTH)) return;
    onSubmit(v);
  };
  // A wrong code clears the boxes and shakes them.
  useEffect(() => {
    if (!error) return;
    setCode('');
    ref.current?.clear();
    Animated.sequence([9, -9, 7, -7, 0].map(v => Animated.timing(shake, { toValue: v, duration: 50, useNativeDriver: true }))).start();
  }, [error, shake]);

  return (
    <View>
      <Text style={styles.lead}>{t('Enter the {n}-digit code sent to {to}.', { n: CODE_LENGTH, to: sentTo })}</Text>
      {Env.isLocal && devCode ? <Text style={styles.dev}>DEV ONLY · Your code is {devCode}</Text> : null}
      <Animated.View style={{ transform: [{ translateX: shake }], marginBottom: 14 }}>
        <OtpInput
          ref={ref}
          numberOfDigits={CODE_LENGTH}
          type="numeric"
          autoFocus
          focusColor={error ? Colors.danger : Colors.primary}
          onTextChange={v => { setCode(v); if (error) onClearError(); }}
          onFilled={submit}
          disabled={busy}
          theme={{
            containerStyle: styles.otpContainer,
            pinCodeContainerStyle: { ...styles.pinBox, ...(error ? styles.pinBoxError : {}) },
            focusedPinCodeContainerStyle: styles.pinBoxFocused,
            filledPinCodeContainerStyle: error ? styles.pinBoxError : styles.pinBoxFilled,
            pinCodeTextStyle: styles.pinText,
            focusStickStyle: styles.stick,
          }}
        />
      </Animated.View>
      <FormBanner message={error} />
      <Button
        label={busy ? t('Verifying…') : t('Verify & Continue →')}
        variant="primary"
        onPress={() => submit(code)}
        loading={busy}
        disabled={busy || code.length < CODE_LENGTH}
      />
      <TouchableOpacity onPress={onResend} disabled={busy || cooldown > 0} style={styles.link}>
        <Text style={[styles.linkTxt, (busy || cooldown > 0) && { color: Colors.text3 }]}>
          {cooldown > 0 ? t('Resend code in {s}s', { s: cooldown }) : t('Resend code')}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

/** Seconds left of a resend cooldown, ticking down once a second. */
export function useCooldown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return undefined;
    const id = setTimeout(() => setLeft(s => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return [left, setLeft] as const;
}

interface StepProps {
  info: SignupInfo;
  reload: () => Promise<void>;
}

/** Step 3: the contact step 1 didn't ask for. Optional; a code verifies it. */
export const ContactStep: React.FC<StepProps> = ({ info, reload }) => {
  const { t } = useT('auth');
  const { setUser } = useAuth();
  const req = useStepRequest(reload);
  const isEmail = info.contact_channel === 'email';
  const [value, setValue] = useState('');
  const [sent, setSent] = useState<SignupSent | null>(null);
  const [cooldown, setCooldown] = useCooldown();

  const send = async () => {
    const bad = isEmail ? validateEmail(value) : validatePhone(value);
    if (bad) { req.setErrors({ [isEmail ? 'email' : 'phone']: bad }); return; }
    const contact = isEmail ? { email: value.trim() } : { phone: value.trim() };
    const r = await req.run(() => SignupApi.sendContact(contact));
    if (r.ok) { setSent(r.value); setCooldown(RESEND_SECONDS); } else setCooldown(cooldownAfter(r.err));
  };
  const verify = async (code: string) => {
    const r = await req.run(() => SignupApi.verifyContact(code));
    if (r.ok) setUser(r.value.user);
    else if (r.err instanceof ApiError && r.err.fieldError('code')) req.setError(r.err.fieldError('code') as string);
  };
  const skip = async () => {
    const r = await req.run(() => SignupApi.skipContact());
    if (r.ok) setUser(r.value.user);
  };

  if (sent) {
    return (
      <View>
        <CodeEntry sentTo={sent.sent_to} devCode={sent.code} busy={req.busy} error={req.error} cooldown={cooldown}
          onSubmit={verify} onResend={send} onClearError={() => req.setError(null)} />
        <TouchableOpacity onPress={() => { setSent(null); req.setError(null); }} style={styles.link}>
          <Text style={styles.linkTxt}>{isEmail ? t('Use a different email') : t('Use a different number')}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <View>
      {isEmail ? (
        <EmailField label={t('EMAIL ADDRESS (OPTIONAL)')} value={value} onChangeText={setValue} placeholder="arjun@gmail.com" error={req.errors.email} />
      ) : (
        <PhoneField label={t('MOBILE NUMBER (OPTIONAL)')} value={value} onChangeText={setValue} placeholder="98765 43210" error={req.errors.phone} />
      )}
      <Text style={styles.hint}>{isEmail ? t('We’ll email you a code to verify it.') : t('We’ll send a code on WhatsApp to verify it.')}</Text>
      <FormBanner message={req.error} />
      <Button label={req.busy ? t('Sending…') : t('Send code')} variant="primary" onPress={send} loading={req.busy} disabled={req.busy || !value.trim()} />
      <Button label={t('Skip for now')} variant="ghost" onPress={skip} disabled={req.busy} style={styles.gap} />
    </View>
  );
};

/** Step 4. */
export const PasswordStep: React.FC<StepProps> = ({ reload }) => {
  const { t } = useT('auth');
  const { setUser } = useAuth();
  const req = useStepRequest(reload);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});

  const submit = async () => {
    const found: Record<string, string> = {};
    const p = validatePassword(password); if (p) found.password = p;
    const c = validateConfirm(password, confirm); if (c) found.confirm = c;
    setLocal(found);
    if (Object.keys(found).length) return;
    const r = await req.run(() => SignupApi.setPassword(password, confirm));
    if (r.ok) setUser(r.value.user);
  };
  return (
    <View>
      <PasswordField label={t('SET PASSWORD')} value={password} onChangeText={v => { setPassword(v); setLocal({}); }} placeholder="••••••••••" newPassword error={local.password ?? req.errors.password} />
      <PasswordField label={t('CONFIRM PASSWORD')} value={confirm} onChangeText={v => { setConfirm(v); setLocal({}); }} placeholder="••••••••••" newPassword error={local.confirm ?? req.errors.password_confirmation} />
      <PasswordChecklist value={password} />
      <FormBanner message={req.error} />
      <Button label={req.busy ? t('Saving…') : t('Continue →')} variant="primary" onPress={submit} loading={req.busy} disabled={req.busy} />
    </View>
  );
};

/** Step 5: photo (optional), name, board, grade. */
export const ProfileStep: React.FC<StepProps> = ({ info, reload }) => {
  const { t } = useT('auth');
  const { user, setUser } = useAuth();
  const req = useStepRequest(reload);
  const [name, setName] = useState(info.name ?? '');
  const { changePhoto, uploading } = useAvatarPicker(name);
  const [syllabusId, setSyllabusId] = useState<number | null>(info.syllabus_id);
  const [board, setBoard] = useState<string | null>(
    () => info.syllabi.find(g => g.syllabi.some(s => s.id === info.syllabus_id))?.board ?? null,
  );
  const [local, setLocal] = useState<Record<string, string>>({});
  const grades = info.syllabi.find(g => g.board === board)?.syllabi ?? [];

  const submit = async () => {
    const found: Record<string, string> = {};
    const n = validateName(name); if (n) found.name = n;
    if (syllabusId == null) found.syllabus_id = board ? t('Choose your grade.') : t('Choose your board and grade.');
    setLocal(found);
    if (Object.keys(found).length) return;
    const r = await req.run(() => SignupApi.setProfile(name.trim(), syllabusId as number));
    if (r.ok) setUser(r.value.user);
  };
  return (
    <View>
      <TouchableOpacity onPress={() => (name.trim() ? changePhoto() : setLocal({ name: t('Enter your name first.') }))} disabled={uploading} style={styles.photo} accessibilityRole="button" accessibilityLabel={t('Add a profile photo')}>
        <Avatar uri={user?.avatar} name={name || user?.name} style={styles.avatar} textStyle={styles.avatarTxt} />
        <Text style={styles.linkTxt}>{uploading ? t('Uploading…') : user?.avatar ? t('Change photo') : t('Add a photo (optional)')}</Text>
      </TouchableOpacity>
      <NameField label={t('FULL NAME')} value={name} onChangeText={v => { setName(v); setLocal(l => ({ ...l, name: '' })); }} placeholder={t('Arjun Sharma', { ctx: 'example name in the name field' })} maxLength={LIMITS.nameRegister} error={local.name || req.errors.name} />
      <Text style={styles.pickLabel}>{t('BOARD', { ctx: 'school board picker label' })}</Text>
      <View style={styles.chips}>
        {info.syllabi.map(g => (
          <Chip key={g.board} label={g.board_name} on={g.board === board} onPress={() => { setBoard(g.board); setSyllabusId(null); setLocal(l => ({ ...l, syllabus_id: '' })); }} />
        ))}
      </View>
      {board ? (
        <>
          <Text style={styles.pickLabel}>{t('GRADE', { ctx: 'school year picker label' })}</Text>
          <View style={styles.chips}>
            {grades.map(s => (
              <Chip key={s.id} label={s.grade} on={s.id === syllabusId} onPress={() => { setSyllabusId(s.id); setLocal(l => ({ ...l, syllabus_id: '' })); }} />
            ))}
          </View>
        </>
      ) : null}
      {local.syllabus_id || req.errors.syllabus_id ? <Text style={styles.err}>{local.syllabus_id || req.errors.syllabus_id}</Text> : null}
      <FormBanner message={req.error} />
      <Button label={req.busy ? t('Saving…') : t('Continue →')} variant="primary" onPress={submit} loading={req.busy} disabled={req.busy || uploading} />
    </View>
  );
};

/** Step 6: date of birth and gender, both optional. */
export const DetailsStep: React.FC<StepProps> = ({ reload }) => {
  const { t } = useT('auth');
  const { setUser } = useAuth();
  const req = useStepRequest(reload);
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other' | null>(null);
  const [local, setLocal] = useState<string | null>(null);

  const save = async (skip: boolean) => {
    const bad = skip ? null : checkDob(dob);
    setLocal(bad);
    if (bad) return;
    const body = skip ? {} : { ...(dob.trim() ? { dob: dob.trim() } : {}), ...(gender ? { gender } : {}) };
    const r = await req.run(() => SignupApi.setDetails(body));
    if (r.ok) setUser(r.value.user);
  };
  return (
    <View>
      <AuthField label={t('DATE OF BIRTH (OPTIONAL)')} icon="calendar" value={dob} onChangeText={v => { setDob(v); setLocal(null); }} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} error={local ?? req.errors.dob} />
      <Text style={styles.pickLabel}>{t('GENDER (OPTIONAL)')}</Text>
      <View style={styles.chips}>
        <Chip label={t('Male')} on={gender === 'male'} onPress={() => setGender(gender === 'male' ? null : 'male')} />
        <Chip label={t('Female')} on={gender === 'female'} onPress={() => setGender(gender === 'female' ? null : 'female')} />
        <Chip label={t('Other')} on={gender === 'other'} onPress={() => setGender(gender === 'other' ? null : 'other')} />
      </View>
      <FormBanner message={req.error ?? req.errors.gender} />
      <Button label={req.busy ? t('Saving…') : t('Continue →')} variant="primary" onPress={() => save(false)} loading={req.busy} disabled={req.busy} />
      <Button label={t('Skip for now')} variant="ghost" onPress={() => save(true)} disabled={req.busy} style={styles.gap} />
    </View>
  );
};

/** Step 7: free trial, or a paid plan that continues to the web checkout (as the in-app Subscription screen does). */
export const PlanStep: React.FC<StepProps> = ({ info, reload }) => {
  const { t, locale } = useT('auth');
  const { setUser } = useAuth();
  const req = useStepRequest(reload);
  // Direct payment: no free trial on offer, so a plan is always picked.
  const direct = info.signup_mode === 'direct' && info.plans.length > 0;
  const [planKey, setPlanKey] = useState<string | null>(direct ? info.plans[0].key : null);
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');

  const submit = async () => {
    const r = await req.run(() => SignupApi.choosePlan(planKey ? { plan_key: planKey, cycle } : undefined));
    if (!r.ok) return;
    // The browser opens first (while the session is still this screen); then the app opens.
    if (r.value.checkout) await openWebPage(`/checkout/${r.value.checkout.subscription_id}`);
    setUser(r.value.user);
  };
  const price = (p: PublicPlan) => (cycle === 'yearly' ? p.yearly_price : p.monthly_price);
  return (
    <View>
      {direct ? null : (
        <PlanCard on={planKey === null} onPress={() => setPlanKey(null)} name={t('Free trial')} tag={t('Try everything first. No payment now.')} />
      )}
      {info.plans.length > 0 ? (
        <View style={styles.chips}>
          {(['monthly', 'yearly'] as const).map(c => (
            <Chip key={c} label={c === 'monthly' ? t('Monthly', { ctx: 'billing cycle' }) : t('Yearly', { ctx: 'billing cycle' })} on={cycle === c} onPress={() => setCycle(c)} />
          ))}
        </View>
      ) : null}
      {info.plans.map(p => (
        <PlanCard
          key={p.key}
          on={planKey === p.key}
          onPress={() => setPlanKey(p.key)}
          name={p.name}
          tag={p.tagline}
          price={cycle === 'yearly' ? t('₹{price}/yr', { price: price(p).toLocaleString(locale) }) : t('₹{price}/mo', { price: price(p).toLocaleString(locale) })}
        />
      ))}
      <FormBanner message={req.error} />
      <Button
        label={req.busy ? t('Please wait…') : planKey ? t('Continue to payment →') : t('Start free trial →')}
        variant="primary"
        onPress={submit}
        loading={req.busy}
        disabled={req.busy}
      />
    </View>
  );
};

const PlanCard: React.FC<{ on: boolean; onPress: () => void; name: string; tag?: string | null; price?: string }> = ({ on, onPress, name, tag, price }) => (
  <TouchableOpacity style={[styles.planRow, on && styles.planRowOn]} onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }}>
    <View style={{ flex: 1 }}>
      <Text style={styles.planName}>{name}</Text>
      {tag ? <Text style={styles.planTag}>{tag}</Text> : null}
    </View>
    {price ? <Text style={styles.planPrice}>{price}</Text> : null}
  </TouchableOpacity>
);

const Chip: React.FC<{ label: string; on: boolean; onPress: () => void }> = ({ label, on, onPress }) => (
  <TouchableOpacity style={[styles.pick, on && styles.pickOn]} onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }}>
    <Text style={[styles.pickTxt, on && styles.pickTxtOn]}>{label}</Text>
  </TouchableOpacity>
);

export const styles = StyleSheet.create({
  progress: { marginBottom: 16 },
  progressTxt: { fontSize: 11, color: Colors.text3, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 },
  lead: { fontSize: 13, color: Colors.text2, marginBottom: 14, lineHeight: 19 },
  dev: { fontSize: 12, fontWeight: '800', color: Colors.warning, backgroundColor: Colors.warningLight, borderRadius: Radius.md, padding: 8, marginBottom: 14, textAlign: 'center' },
  hint: { fontSize: 11.5, color: Colors.text2, marginBottom: 14, marginTop: -6 },
  err: { fontSize: 11.5, color: Colors.danger, fontWeight: '600', marginBottom: 12 },
  gap: { marginTop: 8 },
  link: { alignItems: 'center', marginTop: 14 },
  linkTxt: { fontSize: 12.5, fontWeight: '700', color: Colors.primaryDark },
  otpContainer: { justifyContent: 'space-between' },
  pinBox: { width: 44, height: 58, borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.md, backgroundColor: Colors.bg },
  pinBoxFocused: { borderWidth: 2, borderColor: Colors.primary },
  pinBoxFilled: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  pinBoxError: { borderColor: Colors.danger, backgroundColor: Colors.dangerLight },
  pinText: { fontSize: 24, fontWeight: '800', color: Colors.text },
  stick: { backgroundColor: Colors.primary, width: 2, height: 26 },
  photo: { alignItems: 'center', marginBottom: 16, gap: 8 },
  avatar: { width: 84, height: 84, borderRadius: 28, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { fontSize: 30, fontWeight: '900', color: Colors.brand },
  pickLabel: { fontSize: 11, color: Colors.text3, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  pick: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.white },
  pickOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  pickTxt: { fontSize: 12.5, fontWeight: '700', color: Colors.text2 },
  pickTxtOn: { color: Colors.brand },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.border2, backgroundColor: Colors.white, marginBottom: 10 },
  planRowOn: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  planName: { fontSize: 14, fontWeight: '800', color: Colors.text },
  planTag: { fontSize: 11.5, color: Colors.text2, marginTop: 2 },
  planPrice: { fontSize: 13, fontWeight: '800', color: Colors.primaryDark },
});
