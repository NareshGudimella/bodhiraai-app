import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { AccountApi, ApiError, type ProfileInput } from '../api';
import { useAuth } from '../context/AuthContext';
import { useAsyncAction } from './useAsyncAction';
import { translate } from '../i18n';
import { LIMITS, checkDob, checkPhone, maxLen, required } from '../utils/inputLimits';

/** Client-side mirror of POST /me/profile's rules (docs/input-limits.md). */
export function validateProfile(input: ProfileInput): Partial<Record<keyof ProfileInput, string>> {
  const out: Partial<Record<keyof ProfileInput, string>> = {};
  const name = required(input.name ?? '', translate('common', 'Please enter your name.')) ?? maxLen(input.name ?? '', LIMITS.nameProfile);
  if (name) out.name = name;
  const phone = checkPhone(input.phone ?? '', { required: false });
  if (phone) out.phone = phone;
  const dob = checkDob(input.dob ?? '');
  if (dob) out.dob = dob;
  return out;
}

/**
 * Saves the edit-profile form through `POST /me/profile` (every role) and keeps
 * the signed-in user in sync. Field errors (422) come back per field; anything
 * else is a single message for a FormBanner.
 */
export function useProfileSave(onSaved: () => void) {
  const { setUser } = useAuth();
  const action = useAsyncAction();
  const [local, setLocal] = useState<Partial<Record<keyof ProfileInput, string>>>({});

  const save = useCallback(
    async (input: ProfileInput) => {
      const found = validateProfile(input);
      setLocal(found);
      if (Object.keys(found).length) return;
      const updated = await action.run(() => AccountApi.updateProfile(input));
      if (!updated) return;
      setUser(updated);
      Alert.alert(translate('common', 'Saved'), translate('common', 'Your details have been updated.'), [
        { text: translate('common', 'OK'), onPress: onSaved },
      ]);
    },
    [action, setUser, onSaved],
  );

  const apiError = action.errorObject instanceof ApiError ? action.errorObject : null;
  const fieldError = (field: keyof ProfileInput) => local[field] ?? apiError?.fieldError(field);
  // A 422 shows on its fields; other failures (network, 5xx) show as a banner.
  const bannerError = apiError?.kind === 'validation' ? null : action.error;

  return { save, saving: action.submitting, fieldError, bannerError };
}
