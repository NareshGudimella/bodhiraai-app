/**
 * Bodhira LMS — AI-Powered Learning Platform
 * Professional React Native App
 */

import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { LoginSchoolProvider } from './src/context/LoginSchoolContext';
import { LanguageProvider } from './src/context/LanguageContext';
import { ThemeProvider } from './src/theme';
import { AppNavigator } from './src/navigation/AppNavigator';
import { ScreenShield } from './src/components/common/ScreenShield';

function App(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <LanguageProvider>
        {/* security: not in legacy. Covers the app while the iOS screen is captured. */}
        <ScreenShield>
          <AuthProvider>
            <LoginSchoolProvider>
              <ThemeProvider>
                <AppNavigator />
              </ThemeProvider>
            </LoginSchoolProvider>
          </AuthProvider>
        </ScreenShield>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}

export default App;
