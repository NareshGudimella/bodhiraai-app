/**
 * School Admin · Edit profile: photo, name and phone, saved through
 * POST /me/profile. Email is shown but not editable (the API doesn't change it).
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity, ActivityIndicator } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../theme';
import { Button } from '../../components/common/Button';
import { VerifyContactRow } from '../../components/common/VerifyContactRow';
import { NameField, EmailField, PhoneField } from '../../components/common/AuthField';
import { Entrance } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { useAuth } from '../../context/AuthContext';
import { useProfileSave } from '../../hooks/useProfileSave';
import { FormBanner } from '../../components/common/FormBanner';
import { Avatar } from '../../components/common/Avatar';
import { useAvatarPicker } from '../../hooks/useAvatarPicker';
import { useT } from '../../i18n';
import { LIMITS } from '../../utils/inputLimits';

export const AdminEditProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const { t } = useT('admin');
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const { changePhoto, uploading } = useAvatarPicker();
  const { save: saveProfile, saving, fieldError, bannerError } = useProfileSave(() => navigation.goBack());

  const save = () => saveProfile({ name: name.trim(), phone: phone.trim() || null });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <View style={styles.topbar}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Back')}><Text style={styles.backIcon}>‹</Text></TouchableOpacity>
            <Text style={styles.topTitle}>{t('Edit profile')}</Text>
            <View style={{ width: 40 }} />
          </View>
          <Entrance index={0} style={styles.avatarWrap}>
            <View>
              <Avatar uri={user?.avatar} name={name || user?.name} style={styles.avatar} textStyle={styles.avatarText} />
              {uploading && (
                <View style={styles.avatarBusy}><ActivityIndicator color={Colors.white} /></View>
              )}
            </View>
            <TouchableOpacity style={styles.editAvatar} activeOpacity={0.8} onPress={changePhoto} disabled={uploading}>
              <Text style={styles.editAvatarTxt}>{uploading ? t('Uploading…') : user?.avatar ? t('Change photo') : t('Add photo')}</Text>
            </TouchableOpacity>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView style={styles.sheet} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {bannerError ? <FormBanner message={bannerError} /> : null}
        <NameField label={t('FULL NAME')} value={name} onChangeText={setName} placeholder={t('Your name')} maxLength={LIMITS.nameProfile} error={fieldError('name')} />
        <EmailField label={t('EMAIL ADDRESS')} value={user?.email ?? ''} editable={false} placeholder="admin@school.edu" />
        <PhoneField label={t('MOBILE NUMBER')} value={phone} onChangeText={setPhone} placeholder="98765 43210" error={fieldError('phone')} />
        <VerifyContactRow channel="email" />
        <VerifyContactRow channel="phone" />

        <Button label={saving ? t('Saving…') : t('Save changes')} variant="primary" onPress={save} loading={saving} style={{ marginTop: 20 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 26, alignItems: 'center', overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -70, alignSelf: 'center', opacity: 0.8 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingTop: 4 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(196,149,96,0.15)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 26, color: Colors.primary, fontWeight: '300', marginTop: -2 },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#F5E8D0' },
  avatarWrap: { alignItems: 'center', marginTop: 14 },
  avatar: { width: 84, height: 84, borderRadius: 27, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(196,149,96,0.4)' },
  avatarText: { fontSize: 30, fontWeight: '900', color: Colors.brand },
  editAvatar: { marginTop: 10, backgroundColor: 'rgba(245,232,208,0.08)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  editAvatarTxt: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  avatarBusy: { ...StyleSheet.absoluteFill, borderRadius: 27, backgroundColor: 'rgba(26,10,12,0.55)', alignItems: 'center', justifyContent: 'center' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -16, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 18, paddingTop: 24, paddingBottom: 40 },
});
