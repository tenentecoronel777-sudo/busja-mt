import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AppLayout } from './AppLayout'

describe('AppLayout', () => {
  it('mostra a barra lateral no desktop e não monta a gaveta inferior', () => {
    render(
      <AppLayout
        desktop
        sidebar={<div>conteúdo lateral</div>}
        map={<div>mapa</div>}
        drawer={<div data-testid="mobile-drawer">gaveta inferior</div>}
      />
    )

    expect(screen.getByTestId('desktop-sidebar')).toBeInTheDocument()
    expect(screen.getByText('conteúdo lateral')).toBeInTheDocument()
    expect(screen.getByText('mapa')).toBeInTheDocument()
    expect(screen.queryByTestId('mobile-drawer')).not.toBeInTheDocument()
    expect(screen.getByText('mapa').closest('[data-layout="desktop"]')).not.toBeNull()
  })

  it('mostra a gaveta no celular e não monta a barra lateral', () => {
    render(
      <AppLayout
        desktop={false}
        sidebar={<div>conteúdo lateral</div>}
        map={<div>mapa</div>}
        drawer={<div data-testid="mobile-drawer">gaveta inferior</div>}
      />
    )

    expect(screen.getByTestId('mobile-drawer')).toBeInTheDocument()
    expect(screen.queryByTestId('desktop-sidebar')).not.toBeInTheDocument()
    expect(screen.queryByText('conteúdo lateral')).not.toBeInTheDocument()
    expect(screen.getByText('mapa').closest('[data-layout="mobile"]')).not.toBeNull()
  })
})
