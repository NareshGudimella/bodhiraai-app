import React, { useEffect } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { setSubscriptionInactiveHandler } from '../api';
import { useAuth } from '../context/AuthContext';

import { BootScreen } from '../screens/auth/BootScreen';
import { OfflineScreen } from '../screens/auth/OfflineScreen';
import { OnboardingWebScreen } from '../screens/auth/OnboardingWebScreen';
import { AuthNavigator } from './AuthNavigator';
import { StudentNavigator } from './StudentNavigator';
import { TeacherNavigator } from './TeacherNavigator';
import { ParentNavigator } from './ParentNavigator';
import { AdminNavigator } from './AdminNavigator';
import { ChangePasswordScreen } from '../screens/student/ChangePasswordScreen';
import { WebOnlyScreen } from '../screens/misc/WebOnlyScreen';

 
const navigationRef = createNavigationContainerRef<any>();

/**
 * Root navigator. There is no shared dashboard — the visible stack is chosen by
 * auth state and role, and it swaps automatically when the session changes
 * (login / logout / token expiry). Screens never imperatively jump between
 * roles; they mutate auth state and this re-renders.
 */
export const AppNavigator: React.FC = () => {
  const { status, role, user } = useAuth();

  // A gated student route answered 402 subscription_inactive: take the student
  // to the Subscription screen (once; not again while they are already there).
  useEffect(() => {
    if (status !== 'authenticated' || role !== 'student') return undefined;
    setSubscriptionInactiveHandler(() => {
      if (navigationRef.isReady() && navigationRef.getCurrentRoute()?.name !== 'Subscription') {
        navigationRef.navigate('Subscription');
      }
    });
    return () => setSubscriptionInactiveHandler(null);
  }, [status, role]);

  if (status === 'booting') {
    return <BootScreen />;
  }

  // Signed in, but the account couldn't be loaded (no connection): retry screen.
  if (status === 'offline') {
    return <OfflineScreen />;
  }

  // not in legacy (2026-12-05): a temporary password set by staff must be changed before anything else (every role).
  if (status === 'authenticated' && user?.must_change_password) {
    return <ChangePasswordScreen forced />;
  }

  // not in legacy (2026-12-05): a student added by their school finishes onboarding first.
  if (status === 'authenticated' && role === 'student' && user?.onboarding_required) {
    return <OnboardingWebScreen />;
  }

  return (
    <NavigationContainer ref={navigationRef}>
      {status === 'unauthenticated' || !role ? (
        <AuthNavigator />
      ) : role === 'student' ? (
        <StudentNavigator />
      ) : role === 'teacher' ? (
        <TeacherNavigator />
      ) : role === 'parent' ? (
        <ParentNavigator />
      ) : role === 'admin' || role === 'branch_manager' ? (
        <AdminNavigator />
      ) : (
        // Super Admin / content manager / sales / accounts / SEO are web-only: the auth layer
        // blocks them before they get here; this is the defensive fallback.
        <WebOnlyScreen />
      )}
    </NavigationContainer>
  );
};
