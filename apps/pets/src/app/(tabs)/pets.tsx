import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { HeaderIcons, MessagesIcon } from '@/components/header-icon';
import { PetList, PetSearch, SavedIcon, usePetList } from '@/components/pet-list';
import { useTheme } from '@/constants/theme';
import { C } from '@/lib/site';

// Every pet: the home screen's listings on their own, with the search always there.
export default function Pets() {
  const t = useTheme();
  const at = usePetList();
  return (
    <View style={{ flex: 1, backgroundColor: C.light }}>
      <Tabs.Screen
        options={{
          headerRight: () => (
            <HeaderIcons>
              <SavedIcon at={at} color={t.text} />
              <MessagesIcon color={t.text} />
            </HeaderIcons>
          ),
        }}
      />
      <View style={s.search}>
        <PetSearch at={at} plain />
      </View>
      <PetList at={at} bottom={<View style={{ height: 24 }} />} />
    </View>
  );
}

const s = StyleSheet.create({
  search: { backgroundColor: C.white, borderBottomWidth: 1, borderColor: C.border, paddingHorizontal: 16, paddingVertical: 10 },
});
