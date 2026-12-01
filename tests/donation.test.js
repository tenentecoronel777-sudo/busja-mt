import test from 'node:test'
import assert from 'node:assert/strict'
import { PIX_PAYLOAD, parseEmv, crc16, verifyPixCrc, getDonationInfo } from '../src/donation.js'

test('payload PIX informado tem CRC-16 válido', () => {
  assert.equal(verifyPixCrc(PIX_PAYLOAD), true)
  assert.equal(PIX_PAYLOAD.slice(-4), crc16(PIX_PAYLOAD.slice(0, -4)))
})

test('parseEmv extrai campos incluindo PIX aninhado', () => {
  const fields = parseEmv(PIX_PAYLOAD)
  const pix = parseEmv(fields['26'])
  assert.equal(fields['00'], '01')
  assert.equal(fields['52'], '0000')
  assert.equal(fields['53'], '986')
  assert.equal(fields['58'], 'BR')
  assert.equal(fields['59'], 'Santhiago Luiz Cortez')
  assert.equal(fields['60'], 'SAO PAULO')
  assert.equal(pix['00'], 'BR.GOV.BCB.PIX')
  assert.equal(pix['01'], 'fb2db43e-8b02-47c3-918a-d39fcc080782')
})

test('getDonationInfo expõe só dado público e não promete receita', () => {
  const info = getDonationInfo()
  assert.equal(info.enabled, true)
  assert.equal(info.type, 'pix')
  assert.equal(info.pixCopiaECola, PIX_PAYLOAD)
  assert.equal(info.pixKey, 'fb2db43e-8b02-47c3-918a-d39fcc080782')
  assert.equal(info.name, 'Santhiago Luiz Cortez')
  assert.equal(info.city, 'SAO PAULO')
  assert.equal(info.currency, 'BRL')
  assert.equal(info.country, 'BR')
  assert.equal(info.amount, null)
  assert.equal(info.crcValid, true)
  assert.equal(info.qrSvg, '/pix-qr.svg')
  assert.match(info.message, /volunt/i)
  assert.match(info.message, /sem garantia/i)
  assert.doesNotMatch(info.message, /senha|token|saldo|cart/i)
})

test('getDonationInfo pode desativar doação sem quebrar o payload', () => {
  const info = getDonationInfo(PIX_PAYLOAD, { enabled: false })
  assert.equal(info.enabled, false)
  assert.equal(info.crcValid, true)
})

test('CRC-16/CCITT-FALSE usa bytes UTF-8 e vetor padrão', () => {
  assert.equal(crc16('123456789'), '29B1')
  assert.equal(crc16('João'), '6135')
  assert.notEqual(crc16('João'), crc16(Buffer.from('João', 'utf8').toString('latin1')))
})

test('parseEmv usa comprimento em bytes UTF-8', () => {
  const fields = parseEmv('5910São Paulo')
  assert.equal(fields['59'], 'São Paulo')
  assert.equal(fields._invalidAt, undefined)
})

test('parseEmv rejeita comprimento negativo/ malformado sem travar', () => {
  const malformed = parseEmv('0001A00-9PADDINGPADDINGPADDING')
  assert.ok(malformed._invalidAt)
  assert.ok(parseEmv('00-101')._invalidAt)
  assert.ok(parseEmv('00xx01')._invalidAt)
})

test('parseEmv é prototype-safe', () => {
  const fields = parseEmv('5309__proto__000201')
  assert.equal(Object.getPrototypeOf(fields), null)
  assert.equal(fields['53'], '__proto__')
  assert.equal({}.polluted, undefined)
})

test('payload PIX malformado não fica habilitado', () => {
  assert.equal(getDonationInfo('garbage').enabled, false)
  assert.equal(getDonationInfo('').enabled, false)
  assert.equal(getDonationInfo(PIX_PAYLOAD + 'x').enabled, false)
  assert.equal(getDonationInfo(PIX_PAYLOAD + 'x').crcValid, false)
})

test('CRC exige framing 6304 + 4 hex e sem lixo após', () => {
  assert.equal(verifyPixCrc(PIX_PAYLOAD + 'x'), false)
  assert.equal(verifyPixCrc(PIX_PAYLOAD + ' '), false)
  assert.equal(verifyPixCrc(PIX_PAYLOAD.slice(0, -4) + '6304'), false)
})
