/**
 * Teacher · Schedule live class — POST /teacher/live-classes via
 * TeacherApi.scheduleLiveClass(); audience choices from
 * GET /teacher/live-classes/scopes (TeacherApi.liveScopes()). 422 field errors
 * show inline. Date and time are typed (YYYY-MM-DD / HH:MM, device local time).
 */
import React, { useState } from 'react';
import { View, Text, ScrollView, Alert } from 'react-native';
import { Button } from '../../components/common/Button';
import { AuthField, NumberField } from '../../components/common/AuthField';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { TeacherApi } from '../../api';
import type { ScheduleLiveClassInput } from '../../api/endpoints/teacher';
import { TeacherScreen, ChoiceRow, FieldLabel, kit, fieldErr, ymd } from './teacherKit';
import { useT } from '../../i18n';
import { LIMITS, checkDate, checkInt, checkHttpsUrl, maxLen, required } from '../../utils/inputLimits';

type Scope = ScheduleLiveClassInput['scope_type'];
type Provider = ScheduleLiveClassInput['provider'];

/** Local "YYYY-MM-DD" + "HH:MM" -> ISO instant, or null when malformed. */
function toIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;
  const when = new Date(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  return isNaN(when.getTime()) ? null : when.toISOString();
}

export const TeacherScheduleLiveClassScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('teacher');
  const scopes = useApi(signal => TeacherApi.liveScopes(signal), []);
  const submit = useAsyncAction();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<Scope>('class');
  const [classId, setClassId] = useState<number | null>(null);
  const [syllabusId, setSyllabusId] = useState<number | null>(null);
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [date, setDate] = useState(ymd(new Date()));
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState('45');
  const [provider, setProvider] = useState<Provider>('jitsi');
  const [url, setUrl] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const [local, setLocal] = useState<Record<string, string>>({});
  const e = (f: string) => local[f] ?? fieldErr(submit.errorObject, f);
  const classes = scopes.data?.classes ?? [];
  const syllabi = scopes.data?.syllabi ?? [];
  // Optional subject: those taught in the chosen class, or every subject you teach for other audiences.
  const allSubjects = scopes.data?.subjects ?? [];
  const subjects =
    scope === 'class' && classId != null
      ? allSubjects.filter(s => s.class_id === classId)
      : allSubjects.filter((s, i) => allSubjects.findIndex(o => o.id === s.id) === i);
  const subjectChoice = subjectId != null && subjects.some(s => s.id === subjectId) ? subjectId : null;

  const onSubmit = async () => {
    setLocalError(null);
    const found: Record<string, string> = {};
    const checks: [string, string | null][] = [
      ['title', required(title) ?? maxLen(title.trim(), LIMITS.liveTitle)],
      ['description', maxLen(description.trim(), LIMITS.liveDescription)],
      ['scheduled_at', checkDate(date)],
      ['duration_min', checkInt(duration, LIMITS.durationMin.min, LIMITS.durationMin.max)],
      ['meeting_url', provider === 'external' ? checkHttpsUrl(url, LIMITS.meetingUrl) : null],
    ];
    checks.forEach(([f, m]) => { if (m) found[f] = m; });
    setLocal(found);
    if (Object.keys(found).length) return;
    const iso = toIso(date, time);
    if (!iso) { setLocalError(t('Enter the date as YYYY-MM-DD and the time as HH:MM (24 hour).')); return; }
    const res = await submit.run(() =>
      TeacherApi.scheduleLiveClass({
        title: title.trim(),
        scope_type: scope,
        scheduled_at: iso,
        duration_min: Number(duration),
        provider,
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(subjectChoice != null ? { subject_id: subjectChoice } : {}),
        ...(scope === 'class' && classId != null ? { class_id: classId } : {}),
        ...(scope === 'syllabus' && syllabusId != null ? { syllabus_id: syllabusId } : {}),
        ...(provider === 'external' && url.trim() ? { meeting_url: url.trim() } : {}),
      }),
    );
    if (res) {
      Alert.alert(t('Live class scheduled'), res.title, [{ text: t('OK'), onPress: () => navigation.goBack() }]);
    }
  };

  const fields = ['title', 'description', 'scope_type', 'class_id', 'syllabus_id', 'scheduled_at', 'subject_id', 'duration_min', 'provider', 'meeting_url'];
  const generic = localError ?? (submit.error && !Object.keys(local).length && !fields.some(f => e(f)) ? submit.error : null);

  return (
    <TeacherScreen title={t('Schedule live class')} onBack={() => navigation.goBack()}>
      {scopes.loading && !scopes.data ? (
        <LoadingState />
      ) : scopes.error && !scopes.data ? (
        <ErrorState message={scopes.error} onRetry={scopes.refetch} />
      ) : (
        <ScrollView contentContainerStyle={kit.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <AuthField label={t('TITLE')} icon="video" value={title} onChangeText={setTitle} placeholder={t('e.g. Algebra revision')} maxLength={LIMITS.liveTitle} autoCapitalize="sentences" autoCorrect error={e('title')} />
          <AuthField label={t('DESCRIPTION (OPTIONAL)')} icon="edit" value={description} onChangeText={setDescription} multiline maxLength={LIMITS.liveDescription} autoCorrect error={e('description')} />

          <FieldLabel error={e('scope_type')}>{t('AUDIENCE', { ctx: 'who a live class is for' })}</FieldLabel>
          <ChoiceRow<Scope>
            choices={[{ value: 'class', label: t('A class', { ctx: 'live class audience: one section of students' }) }, { value: 'syllabus', label: t('A syllabus', { ctx: 'live class audience: every student on a syllabus' }) }, { value: 'school', label: t('Whole school', { ctx: 'live class audience' }) }]}
            value={scope}
            onChange={setScope}
          />
          {scope === 'class' && (
            <>
              <FieldLabel error={e('class_id')}>{t('CLASS', { ctx: 'a section of students, e.g. 10-A' })}</FieldLabel>
              {classes.length === 0 ? <Text style={kit.muted}>{t('No classes assigned to you.')}</Text> : (
                <ChoiceRow choices={classes.map(c => ({ value: c.id, label: c.label }))} value={classId} onChange={setClassId} />
              )}
            </>
          )}
          {scope === 'syllabus' && (
            <>
              <FieldLabel error={e('syllabus_id')}>{t('SYLLABUS', { ctx: 'curriculum, e.g. CBSE Grade 10' })}</FieldLabel>
              {syllabi.length === 0 ? <Text style={kit.muted}>{t('No active syllabi.')}</Text> : (
                <ChoiceRow choices={syllabi.map(s => ({ value: s.id, label: s.name }))} value={syllabusId} onChange={setSyllabusId} />
              )}
            </>
          )}

          {subjects.length > 0 && (
            <>
              <FieldLabel error={e('subject_id')}>{t('SUBJECT (OPTIONAL)')}</FieldLabel>
              <ChoiceRow<number>
                choices={subjects.map(s => ({ value: s.id, label: s.name }))}
                value={subjectChoice}
                onChange={v => setSubjectId(v === subjectChoice ? null : v)}
              />
            </>
          )}

          <AuthField label={t('DATE (YYYY-MM-DD)')} icon="calendar" value={date} onChangeText={setDate} maxLength={LIMITS.date} keyboardType="numbers-and-punctuation" autoCapitalize="none" error={e('scheduled_at')} />
          <AuthField label={t('START TIME (HH:MM, 24 HOUR)')} icon="clock" value={time} onChangeText={setTime} maxLength={5} placeholder="16:30" keyboardType="numbers-and-punctuation" autoCapitalize="none" />
          <NumberField label={t('DURATION (MINUTES)')} icon="clock" value={duration} onChangeText={setDuration} maxLength={3} error={e('duration_min')} />

          <FieldLabel error={e('provider')}>{t('MEETING', { ctx: 'where the live class takes place: video call provider' })}</FieldLabel>
          <ChoiceRow<Provider>
            choices={[{ value: 'jitsi', label: t('BODHIRA AI (Jitsi)', { ctx: 'built-in video call option' }) }, { value: 'external', label: t('External link', { ctx: 'video call option: your own meeting link, e.g. Zoom' }) }]}
            value={provider}
            onChange={setProvider}
          />
          {provider === 'external' && (
            <AuthField label={t('MEETING LINK')} icon="video" value={url} onChangeText={setUrl} maxLength={LIMITS.meetingUrl} placeholder="https://" keyboardType="url" autoCapitalize="none" error={e('meeting_url')} />
          )}

          {generic ? <Text style={kit.errorText}>{generic}</Text> : null}
          <View style={{ marginTop: 8 }}>
            <Button label={submit.submitting ? t('Scheduling…') : t('Schedule class', { ctx: 'button: create the live class' })} variant="primary" loading={submit.submitting} onPress={onSubmit} />
          </View>
        </ScrollView>
      )}
    </TeacherScreen>
  );
};
