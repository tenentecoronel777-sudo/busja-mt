/**
 * Cor estável por linha. O mesmo número sempre recebe a mesma cor, e o
 * segundo sentido usa um tom mais escuro.
 */

const LINE_COLORS = [
  '#7c3aed',
  '#e11d48',
  '#0e7490',
  '#ea580c',
  '#15803d',
  '#1d4ed8',
  '#a21caf',
  '#a16207',
  '#0f766e',
  '#b91c1c',
  '#4338ca',
  '#047857'
] as const

/** djb2: rápido e determinístico. */
export function seedOf(value: string): number {
  let hash = 5381
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0
  }
  return hash
}

export function lineColor(seed: string): string {
  return LINE_COLORS[seedOf(seed) % LINE_COLORS.length] ?? LINE_COLORS[0]
}

function channels(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.replace(/./g, '$&$&') : clean
  const value = Number.parseInt(full, 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

function hex(value: number): string {
  return Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, '0')
}

export function blend(base: string, target: string, amount: number): string {
  const [r1, g1, b1] = channels(base)
  const [r2, g2, b2] = channels(target)
  const ratio = Math.min(1, Math.max(0, amount))
  return `#${hex(r1 + (r2 - r1) * ratio)}${hex(g1 + (g2 - g1) * ratio)}${hex(b1 + (b2 - b1) * ratio)}`
}

export function darker(hexColor: string, percent: number): string {
  return blend(hexColor, '#000000', percent / 100)
}

export function lighter(hexColor: string, percent: number): string {
  return blend(hexColor, '#ffffff', percent / 100)
}

/** Ida: cor base. Volta: mesma cor 24% mais escura. */
export function directionColor(lineSeed: string, directionIndex: number): string {
  const base = lineColor(lineSeed)
  return directionIndex % 2 === 0 ? base : darker(base, 24)
}

/** Texto legível sobre a cor informada. */
export function inkOn(hexColor: string): string {
  const [r, g, b] = channels(hexColor)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.66 ? '#17131f' : '#ffffff'
}
