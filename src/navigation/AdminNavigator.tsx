import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { PremiumTabBar } from '../components/common/PremiumTabBar';
import { useT } from '../i18n';
import type { LessonPlayback } from '../api/types';

import { AdminHomeScreen }        from '../screens/admin/AdminHomeScreen';
import { AdminUsersScreen }       from '../screens/admin/AdminUsersScreen';
import { AdminClassesScreen }     from '../screens/admin/AdminClassesScreen';
import { AdminContentScreen }     from '../screens/admin/AdminContentScreen';
import { AdminAnalyticsScreen }   from '../screens/admin/AdminAnalyticsScreen';
import { AdminProfileScreen }     from '../screens/admin/AdminProfileScreen';
import { AdminEditProfileScreen } from '../screens/admin/AdminEditProfileScreen';
import { AdminUserFormScreen }    from '../screens/admin/AdminUserFormScreen';
import { AdminUserLinksScreen }   from '../screens/admin/AdminUserLinksScreen';
import { AdminClassFormScreen }   from '../screens/admin/AdminClassFormScreen';
import { AdminClassDetailScreen } from '../screens/admin/AdminClassDetailScreen';
import { AdminSubjectsScreen }    from '../screens/admin/AdminSubjectsScreen';
import { AdminCurriculaScreen }   from '../screens/admin/AdminCurriculaScreen';
import { AdminLessonScreen }      from '../screens/admin/AdminLessonScreen';
import { AdminUserDetailScreen }  from '../screens/admin/AdminUserDetailScreen';
import { AdminSchoolScreen }      from '../screens/admin/AdminSchoolScreen';
import { AdminBillingScreen }     from '../screens/admin/AdminBillingScreen';
import { AdminBranchesScreen }    from '../screens/admin/AdminBranchesScreen';
import { AdminImportScreen }      from '../screens/admin/AdminImportScreen';
import { AdminReportsScreen }     from '../screens/admin/AdminReportsScreen';
import { NotificationsScreen }    from '../screens/student/NotificationsScreen';
import { LanguageScreen }         from '../screens/student/LanguageScreen';
import { SecurityScreen } from '../screens/misc/SecurityScreen';
import { ChangePasswordScreen } from '../screens/student/ChangePasswordScreen';

// ── Institution Admin tabs ─────────────────────────────────────────────────────────
const Tab = createBottomTabNavigator();

const AdminTabs = () => {
  const { t } = useT('common');
  return (
    <Tab.Navigator
      tabBar={props => <PremiumTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="ADash"      component={AdminHomeScreen}      options={{ tabBarLabel: t('Dashboard', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="AUsers"     component={AdminUsersScreen}     options={{ tabBarLabel: t('Users', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="AClasses"   component={AdminClassesScreen}   options={{ tabBarLabel: t('Classes', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="AContent"   component={AdminContentScreen}   options={{ tabBarLabel: t('Content', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="AAnalytics" component={AdminAnalyticsScreen} options={{ tabBarLabel: t('Analytics', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="AProfile"   component={AdminProfileScreen}   options={{ tabBarLabel: t('Profile', { ctx: 'bottom tab' }) }} />
    </Tab.Navigator>
  );
};

// ── Institution Admin stack (tabs + sub-screens) ───────────────────────────────────
export type AdminStackParamList = {
  AdminTabs: undefined;
  AdminEditProfile: undefined;
  Language: undefined;
  AdminUserForm: { role: 'student' | 'teacher' | 'parent' | 'branch_manager'; userId?: number };
  /** Parent ↔ child links of a parent or a student. */
  AdminUserLinks: { userId: number; name: string; role: 'parent' | 'student' };
  AdminClassForm: undefined;
  AdminClassDetail: { classId: number };
  /** Read-only: subjects come from the Super Admin's curricula. */
  AdminSubjects: undefined;
  AdminCurricula: undefined;
  /** Watch a lesson of the content library (no progress is saved). */
  AdminLesson: { lessonId: number; title: string; subjectName?: string | null; playback: LessonPlayback };
  /** (2026-11-29) One person's page: details, insights and actions. `role` is the account's. */
  AdminUserDetail: { userId: number; name: string; role: string };
  /** (2026-11-29) Institution admin only: contact details, plan view, branches. */
  AdminSchool: undefined;
  AdminBilling: undefined;
  AdminBranches: undefined;
  /** (2026-11-29) Bulk student import (opens the website). */
  AdminImport: undefined;
  /** not in legacy (2026-12-06): the shared notifications inbox and the reports catalogue (open on the web). */
  Notifications: undefined;
  AdminReports: undefined;
  /** 2026-11-29: password and signed-in devices (shared screens). */
  Security: undefined;
  ChangePassword: undefined;
};
const Stack = createNativeStackNavigator<AdminStackParamList>();

export const AdminNavigator = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="AdminTabs" component={AdminTabs} />
    <Stack.Screen name="AdminEditProfile" component={AdminEditProfileScreen} />
    <Stack.Screen name="AdminUserForm" component={AdminUserFormScreen} />
    <Stack.Screen name="AdminUserLinks" component={AdminUserLinksScreen} />
    <Stack.Screen name="AdminClassForm" component={AdminClassFormScreen} />
    <Stack.Screen name="AdminClassDetail" component={AdminClassDetailScreen} />
    <Stack.Screen name="AdminSubjects" component={AdminSubjectsScreen} />
    <Stack.Screen name="AdminCurricula" component={AdminCurriculaScreen} />
    <Stack.Screen name="AdminLesson" component={AdminLessonScreen} options={{ animation: 'fade' }} />
    <Stack.Screen name="AdminUserDetail" component={AdminUserDetailScreen} />
    <Stack.Screen name="AdminSchool" component={AdminSchoolScreen} />
    <Stack.Screen name="AdminBilling" component={AdminBillingScreen} />
    <Stack.Screen name="AdminBranches" component={AdminBranchesScreen} />
    <Stack.Screen name="AdminImport" component={AdminImportScreen} />
    <Stack.Screen name="Notifications" component={NotificationsScreen} />
    <Stack.Screen name="AdminReports" component={AdminReportsScreen} />
    <Stack.Screen name="Language" component={LanguageScreen} />
    <Stack.Screen name="Security" component={SecurityScreen} />
    <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
  </Stack.Navigator>
);
