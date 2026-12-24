import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AgreeToRules, Avatar, Badge, Dots, PostCard, signIn, useItemMenu, Waiting } from '@/components/community';
import { Composer } from '@/components/composer';
import { Button, Empty, KeyboardView } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { api, ApiError, errorText, timeAgo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { arrange, changePost, fetchPost, heldText, needsRules, usePosts, type Comment, type Row } from '@/lib/community';

// One post and what people say about it. `comment` is one to go straight to,
// from Activity.
export default function PostScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id, comment: from } = useLocalSearchParams<{ id: string; comment?: string }>();
  const { ready, account, refresh: refreshMe } = useAuth();
  const live = usePosts().get(id);
  const [post, setPost] = useState(live); // stays while the screen closes, once the post is gone
  if (live && live !== post) setPost(live);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [focus, setFocus] = useState(from);
  const [text, setText] = useState('');
  const [answering, setAnswering] = useState<Comment | null>(null);
  const [sending, setSending] = useState(false);
  const [rules, setRules] = useState(false);
  const list = useRef<FlatList<Row>>(null);
  const input = useRef<TextInputInstance>(null);

  const load = useCallback(async () => {
    try {
      setComments(await fetchPost(id));
      setGone(false);
      setError(null);
    } catch (e) {
      setGone(e instanceof ApiError && e.status === 404);
      setError(errorText(e));
    }
  }, [id]);
  const menu = useItemMenu(({ kind }) => (kind === 'post' ? router.back() : load()));

  const phone = account?.phone;
  useEffect(() => {
    if (ready) load();
  }, [ready, phone, load]);

  const rows = useMemo(() => arrange(comments ?? []), [comments]);
  const at = focus ? rows.findIndex((r) => r.id === focus) : -1;
  useEffect(() => {
    if (at < 0) return;
    const timer = setTimeout(() => list.current?.scrollToIndex({ index: at, viewPosition: 0.4 }), 200);
    return () => clearTimeout(timer);
  }, [at]);

  async function send(agreed?: { name: string }) {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const r = await api<{ held: boolean; why: string | null; comment: Comment }>('/api/community/comment', {
        post_id: id,
        parent_id: answering?.id,
        body,
        ...(agreed ? { agreed: true, name: agreed.name } : {}),
      });
      setText('');
      setAnswering(null);
      setRules(false);
      setComments((c) => [...(c ?? []), r.comment]);
      setFocus(r.comment.id);
      if (r.held) menu.say('Waiting for approval', heldText('comment', r.why));
      else changePost(id, (p) => ({ comments: p.comments + 1 }));
      if (agreed?.name) refreshMe();
    } catch (e) {
      if (needsRules(e)) setRules(true);
      else if (e instanceof ApiError && e.login) signIn('Sign in to comment.');
      else menu.say('Not sent', errorText(e));
    } finally {
      setSending(false);
    }
  }

  function answer(c: Comment) {
    if (!account) return signIn('Sign in to comment.');
    setAnswering(c);
    input.current?.focus();
  }

  if (gone) return <Empty icon="chatbubbles-outline" title="This post is gone" text="It was deleted or taken down." />;
  if (error && !post) {
    return (
      <Empty icon="cloud-offline-outline" title="Couldn't open this post" text={error}>
        <Button title="Try again" onPress={load} style={{ marginTop: 8 }} />
      </Empty>
    );
  }
  if (!post) return <ActivityIndicator color={t.brand} size="large" style={{ flex: 1 }} />;
  if (rules) {
    return (
      <>
        <AgreeToRules kind="comment" busy={sending} onAgree={(name) => send({ name })} onBack={() => setRules(false)} />
        {menu.sheet}
      </>
    );
  }

  return (
    <KeyboardView>
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(c) => c.id}
        style={{ backgroundColor: t.background }}
        contentContainerStyle={{ paddingBottom: 20 }}
        keyboardShouldPersistTaps="handled"
        // Enough of them at once to reach the comment to show
        initialNumToRender={Math.max(12, at + 1)}
        onScrollToIndexFailed={({ index, averageItemLength }) => list.current?.scrollToOffset({ offset: index * averageItemLength })}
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
        ListHeaderComponent={
          <>
            {error && comments ? <Text style={[s.error, { color: t.danger }]}>{error}</Text> : null}
            <PostCard post={post} full onMenu={() => menu.open({ kind: 'post', item: post })} />
          </>
        }
        ListEmptyComponent={
          comments ? (
            post.status === 'published' ? <Text style={[s.none, { color: t.textSecondary }]}>No comments yet. Know something that helps? Say it below.</Text> : undefined
          ) : error ? (
            <Empty icon="cloud-offline-outline" title="Couldn't load the comments" text={error}>
              <Button title="Try again" onPress={load} style={{ marginTop: 8 }} />
            </Empty>
          ) : (
            <ActivityIndicator color={t.brand} style={{ margin: 30 }} />
          )
        }
        renderItem={({ item: c }) => (
          <View style={[s.comment, c.reply && s.reply, c.id === focus && { backgroundColor: t.brandSoft }]}>
            <Avatar who={c} size={c.reply ? 28 : 34} />
            <View style={{ flex: 1 }}>
              <View style={s.names}>
                <Text style={[s.name, { color: t.text }]}>{c.name}</Text>
                {c.team ? <Badge label="Team" /> : c.op ? <Badge label="Posted this" /> : null}
                <Text style={{ color: t.textSecondary, fontSize: 12 }}>{timeAgo(c.at)}</Text>
              </View>
              <Text style={[s.body, { color: t.text }]} selectable>
                {c.to ? <Text style={{ color: t.brand, fontWeight: '700' }}>{c.to} </Text> : null}
                {c.body}
              </Text>
              <Waiting status={c.status} />
              {post.status === 'published' && c.status === 'published' ? (
                <Pressable onPress={() => answer(c)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Reply to ${c.name}`} style={{ alignSelf: 'flex-start', marginTop: 6 }}>
                  <Text style={{ color: t.textSecondary, fontSize: 13, fontWeight: '800' }}>Reply</Text>
                </Pressable>
              ) : null}
            </View>
            {c.team ? null : <Dots onPress={() => menu.open({ kind: 'comment', item: c })} label={c.mine ? 'Your comment: options' : `Options for ${c.name}'s comment`} />}
          </View>
        )}
      />

      {post.status !== 'published' ? null : account ? (
        <Composer
          value={text}
          onChange={setText}
          onSend={() => send()}
          busy={sending}
          placeholder={answering ? `Reply to ${answering.name}` : 'Write a comment'}
          max={1000}
          inputRef={input}>
          {answering ? (
            <View style={s.answering}>
              <Text style={{ color: t.textSecondary, fontSize: 13, flex: 1 }} numberOfLines={1}>
                Replying to <Text style={{ color: t.text, fontWeight: '800' }}>{answering.name}</Text>: {answering.body}
              </Text>
              <Pressable onPress={() => setAnswering(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Don't reply, just comment">
                <Ionicons name="close" size={18} color={t.textSecondary} />
              </Pressable>
            </View>
          ) : null}
        </Composer>
      ) : (
        <View style={[s.signIn, { backgroundColor: t.background, borderColor: t.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Button title="Sign in to comment" onPress={() => signIn('Sign in to comment.')} />
        </View>
      )}
      {menu.sheet}
    </KeyboardView>
  );
}

const s = StyleSheet.create({
  error: { fontSize: 14, fontWeight: '700', textAlign: 'center', paddingHorizontal: 16, paddingTop: 12 },
  none: { fontSize: 14, lineHeight: 20, textAlign: 'center', padding: 28 },
  comment: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  reply: { paddingLeft: 60 },
  names: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  name: { fontSize: 14, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 21, marginTop: 2 },
  answering: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6 },
  signIn: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },
});
