import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/components/ui';
import { useTheme } from '@/constants/theme';

export type SheetItem = {
  label: string;
  icon?: IconName;
  danger?: boolean;
  onPress?: () => void;
  stay?: boolean; // the sheet stays open: onPress shows its next page
};
export type SheetPage = { title: string; text?: string; items: SheetItem[]; busy?: boolean };

// A menu, a question or a short message from the bottom of the screen. `page`
// is what it says; null closes it.
export function Sheet({ page, onClose }: { page: SheetPage | null; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // What it said stays on it while it fades out.
  const [last, setLast] = useState(page);
  if (page && page !== last) setLast(page);
  const p = page ?? last;

  function choose(item: SheetItem) {
    if (item.stay) return item.onPress?.();
    onClose();
    // An iPhone can't open the next screen until this one has gone.
    if (item.onPress) setTimeout(item.onPress, Platform.OS === 'ios' ? 350 : 0);
  }

  return (
    <Modal visible={page !== null} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={s.fill}>
        <Pressable style={[StyleSheet.absoluteFill, s.backdrop]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <View style={[s.sheet, { backgroundColor: t.background, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={s.top}>
            <Text style={[s.title, { color: t.text }]} accessibilityRole="header">
              {p?.title}
            </Text>
            {p?.text ? <Text style={[s.text, { color: t.textSecondary }]}>{p.text}</Text> : null}
          </View>
          {p?.busy ? <ActivityIndicator color={t.brand} style={{ margin: 24 }} /> : null}
          {p?.items.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => choose(item)}
              style={({ pressed }) => [s.item, { borderColor: t.border, backgroundColor: pressed ? t.surface : 'transparent' }]}>
              {item.icon ? <Ionicons name={item.icon} size={20} color={item.danger ? t.danger : t.text} /> : null}
              <Text style={[s.itemText, { color: item.danger ? t.danger : t.text }]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingTop: 20 },
  top: { paddingHorizontal: 20, paddingBottom: 16, gap: 6 },
  title: { fontSize: 17, fontWeight: '900' },
  text: { fontSize: 14, lineHeight: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, minHeight: 52, borderTopWidth: 1 },
  itemText: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
});
