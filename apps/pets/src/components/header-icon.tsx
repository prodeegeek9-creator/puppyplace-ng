import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChatIco } from '@/components/site-icons';
import { useUnreadMessages } from '@/lib/messages';
import { C, F } from '@/lib/site';

// The icons at the top right of a tab.
export const HeaderIcons = ({ children }: { children: ReactNode }) => <View style={s.icons}>{children}</View>;

// One of them. `count` is what is new, or saved.
export function HeaderIcon({ label, count = 0, onPress, children }: { label: string; count?: number; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} hitSlop={{ top: 10, bottom: 10, left: 5, right: 5 }} accessibilityRole="button" accessibilityLabel={label} style={s.icon}>
      {children}
      {count ? (
        <View style={s.count}>
          <Text style={s.countText}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// Messages, on every tab, with how many conversations have something new.
export function MessagesIcon({ color }: { color: string }) {
  const unread = useUnreadMessages();
  return (
    <HeaderIcon label={unread ? `Messages, ${unread} new` : 'Messages'} count={unread} onPress={() => router.push('/messages')}>
      <ChatIco color={color} />
    </HeaderIcon>
  );
}

const s = StyleSheet.create({
  icons: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  icon: { padding: 4, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -4, right: -6, backgroundColor: C.orange, minWidth: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  countText: { color: C.white, fontSize: 10, fontFamily: F[800] },
});
