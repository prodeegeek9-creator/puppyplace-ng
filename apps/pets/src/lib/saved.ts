import * as SecureStore from 'expo-secure-store';

import type { Pet } from '@/lib/api';
import { shared, useShared } from '@/lib/shared';

// The pets somebody tapped the heart of. Kept on the phone, as the site keeps
// them in the browser.
const KEY = 'pp_pet_wish';
const saved = shared<Pet['id'][]>([]);
SecureStore.getItemAsync(KEY)
  .then((v) => v && saved.set(JSON.parse(v)))
  .catch(() => {});

export const useSaved = () => useShared(saved);
export function toggleSaved(id: Pet['id']) {
  const was = saved.get();
  const now = was.includes(id) ? was.filter((x) => x !== id) : [...was, id];
  saved.set(now);
  SecureStore.setItemAsync(KEY, JSON.stringify(now)).catch(() => {});
}
