import { api, ApiError } from '@/lib/api';
import type { Photo } from '@/lib/photos';
import { shared, useShared } from '@/lib/shared';

// The Community tab (/api/community/* in worker.js; docs/community.md).

export type Topic = { slug: string; name: string; emoji: string };

// Who wrote something: only ever a first name. `team` is PuppyPlace itself.
type Who = { name: string; team: boolean; tint: number | null };
// held: waiting for PuppyPlace to approve it. hidden: taken down. Only the writer sees those.
type Status = 'published' | 'held' | 'hidden';

export type Post = Who & {
  id: string;
  topic: string;
  body: string;
  photos: string[];
  likes: number;
  comments: number;
  liked: boolean;
  mine: boolean;
  status: Status;
  at: string;
};

export type Comment = Who & {
  id: string;
  parent_id: string | null;
  body: string;
  mine: boolean;
  op: boolean; // by the person who wrote the post
  status: Status;
  at: string;
};

export type Notice = {
  id: string;
  kind: 'comment' | 'reply' | 'live';
  name: string | null;
  team: boolean;
  tint: number | null;
  text: string;
  post: string;
  post_id: string;
  comment_id: string | null;
  at: string;
  new: boolean;
};

export const RULES: [string, string][] = [
  ['Be kind', 'No insults, threats, hate or bullying.'],
  ['No selling', 'To sell or rehome a pet, use the Sell tab, where every listing is checked first.'],
  ['Stay private', "Don't share phone numbers, addresses or other people's details."],
  ['No cruelty', 'No fighting dogs, no harm to animals, no violent or sexual words or photos.'],
  ['See a vet', "Advice here is from other pet owners. If your pet is sick, a vet comes first."],
];

export const REPORT_REASONS = [
  'Spam or selling',
  'Rude or abusive',
  'Harmful advice or cruelty to animals',
  'Nudity or violence',
  'Something else',
];

/* ── Shared by the screens ── */

// Every post on a screen, by id, so a like or a new comment shows in the list
// and in the post alike. A post that is gone is not in here.
const posts = shared<ReadonlyMap<string, Post>>(new Map());
export const usePosts = () => useShared(posts);
export const keepPosts = (list: Post[]) => posts.set(new Map([...posts.get(), ...list.map((p) => [p.id, p] as const)]));
export const changePost = (id: string, change: (p: Post) => Partial<Post>) => {
  const p = posts.get().get(id);
  if (p) keepPosts([{ ...p, ...change(p) }]);
};
export const dropPost = (id: string) => posts.set(new Map([...posts.get()].filter(([k]) => k !== id)));

// Asks the Community tab to load again (a new post, somebody blocked), and with
// `show` also to switch to that filter: '' for everything, MINE, or a topic.
export const MINE = 'mine';
const feedRequest = shared<{ n: number; show?: string }>({ n: 0 });
export const useFeedRequest = () => useShared(feedRequest);
export const reloadFeed = (show?: string) => feedRequest.set({ n: feedRequest.get().n + 1, show });

// The topics, as the server names them
const topics = shared<Topic[]>([]);
export const useTopics = () => useShared(topics);

// New in Activity: the number on the tab and on the bell.
const unread = shared(0);
export const useUnread = () => useShared(unread);
export const setUnread = (n: number) => unread.set(n);
export const loadUnread = () => api<{ count: number }>('/api/community/unread').then((r) => unread.set(r.count || 0), () => {});

// The post being written. It stays while the app is open, so closing the screen
// by mistake, or going to sign in, loses nothing.
export type Draft = { topic: string; body: string; photos: Photo[] };
const NO_DRAFT: Draft = { topic: '', body: '', photos: [] };
const draft = shared(NO_DRAFT);
export const useDraft = () => useShared(draft);
export const changeDraft = (change: (d: Draft) => Partial<Draft>) => draft.set({ ...draft.get(), ...change(draft.get()) });
export const clearDraft = () => draft.set(NO_DRAFT);

/* ── The API ── */

// One page of posts, newest first. `show` is a filter as above; `before` is the
// last page's `next`. `ready` is false until the community is open.
export async function fetchFeed(show: string, before?: string | null) {
  const q = [show === MINE ? 'mine=1' : show && `topic=${show}`, before && `before=${encodeURIComponent(before)}`].filter(Boolean).join('&');
  try {
    const r = await api<{ ready: boolean; topics: Topic[]; posts: Post[]; next: string | null }>(`/api/community/posts?${q}`);
    topics.set(r.topics);
    keepPosts(r.posts);
    return { ready: r.ready, ids: r.posts.map((p) => p.id), next: r.next };
  } catch (e) {
    // A website from before the community has no such address.
    if (e instanceof ApiError && e.status === 404) return { ready: false, ids: [], next: null };
    throw e;
  }
}

export async function fetchPost(id: string) {
  try {
    const r = await api<{ topics: Topic[]; post: Post; comments: Comment[] }>(`/api/community/post?id=${encodeURIComponent(id)}`);
    topics.set(r.topics);
    keepPosts([r.post]);
    return r.comments;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) dropPost(id);
    throw e;
  }
}

// Shows at once; the server's answer then sets it right (or puts it back).
const liking = new Set<string>();
export async function likePost(p: Post) {
  if (liking.has(p.id)) return;
  liking.add(p.id);
  const like = !p.liked;
  changePost(p.id, () => ({ liked: like, likes: Math.max(0, p.likes + (like ? 1 : -1)) }));
  try {
    const r = await api<{ liked: boolean; likes: number | null }>('/api/community/like', { post_id: p.id, like });
    changePost(p.id, (x) => ({ liked: r.liked, likes: r.likes ?? x.likes }));
  } catch (e) {
    changePost(p.id, () => ({ liked: p.liked, likes: p.likes }));
    if (e instanceof ApiError && e.status === 404) dropPost(p.id);
    throw e;
  } finally {
    liking.delete(p.id);
  }
}

// "Agree to the rules first": the answer to somebody's very first post or comment.
export const needsRules = (e: unknown) => e instanceof ApiError && e.rules;

// What to tell somebody whose post or comment has to wait.
export const heldText = (kind: 'post' | 'comment', why?: string | null) =>
  `PuppyPlace will look at your ${kind} before it shows${why ? `, because ${why}` : ''}. You'll see it in your activity when it's live.`;

/* ── Comments in order ── */

export type Row = Comment & {
  reply: boolean; // an answer: shown one step in, under the comment that started it
  to: string | null; // who it answers, when that isn't the comment right above the answers
};

// Oldest first, each comment followed by all the answers under it.
export function arrange(comments: Comment[]): Row[] {
  const byId = new Map(comments.map((c) => [c.id, c]));
  const under = new Map<string, Comment[]>();
  const tops: Comment[] = [];
  for (const c of comments) {
    let top = c;
    while (top.parent_id && byId.has(top.parent_id)) top = byId.get(top.parent_id)!;
    if (top === c) tops.push(c);
    else under.set(top.id, [...(under.get(top.id) ?? []), c]);
  }
  return tops.flatMap((c) => [
    { ...c, reply: false, to: null },
    ...(under.get(c.id) ?? []).map((r) => ({ ...r, reply: true, to: r.parent_id === c.id ? null : (byId.get(r.parent_id!)?.name ?? null) })),
  ]);
}
