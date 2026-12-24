import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/constants/theme';

const ios = Platform.OS === 'ios';

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true)),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return open;
}

// Where a message or a comment is written, at the bottom of the screen. Goes
// inside a KeyboardView. `children` shows above it.
export function Composer({ value, onChange, onSend, busy, placeholder, max, inputRef, children }: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  busy: boolean;
  placeholder: string;
  max: number;
  inputRef?: Ref<TextInputInstance>;
  children?: ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  const off = busy || !value.trim();
  return (
    <View style={[s.wrap, { backgroundColor: t.background, borderColor: t.border, paddingBottom: keyboard ? 10 : Math.max(insets.bottom, 10) }]}>
      {children}
      <View style={s.row}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={t.textSecondary}
          multiline
          maxLength={max}
          style={[s.input, { color: t.text, borderColor: t.border, backgroundColor: t.surface }]}
        />
        <Pressable onPress={onSend} disabled={off} accessibilityRole="button" accessibilityLabel="Send" style={[s.send, { backgroundColor: t.brand, opacity: off ? 0.5 : 1 }]}>
          {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name="send" size={18} color="#fff" />}
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 10, paddingTop: 10, borderTopWidth: 1, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 15, maxHeight: 120 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
