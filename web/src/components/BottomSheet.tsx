import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

export type SheetSnap = 0 | 1 | 2

export const SHEET_FRACTIONS = [0.4, 0.64, 0.9] as const
export function sheetFraction(snap: SheetSnap): number {
  return SHEET_FRACTIONS[snap]
}

const SNAPS = SHEET_FRACTIONS
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function BottomSheet({
  snap,
  onSnapChange,
  children
}: {
  snap: SheetSnap
  onSnapChange: (snap: SheetSnap) => void
  children: ReactNode
}) {
  const [dragging, setDragging] = useState(false)
  const sheetRef = useRef<HTMLElement>(null)
  const drag = useRef<{ startY: number; startHeight: number; height: number; moved: boolean } | null>(null)
  const [, forceRender] = useState(0)

  useEffect(() => {
    const onResize = () => forceRender((value) => value + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const snapHeight = (index: SheetSnap) => Math.round(window.innerHeight * SNAPS[index])
  const current = snapHeight(snap)
  const minHeight = () => Math.round(window.innerHeight * 0.3)
  const maxHeight = () => Math.round(window.innerHeight * 0.92)

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = {
      startY: event.clientY,
      startHeight: current,
      height: current,
      moved: false
    }
    setDragging(true)
    if (sheetRef.current) sheetRef.current.style.height = `${current}px`
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const delta = drag.current.startY - event.clientY
    if (Math.abs(delta) > 4) drag.current.moved = true
    const next = clamp(drag.current.startHeight + delta, minHeight(), maxHeight())
    drag.current.height = next
    // Atualiza direto no DOM: evita re-renderizar o painel inteiro a cada pixel.
    if (sheetRef.current) sheetRef.current.style.height = `${next}px`
  }

  const onPointerUp = () => {
    if (!drag.current) return
    const { moved, height } = drag.current
    drag.current = null
    setDragging(false)
    if (sheetRef.current) sheetRef.current.style.height = ''

    if (!moved) {
      onSnapChange(((snap + 1) % 3) as SheetSnap)
      return
    }

    const ratio = height / window.innerHeight
    let nearest: SheetSnap = 0
    let best = Number.POSITIVE_INFINITY
    SNAPS.forEach((value, index) => {
      const difference = Math.abs(value - ratio)
      if (difference < best) {
        best = difference
        nearest = index as SheetSnap
      }
    })
    onSnapChange(nearest)
  }

  return (
    <section
      ref={sheetRef}
      aria-label="Painel de linhas e paradas"
      className={`sheet sheet-in absolute inset-x-0 bottom-0 z-[1000] flex flex-col overflow-hidden rounded-t-[1.6rem] border-t border-slate-200 bg-white shadow-[0_-18px_50px_-20px_rgba(15,23,42,0.45)] dark:border-slate-800 dark:bg-slate-900 ${
        dragging ? 'sheet--dragging' : ''
      }`}
      style={{ height: current }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label="Arrastar painel. Toque para expandir ou recolher."
        className="sheet-handle group flex shrink-0 items-center justify-center py-2.5"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSnapChange(Math.min(2, snap + 1) as SheetSnap)
          }
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            onSnapChange(Math.max(0, snap - 1) as SheetSnap)
          }
        }}
      >
        <span className="h-1.5 w-11 rounded-full bg-slate-300 transition-transform duration-150 group-active:scale-90 dark:bg-slate-600" />
      </div>
      <div className="safe-bottom min-h-0 flex-1 overflow-hidden">{children}</div>
    </section>
  )
}
