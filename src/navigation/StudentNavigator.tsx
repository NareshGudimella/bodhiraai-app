import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StudentStackParamList, StudentTabParamList } from '../types';
import { PremiumTabBar } from '../components/common/PremiumTabBar';
import { useT } from '../i18n';

import { HomeScreen } from '../screens/student/HomeScreen';
import { CoursesScreen } from '../screens/student/CoursesScreen';
import { SubjectListScreen } from '../screens/student/SubjectListScreen';
import { ChapterListScreen } from '../screens/student/ChapterListScreen';
import { ChapterLessonsScreen } from '../screens/student/ChapterLessonsScreen';
import { LessonDetailScreen } from '../screens/student/LessonDetailScreen';
import { LessonVideoScreen } from '../screens/student/LessonVideoScreen';
import { AITutorScreen } from '../screens/student/AITutorScreen';
import { QuizListScreen } from '../screens/student/QuizListScreen';
import { QuizDetailScreen } from '../screens/student/QuizDetailScreen';
import { QuizScreen } from '../screens/student/QuizScreen';
import { QuizResultScreen } from '../screens/student/QuizResultScreen';
import { AttendanceScreen } from '../screens/student/AttendanceScreen';
import { MyClassScreen } from '../screens/student/MyClassScreen';
import { PlannerScreen } from '../screens/student/PlannerScreen';
import { NotificationsScreen } from '../screens/student/NotificationsScreen';
import { ProfileScreen } from '../screens/student/ProfileScreen';
import { ProgressScreen } from '../screens/student/ProgressScreen';
import { SubscriptionScreen } from '../screens/student/SubscriptionScreen';
import { SettingsScreen } from '../screens/student/SettingsScreen';
import { AccountScreen } from '../screens/student/AccountScreen';
import { LanguageScreen } from '../screens/student/LanguageScreen';
import { ChangePasswordScreen } from '../screens/student/ChangePasswordScreen';
import { AssignmentsScreen } from '../screens/student/AssignmentsScreen';
import { NotesScreen } from '../screens/student/NotesScreen';
import { AssignmentDetailScreen } from '../screens/student/AssignmentDetailScreen';
import { InvoicesScreen } from '../screens/student/InvoicesScreen';
import { InvoiceDetailScreen } from '../screens/student/InvoiceDetailScreen';
import { SecurityScreen } from '../screens/misc/SecurityScreen';

// ── Student Tab Navigator ─────────────────────────────────────────────────────
const Tab = createBottomTabNavigator<StudentTabParamList>();

const StudentTabs = () => {
  const { t } = useT('common');
  return (
    <Tab.Navigator
      tabBar={props => <PremiumTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: t('Home', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="Courses" component={CoursesScreen} options={{ tabBarLabel: t('Courses', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="AITutor" component={AITutorScreen} options={{ tabBarLabel: t('AI Tutor', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="Progress" component={ProgressScreen} options={{ tabBarLabel: t('Progress', { ctx: 'bottom tab' }) }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: t('Profile', { ctx: 'bottom tab' }) }} />
    </Tab.Navigator>
  );
};

// ── Student Stack Navigator ───────────────────────────────────────────────────
const Stack = createNativeStackNavigator<StudentStackParamList>();

export const StudentNavigator = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="StudentTabs" component={StudentTabs} />
    <Stack.Screen name="SubjectList" component={SubjectListScreen} />
    <Stack.Screen name="ChapterList" component={ChapterListScreen} />
    <Stack.Screen name="ChapterLessons" component={ChapterLessonsScreen} />
    <Stack.Screen name="LessonDetail" component={LessonDetailScreen} />
    <Stack.Screen name="LessonVideo" component={LessonVideoScreen} options={{ animation: 'fade' }} />
    <Stack.Screen name="QuizList" component={QuizListScreen} />
    <Stack.Screen name="QuizDetail" component={QuizDetailScreen} />
    <Stack.Screen name="QuizActive" component={QuizScreen} />
    <Stack.Screen name="QuizResult" component={QuizResultScreen} />
    {/* 2026-11-29: live classes removed from the student app; attendance, class and planner added. */}
    <Stack.Screen name="Attendance" component={AttendanceScreen} />
    <Stack.Screen name="MyClass" component={MyClassScreen} />
    <Stack.Screen name="Planner" component={PlannerScreen} />
    <Stack.Screen name="Notifications" component={NotificationsScreen} />
    <Stack.Screen name="Subscription" component={SubscriptionScreen} />
    <Stack.Screen name="Settings" component={SettingsScreen} />
    <Stack.Screen name="Account" component={AccountScreen} />
    <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
    <Stack.Screen name="Language" component={LanguageScreen} />
    <Stack.Screen name="Assignments" component={AssignmentsScreen} />
    <Stack.Screen name="AssignmentDetail" component={AssignmentDetailScreen} />
    <Stack.Screen name="Notes" component={NotesScreen} />
    <Stack.Screen name="Invoices" component={InvoicesScreen} />
    <Stack.Screen name="InvoiceDetail" component={InvoiceDetailScreen} />
    <Stack.Screen name="Security" component={SecurityScreen} />
  </Stack.Navigator>
);
