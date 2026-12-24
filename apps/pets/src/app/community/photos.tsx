import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { NavigationBar } from 'expo-navigation-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sized } from '@/lib/api';
import { usePosts } from '@/lib/community';

// A post's photos over the whole screen, swiped left and right. `at` is the one
// to start with. It is a screen and not a Modal, where Android puts its buttons
// on a light strip under the black.
export default function PhotosScreen() {
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const photos = usePosts().get(id)?.photos ?? [];
  const [first] = useState(Number(at) || 0);
  const [i, setI] = useState(first);
  return (
    <View style={s.fill}>
      <StatusBar style="light" />
      <NavigationBar style="light" />
      <FlatList
        data={photos}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(u) => u}
        initialScrollIndex={first}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onScroll={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index }) => (
          <Image source={sized(item, 1200)} style={{ width, height }} contentFit="contain" transition={150} accessibilityLabel={`Photo ${index + 1} of ${photos.length}`} />
        )}
      />
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/community'))}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={[s.close, { top: insets.top + 12 }]}>
        <Ionicons name="close" size={26} color="#fff" />
      </Pressable>
      {photos.length > 1 ? (
        <Text style={[s.count, { bottom: insets.bottom + 20 }]}>
          {i + 1} / {photos.length}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  close: { position: 'absolute', right: 14, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  count: { position: 'absolute', alignSelf: 'center', color: '#fff', fontSize: 14, fontWeight: '700' },
});
