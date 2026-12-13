import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'

const COLLAPSED = 176
const HALF = 0.46
const EXPANDED = 0.88

function heightFor(snap: number, viewport: number): number {
  const value = snap === 0 ? COLLAPSED : snap === 1 ? viewport * HALF : viewport * EXPANDED
  return Math.round(Math.min(viewport - 16, Math.max(132, value)))
}

function nearestSnap(height: number, viewport: number): number {
  let best = 0
  let distance = Number.POSITIVE_INFINITY
  for (let index = 0; index < 3; index += 1) {
    const delta = Math.abs(heightFor(index, viewport) - height)
    if (delta < distance) {
      distance = delta
      best = index
    }
  }
  return best
}

/**
 * Gaveta inferior arrastável (celular). O mapa continua ocupando a tela toda
 * atrás dela; a altura da gaveta é usada só para o padding da câmera.
 */
export function MobileDrawer({
  snap,
  onSnapChange,
  children
}: {
  snap: number
  onSnapChange: (snap: number) => void
  children: ReactNode
}) {
  const [viewport, setViewport] = useState(() =>
    typeof window === 'undefined' ? 800 : window.innerHeight
  )
  const [dragOffset, setDragOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ startY: number; offset: number } | null>(null)

  useEffect(() => {
    const onResize = () => setViewport(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startY: event.clientY, offset: 0 }
    setDragOffset(0)
    setDragging(true)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag.current) return
    const offset = event.clientY - drag.current.startY
    drag.current.offset = offset
    setDragOffset(offset)
  }

  const settle = () => {
    const current = drag.current
    if (!current) return
    const target = heightFor(snap, viewport) - current.offset
    onSnapChange(nearestSnap(target, viewport))
    drag.current = null
    setDragOffset(0)
    setDragging(false)
  }

  const height = Math.round(
    Math.min(viewport - 16, Math.max(120, heightFor(snap, viewport) - (dragging ? dragOffset : 0)))
  )

  return (
    <section
      data-testid="mobile-drawer"
      className="drawer-panel glass fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-[1.6rem] border border-b-0 border-[var(--line)] shadow-sheet safe-bottom"
      style={{ height }}
      data-dragging={dragging}
    >
      <button
        type="button"
        aria-label="Arrastar painel para cima ou para baixo"
        className="drawer-grip flex shrink-0 justify-center pb-1 pt-2.5"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={settle}
        onPointerCancel={settle}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp') onSnapChange(Math.min(2, snap + 1))
          if (event.key === 'ArrowDown') onSnapChange(Math.max(0, snap - 1))
        }}
      >
        <span className="h-1.5 w-10 rounded-full bg-[var(--line)]" />
      </button>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  )
}
