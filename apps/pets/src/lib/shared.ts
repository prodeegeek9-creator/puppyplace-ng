import { useSyncExternalStore } from 'react';

// A value several screens use, kept outside them all: a change in one shows in
// the others at once.
export function shared<T>(first: T) {
  let value = first;
  const watchers = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => {
      value = next;
      watchers.forEach((w) => w());
    },
    watch: (w: () => void) => {
      watchers.add(w);
      return () => {
        watchers.delete(w);
      };
    },
  };
}

export const useShared = <T>(s: ReturnType<typeof shared<T>>) => useSyncExternalStore(s.watch, s.get);
