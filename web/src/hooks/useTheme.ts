import { useCallback, useEffect, useState } from 'react'
import { readJson, writeJson } from '../lib/storage'

export type ThemeMode = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'busja:theme'

function readMode(): ThemeMode {
  const stored = readJson<string>(STORAGE_KEY, 'light')
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'light'
}

export function useTheme() {
  const [mode, setModeState] = useState<ThemeMode>(readMode)
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  )

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [])

  const dark = mode === 'dark' || (mode === 'system' && systemDark)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#0f172a' : '#03a2ef')
    writeJson(STORAGE_KEY, mode)
  }, [dark, mode])

  const setMode = useCallback((next: ThemeMode) => setModeState(next), [])
  const toggle = useCallback(() => setModeState(dark ? 'light' : 'dark'), [dark])

  return { mode, dark, setMode, toggle }
}
