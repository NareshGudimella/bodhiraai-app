import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, StyleSheet, TouchableOpacity, Animated, ActivityIndicator, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';
import { Colors, Radius } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { AuthScaffold } from '../../components/common/AuthScaffold';
import { IdentifierField, PasswordField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { validateLoginIdentifier, validateRequired } from '../../utils/validation';
import { useAuth } from '../../context/AuthContext';
import { useLoginSchool } from '../../context/LoginSchoolContext';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { ApiError } from '../../api';
import { useT } from '../../i18n';
import { Env } from '../../config/env';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

/**
 * One sign-in for everyone: the API derives the role (student, teacher, parent)
 * from the credentials, so there is nothing to pick here.
 */
const ACCENT = '#C49560';
const ACCENT_DARK = '#A87840';
const ON_ACCENT = '#1A0A0C';

const HEX = /^#[0-9a-f]{6}$/i;
/** Near-black or white, whichever reads better on `hex` (WCAG relative luminance). */
const onColour = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? ON_ACCENT : '#FFFFFF';
};

export const LoginScreen: React.FC<Props> = ({ navigation }) => {
  const { login } = useAuth();
  const { t } = useT('auth');
  const { submitting, run } = useAsyncAction();

  const { school, clear: clearSchool } = useLoginSchool();
  // not in legacy (2026-12-05): an institution's sign-in link tints the screen with its colour.
  const tint = school && HEX.test(school.theme?.primary) ? school.theme.primary : null;
  const role = tint
    ? { accent: tint, accentDark: HEX.test(school!.theme.primary_dark) ? school!.theme.primary_dark : tint, onAccent: onColour(tint) }
    : { accent: ACCENT, accentDark: ACCENT_DARK, onAccent: ON_ACCENT };

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const cooldownTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const ctaScale = useRef(new Animated.Value(1)).current;

  useEffect(() => () => { if (cooldownTimer.current) clearInterval(cooldownTimer.current); }, []);

  const startCooldown = (seconds: number) => {
    setCooldown(seconds);
    if (cooldownTimer.current) clearInterval(cooldownTimer.current);
    cooldownTimer.current = setInterval(() => {
      setCooldown(prev => {
        if (prev <= 1 && cooldownTimer.current) {
          clearInterval(cooldownTimer.current);
          cooldownTimer.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSubmit = async () => {
    setFormError(null);
    // Client-side validation first — no point hitting the API with bad input.
    const idErr = validateLoginIdentifier(identifier);
    const pwErr = validateRequired(password, t('Please enter your password.'));
    setFieldError(idErr);
    setPwError(pwErr);
    if (idErr || pwErr) return;
    await run(async () => {
      try {
        await login({ identifier: identifier.trim(), password, ...(school ? { school: school.slug } : {}) });
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.kind === 'validation') setFieldError(err.fieldError('identifier') ?? err.message);
          else if (err.code === 'account_inactive' || err.status === 403) setPaused(true);
          else if (err.kind === 'rate_limited') {
            startCooldown(err.retryAfter ?? 60);
            setFormError(t('Too many attempts — please wait before trying again.'));
          } else setFormError(err.message);
        } else {
          setFormError(t('Something went wrong. Please try again.'));
        }
        throw err;
      }
    });
  };

  const onIdentifier = useCallback((v: string) => {
    setIdentifier(v);
    setFieldError(prev => (prev ? null : prev));
  }, []);

  const onPassword = useCallback((v: string) => {
    setPassword(v);
    setPwError(prev => (prev ? null : prev));
  }, []);

  // ── 403: account paused ─────────────────────────────────────────────────────
  if (paused) {
    return (
      <AuthScaffold title={t('Account paused')} subtitle={t('Contact your school admin to reactivate your account.')} badge="pause" accent={Colors.warning} onBack={() => setPaused(false)}>
        <Button label={t('Back to sign in')} variant="outline" onPress={() => setPaused(false)} />
      </AuthScaffold>
    );
  }

  const disabled = submitting || cooldown > 0 || !identifier.trim() || !password;

  return (
    <AuthScaffold
      title={school ? school.name : t('Welcome back')}
      subtitle={school ? t('Sign in to continue to {name}', { name: school.name }) : t('Sign in to continue')}
      badge="user"
      logoUri={school?.logoUrl}
      accent={role.accent}
    >
      <View style={styles.fields}>
        <IdentifierField
          label={t('EMAIL, PHONE, OR USERNAME')}
          accent={role.accent}
          value={identifier}
          onChangeText={onIdentifier}
          onBlur={() => { if (identifier.trim()) setFieldError(validateLoginIdentifier(identifier)); }}
          placeholder={t('you@email.com or phone')}
          error={fieldError}
        />
        <PasswordField
          label={t('PASSWORD')}
          accent={role.accentDark}
          value={password}
          onChangeText={onPassword}
          placeholder="••••••••••"
          error={pwError}
        />
      </View>

      <TouchableOpacity style={styles.forgotWrap} onPress={() => navigation.navigate('ForgotPassword')}>
        <Text style={[styles.forgot, { color: role.accentDark }]}>{t('Forgot password?')}</Text>
      </TouchableOpacity>

      <FormBanner message={formError} tone={cooldown > 0 ? 'info' : 'danger'} />

      {/* Role-themed animated CTA */}
      <Animated.View style={{ transform: [{ scale: ctaScale }] }}>
        <TouchableOpacity
          activeOpacity={0.9}
          disabled={disabled}
          onPressIn={() => Animated.spring(ctaScale, { toValue: 0.97, useNativeDriver: true, friction: 8, tension: 120 }).start()}
          onPressOut={() => Animated.spring(ctaScale, { toValue: 1, useNativeDriver: true, friction: 6, tension: 120 }).start()}
          onPress={handleSubmit}
          style={[styles.cta, disabled && styles.ctaDisabled, { shadowColor: role.accent }]}
        >
          <LinearGradient colors={[role.accent, role.accentDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          {submitting ? (
            <ActivityIndicator color={role.onAccent} size="small" />
          ) : (
            <Text style={[styles.ctaText, { color: role.onAccent }]}>
              {cooldown > 0 ? t('Try again in {n}s', { n: cooldown }) : t('Sign In →')}
            </Text>
          )}
        </TouchableOpacity>
      </Animated.View>

      {/* Hidden unless phone OTP is enabled: production answers 503 otp_unavailable (not in legacy). */}
      {Env.phoneOtpLogin ? (
        <>
          <View style={styles.divider}>
            <View style={styles.divLine} />
            <Text style={styles.divText}>{t('or', { ctx: 'divider between sign-in options' })}</Text>
            <View style={styles.divLine} />
          </View>

          <Button
            label={t('Sign in with Phone OTP')}
            variant="outline"
            icon={<Icon name="phone" size={16} color={role.accentDark} />}
            onPress={() => navigation.navigate('PhoneLogin')}
          />
        </>
      ) : null}

      {school ? (
        <TouchableOpacity onPress={clearSchool} accessibilityRole="button" style={styles.signupRow}>
          <Text style={[styles.signupLink, { color: role.accentDark }]}>
            {t('Not from {name}? Use the standard sign-in', { name: school.name })}
          </Text>
        </TouchableOpacity>
      ) : (
      <View style={styles.signupRow}>
        <Text style={styles.signupText}>{t('Don’t have an account?')} </Text>
        <TouchableOpacity onPress={() => navigation.navigate('SignUp')}>
          <Text style={[styles.signupLink, { color: role.accentDark }]}>{t('Sign up free')}</Text>
        </TouchableOpacity>
      </View>
      )}
    </AuthScaffold>
  );
};

const styles = StyleSheet.create({
  selectorLabel: { fontSize: 11, color: Colors.text3, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8 },
  track: { flexDirection: 'row', backgroundColor: Colors.bg2, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 4, marginBottom: 18 },
  pill: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: Radius.md, shadowColor: '#2A0E13', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.18, shadowRadius: 6, elevation: 3 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 11 },
  segmentLabel: { fontSize: 11.5, letterSpacing: -0.1 },

  noteBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 16 },
  noteText: { fontSize: 11.5, fontWeight: '600', flex: 1, lineHeight: 16 },

  fields: { marginTop: 2 },
  forgotWrap: { alignSelf: 'flex-end', marginBottom: 14, marginTop: 2 },
  forgot: { fontSize: 11.5, fontWeight: '700' },
  formError: { fontSize: 12, color: Colors.danger, marginBottom: 12, fontWeight: '600' },

  cta: { height: 54, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: 20, shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.35, shadowRadius: 14, elevation: 5 },
  ctaDisabled: { opacity: 0.5 },
  ctaText: { fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },

  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  divLine: { flex: 1, height: 1, backgroundColor: Colors.border },
  divText: { fontSize: 11, color: Colors.text3 },
  signupRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 22 },
  signupText: { fontSize: 12, color: Colors.text2 },
  signupLink: { fontSize: 12, fontWeight: '700' },
});
