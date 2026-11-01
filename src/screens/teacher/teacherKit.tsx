/**
 * Shared building blocks for the teacher sub-screens (attendance, assignments,
 * quiz analytics, live classes): the back-header scaffold, a single-choice chip
 * row and a few small helpers. Presentation only.
 */
import React from 'react';
import { View, Text, StyleSheet, StatusBar } from 'react-native';
import { Colors, Radius } from '../../theme';
import { GradientHeader } from '../../components/common/GradientHeader';
import { PressableScale } from '../../components/common/anim';
import { ApiError } from '../../api';

export const TeacherScreen: React.FC<{
  title: string;
  subtitle?: string;
  onBack: () => void;
  children: React.ReactNode;
  headerChildren?: React.ReactNode;
}> = ({ title, subtitle, onBack, children, headerChildren }) => (
  <View style={kit.container}>
    <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />
    <GradientHeader title={title} subtitle={subtitle} showBack onBack={onBack}>
      {headerChildren}
    </GradientHeader>
    {children}
  </View>
);

export interface Choice<T> { value: T; label: string }

/** Single-choice chip row (same look as the class chips on the Students tab). */
export function ChoiceRow<T extends string | number>({
  choices,
  value,
  onChange,
}: {
  choices: Choice<T>[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <View style={kit.choiceWrap}>
      {choices.map(c => {
        const active = c.value === value;
        return (
          <PressableScale key={String(c.value)} onPress={() => onChange(c.value)} style={[kit.choice, active && kit.choiceActive]}>
            <Text style={[kit.choiceTxt, active && kit.choiceTxtActive]}>{c.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

export const FieldLabel: React.FC<{ children: string; error?: string | null }> = ({ children, error }) => (
  <View>
    <Text style={kit.fieldLabel}>{children}</Text>
    {error ? <Text style={kit.fieldError}>{error}</Text> : null}
  </View>
);

/** First 422 error for `field`, if the failed action was a validation error. */
export const fieldErr = (e: unknown, field: string): string | undefined =>
  e instanceof ApiError ? e.fieldError(field) : undefined;

const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar date as YYYY-MM-DD. */
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const shiftDay = (s: string, by: number) => {
  const [y, m, d] = s.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + by));
};
export const dayLabel = (s: string, locale?: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};
/** "Jun 6, 2026 · 10:00 AM" in the app language, from an ISO timestamp ('' when unparseable). */
export const dateTimeLoc = (iso: string | null | undefined, locale: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const date = d.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
  return `${date} · ${d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}`;
};

export const kit = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },
  muted: { fontSize: 12, color: Colors.text2, lineHeight: 18 },
  errorText: { fontSize: 12, color: Colors.danger, textAlign: 'center' },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: Colors.text2, letterSpacing: 0.6, marginBottom: 6 },
  fieldError: { fontSize: 11.5, color: Colors.danger, marginBottom: 6 },
  choiceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.full, paddingHorizontal: 14, paddingVertical: 8 },
  choiceActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  choiceTxt: { fontSize: 12.5, fontWeight: '700', color: Colors.text2 },
  choiceTxtActive: { color: Colors.brand },
  footer: { padding: 16, gap: 8, backgroundColor: Colors.white, borderTopWidth: 1, borderTopColor: Colors.border2 },
});
