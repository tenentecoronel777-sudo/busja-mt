import { useEffect, useState } from 'react'
import { onCacheFallback, type CacheFallback } from '../api/client'

/**
 * Última resposta servida do cache local por falta de rede.
 * Expira sozinha para não deixar um aviso velho na tela.
 */
export function useCacheFallback(): CacheFallback | null {
  const [event, setEvent] = useState<CacheFallback | null>(null)

  useEffect(() => onCacheFallback(setEvent), [])

  useEffect(() => {
    if (!event) return
    const timer = window.setTimeout(() => setEvent(null), 60_000)
    return () => window.clearTimeout(timer)
  }, [event])

  return event
}
