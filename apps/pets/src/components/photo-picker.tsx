import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/constants/theme';
import { errorText } from '@/lib/api';
import { pickPhotos, type Photo } from '@/lib/photos';

// A row of photos to send: add from the gallery or the camera, tap one's cross
// to leave it out.
export function PhotoPicker({ photos, max, onAdd, onRemove }: { photos: Photo[]; max: number; onAdd: (p: Photo[]) => void; onRemove: (index: number) => void }) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(from: 'gallery' | 'camera') {
    setBusy(true);
    setError(null);
    try {
      onAdd(await pickPhotos(from, max - photos.length));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const tile = (from: 'gallery' | 'camera', label: string, icon: 'images-outline' | 'camera-outline') => (
    <Pressable onPress={() => add(from)} disabled={busy} accessibilityRole="button" accessibilityLabel={`Add a photo: ${label}`} style={[s.tile, s.add, { borderColor: t.border }]}>
      <Ionicons name={icon} size={26} color={t.brand} />
      <Text style={{ color: t.brand, fontWeight: '800', fontSize: 12 }}>{label}</Text>
    </Pressable>
  );

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {photos.map((p, i) => (
          <View key={p.uri}>
            <Image source={p.uri} style={[s.tile, { backgroundColor: t.surface }]} contentFit="cover" />
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`} hitSlop={8} onPress={() => onRemove(i)} style={s.remove}>
              <Ionicons name="close-circle" size={24} color="#fff" />
            </Pressable>
          </View>
        ))}
        {busy ? (
          <View style={[s.tile, s.add, { borderColor: t.border }]}>
            <ActivityIndicator color={t.brand} />
          </View>
        ) : null}
        {photos.length < max ? (
          <>
            {tile('gallery', 'Gallery', 'images-outline')}
            {tile('camera', 'Camera', 'camera-outline')}
          </>
        ) : null}
      </ScrollView>
      {error ? <Text style={[s.error, { color: t.danger }]}>{error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  tile: { width: 96, height: 96, borderRadius: 12 },
  add: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
  remove: { position: 'absolute', top: 2, right: 2, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 12 },
  error: { fontSize: 13, fontWeight: '700', marginTop: 8, lineHeight: 18 },
});
