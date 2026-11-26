import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import NativeScreenShield from '../../modules/screen-shield/src/NativeScreenShield';

/** iOS: true while the screen is recorded, mirrored or on AirPlay (`UIScreen.isCaptured`). Always false elsewhere. */
export function useScreenCaptured(): boolean {
  const [captured, setCaptured] = useState(false);
  useEffect(() => {
    const native = NativeScreenShield;
    if (Platform.OS !== 'ios' || !native) return;
    let alive = true;
    native
      .isCaptured()
      .then(c => alive && setCaptured(c))
      .catch(() => undefined);
    const sub = native.onCaptureChanged(setCaptured);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return captured;
}
