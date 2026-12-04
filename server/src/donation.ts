/**
 * Doação voluntária por PIX. Nada aqui é segredo: chave, nome, cidade e
 * payload são informações públicas de recebimento. Não processa pagamento.
 */

export const PIX_PAYLOAD =
  '00020126580014BR.GOV.BCB.PIX0136fb2db43e-8b02-47c3-918a-d39fcc0807825204000053039865802BR5921Santhiago Luiz Cortez6009SAO PAULO62140510SWzP9BwCRI6304B884'

const CURRENCY_NAMES: Record<string, string> = Object.freeze({ '986': 'BRL' })
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const isDigitByte = (byte: number) => byte >= 0x30 && byte <= 0x39

export type EmvFields = Record<string, string> & { _invalidAt?: string }

export function parseEmv(value: unknown): EmvFields {
  const bytes = encoder.encode(String(value ?? ''))
  const output: EmvFields = Object.create(null) as EmvFields
  let index = 0

  while (index + 4 <= bytes.length) {
    const first = bytes[index] as number
    const second = bytes[index + 1] as number
    if (!isDigitByte(first) || !isDigitByte(second)) break
    const id = decoder.decode(bytes.slice(index, index + 2))
    const len0 = bytes[index + 2] as number
    const len1 = bytes[index + 3] as number
    if (!isDigitByte(len0) || !isDigitByte(len1)) {
      output._invalidAt = id
      break
    }
    const length = (len0 - 0x30) * 10 + (len1 - 0x30)
    const next = index + 4 + length
    if (next > bytes.length || next <= index) {
      output._invalidAt = id
      break
    }
    try {
      output[id] = decoder.decode(bytes.slice(index + 4, next))
    } catch {
      output._invalidAt = id
      break
    }
    index = next
  }

  return output
}

function crc16Bytes(bytes: Uint8Array): string {
  let crc = 0xffff
  for (const byte of bytes) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function crc16(value: unknown): string {
  return crc16Bytes(encoder.encode(String(value ?? '')))
}

export function verifyPixCrc(payload: unknown): boolean {
  const bytes = encoder.encode(String(payload ?? ''))
  if (bytes.length < 8) return false
  const tail = decoder.decode(bytes.slice(-8))
  if (!/^6304[0-9A-Fa-f]{4}$/.test(tail)) return false
  const marker = bytes.length - 8
  const expected = tail.slice(4).toUpperCase()
  const computed = crc16Bytes(bytes.slice(0, marker + 4))
  if (expected !== computed) return false
  const parsed = parseEmv(payload)
  if (parsed._invalidAt || String(parsed['63'] ?? '').toUpperCase() !== expected) return false
  return true
}

export function isPixPayloadValid(payload: unknown, crcValid = verifyPixCrc(payload)): boolean {
  if (!crcValid) return false
  const fields = parseEmv(payload)
  if (fields._invalidAt || fields['00'] !== '01') return false
  if (fields['53'] && !/^\d{3}$/.test(fields['53'])) return false
  const pix = parseEmv(fields['26'] ?? '')
  if (pix._invalidAt || pix['00'] !== 'BR.GOV.BCB.PIX' || !pix['01']) return false
  if (fields['58'] !== 'BR' || !fields['59'] || !fields['60']) return false
  if (!fields['63'] || !/^[0-9A-Fa-f]{4}$/.test(fields['63'])) return false
  return true
}

export interface DonationInfo {
  enabled: boolean
  type: 'pix'
  pixCopiaECola: string
  pixKey: string | null
  name: string | null
  city: string | null
  currency: string
  country: string
  amount: null
  crcValid: boolean
  pixValid: boolean
  message: string
  disclaimer: string
}

export function getDonationInfo(payload: string = PIX_PAYLOAD): DonationInfo {
  const fields = parseEmv(payload)
  const pix = parseEmv(fields['26'] ?? '')
  const currencyCode = fields['53'] && /^\d{3}$/.test(fields['53']) ? fields['53'] : '986'
  const crcValid = verifyPixCrc(payload)
  const pixValid = isPixPayloadValid(payload, crcValid)

  return {
    enabled: pixValid,
    type: 'pix',
    pixCopiaECola: payload,
    pixKey: pix['01'] ?? null,
    name: fields['59'] ?? null,
    city: fields['60'] ?? null,
    currency: CURRENCY_NAMES[currencyCode] ?? currencyCode,
    country: fields['58'] ?? 'BR',
    amount: null,
    crcValid,
    pixValid,
    message:
      'Doação voluntária via PIX. Não garante serviço nem retorno. Não há pagamento no site. Verifique nome, chave e banco antes de pagar.',
    disclaimer:
      'Não coletamos dados bancários. Nunca peça senha, token, 2FA, extrato, cartão ou acesso. Confirme o recebimento no seu banco.'
  }
}
