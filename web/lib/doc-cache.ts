/**
 * In-memory cache of document blobs (images / legacy PDFs) for instant re-display.
 *
 *  - Same URL requested twice at the same time → one single network request (de-duplicated).
 *  - Already loaded → returned immediately as an object URL, no network at all.
 *  - LRU with a byte budget: the least recently used documents are evicted (object URL revoked).
 *  - The browser HTTP cache (ETag / private max-age set by the API) sits underneath: even after a
 *    page reload, an unchanged document is revalidated with a tiny 304 instead of re-downloaded.
 *
 * Authentication uses the HttpOnly session cookie (credentials: 'include').
 */

type Entry = { url: string; size: number; type: string };

const MAX_BYTES = 120 * 1024 * 1024; // ~120 MB of decoded blobs kept in memory per tab
const cache = new Map<string, Entry>(); // insertion order = LRU order
const inflight = new Map<string, Promise<Entry>>();
let totalBytes = 0;

function touch(key: string, entry: Entry) {
  cache.delete(key);
  cache.set(key, entry);
}

function evictIfNeeded() {
  while (totalBytes > MAX_BYTES && cache.size > 1) {
    const [oldestKey, oldest] = cache.entries().next().value as [string, Entry];
    cache.delete(oldestKey);
    totalBytes -= oldest.size;
    try {
      URL.revokeObjectURL(oldest.url);
    } catch {
      /* ignore */
    }
  }
}

async function download(src: string): Promise<Entry> {
  const res = await fetch(src, { credentials: 'include' });
  if (!res.ok) throw new Error(`Échec du chargement du document (${res.status})`);
  const contentType = res.headers.get('content-type') || '';
  if (contentType && !contentType.includes('application/pdf') && !contentType.includes('image/')) {
    throw new Error(`Type de contenu non sécurisé : ${contentType}`);
  }
  const raw = await res.blob();
  // Images keep their type; anything else is forced to application/pdf (browser PDF viewer only)
  const blob = raw.type.startsWith('image/') ? raw : new Blob([raw], { type: 'application/pdf' });
  return { url: URL.createObjectURL(blob), size: blob.size, type: blob.type };
}

/** Returns an object URL for the document, from memory when possible. */
export async function getDocumentObjectUrl(src: string): Promise<{ url: string; type: string }> {
  const hit = cache.get(src);
  if (hit) {
    touch(src, hit);
    return { url: hit.url, type: hit.type };
  }
  let p = inflight.get(src);
  if (!p) {
    p = download(src)
      .then((entry) => {
        cache.set(src, entry);
        totalBytes += entry.size;
        evictIfNeeded();
        return entry;
      })
      .finally(() => inflight.delete(src));
    inflight.set(src, p);
  }
  const entry = await p;
  return { url: entry.url, type: entry.type };
}

/** Warms the cache in the background (errors are ignored). */
export function prefetchDocuments(srcs: string[]): void {
  for (const s of srcs) {
    if (!cache.has(s) && !inflight.has(s)) {
      getDocumentObjectUrl(s).catch(() => {});
    }
  }
}

/** True when the document is already in memory (instant display). */
export function isDocumentCached(src: string): boolean {
  return cache.has(src);
}

/** Drops every cached document (e.g. on logout). */
export function clearDocumentCache(): void {
  for (const e of cache.values()) {
    try {
      URL.revokeObjectURL(e.url);
    } catch {
      /* ignore */
    }
  }
  cache.clear();
  totalBytes = 0;
}
