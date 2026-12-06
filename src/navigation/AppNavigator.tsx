import React, { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { NotificationsApi, setSubscriptionInactiveHandler } from '../api';
import { listenForPush, registerDevice, type PushData } from '../notifications/push';
import { pushTarget } from '../notifications/routing';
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
import { SignUpScreen } from '../screens/auth/SignUpScreen';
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

  // not in legacy (2026-12-06): push notifications. A tap that arrives before the navigator is
  // ready (cold start) waits in `pending` and opens from onReady.
  const pending = useRef<PushData | null>(null);
  const open = (data: PushData) => {
    const dest = pushTarget(role, data);
    const id = data?.notification_id;
    if (typeof id === 'string') NotificationsApi.markRead(id).catch(() => {});
    const names: string[] = navigationRef.getRootState()?.routeNames ?? [];
    if (dest && names.includes(dest.name)) navigationRef.navigate(dest.name, dest.params);
  };
  const flush = () => {
    if (pending.current && role) open(pending.current);
    pending.current = null;
  };
  const signedIn = status === 'authenticated' && !!role;
  useEffect(() => {
    if (!signedIn) return undefined;
    const stopRefresh = registerDevice();
    const stopListening = listenForPush(
      data => {
        pending.current = data;
        if (navigationRef.isReady()) flush();
      },
      (title, body) => Alert.alert(title, body),
    );
    return () => {
      stopListening();
      stopRefresh.then(stop => stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, role]);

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

  // not in legacy (2026-12-06): a stepped sign-up that isn't finished resumes at its step (after login, app start, refresh).
  if (status === 'authenticated' && user?.signup_step) {
    return <SignUpScreen />;
  }

  // not in legacy (2026-12-05): a student added by their school finishes onboarding first.
  if (status === 'authenticated' && role === 'student' && user?.onboarding_required) {
    return <OnboardingWebScreen />;
  }

  return (
    <NavigationContainer ref={navigationRef} onReady={flush}>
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
