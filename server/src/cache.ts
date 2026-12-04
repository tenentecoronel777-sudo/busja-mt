export interface Snapshot<T> {
  data: T
  at: number
  stale: boolean
  error: string | null
}

export interface SnapshotCacheOptions<T> {
  ttlMs: number
  retryMs?: number
  load: () => Promise<T>
  empty: T
  now?: () => number
}

/**
 * Cache em memória com política stale-if-error: se a fonte falhar, o último
 * dado bom continua sendo servido e marcado como `stale`.
 */
export function createSnapshotCache<T>(options: SnapshotCacheOptions<T>) {
  const now = options.now ?? Date.now
  const retryMs = options.retryMs ?? 5_000

  let data = options.empty
  let at = 0
  let stale = false
  let error: string | null = null
  let failedAt = 0
  let inflight: Promise<Snapshot<T>> | null = null

  function snapshot(): Snapshot<T> {
    return { data, at, stale, error }
  }

  async function get(force = false): Promise<Snapshot<T>> {
    const time = now()
    if (!force && at > 0 && time - at < options.ttlMs) return snapshot()
    if (!force && error && time - failedAt < retryMs) return snapshot()
    if (inflight) return inflight

    inflight = (async () => {
      try {
        data = await options.load()
        at = now()
        stale = false
        error = null
      } catch (cause) {
        error = cause instanceof Error ? cause.message : String(cause)
        failedAt = now()
        stale = true
      } finally {
        inflight = null
      }
      return snapshot()
    })()

    return inflight
  }

  return { get, peek: snapshot }
}

export type SnapshotCache<T> = ReturnType<typeof createSnapshotCache<T>>
