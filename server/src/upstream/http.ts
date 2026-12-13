/** Cliente HTTP mínimo para a fonte aberta da MTU/Cittati. */

export type FetchJson = (url: string, timeoutMs?: number) => Promise<unknown>

const USER_AGENT = 'BusJa/2.0 (+https://busja-mt.onrender.com)'

export const fetchJson: FetchJson = async (url, timeoutMs = 12_000) => {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT
    },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`)
  return response.json()
}
