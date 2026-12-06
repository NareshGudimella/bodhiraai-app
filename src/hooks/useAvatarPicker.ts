import { useCallback, useState } from 'react';
import { Alert, Linking } from 'react-native';
import ImagePicker, { type Image } from 'react-native-image-crop-picker';
import { AccountApi, ApiError } from '../api';
import { useAuth } from '../context/AuthContext';
import { Colors } from '../theme';
import { translate } from '../i18n';

// Square crop with a round mask, sized well under the API's 4 MB avatar limit.
const CROP = {
  mediaType: 'photo',
  cropping: true,
  cropperCircleOverlay: true,
  width: 512,
  height: 512,
  compressImageQuality: 0.8,
  forceJpg: true,
  cropperActiveWidgetColor: Colors.primary,
} as const;

type Source = 'camera' | 'library';

const pickerCode = (err: unknown) => (err as { code?: string } | null)?.code;

/**
 * Change the profile photo: take or choose a picture, crop it to a square with
 * a round mask, then upload it through `POST /me/profile` (multipart `avatar`)
 * and update the signed-in user.
 */
export function useAvatarPicker(name?: string) {
  const { user, setUser } = useAuth();
  const [uploading, setUploading] = useState(false);

  const upload = useCallback(
    async (image: Image) => {
      if (!user) return;
      setUploading(true);
      try {
        const updated = await AccountApi.uploadAvatar(name?.trim() || user.name, { // sign-up (2026-12-06): the account has no name yet, so the typed one
          uri: image.path,
          type: image.mime || 'image/jpeg',
          name: image.filename || 'avatar.jpg',
        });
        setUser(updated);
      } catch (err) {
        const message =
          err instanceof ApiError ? err.fieldError('avatar') ?? err.message : translate('common', 'Please try again.');
        Alert.alert(translate('common', 'Couldn’t update your photo'), message);
      } finally {
        setUploading(false);
        ImagePicker.cleanSingle(image.path).catch(() => undefined);
      }
    },
    [user, setUser, name],
  );

  const open = useCallback(
    async (source: Source) => {
      try {
        const opts = { ...CROP, cropperToolbarTitle: translate('common', 'Crop photo') };
        const image = source === 'camera' ? await ImagePicker.openCamera(opts) : await ImagePicker.openPicker(opts);
        await upload(image);
      } catch (err) {
        const code = pickerCode(err);
        if (code === 'E_PICKER_CANCELLED') return;
        if (code === 'E_NO_LIBRARY_PERMISSION' || code === 'E_NO_CAMERA_PERMISSION') {
          Alert.alert(
            source === 'camera' ? translate('common', 'Camera access is off') : translate('common', 'Photo access is off'),
            translate('common', 'Allow access in Settings to change your profile photo.'),
            [
              { text: translate('common', 'Not now'), style: 'cancel' },
              { text: translate('common', 'Open Settings'), onPress: () => { Linking.openSettings().catch(() => undefined); } },
            ],
          );
          return;
        }
        Alert.alert(translate('common', 'Couldn’t open the photo picker'), translate('common', 'Please try again.'));
      }
    },
    [upload],
  );

  /** Ask where the photo comes from, then pick, crop and upload it. */
  const changePhoto = useCallback(() => {
    if (uploading) return;
    Alert.alert(translate('common', 'Profile photo'), undefined, [
      { text: translate('common', 'Take photo'), onPress: () => { open('camera'); } },
      { text: translate('common', 'Choose from library'), onPress: () => { open('library'); } },
      { text: translate('common', 'Cancel'), style: 'cancel' },
    ]);
  }, [open, uploading]);

  return { changePhoto, uploading };
}
