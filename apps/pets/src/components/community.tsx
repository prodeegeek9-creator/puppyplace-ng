// The pieces of the Community tab: a post, its photos, who wrote it, the menu
// behind the three dots, and the rules shown before somebody's first post.
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Sheet, type SheetPage } from '@/components/sheet';
import { Button, Field, Form } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { api, ApiError, errorText, sized, timeAgo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dropPost, likePost, reloadFeed, REPORT_REASONS, RULES, useTopics, type Comment, type Post } from '@/lib/community';

export const signIn = (why: string) => router.push({ pathname: '/sign-in', params: { why } });

// [circle, letter]: the server picks which, so a person keeps their colour.
const TINTS = [
  ['#fde3d8', '#b8431a'],
  ['#d9efe1', '#1c6e3f'],
  ['#dde8fb', '#2a59a8'],
  ['#eee0f7', '#75389a'],
  ['#fbeecb', '#7d5a00'],
  ['#d6f0f2', '#0f6a73'],
];

export function Avatar({ who, size = 38 }: { who: { name: string | null; team: boolean; tint: number | null }; size?: number }) {
  const t = useTheme();
  const [bg, fg] = TINTS[who.tint ?? 0] ?? TINTS[0];
  const round = { width: size, height: size, borderRadius: size / 2 };
  return who.team ? (
    <View style={[s.center, round, { backgroundColor: t.brand }]}>
      <Ionicons name="paw" size={size * 0.52} color="#fff" />
    </View>
  ) : (
    <View style={[s.center, round, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontSize: size * 0.42, fontWeight: '800' }}>{(who.name || '?').slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

// "Team" and "Posted this", next to a name
export function Badge({ label }: { label: string }) {
  const t = useTheme();
  return <Text style={[s.badge, { color: t.brand, backgroundColor: t.brandSoft }]}>{label}</Text>;
}

// On your own post or comment, while nobody else sees it
export function Waiting({ status }: { status: Post['status'] }) {
  const t = useTheme();
  if (status === 'published') return null;
  const held = status === 'held';
  return (
    <View style={[s.waiting, { backgroundColor: t.surface }]}>
      <Ionicons name={held ? 'time-outline' : 'eye-off-outline'} size={15} color={t.textSecondary} />
      <Text style={{ color: t.textSecondary, fontSize: 13, fontWeight: '700', flexShrink: 1 }}>
        {held ? 'Waiting for approval. Only you can see it.' : 'Taken down. Only you can see it.'}
      </Text>
    </View>
  );
}

export function PostCard({ post, onOpen, onMenu, full }: {
  post: Post;
  onOpen?: () => void;
  onMenu: () => void;
  full?: boolean; // on its own screen: all of the text
}) {
  const t = useTheme();
  const { account } = useAuth();
  const topic = useTopics().find((x) => x.slug === post.topic);

  function like() {
    if (!account) return signIn('Sign in to like a post.');
    likePost(post).catch((e) => {
      if (e instanceof ApiError && e.login) signIn('Sign in to like a post.');
    });
  }

  const box = [s.card, { backgroundColor: t.background, borderColor: t.border }];
  const said = (
    <>
      <Ionicons name="chatbubble-outline" size={20} color={t.textSecondary} />
      <Text style={[s.actionText, { color: t.textSecondary }]}>{post.comments || (full ? 'No comments yet' : 'Comment')}</Text>
    </>
  );
  const inside = (
    <>
      <View style={s.head}>
        <Avatar who={post} />
        <View style={{ flex: 1 }}>
          <View style={s.names}>
            <Text style={[s.name, { color: t.text }]}>{post.name}</Text>
            {post.team ? <Badge label="Team" /> : null}
          </View>
          <Text style={{ color: t.textSecondary, fontSize: 13 }}>
            {topic ? `${topic.emoji} ${topic.name} · ` : ''}
            {timeAgo(post.at)}
          </Text>
        </View>
        {post.team ? null : <Dots onPress={onMenu} label={post.mine ? 'Your post: options' : `Options for ${post.name}'s post`} />}
      </View>
      <Waiting status={post.status} />
      <Text style={[s.body, { color: t.text }]} numberOfLines={full ? undefined : 8} selectable={full}>
        {post.body}
      </Text>
      <Photos photos={post.photos} onOpen={(at) => router.push({ pathname: '/community/photos', params: { id: post.id, at } })} />
      {post.status === 'published' ? (
        <View style={s.actions}>
          <Pressable
            onPress={like}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ selected: post.liked }}
            accessibilityLabel={`${post.liked ? 'Unlike' : 'Like'}, ${count(post.likes, 'like')}`}
            style={s.action}>
            <Ionicons name={post.liked ? 'heart' : 'heart-outline'} size={22} color={post.liked ? t.brand : t.textSecondary} />
            <Text style={[s.actionText, { color: post.liked ? t.brand : t.textSecondary }]}>{post.likes || 'Like'}</Text>
          </Pressable>
          {onOpen ? (
            <Pressable onPress={onOpen} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${count(post.comments, 'comment')}, open`} style={s.action}>
              {said}
            </Pressable>
          ) : (
            <View style={s.action} accessible accessibilityLabel={count(post.comments, 'comment')}>
              {said}
            </View>
          )}
        </View>
      ) : null}
    </>
  );
  // The whole card opens the post. A screen reader gets its parts instead, and
  // opens it with the comment button.
  return onOpen ? (
    <Pressable onPress={onOpen} accessible={false} style={box}>
      {inside}
    </Pressable>
  ) : (
    <View style={box}>{inside}</View>
  );
}

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

const SIDE = 16; // around a post
const GAP = 6; // between its photos

function Photos({ photos, onOpen }: { photos: string[]; onOpen: (i: number) => void }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  if (!photos.length) return null;
  // One is wide; two and four sit two in a row, three in one row. The size is
  // worked out here because phones, unlike browsers, give a photo in a wrapped
  // row no height when all they get is a share of the row and a ratio.
  const across = photos.length === 1 ? 1 : photos.length === 3 ? 3 : 2;
  const w = Math.floor((width - 2 * SIDE - (across - 1) * GAP) / across);
  const size = { width: w, height: across === 1 ? Math.round(w * 0.75) : w };
  return (
    <View style={s.photos}>
      {photos.map((u, i) => (
        <Pressable
          key={u}
          onPress={() => onOpen(i)}
          accessibilityRole="imagebutton"
          accessibilityLabel={`Photo ${i + 1} of ${photos.length}: open`}
          style={[s.photo, size, { backgroundColor: t.surface }]}>
          <Image source={sized(u, across === 1 ? 800 : 400)} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        </Pressable>
      ))}
    </View>
  );
}

export function Dots({ onPress, label }: { onPress: () => void; label: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name="ellipsis-horizontal" size={20} color={t.textSecondary} />
    </Pressable>
  );
}

/* ── The three dots: report and block, or delete your own ── */

type Item = { kind: 'post'; item: Post } | { kind: 'comment'; item: Comment };

// `gone` is called when the item, or everything by its writer, should leave the
// screen. Put `sheet` in the screen; `say` shows a short message in it.
export function useItemMenu(gone: (what: Item, how: 'deleted' | 'blocked') => void) {
  const { account } = useAuth();
  const [page, setPage] = useState<SheetPage | null>(null);
  const onClosed = useRef<(() => void) | null>(null);
  const say = (title: string, text?: string) => setPage({ title, text, items: [{ label: 'OK' }] });
  function close() {
    setPage(null);
    onClosed.current?.();
    onClosed.current = null;
  }

  async function send(path: string, body: object, then: () => void) {
    setPage({ title: 'One moment…', items: [], busy: true });
    try {
      await api(`/api/community/${path}`, body);
      then();
    } catch (e) {
      if (e instanceof ApiError && e.login) {
        setPage(null);
        signIn('Sign in again to do that.');
      } else say("That didn't work", errorText(e));
    }
  }

  function open(what: Item) {
    const { kind, item } = what;
    const target = { [`${kind}_id`]: item.id };
    const done = (how: 'deleted' | 'blocked') => {
      if (kind === 'post') dropPost(item.id);
      gone(what, how);
    };

    const remove = () =>
      send('delete', target, () => {
        setPage(null);
        done('deleted');
      });
    const block = () =>
      send('block', target, () => {
        say(`You blocked ${item.name}`, "You won't see each other's posts and comments. To undo it, go to Account → Blocked people.");
        reloadFeed();
        onClosed.current = () => done('blocked');
      });
    const askBlock = () =>
      setPage({
        title: `Block ${item.name}?`,
        text: "You won't see each other's posts and comments. They aren't told.",
        items: [{ label: `Block ${item.name}`, icon: 'ban-outline', danger: true, stay: true, onPress: block }, { label: 'Cancel' }],
      });
    const report = (reason: string) =>
      send('report', { ...target, reason }, () =>
        setPage({
          title: 'Thank you for telling us',
          text: 'PuppyPlace will look at it.',
          items: [{ label: `Block ${item.name} too`, icon: 'ban-outline', stay: true, onPress: block }, { label: 'Done' }],
        }),
      );

    if (item.mine) {
      return setPage({
        title: `Delete your ${kind}?`,
        text: kind === 'post' ? 'Its photos and comments go too.' : 'Answers to it go too.',
        items: [{ label: `Delete ${kind}`, icon: 'trash-outline', danger: true, stay: true, onPress: remove }, { label: 'Cancel' }],
      });
    }
    if (!account) {
      return setPage({
        title: `${item.name}'s ${kind}`,
        items: [
          { label: `Report this ${kind}`, icon: 'flag-outline', onPress: () => signIn(`Sign in to report a ${kind}.`) },
          { label: `Block ${item.name}`, icon: 'ban-outline', onPress: () => signIn('Sign in to block somebody.') },
          { label: 'Cancel' },
        ],
      });
    }
    setPage({
      title: `${item.name}'s ${kind}`,
      items: [
        {
          label: `Report this ${kind}`,
          icon: 'flag-outline',
          stay: true,
          onPress: () =>
            setPage({
              title: "What's wrong with it?",
              text: `${item.name} isn't told who reported it.`,
              items: [...REPORT_REASONS.map((reason) => ({ label: reason, stay: true, onPress: () => report(reason) })), { label: 'Cancel' }],
            }),
        },
        { label: `Block ${item.name}`, icon: 'ban-outline', danger: true, stay: true, onPress: askBlock },
        { label: 'Cancel' },
      ],
    });
  }

  return { open, say, sheet: <Sheet page={page} onClose={close} /> };
}

/* ── The rules ── */

export function Rules() {
  const t = useTheme();
  return (
    <View style={{ gap: 14, marginTop: 14 }}>
      {RULES.map(([title, text]) => (
        <View key={title} style={{ flexDirection: 'row', gap: 10 }}>
          <Ionicons name="paw" size={18} color={t.brand} style={{ marginTop: 2 }} />
          <Text style={{ flex: 1, color: t.text, fontSize: 15, lineHeight: 22 }}>
            <Text style={{ fontWeight: '800' }}>{title}. </Text>
            {text}
          </Text>
        </View>
      ))}
      <Text style={{ color: t.textSecondary, fontSize: 14, lineHeight: 20 }}>
        We take down what breaks the rules, and people who keep breaking them can no longer post. See something wrong? Tap the three dots on it to report it.
      </Text>
    </View>
  );
}

// Shown in place of the screen before somebody's first post or comment. The
// first name is asked for too, if the account has none.
export function AgreeToRules({ kind, busy, onAgree, onBack }: { kind: 'post' | 'comment'; busy: boolean; onAgree: (name: string) => void; onBack: () => void }) {
  const t = useTheme();
  const { account } = useAuth();
  const [name, setName] = useState('');
  const needsName = !account?.name;
  return (
    <Form>
      <Text style={[s.title, { color: t.text }]}>Before your first {kind}</Text>
      <Rules />
      {needsName ? (
        <Field label="Your first name" value={name} onChangeText={setName} placeholder="Ade" autoComplete="given-name" textContentType="givenName" maxLength={40} />
      ) : null}
      <Text style={{ color: t.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 14 }}>
        {needsName ? 'Your first name shows' : `Your first name, ${account.name?.split(' ')[0]}, shows`} on what you write. Your number never does.
      </Text>
      <Button title={`Agree and send ${kind}`} busy={busy} disabled={needsName && !name.trim()} onPress={() => onAgree(name.trim())} style={{ marginTop: 18 }} />
      <Button title="Not now" kind="outline" disabled={busy} onPress={onBack} style={{ marginTop: 10 }} />
    </Form>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { fontSize: 11, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, marginTop: 10 },
  card: { paddingHorizontal: SIDE, paddingVertical: 14, borderBottomWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  names: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  body: { fontSize: 15, lineHeight: 22, marginTop: 10 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, marginTop: 10 },
  photo: { borderRadius: 12, overflow: 'hidden' },
  actions: { flexDirection: 'row', gap: 26, marginTop: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { fontSize: 14, fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '900' },
});
