/**
 * Paleta e cores determinísticas por linha. A mesma linha sempre recebe a
 * mesma cor, e o segundo sentido usa um tom mais escuro da mesma cor.
 */

const PALETTE = [
  '#e11d48',
  '#7c3aed',
  '#0891b2',
  '#ea580c',
  '#16a34a',
  '#2563eb',
  '#c026d3',
  '#ca8a04',
  '#0d9488',
  '#dc2626',
  '#4f46e5',
  '#059669'
]

export function hashSeed(seed: string): number {
  let hash = 2_166_136_261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16_777_619)
  }
  return hash >>> 0
}

export function lineColor(seed: string): string {
  return PALETTE[hashSeed(seed) % PALETTE.length] as string
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((char) => char + char).join('') : clean
  const value = Number.parseInt(full, 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

function toHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')
}

export function mixColor(hex: string, target: string, amount: number): string {
  const [r1, g1, b1] = parseHex(hex)
  const [r2, g2, b2] = parseHex(target)
  const ratio = Math.max(0, Math.min(1, amount))
  return `#${toHex(r1 + (r2 - r1) * ratio)}${toHex(g1 + (g2 - g1) * ratio)}${toHex(b1 + (b2 - b1) * ratio)}`
}

export function shadeColor(hex: string, percent: number): string {
  return mixColor(hex, '#000000', percent / 100)
}

export function tintColor(hex: string, percent: number): string {
  return mixColor(hex, '#ffffff', percent / 100)
}

/** Ida usa a cor base; volta usa o mesmo matiz 26% mais escuro. */
export function directionColor(seed: string, index: number): string {
  const base = lineColor(seed)
  return index % 2 === 0 ? base : shadeColor(base, 26)
}

export function readableText(hex: string): string {
  const [r, g, b] = parseHex(hex)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.68 ? '#0f172a' : '#ffffff'
}
