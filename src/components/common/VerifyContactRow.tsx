/**
 * not in legacy (2026-12-06): verify an email address or phone number (code sent by email / on WhatsApp).
 * Optional: nothing is blocked while unverified. Shows the value with a Verified / Not verified pill.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors, Radius } from '../../theme';
import { AccountApi, type VerifyChannel } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';
import { RESEND_SECONDS, cooldownAfter, isUnavailable, verifyErrorMessage } from '../../utils/verifyContact';

export const VerifyContactRow: React.FC<{ channel: VerifyChannel }> = ({ channel }) => {
  const { user, setUser } = useAuth();
  const { t } = useT('common');
  const isEmail = channel === 'email';
  const value = isEmail ? user?.email : user?.phone;
  const verified = isEmail ? user?.email_verified : user?.phone_verified;

  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const send = async () => {
    setError(null);
    setBusy(true);
    try {
      const sent = await AccountApi.sendVerifyCode(channel);
      setSentTo(sent.sent_to);
      setCode('');
      setCooldown(RESEND_SECONDS);
    } catch (e) {
      setCooldown(cooldownAfter(e));
      setUnavailable(isUnavailable(e));
      setError(verifyErrorMessage(e, channel));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setError(null);
    setBusy(true);
    try {
      setUser(await AccountApi.confirmVerifyCode(channel, code));
      setSentTo(null);
    } catch (e) {
      setError(verifyErrorMessage(e, channel));
    } finally {
      setBusy(false);
    }
  };

  const label = isEmail ? t('EMAIL ADDRESS') : t('MOBILE NUMBER');
  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Text style={styles.label}>{label}</Text>
        {value ? (
          <View style={[styles.pill, verified ? styles.pillOk : styles.pillNo]}>
            <Text style={[styles.pillTxt, verified ? styles.pillTxtOk : styles.pillTxtNo]}>{verified ? t('Verified', { ctx: 'contact verification status' }) : t('Not verified')}</Text>
          </View>
        ) : null}
      </View>
      {!value ? (
        <Text style={styles.hint}>{t('Add one in your profile first.')}</Text>
      ) : (
        <>
          <Text style={styles.value}>{value}</Text>
          {verified ? null : unavailable ? (
            <Text style={styles.err}>{error}</Text>
          ) : !sentTo ? (
            <>
              {isEmail ? null : <Text style={styles.hint}>{t('We’ll send a code on WhatsApp.')}</Text>}
              {error ? <Text style={styles.err} accessibilityLiveRegion="polite">{error}</Text> : null}
              <TouchableOpacity style={[styles.btn, (busy || cooldown > 0) && styles.btnOff]} disabled={busy || cooldown > 0} onPress={send} accessibilityRole="button">
                <Text style={styles.btnTxt}>{cooldown > 0 ? t('Resend in {n}s', { n: cooldown }) : t('Send code')}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.hint}>{t('Code sent to {to}.', { to: sentTo })}</Text>
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={v => { setCode(v.replace(/\D/g, '').slice(0, 6)); setError(null); }}
                placeholder="123456"
                placeholderTextColor={Colors.text2}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={6}
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
                accessibilityLabel={t('Verification code')}
              />
              {error ? <Text style={styles.err} accessibilityLiveRegion="polite">{error}</Text> : null}
              <View style={styles.row}>
                <TouchableOpacity style={[styles.btn, (busy || code.length !== 6) && styles.btnOff]} disabled={busy || code.length !== 6} onPress={confirm} accessibilityRole="button">
                  <Text style={styles.btnTxt}>{t('Verify', { ctx: 'button: confirm the code' })}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btn, styles.btnGhost, (busy || cooldown > 0) && styles.btnOff]} disabled={busy || cooldown > 0} onPress={send} accessibilityRole="button">
                  <Text style={[styles.btnTxt, styles.btnGhostTxt]}>{cooldown > 0 ? t('Resend in {n}s', { n: cooldown }) : t('Resend')}</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { marginBottom: 14, padding: 12, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 11, fontWeight: '800', color: Colors.text2 },
  value: { marginTop: 6, fontSize: 14, fontWeight: '600', color: Colors.text },
  hint: { marginTop: 6, fontSize: 12, color: Colors.text2 },
  err: { marginTop: 6, fontSize: 12, color: Colors.danger },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  pillOk: { backgroundColor: Colors.successLight },
  pillNo: { backgroundColor: Colors.primaryLight },
  pillTxt: { fontSize: 11, fontWeight: '700' },
  pillTxtOk: { color: Colors.success },
  pillTxtNo: { color: Colors.primaryDark },
  input: { marginTop: 8, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 18, letterSpacing: 4, color: Colors.text },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  btn: { marginTop: 8, alignSelf: 'flex-start', paddingHorizontal: 16, paddingVertical: 9, borderRadius: Radius.md, backgroundColor: Colors.primary },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: Colors.border },
  btnOff: { opacity: 0.5 },
  btnTxt: { fontSize: 13, fontWeight: '800', color: Colors.brand },
  btnGhostTxt: { color: Colors.text },
});
