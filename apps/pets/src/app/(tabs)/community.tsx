import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useScrollToTop } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { PostCard, signIn, useItemMenu } from '@/components/community';
import { Button, Chip, Empty } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { changeDraft, fetchFeed, MINE, useFeedRequest, usePosts, useTopics, type Post } from '@/lib/community';

const OLD = 5 * 60_000;

// The Community tab: what people post, newest first, by topic.
export default function Community() {
  const t = useTheme();
  const { ready, account } = useAuth();
  const posts = usePosts();
  const topics = useTopics();
  const request = useFeedRequest();
  const [asked, setAsked] = useState(request);
  const [chosen, setChosen] = useState(''); // '' everything, MINE, or a topic
  const [list, setList] = useState<{ open: boolean; ids: string[]; next: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const flat = useRef<FlatList<Post>>(null);
  const bar = useRef<ScrollViewInstance>(null);
  const turn = useRef(0);
  const loadedAt = useRef(0);
  const menu = useItemMenu(() => {});
  useScrollToTop(flat);

  function choose(next: string) {
    setChosen(next);
    setList(null);
    setError(null);
  }
  if (request !== asked) {
    setAsked(request);
    if (request.show !== undefined) choose(request.show);
  }

  const show = chosen === MINE && !account ? '' : chosen;
  const load = useCallback(
    async (before?: string) => {
      const mine = ++turn.current;
      try {
        const r = await fetchFeed(show, before);
        if (mine !== turn.current) return; // another filter was chosen meanwhile
        setList((x) => ({ open: r.ready, next: r.next, ids: before && x ? [...new Set([...x.ids, ...r.ids])] : r.ids }));
        setError(null);
        if (!before) loadedAt.current = Date.now();
      } catch (e) {
        if (mine === turn.current) setError(errorText(e));
      }
    },
    [show],
  );

  const phone = account?.phone;
  useEffect(() => {
    if (ready) load();
  }, [ready, phone, load, asked]);

  // "All" and "My posts" are the two ends of the row of topics.
  useEffect(() => {
    if (!show) bar.current?.scrollTo({ x: 0 });
    else if (show === MINE) bar.current?.scrollToEnd();
  }, [show]);

  // Back after a while: what's new, unless they had scrolled further down.
  const short = (list?.ids.length ?? 0) <= 20;
  useFocusEffect(
    useCallback(() => {
      if (loadedAt.current && short && Date.now() - loadedAt.current > OLD) load();
    }, [load, short]),
  );

  function write() {
    if (!account) return signIn('Sign in to post in the community.');
    if (topics.some((x) => x.slug === show)) changeDraft((d) => ({ topic: d.body ? d.topic : show }));
    router.push('/community/new');
  }

  const rows = (list?.ids ?? []).map((id) => posts.get(id)).filter((p) => p !== undefined);
  const topic = topics.find((x) => x.slug === show);

  if (list && !list.open) {
    return (
      <Empty icon="chatbubbles-outline" title="The community is opening soon" text="A place to ask about pet care, find lost pets and show yours off. Check back soon." />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      {topics.length ? (
        <ScrollView ref={bar} horizontal showsHorizontalScrollIndicator={false} style={[s.bar, { borderColor: t.border }]} contentContainerStyle={s.chips}>
          <Chip label="All" active={!show} onPress={() => choose('')} />
          {topics.map((x) => (
            <Chip key={x.slug} label={`${x.emoji} ${x.name}`} active={show === x.slug} onPress={() => choose(x.slug)} />
          ))}
          {account ? <Chip label="My posts" active={show === MINE} onPress={() => choose(MINE)} /> : null}
        </ScrollView>
      ) : null}

      <FlatList
        ref={flat}
        data={rows}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 90 }}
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
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (list?.next && !error) load(list.next);
        }}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            onOpen={() => router.push({ pathname: '/community/[id]', params: { id: item.id } })}
            onMenu={() => menu.open({ kind: 'post', item })}
          />
        )}
        ListEmptyComponent={
          error ? (
            <Empty icon="cloud-offline-outline" title="Couldn't load the community" text={error}>
              <Button title="Try again" onPress={() => load()} style={{ marginTop: 8 }} />
            </Empty>
          ) : !list ? (
            <ActivityIndicator color={t.brand} size="large" style={{ marginTop: 60 }} />
          ) : (
            <Empty
              icon="chatbubbles-outline"
              title={show === MINE ? "You haven't posted yet" : 'Nothing here yet'}
              text={show === MINE ? 'Ask a question or show off your pet.' : topic ? `Be the first to post in ${topic.name}.` : 'Be the first to post.'}
            />
          )
        }
        ListFooterComponent={
          rows.length && error ? (
            <Pressable onPress={() => load(list?.next ?? undefined)} style={s.foot}>
              <Text style={{ color: t.danger, fontWeight: '700', textAlign: 'center' }}>{error} Tap to try again.</Text>
            </Pressable>
          ) : list?.next ? (
            <ActivityIndicator color={t.brand} style={s.foot} />
          ) : undefined
        }
      />

      {list ? (
        <Pressable onPress={write} accessibilityRole="button" accessibilityLabel="New post" style={({ pressed }) => [s.fab, { backgroundColor: t.brand, opacity: pressed ? 0.9 : 1 }]}>
          <Ionicons name="create-outline" size={20} color="#fff" />
          <Text style={s.fabText}>New post</Text>
        </Pressable>
      ) : null}
      {menu.sheet}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexGrow: 0, flexShrink: 0, borderBottomWidth: 1 },
  chips: { gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  foot: { padding: 20 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  fabText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
