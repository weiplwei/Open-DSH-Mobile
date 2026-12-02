import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatCache, updateChatCache } from '../src/lib/chat-cache';

test('cache returns nothing unknown and round-trips a snapshot', () => {
  assert.equal(readChatCache('unknown-session'), undefined);
  updateChatCache('s-round', { messages: [{ role: 'user', seq: 1 } as never], lastSeq: 7 });
  const hit = readChatCache('s-round');
  assert.equal(hit?.lastSeq, 7);
  assert.equal(hit?.messages.length, 1);
});

test('patches merge without dropping earlier fields', () => {
  updateChatCache('s-merge', { messages: [{ role: 'user', seq: 1 } as never], lastSeq: 3, hasMore: true, oldestSeq: 1 });
  updateChatCache('s-merge', { lastSeq: 9 });
  const hit = readChatCache('s-merge');
  assert.equal(hit?.lastSeq, 9);
  assert.equal(hit?.hasMore, true);
  assert.equal(hit?.oldestSeq, 1);
  assert.equal(hit?.messages.length, 1);
});

test('oldest sessions are evicted beyond capacity', () => {
  for (let i = 0; i < 15; i += 1) updateChatCache(`s-many-${i}`, { messages: [], lastSeq: i });
  assert.equal(readChatCache('s-many-0'), undefined);
  assert.ok(readChatCache('s-many-14'));
});
