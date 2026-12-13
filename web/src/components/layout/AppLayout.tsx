import type { ReactNode } from 'react'

/**
 * Duas árvores explícitas: nunca depende só de uma classe `hidden` para
 * esconder a gaveta no desktop. Em >=1024px a barra lateral é montada.
 */
export function AppLayout({
  desktop,
  sidebar,
  map,
  drawer
}: {
  desktop: boolean
  sidebar: ReactNode
  map: ReactNode
  drawer: ReactNode
}) {
  if (desktop) {
    return (
      <div
        data-layout="desktop"
        className="flex h-[100dvh] w-full overflow-hidden bg-[var(--bg)] text-[var(--ink)]"
      >
        <aside
          data-testid="desktop-sidebar"
          className="flex h-full w-[384px] shrink-0 flex-col border-r border-[var(--line)] bg-[var(--panel)]"
        >
          {sidebar}
        </aside>
        <main className="relative min-w-0 flex-1">{map}</main>
      </div>
    )
  }

  return (
    <div
      data-layout="mobile"
      className="relative h-[100dvh] w-full overflow-hidden bg-[var(--bg)] text-[var(--ink)]"
    >
      <main className="absolute inset-0">{map}</main>
      {drawer}
    </div>
  )
}
