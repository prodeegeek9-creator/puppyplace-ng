import { ScrollView } from 'react-native';

import { Rules } from '@/components/community';

export default function RulesScreen() {
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 6, paddingBottom: 40 }}>
      <Rules />
    </ScrollView>
  );
}
