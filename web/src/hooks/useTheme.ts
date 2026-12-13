import { useCallback, useEffect, useState } from 'react'
import { readStored, writeStored } from '../domain/storage'
import { useMediaQuery } from './useMediaQuery'

export type ThemeSetting = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'busja.theme'

function readSetting(): ThemeSetting {
  const stored = readStored<string>(STORAGE_KEY, 'system')
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

export function useTheme() {
  const [setting, setSetting] = useState<ThemeSetting>(readSetting)
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const dark = setting === 'dark' || (setting === 'system' && systemDark)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#0c0912' : '#7c3aed')
    writeStored(STORAGE_KEY, setting)
  }, [dark, setting])

  const toggle = useCallback(() => {
    setSetting(dark ? 'light' : 'dark')
  }, [dark])

  const useSystem = useCallback(() => setSetting('system'), [])

  return { setting, dark, toggle, useSystem }
}
