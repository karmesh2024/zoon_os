/**
 * LRU Cache مع سعة قصوى لمنع Memory Leak
 * يُزيل الأقدم تلقائياً عند الامتلاء (1000 عنصر بحد أقصى)
 */
export class LRUCache<K, V> {
  private readonly capacity: number;
  private readonly ttlMs: number;
  private readonly cache = new Map<K, { value: V; expiresAt: number }>();

  constructor(capacity = 1000, ttlMs = 5 * 60 * 1000) {
    this.capacity = capacity;
    this.ttlMs = ttlMs;
  }

  get(key: K): V | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;

    // تحقق من انتهاء الصلاحية
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return undefined;
    }

    // LRU: أعد الإدراج في النهاية (Most Recently Used)
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V): void {
    // إذا كان موجوداً → أزله أولاً ثم أعد إدراجه في النهاية
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }

    // تجاوز السعة → احذف الأقدم (أول عنصر في المخطط)
    if (this.cache.size >= this.capacity) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }

    this.cache.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  has(key: K): boolean {
    const entry = this.cache.get(key);
    if (!entry) return false;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return false;
    }
    return true;
  }

  delete(key: K): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }
}
