/** Validators mirror the API's rules (docs/input-limits.md); no network. */
import React from 'react';
import { TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { LIMITS, charCount, checkDate, checkDob, checkEmail, checkHttpsUrl, checkInt, checkNewPassword, checkOtp, checkPhone, isEmail, isPhone, passwordRules, phoneDigits, required } from '../src/utils/inputLimits';
import { validateLoginIdentifier, validateName } from '../src/utils/validation';
import { validateProfile } from '../src/hooks/useProfileSave';
import { IdentifierField, PasswordField, PhoneField } from '../src/components/common/AuthField';
import { LanguageProvider } from '../src/context/LanguageContext';

describe('validators', () => {
  it('phone is exactly 10 digits', () => {
    expect(isPhone('9876543210')).toBe(true);
    expect(isPhone('98765432100')).toBe(false);
    expect(isPhone('987654321')).toBe(false);
    expect(isPhone('+919876543210')).toBe(false);
    expect(isPhone('98765 4321')).toBe(false);
    expect(checkPhone('', { required: false })).toBeNull();
    expect(checkPhone('')).not.toBeNull();
    expect(phoneDigits('+91 (98765) 43210-99')).toBe('9198765432');
  });
  it('email, required, names', () => {
    expect(isEmail('a@b.co')).toBe(true);
    expect(isEmail('a@b')).toBe(false);
    expect(checkEmail(`${'a'.repeat(160)}@x.com`)).not.toBeNull();
    expect(required('  ')).not.toBeNull();
    expect(validateName('   ')).not.toBeNull();
    expect(validateName(' A1 ')).toBeNull(); // non-empty only, no letters-only rule
  });
  it('new passwords need 6+, upper, lower, digit and symbol', () => {
    expect(checkNewPassword('')).not.toBeNull();
    expect(checkNewPassword('Ab1!')).not.toBeNull(); // too short
    expect(checkNewPassword('abcdef1!')).not.toBeNull(); // no uppercase
    expect(checkNewPassword('ABCDEF1!')).not.toBeNull(); // no lowercase
    expect(checkNewPassword('Abcdef!!')).not.toBeNull(); // no digit
    expect(checkNewPassword('Abcdef12')).not.toBeNull(); // no symbol
    expect(checkNewPassword('Abc12!')).toBeNull();
    expect(checkNewPassword(`Aa1!${'a'.repeat(124)}`)).toBeNull(); // 128
    expect(checkNewPassword(`Aa1!${'a'.repeat(125)}`)).not.toBeNull(); // 129
    expect(passwordRules('Abc12!').every(r => r.ok)).toBe(true);
    expect(passwordRules('abc').filter(r => !r.ok).map(r => r.key)).toEqual(['len', 'upper', 'digit', 'symbol']);
  });
  it('otp, numbers, dates, urls', () => {
    expect(checkOtp('123456', 6)).toBeNull();
    expect(checkOtp('12345', 6)).not.toBeNull();
    expect(checkOtp('12a456', 6)).not.toBeNull();
    expect(checkInt('1000', 1, 1000)).toBeNull();
    expect(checkInt('1001', 1, 1000)).not.toBeNull();
    expect(checkInt('0', 1, 1000)).not.toBeNull();
    expect(checkDate('2026-02-30')).not.toBeNull();
    expect(checkDate('2026-02-28')).toBeNull();
    expect(checkDob('1899-12-31')).not.toBeNull();
    expect(checkDob('2999-01-01')).not.toBeNull();
    expect(checkHttpsUrl('http://x.com', 500)).not.toBeNull();
    expect(checkHttpsUrl('https://x.com/a', 500)).toBeNull();
  });
  it('counts code points like the API', () => {
    expect(charCount('a😀')).toBe(2);
  });
});

describe('forms', () => {
  it('profile form rejects an over-long name and a bad phone', () => {
    const errs = validateProfile({ name: 'a'.repeat(LIMITS.nameProfile + 1), phone: '12345' });
    expect(errs.name).toBeTruthy();
    expect(errs.phone).toBeTruthy();
    expect(validateProfile({ name: 'Asha', phone: null })).toEqual({});
  });
  it('login identifier rejects an over-long value', () => {
    expect(validateLoginIdentifier('a'.repeat(LIMITS.identifier + 1))).toBeTruthy();
    expect(validateLoginIdentifier('asha_01')).toBeNull();
    expect(validateLoginIdentifier('+91 98765 43210')).toBeNull(); // sign-in stays lenient
  });
  it('fields cap what can be typed', () => {
    let r!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      r = ReactTestRenderer.create(
        <LanguageProvider>
          <IdentifierField label="id" value="" onChangeText={() => {}} />
          <PasswordField label="pw" value="" onChangeText={() => {}} />
          <PasswordField label="new" newPassword value="" onChangeText={() => {}} />
          <PhoneField label="ph" value="" onChangeText={() => {}} />
        </LanguageProvider>,
      );
    });
    expect(r.root.findAllByType(TextInput).map(i => i.props.maxLength)).toEqual([190, 255, 128, 10]);
  });
});
