/** Normaliza texto para busca: sem acentos, minúsculo e sem espaços nas pontas. */
export function fold(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** Deduz a cidade pelo nome do endereço do ponto. */
export function detectCity(address: unknown): string | null {
  const value = fold(address)
  if (value.includes('varzea grande')) return 'Várzea Grande'
  if (value.includes('cuiaba')) return 'Cuiabá'
  return null
}
