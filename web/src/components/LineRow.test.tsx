import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LineRow } from './LineRow'
import type { Line } from '../lib/types'

const line: Line = {
  id: '1',
  numero: '024',
  nome: 'Tijucal',
  veiculosAtivos: 3
}

describe('LineRow', () => {
  it('mostra número, nome e veículos na rua', () => {
    render(<LineRow line={line} active={false} onSelect={() => undefined} />)
    expect(screen.getByText('024')).toBeInTheDocument()
    expect(screen.getByText('Tijucal')).toBeInTheDocument()
    expect(screen.getByText('3 ônibus na rua')).toBeInTheDocument()
  })

  it('avisa quando não há veículos', () => {
    render(<LineRow line={{ ...line, veiculosAtivos: 0 }} active={false} onSelect={() => undefined} />)
    expect(screen.getByText('sem veículos agora')).toBeInTheDocument()
  })

  it('chama onSelect ao clicar', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(<LineRow line={line} active={false} onSelect={onSelect} />)

    await user.click(screen.getByRole('button'))
    expect(onSelect).toHaveBeenCalledWith(line)
  })
})
