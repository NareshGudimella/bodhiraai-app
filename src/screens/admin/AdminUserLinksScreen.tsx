/**
 * School Admin · Parent links of one user: a parent's children or a student's
 * parents. Wired to GET /admin/users/:id/links (links + who can still be
 * linked), POST /admin/users/:id/links (`student_id` on a parent, `parent_id`
 * on a student, optional `relation`) and DELETE /admin/users/:id/links/:other.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { AuthField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi } from '../../api/endpoints/admin';
import { AdminShell, fieldError } from './AdminShell';
import { useT } from '../../i18n';
import { LIMITS } from '../../utils/inputLimits';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminUserLinks'>;

const MAX_PICK = 30;

export const AdminUserLinksScreen: React.FC<Props> = ({ navigation, route }) => {
  const { userId, name, role } = route.params;
  const { t } = useT('admin');
  const isParent = role === 'parent';
  const links = useApi(signal => AdminApi.links(userId, signal), [userId]);

  const [adding, setAdding] = useState(false);
  const [find, setFind] = useState('');
  const [pickId, setPickId] = useState<number | null>(null);
  const [relation, setRelation] = useState('');
  const add = useAsyncAction();
  const remove = useAsyncAction();

  const close = () => {
    setAdding(false);
    setFind('');
    setPickId(null);
    setRelation('');
    add.reset();
  };

  const doAdd = async () => {
    if (pickId == null) return;
    const rel = relation.trim() ? { relation: relation.trim() } : {};
    const r = await add.run(() => AdminApi.link(userId, isParent ? { student_id: pickId, ...rel } : { parent_id: pickId, ...rel }));
    if (r) {
      close();
      links.refetch();
    }
  };

  const confirmRemove = (otherId: number, otherName: string) =>
    Alert.alert(
      t('Remove link?'),
      isParent
        ? t('{child} will no longer be linked to {parent}.', { child: otherName, parent: name })
        : t('{parent} will no longer be linked to {child}.', { parent: otherName, child: name }),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Remove'),
          style: 'destructive',
          onPress: async () => {
            const r = await remove.run(() => AdminApi.unlink(userId, otherId));
            if (r) links.refetch();
          },
        },
      ],
    );

  const data = links.data;
  const linkable = (data?.linkable ?? []).filter(u => u.name.toLowerCase().includes(find.trim().toLowerCase()));
  const pickError = fieldError(add.errorObject, isParent ? 'student_id' : 'parent_id');
  const relationError = fieldError(add.errorObject, 'relation');

  return (
    <AdminShell
      title={isParent ? t('Linked children') : t('Linked parents')}
      subtitle={name}
      onBack={() => navigation.goBack()}
      refreshing={links.refreshing}
      onRefresh={links.refetch}
    >
      {links.loading && !data ? (
        <LoadingState />
      ) : links.error && !data ? (
        <ErrorState message={links.error} onRetry={links.refetch} />
      ) : data ? (
        <>
          <FormBanner message={remove.error} />
          <Text style={styles.hint}>
            {isParent
              ? t('Linked children show up in this parent’s app: progress, attendance and reports.')
              : t('Linked parents can follow this student’s progress, attendance and reports in their app.')}
          </Text>

          {adding ? (
            <View style={styles.panel}>
              <FormBanner message={add.error && !pickError && !relationError ? add.error : null} />
              <AuthField
                label={isParent ? t('FIND STUDENT') : t('FIND PARENT')}
                icon="search"
                value={find}
                onChangeText={setFind}
                placeholder={t('Search by name')}
                maxLength={LIMITS.search}
                autoCapitalize="none"
              />
              {linkable.length === 0 ? (
                <Text style={styles.hint}>{isParent ? t('No other students to link.') : t('No other parents to link.')}</Text>
              ) : (
                linkable.slice(0, MAX_PICK).map(u => (
                  <PressableScale
                    key={u.id}
                    onPress={() => setPickId(u.id)}
                    style={[styles.pick, pickId === u.id && styles.pickActive]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: pickId === u.id }}
                  >
                    <Text style={styles.pickName}>{u.name}</Text>
                    {isParent && u.grade ? <Text style={styles.pickMeta}>{t('Grade {grade}', { grade: u.grade })}</Text> : null}
                    {!isParent && u.phone ? <Text style={styles.pickMeta}>{u.phone}</Text> : null}
                  </PressableScale>
                ))
              )}
              {linkable.length > MAX_PICK ? (
                <Text style={styles.hint}>{t('Showing {shown} of {total}. Search to narrow down.', { shown: MAX_PICK, total: linkable.length })}</Text>
              ) : null}
              {pickError ? <Text style={styles.err}>{pickError}</Text> : null}
              <AuthField
                label={t('RELATION (OPTIONAL)')}
                icon="user"
                value={relation}
                onChangeText={setRelation}
                placeholder={t('e.g. Mother')}
                maxLength={LIMITS.relation}
                error={relationError}
              />
              <Button label={t('Add link')} variant="primary" disabled={pickId == null} onPress={doAdd} loading={add.submitting} />
              <Button label={t('Cancel')} variant="ghost" onPress={close} />
            </View>
          ) : (
            <Button label={isParent ? t('Link a child') : t('Link a parent')} variant="outline" onPress={() => setAdding(true)} />
          )}

          <Text style={styles.sectionTitle}>
            {isParent ? t('Children · {n}', { n: data.links.length }) : t('Parents · {n}', { n: data.links.length })}
          </Text>
          {data.links.length === 0 ? (
            <EmptyState
              icon="group"
              title={isParent ? t('No children linked') : t('No parents linked')}
              sub={t('Links you add will appear here.')}
            />
          ) : (
            data.links.map((u, i) => (
              <Entrance key={u.id} index={i}>
                <View style={styles.row}>
                  <View style={styles.flex1}>
                    <Text style={styles.rowName}>{u.name}</Text>
                    <Text style={styles.rowMeta} numberOfLines={1}>
                      {[u.pivot?.relation, isParent && u.grade ? t('Grade {grade}', { grade: u.grade }) : null, u.phone ?? u.email].filter(Boolean).join(' · ') || '—'}
                    </Text>
                  </View>
                  <PressableScale style={styles.removeBtn} onPress={() => confirmRemove(u.id, u.name)} accessibilityRole="button">
                    <Text style={styles.removeTxt}>{t('Remove')}</Text>
                  </PressableScale>
                </View>
              </Entrance>
            ))
          )}
        </>
      ) : null}
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text, marginTop: 6 },
  hint: { fontSize: 12, color: Colors.text2, lineHeight: 18 },
  err: { fontSize: 12, color: Colors.danger, fontWeight: '600' },
  panel: { gap: 10, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 14, ...Shadow.sm },
  pick: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg, padding: 11 },
  pickActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  pickName: { fontSize: 13, fontWeight: '700', color: Colors.text },
  pickMeta: { fontSize: 11, color: Colors.text2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 11, ...Shadow.sm },
  rowName: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  rowMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  removeBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full, backgroundColor: Colors.dangerLight },
  removeTxt: { fontSize: 11, fontWeight: '800', color: Colors.danger },
});
