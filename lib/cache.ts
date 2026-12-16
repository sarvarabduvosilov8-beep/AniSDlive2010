/**
 * Worker ichidagi yengil TTL kesh.
 * Maqsad: bir xil ommaviy so'rovlarni (katalog, janrlar, anime) har safar
 * Turso'ga yubormaslik — sahifa sezilarli tezroq ochiladi.
 * Ma'lumot eskirishi eng ko'p ttlMs bilan cheklangan.
 */

type Entry = { value: unknown; expires: number };

const store = new Map<string, Entry>();
const pending = new Map<string, Promise<unknown>>();

const MAX_ENTRIES = 300;

export async function cached<T>(
  key: string,
  ttlMs: number,
  fn: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expires > now) return hit.value as T;

  // Bir xil so'rov parallel kelsa, ikkinchisini kutamiz (takroriy yuklama bo'lmasin)
  const inflight = pending.get(key);
  if (inflight) return inflight as Promise<T>;

  const job = fn()
    .then((value) => {
      store.set(key, { value, expires: Date.now() + ttlMs });
      if (store.size > MAX_ENTRIES) {
        for (const [k, v] of store) {
          if (v.expires <= Date.now()) store.delete(k);
          if (store.size <= MAX_ENTRIES) break;
        }
      }
      return value;
    })
    .finally(() => {
      pending.delete(key);
    });

  pending.set(key, job);
  return job as Promise<T>;
}

/** Admin biror narsani o'zgartirganda keshni tozalash uchun. */
export function clearCache(prefix?: string) {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}
