import { useCallback } from 'react';
import { Alert } from 'react-native';
import { AccountApi, ApiError, type ProfileInput } from '../api';
import { useAuth } from '../context/AuthContext';
import { useAsyncAction } from './useAsyncAction';
import { translate } from '../i18n';

/**
 * Saves the edit-profile form through `POST /me/profile` (every role) and keeps
 * the signed-in user in sync. Field errors (422) come back per field; anything
 * else is a single message for a FormBanner.
 */
export function useProfileSave(onSaved: () => void) {
  const { setUser } = useAuth();
  const action = useAsyncAction();

  const save = useCallback(
    async (input: ProfileInput) => {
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
  const fieldError = (field: keyof ProfileInput) => apiError?.fieldError(field);
  // A 422 shows on its fields; other failures (network, 5xx) show as a banner.
  const bannerError = apiError?.kind === 'validation' ? null : action.error;

  return { save, saving: action.submitting, fieldError, bannerError };
}
