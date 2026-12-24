import { Nunito_700Bold } from '@expo-google-fonts/nunito';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { NavigationBar } from 'expo-navigation-bar';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, Text, useColorScheme } from 'react-native';

import { useTheme } from '@/constants/theme';
import { AuthProvider } from '@/lib/auth';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const scheme = useColorScheme();
  const t = useTheme();
  // The website's fonts, so the home screen looks like puppyplace.ng/pets.html
  const [fontsLoaded, fontError] = useFonts({
    Nunito_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const ready = fontsLoaded || Boolean(fontError);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  // Opens over the screen. Android has its back arrow; an iPhone only swiping down.
  const modal = {
    presentation: 'modal' as const,
    headerLeft: Platform.OS === 'ios' ? () => <Text onPress={() => router.back()} style={{ color: t.brand, fontSize: 17 }}>Cancel</Text> : undefined,
  };
  return (
    <AuthProvider>
      <ThemeProvider
        value={{ ...base, colors: { ...base.colors, primary: t.brand, background: t.background, card: t.background, text: t.text, border: t.border } }}>
        {/* The clock at the top and Android's buttons at the bottom: dark on light, light on dark.
            Home and the photo viewer, dark in both, ask for light ones themselves. */}
        <StatusBar style="auto" />
        <NavigationBar style="auto" />
        <Stack screenOptions={{ headerTintColor: t.brand, headerTitleStyle: { color: t.text, fontWeight: '800' } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="pet/[slug]" options={{ title: '' }} />
          <Stack.Screen name="messages" options={{ title: 'Messages' }} />
          <Stack.Screen name="chat/[id]" options={{ title: 'Messages' }} />
          <Stack.Screen name="community/[id]" options={{ title: 'Post' }} />
          <Stack.Screen name="community/new" options={{ ...modal, title: 'New post' }} />
          <Stack.Screen name="community/photos" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#000' } }} />
          <Stack.Screen name="community/activity" options={{ title: 'Activity' }} />
          <Stack.Screen name="community/blocked" options={{ title: 'Blocked people' }} />
          <Stack.Screen name="community/rules" options={{ title: 'Community rules' }} />
          <Stack.Screen name="sign-in" options={{ ...modal, title: 'Sign in' }} />
        </Stack>
      </ThemeProvider>
    </AuthProvider>
  );
}
