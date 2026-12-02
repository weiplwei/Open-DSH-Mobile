import type { ChatMessage } from './types';

/**
 * Cross-mount chat feed cache: reopening a session renders the last snapshot
 * immediately, then refreshes with an afterSeq delta instead of refetching the
 * whole window. The Map keeps insertion order as LRU order (set/delete on hit).
 */
export type ChatSnapshot = {
  messages: ChatMessage[];
  lastSeq: number;
  hasMore?: boolean;
  oldestSeq?: number;
};

const MAX_SESSIONS = 12;
const cache = new Map<string, ChatSnapshot>();

export function readChatCache(sessionId: string): ChatSnapshot | undefined {
  const hit = cache.get(sessionId);
  if (hit) {
    cache.delete(sessionId);
    cache.set(sessionId, hit);
  }
  return hit;
}

export function updateChatCache(sessionId: string, patch: Partial<ChatSnapshot>): void {
  const next = { ...cache.get(sessionId), ...patch } as ChatSnapshot;
  cache.delete(sessionId);
  cache.set(sessionId, next);
  while (cache.size > MAX_SESSIONS) {
    const oldest = cache.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}
