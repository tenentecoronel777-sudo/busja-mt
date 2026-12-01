/**
 * Doação voluntária por PIX. Nada aqui é segredo: chave, nome, cidade e
 * payload são informações públicas de recebimento. Não processa pagamento.
 * Payload EMV/PIX é tratado como dado externo e validado com segurança.
 */

export const PIX_PAYLOAD = '00020126580014BR.GOV.BCB.PIX0136fb2db43e-8b02-47c3-918a-d39fcc0807825204000053039865802BR5921Santhiago Luiz Cortez6009SAO PAULO62140510SWzP9BwCRI6304B884'

const CURRENCY_NAMES = Object.freeze({ 986: 'BRL' })
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const isDigitByte = (byte) => byte >= 0x30 && byte <= 0x39
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key)

/** Parseia EMV/PIX em UTF-8, com comprimento em BYTES e sem hangs. */
export function parseEmv(value) {
  const bytes = encoder.encode(String(value ?? ''))
  const output = Object.create(null)
  let index = 0

  while (index + 4 <= bytes.length) {
    if (!isDigitByte(bytes[index]) || !isDigitByte(bytes[index + 1])) break
    const id = decoder.decode(bytes.slice(index, index + 2))
    const len0 = bytes[index + 2]
    const len1 = bytes[index + 3]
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

function crc16Bytes(bytes) {
  let crc = 0xffff
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index] << 8
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1)
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** CRC-16/CCITT-FALSE sobre bytes UTF-8. */
export function crc16(value) {
  return crc16Bytes(encoder.encode(String(value ?? '')))
}

/** Verifica framing EMV + CRC do campo 63 (exatamente `6304` + 4 hex). */
export function verifyPixCrc(payload) {
  const bytes = encoder.encode(String(payload ?? ''))
  if (bytes.length < 8) return false
  const tail = decoder.decode(bytes.slice(-8))
  if (!/^6304[0-9A-Fa-f]{4}$/.test(tail)) return false
  const marker = bytes.length - 8
  const expected = tail.slice(4).toUpperCase()
  const computed = crc16Bytes(bytes.slice(0, marker + 4))
  if (expected !== computed) return false
  const parsed = parseEmv(payload)
  if (parsed._invalidAt || String(parsed['63'] || '').toUpperCase() !== expected) return false
  return true
}

export function isPixPayloadValid(payload, crcValid = verifyPixCrc(payload)) {
  if (!crcValid) return false
  const fields = parseEmv(payload)
  if (fields._invalidAt || fields['00'] !== '01') return false
  if (fields['53'] && !/^\d{3}$/.test(fields['53'])) return false
  const pix = parseEmv(fields['26'] || '')
  if (pix._invalidAt || pix['00'] !== 'BR.GOV.BCB.PIX' || !pix['01']) return false
  if (fields['58'] !== 'BR' || !fields['59'] || !fields['60']) return false
  if (!fields['63'] || !/^[0-9A-Fa-f]{4}$/.test(fields['63'])) return false
  return true
}

export function getDonationInfo(payload = PIX_PAYLOAD, options = {}) {
  const fields = parseEmv(payload)
  const pix = parseEmv(fields['26'] || '')
  const currencyCode = fields['53'] && /^\d{3}$/.test(fields['53']) ? fields['53'] : '986'
  const crcValid = verifyPixCrc(payload)
  const pixValid = isPixPayloadValid(payload, crcValid)
  const enabled = options.enabled !== false && pixValid

  return {
    enabled,
    type: 'pix',
    pixCopiaECola: payload,
    pixKey: pix['01'] || null,
    name: fields['59'] || null,
    city: fields['60'] || null,
    currencyCode,
    currency: hasOwn(CURRENCY_NAMES, currencyCode) ? CURRENCY_NAMES[currencyCode] : currencyCode,
    country: fields['58'] || 'BR',
    amount: null,
    crcValid,
    pixValid,
    qrSvg: enabled ? '/pix-qr.svg' : null,
    message: 'Doação voluntária via PIX. Não garante serviço nem retorno. Sem garantia de reembolso. Não há pagamento no site. Verifique nome, chave e banco antes de pagar.',
    disclaimer: 'Não coletamos dados bancários. Não peça senha, token, 2FA, extrato, cartão ou acesso. Confirme recebimento no banco. Regras de tributo/conta são do recebedor.'
  }
}
