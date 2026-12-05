import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { PremiumTabBar } from '../components/common/PremiumTabBar';
import { useT } from '../i18n';

import { ParentHomeScreen }       from '../screens/parent/ParentHomeScreen';
import { ParentChildScreen }      from '../screens/parent/ParentChildScreen';
import { ParentAttendanceScreen } from '../screens/parent/ParentAttendanceScreen';
import { ParentReportsScreen }    from '../screens/parent/ParentReportsScreen';
import { ParentProfileScreen }    from '../screens/parent/ParentProfileScreen';
import { ParentEditProfileScreen } from '../screens/parent/ParentEditProfileScreen';
import { ParentNotificationsScreen } from '../screens/parent/ParentNotificationsScreen';
import { ParentAssignmentsScreen } from '../screens/parent/ParentAssignmentsScreen';
import { ParentProgressScreen } from '../screens/parent/ParentProgressScreen';
import { ParentNotesScreen } from '../screens/parent/ParentNotesScreen';
import { ParentClassScreen } from '../screens/parent/ParentClassScreen';
import { ParentChildProvider } from '../screens/parent/ParentChildContext';
import { ChatListScreen }         from '../screens/student/ChatListScreen';
import { ChatThreadScreen }       from '../screens/student/ChatThreadScreen';
import { LanguageScreen }         from '../screens/student/LanguageScreen';
import { SecurityScreen } from '../screens/misc/SecurityScreen';
import { ChangePasswordScreen } from '../screens/student/ChangePasswordScreen';

// ── Parent tabs ───────────────────────────────────────────────────────────────
const Tab = createBottomTabNavigator();

const ParentTabs = () => {
  const { t } = useT('common');
  return (
    <Tab.Navigator
      tabBar={props => <PremiumTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="PHome"       component={ParentHomeScreen}       options={{ tabBarLabel: t('Dashboard', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="PChild"      component={ParentChildScreen}      options={{ tabBarLabel: t('My Child', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="PAttendance" component={ParentAttendanceScreen} options={{ tabBarLabel: t('Attendance', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="PReports"    component={ParentReportsScreen}    options={{ tabBarLabel: t('Reports', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="PMessages"   component={ChatListScreen}         options={{ tabBarLabel: t('Messages', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="PProfile"    component={ParentProfileScreen}    options={{ tabBarLabel: t('Profile', { ctx: 'bottom tab' }) }} />
    </Tab.Navigator>
  );
};

// ── Parent stack (tabs + profile sub-screens) ────────────────────────────────
const Stack = createNativeStackNavigator();

export const ParentNavigator = () => (
  <ParentChildProvider>
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ParentTabs" component={ParentTabs} />
      <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
      <Stack.Screen name="ParentEditProfile" component={ParentEditProfileScreen} />
      <Stack.Screen name="ParentNotifications" component={ParentNotificationsScreen} />
      <Stack.Screen name="ParentAssignments" component={ParentAssignmentsScreen} />
      {/* 2026-11-29: child Progress and Class & teachers, as the web child tabs. */}
      <Stack.Screen name="ParentProgress" component={ParentProgressScreen} />
      <Stack.Screen name="ParentClass" component={ParentClassScreen} />
      {/* not in legacy (2026-12-05): the child's study notes. */}
      <Stack.Screen name="ParentNotes" component={ParentNotesScreen} />
      <Stack.Screen name="Language" component={LanguageScreen} />
      <Stack.Screen name="Security" component={SecurityScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
    </Stack.Navigator>
  </ParentChildProvider>
);
