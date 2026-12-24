import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Avatar, signIn } from '@/components/community';
import { Button, Empty } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { api, errorText, timeAgo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { setUnread, type Notice } from '@/lib/community';

const WHAT = {
  comment: 'commented on your post',
  reply: 'replied to your comment',
};

// What happened to your posts and comments. Opening it marks everything seen.
export default function Activity() {
  const t = useTheme();
  const { account } = useAuth();
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<{ notices: Notice[] }>('/api/community/activity');
      setNotices((old) => {
        // Still marked as new on coming back from one of them
        const fresh = new Set((old ?? []).filter((n) => n.new).map((n) => n.id));
        return r.notices.map((n) => ({ ...n, new: n.new || fresh.has(n.id) }));
      });
      setUnread(0);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (account) load();
    }, [account, load]),
  );

  if (!account) {
    return (
      <Empty icon="notifications-outline" title="Your activity" text="Sign in to see who answered you.">
        <Button title="Sign in" onPress={() => signIn('Sign in to see your activity.')} style={{ marginTop: 8 }} />
      </Empty>
    );
  }
  if (!notices) {
    return error ? (
      <Empty icon="cloud-offline-outline" title="Couldn't load your activity" text={error}>
        <Button title="Try again" onPress={load} style={{ marginTop: 8 }} />
      </Empty>
    ) : (
      <ActivityIndicator color={t.brand} size="large" style={{ flex: 1 }} />
    );
  }

  return (
    <FlatList
      data={notices}
      keyExtractor={(n) => n.id}
      style={{ backgroundColor: t.background }}
      contentContainerStyle={{ flexGrow: 1 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={t.brand}
          colors={[t.brand]}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      ListEmptyComponent={<Empty icon="notifications-outline" title="Nothing yet" text="When somebody comments on your post or replies to you, it shows here." />}
      renderItem={({ item: n }) => (
        <Pressable
          onPress={() => router.push({ pathname: '/community/[id]', params: { id: n.post_id, ...(n.comment_id ? { comment: n.comment_id } : {}) } })}
          accessibilityRole="button"
          style={[s.row, { borderColor: t.border, backgroundColor: n.new ? t.brandSoft : t.background }]}>
          {n.kind === 'live' ? (
            <View style={[s.live, { backgroundColor: t.success }]}>
              <Ionicons name="checkmark" size={22} color="#fff" />
            </View>
          ) : (
            <Avatar who={n} />
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: t.text, fontSize: 15, lineHeight: 21 }}>
              {n.kind === 'live' ? (
                <Text style={{ fontWeight: '800' }}>Your {n.comment_id ? 'comment' : 'post'} is live</Text>
              ) : (
                <>
                  <Text style={{ fontWeight: '800' }}>{n.name}</Text> {WHAT[n.kind]}
                </>
              )}
            </Text>
            <Text style={{ color: t.textSecondary, fontSize: 14, lineHeight: 20 }} numberOfLines={2}>
              {n.text}
            </Text>
            <Text style={{ color: t.textSecondary, fontSize: 12 }}>{timeAgo(n.at)}</Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  live: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
