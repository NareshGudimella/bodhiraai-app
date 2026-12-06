import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { PremiumTabBar } from '../components/common/PremiumTabBar';
import { useT } from '../i18n';

import { TeacherHomeScreen }        from '../screens/teacher/TeacherHomeScreen';
import { TeacherStudentsScreen }    from '../screens/teacher/TeacherStudentsScreen';
import { TeacherContentScreen }     from '../screens/teacher/TeacherContentScreen';
import { TeacherReportsScreen }     from '../screens/teacher/TeacherReportsScreen';
import { TeacherProfileScreen }     from '../screens/teacher/TeacherProfileScreen';
import { TeacherEditProfileScreen } from '../screens/teacher/TeacherEditProfileScreen';
import { TeacherAttendanceScreen }       from '../screens/teacher/TeacherAttendanceScreen';
import { TeacherCreateAssignmentScreen } from '../screens/teacher/TeacherCreateAssignmentScreen';
import { TeacherAssignmentDetailScreen } from '../screens/teacher/TeacherAssignmentDetailScreen';
import { TeacherQuizAnalyticsScreen }    from '../screens/teacher/TeacherQuizAnalyticsScreen';
import { TeacherGradingScreen }          from '../screens/teacher/TeacherGradingScreen';
import { TeacherStudentsOverviewScreen } from '../screens/teacher/TeacherStudentsOverviewScreen';
import { TeacherAttendanceOverviewScreen } from '../screens/teacher/TeacherAttendanceOverviewScreen';
import { TeacherClassReportScreen }      from '../screens/teacher/TeacherClassReportScreen';
import { TeacherWebOnlyScreen }          from '../screens/teacher/TeacherWebOnlyScreen';
import { TeacherStudentFormScreen }     from '../screens/teacher/TeacherStudentFormScreen';
import { TeacherStudentDetailScreen }   from '../screens/teacher/TeacherStudentDetailScreen';
import { TeacherNotesScreen }           from '../screens/teacher/TeacherNotesScreen';
import { NotificationsScreen }          from '../screens/student/NotificationsScreen';
import { ChatListScreen }           from '../screens/student/ChatListScreen';
import { ChatThreadScreen }         from '../screens/student/ChatThreadScreen';
import { LanguageScreen }           from '../screens/student/LanguageScreen';
import { SecurityScreen } from '../screens/misc/SecurityScreen';
import { ChangePasswordScreen } from '../screens/student/ChangePasswordScreen';

// ── Teacher tabs ──────────────────────────────────────────────────────────────
const Tab = createBottomTabNavigator();

const TeacherTabs = () => {
  const { t } = useT('common');
  return (
    <Tab.Navigator
      tabBar={props => <PremiumTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Dashboard"      component={TeacherHomeScreen}     options={{ tabBarLabel: t('Dashboard', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="Students"       component={TeacherStudentsScreen} options={{ tabBarLabel: t('Students', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="Content"        component={TeacherContentScreen}  options={{ tabBarLabel: t('Content', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="Reports"        component={TeacherReportsScreen}  options={{ tabBarLabel: t('Reports', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="Messages"       component={ChatListScreen}        options={{ tabBarLabel: t('Messages', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="TeacherProfile" component={TeacherProfileScreen}  options={{ tabBarLabel: t('Profile', { ctx: 'bottom tab' }) }} />
    </Tab.Navigator>
  );
};

// ── Teacher stack (tabs + profile and teaching sub-screens) ───────────────────────────────
const Stack = createNativeStackNavigator();

export const TeacherNavigator = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="TeacherTabs" component={TeacherTabs} />
    <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
    <Stack.Screen name="TeacherEditProfile" component={TeacherEditProfileScreen} />
    <Stack.Screen name="Language" component={LanguageScreen} />
    <Stack.Screen name="TeacherAttendance" component={TeacherAttendanceScreen} />
    <Stack.Screen name="TeacherCreateAssignment" component={TeacherCreateAssignmentScreen} />
    <Stack.Screen name="TeacherAssignmentDetail" component={TeacherAssignmentDetailScreen} />
    <Stack.Screen name="TeacherQuizAnalytics" component={TeacherQuizAnalyticsScreen} />
    {/* Live classes are not offered to teachers (2026-11-29); their screens stay unregistered. */}
    <Stack.Screen name="TeacherGrading" component={TeacherGradingScreen} />
    <Stack.Screen name="TeacherStudentsOverview" component={TeacherStudentsOverviewScreen} />
    <Stack.Screen name="TeacherAttendanceOverview" component={TeacherAttendanceOverviewScreen} />
    <Stack.Screen name="TeacherClassReport" component={TeacherClassReportScreen} />
    <Stack.Screen name="TeacherWebOnly" component={TeacherWebOnlyScreen} />
    <Stack.Screen name="TeacherStudentDetail" component={TeacherStudentDetailScreen} />
    <Stack.Screen name="TeacherStudentForm" component={TeacherStudentFormScreen} />
    {/* not in legacy (2026-12-06): study notes. */}
    <Stack.Screen name="TeacherNotes" component={TeacherNotesScreen} />
    {/* The student NotificationsScreen, reused as is (GET /me/notifications is shared by every role). */}
    <Stack.Screen name="Notifications" component={NotificationsScreen} />
    <Stack.Screen name="Security" component={SecurityScreen} />
    <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
  </Stack.Navigator>
);
