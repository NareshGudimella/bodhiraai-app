/**
 * Shared chrome for the School Admin sub-screens (forms, class detail, subjects,
 * curricula, parent links): the dark hero with a back button + title, and the
 * rounded sheet below it. Same look as AdminEditProfileScreen / the tab screens.
 */
import React, { useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity, RefreshControl, StyleProp, ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius } from '../../theme';
import { PressableScale } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { ApiError } from '../../api';
import { useT } from '../../i18n';

/** On-screen name of a role, translated (the API's `role_label` is English). */
export function useRoleLabel() {
  const { t } = useT('admin');
  return useCallback(
    (role?: string | null): string => {
      switch (role) {
        case 'student':
          return t('Student', { ctx: 'user role' });
        case 'teacher':
          return t('Teacher', { ctx: 'user role' });
        case 'parent':
          return t('Parent', { ctx: 'user role' });
        case 'admin':
          return t('School Admin', { ctx: 'user role' });
        default:
          return role ?? '';
      }
    },
    [t],
  );
}

/** Inline 422 message for a field, from an action's `errorObject`. */
export const fieldError = (err: unknown, field: string): string | undefined =>
  err instanceof ApiError ? err.fieldError(field) : undefined;

/** True when the failure was a 422 with per-field messages. */
export const hasFieldErrors = (err: unknown): boolean =>
  err instanceof ApiError && !!err.errors && Object.keys(err.errors).length > 0;

interface ShellProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  children: React.ReactNode;
  /** Pull-to-refresh, for screens that load data. */
  refreshing?: boolean;
  onRefresh?: () => void;
  right?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}

export const AdminShell: React.FC<ShellProps> = ({ title, subtitle, onBack, children, refreshing, onRefresh, right, contentStyle }) => {
  const { t } = useT('admin');
  const backLabel = t('Back');
  return (
  <View style={styles.container}>
    <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

    <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
      <SafeAreaView edges={['top']}>
        <View style={styles.topbar}>
          <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={backLabel}><Text style={styles.backIcon}>‹</Text></TouchableOpacity>
          <Text style={styles.topTitle} numberOfLines={1}>{title}</Text>
          <View style={styles.right}>{right}</View>
        </View>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </SafeAreaView>
    </LinearGradient>

    <ScrollView
      style={styles.sheet}
      contentContainerStyle={[styles.content, contentStyle]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={Colors.primary} /> : undefined}
    >
      {children}
    </ScrollView>
  </View>
  );
};

/** Single-choice chips (role / gender / teacher picker). */
export const ChipPicker: React.FC<{
  label?: string;
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (v: string) => void;
  error?: string;
}> = ({ label, options, value, onChange, error }) => (
  <View style={{ gap: 8 }}>
    {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
    <View style={styles.chipRow}>
      {options.map(o => {
        const active = o.value === value;
        return (
          <PressableScale key={o.value} onPress={() => onChange(o.value)} style={[styles.chip, active && styles.chipActive]}>
            <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{o.label}</Text>
          </PressableScale>
        );
      })}
    </View>
    {error ? <Text style={styles.err}>{error}</Text> : null}
  </View>
);

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 26, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, right: -40, opacity: 0.8 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, gap: 10 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(196,149,96,0.15)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 26, color: Colors.primary, fontWeight: '300', marginTop: -2 },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: '#F5E8D0' },
  right: { minWidth: 40, alignItems: 'flex-end' },
  subtitle: { fontSize: 12, color: 'rgba(245,232,208,0.7)', textAlign: 'center', marginTop: 10 },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -16, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 18, paddingTop: 24, paddingBottom: 40, gap: 12 },

  fieldLabel: { fontSize: 11, fontWeight: '800', color: Colors.text2, letterSpacing: 0.6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 9 },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipTxt: { fontSize: 12.5, fontWeight: '700', color: Colors.text2 },
  chipTxtActive: { color: Colors.brand },
  err: { fontSize: 12, color: Colors.danger, fontWeight: '600' },
});
