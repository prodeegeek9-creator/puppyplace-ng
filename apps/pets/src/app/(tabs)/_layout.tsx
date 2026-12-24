import { router, Tabs, useFocusEffect } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { AppState, StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderIcon, HeaderIcons, MessagesIcon } from '@/components/header-icon';
import { BellIco, HomeIco, PawIco, PeopleIco, PlusIco, UserIco } from '@/components/site-icons';
import { useTheme } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { loadUnread, setUnread, useUnread } from '@/lib/community';
import { loadUnreadMessages, setUnreadMessages } from '@/lib/messages';
import { F } from '@/lib/site';

// Asks now, then every so often, and when the app is opened again.
function every(ms: number, ask: () => void) {
  ask();
  const timer = setInterval(ask, ms);
  const opened = AppState.addEventListener('change', (state) => {
    if (state === 'active') ask();
  });
  return () => {
    clearInterval(timer);
    opened.remove();
  };
}

export default function TabsLayout() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { account } = useAuth();
  const unread = useUnread();

  // While the tabs are on screen, and each time somebody comes back to them:
  // conversations with something new, for the Messages icon, and what is new in
  // the community's Activity.
  useFocusEffect(
    useCallback(() => {
      if (!account) {
        setUnreadMessages(0);
        setUnread(0);
        return;
      }
      const stop = [every(60_000, loadUnreadMessages), every(120_000, loadUnread)];
      return () => stop.forEach((f) => f());
    }, [account]),
  );

  // The website's own bar on phones (pp-account.js): same sizes, icons and raised
  // Sell button. Community has the place of Messages, which is at the top right.
  const icon = (Ico: (p: { color?: string }) => ReactNode) => ({ color }: { color: ColorValue }) => <Ico color={color as string} />;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: t.brand,
        tabBarInactiveTintColor: t.textSecondary,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: { height: 63 + insets.bottom, paddingTop: 8, borderTopWidth: 1, boxShadow: '0 -4px 18px rgba(0,0,0,0.06)' },
        tabBarIconStyle: { height: 22 },
        tabBarLabelStyle: { fontFamily: F.tab, fontSize: 11, lineHeight: 15, marginTop: 3 },
        tabBarBadgeStyle: { backgroundColor: t.brand, color: '#fff', fontSize: 10, fontWeight: '800', minWidth: 19, height: 19, lineHeight: 15, borderWidth: 2, borderColor: t.background, top: -8, end: -9 },
        headerTitleStyle: { fontWeight: '900', color: t.text },
        headerRight: () => (
          <HeaderIcons>
            <MessagesIcon color={t.text} />
          </HeaderIcons>
        ),
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false, tabBarIcon: icon(HomeIco) }} />
      <Tabs.Screen name="pets" options={{ title: 'Pets', tabBarIcon: icon(PawIco) }} />
      <Tabs.Screen
        name="sell"
        options={{
          title: 'List a pet',
          tabBarLabel: 'Sell',
          tabBarIcon: () => (
            <View style={[s.sell, { backgroundColor: t.brand, borderColor: t.background }]}>
              <PlusIco color="#fff" />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: 'Community',
          tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined,
          tabBarIcon: icon(PeopleIco),
          headerRight: () => (
            <HeaderIcons>
              {account ? (
                <HeaderIcon label={unread ? `Activity, ${unread} new` : 'Activity'} count={unread} onPress={() => router.push('/community/activity')}>
                  <BellIco color={t.text} />
                </HeaderIcon>
              ) : null}
              <MessagesIcon color={t.text} />
            </HeaderIcons>
          ),
        }}
      />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarLabel: account ? 'Account' : 'Sign in', tabBarIcon: icon(UserIco) }} />
    </Tabs>
  );
}

const s = StyleSheet.create({
  sell: { width: 48, height: 48, borderRadius: 24, borderWidth: 3, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: -12 }], boxShadow: '0 6px 16px rgba(237,100,54,0.4)' },
});
