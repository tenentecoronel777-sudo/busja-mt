/**
 * Doação voluntária por PIX.
 *
 * O payload EMV é público: chave, nome e cidade são dados de recebimento, não
 * segredos. Nada aqui processa pagamento ou coleta dados bancários.
 */
import type { DonationInfo } from './types.js'

export const PIX_PAYLOAD =
  '00020126580014BR.GOV.BCB.PIX0136fb2db43e-8b02-47c3-918a-d39fcc0807825204000053039865802BR5921Santhiago Luiz Cortez6009SAO PAULO62140510SWzP9BwCRI6304B884'

const CURRENCY_NAMES: Record<string, string> = { '986': 'BRL' }
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

const isDigit = (byte: number | undefined): boolean =>
  byte !== undefined && byte >= 0x30 && byte <= 0x39

export type EmvFields = Record<string, string> & { _invalidAt?: string }

/** Lê os campos TLV do padrão EMV (id de 2 dígitos + tamanho de 2 dígitos). */
export function parseEmv(value: unknown): EmvFields {
  const bytes = encoder.encode(String(value ?? ''))
  const fields: EmvFields = Object.create(null) as EmvFields
  let cursor = 0

  while (cursor + 4 <= bytes.length) {
    if (!isDigit(bytes[cursor]) || !isDigit(bytes[cursor + 1])) break
    const id = String.fromCharCode(bytes[cursor] as number, bytes[cursor + 1] as number)
    if (!isDigit(bytes[cursor + 2]) || !isDigit(bytes[cursor + 3])) {
      fields._invalidAt = id
      break
    }
    const length = ((bytes[cursor + 2] as number) - 0x30) * 10 + ((bytes[cursor + 3] as number) - 0x30)
    const end = cursor + 4 + length
    if (end > bytes.length) {
      fields._invalidAt = id
      break
    }
    try {
      fields[id] = decoder.decode(bytes.subarray(cursor + 4, end))
    } catch {
      fields._invalidAt = id
      break
    }
    cursor = end
  }

  return fields
}

function crc16Hex(bytes: Uint8Array): string {
  let crc = 0xffff
  for (const byte of bytes) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** CRC-16/CCITT-FALSE do texto, em hexadecimal maiúsculo. */
export function crc16(value: unknown): string {
  return crc16Hex(encoder.encode(String(value ?? '')))
}

export function verifyPixCrc(payload: unknown): boolean {
  const value = String(payload ?? '')
  const bytes = encoder.encode(value)
  if (bytes.length < 12) return false
  const tail = /^6304([0-9A-Fa-f]{4})$/.exec(value.slice(-8))
  if (!tail) return false
  const markerBytes = bytes.length - 8
  const computed = crc16Hex(bytes.subarray(0, markerBytes + 4))
  if (computed !== tail[1].toUpperCase()) return false
  const fields = parseEmv(value)
  return !fields._invalidAt && String(fields['63'] ?? '').toUpperCase() === computed
}

export function isPixPayloadValid(payload: unknown): boolean {
  if (!verifyPixCrc(payload)) return false
  const fields = parseEmv(payload)
  if (fields._invalidAt || fields['00'] !== '01') return false
  if (fields['53'] !== undefined && !/^\d{3}$/.test(fields['53'])) return false
  const merchant = parseEmv(fields['26'] ?? '')
  if (merchant._invalidAt || merchant['00'] !== 'BR.GOV.BCB.PIX' || !merchant['01']) return false
  if (fields['58'] !== 'BR' || !fields['59'] || !fields['60']) return false
  return /^[0-9A-Fa-f]{4}$/.test(fields['63'] ?? '')
}

export function getDonationInfo(payload: string = PIX_PAYLOAD): DonationInfo {
  const fields = parseEmv(payload)
  const merchant = parseEmv(fields['26'] ?? '')
  const currencyCode = fields['53'] && /^\d{3}$/.test(fields['53']) ? fields['53'] : '986'
  const crcValid = verifyPixCrc(payload)
  const pixValid = isPixPayloadValid(payload)

  return {
    enabled: pixValid,
    type: 'pix',
    pixCopiaECola: payload,
    pixKey: merchant['01'] ?? null,
    name: fields['59'] ?? null,
    city: fields['60'] ?? null,
    currency: CURRENCY_NAMES[currencyCode] ?? currencyCode,
    country: fields['58'] ?? 'BR',
    amount: null,
    crcValid,
    pixValid,
    message:
      'Doação voluntária via PIX. O site não processa pagamentos. Confira nome, chave e banco antes de pagar.',
    disclaimer:
      'Nunca pedimos senha, token, 2FA, cartão ou acesso à sua conta. Confirme o recebimento no seu banco.'
  }
}
