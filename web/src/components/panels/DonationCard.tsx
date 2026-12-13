import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Copy, Heart } from 'lucide-react'
import type { DonationInfo } from '../../domain/types'
import { Spinner } from '../ui/Bits'

export function DonationCard({
  donation,
  loading,
  error
}: {
  donation: DonationInfo | null
  loading: boolean
  error: string | null
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'error'>('idle')
  const [qrError, setQrError] = useState<string | null>(null)

  useEffect(() => {
    if (!donation?.pixCopiaECola || !canvasRef.current) return
    let active = true
    setQrError(null)
    QRCode.toCanvas(canvasRef.current, donation.pixCopiaECola, {
      width: 164,
      margin: 1,
      color: { dark: '#1a0b2e', light: '#ffffff' }
    }).catch(() => {
      if (active) setQrError('Não foi possível desenhar o QR Code.')
    })
    return () => {
      active = false
    }
  }, [donation?.pixCopiaECola])

  const copyPix = async () => {
    if (!donation?.pixCopiaECola) return
    try {
      await navigator.clipboard.writeText(donation.pixCopiaECola)
      setCopyState('done')
      window.setTimeout(() => setCopyState('idle'), 2_000)
    } catch {
      setCopyState('error')
    }
  }

  return (
    <section className="rounded-2xl border border-[var(--line)] p-3.5">
      <div className="flex items-center gap-2">
        <Heart size={15} className="text-brand-500" />
        <h3 className="text-xs font-bold">Apoie o projeto</h3>
        <span className="ml-auto text-[9px] font-semibold uppercase tracking-wide text-[var(--muted)]">Pix</span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-[var(--muted)]">
          <Spinner /> Carregando Pix…
        </div>
      ) : error ? (
        <p className="py-3 text-[11px] text-rose-600 dark:text-rose-400">{error}</p>
      ) : donation?.enabled ? (
        <div className="mt-3 flex flex-col items-center gap-2">
          {donation.pixCopiaECola && !qrError ? (
            <canvas ref={canvasRef} className="rounded-xl bg-white p-1" aria-label="QR Code Pix" />
          ) : null}
          {qrError ? <p className="text-[10px] text-rose-600">{qrError}</p> : null}
          {donation.pixKey ? (
            <p className="break-all text-center text-[10px] text-[var(--muted)]">Chave: {donation.pixKey}</p>
          ) : null}
          {donation.pixCopiaECola ? (
            <button
              type="button"
              onClick={() => void copyPix()}
              className="press flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-[11px] font-bold text-white"
            >
              {copyState === 'done' ? <Check size={12} /> : <Copy size={12} />}
              {copyState === 'done' ? 'Copiado!' : copyState === 'error' ? 'Não foi possível copiar' : 'Copiar código Pix'}
            </button>
          ) : null}
          <p className="text-center text-[9px] leading-snug text-[var(--muted)]">
            {donation.message || 'Doação voluntária. O BusJá é gratuito e sem anúncios.'}
          </p>
          {donation.disclaimer ? (
            <p className="text-center text-[9px] leading-snug text-[var(--muted)]">{donation.disclaimer}</p>
          ) : null}
        </div>
      ) : (
        <p className="py-2 text-[11px] text-[var(--muted)]">Pix indisponível no momento.</p>
      )}
    </section>
  )
}
