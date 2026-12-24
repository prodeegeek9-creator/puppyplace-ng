import { api } from '@/lib/api';
import { shared, useShared } from '@/lib/shared';

// Conversations with something new (/api/dm/unread): the number on the Messages icon.
const unread = shared(0);
export const useUnreadMessages = () => useShared(unread);
export const setUnreadMessages = (n: number) => unread.set(n);
export const loadUnreadMessages = () => api<{ count: number }>('/api/dm/unread').then((r) => unread.set(r.count || 0), () => {});
