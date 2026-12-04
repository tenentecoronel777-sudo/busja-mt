import { useQuery } from '@tanstack/react-query'
import { Check, Copy, Heart, Loader2, QrCode } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { Modal } from './Modal'

export function DonationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['donation'],
    queryFn: ({ signal }) => api.donation(signal),
    enabled: open,
    staleTime: Number.POSITIVE_INFINITY
  })

  const [qr, setQr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!data?.enabled) {
      setQr(null)
      return
    }
    let active = true
    QRCode.toDataURL(data.pixCopiaECola, {
      width: 240,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' }
    })
      .then((url) => {
        if (active) setQr(url)
      })
      .catch(() => {
        if (active) setQr(null)
      })
    return () => {
      active = false
    }
  }, [data])

  const copy = async () => {
    if (!data?.pixCopiaECola) return
    try {
      await navigator.clipboard.writeText(data.pixCopiaECola)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2_500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Apoiar o BusJá"
      subtitle="Doação voluntária via Pix"
    >
      {isLoading && (
        <div className="flex flex-col items-center py-10 text-slate-400">
          <Loader2 size={24} className="animate-spin" />
          <p className="mt-3 text-xs font-medium">Carregando Pix…</p>
        </div>
      )}

      {isError && (
        <p className="rounded-2xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          Não foi possível carregar os dados do Pix agora. Tente novamente em instantes.
        </p>
      )}

      {data && !data.enabled && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
          O Pix de doação está temporariamente indisponível.
        </p>
      )}

      {data?.enabled && (
        <div className="flex flex-col items-center">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700">
            {qr ? (
              <img src={qr} alt="QR Code do Pix de doação" className="h-48 w-48" />
            ) : (
              <div className="grid h-48 w-48 place-items-center text-slate-300">
                <QrCode size={40} />
              </div>
            )}
          </div>

          <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Heart size={13} className="text-rose-500" />
            {data.name}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {data.city} · valor livre
          </p>

          <div className="mt-4 w-full rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Chave Pix
            </p>
            <p className="mt-1 break-all font-mono text-[11px] text-slate-700 dark:text-slate-300">
              {data.pixKey}
            </p>
            <button
              type="button"
              onClick={copy}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copiado!' : 'Copiar Pix copia e cola'}
            </button>
          </div>

          <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-400">
            {data.message}
          </p>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-slate-400">
            {data.disclaimer}
          </p>
        </div>
      )}
    </Modal>
  )
}
