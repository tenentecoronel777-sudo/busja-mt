import { useCallback, useEffect, useState } from 'react'
import { readStored, writeStored } from '../domain/storage'

export type PerformanceMode = 'auto' | 'lite' | 'full'

interface ConnectionLike {
  saveData?: boolean
  effectiveType?: string
}

const STORAGE_KEY = 'busja.performance'

function readMode(): PerformanceMode {
  const stored = readStored<string>(STORAGE_KEY, 'auto')
  return stored === 'lite' || stored === 'full' ? stored : 'auto'
}

/**
 * Modo de desempenho: "auto" detecta aparelho fraco/rede ruim.
 * Em modo leve: menos marcadores, animações curtas e polling mais espaçado.
 */
export function usePerformanceMode() {
  const [mode, setModeState] = useState<PerformanceMode>(readMode)
  const [detected, setDetected] = useState(false)

  useEffect(() => {
    const nav = navigator as Navigator & {
      deviceMemory?: number
      connection?: ConnectionLike
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const evaluate = () => {
      const cores = nav.hardwareConcurrency ?? 8
      const memory = nav.deviceMemory ?? 8
      const connection = nav.connection
      const slowNetwork = /(^|-)2g$/.test(connection?.effectiveType ?? '')
      setDetected(
        Boolean(connection?.saveData) ||
          slowNetwork ||
          cores <= 4 ||
          memory <= 2 ||
          reducedMotion.matches
      )
    }

    evaluate()
    reducedMotion.addEventListener('change', evaluate)
    return () => reducedMotion.removeEventListener('change', evaluate)
  }, [])

  const lite = mode === 'lite' || (mode === 'auto' && detected)

  useEffect(() => {
    document.documentElement.classList.toggle('lite', lite)
  }, [lite])

  const setMode = useCallback((next: PerformanceMode) => {
    setModeState(next)
    writeStored(STORAGE_KEY, next)
  }, [])

  return { mode, setMode, lite, detected }
}
