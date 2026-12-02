import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cachedImageDims, requestImageDims } from '../src/lib/attachment-dims';

test('same-tick dims requests coalesce into one batch fetch', async () => {
  const calls: string[][] = [];
  const fetcher = async (ids: string[]) => {
    calls.push(ids);
    return Object.fromEntries(ids.map((id) => [id, { width: 640, height: 480 }]));
  };
  const results = await Promise.all([
    requestImageDims('s-coalesce', 'a', fetcher),
    requestImageDims('s-coalesce', 'b', fetcher),
  ]);
  assert.equal(calls.length, 1);
  assert.deepEqual([...calls[0]].sort(), ['a', 'b']);
  assert.deepEqual(results, [{ width: 640, height: 480 }, { width: 640, height: 480 }]);
  assert.deepEqual(cachedImageDims('s-coalesce', 'a'), { width: 640, height: 480 });
});

test('cached dims skip the fetcher entirely', async () => {
  let called = 0;
  const dims = await requestImageDims('s-coalesce', 'b', async () => { called += 1; return {}; });
  assert.equal(called, 0);
  assert.deepEqual(dims, { width: 640, height: 480 });
});

test('failed dims batch resolves undefined without throwing', async () => {
  const dims = await requestImageDims('s-fail', 'x', async () => { throw new Error('offline'); });
  assert.equal(dims, undefined);
});
