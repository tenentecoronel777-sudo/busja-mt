import { describe, expect, it } from 'vitest'
import {
  PIX_PAYLOAD,
  crc16,
  getDonationInfo,
  isPixPayloadValid,
  parseEmv,
  verifyPixCrc
} from '../src/domain/donation.js'

describe('payload PIX', () => {
  it('lê os campos EMV do payload público', () => {
    const fields = parseEmv(PIX_PAYLOAD)
    expect(fields['00']).toBe('01')
    expect(fields['58']).toBe('BR')
    expect(fields['59']).toBe('Santhiago Luiz Cortez')
    expect(fields['60']).toBe('SAO PAULO')
  })

  it('calcula CRC-16/CCITT-FALSE no vetor conhecido', () => {
    expect(crc16('123456789')).toBe('29B1')
    expect(crc16('')).toBe('FFFF')
  })

  it('valida o CRC e o payload oficial', () => {
    expect(verifyPixCrc(PIX_PAYLOAD)).toBe(true)
    expect(isPixPayloadValid(PIX_PAYLOAD)).toBe(true)
  })

  it('rejeita payload adulterado ou truncado', () => {
    const tampered = `${PIX_PAYLOAD.slice(0, -1)}0`
    expect(verifyPixCrc(tampered)).toBe(false)
    expect(isPixPayloadValid(tampered)).toBe(false)
    expect(verifyPixCrc('6304ABCD')).toBe(false)
  })

  it('expõe os dados de doação sem segredos', () => {
    const info = getDonationInfo()
    expect(info).toMatchObject({
      enabled: true,
      type: 'pix',
      pixKey: 'fb2db43e-8b02-47c3-918a-d39fcc080782',
      currency: 'BRL',
      country: 'BR',
      crcValid: true,
      pixValid: true
    })
    expect(info.pixCopiaECola).toBe(PIX_PAYLOAD)
    expect(info.amount).toBeNull()
  })
})
