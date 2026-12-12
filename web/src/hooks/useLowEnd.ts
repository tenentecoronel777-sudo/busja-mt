import { useEffect, useState } from 'react'

interface NetworkInformationLike {
  saveData?: boolean
  effectiveType?: string
}

/**
 * Detecta celular fraco/rede ruim para reduzir animações, marcadores e polling.
 * Heurística conservadora: nunca ativa em desktop comum.
 */
export function useLowEnd(): boolean {
  const [lowEnd, setLowEnd] = useState(false)

  useEffect(() => {
    const nav = navigator as Navigator & {
      deviceMemory?: number
      connection?: NetworkInformationLike
    }
    const smallScreen = window.matchMedia('(max-width: 640px)')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const evaluate = () => {
      const cores = nav.hardwareConcurrency ?? 8
      const memory = nav.deviceMemory ?? 8
      const connection = nav.connection
      const saveData = connection?.saveData === true
      const slowNetwork = /(^|-)2g$/.test(connection?.effectiveType ?? '')
      const next =
        saveData ||
        slowNetwork ||
        smallScreen.matches ||
        cores <= 4 ||
        memory <= 2 ||
        reducedMotion.matches
      document.documentElement.classList.toggle('lite', next)
      setLowEnd(next)
    }

    evaluate()
    smallScreen.addEventListener('change', evaluate)
    reducedMotion.addEventListener('change', evaluate)
    return () => {
      smallScreen.removeEventListener('change', evaluate)
      reducedMotion.removeEventListener('change', evaluate)
    }
  }, [])

  return lowEnd
}
