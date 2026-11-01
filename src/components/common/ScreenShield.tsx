import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import NativeScreenShield from '../../../modules/screen-shield/src/NativeScreenShield';
import { Colors } from '../../theme';
import { useT } from '../../i18n';
import { Icon } from './Icon';

const NOTICE_MS = 4000;

/**
 * App-wide screen protection (security: not in legacy).
 *
 * - Android: MainActivity sets FLAG_SECURE, so screenshots, recordings and the
 *   recents thumbnail are blank. Nothing to do here.
 * - iOS can't block capture. While the screen is recorded, mirrored or shown
 *   over AirPlay (`UIScreen.isCaptured`) the whole UI is covered; after a
 *   screenshot a short notice is shown. Native side: modules/screen-shield.
 *
 * The cover is drawn in the tree (over every screen) and again in a Modal so it
 * also sits above any open RN modal.
 */
export const ScreenShield: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useT('common');
  const [captured, setCaptured] = useState(false);
  const [notice, setNotice] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const native = NativeScreenShield;
    if (Platform.OS !== 'ios' || !native) return;
    let alive = true;
    native
      .isCaptured()
      .then(c => {
        if (alive) setCaptured(c);
      })
      .catch(() => undefined);
    const capture = native.onCaptureChanged(c => setCaptured(c));
    const screenshot = native.onScreenshot(() => {
      setNotice(true);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      noticeTimer.current = setTimeout(() => setNotice(false), NOTICE_MS);
    });
    return () => {
      alive = false;
      capture.remove();
      screenshot.remove();
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);

  const cover = (
    <View style={styles.cover} accessibilityViewIsModal>
      <View style={styles.badge}>
        <Icon name="lock" size={30} color={Colors.primary} />
      </View>
      <Text style={styles.title}>{t('Screen recording is on')}</Text>
      <Text style={styles.body}>
        {t('Bodhira is hidden while your screen is being recorded or shared. Stop the recording to continue.')}
      </Text>
    </View>
  );

  return (
    <View style={styles.root}>
      {children}
      {notice && !captured ? (
        <View style={styles.toast} pointerEvents="none" accessibilityLiveRegion="polite">
          <Icon name="warning" size={16} color={Colors.white} />
          <Text style={styles.toastTxt}>
            {t('Screenshot taken. Lesson content is for your own study; please don’t share it.')}
          </Text>
        </View>
      ) : null}
      {captured ? (
        <>
          <View style={StyleSheet.absoluteFill}>{cover}</View>
          <Modal visible transparent={false} animationType="none" supportedOrientations={ORIENTATIONS} onRequestClose={() => undefined}>
            {cover}
          </Modal>
        </>
      ) : null}
    </View>
  );
};

const ORIENTATIONS: ('portrait' | 'landscape' | 'landscape-left' | 'landscape-right' | 'portrait-upside-down')[] = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
];

const styles = StyleSheet.create({
  root: { flex: 1 },
  cover: { flex: 1, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(196,149,96,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { color: '#fff', fontSize: 18, fontWeight: '800', textAlign: 'center' },
  body: { color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(26,10,12,0.92)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  toastTxt: { flex: 1, color: '#fff', fontSize: 13, lineHeight: 18 },
});
