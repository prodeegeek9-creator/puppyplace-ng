import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { signIn } from '@/components/community';
import { Button, Empty } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { api, errorText, timeAgo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { reloadFeed } from '@/lib/community';

type Block = { id: string; name: string; at: string };

// The people you blocked in the community, to let back.
export default function Blocked() {
  const t = useTheme();
  const { account } = useAuth();
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setBlocks((await api<{ blocks: Block[] }>('/api/community/blocks')).blocks);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    if (account) load();
  }, [account, load]);

  async function unblock(b: Block) {
    setBusy(b.id);
    try {
      await api('/api/community/unblock', { id: b.id });
      setBlocks((x) => (x ?? []).filter((y) => y.id !== b.id));
      setError(null);
      reloadFeed();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  if (!account) {
    return (
      <Empty icon="ban-outline" title="Blocked people">
        <Button title="Sign in" onPress={() => signIn('Sign in to see who you blocked.')} style={{ marginTop: 8 }} />
      </Empty>
    );
  }
  if (!blocks) {
    return error ? (
      <Empty icon="cloud-offline-outline" title="Couldn't load this list" text={error}>
        <Button title="Try again" onPress={load} style={{ marginTop: 8 }} />
      </Empty>
    ) : (
      <ActivityIndicator color={t.brand} size="large" style={{ flex: 1 }} />
    );
  }

  return (
    <FlatList
      data={blocks}
      keyExtractor={(b) => b.id}
      style={{ backgroundColor: t.background }}
      contentContainerStyle={{ flexGrow: 1 }}
      ListHeaderComponent={error ? <Text style={{ color: t.danger, fontWeight: '700', padding: 16 }}>{error}</Text> : undefined}
      ListEmptyComponent={<Empty icon="ban-outline" title="Nobody" text="To block somebody in the community, tap the three dots on their post or comment." />}
      renderItem={({ item: b }) => (
        <View style={[s.row, { borderColor: t.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>{b.name}</Text>
            <Text style={{ color: t.textSecondary, fontSize: 13 }}>Blocked {timeAgo(b.at)}</Text>
          </View>
          <Pressable onPress={() => unblock(b)} disabled={busy !== null} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Unblock ${b.name}`}>
            {busy === b.id ? <ActivityIndicator color={t.brand} /> : <Text style={{ color: t.brand, fontSize: 15, fontWeight: '800' }}>Unblock</Text>}
          </Pressable>
        </View>
      )}
    />
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
});
