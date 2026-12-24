import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AgreeToRules, signIn } from '@/components/community';
import { PhotoPicker } from '@/components/photo-picker';
import { Button, Chip, Empty, Field, Form } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { api, ApiError, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { changeDraft, clearDraft, heldText, needsRules, reloadFeed, useDraft, useTopics } from '@/lib/community';

const MAX_PHOTOS = 4;

// What helps people answer, by topic
const HINTS: Record<string, string> = {
  care: "What's happening, and since when? Say your pet's breed and age too.",
  breeds: 'Which breed, and what would you like to know? Say a little about your home.',
  lost: 'What does the pet look like? Where and when was it last seen, or found?',
  show: 'Who is this? Tell us about your pet.',
};

export default function NewPost() {
  const t = useTheme();
  const { refresh: refreshMe } = useAuth();
  const topics = useTopics();
  const draft = useDraft();
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waits, setWaits] = useState<string | null>(null);

  async function send(agreed?: { name: string }) {
    if (!draft.topic) return setError('Choose a topic first.');
    if (draft.body.trim().length < 2) return setError('Write something first.');
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ held: boolean; why: string | null }>('/api/community/post', {
        topic: draft.topic,
        body: draft.body,
        photos: draft.photos.map((p) => p.data),
        ...(agreed ? { agreed: true, name: agreed.name } : {}),
      });
      clearDraft();
      if (agreed?.name) refreshMe();
      reloadFeed('');
      setRules(false);
      if (r.held) setWaits(heldText('post', r.why));
      else router.back();
    } catch (e) {
      const rulesFirst = needsRules(e);
      setRules(rulesFirst);
      if (e instanceof ApiError && e.login) signIn('Sign in to post in the community.');
      else if (!rulesFirst) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (waits) {
    return (
      <Empty icon="time-outline" title="Thank you! Your post is waiting for approval" text={waits}>
        <Stack.Screen options={{ headerLeft: () => null }} />
        <Button title="Done" onPress={() => router.back()} style={{ marginTop: 8 }} />
      </Empty>
    );
  }
  if (rules) return <AgreeToRules kind="post" busy={busy} onAgree={(name) => send({ name })} onBack={() => setRules(false)} />;

  return (
    <Form>
      <Text style={[s.label, { color: t.text }]}>Topic</Text>
      <View style={s.chips}>
        {topics.map((x) => (
          <Chip key={x.slug} label={`${x.emoji} ${x.name}`} active={draft.topic === x.slug} onPress={() => changeDraft(() => ({ topic: x.slug }))} />
        ))}
      </View>
      <Field
        label="Your post"
        value={draft.body}
        onChangeText={(body) => changeDraft(() => ({ body }))}
        placeholder={HINTS[draft.topic] ?? 'Ask a question, or show off your pet.'}
        hint="A post with a phone number or a link waits until PuppyPlace has approved it."
        multiline
        maxLength={3000}
        style={{ minHeight: 150 }}
      />
      <Text style={[s.label, { color: t.text, marginTop: 18 }]}>
        Photos ({draft.photos.length}/{MAX_PHOTOS})
      </Text>
      <PhotoPicker
        photos={draft.photos}
        max={MAX_PHOTOS}
        onAdd={(more) => changeDraft((d) => ({ photos: [...d.photos, ...more].slice(0, MAX_PHOTOS) }))}
        onRemove={(i) => changeDraft((d) => ({ photos: d.photos.filter((_, j) => j !== i) }))}
      />
      {error ? <Text style={[s.error, { color: t.danger }]}>{error}</Text> : null}
      <Button title="Post" icon="paper-plane-outline" onPress={() => send()} busy={busy} style={{ marginTop: 20 }} />
      <Text style={[s.note, { color: t.textSecondary }]}>Everybody can read it, with your first name. Your number never shows.</Text>
    </Form>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { fontSize: 14, fontWeight: '700', marginTop: 14, lineHeight: 20 },
  note: { fontSize: 13, lineHeight: 19, marginTop: 12, textAlign: 'center' },
});
