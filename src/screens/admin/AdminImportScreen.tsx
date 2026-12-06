/**
 * (2026-11-29) School Admin · Bulk student import. The app has no file picker, so
 * this explains the import and opens the signed-in website's import page
 * (POST /admin/imports/students/check, then /admin/imports/students, run there).
 * Institution admins and branch managers.
 */
import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { Entrance } from '../../components/common/anim';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { openWebPage } from '../../api';
import { AdminShell } from './AdminShell';
import { useT } from '../../i18n';

export const AdminImportScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('admin');
  const steps = [
    t('Download the template on the website and fill in one student per row.'),
    t('Upload the file. BODHIRA AI checks every row first and shows what will be created and any problems.'),
    t('Confirm to create the accounts, within your student seats.'),
  ];
  return (
    <AdminShell title={t('Import students')} onBack={() => navigation.goBack()}>
      <Entrance index={0} style={styles.card}>
        <Text style={styles.lead}>{t('Add many students at once from a spreadsheet saved as CSV. The import runs on the website, where you can pick the file.')}</Text>
        {steps.map((s, i) => (
          <View key={s} style={styles.step}>
            <Text style={styles.num}>{i + 1}</Text>
            <Text style={styles.stepTxt}>{s}</Text>
          </View>
        ))}
      </Entrance>
      <Button label={t('Open the import on the website')} variant="primary" icon={<Icon name="upload" size={15} color={Colors.brand} />} onPress={() => openWebPage('/app/students/import')} />
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  card: { gap: 12, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 14, ...Shadow.sm },
  lead: { fontSize: 13, color: Colors.text, lineHeight: 19 },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  num: { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.primaryLight, color: Colors.primaryDark, fontWeight: '900', fontSize: 12, textAlign: 'center', lineHeight: 22 },
  stepTxt: { flex: 1, fontSize: 12.5, color: Colors.text2, lineHeight: 18 },
});
