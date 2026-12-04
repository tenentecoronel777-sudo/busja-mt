import { describe, expect, it } from 'vitest'
import {
  directionColor,
  hashSeed,
  lineColor,
  mixColor,
  readableText,
  shadeColor,
  tintColor
} from '../lib/colors'

describe('cores das linhas', () => {
  it('é determinística para a mesma linha', () => {
    expect(lineColor('024')).toBe(lineColor('024'))
    expect(hashSeed('024')).toBe(hashSeed('024'))
  })

  it('devolve hex válido', () => {
    for (const seed of ['024', '101', 'A01', '']) {
      expect(lineColor(seed)).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })

  it('usa um tom mais escuro no segundo sentido', () => {
    const ida = directionColor('024', 0)
    const volta = directionColor('024', 1)
    expect(ida).not.toBe(volta)
    expect(shadeColor(ida, 26)).toBe(volta)
  })

  it('mistura cores nos dois sentidos', () => {
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(tintColor('#000000', 0)).toBe('#000000')
  })

  it('escolhe texto legível pelo contraste', () => {
    expect(readableText('#ffffff')).toBe('#0f172a')
    expect(readableText('#000000')).toBe('#ffffff')
  })
})
