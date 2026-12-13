import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useIsDesktop } from './useMediaQuery'

function Probe() {
  return <p>{useIsDesktop() ? 'desktop' : 'mobile'}</p>
}

function stubMatchMedia(matches: (query: string) => boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: matches(query),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn()
  })) as unknown as typeof window.matchMedia
}

describe('useIsDesktop', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('resolve desktop quando a media query de 1024px casa', () => {
    stubMatchMedia((query) => query.includes('1024px'))
    render(<Probe />)
    expect(screen.getByText('desktop')).toBeInTheDocument()
  })

  it('resolve celular quando a media query não casa', () => {
    stubMatchMedia(() => false)
    render(<Probe />)
    expect(screen.getByText('mobile')).toBeInTheDocument()
  })
})
