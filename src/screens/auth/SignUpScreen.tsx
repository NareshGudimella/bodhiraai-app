import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';
import { Colors } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { AuthScaffold } from '../../components/common/AuthScaffold';
import { NameField, EmailField, PhoneField, PasswordField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useAuth } from '../../context/AuthContext';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { ApiError, AuthApi, type ApiSignupOptions, type PublicPlan, openExternalUrl } from '../../api';
import { Env } from '../../config/env';
import { PasswordChecklist } from '../../components/common/PasswordChecklist';
import { LIMITS } from '../../utils/inputLimits';
import { validateName, validateEmail, validatePhone, validatePassword, validateConfirm } from '../../utils/validation';
import { useT, translate } from '../../i18n';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

type FieldErrors = Partial<Record<'name' | 'email' | 'phone' | 'password' | 'syllabus' | 'confirm', string>>;

export const SignUpScreen: React.FC<Props> = ({ navigation }) => {
  const { registerStudent } = useAuth();
  const { t, locale } = useT('auth');
  const { submitting, run } = useAsyncAction();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [options, setOptions] = useState<ApiSignupOptions | null>(null);
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [syllabusId, setSyllabusId] = useState<number | null>(null);
  const [planKey, setPlanKey] = useState<string | null>(null);
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agreed, setAgreed] = useState(false);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [termsError, setTermsError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    AuthApi.signupOptions()
      .then(o => live && setOptions(o))
      .catch(() => live && setOptionsError(translate('auth', 'Could not load the class list. Check your connection and try again.')));
    AuthApi.individualPlans()
      .then(p => live && setPlans(p))
      .catch(() => undefined); // plans are optional: sign-up still starts the trial
    return () => {
      live = false;
    };
  }, []);

  const strength = password.length === 0 ? 0 : password.length < 6 ? 1 : password.length < 10 ? 2 : 3;
  const strengthColor = ['', Colors.danger, Colors.warning, Colors.success][strength];
  const strengthLabel = ['', t('Weak', { ctx: 'password strength' }), t('Medium', { ctx: 'password strength' }), t('Strong', { ctx: 'password strength' })][strength];

  const validate = (): boolean => {
    const next: FieldErrors = {};
    const nameErr = validateName(name); if (nameErr) next.name = nameErr;
    const emailErr = validateEmail(email); if (emailErr) next.email = emailErr;
    const phoneErr = validatePhone(phone, { required: false }); if (phoneErr) next.phone = phoneErr;
    if (syllabusId == null) next.syllabus = t('Choose your board and class.');
    const pwErr = validatePassword(password); if (pwErr) next.password = pwErr;
    const confirmErr = validateConfirm(password, confirm); if (confirmErr) next.confirm = confirmErr;
    setErrors(next);
    setTermsError(agreed ? null : t('Please accept the Terms to continue.'));
    return Object.keys(next).length === 0 && agreed;
  };

  const handleRegister = async () => {
    setFormError(null);
    if (!validate()) return;
    await run(async () => {
      try {
        await registerStudent({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
          password_confirmation: confirm,
          syllabus_id: syllabusId as number,
          ...(planKey ? { plan_key: planKey, cycle } : {}),
          accept: true,
        });
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.kind === 'validation' && err.errors) {
            const mapped: FieldErrors = {};
            const field = (f: string) => (f === 'syllabus' ? err.fieldError('syllabus_id') : err.fieldError(f));
            (['name', 'email', 'phone', 'password', 'syllabus'] as const).forEach(f => {
              const msg = field(f);
              if (msg) mapped[f] = msg;
            });
            setErrors(mapped);
            if (Object.keys(mapped).length === 0) setFormError(err.message);
          } else {
            setFormError(err.message);
          }
        } else {
          setFormError(t('Could not create your account. Please try again.'));
        }
        throw err;
      }
    });
  };

  const clearError = useCallback((field: keyof FieldErrors) => {
    setErrors(prev => (prev[field] ? { ...prev, [field]: undefined } : prev));
  }, []);

  const onName = useCallback((v: string) => { setName(v); clearError('name'); }, [clearError]);
  const onEmail = useCallback((v: string) => { setEmail(v); clearError('email'); }, [clearError]);
  const onPhone = useCallback((v: string) => { setPhone(v); clearError('phone'); }, [clearError]);
  // Editing either password field clears both password + confirm errors.
  const onPassword = useCallback((v: string) => {
    setPassword(v);
    setErrors(prev => (prev.password || prev.confirm ? { ...prev, password: undefined, confirm: undefined } : prev));
  }, []);
  const onConfirm = useCallback((v: string) => { setConfirm(v); clearError('confirm'); }, [clearError]);
  const toggleAgreed = useCallback(() => { setAgreed(a => !a); setTermsError(null); }, []);

  return (
    <AuthScaffold
      title={t('Create account')}
      subtitle={t('Start your free trial — learn smarter with AI.')}
      badge="rocket"
      onBack={() => navigation.goBack()}
    >
      <Entrance index={1}>
        <NameField label={t('FULL NAME')} value={name} onChangeText={onName} placeholder={t('Arjun Sharma', { ctx: 'example name in the name field' })} maxLength={LIMITS.nameRegister} error={errors.name} />
      </Entrance>
      <Entrance index={2}>
        <EmailField
          label={t('EMAIL ADDRESS')}
          value={email}
          onChangeText={onEmail}
          onBlur={() => { if (email.trim()) setErrors(prev => ({ ...prev, email: validateEmail(email) ?? undefined })); }}
          placeholder="arjun@gmail.com"
          error={errors.email}
        />
      </Entrance>
      <Entrance index={3}>
        <PhoneField
          label={t('MOBILE NUMBER (OPTIONAL)')}
          value={phone}
          onChangeText={onPhone}
          placeholder="98765 43210"
          error={errors.phone}
        />
      </Entrance>
      <Entrance index={4}>
        <Text style={styles.pickLabel}>{t('BOARD & CLASS', { ctx: 'school board and class (grade) picker label' })}</Text>
        {optionsError ? (
          <Text style={styles.termsErr}>{optionsError}</Text>
        ) : !options ? (
          <ActivityIndicator color={Colors.primary} style={styles.pickLoading} />
        ) : (
          options.syllabi.map(group => (
            <View key={group.board} style={styles.group}>
              <Text style={styles.groupBoard}>{group.board.replace('_', ' ')}</Text>
              <View style={styles.chips}>
                {group.syllabi.map(sy => {
                  const on = sy.id === syllabusId;
                  return (
                    <TouchableOpacity
                      key={sy.id}
                      style={[styles.pick, on && styles.pickOn]}
                      onPress={() => { setSyllabusId(sy.id); clearError('syllabus'); }}
                    >
                      <Text style={[styles.pickTxt, on && styles.pickTxtOn]}>{sy.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))
        )}
        {errors.syllabus ? <Text style={styles.termsErr}>{errors.syllabus}</Text> : null}
      </Entrance>

      {plans.length > 0 && (
        <Entrance index={4}>
          <Text style={styles.pickLabel}>{t('PLAN (OPTIONAL — YOUR FREE TRIAL STARTS EITHER WAY)')}</Text>
          <View style={styles.chips}>
            {(['monthly', 'yearly'] as const).map(c => (
              <TouchableOpacity key={c} style={[styles.pick, cycle === c && styles.pickOn]} onPress={() => setCycle(c)}>
                <Text style={[styles.pickTxt, cycle === c && styles.pickTxtOn]}>{c === 'monthly' ? t('Monthly', { ctx: 'billing cycle' }) : t('Yearly', { ctx: 'billing cycle' })}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {plans.map(pl => {
            const on = pl.key === planKey;
            const price = cycle === 'yearly' ? pl.yearly_price : pl.monthly_price;
            return (
              <TouchableOpacity
                key={pl.key}
                style={[styles.planRow, on && styles.planRowOn]}
                onPress={() => setPlanKey(on ? null : pl.key)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.planName}>{pl.name}</Text>
                  {pl.tagline ? <Text style={styles.planTag}>{pl.tagline}</Text> : null}
                </View>
                <Text style={styles.planPrice}>{cycle === 'yearly'
                    ? t('₹{price}/yr', { price: price.toLocaleString(locale) })
                    : t('₹{price}/mo', { price: price.toLocaleString(locale) })}</Text>
              </TouchableOpacity>
            );
          })}
        </Entrance>
      )}
      <Entrance index={5}>
        <PasswordField label={t('SET PASSWORD')} value={password} onChangeText={onPassword} placeholder="••••••••••" newPassword error={errors.password} />
      </Entrance>
      <Entrance index={6}>
        <PasswordField
          label={t('CONFIRM PASSWORD')}
          value={confirm}
          onChangeText={onConfirm}
          placeholder="••••••••••"
          newPassword
          error={errors.confirm}
        />
      </Entrance>

      <PasswordChecklist value={password} />
      {password.length > 0 && (
        <View style={styles.strengthWrap}>
          <View style={styles.strengthBars}>
            {[1, 2, 3, 4].map(i => (
              <View key={i} style={[styles.strengthBar, { backgroundColor: i <= strength ? strengthColor : Colors.border }]} />
            ))}
          </View>
          <Text style={styles.strengthTxt}>
            {t('Strength:', { ctx: 'password strength' })} <Text style={{ color: strengthColor, fontWeight: '700' }}>{strengthLabel}</Text>
          </Text>
        </View>
      )}

      <View style={styles.termsRow}>
        <PressableScale onPress={toggleAgreed} style={[styles.checkbox, agreed && styles.checkboxOn, !!termsError && styles.checkboxError]}>
          {agreed && <Icon name="checkmark" size={11} color={Colors.brand} />}
        </PressableScale>
        <Text style={styles.termsText}>
          {t('I agree to:')}{' '}
          <Text style={styles.link} onPress={() => openExternalUrl(`${Env.webOrigin}/terms`)}>{t('Terms of Service')}</Text> {t('and', { ctx: 'between two links: Terms of Service and Privacy Policy' })}{' '}
          <Text style={styles.link} onPress={() => openExternalUrl(`${Env.webOrigin}/privacy`)}>{t('Privacy Policy')}</Text>
        </Text>
      </View>
      {termsError ? <Text style={styles.termsErr}>{termsError}</Text> : null}

      <FormBanner message={formError} />

      <Button
        label={submitting ? t('Creating…') : t('Create Account →')}
        variant="primary"
        onPress={handleRegister}
        loading={submitting}
        disabled={submitting}
        style={styles.createBtn}
      />

      <View style={styles.loginRow}>
        <Text style={styles.loginText}>{t('Already have an account?')} </Text>
        <TouchableOpacity onPress={() => navigation.navigate('Login')}>
          <Text style={styles.loginLink}>{t('Sign In')}</Text>
        </TouchableOpacity>
      </View>
    </AuthScaffold>
  );
};

const styles = StyleSheet.create({
  pickLabel: { fontSize: 11, color: Colors.text3, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8, marginTop: 4 },
  pickLoading: { marginVertical: 12 },
  group: { marginBottom: 10 },
  groupBoard: { fontSize: 11, fontWeight: '800', color: Colors.text2, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  pick: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.white },
  pickOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  pickTxt: { fontSize: 12, fontWeight: '700', color: Colors.text2 },
  pickTxtOn: { color: Colors.brand },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.border2, backgroundColor: Colors.white, marginBottom: 8 },
  planRowOn: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  planName: { fontSize: 13, fontWeight: '800', color: Colors.text },
  planTag: { fontSize: 11, color: Colors.text2, marginTop: 1 },
  planPrice: { fontSize: 13, fontWeight: '800', color: Colors.primaryDark },
  strengthWrap: { marginBottom: 14, marginTop: 2 },
  strengthBars: { flexDirection: 'row', gap: 4, marginBottom: 5 },
  strengthBar: { flex: 1, height: 4, borderRadius: 2 },
  strengthTxt: { fontSize: 10, color: Colors.text3 },
  termsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 18, marginTop: 4 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    backgroundColor: Colors.white,
  },
  checkboxOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  checkboxError: { borderColor: Colors.danger },
  termsText: { fontSize: 11.5, color: Colors.text2, lineHeight: 17, flex: 1 },
  link: { color: Colors.primaryDark, fontWeight: '700' },
  termsErr: { fontSize: 11.5, color: Colors.danger, fontWeight: '600', marginTop: -10, marginBottom: 12, marginLeft: 2 },
  formError: { fontSize: 12, color: Colors.danger, fontWeight: '600', marginBottom: 12 },
  createBtn: { marginBottom: 18, marginTop: 2 },
  loginRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  loginText: { fontSize: 12, color: Colors.text2 },
  loginLink: { fontSize: 12, color: Colors.primaryDark, fontWeight: '700' },
});
