/**
 * Cache de snapshot em memória.
 *
 * - TTL curto para dados ao vivo, longo para a malha.
 * - `stale-if-error`: se a fonte falhar, o último dado bom continua disponível.
 * - single-flight: chamadas concorrentes para a mesma chave compartilham a
 *   mesma requisição.
 */

export interface Snapshot<T> {
  value: T
  updatedAt: number
  stale: boolean
  error: string | null
}

export interface SnapshotCacheOptions<T> {
  ttlMs: number
  retryMs?: number
  empty: T
  load: () => Promise<T>
  now?: () => number
}

function describe(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export class SnapshotCache<T> {
  private value: T
  private updatedAt = 0
  private stale = false
  private error: string | null = null
  private failedAt = 0
  private inflight: Promise<Snapshot<T>> | null = null
  private readonly now: () => number
  private readonly retryMs: number

  constructor(private readonly options: SnapshotCacheOptions<T>) {
    this.value = options.empty
    this.now = options.now ?? Date.now
    this.retryMs = options.retryMs ?? 5_000
  }

  /** Último estado conhecido, sem disparar requisição. */
  read(): Snapshot<T> {
    return { value: this.value, updatedAt: this.updatedAt, stale: this.stale, error: this.error }
  }

  async get(force = false): Promise<Snapshot<T>> {
    const time = this.now()
    if (!force && this.updatedAt > 0 && time - this.updatedAt < this.options.ttlMs) {
      return this.read()
    }
    // Depois de uma falha, evita martelar a fonte a cada requisição.
    if (!force && this.error !== null && time - this.failedAt < this.retryMs) {
      return this.read()
    }
    if (this.inflight) return this.inflight

    this.inflight = this.loadOnce().finally(() => {
      this.inflight = null
    })
    return this.inflight
  }

  private async loadOnce(): Promise<Snapshot<T>> {
    try {
      this.value = await this.options.load()
      this.updatedAt = this.now()
      this.stale = false
      this.error = null
    } catch (cause) {
      this.error = describe(cause)
      this.failedAt = this.now()
      this.stale = true
    }
    return this.read()
  }
}

/** Registro de caches por chave (linha, ponto, consulta) com limite de entradas. */
export class SnapshotRegistry<K, T> {
  private readonly entries = new Map<K, SnapshotCache<T>>()

  constructor(
    private readonly create: (key: K) => SnapshotCache<T>,
    private readonly maxEntries = 300
  ) {}

  get(key: K): SnapshotCache<T> {
    const existing = this.entries.get(key)
    if (existing) return existing
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest !== undefined) this.entries.delete(oldest)
    }
    const cache = this.create(key)
    this.entries.set(key, cache)
    return cache
  }
}
