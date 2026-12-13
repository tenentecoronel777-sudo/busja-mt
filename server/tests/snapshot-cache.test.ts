import { describe, expect, it, vi } from 'vitest'
import { SnapshotCache } from '../src/upstream/snapshot.js'

function clock(start = 1_000_000) {
  let value = start
  return {
    now: () => value,
    advance: (ms: number) => {
      value += ms
    }
  }
}

async function flush(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}

describe('SnapshotCache', () => {
  it('serve o valor dentro do TTL sem chamar a fonte de novo', async () => {
    const time = clock()
    const load = vi.fn(async () => 'dado')
    const cache = new SnapshotCache<string>({
      ttlMs: 1_000,
      retryMs: 500,
      empty: '',
      load,
      now: time.now
    })

    expect((await cache.get()).value).toBe('dado')
    time.advance(999)
    expect((await cache.get()).value).toBe('dado')
    expect(load).toHaveBeenCalledTimes(1)

    time.advance(2)
    await cache.get()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('mantém o último dado bom e marca stale quando a fonte falha', async () => {
    const time = clock()
    let fail = false
    const load = vi.fn(async () => {
      if (fail) throw new Error('fonte fora do ar')
      return 'bom'
    })
    const cache = new SnapshotCache<string>({
      ttlMs: 1_000,
      retryMs: 500,
      empty: '',
      load,
      now: time.now
    })

    await cache.get()
    fail = true
    time.advance(1_001)

    const stale = await cache.get()
    expect(stale.value).toBe('bom')
    expect(stale.stale).toBe(true)
    expect(stale.error).toContain('fora do ar')

    // Dentro do retry não martela a fonte.
    await cache.get()
    expect(load).toHaveBeenCalledTimes(2)

    time.advance(501)
    await cache.get()
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('recupera e limpa o erro quando a fonte volta', async () => {
    const time = clock()
    let fail = true
    const load = vi.fn(async () => {
      if (fail) throw new Error('instável')
      return 'novo'
    })
    const cache = new SnapshotCache<string>({
      ttlMs: 100,
      retryMs: 100,
      empty: '',
      load,
      now: time.now
    })

    expect((await cache.get()).error).toContain('instável')
    fail = false
    time.advance(101)
    const recovered = await cache.get()
    expect(recovered).toMatchObject({ value: 'novo', stale: false, error: null })
  })

  it('compartilha uma única requisição entre chamadas concorrentes', async () => {
    let release!: (value: string) => void
    const load = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          release = resolve
        })
    )
    const cache = new SnapshotCache<string>({ ttlMs: 1_000, empty: '', load })

    const first = cache.get()
    const second = cache.get()
    await flush()
    expect(load).toHaveBeenCalledTimes(1)

    release('compartilhado')
    const [a, b] = await Promise.all([first, second])
    expect(a.value).toBe('compartilhado')
    expect(b.value).toBe('compartilhado')
  })
})
