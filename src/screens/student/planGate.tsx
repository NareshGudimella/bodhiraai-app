/**
 * Plan-based upgrade prompts (2026-11-29), as on the web (upgrade-card.tsx): an
 * Individual Basic student still sees the AI tutor and PDF report, marked Premium;
 * using them offers the upgrade. School students have everything.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Alert } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { Chip } from '../../components/common/Chip';
import { Icon, IconName } from '../../components/common/Icon';
import { useApi } from '../../hooks/useApi';
import { ApiError, StudentApi, downloadStudentReport } from '../../api';
import { isPlanUpgrade } from './studentExtras';
import type { StudentFeatures } from '../../api/endpoints/student';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';

export type PlanFeature = 'aiTutor' | 'pdfDownloads';
export type UpgradeReason = 'ai' | 'pdf';

/** `locked(f)` is true only when an individual student's plan is known to lack `f`. */
export function usePlanFeatures() {
  const { isB2C } = useAuth();
  const res = useApi<StudentFeatures | null>(
    signal => (isB2C ? StudentApi.features(signal).catch(() => null) : Promise.resolve(null)),
    [isB2C],
  );
  const f = res.data;
  return { features: f, loading: isB2C && res.loading, locked: (k: PlanFeature) => !!f && !f[k] };
}

const PLAN_NAMES: Record<string, string> = {
  individual_basic: 'Individual Basic',
  individual_premium: 'Individual Premium',
  trial: 'Free trial',
};

/** The small gold "Premium" label next to a locked feature. */
export const PremiumTag: React.FC = () => {
  const { t } = useT('student');
  return <Chip label={t('Premium', { ctx: 'label on a feature the plan does not include' })} variant="gold" small />;
};

export const UpgradeCard: React.FC<{ reason: UpgradeReason; plan?: string | null; onUpgrade: () => void }> = ({ reason, plan, onUpgrade }) => {
  const { t } = useT('student');
  const icon: IconName = reason === 'ai' ? 'robot' : 'pdf';
  const title = reason === 'ai' ? t('Ask the AI tutor anything') : t('Download your report card');
  const body =
    reason === 'ai'
      ? t('Get step-by-step help with any lesson, any time. The AI tutor is part of Individual Premium.')
      : t('Your progress report as a PDF is part of Individual Premium.');
  const perks = [t('Unlimited questions to the AI tutor'), t('Downloadable PDFs and your report card'), t('Priority support')];
  const planName = plan ? PLAN_NAMES[plan] ?? plan : null;
  return (
    <View style={styles.card}>
      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.top}>
        <Text style={styles.eyebrow}>{t('✦ INDIVIDUAL PREMIUM')}</Text>
        <View style={styles.titleRow}>
          <Icon name={icon} size={26} color={Colors.primary} />
          <Text style={styles.title}>{title}</Text>
        </View>
        <Text style={styles.body}>{body}</Text>
        {planName ? <Text style={styles.plan}>{t('Your plan: {plan}', { plan: planName })}</Text> : null}
      </LinearGradient>
      <View style={styles.bottom}>
        {perks.map(p => (
          <View key={p} style={styles.perk}>
            <Icon name="checkmark" size={14} color={Colors.success} />
            <Text style={styles.perkTxt}>{p}</Text>
          </View>
        ))}
        <Button label={t('Upgrade to Premium →')} onPress={onUpgrade} style={styles.cta} />
      </View>
    </View>
  );
};

/** The same card in a sheet, for a feature refused on use (for example the PDF report). */
export const UpgradeModal: React.FC<{ visible: boolean; reason: UpgradeReason; plan?: string | null; onClose: () => void; onUpgrade: () => void }> = ({
  visible,
  reason,
  plan,
  onClose,
  onUpgrade,
}) => {
  const { t } = useT('student');
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <UpgradeCard reason={reason} plan={plan} onUpgrade={onUpgrade} />
        <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button">
          <Text style={styles.closeTxt}>{t('Not now')}</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
};

/**
 * The progress report (PDF) button's behaviour: download, or the upgrade sheet when the
 * plan has no PDF downloads (known up front, or refused with 403 plan_upgrade_required).
 * Render `modal` once in the screen.
 */
export function useReportDownload(navigation: { navigate: (screen: string) => void }) {
  const { t } = useT('student');
  const gate = usePlanFeatures();
  const [busy, setBusy] = useState(false);
  const [upgrade, setUpgrade] = useState(false);
  const locked = gate.locked('pdfDownloads');
  const open = async () => {
    if (busy) return;
    if (locked) return setUpgrade(true);
    setBusy(true);
    try {
      await downloadStudentReport();
    } catch (err) {
      if (isPlanUpgrade(err)) setUpgrade(true);
      else Alert.alert(t('Couldn’t get your report'), err instanceof ApiError ? err.message : t('Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const modal = (
    <UpgradeModal
      visible={upgrade}
      reason="pdf"
      plan={gate.features?.plan}
      onClose={() => setUpgrade(false)}
      onUpgrade={() => { setUpgrade(false); navigation.navigate('Subscription'); }}
    />
  );
  return { busy, open, locked, modal };
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.card, borderRadius: Radius.xl, borderWidth: 1, borderColor: Colors.border2, overflow: 'hidden', ...Shadow.md },
  top: { padding: 20, gap: 8 },
  eyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.6, color: Colors.primary },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 19, fontWeight: '900', color: '#F5E8D0' },
  body: { fontSize: 13, lineHeight: 19, color: 'rgba(245,232,208,0.8)' },
  plan: { fontSize: 11.5, fontWeight: '700', color: 'rgba(245,232,208,0.65)' },
  bottom: { padding: 18, gap: 8 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  perkTxt: { fontSize: 13, color: Colors.text2 },
  cta: { marginTop: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  close: { alignSelf: 'center', padding: 14 },
  closeTxt: { color: '#F5E8D0', fontSize: 14, fontWeight: '700' },
});
