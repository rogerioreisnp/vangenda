// Conta do valor por km. O gestor vê a distância no Google Maps e digita os km:
// abrir o mapa por link não usa chave nem gera cobrança (decisão do Rogério,
// 2026-12-30, para não bancar as buscas de todas as empresas).

export type ContaKm = { valor: number; usouMinimo: boolean }

/** km x valor por km, nunca abaixo do mínimo. Sem dado válido devolve null, nunca zero. */
export function contaPorKm(km: number, valorPorKm: number, minimo?: number | null): ContaKm | null {
  if (!(km > 0) || !(valorPorKm > 0)) return null
  const valor = Math.round(Number((km * valorPorKm * 100).toFixed(4))) / 100
  const min = Number(minimo) || 0
  return min > valor ? { valor: min, usouMinimo: true } : valor > 0 ? { valor, usouMinimo: false } : null
}

/** Parada escrita de um jeito que o mapa entende: o endereço, ou o nome do lugar. */
export function enderecoParaMapa(p: { descricao?: string | null; rua?: string | null; numero?: string | null; bairro?: string | null; municipio?: string | null }): string {
  const endereco = [p.rua, p.numero, p.bairro, p.municipio].map(t => (t || '').trim()).filter(Boolean).join(', ')
  return p.rua?.trim() ? endereco : [p.descricao, endereco].map(t => (t || '').trim()).filter(Boolean).join(', ')
}

/** Google Maps com o trajeto pronto. Sem origem ou destino, null. */
export function linkDistancia(origem: string, destino: string, paradas: string[] = []): string | null {
  const o = origem.trim(), d = destino.trim()
  if (!o || !d) return null
  const p = new URLSearchParams({ api: '1', origin: o, destination: d, travelmode: 'driving' })
  const meio = paradas.map(t => t.trim()).filter(Boolean)
  if (meio.length) p.set('waypoints', meio.join('|'))
  return `https://www.google.com/maps/dir/?${p}`
}
