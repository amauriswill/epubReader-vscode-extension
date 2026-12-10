export interface LruCacheOptions<V> {
  maxEntries: number;
  maxBytes?: number;
  sizeOf?: (value: V) => number;
}

/**
 * Bounded LRU cache to keep memory predictable on constrained devices (e.g. 256 MB RAM).
 * Uses Map insertion order: oldest entries are at the front, most recently used at the back.
 */
export class BoundedLruCache<K, V> {
  private readonly store = new Map<K, { value: V; bytes: number }>();
  private readonly maxEntries: number;
  private readonly maxBytes: number;
  private readonly sizeOf: (value: V) => number;
  private totalBytes = 0;

  constructor(options: LruCacheOptions<V>) {
    this.maxEntries = Math.max(0, options.maxEntries);
    this.maxBytes = options.maxBytes ?? Number.POSITIVE_INFINITY;
    this.sizeOf = options.sizeOf ?? (() => 0);
  }

  get size(): number {
    return this.store.size;
  }

  get bytes(): number {
    return this.totalBytes;
  }

  has(key: K): boolean {
    return this.store.has(key);
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V): void {
    if (this.maxEntries === 0) return;
    const bytes = Math.max(0, this.sizeOf(value));
    if (bytes > this.maxBytes) return;

    const existing = this.store.get(key);
    if (existing) {
      this.totalBytes -= existing.bytes;
      this.store.delete(key);
    }

    this.store.set(key, { value, bytes });
    this.totalBytes += bytes;
    this.evictIfNeeded();
  }

  clear(): void {
    this.store.clear();
    this.totalBytes = 0;
  }

  private evictIfNeeded(): void {
    while (this.store.size > this.maxEntries || this.totalBytes > this.maxBytes) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.store.get(oldestKey);
      if (oldest) this.totalBytes -= oldest.bytes;
      this.store.delete(oldestKey);
    }
  }
}
