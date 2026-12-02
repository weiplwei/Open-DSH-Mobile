export type ImageDims = { width: number; height: number };
type DimsFetcher = (ids: string[]) => Promise<Record<string, ImageDims> | undefined>;

/**
 * Batched attachment-dims loader. Images that scroll into view on the same
 * tick coalesce into ONE /session/attachment {attachmentIds} round-trip, so a
 * screenful of pictures costs one small request for placeholder sizes instead
 * of one full-byte download per picture before it is even visible.
 */
const dimsCache = new Map<string, ImageDims>();
const buckets = new Map<string, { ids: Set<string>; promise: Promise<void> }>();

export function cachedImageDims(sessionId: string, attachmentId: string): ImageDims | undefined {
  return dimsCache.get(`${sessionId}\0${attachmentId}`);
}

export function requestImageDims(sessionId: string, attachmentId: string, fetcher: DimsFetcher, coalesceMs = 0): Promise<ImageDims | undefined> {
  const key = `${sessionId}\0${attachmentId}`;
  const hit = dimsCache.get(key);
  if (hit) return Promise.resolve(hit);
  let bucket = buckets.get(sessionId);
  if (!bucket) {
    const ids = new Set<string>();
    const created = { ids, promise: Promise.resolve() };
    created.promise = new Promise<void>((resolve) => { setTimeout(resolve, coalesceMs); }).then(async () => {
      buckets.delete(sessionId);
      try {
        const dims = await fetcher([...ids]);
        for (const [id, dim] of Object.entries(dims || {})) {
          if (dim && typeof dim.width === 'number' && typeof dim.height === 'number') dimsCache.set(`${sessionId}\0${id}`, dim);
        }
      } catch {
        // Dims are best-effort: byte fetch below falls back to the fixed-size box.
      }
    });
    buckets.set(sessionId, created);
    bucket = created;
  }
  bucket.ids.add(attachmentId);
  return bucket.promise.then(() => dimsCache.get(key));
}
